import { describe, expect, it, beforeEach } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const storeMod = require('../api/_store.js');
const createRoomMod = require('../api/session/create.js');
const joinRoomMod = require('../api/session/join.js');
const decisionMod = require('../api/session/decision.js');
const voteMod = require('../api/session/vote.js');
const adminClassMod = require('../api/admin/class.js');
const rosterMod = require('../api/class-roster.js');
const verifyPinMod = require('../api/verify-instructor-pin.js');
const verifySessionHandler = require('../api/verify-admin-session.js');

function makeRes() {
  return {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    end(payload: string) {
      this.body = payload;
    },
    json() {
      return JSON.parse(this.body || '{}');
    },
  };
}

function makeMockAuth(uid: string, isAdmin = false) {
  return async () => ({ valid: true, uid, isAdmin });
}

describe('Server-Authoritative API, Concurrency & Security Suite', () => {
  let store: ReturnType<typeof storeMod.createInMemoryStoreAdapter>;

  beforeEach(() => {
    store = storeMod.createInMemoryStoreAdapter();
    process.env.ADMIN_PIN = '4910';
    process.env.ADMIN_SESSION_SECRET = 'v2-test-hmac-secret';
    delete process.env.VERCEL_ENV;
  });

  it('Firestore codec guards NaN/Infinity and round-trips nested payloads cleanly', () => {
    const encoded = storeMod.toFirestoreFields({
      a: 42,
      b: 3.14,
      badNan: Number.NaN,
      badInf: Number.POSITIVE_INFINITY,
      nested: { ok: true, arr: [1, 'two', null] },
    });
    const decoded = storeMod.fromFirestoreDocument({
      name: 'projects/p/databases/(default)/documents/sessions/ABC123',
      fields: encoded,
    });
    expect(decoded.data.a).toBe(42);
    expect(decoded.data.b).toBe(3.14);
    expect(decoded.data.badNan).toBe(0);
    expect(decoded.data.badInf).toBe(0);
    expect(decoded.data.nested).toEqual({ ok: true, arr: [1, 'two', null] });
  });

  it('enforces persistent rate limiting on instructor PIN and returns 500 when production secret missing', async () => {
    const pinHandler = verifyPinMod.createHandler({ store });

    // Missing production ADMIN_SESSION_SECRET returns 500 (never 400 crash)
    process.env.VERCEL_ENV = 'production';
    delete process.env.ADMIN_SESSION_SECRET;
    const resMisconfig = makeRes();
    await pinHandler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '198.51.100.1' }, body: { pin: '4910' } },
      resMisconfig
    );
    expect(resMisconfig.statusCode).toBe(500);

    // Restore secret and verify rate-limit across 5 failed attempts
    process.env.ADMIN_SESSION_SECRET = 'v2-prod-secret';
    for (let i = 0; i < 5; i++) {
      const r = makeRes();
      await pinHandler(
        { method: 'POST', headers: { 'x-vercel-forwarded-for': '198.51.100.9' }, body: { pin: '9999' } },
        r
      );
      expect(r.statusCode).toBe(200);
      expect(r.json().valid).toBe(false);
    }
    const res429 = makeRes();
    await pinHandler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '198.51.100.9' }, body: { pin: '4910' } },
      res429
    );
    expect(res429.statusCode).toBe(429);

    // Valid PIN issues verifiable HMAC token
    const resOk = makeRes();
    await pinHandler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '198.51.100.2' }, body: { pin: '4910' } },
      resOk
    );
    expect(resOk.statusCode).toBe(200);
    const token = resOk.json().adminToken;
    expect(token).toBeTruthy();

    const resVerify = makeRes();
    await verifySessionHandler(
      { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: {} },
      resVerify
    );
    expect(resVerify.statusCode).toBe(200);
    expect(resVerify.json().valid).toBe(true);
  });

  it('prevents seat hijacking by name alone and allows reclaiming with personal PIN', async () => {
    const createH = createRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-host') });
    const resCreate = makeRes();
    await createH({ method: 'POST', body: { hostName: 'Alice', settings: { totalTurns: 8 } } }, resCreate);
    expect(resCreate.statusCode).toBe(200);
    const roomCode = resCreate.json().roomCode;

    // Alice claims sales seat with personal reclaim PIN "7788"
    const joinAlice = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-alice') });
    const r1 = makeRes();
    await joinAlice(
      { method: 'POST', body: { roomCode, playerName: 'Alice', role: 'sales', reclaimPin: '7788' } },
      r1
    );
    expect(r1.statusCode).toBe(200);

    // Attacker with different UID and exact name "Alice" (leaked via roster) is BLOCKED
    const joinAttacker = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-eve') });
    const rHijack = makeRes();
    await joinAttacker(
      { method: 'POST', body: { roomCode, playerName: 'Alice', role: 'sales', reclaimPin: '0000' } },
      rHijack
    );
    expect(rHijack.statusCode).toBe(409);
    expect(rHijack.json().isTaken).toBe(true);

    // Alice reconnects from a new device (new anonymous UID) using her PIN "7788" -> SUCCEEDS
    const joinAliceNewDevice = joinRoomMod.createHandler({
      store,
      verifyIdToken: makeMockAuth('uid-alice-tablet'),
    });
    const rReclaim = makeRes();
    await joinAliceNewDevice(
      { method: 'POST', body: { roomCode, playerName: 'Alice', role: 'sales', reclaimPin: '7788' } },
      rReclaim
    );
    expect(rReclaim.statusCode).toBe(200);
    expect(store._debug.sessions.get(roomCode).players.sales.uid).toBe('uid-alice-tablet');
  });

  it('resolves concurrent 4-player lock-in atomically with AI Co-Pilot fill for 2-player rooms and rejects client cost tampering', async () => {
    const createH = createRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-1') });
    const rcRes = makeRes();
    await createH({ method: 'POST', body: { hostName: 'Lead', settings: { totalTurns: 8 } } }, rcRes);
    const roomCode = rcRes.json().roomCode;

    // Only 2 humans join (Sales & Production); Purchasing & Logistics are covered by AI Co-Pilot!
    const join1 = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-sales') });
    const join2 = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-prod') });
    await join1({ method: 'POST', body: { roomCode, playerName: 'S1', role: 'sales', reclaimPin: '1111' } }, makeRes());
    await join2({ method: 'POST', body: { roomCode, playerName: 'P1', role: 'production', reclaimPin: '2222' } }, makeRes());

    const decSales = decisionMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-sales') });
    const decProd = decisionMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-prod') });

    // Start room
    const startRes = makeRes();
    await decSales({ method: 'POST', body: { roomCode, action: 'start' } }, startRes);
    expect(startRes.statusCode).toBe(200);

    // Sales attempts to forge Production's seat -> 403 Forbidden
    const forgeRes = makeRes();
    await decSales(
      { method: 'POST', body: { roomCode, action: 'lock', role: 'production', turn: 1, decision: { mpsQuantity: 500 } } },
      forgeRes
    );
    expect(forgeRes.statusCode).toBe(403);

    // Sales locks, then unlocks, then locks again
    const lock1 = makeRes();
    await decSales(
      {
        method: 'POST',
        body: {
          roomCode,
          action: 'lock',
          role: 'sales',
          turn: 1,
          decision: { forecast: 1850, forecastMethod: 'holt_trend', unitPrice: 60, promoTier: 'none', slaTier: 'standard' },
        },
      },
      lock1
    );
    expect(lock1.statusCode).toBe(200);
    expect(lock1.json().resolved).toBe(false);

    const unlock1 = makeRes();
    await decSales({ method: 'POST', body: { roomCode, action: 'unlock', role: 'sales', turn: 1 } }, unlock1);
    expect(unlock1.statusCode).toBe(200);
    expect(store._debug.sessions.get(roomCode).submissions.sales).toBe(false);

    // Both humans lock -> server auto-fills Purchasing + Logistics via AI Co-Pilot and advances to Turn 2
    await decSales(
      {
        method: 'POST',
        body: {
          roomCode,
          action: 'lock',
          role: 'sales',
          turn: 1,
          decision: { forecast: 1850, forecastMethod: 'holt_trend', unitPrice: 60, promoTier: 'none', slaTier: 'standard' },
        },
      },
      makeRes()
    );
    const prodLockRes = makeRes();
    await decProd(
      {
        method: 'POST',
        body: {
          roomCode,
          action: 'lock',
          role: 'production',
          turn: 1,
          decision: {
            mpsQuantity: 1500,
            maintenanceTier: 'scheduled',
            qualityTier: 'spc',
            capacityExpansion: 'small',
            // Attempted tampered cost field must be completely ignored by server
            cost: -999999,
          },
        },
      },
      prodLockRes
    );
    expect(prodLockRes.statusCode).toBe(200);
    expect(prodLockRes.json().resolved).toBe(true);
    expect(prodLockRes.json().nextTurn).toBe(2);

    const session = store._debug.sessions.get(roomCode);
    expect(session.currentTurn).toBe(2);
    expect(session.lastRoundResults.production.capacityCapexCost).toBe(6500); // Canonical server CapEx cost!
    expect(store._debug.turns.has(`${roomCode}/1`)).toBe(true);
  });

  it('supports full classroom lifecycle: createClass, roster masking, 0-team start guard, voting pause/resume, forceAdvanceRound, releaseSeat, and deep cleanup', async () => {
    const pinHandler = verifyPinMod.createHandler({ store });
    const pinRes = makeRes();
    await pinHandler({ method: 'POST', headers: {}, body: { pin: '4910' } }, pinRes);
    const adminToken = pinRes.json().adminToken;

    const adminH = adminClassMod.createHandler({ store });
    const rosterH = rosterMod.createHandler({ store });

    // Create class with 2 teams
    const createClsRes = makeRes();
    await adminH(
      {
        method: 'POST',
        headers: { authorization: `Bearer ${adminToken}` },
        body: { action: 'createClass', instructorName: 'Prof. IE', numTeams: 2, classCode: 'CLS200', settings: { totalTurns: 8 } },
      },
      createClsRes
    );
    expect(createClsRes.statusCode).toBe(200);
    const { roomCodes } = createClsRes.json();
    expect(roomCodes).toHaveLength(2);

    // Starting before anyone joins must fail with 409 (never wipe silently)
    const emptyStartRes = makeRes();
    await adminH(
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'startClassGames', classCode: 'CLS200' } },
      emptyStartRes
    );
    expect(emptyStartRes.statusCode).toBe(409);

    // Seat 1 student in Team 1
    const joinH = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-s1') });
    await joinH(
      { method: 'POST', body: { roomCode: roomCodes[0], playerName: 'Student1', role: 'sales', reclaimPin: '1234', expectedClassCode: 'CLS200' } },
      makeRes()
    );

    // Roster exposes minimal occupancy only (never uid or gameState)
    const rosterRes = makeRes();
    await rosterH({ method: 'GET', url: '/api/class-roster?classCode=CLS200', headers: {} }, rosterRes);
    expect(rosterRes.statusCode).toBe(200);
    const team1Roster = rosterRes.json().teams.find((t: { roomCode: string }) => t.roomCode === roomCodes[0]);
    expect(team1Roster.players.sales).toEqual({ occupied: true, name: 'Student1' });
    expect(team1Roster.gameState).toBeUndefined();

    // Start class -> Team 1 enters playing, empty Team 2 gets deep-deleted
    const startClsRes = makeRes();
    await adminH(
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'startClassGames', classCode: 'CLS200' } },
      startClsRes
    );
    expect(startClsRes.statusCode).toBe(200);
    expect(startClsRes.json().startedCount).toBe(1);
    expect(startClsRes.json().deletedCount).toBe(1);

    // Force-advance Rounds 1..4 to reach voting state on Turn 4 (deadlock rescue!)
    for (let r = 1; r <= 4; r++) {
      const fRes = makeRes();
      await adminH(
        { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'forceAdvanceRound', roomCode: roomCodes[0] } },
        fRes
      );
      expect(fRes.statusCode).toBe(200);
    }
    expect(store._debug.sessions.get(roomCodes[0]).status).toBe('voting');

    // Pause while in 'voting' and resume -> MUST return to 'voting', not 'playing'
    await adminH(
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'setClassPaused', classCode: 'CLS200', paused: true } },
      makeRes()
    );
    expect(store._debug.sessions.get(roomCodes[0]).status).toBe('paused');
    expect(store._debug.sessions.get(roomCodes[0]).pausedFromStatus).toBe('voting');

    await adminH(
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'setClassPaused', classCode: 'CLS200', paused: false } },
      makeRes()
    );
    expect(store._debug.sessions.get(roomCodes[0]).status).toBe('voting');

    // Student votes via /api/session/vote -> resolves vote and advances to Turn 5
    const voteH = voteMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-s1') });
    const vRes = makeRes();
    await voteH(
      { method: 'POST', body: { roomCode: roomCodes[0], role: 'sales', optionId: 'fleet_upgrade', turn: 4 } },
      vRes
    );
    expect(vRes.statusCode).toBe(200);
    expect(vRes.json().finalized).toBe(true);
    expect(store._debug.sessions.get(roomCodes[0]).currentTurn).toBe(5);

    // Release seat & deep cleanup removes session, _private, and /turns subdocs
    const relRes = makeRes();
    await adminH(
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'releaseSeat', roomCode: roomCodes[0], role: 'sales' } },
      relRes
    );
    expect(relRes.statusCode).toBe(200);
    expect(store._debug.sessions.get(roomCodes[0]).players.sales).toBeNull();

    const cleanRes = makeRes();
    await adminH(
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: { action: 'cleanupOldSessions', currentClassCode: '' } },
      cleanRes
    );
    expect(cleanRes.statusCode).toBe(200);
    expect(store._debug.sessions.size).toBe(0);
    expect(store._debug.privates.size).toBe(0);
    expect(store._debug.turns.size).toBe(0);
  });

  it('blocks red-team exploits: seat PIN brute-force, room flooding, oversized pre-parsed bodies, junk payload injection, and class-code scanning', async () => {
    const createH = createRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-host') });
    const ipHdr = { 'x-vercel-forwarded-for': '203.0.113.44' };

    // 1. Oversized pre-parsed JSON body (> 64 KB) rejected with 413
    const res413 = makeRes();
    await createH(
      { method: 'POST', headers: ipHdr, body: { hostName: 'A', junk: 'X'.repeat(70000) } },
      res413
    );
    expect(res413.statusCode).toBe(413);

    // 2. Room creation flooding throttled after 8 rooms per IP
    let lastRoom = '';
    for (let i = 0; i < 8; i++) {
      const r = makeRes();
      await createH({ method: 'POST', headers: ipHdr, body: { hostName: `H${i}` } }, r);
      expect(r.statusCode).toBe(200);
      lastRoom = r.json().roomCode;
    }
    const rFlood = makeRes();
    await createH({ method: 'POST', headers: ipHdr, body: { hostName: 'Flood' } }, rFlood);
    expect(rFlood.statusCode).toBe(429);

    // 3. Blank PIN locks seat strictly to UID (no default '1234' hijack!) + brute-force PIN guessing hits 429
    const joinOwner = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-owner') });
    const rOwn = makeRes();
    await joinOwner(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.10' }, body: { roomCode: lastRoom, playerName: 'Owner', role: 'sales', reclaimPin: '' } },
      rOwn
    );
    expect(rOwn.statusCode).toBe(200);

    const joinBrute = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-brute') });
    for (let i = 0; i < 6; i++) {
      const rTry = makeRes();
      await joinBrute(
        { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.99' }, body: { roomCode: lastRoom, playerName: 'Eve', role: 'sales', reclaimPin: `123${i}` } },
        rTry
      );
      expect(rTry.statusCode).toBe(409);
      expect(rTry.json().currentName).toBeUndefined(); // Never leaks seated student name
    }
    const rLocked = makeRes();
    await joinBrute(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.99' }, body: { roomCode: lastRoom, playerName: 'Eve', role: 'sales', reclaimPin: '9999' } },
      rLocked
    );
    expect(rLocked.statusCode).toBe(429);

    // 4. Decision payload schema-stripping removes injected junk/tamper fields BEFORE writing _private/state
    const joinProd = joinRoomMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-prod') });
    await joinProd(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.11' }, body: { roomCode: lastRoom, playerName: 'Prod', role: 'production', reclaimPin: '' } },
      makeRes()
    );
    const decOwner = decisionMod.createHandler({ store, verifyIdToken: makeMockAuth('uid-owner') });
    await decOwner({ method: 'POST', body: { roomCode: lastRoom, action: 'start' } }, makeRes());
    const rSan = makeRes();
    await decOwner(
      {
        method: 'POST',
        body: {
          roomCode: lastRoom,
          action: 'lock',
          role: 'sales',
          turn: 1,
          decision: { forecast: 1850, unitPrice: 999999, injectedEvil: 'payload', cost: -500000 },
        },
      },
      rSan
    );
    expect(rSan.statusCode).toBe(200);
    const storedLocked = store._debug.privates.get(lastRoom).lockedDecisions.sales;
    expect(storedLocked.injectedEvil).toBeUndefined();
    expect(storedLocked.cost).toBeUndefined();
    expect(storedLocked.unitPrice).toBe(72); // Clamped to maxPrice

    // 5. Class-roster nonexistent class-code scanning hits 429 after 25 misses
    const rosterH = rosterMod.createHandler({ store });
    const scanHdr = { 'x-vercel-forwarded-for': '203.0.113.77' };
    for (let i = 0; i < 25; i++) {
      const rr = makeRes();
      await rosterH({ method: 'GET', url: `/api/class-roster?classCode=ZZZ0${String(i).padStart(2, '0')}`, headers: scanHdr }, rr);
      expect(rr.statusCode).toBe(200);
    }
    const rScanBlock = makeRes();
    await rosterH({ method: 'GET', url: '/api/class-roster?classCode=ZZZ999', headers: scanHdr }, rScanBlock);
    expect(rScanBlock.statusCode).toBe(429);
  });
});
