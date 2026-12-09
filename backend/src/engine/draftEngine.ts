import { randomInt } from 'node:crypto';
import { prisma } from '../db.js';
import {
  calculateRequiredStacks,
  CompositionRules,
  DEFAULT_COMPOSITION_RULES,
  DRAFT_CATEGORIES,
  DraftCategory,
  getNextCategory,
} from '../types.js';

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw || raw === 'ALL') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getEligiblePoolCounts(roomId: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { settings: true, participants: true },
  });
  if (!room || !room.settings) throw new Error('Room not found');

  const countries = parseJsonSafe<string[] | null>(room.settings.playerPoolCountries, null);
  const eras = parseJsonSafe<string[] | null>(room.settings.playerPoolEras, null);
  const activeStatus = room.settings.playerPoolActiveStatus;

  const where: any = { isActiveInPool: true };
  if (countries && countries.length > 0) where.country = { in: countries };
  if (eras && eras.length > 0) where.cricketEra = { in: eras };
  if (activeStatus && activeStatus !== 'ALL') where.activeStatus = activeStatus;

  const grouped = await prisma.player.groupBy({
    by: ['primaryCategory'],
    where,
    _count: true,
  });

  const available: Record<DraftCategory, number> = {
    BATTER: 0,
    ALL_ROUNDER: 0,
    BOWLER: 0,
    WICKETKEEPER: 0,
  };
  for (const row of grouped) {
    if (row.primaryCategory in available) {
      available[row.primaryCategory as DraftCategory] = row._count;
    }
  }

  const userCount = Math.max(2, room.participants.length);
  const required = calculateRequiredStacks(userCount);
  const deficits: Array<{ category: DraftCategory; required: number; available: number }> = [];

  for (const cat of DRAFT_CATEGORIES) {
    if (available[cat] < required[cat]) {
      deficits.push({ category: cat, required: required[cat], available: available[cat] });
    }
  }

  return { available, required, deficits, sufficient: deficits.length === 0, userCount: room.participants.length };
}

export async function startDraftForRoom(roomId: string, adminUserId: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      settings: true,
      participants: { orderBy: { draftOrder: 'asc' } },
    },
  });

  if (!room || !room.settings) throw new Error('Room not found');
  if (room.adminUserId !== adminUserId) throw new Error('Only the room admin can start the draft');
  if (room.status !== 'LOBBY') throw new Error('Game has already started');
  if (room.participants.length < 2) throw new Error('At least 2 participants are required to start the draft');

  const poolCheck = await getEligiblePoolCounts(roomId);
  if (!poolCheck.sufficient) {
    const details = poolCheck.deficits
      .map((d) => `${d.category}: need ${d.required}, have ${d.available}`)
      .join('; ');
    throw new Error(`Insufficient eligible players for ${room.participants.length} participants (${details}). Expand player pool filters or add players before starting.`);
  }

  const countries = parseJsonSafe<string[] | null>(room.settings.playerPoolCountries, null);
  const eras = parseJsonSafe<string[] | null>(room.settings.playerPoolEras, null);
  const activeStatus = room.settings.playerPoolActiveStatus;

  const baseWhere: any = { isActiveInPool: true };
  if (countries && countries.length > 0) baseWhere.country = { in: countries };
  if (eras && eras.length > 0) baseWhere.cricketEra = { in: eras };
  if (activeStatus && activeStatus !== 'ALL') baseWhere.activeStatus = activeStatus;

  const userCount = room.participants.length;
  const required = calculateRequiredStacks(userCount);

  // Fetch & shuffle all 4 category pools outside the transaction to minimize lock/tx time
  const categoryCandidates = await Promise.all(
    DRAFT_CATEGORIES.map(async (cat) => {
      const candidates = await prisma.player.findMany({
        where: { ...baseWhere, primaryCategory: cat },
        select: { id: true },
      });
      const countNeeded = required[cat];
      const selected = shuffleArray(candidates).slice(0, countNeeded);
      if (selected.length < countNeeded) {
        throw new Error(`Insufficient players in ${cat}`);
      }
      return { cat, countNeeded, selected };
    })
  );

  const stackRows: Array<{
    roomId: string;
    category: string;
    playerId: string;
    stackOrder: number;
    isPicked: boolean;
    isDiscarded: boolean;
  }> = [];
  const categoryStateRows: Array<{
    roomId: string;
    category: string;
    stageOrder: number;
    status: string;
    totalCards: number;
    startedAt: Date | null;
  }> = [];

  categoryCandidates.forEach(({ cat, countNeeded, selected }, sIdx) => {
    selected.forEach((pl, idx) => {
      stackRows.push({
        roomId,
        category: cat,
        playerId: pl.id,
        stackOrder: idx,
        isPicked: false,
        isDiscarded: false,
      });
    });
    categoryStateRows.push({
      roomId,
      category: cat,
      stageOrder: sIdx + 1,
      status: sIdx === 0 ? 'ACTIVE' : 'LOCKED',
      totalCards: countNeeded,
      startedAt: sIdx === 0 ? new Date() : null,
    });
  });

  await prisma.$transaction(
    async (tx) => {
      await Promise.all(
        room.participants.map((p, i) =>
          tx.roomParticipant.update({
            where: { id: p.id },
            data: { draftOrder: i },
          })
        )
      );

      await tx.userSquad.deleteMany({ where: { roomId } });
      await tx.userSquad.createMany({
        data: room.participants.map((p) => ({
          roomId,
          participantId: p.id,
          totalDrafted: 0,
        })),
      });

      await tx.draftCardStack.createMany({ data: stackRows });
      await tx.draftCategoryState.createMany({ data: categoryStateRows });
      await tx.passUsage.createMany({
        data: room.participants.map((p) => ({
          roomId,
          participantId: p.id,
          category: 'BATTER',
          passesUsed: 0,
          passLimit: room.settings!.passLimit,
        })),
      });

      await tx.room.update({
        where: { id: roomId },
        data: {
          status: 'DRAFTING',
          currentCategory: 'BATTER',
          currentTurnIndex: 0,
          turnStartedAt: new Date(),
          currentRevealedCardId: null,
          currentRevealedParticipantId: null,
          configLocked: true,
        },
      });
    },
    { timeout: 25000, maxWait: 10000 }
  );

  return getRoomStateForUser(roomId, adminUserId);
}

