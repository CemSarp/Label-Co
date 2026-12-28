const crypto = require('node:crypto');

// =============================================================================
// SessionStorePort Seam — Two Real Adapters
//   1. createFirestoreStoreAdapter(): Production Firestore REST API with real
//      readWrite OCC transactions, NaN-safe codec, deep subcollection cleanup,
//      and persistent _rateLimits throttling.
//   2. createInMemoryStoreAdapter(): Deterministic transactional store for unit,
//      API, concurrency-race, and security tests.
// =============================================================================

let cachedAccessToken = null;
let cachedAccessTokenExpiresAt = 0;

function getServiceAccountConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID || '';
  const clientEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL || '';
  let privateKey = '';

  if (process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY_B64) {
    privateKey = Buffer.from(
      process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY_B64,
      'base64'
    ).toString('utf8');
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY) {
    privateKey = process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n');
  }

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }
  return { projectId, clientEmail, privateKey };
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64url');
}

function signRs256Jwt(payload, privateKey) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(payload)
  )}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  return `${signingInput}.${base64UrlEncode(signer.sign(privateKey))}`;
}

function mintFirebaseCustomToken(uid, claims = {}, nowSec = Math.floor(Date.now() / 1000)) {
  const cfg = getServiceAccountConfig();
  if (!cfg) return null;
  return signRs256Jwt(
    {
      iss: cfg.clientEmail,
      sub: cfg.clientEmail,
      aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
      iat: nowSec,
      exp: nowSec + 3600,
      uid: String(uid),
      claims,
    },
    cfg.privateKey
  );
}

