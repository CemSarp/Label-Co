const crypto = require('node:crypto');
const { sendJson, parseJsonBody, verifyFirebaseIdToken } = require('../_auth');
const { getDefaultStore } = require('../_store');
const engine = require('../_engine.cjs');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode() {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

function createHandler(deps = {}) {
  const store = deps.store || getDefaultStore();

  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const auth = await verifyFirebaseIdToken(req, deps);
    if (!auth.valid) {
      return sendJson(res, 401, { error: 'Authentication required', reason: auth.reason });
    }

    try {
      const body = await parseJsonBody(req);
      const hostName = String((body && body.hostName) || 'Host').trim().slice(0, 40) || 'Host';
      const settings = (body && body.settings) || {};

      const existing = await store.listSessionsMeta();
      if (existing.length >= 100) {
        return sendJson(res, 409, {
          error: 'Active room capacity reached (100). Ask an instructor to clean up old rooms.',
        });
      }

      const existingIds = new Set(existing.map((d) => d.id));
      let roomCode = generateRoomCode();
      for (let i = 0; i < 10 && existingIds.has(roomCode); i++) {
        roomCode = generateRoomCode();
      }

      const { publicState, privateState } = engine.createCampaign({
        totalTurns: settings.totalTurns,
        advisorMode: settings.advisorMode,
        eventsEnabled: settings.eventsEnabled,
        roundTimerSeconds: settings.roundTimerSeconds,
        seed: `ROOM-${roomCode}-${crypto.randomBytes(4).toString('hex')}`,
      });

      const nowIso = new Date().toISOString();
      const publicDoc = {
        roomCode,
        classCode: null,
        teamName: null,
        instructorName: hostName,
        status: 'lobby',
        pausedFromStatus: null,
        currentTurn: 0,
        roundDeadlineAt: null,
        players: { sales: null, production: null, purchasing: null, logistics: null },
        seatUids: [],
        submissions: { sales: false, production: false, purchasing: false, logistics: false },
        votes: {},
        gameState: publicState,
        lastRoundResults: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const privateDoc = {
        privateState,
        lockedDecisions: {},
        seatSecrets: {},
      };

      await store.createSessionAtomic(roomCode, publicDoc, privateDoc);
      return sendJson(res, 200, { ok: true, roomCode });
    } catch (err) {
      const status = (err && err.statusCode) || 500;
      return sendJson(res, status, { error: (err && err.message) || 'Failed to create room' });
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
