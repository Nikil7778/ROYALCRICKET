import { Router, Response } from 'express';
import { prisma } from '../db.js';
import { AuthenticatedRequest, requireUser } from './auth.js';
import {
  confirmNextSet,
  getEligiblePoolCounts,
  getRoomStateForUser,
  passTurn,
  pickCard,
  projectRoomStateForUser,
  revealMysteryCard,
  startDraftForRoom,
  validateAndSubmitPlayingXI,
} from '../engine/draftEngine.js';
import { calculateRequiredStacks, DEFAULT_COMPOSITION_RULES } from '../types.js';
import { broadcastRoomState } from '../socket.js';

export const roomsRouter = Router();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

roomsRouter.post('/', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const name = typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim().slice(0, 48)
      : `${user.displayName}'s Royal Arena`;
    const maxUsers = Math.min(10, Math.max(2, Number(req.body?.maxUsers) || 4));
    const passLimit = Math.min(50, Math.max(0, req.body?.passLimit !== undefined ? Number(req.body.passLimit) : 3));

    let code = generateRoomCode();
    while (await prisma.room.findUnique({ where: { code } })) {
      code = generateRoomCode();
    }

    const room = await prisma.room.create({
      data: {
        code,
        name,
        adminUserId: user.id,
        status: 'LOBBY',
        settings: {
          create: {
            maxUsers,
            passLimit,
            draftTimerSeconds: req.body?.draftTimerSeconds !== undefined ? Number(req.body.draftTimerSeconds) : 30,
            timerTimeoutPolicy: req.body?.timerTimeoutPolicy || 'AUTO_PASS',
            squadSize: 11,
            allowDuplicateOwnership: false,
            playerPoolCountries: 'ALL',
            playerPoolEras: 'ALL',
            playerPoolActiveStatus: 'ALL',
            compositionRules: JSON.stringify(DEFAULT_COMPOSITION_RULES),
          },
        },
        participants: {
          create: {
            userId: user.id,
            displayName: user.displayName,
            avatarSeed: user.avatarSeed,
            isAdmin: true,
            isReady: true,
            isConnected: true,
            draftOrder: 0,
          },
        },
      },
    });

    const state = await getRoomStateForUser(room.id, user.id);
    res.status(201).json({ state });
  } catch (err) {
    console.error('Create room error:', err);
    res.status(500).json({ error: 'Failed to create room.' });
  }
});

roomsRouter.post('/join', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Room code is required.' });
      return;
    }

    const room = await prisma.room.findUnique({
      where: { code },
      include: { settings: true, participants: true },
    });
    if (!room || !room.settings) {
      res.status(404).json({ error: `Room "${code}" not found.` });
      return;
    }

    const existing = room.participants.find((p) => p.userId === user.id);
    if (existing) {
      await prisma.roomParticipant.update({
        where: { id: existing.id },
        data: { isConnected: true, lastSeenAt: new Date(), displayName: user.displayName },
      });
      await broadcastRoomState(room.id);
      const state = await getRoomStateForUser(room.id, user.id);
      res.json({ state });
      return;
    }

    if (room.status !== 'LOBBY') {
      res.status(403).json({ error: 'Draft has already started in this room. Only existing participants may reconnect.' });
      return;
    }

    if (room.participants.length >= room.settings.maxUsers) {
      res.status(403).json({ error: `Room is at maximum capacity (${room.settings.maxUsers} participants).` });
      return;
    }

    await prisma.roomParticipant.create({
      data: {
        roomId: room.id,
        userId: user.id,
        displayName: user.displayName,
        avatarSeed: user.avatarSeed,
        isAdmin: false,
        isReady: false,
        isConnected: true,
        draftOrder: room.participants.length,
      },
    });

    await broadcastRoomState(room.id);
    const state = await getRoomStateForUser(room.id, user.id);
    res.json({ state });
  } catch (err) {
    console.error('Join room error:', err);
    res.status(500).json({ error: 'Failed to join room.' });
  }
});