async function getGoogleAccessToken() {
  const cfg = getServiceAccountConfig();
  if (!cfg) {
    throw new Error('Firebase Service Account environment variables are not configured.');
  }

  const nowMs = Date.now();
  if (cachedAccessToken && nowMs < cachedAccessTokenExpiresAt - 60000) {
    return { accessToken: cachedAccessToken, projectId: cfg.projectId };
  }

  const nowSec = Math.floor(nowMs / 1000);
  const assertion = signRs256Jwt(
    {
      iss: cfg.clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    },
    cfg.privateKey
  );

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(
      assertion
    )}`,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Google OAuth token exchange failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const tokenData = await response.json();
  cachedAccessToken = tokenData.access_token;
  cachedAccessTokenExpiresAt = nowMs + (Number(tokenData.expires_in) || 3600) * 1000;
  return { accessToken: cachedAccessToken, projectId: cfg.projectId };
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' }; // NaN/Infinity guard
    if (Number.isInteger(val) && Number.isSafeInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    Object.entries(val).forEach(([k, v]) => {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    });
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj) {
  const fields = {};
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  });
  return fields;
}

function fromFirestoreValue(fv) {
  if (!fv || typeof fv !== 'object') return null;
  if ('nullValue' in fv) return null;
  if ('booleanValue' in fv) return Boolean(fv.booleanValue);
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('stringValue' in fv) return fv.stringValue;
  if ('timestampValue' in fv) return fv.timestampValue;
  if ('arrayValue' in fv) return (fv.arrayValue.values || []).map((i) => fromFirestoreValue(i));
  if ('mapValue' in fv) {
    const out = {};
    Object.entries(fv.mapValue.fields || {}).forEach(([k, v]) => {
      out[k] = fromFirestoreValue(v);
    });
    return out;
  }
  return null;
}

function fromFirestoreDocument(doc) {
  if (!doc || !doc.fields) return null;
  const data = {};
  Object.entries(doc.fields).forEach(([k, v]) => {
    data[k] = fromFirestoreValue(v);
  });
  return {
    name: doc.name,
    id: doc.name ? doc.name.split('/').pop() : null,
    data,
  };
}

function createFirestoreStoreAdapter() {
  async function rest(pathSuffix, method, body) {
    const { accessToken, projectId } = await getGoogleAccessToken();
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents${pathSuffix}`;
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text().catch(() => '');
    if (!res.ok) {
      const err = new Error(`Firestore REST error (${res.status}): ${text.slice(0, 300)}`);
      err.status = res.status;
      err.rawBody = text;
      throw err;
    }
    return { data: text ? JSON.parse(text) : {}, projectId };
  }

  const sessionPath = (projectId, roomCode) =>
    `projects/${projectId}/databases/(default)/documents/sessions/${roomCode}`;
  const privatePath = (projectId, roomCode) =>
    `projects/${projectId}/databases/(default)/documents/sessions/${roomCode}/_private/state`;
  const turnPath = (projectId, roomCode, turnId) =>
    `projects/${projectId}/databases/(default)/documents/sessions/${roomCode}/turns/${turnId}`;
  const rateLimitPath = (projectId, key) =>
    `projects/${projectId}/databases/(default)/documents/_rateLimits/${key}`;

  async function listSubdocNames(roomCode, subcollection) {
    try {
      const { data } = await rest(`/sessions/${roomCode}/${subcollection}?pageSize=100`, 'GET');
      return Array.isArray(data.documents) ? data.documents.map((d) => d.name) : [];
    } catch {
      return [];
    }
  }

  async function commitChunked(writes) {
    if (!writes || !writes.length) return;
    for (let i = 0; i < writes.length; i += 200) {
      await rest(':commit', 'POST', { writes: writes.slice(i, i + 200) });
    }
  }

  return {
    async createSessionAtomic(roomCode, publicDoc, privateDoc) {
      const { projectId } = await getGoogleAccessToken();
      const writes = [
        {
          update: { name: sessionPath(projectId, roomCode), fields: toFirestoreFields(publicDoc) },
          currentDocument: { exists: false },
        },
        {
          update: { name: privatePath(projectId, roomCode), fields: toFirestoreFields(privateDoc) },
          currentDocument: { exists: false },
        },
      ];
      try {
        await rest(':commit', 'POST', { writes });
      } catch (err) {
        if (err && err.status === 409) {
          const dup = new Error('Room code already exists');
          dup.code = 'ALREADY_EXISTS';
          throw dup;
        }
        throw err;
      }
    },

    async createClassAtomic(entries) {
      const { projectId } = await getGoogleAccessToken();
      const writes = [];
      for (const { roomCode, publicDoc, privateDoc } of entries) {
        writes.push({
          update: { name: sessionPath(projectId, roomCode), fields: toFirestoreFields(publicDoc) },
          currentDocument: { exists: false },
        });
        writes.push({
          update: { name: privatePath(projectId, roomCode), fields: toFirestoreFields(privateDoc) },
          currentDocument: { exists: false },
        });
      }
      await commitChunked(writes);
    },

    async runSessionTransaction(roomCode, mutatorFn) {
      const maxAttempts = 5;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const { data: txData, projectId } = await rest(':beginTransaction', 'POST', {
          options: { readWrite: {} },
        });
        const transaction = txData.transaction;

        try {
          const { data: batchResp } = await rest(':batchGet', 'POST', {
            documents: [sessionPath(projectId, roomCode), privatePath(projectId, roomCode)],
            transaction,
          });

          let publicDoc = null;
          let privateDoc = null;
          if (Array.isArray(batchResp)) {
            batchResp.forEach((row) => {
              if (!row.found) return;
              const parsed = fromFirestoreDocument(row.found);
              if (!parsed) return;
              if (row.found.name.endsWith('/_private/state')) privateDoc = parsed.data;
              else publicDoc = parsed.data;
            });
          }

          const outcome = await mutatorFn({ publicDoc, privateDoc });
          if (!outcome || outcome.abort) {
            await rest(':rollback', 'POST', { transaction }).catch(() => {});
            return outcome ? outcome.result : null;
          }

          const writes = [];
          if (outcome.nextPublic) {
            writes.push({
              update: {
                name: sessionPath(projectId, roomCode),
                fields: toFirestoreFields(outcome.nextPublic),
              },
            });
          }
          if (outcome.nextPrivate) {
            writes.push({
              update: {
                name: privatePath(projectId, roomCode),
                fields: toFirestoreFields(outcome.nextPrivate),
              },
            });
          }
          if (outcome.turnLedger) {
            writes.push({
              update: {
                name: turnPath(projectId, roomCode, String(outcome.turnLedger.turn)),
                fields: toFirestoreFields(outcome.turnLedger.data),
              },
            });
          }

          await rest(':commit', 'POST', { transaction, writes });
          return outcome.result;
        } catch (err) {
          await rest(':rollback', 'POST', { transaction }).catch(() => {});
          const retryable = err && (err.status === 409 || err.status === 412 || err.status === 503);
          if (retryable && attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }
      throw new Error('Transaction contended repeatedly; please retry.');
    },

    async querySessionsByClassCode(classCode, fieldPaths) {
      const structuredQuery = {
        from: [{ collectionId: 'sessions' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'classCode' },
            op: 'EQUAL',
            value: { stringValue: String(classCode).toUpperCase() },
          },
        },
      };
      if (Array.isArray(fieldPaths) && fieldPaths.length > 0) {
        structuredQuery.select = { fields: fieldPaths.map((fp) => ({ fieldPath: fp })) };
      }
      const { data } = await rest(':runQuery', 'POST', { structuredQuery });
      const docs = [];
      if (Array.isArray(data)) {
        data.forEach((row) => {
          if (row && row.document) {
            const parsed = fromFirestoreDocument(row.document);
            if (parsed) docs.push(parsed);
          }
        });
      }
      return docs;
    },

    async listSessionsMeta() {
      const structuredQuery = {
        from: [{ collectionId: 'sessions' }],
        select: { fields: [{ fieldPath: 'roomCode' }, { fieldPath: 'classCode' }, { fieldPath: 'createdAt' }] },
      };
      const { data } = await rest(':runQuery', 'POST', { structuredQuery });
      const docs = [];
      if (Array.isArray(data)) {
        data.forEach((row) => {
          if (row && row.document) {
            const parsed = fromFirestoreDocument(row.document);
            if (parsed) docs.push(parsed);
          }
        });
      }
      return docs;
    },

    async patchSessionsBatch(patches) {
      const { projectId } = await getGoogleAccessToken();
      const writes = patches.map(({ roomCode, fields }) => ({
        update: {
          name: sessionPath(projectId, roomCode),
          fields: toFirestoreFields(fields),
        },
        updateMask: { fieldPaths: Object.keys(fields) },
      }));
      await commitChunked(writes);
    },

    async deleteSessionDeep(roomCode) {
      const { projectId } = await getGoogleAccessToken();
      const subNames = [
        ...(await listSubdocNames(roomCode, 'turns')),
        ...(await listSubdocNames(roomCode, 'drafts')),
        ...(await listSubdocNames(roomCode, '_private')),
      ];
      const writes = subNames.map((name) => ({ delete: name }));
      writes.push({ delete: sessionPath(projectId, roomCode) });
      await commitChunked(writes);
    },

    async checkAndRecordRateLimit(key, mode, nowMs, maxAttempts, windowMs) {
      // Safe document ID (only alphanumeric + dash/underscore)
      const safeKey = String(key).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);

      // Layer 1: Fast warm-instance in-memory burst shield (prevents concurrent Lambda race bursts)
      if (!createFirestoreStoreAdapter._memShield) {
        createFirestoreStoreAdapter._memShield = new Map();
      }
      const mem = createFirestoreStoreAdapter._memShield;
      const memEntry = mem.get(safeKey);
      if (mode === 'clear') {
        mem.delete(safeKey);
      } else if (memEntry && nowMs - memEntry.windowStart < windowMs && memEntry.failures >= maxAttempts) {
        return {
          blocked: true,
          retryAfterSec: Math.max(1, Math.ceil((memEntry.windowStart + windowMs - nowMs) / 1000)),
        };
      }

      // Layer 2: Persistent Firestore OCC transactional counter across all cold-start instances
      try {
        const { projectId } = await getGoogleAccessToken();
        const docName = rateLimitPath(projectId, safeKey);

        if (mode === 'clear') {
          await rest(':commit', 'POST', { writes: [{ delete: docName }] }).catch(() => {});
          return { blocked: false, remaining: maxAttempts };
        }

        if (mode === 'check') {
          let entry = null;
          try {
            const { data } = await rest(`/_rateLimits/${safeKey}`, 'GET');
            const parsed = fromFirestoreDocument(data);
            if (parsed) entry = parsed.data;
          } catch (err) {
            if (!err || err.status !== 404) throw err;
          }
          const expired = !entry || nowMs - Number(entry.windowStart || 0) >= windowMs;
          const failures = expired ? 0 : Number(entry.failures || 0);
          const windowStart = expired ? nowMs : Number(entry.windowStart || nowMs);
          if (failures >= maxAttempts) {
            mem.set(safeKey, { failures, windowStart });
            return {
              blocked: true,
              retryAfterSec: Math.max(1, Math.ceil((windowStart + windowMs - nowMs) / 1000)),
            };
          }
          return { blocked: false, remaining: maxAttempts - failures };
        }

        // mode === 'fail': atomic readWrite OCC transaction prevents parallel brute-force race
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data: txData } = await rest(':beginTransaction', 'POST', {
            options: { readWrite: {} },
          });
          const transaction = txData.transaction;
          try {
            const { data: batchResp } = await rest(':batchGet', 'POST', {
              documents: [docName],
              transaction,
            });
            let entry = null;
            if (Array.isArray(batchResp) && batchResp[0] && batchResp[0].found) {
              const parsed = fromFirestoreDocument(batchResp[0].found);
              if (parsed) entry = parsed.data;
            }
            const expired = !entry || nowMs - Number(entry.windowStart || 0) >= windowMs;
            const prevFailures = expired ? 0 : Number(entry.failures || 0);
            const windowStart = expired ? nowMs : Number(entry.windowStart || nowMs);
            const nextFailures = prevFailures + 1;

            await rest(':commit', 'POST', {
              transaction,
              writes: [
                {
                  update: {
                    name: docName,
                    fields: toFirestoreFields({ failures: nextFailures, windowStart, updatedAt: nowMs }),
                  },
                },
              ],
            });
            mem.set(safeKey, { failures: nextFailures, windowStart });
            return {
              blocked: nextFailures >= maxAttempts,
              remaining: Math.max(0, maxAttempts - nextFailures),
            };
          } catch (txErr) {
            await rest(':rollback', 'POST', { transaction }).catch(() => {});
            const retryable = txErr && (txErr.status === 409 || txErr.status === 412 || txErr.status === 503);
            if (retryable && attempt < 2) continue;
            throw txErr;
          }
        }
        return { blocked: true, retryAfterSec: 60 };
      } catch (err) {
        console.error('[RateLimit] Persistent store error:', err && err.message ? err.message : err);
        // Fail CLOSED in production so rate-limit outages cannot disable brute-force protection
        if (process.env.VERCEL_ENV === 'production') {
          return { blocked: true, retryAfterSec: 60 };
        }
        return { blocked: false, remaining: maxAttempts };
      }
    },
  };
}