async function computeNextTurnIndex(
  tx: any,
  roomId: string,
  category: DraftCategory,
  participants: Array<{ id: string; draftOrder: number }>,
  currentTurnIndex: number
): Promise<number> {
  const approvals = await tx.nextSetApproval.findMany({
    where: { roomId, category },
    select: { participantId: true },
  });
  const readyIds = new Set(approvals.map((a: any) => a.participantId));
  const total = participants.length;
  for (let offset = 1; offset <= total; offset++) {
    const candidateIdx = (currentTurnIndex + offset) % total;
    if (!readyIds.has(participants[candidateIdx].id)) {
      return candidateIdx;
    }
  }
  return currentTurnIndex;
}

export async function revealMysteryCard(roomId: string, userId: string) {
  return prisma.$transaction(
    async (tx) => {
      const room = await tx.room.findUnique({
        where: { id: roomId },
        include: {
          settings: true,
          participants: { orderBy: { draftOrder: 'asc' } },
        },
      });
      if (!room || !room.settings) throw new Error('Room not found');
      if (room.status !== 'DRAFTING' || !room.currentCategory) throw new Error('Draft is not currently active');

      const category = room.currentCategory as DraftCategory;
      const participant = room.participants.find((p) => p.userId === userId);
      if (!participant) throw new Error('You are not a participant in this room');

      const alreadyReady = await tx.nextSetApproval.findUnique({
        where: { roomId_participantId_category: { roomId, participantId: participant.id, category } },
      });
      if (alreadyReady) {
        throw new Error('You have already confirmed Next Set for this category.');
      }

      const activeParticipant = room.participants[room.currentTurnIndex];
      if (!activeParticipant || activeParticipant.id !== participant.id) {
        throw new Error(`It is currently ${activeParticipant?.displayName || 'another user'}'s turn.`);
      }

      // Idempotent restore if this participant already has a persisted revealed card
      if (room.currentRevealedCardId && room.currentRevealedParticipantId === participant.id) {
        const existingRevealed = await tx.draftCardStack.findUnique({
          where: { id: room.currentRevealedCardId },
          include: { player: { include: { image: true, stats: true } } },
        });
        if (
          existingRevealed &&
          existingRevealed.roomId === roomId &&
          existingRevealed.category === category &&
          !existingRevealed.isPicked &&
          !existingRevealed.isDiscarded
        ) {
          return { emptyPool: false, revealedCard: existingRevealed, category };
        }
      }

      const eligible = await tx.draftCardStack.findMany({
        where: { roomId, category, isPicked: false, isDiscarded: false },
        include: { player: { include: { image: true, stats: true } } },
      });

      if (eligible.length === 0) {
        await tx.room.update({
          where: { id: roomId },
          data: {
            currentRevealedCardId: null,
            currentRevealedParticipantId: null,
          },
        });
        return { emptyPool: true, revealedCard: null, category };
      }

      const chosen = eligible[randomInt(eligible.length)];

      await tx.room.update({
        where: { id: roomId },
        data: {
          currentRevealedCardId: chosen.id,
          currentRevealedParticipantId: participant.id,
        },
      });

      const turnCount = await tx.draftTurn.count({ where: { roomId } });
      await tx.draftTurn.create({
        data: {
          roomId,
          participantId: participant.id,
          category,
          turnNumber: turnCount + 1,
          action: 'REVEAL',
          cardId: chosen.id,
        },
      });

      return { emptyPool: false, revealedCard: chosen, category };
    },
    { timeout: 15000, maxWait: 10000 }
  );
}

