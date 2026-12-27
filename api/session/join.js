const {
  sendJson,
  parseJsonBody,
  verifyFirebaseIdToken,
  hashReclaimPin,
  safeEqual,
} = require('../_auth');
const { getDefaultStore } = require('../_store');

const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const VALID_ROLES = new Set(['sales', 'production', 'purchasing', 'logistics']);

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
      const playerName = String((body && body.playerName) || '').trim().slice(0, 30);
      const role = String((body && body.role) || '').trim();
      const reclaimPin = String((body && body.reclaimPin) || '').trim().slice(0, 12);
      const expectedClassCode = body && body.expectedClassCode
        ? String(body.expectedClassCode).trim().toUpperCase()
        : null;

      if (!ROOM_CODE_RE.test(roomCode)) {
        return sendJson(res, 400, { error: 'Valid 6-character room code is required' });
      }
      if (!playerName) {
        return sendJson(res, 400, { error: 'Player name is required' });
      }
      if (!VALID_ROLES.has(role)) {
        return sendJson(res, 400, { error: 'Invalid role selected' });
      }

      const result = await store.runSessionTransaction(roomCode, ({ publicDoc, privateDoc }) => {
        if (!publicDoc || !privateDoc) {
          return { abort: true, result: { status: 404, body: { error: 'Room not found' } } };
        }

        if (publicDoc.status === 'completed') {
          return { abort: true, result: { status: 409, body: { error: 'This campaign has already ended.' } } };
        }

        if (publicDoc.classCode && publicDoc.classCode !== expectedClassCode) {
          return {
            abort: true,
            result: {
              status: 403,
              body: { error: 'This team belongs to a classroom tournament. Join through Join Class.' },
            },
          };
        }

        const players = Object.assign(
          { sales: null, production: null, purchasing: null, logistics: null },
          publicDoc.players || {}
        );
        const seatSecrets = Object.assign({}, privateDoc.seatSecrets || {});
        const existingSeat = players[role];

        if (existingSeat) {
          const sameUid = existingSeat.uid === auth.uid;
          const expectedHash = seatSecrets[role];
          const providedHash = hashReclaimPin(roomCode, role, reclaimPin);
          const pinMatches = Boolean(expectedHash && providedHash && safeEqual(providedHash, expectedHash));

          if (!sameUid && !pinMatches && !auth.isAdmin) {
            return {
              abort: true,
              result: {
                status: 409,
                body: {
                  error: 'Seat is already taken. Enter your personal Reconnect PIN to reclaim it, or pick another role.',
                  isTaken: true,
                  currentName: existingSeat.name,
                },
              },
            };
          }
        }

        const nextPlayers = Object.assign({}, players, {
          [role]: { name: playerName, uid: auth.uid },
        });
        const nextSeatSecrets = Object.assign({}, seatSecrets);
        if (!existingSeat && reclaimPin) {
          nextSeatSecrets[role] = hashReclaimPin(roomCode, role, reclaimPin);
        }

        const seatUids = Array.from(
          new Set(
            Object.values(nextPlayers)
              .filter((p) => p && p.uid)
              .map((p) => p.uid)
          )
        );

        const nextPublic = Object.assign({}, publicDoc, {
          players: nextPlayers,
          seatUids,
          updatedAt: new Date().toISOString(),
        });
        const nextPrivate = Object.assign({}, privateDoc, {
          seatSecrets: nextSeatSecrets,
        });

        return {
          abort: false,
          nextPublic,
          nextPrivate,
          result: {
            status: 200,
            body: {
              ok: true,
              roomCode,
              role,
              status: nextPublic.status,
              currentTurn: nextPublic.currentTurn,
            },
          },
        };
      });

      return sendJson(res, result.status, result.body);
    } catch (err) {
      const status = (err && err.statusCode) || 500;
      return sendJson(res, status, { error: (err && err.message) || 'Failed to join session' });
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
