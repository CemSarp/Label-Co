const {
    sendJson,
    parseJsonBody,
    safeEqual,
    issueAdminToken
} = require('./_adminAuth');
const { mintFirebaseCustomToken } = require('./_firebaseAdmin');

// In-memory sliding-window brute-force throttle per client IP
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const attemptStore = new Map();

function getClientKey(req) {
    const forwarded = req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']);
    if (forwarded) {
        return String(forwarded).split(',')[0].trim();
    }
    return (req.socket && req.socket.remoteAddress) || 'local';
}

function checkRateLimit(clientKey, nowMs) {
    const entry = attemptStore.get(clientKey);
    if (!entry || nowMs - entry.windowStart >= WINDOW_MS) {
        return { blocked: false, remaining: MAX_ATTEMPTS };
    }
    if (entry.failures >= MAX_ATTEMPTS) {
        const retryAfterSec = Math.max(1, Math.ceil((entry.windowStart + WINDOW_MS - nowMs) / 1000));
        return { blocked: true, retryAfterSec };
    }
    return { blocked: false, remaining: MAX_ATTEMPTS - entry.failures };
}

function recordFailure(clientKey, nowMs) {
    const entry = attemptStore.get(clientKey);
    if (!entry || nowMs - entry.windowStart >= WINDOW_MS) {
        attemptStore.set(clientKey, { failures: 1, windowStart: nowMs });
    } else {
        entry.failures += 1;
    }
}

function clearFailures(clientKey) {
    attemptStore.delete(clientKey);
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (!process.env.ADMIN_PIN) {
        return sendJson(res, 500, { error: 'Admin PIN is not configured' });
    }

    const nowMs = Date.now();
    const clientKey = getClientKey(req);
    const limit = checkRateLimit(clientKey, nowMs);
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
            recordFailure(clientKey, nowMs);
            return sendJson(res, 200, { valid: false });
        }

        clearFailures(clientKey);
        const session = issueAdminToken(nowMs);
        const firebaseCustomToken = mintFirebaseCustomToken('instructor-admin', { admin: true });
        return sendJson(res, 200, {
            valid: true,
            adminToken: session.token,
            expiresAt: session.expiresAt,
            firebaseCustomToken: firebaseCustomToken || null
        });
    } catch (error) {
        const status = error && error.message === 'Request body too large' ? 413 : 400;
        return sendJson(res, status, { error: status === 413 ? 'Request body too large' : 'Invalid request body' });
    }
};

// Exported for deterministic unit tests
module.exports._resetRateLimiter = function () {
    attemptStore.clear();
};
