const { sendJson, sendError, parseJsonBody, verifyFirebaseIdToken } = require('../_auth');
const { getDefaultStore } = require('../_store');
const engine = require('../_engine.cjs');

const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const ROLES = ['sales', 'production', 'purchasing', 'logistics'];

function sanitizeRoleDecision(role, gameState, rawDecision) {
  const raw = rawDecision && typeof rawDecision === 'object' ? rawDecision : {};
  if (role === 'sales') return engine.sanitizeSalesInput(raw);
  if (role === 'production') return engine.sanitizeProductionInput(gameState, raw);
  if (role === 'purchasing') return engine.sanitizePurchasingInput(gameState, raw);
  return engine.sanitizeLogisticsInput(gameState, raw);
}

function buildCompleteDecisionBundle(publicState, lockedDecisions) {
  const bundle = {};
  for (const role of ROLES) {
    if (lockedDecisions && lockedDecisions[role]) {
      bundle[role] = sanitizeRoleDecision(role, publicState, lockedDecisions[role]);
    } else {
      bundle[role] = engine.computeAiCopilotDecision(publicState, role);
    }
  }
  return bundle;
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

    try {
      const body = await parseJsonBody(req);
      const roomCode = String((body && body.roomCode) || '').trim().toUpperCase();
      const action = String((body && body.action) || 'lock').trim();
      const role = String((body && body.role) || '').trim();
      const expectedTurn = Number(body && body.turn);
      const decision = body && body.decision;

      if (!ROOM_CODE_RE.test(roomCode)) {
        return sendJson(res, 400, { error: 'Valid 6-character room code is required' });
      }

      // Independent room start action (lobby -> playing)
      if (action === 'start') {
        const startOutcome = await store.runSessionTransaction(roomCode, ({ publicDoc, privateDoc }) => {
          if (!publicDoc || !privateDoc) {
            return { abort: true, result: { status: 404, body: { error: 'Room not found' } } };
          }
          if (publicDoc.classCode && !auth.isAdmin) {
            return { abort: true, result: { status: 403, body: { error: 'Classroom sessions must be started by the instructor.' } } };
          }
          if (!auth.isAdmin && !(publicDoc.seatUids || []).includes(auth.uid)) {
            return { abort: true, result: { status: 403, body: { error: 'Only a seated teammate can start this room.' } } };
          }
          if (publicDoc.status !== 'lobby') {
            return { abort: true, result: { status: 200, body: { ok: true, alreadyStarted: true } } };
          }

          const timerSec = (publicDoc.gameState && publicDoc.gameState.settings && publicDoc.gameState.settings.roundTimerSeconds) || 0;
          const nextPublic = Object.assign({}, publicDoc, {
            status: 'playing',
            currentTurn: 1,
            roundDeadlineAt: timerSec > 0 ? Date.now() + timerSec * 1000 : null,
            updatedAt: new Date().toISOString(),
          });
          return {
            abort: false,
            nextPublic,
            result: { status: 200, body: { ok: true, status: 'playing', currentTurn: 1 } },
          };
        });
        return sendJson(res, startOutcome.status, startOutcome.body);
      }

      if (!ROLES.includes(role)) {
        return sendJson(res, 400, { error: 'Valid role is required' });
      }
      if (action !== 'lock' && action !== 'unlock') {
        return sendJson(res, 400, { error: 'Unsupported decision action' });
      }

      const outcome = await store.runSessionTransaction(roomCode, ({ publicDoc, privateDoc }) => {
        if (!publicDoc || !privateDoc) {
          return { abort: true, result: { status: 404, body: { error: 'Room not found' } } };
        }
        if (publicDoc.status === 'paused') {
          return { abort: true, result: { status: 409, body: { error: 'Simulation is currently paused by the instructor.' } } };
        }
        if (publicDoc.status !== 'playing') {
          return { abort: true, result: { status: 409, body: { error: 'Round submissions are closed.' } } };
        }
        if (publicDoc.currentTurn !== expectedTurn) {
          return { abort: true, result: { status: 409, body: { error: 'Round has already advanced. State refreshed.' } } };
        }

        const seat = publicDoc.players && publicDoc.players[role];
        if (!auth.isAdmin && (!seat || seat.uid !== auth.uid)) {
          return { abort: true, result: { status: 403, body: { error: `You do not hold the ${role} seat.` } } };
        }

        const submissions = Object.assign(
          { sales: false, production: false, purchasing: false, logistics: false },
          publicDoc.submissions || {}
        );
        const lockedDecisions = Object.assign({}, privateDoc.lockedDecisions || {});

        if (action === 'unlock') {
          submissions[role] = false;
          delete lockedDecisions[role];
          const nextPublic = Object.assign({}, publicDoc, {
            submissions,
            updatedAt: new Date().toISOString(),
          });
          const nextPrivate = Object.assign({}, privateDoc, { lockedDecisions });
          return {
            abort: false,
            nextPublic,
            nextPrivate,
            result: { status: 200, body: { ok: true, locked: false, resolved: false } },
          };
        }

        // Strictly sanitize and schema-strip client decision BEFORE storing in Firestore
        const cleanDecision = sanitizeRoleDecision(role, publicDoc.gameState, decision);

        if (role === 'logistics') {
          const check = engine.evaluateLogisticsPlan(publicDoc.gameState, cleanDecision);
          if (!check.isValid) {
            return {
              abort: true,
              result: { status: 400, body: { error: check.errors[0] || 'Invalid logistics route plan.' } },
            };
          }
        }

        lockedDecisions[role] = cleanDecision;
        submissions[role] = true;

        // Check if all human-seated roles have now locked
        const seatedHumanRoles = ROLES.filter((r) => Boolean(publicDoc.players && publicDoc.players[r]));
        const allSeatedLocked =
          seatedHumanRoles.length > 0 && seatedHumanRoles.every((r) => Boolean(submissions[r]));

        if (!allSeatedLocked) {
          const nextPublic = Object.assign({}, publicDoc, {
            submissions,
            updatedAt: new Date().toISOString(),
          });
          const nextPrivate = Object.assign({}, privateDoc, { lockedDecisions });
          return {
            abort: false,
            nextPublic,
            nextPrivate,
            result: {
              status: 200,
              body: { ok: true, locked: true, resolved: false, submissions },
            },
          };
        }

        // All seated players are locked -> atomically resolve round with deterministic engine
        const fullBundle = buildCompleteDecisionBundle(publicDoc.gameState, lockedDecisions);
        const resolved = engine.resolveRound(publicDoc.gameState, privateDoc.privateState, fullBundle);

        let finalPublicState = resolved.resolvedState;
        let finalPrivateState = resolved.privateState;
        let nextStatus = 'playing';
        let nextTurn = publicDoc.currentTurn;
        const timerSec = (publicDoc.gameState.settings && publicDoc.gameState.settings.roundTimerSeconds) || 0;
        let nextDeadline = null;

        if (resolved.isCompleted) {
          nextStatus = 'completed';
        } else if (resolved.needsVote) {
          nextStatus = 'voting';
        } else {
          const advanced = engine.advanceToNextRound(resolved.resolvedState, resolved.privateState);
          finalPublicState = advanced.publicState;
          finalPrivateState = advanced.privateState;
          nextTurn = publicDoc.currentTurn + 1;
          nextStatus = 'playing';
          nextDeadline = timerSec > 0 ? Date.now() + timerSec * 1000 : null;
        }

        const nowIso = new Date().toISOString();
        const nextPublic = Object.assign({}, publicDoc, {
          status: nextStatus,
          currentTurn: nextTurn,
          roundDeadlineAt: nextDeadline,
          submissions: { sales: false, production: false, purchasing: false, logistics: false },
          votes: {},
          gameState: finalPublicState,
          lastRoundResults: resolved.results,
          updatedAt: nowIso,
        });

        const nextPrivate = Object.assign({}, privateDoc, {
          privateState: finalPrivateState,
          lockedDecisions: {},
        });

        return {
          abort: false,
          nextPublic,
          nextPrivate,
          turnLedger: {
            turn: expectedTurn,
            data: {
              turn: expectedTurn,
              decisions: fullBundle,
              results: resolved.results,
              resolvedAt: nowIso,
            },
          },
          result: {
            status: 200,
            body: {
              ok: true,
              locked: true,
              resolved: true,
              status: nextStatus,
              nextTurn,
            },
          },
        };
      });

      return sendJson(res, outcome.status, outcome.body);
    } catch (err) {
      return sendError(res, err, 'Failed to process decision');
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