export async function pickCard(roomId: string, userId: string, cardId?: string) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { id: roomId },
      include: {
        settings: true,
        participants: { orderBy: { draftOrder: 'asc' } },
      },
    });
    if (!room || !room.settings) throw new Error('Room not found');
    if (room.status !== 'DRAFTING' || !room.currentCategory) throw new Error('Draft is not currently active');

    const category = room.currentCategory as DraftCategory;
    const participant = room.participants.find((p) => p.userId === userId);
    if (!participant) throw new Error('You are not a participant in this room');

    const alreadyReady = await tx.nextSetApproval.findUnique({
      where: { roomId_participantId_category: { roomId, participantId: participant.id, category } },
    });
    if (alreadyReady) {
      throw new Error('You have already confirmed Next Set for this category and cannot pick more cards.');
    }

    const activeParticipant = room.participants[room.currentTurnIndex];
    if (!activeParticipant || activeParticipant.id !== participant.id) {
      throw new Error(`It is currently ${activeParticipant?.displayName || 'another user'}'s turn.`);
    }

    if (!room.currentRevealedCardId || room.currentRevealedParticipantId !== participant.id) {
      throw new Error('Reveal the mystery card first before picking a player.');
    }

    const targetCardId = room.currentRevealedCardId;
    if (cardId && cardId !== targetCardId) {
      throw new Error('Selected card does not match your currently revealed mystery card.');
    }

    const card = await tx.draftCardStack.findUnique({
      where: { id: targetCardId },
      include: { player: { include: { image: true, stats: true } } },
    });
    if (!card || card.roomId !== roomId || card.category !== category) {
      throw new Error('Revealed card does not belong to the active category stack.');
    }
    if (card.isPicked || card.isDiscarded) {
      throw new Error('This card is no longer available in the pool.');
    }

    // Atomic conditional update to prevent double-ownership race conditions
    const lockRes = await tx.draftCardStack.updateMany({
      where: { id: targetCardId, isPicked: false, isDiscarded: false },
      data: { isPicked: true },
    });
    if (lockRes.count !== 1) {
      throw new Error('Card was just claimed or discarded.');
    }

    const pickCount = await tx.draftCardOwnership.count({ where: { roomId } });

    await tx.draftCardOwnership.create({
      data: {
        roomId,
        participantId: participant.id,
        cardId: card.id,
        playerId: card.playerId,
        category,
        pickNumber: pickCount + 1,
      },
    });

    await tx.userSquad.upsert({
      where: { participantId: participant.id },
      update: { totalDrafted: { increment: 1 } },
      create: { roomId, participantId: participant.id, totalDrafted: 1 },
    });

    const turnCount = await tx.draftTurn.count({ where: { roomId } });
    await tx.draftTurn.create({
      data: {
        roomId,
        participantId: participant.id,
        category,
        turnNumber: turnCount + 1,
        action: 'PICK',
        cardId: card.id,
      },
    });

    const nextTurnIndex = await computeNextTurnIndex(
      tx,
      roomId,
      category,
      room.participants,
      room.currentTurnIndex
    );

    await tx.room.update({
      where: { id: roomId },
      data: {
        currentTurnIndex: nextTurnIndex,
        turnStartedAt: new Date(),
        currentRevealedCardId: null,
        currentRevealedParticipantId: null,
      },
    });

    return { pickedCard: card, category };
  }, { timeout: 15000, maxWait: 10000 });
}

