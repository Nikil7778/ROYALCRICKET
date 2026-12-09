import { Server as SocketServer, Socket } from 'socket.io';
import { prisma } from './db.js';
import {
  confirmNextSet,
  fetchRoomSnapshot,
  passTurn,
  pickCard,
  projectRoomStateForUser,
  revealMysteryCard,
} from './engine/draftEngine.js';

let ioInstance: SocketServer | null = null;
let timerInterval: NodeJS.Timeout | null = null;
let timerBusy = false;

export function stopSocketTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

export function setSocketServer(io: SocketServer) {
  ioInstance = io;
}

export async function broadcastRoomState(
  roomId: string,
  eventMeta?: Record<string, unknown>,
  excludeUserId?: string
) {
  const snapshot = await fetchRoomSnapshot(roomId);
  if (!snapshot) return null;

  if (ioInstance) {
    for (const p of snapshot.room.participants) {
      if (excludeUserId && p.userId === excludeUserId) continue;
      const state = projectRoomStateForUser(snapshot, p.userId);
      ioInstance.to(`room:${roomId}:user:${p.userId}`).emit('room:state', {
        state,
        eventMeta: eventMeta || null,
      });
    }
  }
  return snapshot;
}

export function initSocketHandlers(io: SocketServer) {
  setSocketServer(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.sessionToken;
      if (!token || typeof token !== 'string') {
        return next(new Error('Session token required'));
      }
      const user = await prisma.user.findUnique({ where: { sessionToken: token } });
      if (!user) {
        return next(new Error('Invalid session token'));
      }
      (socket as any).user = user;
      next();
    } catch (err) {
      next(new Error('Socket authentication error'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user as { id: string; displayName: string };

    socket.on('room:subscribe', async ({ code }: { code: string }, cb?: (resp: any) => void) => {
      try {
        const room = await prisma.room.findUnique({
          where: { code: String(code || '').trim().toUpperCase() },
          include: { participants: true },
        });
        if (!room) {
          cb?.({ error: 'Room not found' });
          return;
        }
        const participant = room.participants.find((p) => p.userId === user.id);
        if (!participant) {
          cb?.({ error: 'Unauthorized room access' });
          return;
        }

        await socket.join(`room:${room.id}`);
        await socket.join(`room:${room.id}:user:${user.id}`);
        (socket as any).activeRoomId = room.id;

        if (!participant.isConnected) {
          await prisma.roomParticipant.update({
            where: { id: participant.id },
            data: { isConnected: true, lastSeenAt: new Date() },
          });
        }

        const snapshot = await broadcastRoomState(
          room.id,
          { type: 'PARTICIPANT_CONNECTED', userId: user.id },
          user.id
        );
        const state = snapshot ? projectRoomStateForUser(snapshot, user.id) : null;
        cb?.({ ok: true, state });
      } catch (err: any) {
        cb?.({ error: err?.message || 'Subscription failed' });
      }
    });

    socket.on('draft:reveal', async ({ roomId }: { roomId: string }, cb?: (resp: any) => void) => {
      try {
        const result = await revealMysteryCard(roomId, user.id);
        const snapshot = await broadcastRoomState(roomId, {
          type: result.emptyPool ? 'POOL_EMPTY' : 'CARD_REVEALED',
          category: result.category,
        });
        const state = snapshot ? projectRoomStateForUser(snapshot, user.id) : null;
        cb?.({ ok: true, state, revealedCard: result.revealedCard, emptyPool: result.emptyPool });
      } catch (err: any) {
        cb?.({ error: err?.message || 'Reveal failed' });
      }
    });

    socket.on('draft:pick', async ({ roomId, cardId }: { roomId: string; cardId?: string }, cb?: (resp: any) => void) => {
      try {
        const result = await pickCard(roomId, user.id, cardId);
        await broadcastRoomState(roomId, { type: 'CARD_PICKED', category: result.category });
        cb?.({ ok: true });
      } catch (err: any) {
        cb?.({ error: err?.message || 'Pick failed' });
      }
    });

    socket.on('draft:pass', async ({ roomId }: { roomId: string }, cb?: (resp: any) => void) => {
      try {
        const result = await passTurn(roomId, user.id);
        const snapshot = await broadcastRoomState(roomId, {
          type: result.emptyPool ? 'POOL_EMPTY' : 'TURN_PASSED',
          by: result.passedBy,
        });
        const state = snapshot ? projectRoomStateForUser(snapshot, user.id) : null;
        cb?.({ ok: true, state, nextRevealedCard: result.nextRevealedCard, emptyPool: result.emptyPool });
      } catch (err: any) {
        cb?.({ error: err?.message || 'Pass failed' });
      }
    });

    socket.on('draft:next_set', async ({ roomId }: { roomId: string }, cb?: (resp: any) => void) => {
      try {
        const result = await confirmNextSet(roomId, user.id);
        await broadcastRoomState(roomId, {
          type: result.completedDraft ? 'DRAFT_COMPLETED' : result.unlockedCategory ? 'CATEGORY_UNLOCKED' : 'NEXT_SET_APPROVED',
          unlockedCategory: result.unlockedCategory,
        });
        cb?.({ ok: true, result });
      } catch (err: any) {
        cb?.({ error: err?.message || 'Next Set failed' });
      }
    });

    socket.on('disconnect', async () => {
      const activeRoomId = (socket as any).activeRoomId;
      if (!activeRoomId) return;
      try {
        await prisma.roomParticipant.updateMany({
          where: { roomId: activeRoomId, userId: user.id },
          data: { isConnected: false, lastSeenAt: new Date() },
        });
        await broadcastRoomState(activeRoomId, { type: 'PARTICIPANT_DISCONNECTED', userId: user.id });
      } catch {
        // Ignore cleanup errors on disconnect
      }
    });
  });

  // Authoritative server-side draft turn timeout loop (only inspects timed rooms, non-overlapping)
  if (!timerInterval) {
    timerInterval = setInterval(async () => {
      if (timerBusy) return;
      timerBusy = true;
      try {
        const activeRooms = await prisma.room.findMany({
          where: {
            status: 'DRAFTING',
            turnStartedAt: { not: null },
            settings: { draftTimerSeconds: { gt: 0 } },
          },
          include: {
            settings: true,
            participants: { orderBy: { draftOrder: 'asc' } },
          },
        });

        const now = Date.now();
        for (const room of activeRooms) {
          const timerSec = room.settings?.draftTimerSeconds ?? 0;
          if (timerSec <= 0 || !room.turnStartedAt) continue;
          const elapsed = (now - room.turnStartedAt.getTime()) / 1000;
          if (elapsed < timerSec) continue;

          const activeP = room.participants[room.currentTurnIndex];
          if (!activeP) continue;

          const policy = room.settings?.timerTimeoutPolicy || 'AUTO_PASS';
          if (policy === 'AUTO_PICK' && room.currentCategory) {
            try {
              const revealed =
                room.currentRevealedCardId && room.currentRevealedParticipantId === activeP.id
                  ? { emptyPool: false, revealedCard: { id: room.currentRevealedCardId } }
                  : await revealMysteryCard(room.id, activeP.userId);
              if (!revealed.emptyPool && revealed.revealedCard) {
                await pickCard(room.id, activeP.userId, revealed.revealedCard.id);
                await broadcastRoomState(room.id, { type: 'TIMEOUT_AUTO_PICK', userId: activeP.userId });
                continue;
              }
            } catch {
              // fallback to pass below
            }
          }

          try {
            await passTurn(room.id, activeP.userId, true);
            await broadcastRoomState(room.id, { type: 'TIMEOUT_AUTO_PASS', userId: activeP.userId });
          } catch {
            // ignore race condition
          }
        }
      } catch {
        // ignore periodic tick error
      } finally {
        timerBusy = false;
      }
    }, 2500);
  }
}
