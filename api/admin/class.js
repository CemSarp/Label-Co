const crypto = require('node:crypto');
const { sendJson, parseJsonBody, verifyAdminToken, extractBearerToken } = require('../_auth');
const { getDefaultStore } = require('../_store');
const engine = require('../_engine.cjs');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const ROLES = ['sales', 'production', 'purchasing', 'logistics'];

function generateCode() {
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

    try {
      const body = await parseJsonBody(req);
      const token = extractBearerToken(req, body && body.adminToken);
      const authResult = verifyAdminToken(token);
      if (!authResult.valid) {
        return sendJson(res, 401, {
          error: 'Valid instructor admin session required',
          reason: authResult.reason,
        });
      }

      const action = body && body.action;

      if (action === 'createClass') {
        const instructorName = String((body && body.instructorName) || '').trim();
        const numTeams = parseInt(body && body.numTeams, 10);
        const settings = (body && body.settings) || {};

        if (!instructorName || instructorName.length > 50) {
          return sendJson(res, 400, { error: 'Instructor name must be 1–50 characters' });
        }
        if (!Number.isInteger(numTeams) || numTeams < 1 || numTeams > 40) {
          return sendJson(res, 400, { error: 'Number of teams must be between 1 and 40' });
        }

        const existing = await store.listSessionsMeta();
        if (existing.length + numTeams > 100) {
          return sendJson(res, 409, {
            error: 'Global session limit reached (100). Clean up old sessions in the Admin Panel first.',
          });
        }

        const existingIds = new Set(existing.map((d) => d.id));
        const existingClasses = new Set(existing.map((d) => d.data && d.data.classCode).filter(Boolean));

        let classCode = body && body.classCode
          ? String(body.classCode).trim().toUpperCase()
          : generateCode();
        if (!ROOM_CODE_RE.test(classCode)) {
          return sendJson(res, 400, { error: 'Invalid classCode format' });
        }
        if (existingClasses.has(classCode)) {
          return sendJson(res, 409, { error: `Class code ${classCode} already exists.` });
        }

        // Build canonical campaign state server-side (identical deterministic seed for all teams)
        const { publicState, privateState } = engine.createCampaign({
          totalTurns: settings.totalTurns,
          advisorMode: settings.advisorMode,
          eventsEnabled: settings.eventsEnabled,
          roundTimerSeconds: settings.roundTimerSeconds,
          classCode,
          seed: classCode,
        });

        const nowIso = new Date().toISOString();
        const entries = [];
        const roomCodes = [];

        for (let i = 1; i <= numTeams; i++) {
          let roomCode = generateCode();
          while (existingIds.has(roomCode) || roomCodes.includes(roomCode)) {
            roomCode = generateCode();
          }
          roomCodes.push(roomCode);

          entries.push({
            roomCode,
            publicDoc: {
              roomCode,
              classCode,
              teamName: `Team ${i}`,
              instructorName,
              status: 'waiting_for_instructor',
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
            },
            privateDoc: {
              privateState,
              lockedDecisions: {},
              seatSecrets: {},
            },
          });
        }

        await store.createClassAtomic(entries);
        return sendJson(res, 200, { ok: true, classCode, roomCodes });
      }

      if (action === 'startClassGames') {
        const classCode = String((body && body.classCode) || '').trim().toUpperCase();
        if (!ROOM_CODE_RE.test(classCode)) {
          return sendJson(res, 400, { error: 'Valid 6-character classCode is required' });
        }

        const docs = await store.querySessionsByClassCode(classCode);
        const seatedDocs = docs.filter((d) => {
          const p = (d.data && d.data.players) || {};
          return Boolean(p.sales || p.production || p.purchasing || p.logistics);
        });

        if (seatedDocs.length === 0) {
          return sendJson(res, 409, {
            error: 'No students are seated yet. Wait for at least one team to join before starting.',
          });
        }

        const nowIso = new Date().toISOString();
        const patches = [];
        let startedCount = 0;
        let deletedCount = 0;

        for (const doc of docs) {
          const p = (doc.data && doc.data.players) || {};
          const isEmpty = !p.sales && !p.production && !p.purchasing && !p.logistics;
          if (isEmpty) {
            await store.deleteSessionDeep(doc.id);
            deletedCount += 1;
          } else if (doc.data.status === 'waiting_for_instructor') {
            const timerSec =
              (doc.data.gameState && doc.data.gameState.settings && doc.data.gameState.settings.roundTimerSeconds) ||
              0;
            patches.push({
              roomCode: doc.id,
              fields: {
                status: 'playing',
                currentTurn: 1,
                roundDeadlineAt: timerSec > 0 ? Date.now() + timerSec * 1000 : null,
                updatedAt: nowIso,
              },
            });
            startedCount += 1;
          }
        }

        if (patches.length > 0) {
          await store.patchSessionsBatch(patches);
        }
        return sendJson(res, 200, { ok: true, startedCount, deletedCount });
      }

      if (action === 'setClassPaused') {
        const classCode = String((body && body.classCode) || '').trim().toUpperCase();
        const paused = Boolean(body && body.paused);
        if (!ROOM_CODE_RE.test(classCode)) {
          return sendJson(res, 400, { error: 'Valid 6-character classCode is required' });
        }

        const docs = await store.querySessionsByClassCode(classCode);
        const nowIso = new Date().toISOString();
        const patches = [];

        docs.forEach((doc) => {
          const st = doc.data && doc.data.status;
          if (paused && (st === 'playing' || st === 'voting')) {
            patches.push({
              roomCode: doc.id,
              fields: {
                status: 'paused',
                pausedFromStatus: st,
                updatedAt: nowIso,
              },
            });
          } else if (!paused && st === 'paused') {
            const resumeTo = doc.data.pausedFromStatus === 'voting' ? 'voting' : 'playing';
            patches.push({
              roomCode: doc.id,
              fields: {
                status: resumeTo,
                pausedFromStatus: null,
                updatedAt: nowIso,
              },
            });
          }
        });

        if (patches.length > 0) {
          await store.patchSessionsBatch(patches);
        }
        return sendJson(res, 200, { ok: true, updatedCount: patches.length });
      }

      // Deadlock rescue: instructor forces a stuck team's round or vote forward using AI Co-Pilot
      if (action === 'forceAdvanceRound') {
        const roomCode = String((body && body.roomCode) || '').trim().toUpperCase();
        if (!ROOM_CODE_RE.test(roomCode)) {
          return sendJson(res, 400, { error: 'Valid 6-character roomCode is required' });
        }

        const result = await store.runSessionTransaction(roomCode, ({ publicDoc, privateDoc }) => {
          if (!publicDoc || !privateDoc) {
            return { abort: true, result: { status: 404, body: { error: 'Room not found' } } };
          }
          const nowIso = new Date().toISOString();
          if (publicDoc.status === 'voting') {
            const winner = engine.resolveTeamInvestmentVote(
              publicDoc.votes || {},
              publicDoc.gameState,
              privateDoc.privateState.seed
            );
            const advanced = engine.applyInvestmentVoteAndAdvance(
              publicDoc.gameState,
              privateDoc.privateState,
              winner
            );
            return {
              abort: false,
              nextPublic: Object.assign({}, publicDoc, {
                status: 'playing',
                currentTurn: publicDoc.currentTurn + 1,
                votes: {},
                submissions: { sales: false, production: false, purchasing: false, logistics: false },
                gameState: advanced.publicState,
                updatedAt: nowIso,
              }),
              nextPrivate: Object.assign({}, privateDoc, {
                privateState: advanced.privateState,
                lockedDecisions: {},
              }),
              result: { status: 200, body: { ok: true, advancedFrom: 'voting', nextTurn: publicDoc.currentTurn + 1 } },
            };
          }

          if (publicDoc.status !== 'playing') {
            return { abort: true, result: { status: 409, body: { error: 'Room is not in an active round.' } } };
          }

          const locked = privateDoc.lockedDecisions || {};
          const bundle = {};
          const autoFilledRoles = [];
          for (const role of ROLES) {
            if (locked[role]) {
              bundle[role] = locked[role];
            } else {
              bundle[role] = engine.computeAiCopilotDecision(publicDoc.gameState, role);
              autoFilledRoles.push(role);
            }
          }

          const resolved = engine.resolveRound(publicDoc.gameState, privateDoc.privateState, bundle);
          let finalPublicState = resolved.resolvedState;
          let finalPrivateState = resolved.privateState;
          let nextStatus = 'playing';
          let nextTurn = publicDoc.currentTurn;

          if (resolved.isCompleted) {
            nextStatus = 'completed';
          } else if (resolved.needsVote) {
            nextStatus = 'voting';
          } else {
            const adv = engine.advanceToNextRound(resolved.resolvedState, resolved.privateState);
            finalPublicState = adv.publicState;
            finalPrivateState = adv.privateState;
            nextTurn = publicDoc.currentTurn + 1;
          }

          return {
            abort: false,
            nextPublic: Object.assign({}, publicDoc, {
              status: nextStatus,
              currentTurn: nextTurn,
              submissions: { sales: false, production: false, purchasing: false, logistics: false },
              votes: {},
              gameState: finalPublicState,
              lastRoundResults: resolved.results,
              updatedAt: nowIso,
            }),
            nextPrivate: Object.assign({}, privateDoc, {
              privateState: finalPrivateState,
              lockedDecisions: {},
            }),
            turnLedger: {
              turn: publicDoc.currentTurn,
              data: {
                turn: publicDoc.currentTurn,
                decisions: bundle,
                autoFilledRoles,
                results: resolved.results,
                resolvedAt: nowIso,
              },
            },
            result: { status: 200, body: { ok: true, autoFilledRoles, nextTurn, status: nextStatus } },
          };
        });

        return sendJson(res, result.status, result.body);
      }

      // Instructor releases a seat if a student loses their laptop/session
      if (action === 'releaseSeat') {
        const roomCode = String((body && body.roomCode) || '').trim().toUpperCase();
        const role = String((body && body.role) || '').trim();
        if (!ROOM_CODE_RE.test(roomCode) || !ROLES.includes(role)) {
          return sendJson(res, 400, { error: 'Valid roomCode and role are required' });
        }

        const result = await store.runSessionTransaction(roomCode, ({ publicDoc, privateDoc }) => {
          if (!publicDoc || !privateDoc) {
            return { abort: true, result: { status: 404, body: { error: 'Room not found' } } };
          }
          const nextPlayers = Object.assign({}, publicDoc.players || {}, { [role]: null });
          const seatUids = Array.from(
            new Set(Object.values(nextPlayers).filter((p) => p && p.uid).map((p) => p.uid))
          );
          const nextSecrets = Object.assign({}, privateDoc.seatSecrets || {});
          delete nextSecrets[role];

          return {
            abort: false,
            nextPublic: Object.assign({}, publicDoc, {
              players: nextPlayers,
              seatUids,
              updatedAt: new Date().toISOString(),
            }),
            nextPrivate: Object.assign({}, privateDoc, { seatSecrets: nextSecrets }),
            result: { status: 200, body: { ok: true, releasedRole: role } },
          };
        });
        return sendJson(res, result.status, result.body);
      }

      if (action === 'cleanupOldSessions') {
        const currentClassCode = String((body && body.currentClassCode) || '').trim().toUpperCase();
        const maxAgeHours = Number(body && body.maxAgeHours);
        const cutoffMs =
          Number.isFinite(maxAgeHours) && maxAgeHours > 0
            ? Date.now() - maxAgeHours * 3600 * 1000
            : null;

        const docs = await store.listSessionsMeta();
        let deletedCount = 0;

        for (const doc of docs) {
          const docClass = (doc.data && doc.data.classCode) || '';
          if (currentClassCode && docClass === currentClassCode) continue;
          if (cutoffMs && doc.data && doc.data.createdAt) {
            const createdMs = Date.parse(doc.data.createdAt);
            if (Number.isFinite(createdMs) && createdMs > cutoffMs) continue;
          }
          await store.deleteSessionDeep(doc.id);
          deletedCount += 1;
        }

        return sendJson(res, 200, { ok: true, deletedCount });
      }

      return sendJson(res, 400, { error: 'Unsupported admin action' });
    } catch (error) {
      console.error('Admin class API error:', error);
      const status = (error && error.statusCode) || 500;
      return sendJson(res, status, { error: (error && error.message) || 'Admin operation failed' });
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
