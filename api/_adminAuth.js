const crypto = require('node:crypto');

const TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

function getSigningSecret() {
    const dedicatedSecret = process.env.ADMIN_SESSION_SECRET || '';
    if (dedicatedSecret) {
        return crypto.createHash('sha256').update(`label-co-admin:${dedicatedSecret}`).digest();
    }
    // In production, never derive the HMAC signing key from ADMIN_PIN (prevents offline PIN brute force)
    if (process.env.VERCEL_ENV === 'production') {
        return null;
    }
    const devFallback = process.env.ADMIN_PIN || '';
    if (!devFallback) return null;
    return crypto.createHash('sha256').update(`label-co-admin:${devFallback}`).digest();
}

function sendJson(res, statusCode, payload, extraHeaders) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (extraHeaders) {
        Object.entries(extraHeaders).forEach(([k, v]) => res.setHeader(k, v));
    }
    res.end(JSON.stringify(payload));
}

function readRawBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        let aborted = false;

        req.on('data', (chunk) => {
            if (aborted) return;
            body += chunk;
            if (body.length > 2048) {
                aborted = true;
                reject(new Error('Request body too large'));
                req.destroy();
            }
        });
        req.on('end', () => {
            if (!aborted) resolve(body);
        });
        req.on('error', (err) => {
            if (!aborted) reject(err);
        });
    });
}

async function parseJsonBody(req) {
    if (req.body !== undefined && req.body !== null) {
        if (typeof req.body === 'string') {
            return req.body ? JSON.parse(req.body) : {};
        }
        if (Buffer.isBuffer(req.body)) {
            const text = req.body.toString('utf8');
            return text ? JSON.parse(text) : {};
        }
        if (typeof req.body === 'object') {
            return req.body;
        }
    }

    const rawBody = await readRawBody(req);
    return rawBody ? JSON.parse(rawBody) : {};
}

// Constant-time comparison with fixed-length SHA-256 digests so secret length never leaks via timing
function safeEqual(a, b) {
    const leftHash = crypto.createHash('sha256').update(String(a || ''), 'utf8').digest();
    const rightHash = crypto.createHash('sha256').update(String(b || ''), 'utf8').digest();
    return crypto.timingSafeEqual(leftHash, rightHash);
}

function issueAdminToken(nowMs = Date.now()) {
    const secret = getSigningSecret();
    if (!secret) return null;

    const payload = {
        role: 'instructor',
        iat: nowMs,
        exp: nowMs + TOKEN_TTL_MS,
        nonce: crypto.randomBytes(12).toString('hex')
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    return {
        token: `${encoded}.${sig}`,
        expiresAt: payload.exp
    };
}

function verifyAdminToken(token, nowMs = Date.now()) {
    const secret = getSigningSecret();
    if (!secret || typeof token !== 'string') {
        return { valid: false, reason: 'missing_token' };
    }

    const parts = token.split('.');
    if (parts.length !== 2) {
        return { valid: false, reason: 'malformed_token' };
    }

    const [encoded, providedSig] = parts;
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    if (!safeEqual(providedSig, expectedSig)) {
        return { valid: false, reason: 'invalid_signature' };
    }

    try {
        const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        if (decoded.role !== 'instructor' || typeof decoded.exp !== 'number') {
            return { valid: false, reason: 'invalid_claims' };
        }
        if (nowMs >= decoded.exp) {
            return { valid: false, reason: 'expired' };
        }
        return { valid: true, expiresAt: decoded.exp };
    } catch (e) {
        return { valid: false, reason: 'invalid_payload' };
    }
}

module.exports = {
    TOKEN_TTL_MS,
    sendJson,
    parseJsonBody,
    safeEqual,
    issueAdminToken,
    verifyAdminToken
};