export async function passTurn(roomId: string, userId: string, isTimeout = false) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { id: roomId },
      include: {
        settings: true,
        participants: { orderBy: { draftOrder: 'asc' } },
      },
    });
    if (!room || !room.settings) throw new Error('Room not found');
    if (room.status !== 'DRAFTING' || !room.currentCategory) throw new Error('Draft is not active');

    const category = room.currentCategory as DraftCategory;
    const participant = room.participants.find((p) => p.userId === userId);
    if (!participant) throw new Error('Participant not found');

    const alreadyReady = await tx.nextSetApproval.findUnique({
      where: { roomId_participantId_category: { roomId, participantId: participant.id, category } },
    });
    if (alreadyReady) throw new Error('You have already finalized this category.');

    const activeParticipant = room.participants[room.currentTurnIndex];
    if (!activeParticipant || activeParticipant.id !== participant.id) {
      throw new Error(`Not your turn. Current turn: ${activeParticipant?.displayName}`);
    }

    const passRecord = await tx.passUsage.upsert({
      where: { roomId_participantId_category: { roomId, participantId: participant.id, category } },
      update: {},
      create: {
        roomId,
        participantId: participant.id,
        category,
        passesUsed: 0,
        passLimit: room.settings.passLimit,
      },
    });

    if (!isTimeout) {
      if (!room.currentRevealedCardId || room.currentRevealedParticipantId !== participant.id) {
        throw new Error('Reveal a mystery card before passing.');
      }
      if (passRecord.passesUsed >= passRecord.passLimit) {
        throw new Error('NO PASSES LEFT — you must pick this revealed player.');
      }

      const discardedId = room.currentRevealedCardId;
      await tx.draftCardStack.updateMany({
        where: { id: discardedId, isPicked: false, isDiscarded: false },
        data: { isDiscarded: true },
      });

      await tx.passUsage.update({
        where: { id: passRecord.id },
        data: { passesUsed: { increment: 1 } },
      });

      const turnCount = await tx.draftTurn.count({ where: { roomId } });
      await tx.draftTurn.create({
        data: {
          roomId,
          participantId: participant.id,
          category,
          turnNumber: turnCount + 1,
          action: 'PASS',
          cardId: discardedId,
        },
      });

      // Immediately reveal a fresh random eligible card for the SAME participant (do NOT advance turn)
      const eligible = await tx.draftCardStack.findMany({
        where: { roomId, category, isPicked: false, isDiscarded: false },
        include: { player: { include: { image: true, stats: true } } },
      });

      if (eligible.length === 0) {
        await tx.room.update({
          where: { id: roomId },
          data: {
            currentRevealedCardId: null,
            currentRevealedParticipantId: null,
            turnStartedAt: new Date(),
          },
        });
        return {
          passedBy: participant.displayName,
          category,
          nextRevealedCard: null,
          emptyPool: true,
          advancedTurn: false,
        };
      }

      const nextCard = eligible[randomInt(eligible.length)];
      await tx.room.update({
        where: { id: roomId },
        data: {
          currentRevealedCardId: nextCard.id,
          currentRevealedParticipantId: participant.id,
          turnStartedAt: new Date(),
        },
      });

      await tx.draftTurn.create({
        data: {
          roomId,
          participantId: participant.id,
          category,
          turnNumber: turnCount + 2,
          action: 'REVEAL',
          cardId: nextCard.id,
        },
      });

      return {
        passedBy: participant.displayName,
        category,
        nextRevealedCard: nextCard,
        emptyPool: false,
        advancedTurn: false,
      };
    }

    // Server timeout auto-pass: discard any currently revealed card, consume pass if available, and advance turn
    if (room.currentRevealedCardId && room.currentRevealedParticipantId === participant.id) {
      await tx.draftCardStack.updateMany({
        where: { id: room.currentRevealedCardId, isPicked: false, isDiscarded: false },
        data: { isDiscarded: true },
      });
    }

    if (passRecord.passesUsed < passRecord.passLimit) {
      await tx.passUsage.update({
        where: { id: passRecord.id },
        data: { passesUsed: { increment: 1 } },
      });
    }

    const turnCount = await tx.draftTurn.count({ where: { roomId } });
    await tx.draftTurn.create({
      data: {
        roomId,
        participantId: participant.id,
        category,
        turnNumber: turnCount + 1,
        action: 'TIMEOUT_PASS',
        cardId: room.currentRevealedCardId,
      },
    });

    const nextTurnIndex = await computeNextTurnIndex(
      tx,
      roomId,
      category,
      room.participants,
      room.currentTurnIndex
    );

    await tx.room.update({
      where: { id: roomId },
      data: {
        currentTurnIndex: nextTurnIndex,
        turnStartedAt: new Date(),
        currentRevealedCardId: null,
        currentRevealedParticipantId: null,
      },
    });

    return {
      passedBy: participant.displayName,
      category,
      nextRevealedCard: null,
      emptyPool: false,
      advancedTurn: true,
    };
  }, { timeout: 15000, maxWait: 10000 });
}