function createInMemoryStoreAdapter() {
  const sessions = new Map();
  const privates = new Map();
  const turns = new Map(); // `${roomCode}/${turn}` -> doc
  const rateLimits = new Map();
  const clone = (x) => (x === null || x === undefined ? null : JSON.parse(JSON.stringify(x)));

  return {
    _debug: { sessions, privates, turns, rateLimits },

    async createSessionAtomic(roomCode, publicDoc, privateDoc) {
      if (sessions.has(roomCode)) {
        const err = new Error('Room code already exists');
        err.code = 'ALREADY_EXISTS';
        throw err;
      }
      sessions.set(roomCode, clone(publicDoc));
      privates.set(roomCode, clone(privateDoc));
    },

    async createClassAtomic(entries) {
      for (const { roomCode } of entries) {
        if (sessions.has(roomCode)) {
          const err = new Error('Room code already exists');
          err.code = 'ALREADY_EXISTS';
          throw err;
        }
      }
      for (const { roomCode, publicDoc, privateDoc } of entries) {
        sessions.set(roomCode, clone(publicDoc));
        privates.set(roomCode, clone(privateDoc));
      }
    },

    async runSessionTransaction(roomCode, mutatorFn) {
      const publicDoc = clone(sessions.get(roomCode) ?? null);
      const privateDoc = clone(privates.get(roomCode) ?? null);
      const outcome = await mutatorFn({ publicDoc, privateDoc });
      if (!outcome || outcome.abort) {
        return outcome ? outcome.result : null;
      }
      if (outcome.nextPublic) sessions.set(roomCode, clone(outcome.nextPublic));
      if (outcome.nextPrivate) privates.set(roomCode, clone(outcome.nextPrivate));
      if (outcome.turnLedger) {
        turns.set(`${roomCode}/${outcome.turnLedger.turn}`, clone(outcome.turnLedger.data));
      }
      return outcome.result;
    },

    async querySessionsByClassCode(classCode) {
      const target = String(classCode).toUpperCase();
      const out = [];
      for (const [id, data] of sessions.entries()) {
        if (data.classCode === target) out.push({ id, data: clone(data) });
      }
      return out;
    },

    async listSessionsMeta() {
      const out = [];
      for (const [id, data] of sessions.entries()) {
        out.push({
          id,
          data: { roomCode: data.roomCode, classCode: data.classCode || null, createdAt: data.createdAt || null },
        });
      }
      return out;
    },

    async patchSessionsBatch(patches) {
      for (const { roomCode, fields } of patches) {
        const cur = sessions.get(roomCode);
        if (cur) sessions.set(roomCode, { ...cur, ...clone(fields) });
      }
    },

    async deleteSessionDeep(roomCode) {
      sessions.delete(roomCode);
      privates.delete(roomCode);
      for (const key of Array.from(turns.keys())) {
        if (key.startsWith(`${roomCode}/`)) turns.delete(key);
      }
    },

    async checkAndRecordRateLimit(key, mode, nowMs, maxAttempts, windowMs) {
      const entry = rateLimits.get(key) || null;
      if (mode === 'clear') {
        rateLimits.delete(key);
        return { blocked: false, remaining: maxAttempts };
      }
      const expired = !entry || nowMs - entry.windowStart >= windowMs;
      const failures = expired ? 0 : entry.failures;
      const windowStart = expired ? nowMs : entry.windowStart;

      if (mode === 'check') {
        if (failures >= maxAttempts) {
          return {
            blocked: true,
            retryAfterSec: Math.max(1, Math.ceil((windowStart + windowMs - nowMs) / 1000)),
          };
        }
        return { blocked: false, remaining: maxAttempts - failures };
      }

      const nextFailures = failures + 1;
      rateLimits.set(key, { failures: nextFailures, windowStart });
      return {
        blocked: nextFailures >= maxAttempts,
        remaining: Math.max(0, maxAttempts - nextFailures),
      };
    },
  };
}

let defaultStore = null;
function getDefaultStore() {
  if (!defaultStore) defaultStore = createFirestoreStoreAdapter();
  return defaultStore;
}

module.exports = {
  getServiceAccountConfig,
  mintFirebaseCustomToken,
  toFirestoreValue,
  toFirestoreFields,
  fromFirestoreValue,
  fromFirestoreDocument,
  createFirestoreStoreAdapter,
  createInMemoryStoreAdapter,
  getDefaultStore,
};
