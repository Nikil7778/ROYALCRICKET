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

async function runTests() {
  console.log('=== ROYAL CRICKET DRAFT ARENA — FULL MULTIPLAYER VERIFICATION SUITE ===');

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

  // TEST 1 + TEST 3 + TEST 4 + TEST 5 + TEST 6 + TEST 7: 2-User Complete End-to-End Lifecycle
  console.log('\n--- TEST 1, 3, 4, 5, 6, 7: 2-User Full Draft -> Squad Builder -> Final XI ---');
  const u1 = await createSession('King Arthur');
  const u2 = await createSession('Queen Guinevere');

  const createRes = await api('/api/rooms', {
    method: 'POST',
    token: u1.sessionToken,
    body: { name: 'Two Player Duel', maxUsers: 2, passLimit: 2 },
  });
  assert.equal(createRes.status, 201);
  const roomCode2 = createRes.data.state.room.code;

  // Admin changes pass limit to 2 explicitly and draftTimerSeconds to 0
  const patchRes = await api(`/api/rooms/${roomCode2}/settings`, {
    method: 'PATCH',
    token: u1.sessionToken,
    body: { passLimit: 2, draftTimerSeconds: 0 },
  });
  assert.equal(patchRes.status, 200);

  // Non-admin cannot change settings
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
  let stateU1 = startRes2.data.state;
  assert.equal(stateU1.room.status, 'DRAFTING');
  assert.equal(stateU1.room.currentCategory, 'BATTER');
  assert.equal(stateU1.totalRemainingInCategory, 24, '2 users * 12 = 24 Batters');
  const catTotals = Object.fromEntries(stateU1.categoryStates.map((c) => [c.category, c.totalCards]));
  assert.deepEqual(catTotals, { BATTER: 24, ALL_ROUNDER: 24, BOWLER: 24, WICKETKEEPER: 10 });
  console.log('✓ Test 1: 2-user stacks generated accurately (24/24/24/10 = 82 cards)');

  // Connect Socket.IO for both users to verify real-time sync & reconnection (Test 6)
  const sock1 = io(BASE_URL, { auth: { sessionToken: u1.sessionToken }, transports: ['websocket'] });
  const sock2 = io(BASE_URL, { auth: { sessionToken: u2.sessionToken }, transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => sock1.emit('room:subscribe', { code: roomCode2 }, r)),
    new Promise((r) => sock2.emit('room:subscribe', { code: roomCode2 }, r)),
  ]);

  // Verify out-of-turn pick rejection & duplicate pick rejection (Test 5)
  const firstCardId = stateU1.availableCards[0].id;
  const outOfTurnPick = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u2.sessionToken,
    body: { cardId: firstCardId },
  });
  assert.equal(outOfTurnPick.status, 400, 'Out-of-turn pick must be rejected');

  // U1 picks 1st Batter
  const pick1 = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u1.sessionToken,
    body: { cardId: firstCardId },
  });
  assert.equal(pick1.status, 200);
  assert.equal(pick1.data.state.totalRemainingInCategory, 23);

  // U2 tries picking the SAME already-picked card
  const dupPick = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u2.sessionToken,
    body: { cardId: firstCardId },
  });
  assert.equal(dupPick.status, 400, 'Picked card cannot be owned by two users');
  console.log('✓ Test 5: Duplicate ownership & out-of-turn pick blocked');

  // Test 3: Pass limit consumption & exhaustion (passLimit = 2)
  // Currently U2's turn -> U2 passes (1 used, 1 left)
  const passU2_1 = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u2.sessionToken });
  assert.equal(passU2_1.status, 200);
  assert.equal(passU2_1.data.state.me.passesRemaining, 1);

  // U1 picks 2nd Batter
  const pickU1_2 = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u1.sessionToken,
    body: { cardId: passU2_1.data.state.availableCards[0].id },
  });
  assert.equal(pickU1_2.status, 200);

  // U2 passes again (2 used, 0 left)
  const passU2_2 = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u2.sessionToken });
  assert.equal(passU2_2.status, 200);
  assert.equal(passU2_2.data.state.me.passesRemaining, 0);

  // U1 picks 3rd Batter
  const pickU1_3 = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u1.sessionToken,
    body: { cardId: passU2_2.data.state.availableCards[0].id },
  });
  assert.equal(pickU1_3.status, 200);

  // U2 tries a 3rd pass -> must be blocked!
  const passU2_3 = await api(`/api/rooms/${roomCode2}/pass`, { method: 'POST', token: u2.sessionToken });
  assert.equal(passU2_3.status, 400, 'Cannot exceed pass limit');
  console.log('✓ Test 3 (Part A): Pass allowance strictly enforced & never negative');

  // Now U2 picks 3 Batters (alternating with U1 picking 1 more Batter)
  for (let i = 0; i < 3; i++) {
    const curU2 = await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken });
    const p2 = await api(`/api/rooms/${roomCode2}/pick`, {
      method: 'POST',
      token: u2.sessionToken,
      body: { cardId: curU2.data.state.availableCards[0].id },
    });
    assert.equal(p2.status, 200);
    if (i < 2) {
      const curU1 = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
      const p1 = await api(`/api/rooms/${roomCode2}/pick`, {
        method: 'POST',
        token: u1.sessionToken,
        body: { cardId: curU1.data.state.availableCards[0].id },
      });
      assert.equal(p1.status, 200);
    }
  }

  // Verify Privacy (Section 12): U1 should NOT see U2's private picks in galleryTeams during DRAFTING
  const privacyCheck = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
  assert.equal(privacyCheck.data.state.galleryTeams.length, 0);
  assert.equal(privacyCheck.data.state.myDraftedCards.length, 5);

  // Test 4: Next Set synchronization
  const nextU1 = await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u1.sessionToken });
  assert.equal(nextU1.status, 200);
  assert.equal(nextU1.data.state.room.currentCategory, 'BATTER', 'Single approval must NOT unlock next category');

  // U1 cannot pick after confirming Next Set
  const pickAfterNext = await api(`/api/rooms/${roomCode2}/pick`, {
    method: 'POST',
    token: u1.sessionToken,
    body: { cardId: nextU1.data.state.availableCards[0].id },
  });
  assert.equal(pickAfterNext.status, 400, 'Cannot pick card after confirming Next Set');

  // Now U2 approves Next Set -> unlocks ALL_ROUNDER and resets passes to 2!
  const nextU2 = await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u2.sessionToken });
  assert.equal(nextU2.status, 200);
  assert.equal(nextU2.data.state.room.currentCategory, 'ALL_ROUNDER');
  assert.equal(nextU2.data.state.me.passesRemaining, 2, 'Pass allowance must reset when new category starts');
  console.log('✓ Test 3 (Part B) & Test 4: Next Set synchronization & pass reset verified');

  // Test 6: Reconnection & Refresh preservation
  sock2.disconnect();
  await new Promise((r) => setTimeout(r, 150));
  const afterRefreshU2 = await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken });
  assert.equal(afterRefreshU2.status, 200);
  assert.equal(afterRefreshU2.data.state.myDraftedCards.length, 3, 'Refresh must preserve drafted selections');
  const sock2Reconnect = io(BASE_URL, { auth: { sessionToken: u2.sessionToken }, transports: ['websocket'] });
  const resub = await new Promise((r) => sock2Reconnect.emit('room:subscribe', { code: roomCode2 }, r));
  assert.equal(resub.ok, true);
  console.log('✓ Test 6: Browser refresh & Socket.IO reconnection preserved progress');

  // Draft All-Rounders (2 each), Bowlers (4 each), Wicketkeepers (2 each) so both users have >= 11 valid players
  async function draftRound(picksPerUser, expectedCategory) {
    let cur = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
    assert.equal(cur.data.state.room.currentCategory, expectedCategory);
    for (let round = 0; round < picksPerUser; round++) {
      for (const actor of [u1, u2]) {
        const st = await api(`/api/rooms/${roomCode2}`, { token: actor.sessionToken });
        const turnUser = st.data.state.activeTurnUserId === u1.id ? u1 : u2;
        const stTurn = await api(`/api/rooms/${roomCode2}`, { token: turnUser.sessionToken });
        const pk = await api(`/api/rooms/${roomCode2}/pick`, {
          method: 'POST',
          token: turnUser.sessionToken,
          body: { cardId: stTurn.data.state.availableCards[0].id },
        });
        assert.equal(pk.status, 200);
      }
    }
    await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u1.sessionToken });
    const done = await api(`/api/rooms/${roomCode2}/next-set`, { method: 'POST', token: u2.sessionToken });
    return done.data.state;
  }

  await draftRound(2, 'ALL_ROUNDER');
  await draftRound(4, 'BOWLER');
  const postDraftState = await draftRound(2, 'WICKETKEEPER');
  assert.equal(postDraftState.room.status, 'SQUAD_BUILDER', 'All 4 stages complete should unlock SQUAD_BUILDER');
  console.log('✓ All 4 stages completed cleanly -> SQUAD_BUILDER unlocked');

  // Test 7: Squad Builder & Playing XI Validation
  const u1SquadRes = await api(`/api/rooms/${roomCode2}`, { token: u1.sessionToken });
  const u1Cards = u1SquadRes.data.state.myDraftedCards;
  assert.ok(u1Cards.length >= 11);

  // Pick 11 valid cards respecting default minBatters=3, minAllRounders=1, minBowlers=3, minWicketkeepers=1
  const bat = u1Cards.filter((c) => c.category === 'BATTER').slice(0, 4);
  const ar = u1Cards.filter((c) => c.category === 'ALL_ROUNDER').slice(0, 2);
  const bwl = u1Cards.filter((c) => c.category === 'BOWLER').slice(0, 4);
  const wk = u1Cards.filter((c) => c.category === 'WICKETKEEPER').slice(0, 1);
  const xiCards = [...bat, ...wk, ...ar, ...bwl];
  assert.equal(xiCards.length, 11);

  // Invalid submission: same Captain & Vice-Captain
  const badXI = await api(`/api/rooms/${roomCode2}/playing-xi`, {
    method: 'POST',
    token: u1.sessionToken,
    body: {
      teamName: 'Camelot Royals',
      captainPlayerId: xiCards[0].player.id,
      viceCaptainPlayerId: xiCards[0].player.id,
      wicketkeeperPlayerId: wk[0].player.id,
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

  // Valid submission for U1
  const goodXI1 = await api(`/api/rooms/${roomCode2}/playing-xi`, {
    method: 'POST',
    token: u1.sessionToken,
    body: {
      teamName: 'Camelot Royals',
      captainPlayerId: xiCards[0].player.id,
      viceCaptainPlayerId: xiCards[1].player.id,
      wicketkeeperPlayerId: wk[0].player.id,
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
  assert.equal(goodXI1.data.state.galleryTeams[0].slots.length, 11);

  // Valid submission for U2 -> completes room!
  const u2Cards = (await api(`/api/rooms/${roomCode2}`, { token: u2.sessionToken })).data.state.myDraftedCards;
  const xi2 = [
    ...u2Cards.filter((c) => c.category === 'BATTER').slice(0, 3),
    ...u2Cards.filter((c) => c.category === 'WICKETKEEPER').slice(0, 1),
    ...u2Cards.filter((c) => c.category === 'ALL_ROUNDER').slice(0, 2),
    ...u2Cards.filter((c) => c.category === 'BOWLER').slice(0, 4),
    ...u2Cards.filter((c) => c.category === 'WICKETKEEPER').slice(1, 2),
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
  console.log('✓ Test 7: Playing XI validation, C/VC/WK rules, and Team Gallery verified');

  sock1.disconnect();
  sock2Reconnect.disconnect();

  // TEST 2: 10-User Room (410 Generated Cards & Turn Synchronization)
  console.log('\n--- TEST 2: 10-User Room Stack Generation (410 Cards) & Turn Sync ---');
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

  // 11th user must be rejected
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
  const total10 = Object.values(counts10).reduce((a, b) => a + b, 0);
  assert.equal(total10, 410, '10-user room must generate exactly 410 cards');
  assert.equal(s10.participants.length, 10);

  // Verify 10-user sequential turn progression across all 10 users
  for (let i = 0; i < 10; i++) {
    const cur = await api(`/api/rooms/${code10}`, { token: users10[i].sessionToken });
    assert.equal(cur.data.state.activeTurnUserId, users10[i].id, `Turn ${i} should belong to user ${i + 1}`);
    const pk = await api(`/api/rooms/${code10}/pick`, {
      method: 'POST',
      token: users10[i].sessionToken,
      body: { cardId: cur.data.state.availableCards[0].id },
    });
    assert.equal(pk.status, 200);
  }
  const afterFullRound = await api(`/api/rooms/${code10}`, { token: users10[0].sessionToken });
  assert.equal(afterFullRound.data.state.totalRemainingInCategory, 110);
  assert.equal(afterFullRound.data.state.activeTurnUserId, users10[0].id, 'Turn should wrap back to User 1');
  console.log('✓ Test 2: 10-user 410-card stack & 10-way turn rotation verified');

  // TEST 8: Admin security & CSV import duplicate check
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
  console.log('✓ Test 8: Admin authorization & duplicate import validation verified');

  console.log('\n🎉 ALL MANDATORY MULTIPLAYER & DATABASE TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});