roomsRouter.get('/:code', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code }, include: { participants: true } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const isMember = room.participants.some((p) => p.userId === req.user!.id);
    if (!isMember) {
      res.status(403).json({ error: 'Unauthorized room access. Please join using the room code first.' });
      return;
    }

    const state = await getRoomStateForUser(room.id, req.user!.id);
    const poolDiagnostics = room.status === 'LOBBY' ? await getEligiblePoolCounts(room.id) : null;
    res.json({ state, poolDiagnostics });
  } catch (err) {
    console.error('Get room error:', err);
    res.status(500).json({ error: 'Failed to load room.' });
  }
});

roomsRouter.post('/:code/leave', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code }, include: { participants: { orderBy: { draftOrder: 'asc' } } } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const participant = room.participants.find((p) => p.userId === req.user!.id);
    if (!participant) {
      res.status(400).json({ error: 'You are not in this room.' });
      return;
    }

    if (room.status !== 'LOBBY') {
      await prisma.roomParticipant.update({
        where: { id: participant.id },
        data: { isConnected: false },
      });
      await broadcastRoomState(room.id);
      res.json({ left: true, preservedProgress: true });
      return;
    }

    await prisma.roomParticipant.delete({ where: { id: participant.id } });

    const remaining = room.participants.filter((p) => p.id !== participant.id);
    if (remaining.length === 0) {
      await prisma.room.delete({ where: { id: room.id } });
      res.json({ left: true, roomClosed: true });
      return;
    }

    if (participant.isAdmin) {
      await prisma.room.update({ where: { id: room.id }, data: { adminUserId: remaining[0].userId } });
      await prisma.roomParticipant.update({ where: { id: remaining[0].id }, data: { isAdmin: true } });
    }

    await broadcastRoomState(room.id);
    res.json({ left: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to leave room.' });
  }
});

roomsRouter.post('/:code/ready', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code }, include: { participants: true } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const participant = room.participants.find((p) => p.userId === req.user!.id);
    if (!participant) {
      res.status(403).json({ error: 'Not a participant.' });
      return;
    }

    const nextReady = req.body?.isReady !== undefined ? Boolean(req.body.isReady) : !participant.isReady;
    await prisma.roomParticipant.update({ where: { id: participant.id }, data: { isReady: nextReady } });
    await broadcastRoomState(room.id);
    const state = await getRoomStateForUser(room.id, req.user!.id);
    res.json({ state });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle ready status.' });
  }
});

roomsRouter.patch('/:code/settings', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code }, include: { settings: true, participants: true } });
    if (!room || !room.settings) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (room.adminUserId !== req.user!.id) {
      res.status(403).json({ error: 'Only the room admin can change settings.' });
      return;
    }
    if (room.configLocked || room.status !== 'LOBBY') {
      res.status(409).json({ error: 'Game configuration is locked once the draft starts.' });
      return;
    }

    const b = req.body || {};
    const maxUsers = b.maxUsers !== undefined ? Math.min(10, Math.max(2, Number(b.maxUsers))) : room.settings.maxUsers;
    if (maxUsers < room.participants.length) {
      res.status(400).json({ error: `Cannot reduce max users below current joined participants (${room.participants.length}).` });
      return;
    }

    const passLimit = b.passLimit !== undefined ? Math.min(50, Math.max(0, Number(b.passLimit))) : room.settings.passLimit;
    const draftTimerSeconds = b.draftTimerSeconds !== undefined ? Math.min(180, Math.max(0, Number(b.draftTimerSeconds))) : room.settings.draftTimerSeconds;

    if (typeof b.name === 'string' && b.name.trim()) {
      await prisma.room.update({ where: { id: room.id }, data: { name: b.name.trim().slice(0, 48) } });
    }

    await prisma.roomSettings.update({
      where: { roomId: room.id },
      data: {
        maxUsers,
        passLimit,
        draftTimerSeconds,
        timerTimeoutPolicy: b.timerTimeoutPolicy || room.settings.timerTimeoutPolicy,
        playerPoolCountries: b.playerPoolCountries ? (b.playerPoolCountries === 'ALL' ? 'ALL' : JSON.stringify(b.playerPoolCountries)) : room.settings.playerPoolCountries,
        playerPoolEras: b.playerPoolEras ? (b.playerPoolEras === 'ALL' ? 'ALL' : JSON.stringify(b.playerPoolEras)) : room.settings.playerPoolEras,
        playerPoolActiveStatus: b.playerPoolActiveStatus || room.settings.playerPoolActiveStatus,
        compositionRules: b.compositionRules ? JSON.stringify(b.compositionRules) : room.settings.compositionRules,
      },
    });

    await broadcastRoomState(room.id);
    const state = await getRoomStateForUser(room.id, req.user!.id);
    const poolDiagnostics = await getEligiblePoolCounts(room.id);
    res.json({ state, poolDiagnostics, calculatedStacks: calculateRequiredStacks(maxUsers) });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