export async function confirmNextSet(roomId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { id: roomId },
      include: {
        settings: true,
        participants: { orderBy: { draftOrder: 'asc' } },
      },
    });
    if (!room || !room.settings) throw new Error('Room not found');
    if (room.status !== 'DRAFTING' || !room.currentCategory) throw new Error('Draft is not active');

    const category = room.currentCategory as DraftCategory;
    const participant = room.participants.find((p) => p.userId === userId);
    if (!participant) throw new Error('Participant not found');

    const existing = await tx.nextSetApproval.findUnique({
      where: { roomId_participantId_category: { roomId, participantId: participant.id, category } },
    });
    if (!existing) {
      await tx.nextSetApproval.create({
        data: { roomId, participantId: participant.id, category },
      });

      const turnCount = await tx.draftTurn.count({ where: { roomId } });
      await tx.draftTurn.create({
        data: {
          roomId,
          participantId: participant.id,
          category,
          turnNumber: turnCount + 1,
          action: 'NEXT_SET',
        },
      });
    }

    const approvals = await tx.nextSetApproval.findMany({
      where: { roomId, category },
    });

    const allApproved = approvals.length >= room.participants.length;
    if (allApproved) {
      await tx.draftCategoryState.update({
        where: { roomId_category: { roomId, category } },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      const nextCat = getNextCategory(category);
      if (nextCat) {
        await tx.draftCategoryState.update({
          where: { roomId_category: { roomId, category: nextCat } },
          data: { status: 'ACTIVE', startedAt: new Date() },
        });

        // Fresh pass allowance for every participant in the new category
        await tx.passUsage.deleteMany({ where: { roomId, category: nextCat } });
        await tx.passUsage.createMany({
          data: room.participants.map((p) => ({
            roomId,
            participantId: p.id,
            category: nextCat,
            passesUsed: 0,
            passLimit: room.settings!.passLimit,
          })),
        });

        await tx.room.update({
          where: { id: roomId },
          data: {
            currentCategory: nextCat,
            currentTurnIndex: 0,
            turnStartedAt: new Date(),
            currentRevealedCardId: null,
            currentRevealedParticipantId: null,
          },
        });

        return { unlockedCategory: nextCat, completedDraft: false, approvalCount: approvals.length, totalParticipants: room.participants.length };
      } else {
        // All 4 categories finished -> Unlock Squad Builder
        await tx.room.update({
          where: { id: roomId },
          data: {
            status: 'SQUAD_BUILDER',
            currentCategory: null,
            turnStartedAt: null,
            currentRevealedCardId: null,
            currentRevealedParticipantId: null,
          },
        });
        return { unlockedCategory: null, completedDraft: true, approvalCount: approvals.length, totalParticipants: room.participants.length };
      }
    } else {
      // If it was this participant's turn, clear any unpicked revealed card and advance turn to next non-ready participant
      const activeParticipant = room.participants[room.currentTurnIndex];
      const clearReveal =
        room.currentRevealedParticipantId === participant.id
          ? { currentRevealedCardId: null, currentRevealedParticipantId: null }
          : {};
      if (activeParticipant && activeParticipant.id === participant.id) {
        const nextTurnIndex = await computeNextTurnIndex(
          tx,
          roomId,
          category,
          room.participants,
          room.currentTurnIndex
        );
        await tx.room.update({
          where: { id: roomId },
          data: { currentTurnIndex: nextTurnIndex, turnStartedAt: new Date(), ...clearReveal },
        });
      } else if (Object.keys(clearReveal).length > 0) {
        await tx.room.update({
          where: { id: roomId },
          data: clearReveal,
        });
      }
      return { unlockedCategory: null, completedDraft: false, approvalCount: approvals.length, totalParticipants: room.participants.length };
    }
  }, { timeout: 15000, maxWait: 10000 });
}

