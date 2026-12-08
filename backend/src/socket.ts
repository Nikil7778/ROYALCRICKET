import { Server as SocketServer, Socket } from 'socket.io';
import { prisma } from './db.js';
import {
  confirmNextSet,
  getRoomStateForUser,
  passTurn,
  pickCard,
} from './engine/draftEngine.js';

let ioInstance: SocketServer | null = null;
let timerInterval: NodeJS.Timeout | null = null;

export function stopSocketTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

export function setSocketServer(io: SocketServer) {
  ioInstance = io;
}

export async function broadcastRoomState(roomId: string, eventMeta?: Record<string, unknown>) {
  if (!ioInstance) return;
  const participants = await prisma.roomParticipant.findMany({
    where: { roomId },
    select: { userId: true },
  });

  await Promise.all(
    participants.map(async (p) => {
      const state = await getRoomStateForUser(roomId, p.userId);
      if (state) {
        ioInstance!.to(`room:${roomId}:user:${p.userId}`).emit('room:state', {
          state,
          eventMeta: eventMeta || null,
        });
      }
    })
  );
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

        await prisma.roomParticipant.update({
          where: { id: participant.id },
          data: { isConnected: true, lastSeenAt: new Date() },
        });

        const state = await getRoomStateForUser(room.id, user.id);
        cb?.({ ok: true, state });
        await broadcastRoomState(room.id, { type: 'PARTICIPANT_CONNECTED', userId: user.id });
      } catch (err: any) {
        cb?.({ error: err?.message || 'Subscription failed' });
      }
    });

    socket.on('draft:pick', async ({ roomId, cardId }: { roomId: string; cardId: string }, cb?: (resp: any) => void) => {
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
        await broadcastRoomState(roomId, { type: 'TURN_PASSED', by: result.passedBy });
        cb?.({ ok: true });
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

  // Authoritative server-side draft turn timeout loop
  if (!timerInterval) {
    timerInterval = setInterval(async () => {
      try {
        const activeRooms = await prisma.room.findMany({
          where: { status: 'DRAFTING', turnStartedAt: { not: null } },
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
            const topCard = await prisma.draftCardStack.findFirst({
              where: { roomId: room.id, category: room.currentCategory, isPicked: false },
              orderBy: { stackOrder: 'asc' },
            });
            if (topCard) {
              try {
                await pickCard(room.id, activeP.userId, topCard.id);
                await broadcastRoomState(room.id, { type: 'TIMEOUT_AUTO_PICK', userId: activeP.userId });
                continue;
              } catch {
                // fallback to pass below
              }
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
      }
    }, 1000);
  }
}

