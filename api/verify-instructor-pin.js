const {
  sendJson,
  parseJsonBody,
  safeEqual,
  issueAdminToken,
  getTrustedClientIp,
  hashClientIp,
} = require('./_auth');
const { getDefaultStore, mintFirebaseCustomToken } = require('./_store');

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function createHandler(deps = {}) {
  const store = deps.store || getDefaultStore();

  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (!process.env.ADMIN_PIN) {
      return sendJson(res, 500, { error: 'Admin PIN is not configured' });
    }

    const nowMs = Date.now();
    const ipKey = hashClientIp(getTrustedClientIp(req));
    const limit = await store.checkAndRecordRateLimit(ipKey, 'check', nowMs, MAX_ATTEMPTS, WINDOW_MS);
    if (limit.blocked) {
      return sendJson(
        res,
        429,
        { valid: false, error: `Too many invalid attempts. Try again in ${limit.retryAfterSec}s.` },
        { 'Retry-After': String(limit.retryAfterSec) }
      );
    }

    try {
      const payload = await parseJsonBody(req);
      const isValid = safeEqual(payload && payload.pin, process.env.ADMIN_PIN);

      if (!isValid) {
        await store.checkAndRecordRateLimit(ipKey, 'fail', nowMs, MAX_ATTEMPTS, WINDOW_MS);
        return sendJson(res, 200, { valid: false });
      }

      const session = issueAdminToken(nowMs);
      if (!session) {
        return sendJson(res, 500, {
          valid: false,
          error: 'ADMIN_SESSION_SECRET must be configured on the server.',
        });
      }

      await store.checkAndRecordRateLimit(ipKey, 'clear', nowMs, MAX_ATTEMPTS, WINDOW_MS);
      const firebaseCustomToken = mintFirebaseCustomToken('instructor-admin', { admin: true });
      return sendJson(res, 200, {
        valid: true,
        adminToken: session.token,
        expiresAt: session.expiresAt,
        firebaseCustomToken: firebaseCustomToken || null,
        firebaseAuthReady: Boolean(firebaseCustomToken),
      });
    } catch (error) {
      const status = (error && error.statusCode) || 400;
      return sendJson(res, status, {
        error: status === 413 ? 'Request body too large' : 'Invalid request body',
      });
    }
  };
}

const defaultHandler = createHandler();
defaultHandler.createHandler = createHandler;
module.exports = defaultHandler;
