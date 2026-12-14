const { sendJson, parseJsonBody, verifyAdminToken } = require('./_adminAuth');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST' && req.method !== 'GET') {
        res.setHeader('Allow', 'GET, POST');
        return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (!process.env.ADMIN_PIN && !process.env.ADMIN_SESSION_SECRET) {
        return sendJson(res, 500, { valid: false, error: 'Admin authentication is not configured' });
    }

    try {
        let token = '';
        const authHeader = req.headers && (req.headers.authorization || req.headers.Authorization);
        if (authHeader && String(authHeader).startsWith('Bearer ')) {
            token = String(authHeader).slice(7).trim();
        } else if (req.method === 'POST') {
            const body = await parseJsonBody(req);
            token = (body && body.token) || '';
        }

        const result = verifyAdminToken(token);
        if (!result.valid) {
            return sendJson(res, 401, { valid: false, reason: result.reason });
        }

        return sendJson(res, 200, { valid: true, expiresAt: result.expiresAt });
    } catch (error) {
        return sendJson(res, 400, { valid: false, error: 'Invalid request' });
    }
};
