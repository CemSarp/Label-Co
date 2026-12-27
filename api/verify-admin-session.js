const { sendJson, parseJsonBody, verifyAdminToken, extractBearerToken } = require('./_auth');
const { mintFirebaseCustomToken } = require('./_store');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (!process.env.ADMIN_PIN && !process.env.ADMIN_SESSION_SECRET) {
    return sendJson(res, 500, { valid: false, error: 'Admin authentication is not configured' });
  }

  try {
    let token = extractBearerToken(req);
    if (!token && req.method === 'POST') {
      const body = await parseJsonBody(req);
      token = (body && body.token) || '';
    }

    const result = verifyAdminToken(token);
    if (!result.valid) {
      const status = result.reason === 'server_misconfigured' ? 500 : 401;
      return sendJson(res, status, { valid: false, reason: result.reason });
    }

    const firebaseCustomToken = mintFirebaseCustomToken('instructor-admin', { admin: true });
    return sendJson(res, 200, {
      valid: true,
      expiresAt: result.expiresAt,
      firebaseCustomToken: firebaseCustomToken || null,
      firebaseAuthReady: Boolean(firebaseCustomToken),
    });
  } catch {
    return sendJson(res, 400, { valid: false, error: 'Invalid request' });
  }
};
