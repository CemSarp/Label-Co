const crypto = require('node:crypto');
const {
  sendJson,
  sendError,
  parseJsonBody,
  verifyFirebaseIdToken,
  getTrustedClientIp,
  hashClientIp,
} = require('../_auth');
const { getDefaultStore } = require('../_store');
const engine = require('../_engine.cjs');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS_PER_WINDOW = 8;
const RATE_WINDOW_MS = 15 * 60 * 1000;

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
      return sendJson(res, 401, { error: 'Authentication required' });
    }

    // Anti-flood room creation throttle per IP (exempts verified instructor admins)
    const nowMs = Date.now();
    const rateKey = `create_${hashClientIp(getTrustedClientIp(req))}`;
    if (!auth.isAdmin) {
      const limit = await store.checkAndRecordRateLimit(
        rateKey,
        'check',
        nowMs,
        MAX_ROOMS_PER_WINDOW,
        RATE_WINDOW_MS
      );
      if (limit.blocked) {
        return sendJson(
          res,
          429,
          { error: `Room creation limit reached. Try again in ${limit.retryAfterSec}s.` },
          { 'Retry-After': String(limit.retryAfterSec) }
        );
      }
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
        seed: `ROOM-${roomCode}-${crypto.randomBytes(8).toString('hex')}`,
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
      if (!auth.isAdmin) {
        await store.checkAndRecordRateLimit(
          rateKey,
          'fail',
          nowMs,
          MAX_ROOMS_PER_WINDOW,
          RATE_WINDOW_MS
        );
      }
      return sendJson(res, 200, { ok: true, roomCode });
    } catch (err) {
      return sendError(res, err, 'Failed to create room');
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
