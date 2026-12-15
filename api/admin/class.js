const crypto = require('node:crypto');
const { sendJson, parseJsonBody, verifyAdminToken } = require('../_adminAuth');
const {
    toFirestoreFields,
    docPath,
    querySessionsByClassCode,
    listSessionsMeta,
    commitWrites
} = require('../_firebaseAdmin');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;

function generateCode() {
    const bytes = crypto.randomBytes(6);
    let out = '';
    for (let i = 0; i < 6; i++) {
        out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    }
    return out;
}

function extractBearerToken(req, body) {
    const authHeader = req.headers && (req.headers.authorization || req.headers.Authorization);
    if (authHeader && String(authHeader).startsWith('Bearer ')) {
        return String(authHeader).slice(7).trim();
    }
    return (body && body.adminToken) || '';
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed' });
    }

    try {
        const body = await parseJsonBody(req);
        const token = extractBearerToken(req, body);
        const authResult = verifyAdminToken(token);
        if (!authResult.valid) {
            return sendJson(res, 401, { error: 'Valid instructor admin session required', reason: authResult.reason });
        }

        const action = body && body.action;

        if (action === 'createClass') {
            const instructorName = String((body && body.instructorName) || '').trim();
            const numTeams = parseInt(body && body.numTeams, 10);
            const initialGameState = body && body.initialGameState;

            if (!instructorName || instructorName.length > 50) {
                return sendJson(res, 400, { error: 'Instructor name must be 1–50 characters' });
            }
            if (!Number.isInteger(numTeams) || numTeams < 1 || numTeams > 40) {
                return sendJson(res, 400, { error: 'Number of teams must be between 1 and 40' });
            }
            if (!initialGameState || typeof initialGameState !== 'object') {
                return sendJson(res, 400, { error: 'Initial gameState payload is required' });
            }

            const { docs: existing, projectId } = await listSessionsMeta();
            if (existing.length + numTeams > 100) {
                return sendJson(res, 409, {
                    error: 'Global game limit reached (100). Use Clean DB in the Admin Panel to remove old sessions.'
                });
            }

            const classCode = String((body && body.classCode) || generateCode()).trim().toUpperCase();
            if (!ROOM_CODE_RE.test(classCode)) {
                return sendJson(res, 400, { error: 'Invalid classCode format' });
            }

            const existingIds = new Set(existing.map((d) => d.id));
            const nowIso = new Date().toISOString();
            const writes = [];
            const roomCodes = [];

            for (let i = 1; i <= numTeams; i++) {
                let roomCode = generateCode();
                while (existingIds.has(roomCode) || roomCodes.includes(roomCode)) {
                    roomCode = generateCode();
                }
                roomCodes.push(roomCode);

                const docData = {
                    roomCode,
                    classCode,
                    teamName: `Team ${i}`,
                    instructorName,
                    demandScenarioSeed: classCode,
                    status: 'waiting_for_instructor',
                    currentTurn: 0,
                    players: { sales: null, production: null, purchasing: null, logistics: null },
                    gameState: {
                        ...initialGameState,
                        classCode,
                        demandScenarioSeed: classCode
                    },
                    submissions: { sales: false, production: false, purchasing: false, logistics: false },
                    votes: {}
                };

                const fields = toFirestoreFields(docData);
                fields.createdAt = { timestampValue: nowIso };

                writes.push({
                    update: {
                        name: docPath(projectId, roomCode),
                        fields
                    }
                });
            }

            await commitWrites(writes);
            return sendJson(res, 200, { ok: true, classCode, roomCodes });
        }

        if (action === 'startClassGames') {
            const classCode = String((body && body.classCode) || '').trim().toUpperCase();
            if (!ROOM_CODE_RE.test(classCode)) {
                return sendJson(res, 400, { error: 'Valid 6-character classCode is required' });
            }

            const { docs, projectId } = await querySessionsByClassCode(classCode, ['roomCode', 'status', 'players']);
            const nowIso = new Date().toISOString();
            const writes = [];
            let startedCount = 0;
            let deletedCount = 0;

            docs.forEach((doc) => {
                const p = (doc.data && doc.data.players) || {};
                const isEmpty = !p.sales && !p.production && !p.purchasing && !p.logistics;
                if (isEmpty) {
                    writes.push({ delete: docPath(projectId, doc.id) });
                    deletedCount += 1;
                } else if (doc.data.status === 'waiting_for_instructor') {
                    writes.push({
                        update: {
                            name: docPath(projectId, doc.id),
                            fields: {
                                status: { stringValue: 'playing' },
                                currentTurn: { integerValue: '1' },
                                updatedAt: { timestampValue: nowIso }
                            }
                        },
                        updateMask: { fieldPaths: ['status', 'currentTurn', 'updatedAt'] }
                    });
                    startedCount += 1;
                }
            });

            await commitWrites(writes);
            return sendJson(res, 200, { ok: true, startedCount, deletedCount });
        }

        if (action === 'setClassPaused') {
            const classCode = String((body && body.classCode) || '').trim().toUpperCase();
            const paused = Boolean(body && body.paused);
            if (!ROOM_CODE_RE.test(classCode)) {
                return sendJson(res, 400, { error: 'Valid 6-character classCode is required' });
            }

            const fromStatus = paused ? 'playing' : 'paused';
            const toStatus = paused ? 'paused' : 'playing';
            const { docs, projectId } = await querySessionsByClassCode(classCode, ['roomCode', 'status']);
            const nowIso = new Date().toISOString();
            const writes = [];

            docs.forEach((doc) => {
                if (doc.data && doc.data.status === fromStatus) {
                    writes.push({
                        update: {
                            name: docPath(projectId, doc.id),
                            fields: {
                                status: { stringValue: toStatus },
                                updatedAt: { timestampValue: nowIso }
                            }
                        },
                        updateMask: { fieldPaths: ['status', 'updatedAt'] }
                    });
                }
            });

            await commitWrites(writes);
            return sendJson(res, 200, { ok: true, updatedCount: writes.length });
        }

        if (action === 'cleanupOldSessions') {
            const currentClassCode = String((body && body.currentClassCode) || '').trim().toUpperCase();
            const { docs, projectId } = await listSessionsMeta();
            const writes = [];

            docs.forEach((doc) => {
                const docClass = (doc.data && doc.data.classCode) || '';
                if (!currentClassCode || docClass !== currentClassCode) {
                    writes.push({ delete: docPath(projectId, doc.id) });
                }
            });

            await commitWrites(writes);
            return sendJson(res, 200, { ok: true, deletedCount: writes.length });
        }

        return sendJson(res, 400, { error: 'Unsupported admin action' });
    } catch (error) {
        console.error('Admin class API error:', error);
        return sendJson(res, 500, { error: (error && error.message) || 'Admin operation failed' });
    }
};
