const { sendJson } = require('./_adminAuth');
const { querySessionsByClassCode } = require('./_firebaseAdmin');

const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;

// Public classroom lobby lookup scoped strictly to a single exact 6-character classCode.
// Returns only minimal roster metadata (no gameState, financials, or other rooms) so
// Firestore `sessions` collection listing can remain locked strictly to `isAdmin()`.
module.exports = async function handler(req, res) {
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed' });
    }

    try {
        const url = new URL(req.url || '/', 'http://localhost');
        const classCode = String((req.query && req.query.classCode) || url.searchParams.get('classCode') || '')
            .trim()
            .toUpperCase();

        if (!ROOM_CODE_RE.test(classCode)) {
            return sendJson(res, 400, { error: 'Valid 6-character classCode is required' });
        }

        const { docs } = await querySessionsByClassCode(classCode, [
            'roomCode',
            'classCode',
            'teamName',
            'status',
            'currentTurn',
            'players'
        ]);

        const sanitizePlayer = (slot) => (slot && slot.name ? { name: slot.name } : null);
        const teams = docs.map((doc) => {
            const d = doc.data || {};
            const p = d.players || {};
            return {
                roomCode: d.roomCode || doc.id,
                classCode: d.classCode || classCode,
                teamName: d.teamName || doc.id,
                status: d.status || 'waiting_for_instructor',
                currentTurn: typeof d.currentTurn === 'number' ? d.currentTurn : 0,
                players: {
                    sales: sanitizePlayer(p.sales),
                    production: sanitizePlayer(p.production),
                    purchasing: sanitizePlayer(p.purchasing),
                    logistics: sanitizePlayer(p.logistics)
                }
            };
        });

        return sendJson(res, 200, { classCode, teams });
    } catch (error) {
        console.error('Class roster API error:', error);
        return sendJson(res, 500, { error: 'Unable to load class roster' });
    }
};