export async function validateAndSubmitPlayingXI(
  roomId: string,
  userId: string,
  payload: {
    teamName: string;
    captainPlayerId: string;
    viceCaptainPlayerId: string;
    wicketkeeperPlayerId: string;
    slots: Array<{
      playerId: string;
      battingOrder: number;
      fieldZone: string;
      posX: number;
      posY: number;
    }>;
  }
) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { settings: true, participants: true },
  });
  if (!room || !room.settings) throw new Error('Room not found');
  if (room.status !== 'SQUAD_BUILDER' && room.status !== 'COMPLETED') {
    throw new Error('Squad Builder is not unlocked yet. Complete all four draft categories first.');
  }

  const participant = room.participants.find((p) => p.userId === userId);
  if (!participant) throw new Error('You are not a participant in this room');

  const slots = payload.slots || [];
  if (slots.length !== 11) {
    throw new Error(`Playing XI must contain exactly 11 players (received ${slots.length}).`);
  }

  const playerIds = slots.map((s) => s.playerId);
  if (new Set(playerIds).size !== 11) {
    throw new Error('Duplicate players are not allowed in the Playing XI.');
  }

  const owned = await prisma.draftCardOwnership.findMany({
    where: { roomId, participantId: participant.id, playerId: { in: playerIds } },
    include: { player: true },
  });
  if (owned.length !== 11) {
    throw new Error('All 11 players must be drafted players owned by you in this room.');
  }

  if (!playerIds.includes(payload.captainPlayerId)) {
    throw new Error('Captain must be one of your selected 11 players.');
  }
  if (!playerIds.includes(payload.viceCaptainPlayerId)) {
    throw new Error('Vice-captain must be one of your selected 11 players.');
  }
  if (payload.captainPlayerId === payload.viceCaptainPlayerId) {
    throw new Error('Vice-captain must be a different player from the Captain.');
  }
  if (!playerIds.includes(payload.wicketkeeperPlayerId)) {
    throw new Error('Designated Wicketkeeper must be one of your selected 11 players.');
  }

  // Enforce room composition rules
  const rules = parseJsonSafe<CompositionRules>(room.settings.compositionRules, DEFAULT_COMPOSITION_RULES);
  const counts = { BATTER: 0, ALL_ROUNDER: 0, BOWLER: 0, WICKETKEEPER: 0 };
  for (const o of owned) {
    const cat = o.player.primaryCategory as DraftCategory;
    if (cat in counts) counts[cat]++;
  }
  if (counts.BATTER < rules.minBatters) {
    throw new Error(`Composition rule requires at least ${rules.minBatters} Batters (selected ${counts.BATTER}).`);
  }
  if (counts.ALL_ROUNDER < rules.minAllRounders) {
    throw new Error(`Composition rule requires at least ${rules.minAllRounders} All-rounders (selected ${counts.ALL_ROUNDER}).`);
  }
  if (counts.BOWLER < rules.minBowlers) {
    throw new Error(`Composition rule requires at least ${rules.minBowlers} Bowlers (selected ${counts.BOWLER}).`);
  }
  if (counts.WICKETKEEPER < rules.minWicketkeepers) {
    throw new Error(`Composition rule requires at least ${rules.minWicketkeepers} Wicketkeepers (selected ${counts.WICKETKEEPER}).`);
  }

  const teamName = payload.teamName?.trim() || `${participant.displayName}'s Royal XI`;

  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.playingXI.findUnique({ where: { participantId: participant.id } });
      let playingXIId: string;
      if (existing) {
        await tx.playingXISlot.deleteMany({ where: { playingXIId: existing.id } });
        await tx.playingXI.update({
          where: { id: existing.id },
          data: {
            teamName,
            captainPlayerId: payload.captainPlayerId,
            viceCaptainPlayerId: payload.viceCaptainPlayerId,
            wicketkeeperPlayerId: payload.wicketkeeperPlayerId,
            submittedAt: new Date(),
          },
        });
        playingXIId = existing.id;
      } else {
        const created = await tx.playingXI.create({
          data: {
            roomId,
            participantId: participant.id,
            teamName,
            captainPlayerId: payload.captainPlayerId,
            viceCaptainPlayerId: payload.viceCaptainPlayerId,
            wicketkeeperPlayerId: payload.wicketkeeperPlayerId,
          },
        });
        playingXIId = created.id;
      }

      await tx.playingXISlot.createMany({
        data: slots.map((s) => ({
          playingXIId,
          playerId: s.playerId,
          battingOrder: s.battingOrder,
          fieldZone: s.fieldZone,
          posX: s.posX,
          posY: s.posY,
        })),
      });

      const totalSubmitted = await tx.playingXI.count({ where: { roomId } });
      if (totalSubmitted >= room.participants.length) {
        await tx.room.update({ where: { id: roomId }, data: { status: 'COMPLETED' } });
      }
    },
    { timeout: 20000, maxWait: 10000 }
  );

  return getRoomStateForUser(roomId, userId);
}

