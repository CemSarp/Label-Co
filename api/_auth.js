const crypto = require('node:crypto');

const TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const DEFAULT_MAX_BODY_BYTES = 65536; // 64 KB
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = null;
let cachedCertsExpiresAt = 0;

function getSigningSecret() {
  const dedicatedSecret = process.env.ADMIN_SESSION_SECRET || '';
  if (dedicatedSecret) {
    return crypto.createHash('sha256').update(`label-co-admin-v2:${dedicatedSecret}`).digest();
  }
  if (process.env.VERCEL_ENV === 'production') {
    return null;
  }
  const devFallback = process.env.ADMIN_PIN || '';
  if (!devFallback) return null;
  return crypto.createHash('sha256').update(`label-co-admin-v2:${devFallback}`).digest();
}

function sendJson(res, statusCode, payload, extraHeaders) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!extraHeaders || !('Cache-Control' in extraHeaders)) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (extraHeaders) {
    Object.entries(extraHeaders).forEach(([k, v]) => res.setHeader(k, v));
  }
  res.end(JSON.stringify(payload));
}

// Never leak internal stack traces, OAuth responses, or Firestore paths on 5xx errors
function sendError(res, err, fallbackMessage) {
  const status = (err && err.statusCode) || 500;
  if (status >= 500) {
    console.error(`[API 5xx] ${fallbackMessage}:`, err && err.message ? err.message : err);
    return sendJson(res, status, { error: fallbackMessage });
  }
  return sendJson(res, status, { error: (err && err.message) || fallbackMessage });
}

function readRawBody(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      size += buf.length;
      if (size > maxBytes) {
        aborted = true;
        const err = new Error('Request body too large');
        err.statusCode = 413;
        reject(err);
        if (typeof req.destroy === 'function') req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

async function parseJsonBody(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  const contentLen = req.headers && Number(req.headers['content-length']);
  if (Number.isFinite(contentLen) && contentLen > maxBytes) {
    const err = new Error('Request body too large');
    err.statusCode = 413;
    throw err;
  }

  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body ? JSON.parse(req.body) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > maxBytes) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        throw err;
      }
      const text = req.body.toString('utf8');
      return text ? JSON.parse(text) : {};
    }
    if (typeof req.body === 'object') {
      // Guard pre-parsed Vercel body objects against oversized payload abuse
      if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > maxBytes) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }
  }
  const raw = await readRawBody(req, maxBytes);
  return raw ? JSON.parse(raw) : {};
}

// Constant-time fixed-length SHA-256 comparison (prevents secret length & byte timing leaks)
function safeEqual(a, b) {
  const leftHash = crypto.createHash('sha256').update(String(a || ''), 'utf8').digest();
  const rightHash = crypto.createHash('sha256').update(String(b || ''), 'utf8').digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function hashReclaimPin(roomCode, role, pin) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) return null;
  const pepper = process.env.ADMIN_SESSION_SECRET || '';
  if (!pepper && process.env.VERCEL_ENV === 'production') {
    const err = new Error('Server security secret is not configured');
    err.statusCode = 500;
    throw err;
  }
  const effectivePepper = pepper || process.env.FIREBASE_PROJECT_ID || 'label-co-dev-pin';
  return crypto
    .createHmac('sha256', effectivePepper)
    .update(`reclaim-v2:${String(roomCode).toUpperCase()}:${role}:${cleanPin}`)
    .digest('hex');
}

function getTrustedClientIp(req) {
  const headers = req.headers || {};
  // On Vercel, x-vercel-forwarded-for is set by the platform edge and cannot be client-spoofed
  const vercelIp = headers['x-vercel-forwarded-for'];
  if (vercelIp) return String(vercelIp).split(',')[0].trim();

  const forwarded = headers['x-forwarded-for'];
  if (forwarded) {
    const parts = String(forwarded).split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'local';
}

function hashClientIp(ip) {
  return crypto.createHash('sha256').update(`ip:${String(ip)}`).digest('hex').slice(0, 32);
}

function issueAdminToken(nowMs = Date.now()) {
  const secret = getSigningSecret();
  if (!secret) return null;

  const payload = {
    role: 'instructor',
    iat: nowMs,
    exp: nowMs + TOKEN_TTL_MS,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresAt: payload.exp };
}

function verifyAdminToken(token, nowMs = Date.now()) {
  const secret = getSigningSecret();
  if (!secret) return { valid: false, reason: 'server_misconfigured' };
  if (typeof token !== 'string' || !token) return { valid: false, reason: 'missing_token' };

  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'malformed_token' };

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
  } catch {
    return { valid: false, reason: 'invalid_payload' };
  }
}

function extractBearerToken(req, bodyFallback) {
  const authHeader = req.headers && (req.headers.authorization || req.headers.Authorization);
  if (authHeader && String(authHeader).startsWith('Bearer ')) {
    return String(authHeader).slice(7).trim();
  }
  return bodyFallback || '';
}

async function fetchGooglePublicCerts() {
  const now = Date.now();
  if (cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  cachedCerts = await res.json();
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

// Zero-dependency Firebase Auth ID Token verifier using Google's official public x509 keys
async function verifyFirebaseIdToken(req, options = {}) {
  if (typeof options.verifyIdToken === 'function') {
    return options.verifyIdToken(req);
  }
  const token = extractBearerToken(req);
  if (!token) {
    return { valid: false, reason: 'missing_auth_token' };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || '';
  if (!projectId) {
    return { valid: false, reason: 'missing_project_id' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'malformed_jwt' };
  }

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'RS256' || !header.kid) {
      return { valid: false, reason: 'unsupported_alg' };
    }

    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      return { valid: false, reason: 'unknown_kid' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBuf = Buffer.from(parts[2], 'base64url');
    if (!verifier.verify(certPem, sigBuf)) {
      return { valid: false, reason: 'invalid_signature' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return { valid: false, reason: 'token_expired' };
    }
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
      return { valid: false, reason: 'invalid_iat' };
    }
    if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
      return { valid: false, reason: 'invalid_auth_time' };
    }
    if (payload.aud !== projectId) {
      return { valid: false, reason: 'audience_mismatch' };
    }
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
      return { valid: false, reason: 'issuer_mismatch' };
    }
    if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
      return { valid: false, reason: 'invalid_subject' };
    }
    if (!payload.firebase || typeof payload.firebase !== 'object') {
      return { valid: false, reason: 'missing_firebase_claim' };
    }

    return {
      valid: true,
      uid: payload.sub,
      isAdmin: payload.admin === true,
    };
  } catch (err) {
    return { valid: false, reason: err && err.message ? err.message : 'jwt_verify_failed' };
  }
}

module.exports = {
  TOKEN_TTL_MS,
  sendJson,
  sendError,
  parseJsonBody,
  safeEqual,
  hashReclaimPin,
  getTrustedClientIp,
  hashClientIp,
  issueAdminToken,
  verifyAdminToken,
  extractBearerToken,
  verifyFirebaseIdToken,
};