roomsRouter.post('/:code/start', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const state = await startDraftForRoom(room.id, req.user!.id);
    await broadcastRoomState(room.id, { type: 'DRAFT_STARTED' });
    res.json({ state });
  } catch (err: any) {
    console.error('Start draft error:', err);
    res.status(400).json({ error: err?.message || 'Failed to start draft.' });
  }
});

roomsRouter.post('/:code/reveal', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const result = await revealMysteryCard(room.id, req.user!.id);
    const snapshot = await broadcastRoomState(room.id, {
      type: result.emptyPool ? 'POOL_EMPTY' : 'CARD_REVEALED',
      category: result.category,
    });
    const state = snapshot ? projectRoomStateForUser(snapshot, req.user!.id) : await getRoomStateForUser(room.id, req.user!.id);
    res.json({ state, revealedCard: result.revealedCard, emptyPool: result.emptyPool });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to reveal mystery card.' });
  }
});

roomsRouter.post('/:code/pick', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const cardId = typeof req.body?.cardId === 'string' && req.body.cardId ? req.body.cardId : undefined;
    const result = await pickCard(room.id, req.user!.id, cardId);
    const snapshot = await broadcastRoomState(room.id, { type: 'CARD_PICKED', category: result.category });
    const state = snapshot ? projectRoomStateForUser(snapshot, req.user!.id) : await getRoomStateForUser(room.id, req.user!.id);
    res.json({ state });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to pick card.' });
  }
});

roomsRouter.post('/:code/pass', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const result = await passTurn(room.id, req.user!.id);
    const snapshot = await broadcastRoomState(room.id, {
      type: result.emptyPool ? 'POOL_EMPTY' : 'TURN_PASSED',
      by: result.passedBy,
    });
    const state = snapshot ? projectRoomStateForUser(snapshot, req.user!.id) : await getRoomStateForUser(room.id, req.user!.id);
    res.json({ state, nextRevealedCard: result.nextRevealedCard, emptyPool: result.emptyPool });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to pass turn.' });
  }
});

roomsRouter.post('/:code/next-set', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const result = await confirmNextSet(room.id, req.user!.id);
    const snapshot = await broadcastRoomState(room.id, {
      type: result.completedDraft ? 'DRAFT_COMPLETED' : result.unlockedCategory ? 'CATEGORY_UNLOCKED' : 'NEXT_SET_APPROVED',
      unlockedCategory: result.unlockedCategory,
    });
    const state = snapshot ? projectRoomStateForUser(snapshot, req.user!.id) : await getRoomStateForUser(room.id, req.user!.id);
    res.json({ state, result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to confirm Next Set.' });
  }
});

roomsRouter.post('/:code/playing-xi', requireUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = String(req.params.code).trim().toUpperCase();
    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const state = await validateAndSubmitPlayingXI(room.id, req.user!.id, req.body);
    await broadcastRoomState(room.id, { type: 'XI_SUBMITTED' });
    res.json({ state });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Invalid Playing XI submission.' });
  }
});