export async function fetchRoomSnapshot(roomId: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      settings: true,
      participants: { orderBy: { draftOrder: 'asc' } },
      categoryStates: { orderBy: { stageOrder: 'asc' } },
      passUsages: true,
      nextSetApprovals: true,
      ownerships: {
        include: {
          player: { include: { image: true, stats: true } },
        },
        orderBy: { pickNumber: 'asc' },
      },
      playingXIs: {
        include: {
          slots: {
            include: { player: { include: { image: true, stats: true } } },
            orderBy: { battingOrder: 'asc' },
          },
        },
      },
    },
  });

  if (!room) return null;

  const currentCat = room.currentCategory as DraftCategory | null;
  const totalRemainingInCategory =
    room.status === 'DRAFTING' && currentCat
      ? await prisma.draftCardStack.count({
          where: { roomId, category: currentCat, isPicked: false, isDiscarded: false },
        })
      : 0;

  let currentRevealedCard: Awaited<ReturnType<typeof prisma.draftCardStack.findUnique>> | null = null;
  if (room.status === 'DRAFTING' && currentCat && room.currentRevealedCardId) {
    const candidate = await prisma.draftCardStack.findUnique({
      where: { id: room.currentRevealedCardId },
      include: { player: { include: { image: true, stats: true } } },
    });
    if (
      candidate &&
      candidate.roomId === roomId &&
      candidate.category === currentCat &&
      !candidate.isPicked &&
      !candidate.isDiscarded
    ) {
      currentRevealedCard = candidate;
    }
  }

  const activeTurnParticipant = room.status === 'DRAFTING' ? room.participants[room.currentTurnIndex] || null : null;

  const participantSummaries = room.participants.map((p) => {
    const ownedInRoom = room.ownerships.filter((o) => o.participantId === p.id);
    const passRecord = currentCat
      ? room.passUsages.find((pu) => pu.participantId === p.id && pu.category === currentCat)
      : undefined;
    const isNextSetReady = currentCat
      ? room.nextSetApprovals.some((a) => a.participantId === p.id && a.category === currentCat)
      : false;
    const hasSubmittedXI = room.playingXIs.some((xi) => xi.participantId === p.id);

    const passLimit = passRecord?.passLimit ?? room.settings?.passLimit ?? 3;
    const passesUsed = passRecord?.passesUsed ?? 0;

    return {
      id: p.id,
      userId: p.userId,
      displayName: p.displayName,
      avatarSeed: p.avatarSeed,
      isAdmin: p.isAdmin,
      isReady: p.isReady,
      isConnected: p.isConnected,
      draftOrder: p.draftOrder,
      pickedCount: ownedInRoom.length,
      categoryCounts: {
        BATTER: ownedInRoom.filter((o) => o.category === 'BATTER').length,
        ALL_ROUNDER: ownedInRoom.filter((o) => o.category === 'ALL_ROUNDER').length,
        BOWLER: ownedInRoom.filter((o) => o.category === 'BOWLER').length,
        WICKETKEEPER: ownedInRoom.filter((o) => o.category === 'WICKETKEEPER').length,
      },
      passesRemaining: Math.max(0, passLimit - passesUsed),
      passesUsed,
      passLimit,
      isNextSetReady,
      hasSubmittedXI,
    };
  });

  const galleryTeams =
    room.status === 'SQUAD_BUILDER' || room.status === 'COMPLETED'
      ? room.playingXIs.map((xi) => {
          const owner = room.participants.find((p) => p.id === xi.participantId);
          return {
            id: xi.id,
            participantId: xi.participantId,
            ownerName: owner?.displayName || 'Unknown',
            ownerAvatar: owner?.avatarSeed || '1',
            teamName: xi.teamName,
            captainPlayerId: xi.captainPlayerId,
            viceCaptainPlayerId: xi.viceCaptainPlayerId,
            wicketkeeperPlayerId: xi.wicketkeeperPlayerId,
            submittedAt: xi.submittedAt,
            slots: xi.slots,
          };
        })
      : [];

  const approvalCount = currentCat
    ? room.nextSetApprovals.filter((a) => a.category === currentCat).length
    : 0;

  return {
    room,
    participantSummaries,
    activeTurnParticipant,
    currentRevealedCard,
    totalRemainingInCategory,
    approvalCount,
    galleryTeams,
  };
}

