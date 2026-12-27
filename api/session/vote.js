const { sendJson, parseJsonBody, verifyFirebaseIdToken } = require('../_auth');
const { getDefaultStore } = require('../_store');
const engine = require('../_engine.cjs');

const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const ROLES = ['sales', 'production', 'purchasing', 'logistics'];
const VALID_CHOICES = new Set([
  'skip',
  'market_research',
  'factory_modernization',
  'supplier_partnership',
  'fleet_upgrade',
]);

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
      const roomCode = String((body && body.roomCode) || '').trim().toUpperCase();
      const role = String((body && body.role) || '').trim();
      const optionId = String((body && body.optionId) || 'skip').trim();
      const expectedTurn = Number(body && body.turn);

      if (!ROOM_CODE_RE.test(roomCode) || !ROLES.includes(role) || !VALID_CHOICES.has(optionId)) {
        return sendJson(res, 400, { error: 'Invalid roomCode, role, or investment choice' });
      }

      const outcome = await store.runSessionTransaction(roomCode, ({ publicDoc, privateDoc }) => {
        if (!publicDoc || !privateDoc) {
          return { abort: true, result: { status: 404, body: { error: 'Room not found' } } };
        }
        if (publicDoc.status !== 'voting' || publicDoc.currentTurn !== expectedTurn) {
          return { abort: true, result: { status: 200, body: { ok: true, alreadyClosed: true } } };
        }

        const seat = publicDoc.players && publicDoc.players[role];
        if (!auth.isAdmin && (!seat || seat.uid !== auth.uid)) {
          return { abort: true, result: { status: 403, body: { error: `You do not hold the ${role} seat.` } } };
        }

        const votes = Object.assign({}, publicDoc.votes || {}, { [role]: optionId });
        const activeRoles = ROLES.filter((r) => Boolean(publicDoc.players && publicDoc.players[r]));
        const allVoted = activeRoles.length > 0 && activeRoles.every((r) => Boolean(votes[r]));

        if (!allVoted) {
          return {
            abort: false,
            nextPublic: Object.assign({}, publicDoc, {
              votes,
              updatedAt: new Date().toISOString(),
            }),
            result: { status: 200, body: { ok: true, finalized: false, votes } },
          };
        }

        const winner = engine.resolveTeamInvestmentVote(
          votes,
          publicDoc.gameState,
          privateDoc.privateState.seed
        );
        const advanced = engine.applyInvestmentVoteAndAdvance(
          publicDoc.gameState,
          privateDoc.privateState,
          winner
        );

        const timerSec =
          (publicDoc.gameState.settings && publicDoc.gameState.settings.roundTimerSeconds) || 0;

        return {
          abort: false,
          nextPublic: Object.assign({}, publicDoc, {
            status: 'playing',
            currentTurn: publicDoc.currentTurn + 1,
            roundDeadlineAt: timerSec > 0 ? Date.now() + timerSec * 1000 : null,
            votes: {},
            submissions: { sales: false, production: false, purchasing: false, logistics: false },
            gameState: advanced.publicState,
            updatedAt: new Date().toISOString(),
          }),
          nextPrivate: Object.assign({}, privateDoc, {
            privateState: advanced.privateState,
            lockedDecisions: {},
          }),
          result: {
            status: 200,
            body: {
              ok: true,
              finalized: true,
              winningInvestmentId: winner ? winner.id : 'skip',
              nextTurn: publicDoc.currentTurn + 1,
            },
          },
        };
      });

      return sendJson(res, outcome.status, outcome.body);
    } catch (err) {
      const status = (err && err.statusCode) || 500;
      return sendJson(res, status, { error: (err && err.message) || 'Failed to record vote' });
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
