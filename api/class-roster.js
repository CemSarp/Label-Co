const { sendJson, getTrustedClientIp, hashClientIp } = require('./_auth');
const { getDefaultStore } = require('./_store');

const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const MAX_MISS_PROBES = 25;
const WINDOW_MS = 15 * 60 * 1000;

// Scoped classroom lobby roster lookup.
// Short edge cache (s-maxage=3, stale-while-revalidate=5) prevents Firestore quota
// spikes when 160 students join a class simultaneously, never exposes uid or gameState,
// and throttles automated class-code enumeration probes per IP.
function createHandler(deps = {}) {
  const store = deps.store || getDefaultStore();

  return async function handler(req, res) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const nowMs = Date.now();
    const missKey = `roster_${hashClientIp(getTrustedClientIp(req))}`;

    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const classCode = String(
        (req.query && req.query.classCode) || url.searchParams.get('classCode') || ''
      )
        .trim()
        .toUpperCase();

      if (!ROOM_CODE_RE.test(classCode)) {
        return sendJson(res, 400, { error: 'Valid 6-character classCode is required' });
      }

      const limit = await store.checkAndRecordRateLimit(
        missKey,
        'check',
        nowMs,
        MAX_MISS_PROBES,
        WINDOW_MS
      );
      if (limit.blocked) {
        return sendJson(
          res,
          429,
          { error: `Too many invalid class lookups. Try again in ${limit.retryAfterSec}s.` },
          { 'Retry-After': String(limit.retryAfterSec) }
        );
      }

      const docs = await store.querySessionsByClassCode(classCode, [
        'roomCode',
        'classCode',
        'teamName',
        'status',
        'currentTurn',
        'players',
      ]);

      if (docs.length === 0) {
        await store.checkAndRecordRateLimit(missKey, 'fail', nowMs, MAX_MISS_PROBES, WINDOW_MS);
        return sendJson(res, 200, { classCode, teams: [] });
      }

      const maskSeat = (slot) => (slot && slot.name ? { occupied: true, name: slot.name } : null);
      const teams = docs
        .map((doc) => {
          const d = doc.data || {};
          const p = d.players || {};
          return {
            roomCode: d.roomCode || doc.id,
            classCode: d.classCode || classCode,
            teamName: d.teamName || doc.id,
            status: d.status || 'waiting_for_instructor',
            currentTurn: typeof d.currentTurn === 'number' ? d.currentTurn : 0,
            players: {
              sales: maskSeat(p.sales),
              production: maskSeat(p.production),
              purchasing: maskSeat(p.purchasing),
              logistics: maskSeat(p.logistics),
            },
          };
        })
        .sort((a, b) => a.teamName.localeCompare(b.teamName, undefined, { numeric: true }));

      return sendJson(
        res,
        200,
        { classCode, teams },
        { 'Cache-Control': 'public, s-maxage=3, stale-while-revalidate=5' }
      );
    } catch (error) {
      console.error('Class roster API error:', error);
      return sendJson(res, 500, { error: 'Unable to load class roster' });
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