export function projectRoomStateForUser(
  snapshot: NonNullable<Awaited<ReturnType<typeof fetchRoomSnapshot>>>,
  userId?: string
) {
  const {
    room,
    participantSummaries,
    activeTurnParticipant,
    currentRevealedCard,
    totalRemainingInCategory,
    approvalCount,
    galleryTeams,
  } = snapshot;

  const currentParticipant = userId ? room.participants.find((p) => p.userId === userId) : undefined;

  // Privacy guard (Section 12): Only send current user's own drafted players during DRAFTING
  const myDraftedCards = currentParticipant
    ? room.ownerships
        .filter((o) => o.participantId === currentParticipant.id)
        .map((o) => ({
          ownershipId: o.id,
          cardId: o.cardId,
          category: o.category,
          pickNumber: o.pickNumber,
          player: o.player,
        }))
    : [];

  return {
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      adminUserId: room.adminUserId,
      status: room.status,
      currentCategory: room.currentCategory,
      currentTurnIndex: room.currentTurnIndex,
      turnStartedAt: room.turnStartedAt,
      configLocked: room.configLocked,
    },
    settings: room.settings
      ? {
          ...room.settings,
          playerPoolCountries: parseJsonSafe<string[] | 'ALL'>(room.settings.playerPoolCountries, 'ALL'),
          playerPoolEras: parseJsonSafe<string[] | 'ALL'>(room.settings.playerPoolEras, 'ALL'),
          compositionRules: parseJsonSafe<CompositionRules>(room.settings.compositionRules, DEFAULT_COMPOSITION_RULES),
        }
      : null,
    participants: participantSummaries,
    me: currentParticipant ? participantSummaries.find((p) => p.id === currentParticipant.id) || null : null,
    activeTurnParticipantId: activeTurnParticipant?.id || null,
    activeTurnUserId: activeTurnParticipant?.userId || null,
    categoryStates: room.categoryStates,
    currentRevealedCard:
      currentRevealedCard &&
      currentParticipant &&
      room.currentRevealedParticipantId === currentParticipant.id
        ? currentRevealedCard
        : null,
    isCardRevealed: Boolean(currentRevealedCard),
    emptyPool:
      room.status === 'DRAFTING' &&
      totalRemainingInCategory === 0 &&
      !currentRevealedCard,
    totalRemainingInCategory,
    approvalCount,
    myDraftedCards,
    galleryTeams,
  };
}

export async function getRoomStateForUser(roomId: string, userId?: string) {
  const snapshot = await fetchRoomSnapshot(roomId);
  if (!snapshot) return null;
  return projectRoomStateForUser(snapshot, userId);
}

