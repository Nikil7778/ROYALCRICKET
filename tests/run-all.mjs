import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { io } = require('socket.io-client');

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:4000';
const ADMIN_KEY = process.env.ADMIN_KEY || 'royal-arena-admin-2026';

async function api(path, { method = 'GET', token, adminKey, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-session-token'] = token;
  if (adminKey) headers['x-admin-key'] = adminKey;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function createSession(displayName) {
  const res = await api('/api/auth/session', { method: 'POST', body: { displayName } });
  assert.equal(res.status, 201, `Expected 201 creating session for ${displayName}`);
  return res.data.user;
}

async function revealAndPick(roomCode, userToken) {
  const rev = await api(`/api/rooms/${roomCode}/reveal`, { method: 'POST', token: userToken });
  assert.equal(rev.status, 200, `Reveal failed: ${JSON.stringify(rev.data)}`);
  assert.equal(rev.data.emptyPool, false);
  assert.ok(rev.data.revealedCard?.id, 'Expected revealedCard.id');
  const pk = await api(`/api/rooms/${roomCode}/pick`, {
    method: 'POST',
    token: userToken,
    body: { cardId: rev.data.revealedCard.id },
  });
  assert.equal(pk.status, 200, `Pick failed: ${JSON.stringify(pk.data)}`);
  return { card: rev.data.revealedCard, state: pk.data.state };
}

async function runTests() {
  console.log('=== ROYAL CRICKET DRAFT ARENA — MYSTERY CARD MULTIPLAYER VERIFICATION SUITE ===');

  const health = await api('/api/health');
  assert.equal(health.status, 200);
  console.log('✓ Health check passed');

  // Verify seeded database counts
  const meta = await api('/api/players/meta');
  assert.equal(meta.status, 200);
  const catMap = Object.fromEntries(meta.data.categories.map((c) => [c.category, c.count]));
  console.log('Database Pool Counts:', catMap, 'Total:', meta.data.total);
  assert.ok((catMap.BATTER || 0) >= 120, `Need >= 120 batters for 10-user room, got ${catMap.BATTER}`);
  assert.ok((catMap.ALL_ROUNDER || 0) >= 120, `Need >= 120 all-rounders for 10-user room, got ${catMap.ALL_ROUNDER}`);
  assert.ok((catMap.BOWLER || 0) >= 120, `Need >= 120 bowlers for 10-user room, got ${catMap.BOWLER}`);
  assert.ok((catMap.WICKETKEEPER || 0) >= 50, `Need >= 50 wicketkeepers for 10-user room, got ${catMap.WICKETKEEPER}`);
  console.log('✓ Player database meets 10-user (410-card) uniqueness threshold');

  // TEST 1..11: 2-User Full Mystery Card Draft -> Pass & Discard -> Persistence -> Squad -> Playing XI
  console.log('\n--- MYSTERY DRAFT LIFECYCLE TESTS (2-User Room) ---');
  const u1 = await createSession('King Arthur');
  const u2 = await createSession('Queen Guinevere');

  const createRes = await api('/api/rooms', {
    method: 'POST',
    token: u1.sessionToken,
    body: { name: 'Mystery Duel Arena', maxUsers: 2, passLimit: 2 },
  });
  assert.equal(createRes.status, 201);
  const roomCode2 = createRes.data.state.room.code;

  const patchRes = await api(`/api/rooms/${roomCode2}/settings`, {
    method: 'PATCH',
    token: u1.sessionToken,
    body: { passLimit: 2, draftTimerSeconds: 0 },
  });
  assert.equal(patchRes.status, 200);

  const joinRes2 = await api('/api/rooms/join', {
    method: 'POST',
    token: u2.sessionToken,
    body: { code: roomCode2 },
  });
  assert.equal(joinRes2.status, 200);

  const nonAdminSettings = await api(`/api/rooms/${roomCode2}/settings`, {
    method: 'PATCH',
    token: u2.sessionToken,
    body: { passLimit: 10 },
  });
  assert.equal(nonAdminSettings.status, 403, 'Non-admin must be blocked from updating settings');

  // Start draft
  const startRes2 = await api(`/api/rooms/${roomCode2}/start`, {
    method: 'POST',
    token: u1.sessionToken,
  });
  assert.equal(startRes2.status, 200);
  const stateU1Start = startRes2.data.state;
  assert.equal(stateU1Start.room.status, 'DRAFTING');
  assert.equal(stateU1Start.room.currentCategory, 'BATTER');
  assert.equal(stateU1Start.totalRemainingInCategory, 24, '2 users * 12 = 24 Batters');
  assert.equal(stateU1Start.availableCards, undefined, 'Hidden pool: availableCards list must NEVER be exposed');
  assert.equal(stateU1Start.currentRevealedCard, null, 'Mystery card starts face-down');
  const catTotals = Object.fromEntries(stateU1Start.categoryStates.map((c) => [c.category, c.totalCards]));
  assert.deepEqual(catTotals, { BATTER: 24, ALL_ROUNDER: 24, BOWLER: 24, WICKETKEEPER: 10 });
  console.log('✓ Test 1 (Mystery): Full player list removed; only single sealed mystery card + remaining count');

  // Connect Socket.IO for both users
  const sock1 = io(BASE_URL, { auth: { sessionToken: u1.sessionToken }, transports: ['websocket'] });
  const sock2 = io(BASE_URL, { auth: { sessionToken: u2.sessionToken }, transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => sock1.emit('room:subscribe', { code: roomCode2 }, r)),
    new Promise((r) => sock2.emit('room:subscribe', { code: roomCode2 }, r)),
  ]);

  let u2LastSocketState = null;
  sock2.on('room:state', ({ state }) => {
    u2LastSocketState = state;
  });

  // Out-of-turn reveal and pass-before-reveal rejections
  const outOfTurnReveal = await api(`/api/rooms/${roomCode2}/reveal`, { method: 'POST', token: u2.sessionToken });
  assert.equal(outOfTurnReveal.status, 400, 'Out-of-turn reveal must be rejected');

  const passBeforeReveal = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u1.sessionToken });
  assert.equal(passBeforeReveal.status, 400, 'Cannot pass before revealing a card');

  const pickBeforeReveal = await api(`/api/rooms/${roomCode2}/pick`, { method: 'POST', token: u1.sessionToken });
  assert.equal(pickBeforeReveal.status, 400, 'Cannot pick before revealing a card');

  // U1 clicks mystery card to reveal 1 random eligible player
  const revU1 = await api(`/api/rooms/${roomCode2}/reveal`, { method: 'POST', token: u1.sessionToken });
  assert.equal(revU1.status, 200);
  const revealedCard1 = revU1.data.revealedCard;
  assert.ok(revealedCard1?.id, 'Reveal returns one eligible card');
  assert.equal(revealedCard1.category, 'BATTER');
  assert.equal(revU1.data.state.currentRevealedCard?.id, revealedCard1.id);
  console.log('✓ Test 2 (Mystery): Clicking mystery card reveals 1 random eligible player');

  // Browser refresh preserves exact same revealed card; opponent does NOT see revealed player details
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(u2LastSocketState?.isCardRevealed, true);
  assert.equal(u2LastSocketState?.currentRevealedCard, null, 'Opponent cannot peek revealed card details');

  const refreshedU1 = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
  assert.equal(refreshedU1.status, 200);
  assert.equal(refreshedU1.data.state.currentRevealedCard?.id, revealedCard1.id, 'Refresh must preserve revealed card');

  const repeatRevealU1 = await api(`/api/rooms/${roomCode2}/reveal`, { method: 'POST', token: u1.sessionToken });
  assert.equal(repeatRevealU1.status, 200);
  assert.equal(repeatRevealU1.data.revealedCard?.id, revealedCard1.id, 'Re-revealing before Pick/Pass returns same card');
  console.log('✓ Test 7 (Mystery): Browser refresh preserves currently revealed card & multiplayer sync');

  // U1 clicks Pick -> saves player, removes from pool, clears reveal, advances turn to U2
  const pickU1_1 = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u1.sessionToken,
    body: { cardId: revealedCard1.id },
  });
  assert.equal(pickU1_1.status, 200);
  assert.equal(pickU1_1.data.state.totalRemainingInCategory, 23);
  assert.equal(pickU1_1.data.state.activeTurnUserId, u2.id, 'Pick must advance turn to U2');
  assert.equal(pickU1_1.data.state.currentRevealedCard, null);

  // Another participant cannot claim the same player even if sending cardId
  const revU2_1 = await api(`/api/rooms/${roomCode2}/reveal`, { method: 'POST', token: u2.sessionToken });
  assert.equal(revU2_1.status, 200);
  const u2CardA = revU2_1.data.revealedCard;
  assert.notEqual(u2CardA.id, revealedCard1.id, 'Already picked player cannot be revealed to U2');

  const stealAttempt = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u2.sessionToken,
    body: { cardId: revealedCard1.id },
  });
  assert.equal(stealAttempt.status, 400, 'Another participant cannot pick U1s owned or non-revealed card');
  console.log('✓ Test 5 & 6 (Mystery): Pick assigns player, advances turn, and prevents duplicate claims');

  // Test 3 & 4 (Mystery): Pass consumes 1 pass, discards revealed card, stays on U2's SAME turn, reveals new card
  const discardedIds = new Set([u2CardA.id]);
  const passU2_1 = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u2.sessionToken });
  assert.equal(passU2_1.status, 200);
  assert.equal(passU2_1.data.state.me.passesRemaining, 1, 'Pass 1 must consume 1 allowance');
  assert.equal(passU2_1.data.state.activeTurnUserId, u2.id, 'Pass must NOT advance turn to another participant');
  assert.equal(passU2_1.data.state.totalRemainingInCategory, 22, 'Discarded card removed from available pool count');
  const u2CardB = passU2_1.data.nextRevealedCard;
  assert.ok(u2CardB?.id && !discardedIds.has(u2CardB.id), 'Pass must reveal a new undiscarded card');
  discardedIds.add(u2CardB.id);

  // Refresh after pass preserves the new revealed card u2CardB
  const refreshAfterPass = await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken });
  assert.equal(refreshAfterPass.data.state.currentRevealedCard?.id, u2CardB.id);

  // U2 passes a 2nd time -> 0 passes left, reveals u2CardC, still U2's turn
  const passU2_2 = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u2.sessionToken });
  assert.equal(passU2_2.status, 200);
  assert.equal(passU2_2.data.state.me.passesRemaining, 0, 'Pass 2 leaves 0 passes');
  assert.equal(passU2_2.data.state.activeTurnUserId, u2.id, 'Still U2 turn after 2nd pass');
  assert.equal(passU2_2.data.state.totalRemainingInCategory, 21);
  const u2CardC = passU2_2.data.nextRevealedCard;
  assert.ok(u2CardC?.id && !discardedIds.has(u2CardC.id), 'Passed cards cannot appear again in same category');
  discardedIds.add(u2CardC.id);

  // U2 tries a 3rd pass when 0 passes left -> blocked! Preserves turn, pass count 0, and currentRevealedCard u2CardC
  const passU2_3 = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u2.sessionToken });
  assert.equal(passU2_3.status, 400, 'Cannot pass when 0 passes left');
  const afterFailedPass = await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken });
  assert.equal(afterFailedPass.data.state.activeTurnUserId, u2.id);
  assert.equal(afterFailedPass.data.state.me.passesRemaining, 0);
  assert.equal(afterFailedPass.data.state.currentRevealedCard?.id, u2CardC.id);
  console.log('✓ Test 3 & 4 (Mystery): Pass consumes 1, stays on same turn, discards card & enforces NO PASSES LEFT');

  // U2 picks u2CardC -> turn advances to U1
  const pickU2_1 = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u2.sessionToken,
    body: { cardId: u2CardC.id },
  });
  assert.equal(pickU2_1.status, 200);
  assert.equal(pickU2_1.data.state.activeTurnUserId, u1.id);

  // Verify remaining pool never contains discardedIds across alternating turns
  for (let i = 0; i < 3; i++) {
    const p1 = await revealAndPick(roomCode2, u1.sessionToken);
    assert.ok(!discardedIds.has(p1.card.id), 'U1 must never receive card discarded by U2 in same category');
    const p2 = await revealAndPick(roomCode2, u2.sessionToken);
    assert.ok(!discardedIds.has(p2.card.id), 'U2 must never receive previously discarded card');
  }
  const pickU1_finalBat = await revealAndPick(roomCode2, u1.sessionToken);
  assert.ok(!discardedIds.has(pickU1_finalBat.card.id));

  // Verify privacy & counts before Next Set (U1 has 5 batters, U2 has 4)
  const privacyCheck = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
  assert.equal(privacyCheck.data.state.galleryTeams.length, 0);
  assert.equal(privacyCheck.data.state.myDraftedCards.length, 5);

  // Next Set synchronization
  const nextU1 = await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u1.sessionToken });
  assert.equal(nextU1.status, 200);
  assert.equal(nextU1.data.state.room.currentCategory, 'BATTER', 'Single approval must NOT unlock next category');

  const revealAfterNext = await api(`/api/rooms/${roomCode2}/reveal`, { method: 'POST', token: u1.sessionToken });
  assert.equal(revealAfterNext.status, 400, 'Cannot reveal after confirming Next Set');

  const nextU2 = await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u2.sessionToken });
  assert.equal(nextU2.status, 200);
  assert.equal(nextU2.data.state.room.currentCategory, 'ALL_ROUNDER');
  assert.equal(nextU2.data.state.me.passesRemaining, 2, 'Pass allowance must reset when new category starts');
  console.log('✓ Test 8 (Mystery) & Next Set: Pass limits reset per category & both approvals required');

  // Reconnection preservation check
  sock2.disconnect();
  await new Promise((r) => setTimeout(r, 120));
  const afterRefreshU2 = await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken });
  assert.equal(afterRefreshU2.status, 200);
  assert.equal(afterRefreshU2.data.state.myDraftedCards.length, 4);
  const sock2Reconnect = io(BASE_URL, { auth: { sessionToken: u2.sessionToken }, transports: ['websocket'] });
  const resub = await new Promise((r) => sock2Reconnect.emit('room:subscribe', { code: roomCode2 }, r));
  assert.equal(resub.ok, true);
  console.log('✓ Test 9 (Mystery): Socket.IO reconnection & multiplayer sync verified');

  // Complete remaining categories: All-Rounders (2 each), Bowlers (4 each), Wicketkeepers (drain all 10 cards to also verify empty pool!)
  async function draftRound(picksPerUser, expectedCategory) {
    const cur = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
    assert.equal(cur.data.state.room.currentCategory, expectedCategory);
    for (let round = 0; round < picksPerUser; round++) {
      for (const actor of [u1, u2]) {
        const st = await api(`/api/rooms/${roomCode2}`, { token: actor.sessionToken });
        const turnUser = st.data.state.activeTurnUserId === u1.id ? u1 : u2;
        await revealAndPick(roomCode2, turnUser.sessionToken);
      }
    }
  }

  await draftRound(2, 'ALL_ROUNDER');
  await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u1.sessionToken });
  await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u2.sessionToken });

  await draftRound(4, 'BOWLER');
  await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u1.sessionToken });
  await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u2.sessionToken });

  // Wicketkeeper pool has 10 cards total -> draft all 5 per user (10 total) then test Empty Pool graceful handling!
  await draftRound(5, 'WICKETKEEPER');
  const wkStateBeforeEmpty = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
  assert.equal(wkStateBeforeEmpty.data.state.totalRemainingInCategory, 0);
  assert.equal(wkStateBeforeEmpty.data.state.emptyPool, true);

  const emptyReveal = await api(`/api/rooms/${roomCode2}/reveal`, { method: 'POST', token: u1.sessionToken });
  assert.equal(emptyReveal.status, 200, 'Empty pool reveal must not crash');
  assert.equal(emptyReveal.data.emptyPool, true);
  assert.equal(emptyReveal.data.revealedCard, null);
  console.log('✓ Empty pool handled safely without crashes or duplicate cards');

  await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u1.sessionToken });
  const doneWK = await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u2.sessionToken });
  assert.equal(doneWK.data.state.room.status, 'SQUAD_BUILDER', 'All 4 stages complete should unlock SQUAD_BUILDER');
  console.log('✓ Test 10 (Mystery): All 4 categories work & unlock SQUAD_BUILDER');

  // Test 11: Squad Builder & Playing XI Validation
  const u1Cards = (await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken })).data.state.myDraftedCards;
  const xiCards = [
    ...u1Cards.filter((c) => c.category === 'BATTER').slice(0, 4),
    ...u1Cards.filter((c) => c.category === 'WICKETKEEPER').slice(0, 1),
    ...u1Cards.filter((c) => c.category === 'ALL_ROUNDER').slice(0, 2),
    ...u1Cards.filter((c) => c.category === 'BOWLER').slice(0, 4),
  ];
  assert.equal(xiCards.length, 11);

  const badXI = await api(`/api/rooms/${roomCode2}/playing-xi`, {
    method: 'POST',
    token: u1.sessionToken,
    body: {
      teamName: 'Camelot Royals',
      captainPlayerId: xiCards[0].player.id,
      viceCaptainPlayerId: xiCards[0].player.id,
      wicketkeeperPlayerId: xiCards[4].player.id,
      slots: xiCards.map((c, idx) => ({
        playerId: c.player.id,
        battingOrder: idx + 1,
        fieldZone: c.category === 'WICKETKEEPER' ? 'WICKETKEEPER' : 'OPENER',
        posX: 50,
        posY: 50,
      })),
    },
  });
  assert.equal(badXI.status, 400, 'Same Captain and Vice-Captain must fail validation');

  const goodXI1 = await api(`/api/rooms/${roomCode2}/playing-xi`, {
    method: 'POST',
    token: u1.sessionToken,
    body: {
      teamName: 'Camelot Royals',
      captainPlayerId: xiCards[0].player.id,
      viceCaptainPlayerId: xiCards[1].player.id,
      wicketkeeperPlayerId: xiCards[4].player.id,
      slots: xiCards.map((c, idx) => ({
        playerId: c.player.id,
        battingOrder: idx + 1,
        fieldZone: c.category === 'WICKETKEEPER' ? 'WICKETKEEPER' : c.category === 'BOWLER' ? 'BOWLER' : 'OPENER',
        posX: 20 + idx * 5,
        posY: 50,
      })),
    },
  });
  assert.equal(goodXI1.status, 200);
  assert.equal(goodXI1.data.state.galleryTeams.length, 1);

  const u2Cards = (await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken })).data.state.myDraftedCards;
  const xi2 = [
    ...u2Cards.filter((c) => c.category === 'BATTER').slice(0, 3),
    ...u2Cards.filter((c) => c.category === 'WICKETKEEPER').slice(0, 2),
    ...u2Cards.filter((c) => c.category === 'ALL_ROUNDER').slice(0, 2),
    ...u2Cards.filter((c) => c.category === 'BOWLER').slice(0, 4),
  ];
  const goodXI2 = await api(`/api/rooms/${roomCode2}/playing-xi`, {
    method: 'POST',
    token: u2.sessionToken,
    body: {
      teamName: 'Avalon Challengers',
      captainPlayerId: xi2[0].player.id,
      viceCaptainPlayerId: xi2[1].player.id,
      wicketkeeperPlayerId: xi2[3].player.id,
      slots: xi2.map((c, idx) => ({
        playerId: c.player.id,
        battingOrder: idx + 1,
        fieldZone: c.category === 'WICKETKEEPER' ? 'WICKETKEEPER' : 'MIDDLE_ORDER',
        posX: 50,
        posY: 50,
      })),
    },
  });
  assert.equal(goodXI2.status, 200);
  assert.equal(goodXI2.data.state.room.status, 'COMPLETED');
  assert.equal(goodXI2.data.state.galleryTeams.length, 2);
  console.log('✓ Test 11 (Mystery): Next Set & Final Playing XI + Team Gallery intact');

  sock1.disconnect();
  sock2Reconnect.disconnect();

  // TEST 2: 10-User Room (410 Cards & Mystery Turn Synchronization)
  console.log('\n--- 10-User Mystery Draft (410 Cards) & Turn Sync ---');
  const users10 = [];
  for (let i = 0; i < 10; i++) {
    users10.push(await createSession(`Strategist_${i + 1}`));
  }
  const room10Res = await api('/api/rooms', {
    method: 'POST',
    token: users10[0].sessionToken,
    body: { name: 'Grand Ten-Player Championship', maxUsers: 10, passLimit: 3 },
  });
  assert.equal(room10Res.status, 201);
  const code10 = room10Res.data.state.room.code;

  for (let i = 1; i < 10; i++) {
    const j = await api('/api/rooms/join', {
      method: 'POST',
      token: users10[i].sessionToken,
      body: { code: code10 },
    });
    assert.equal(j.status, 200);
  }

  const extraUser = await createSession('Eleventh Outsider');
  const fullReject = await api('/api/rooms/join', {
    method: 'POST',
    token: extraUser.sessionToken,
    body: { code: code10 },
  });
  assert.equal(fullReject.status, 403, '11th user must be rejected when room capacity is 10');

  const start10 = await api(`/api/rooms/${code10}/start`, {
    method: 'POST',
    token: users10[0].sessionToken,
  });
  assert.equal(start10.status, 200);
  const s10 = start10.data.state;
  const counts10 = Object.fromEntries(s10.categoryStates.map((c) => [c.category, c.totalCards]));
  assert.deepEqual(counts10, { BATTER: 120, ALL_ROUNDER: 120, BOWLER: 120, WICKETKEEPER: 50 });
  assert.equal(Object.values(counts10).reduce((a, b) => a + b, 0), 410);

  const seenCards10 = new Set();
  for (let i = 0; i < 10; i++) {
    const cur = await api(`/api/rooms/${code10}`, { token: users10[i].sessionToken });
    assert.equal(cur.data.state.activeTurnUserId, users10[i].id, `Turn ${i} should belong to user ${i + 1}`);
    const picked = await revealAndPick(code10, users10[i].sessionToken);
    assert.ok(!seenCards10.has(picked.card.id), 'Unique mystery card per participant');
    seenCards10.add(picked.card.id);
  }
  const afterFullRound = await api(`/api/rooms/${code10}`, { token: users10[0].sessionToken });
  assert.equal(afterFullRound.data.state.totalRemainingInCategory, 110);
  assert.equal(afterFullRound.data.state.activeTurnUserId, users10[0].id);
  console.log('✓ 10-user 410-card stack & mystery turn rotation verified');

  // Admin security & duplicate import check
  const unauthAdmin = await api('/api/admin/rooms');
  assert.equal(unauthAdmin.status, 403, 'Unauthorized admin endpoint access must fail');

  const importDup = await api('/api/admin/players/import', {
    method: 'POST',
    adminKey: ADMIN_KEY,
    body: {
      format: 'json',
      data: [{ fullName: 'Virat Kohli', country: 'India', primaryCategory: 'BATTER', overallRating: 95 }],
    },
  });
  assert.equal(importDup.status, 200);
  assert.equal(importDup.data.duplicates.length + importDup.data.imported, 1);
  console.log('✓ Admin authorization & duplicate import validation verified');

  // TEST 12: Direct Socket.IO Draft Handlers (draft:reveal, draft:pick, draft:pass, draft:next_set)
  console.log('\n--- DIRECT SOCKET.IO DRAFT HANDLERS VERIFICATION ---');
  function emitAsync(sock, event, payload) {
    return new Promise((resolve) => sock.emit(event, payload, resolve));
  }
  function waitForState(sock, predicate, label, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        sock.off('room:state', onState);
        reject(new Error(`Timed out waiting for room:state (${label})`));
      }, timeoutMs);
      function onState(msg) {
        if (predicate(msg)) {
          clearTimeout(timer);
          sock.off('room:state', onState);
          resolve(msg);
        }
      }
      sock.on('room:state', onState);
    });
  }

  const su1 = await createSession('Socket Captain');
  const su2 = await createSession('Socket Vice');
  const suOutsider = await createSession('Socket Intruder');

  const sRoomCreate = await api('/api/rooms', {
    method: 'POST',
    token: su1.sessionToken,
    body: { name: 'Socket Handler Arena', maxUsers: 2, passLimit: 1 },
  });
  assert.equal(sRoomCreate.status, 201);
  const sRoomId = sRoomCreate.data.state.room.id;
  const sRoomCode = sRoomCreate.data.state.room.code;

  await api('/api/rooms/join', {
    method: 'POST',
    token: su2.sessionToken,
    body: { code: sRoomCode },
  });
  await api(`/api/rooms/${sRoomCode}/start`, {
    method: 'POST',
    token: su1.sessionToken,
  });

  const sSock1 = io(BASE_URL, { auth: { sessionToken: su1.sessionToken }, transports: ['websocket'] });
  const sSock2 = io(BASE_URL, { auth: { sessionToken: su2.sessionToken }, transports: ['websocket'] });
  const sSockIntruder = io(BASE_URL, { auth: { sessionToken: suOutsider.sessionToken }, transports: ['websocket'] });

  const [sub1, sub2, subIntruder] = await Promise.all([
    emitAsync(sSock1, 'room:subscribe', { code: sRoomCode }),
    emitAsync(sSock2, 'room:subscribe', { code: sRoomCode }),
    emitAsync(sSockIntruder, 'room:subscribe', { code: sRoomCode }),
  ]);
  assert.equal(sub1.ok, true);
  assert.equal(sub2.ok, true);
  assert.ok(subIntruder.error, 'Non-member must fail room:subscribe');

  // Unauthorized intruder cannot call draft:reveal, draft:pick, or draft:pass
  const intRev = await emitAsync(sSockIntruder, 'draft:reveal', { roomId: sRoomId });
  const intPick = await emitAsync(sSockIntruder, 'draft:pick', { roomId: sRoomId });
  const intPass = await emitAsync(sSockIntruder, 'draft:pass', { roomId: sRoomId });
  assert.ok(intRev.error, 'Non-member blocked from draft:reveal');
  assert.ok(intPick.error, 'Non-member blocked from draft:pick');
  assert.ok(intPass.error, 'Non-member blocked from draft:pass');

  // Out-of-turn validation & pre-reveal rejection via Socket
  const outReveal = await emitAsync(sSock2, 'draft:reveal', { roomId: sRoomId });
  assert.ok(outReveal.error, 'Out-of-turn draft:reveal must error');
  const prePick = await emitAsync(sSock1, 'draft:pick', { roomId: sRoomId });
  assert.ok(prePick.error, 'Pre-reveal draft:pick must error');
  const prePass = await emitAsync(sSock1, 'draft:pass', { roomId: sRoomId });
  assert.ok(prePass.error, 'Pre-reveal draft:pass must error');

  // Direct draft:reveal by su1 syncs CARD_REVEALED to su2 without leaking card details
  const waitRevPush = waitForState(
    sSock2,
    (m) => m.eventMeta?.type === 'CARD_REVEALED',
    'CARD_REVEALED'
  );
  const sockRev1 = await emitAsync(sSock1, 'draft:reveal', { roomId: sRoomId });
  assert.equal(sockRev1.ok, true, `draft:reveal failed: ${sockRev1.error}`);
  assert.ok(sockRev1.revealedCard?.id);
  const revPush2 = await waitRevPush;
  assert.equal(revPush2.state.isCardRevealed, true);
  assert.equal(revPush2.state.currentRevealedCard, null, 'Opponent socket must not receive secret revealedCard');

  // Direct draft:pass by su1 consumes 1 pass (passLimit=1 -> 0), stays on su1 turn, reveals new card, and syncs TURN_PASSED
  const passedSocketCardId = sockRev1.revealedCard.id;
  const waitPassPush = waitForState(
    sSock2,
    (m) => m.eventMeta?.type === 'TURN_PASSED',
    'TURN_PASSED'
  );
  const sockPass1 = await emitAsync(sSock1, 'draft:pass', { roomId: sRoomId });
  assert.equal(sockPass1.ok, true, `draft:pass failed: ${sockPass1.error}`);
  assert.equal(sockPass1.state.me.passesRemaining, 0);
  assert.equal(sockPass1.state.activeTurnUserId, su1.id, 'draft:pass keeps turn on su1');
  assert.ok(sockPass1.nextRevealedCard?.id && sockPass1.nextRevealedCard.id !== passedSocketCardId);
  const passPush2 = await waitPassPush;
  assert.equal(passPush2.state.totalRemainingInCategory, 23);

  // Exceeding pass limit via direct draft:pass is rejected without changing revealed card or turn
  const sockPassOver = await emitAsync(sSock1, 'draft:pass', { roomId: sRoomId });
  assert.ok(sockPassOver.error, 'Direct draft:pass beyond limit must fail');

  // Out-of-turn & wrong-cardId draft:pick rejections via Socket
  const outSockPick = await emitAsync(sSock2, 'draft:pick', {
    roomId: sRoomId,
    cardId: sockPass1.nextRevealedCard.id,
  });
  assert.ok(outSockPick.error, 'Out-of-turn draft:pick must error');

  const wrongCardSockPick = await emitAsync(sSock1, 'draft:pick', {
    roomId: sRoomId,
    cardId: passedSocketCardId,
  });
  assert.ok(wrongCardSockPick.error, 'Picking discarded/non-revealed cardId via socket must error');

  // Direct draft:pick by su1 succeeds, syncs CARD_PICKED to su2, and advances turn to su2
  const pickedSocketCardId = sockPass1.nextRevealedCard.id;
  const waitPickPush = waitForState(
    sSock2,
    (m) => m.eventMeta?.type === 'CARD_PICKED' && m.state.activeTurnUserId === su2.id,
    'CARD_PICKED'
  );
  const sockPick1 = await emitAsync(sSock1, 'draft:pick', {
    roomId: sRoomId,
    cardId: pickedSocketCardId,
  });
  assert.equal(sockPick1.ok, true, `draft:pick failed: ${sockPick1.error}`);
  const pickPush2 = await waitPickPush;
  assert.equal(pickPush2.state.totalRemainingInCategory, 22);
  assert.equal(pickPush2.state.activeTurnUserId, su2.id);

  // su2 reveals via Socket -> must not receive discarded or picked cards; duplicate pick attempt fails
  const sockRev2 = await emitAsync(sSock2, 'draft:reveal', { roomId: sRoomId });
  assert.equal(sockRev2.ok, true);
  assert.notEqual(sockRev2.revealedCard.id, passedSocketCardId);
  assert.notEqual(sockRev2.revealedCard.id, pickedSocketCardId);
  const dupSockPick = await emitAsync(sSock2, 'draft:pick', {
    roomId: sRoomId,
    cardId: pickedSocketCardId,
  });
  assert.ok(dupSockPick.error, 'Duplicate pick via socket must fail');

  const sockPick2 = await emitAsync(sSock2, 'draft:pick', {
    roomId: sRoomId,
    cardId: sockRev2.revealedCard.id,
  });
  assert.equal(sockPick2.ok, true);

  // Direct draft:next_set synchronization via Socket -> unlocks ALL_ROUNDER when both approve
  const ns1 = await emitAsync(sSock1, 'draft:next_set', { roomId: sRoomId });
  assert.equal(ns1.ok, true);
  assert.equal(ns1.result.unlockedCategory, null);
  const waitCatUnlock = waitForState(
    sSock1,
    (m) => m.eventMeta?.type === 'CATEGORY_UNLOCKED' && m.state.room.currentCategory === 'ALL_ROUNDER',
    'CATEGORY_UNLOCKED'
  );
  const ns2 = await emitAsync(sSock2, 'draft:next_set', { roomId: sRoomId });
  assert.equal(ns2.ok, true);
  assert.equal(ns2.result.unlockedCategory, 'ALL_ROUNDER');
  const catPush1 = await waitCatUnlock;
  assert.equal(catPush1.state.me.passesRemaining, 1, 'Pass reset after socket Next Set unlock');

  sSock1.disconnect();
  sSock2.disconnect();
  sSockIntruder.disconnect();
  console.log('✓ Test 12 (Socket.IO): Direct draft:reveal, draft:pick, draft:pass & draft:next_set verified');

  console.log('\n🎉 ALL MYSTERY CARD DRAFT & MULTIPLAYER TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
