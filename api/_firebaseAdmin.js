const crypto = require('node:crypto');

let cachedAccessToken = null;
let cachedAccessTokenExpiresAt = 0;

function getServiceAccountConfig() {
    const projectId = process.env.FIREBASE_PROJECT_ID || '';
    const clientEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL || '';
    let privateKey = '';

    if (process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY_B64) {
        privateKey = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY_B64, 'base64').toString('utf8');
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
    const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = signer.sign(privateKey);
    return `${signingInput}.${base64UrlEncode(signature)}`;
}

// Mint a Firebase Authentication Custom Token (RS256 JWT) with optional custom claims (e.g. { admin: true })
function mintFirebaseCustomToken(uid, claims = {}, nowSec = Math.floor(Date.now() / 1000)) {
    const cfg = getServiceAccountConfig();
    if (!cfg) return null;

    const payload = {
        iss: cfg.clientEmail,
        sub: cfg.clientEmail,
        aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
        iat: nowSec,
        exp: nowSec + 3600,
        uid: String(uid),
        claims
    };
    return signRs256Jwt(payload, cfg.privateKey);
}

async function getGoogleAccessToken() {
    const cfg = getServiceAccountConfig();
    if (!cfg) {
        throw new Error('Firebase Service Account environment variables are not configured on the server.');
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
            exp: nowSec + 3600
        },
        cfg.privateKey
    );

    const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(assertion)}`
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
    if (val === null || val === undefined) {
        return { nullValue: null };
    }
    if (typeof val === 'boolean') {
        return { booleanValue: val };
    }
    if (typeof val === 'number') {
        if (Number.isInteger(val) && Number.isSafeInteger(val)) {
            return { integerValue: String(val) };
        }
        return { doubleValue: val };
    }
    if (typeof val === 'string') {
        return { stringValue: val };
    }
    if (val instanceof Date) {
        return { timestampValue: val.toISOString() };
    }
    if (Array.isArray(val)) {
        return {
            arrayValue: {
                values: val.map((item) => toFirestoreValue(item))
            }
        };
    }
    if (typeof val === 'object') {
        const fields = {};
        Object.entries(val).forEach(([k, v]) => {
            if (v !== undefined) {
                fields[k] = toFirestoreValue(v);
            }
        });
        return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
}

function toFirestoreFields(obj) {
    const fields = {};
    Object.entries(obj || {}).forEach(([k, v]) => {
        if (v !== undefined) {
            fields[k] = toFirestoreValue(v);
        }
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
    if ('arrayValue' in fv) {
        return (fv.arrayValue.values || []).map((item) => fromFirestoreValue(item));
    }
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
    const out = {};
    Object.entries(doc.fields).forEach(([k, v]) => {
        out[k] = fromFirestoreValue(v);
    });
    return {
        name: doc.name,
        id: doc.name ? doc.name.split('/').pop() : null,
        data: out
    };
}

function docPath(projectId, roomCode) {
    return `projects/${projectId}/databases/(default)/documents/sessions/${roomCode}`;
}

async function firestoreRequest(pathSuffix, method, body) {
    const { accessToken, projectId } = await getGoogleAccessToken();
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents${pathSuffix}`;
    const res = await fetch(url, {
        method,
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        },
        body: body ? JSON.stringify(body) : undefined
    });

    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Firestore REST error (${res.status}): ${text.slice(0, 300)}`);
    }
    return { data: await res.json(), projectId };
}

async function querySessionsByClassCode(classCode, fieldPaths) {
    const structuredQuery = {
        from: [{ collectionId: 'sessions' }],
        where: {
            fieldFilter: {
                field: { fieldPath: 'classCode' },
                op: 'EQUAL',
                value: { stringValue: String(classCode).toUpperCase() }
            }
        }
    };
    if (Array.isArray(fieldPaths) && fieldPaths.length > 0) {
        structuredQuery.select = {
            fields: fieldPaths.map((fp) => ({ fieldPath: fp }))
        };
    }

    const { data, projectId } = await firestoreRequest(':runQuery', 'POST', { structuredQuery });
    const docs = [];
    if (Array.isArray(data)) {
        data.forEach((row) => {
            if (row && row.document) {
                const parsed = fromFirestoreDocument(row.document);
                if (parsed) docs.push(parsed);
            }
        });
    }
    return { docs, projectId };
}

async function listSessionsMeta() {
    const structuredQuery = {
        from: [{ collectionId: 'sessions' }],
        select: {
            fields: [{ fieldPath: 'roomCode' }, { fieldPath: 'classCode' }]
        }
    };
    const { data, projectId } = await firestoreRequest(':runQuery', 'POST', { structuredQuery });
    const docs = [];
    if (Array.isArray(data)) {
        data.forEach((row) => {
            if (row && row.document) {
                const parsed = fromFirestoreDocument(row.document);
                if (parsed) docs.push(parsed);
            }
        });
    }
    return { docs, projectId };
}

async function commitWrites(writes) {
    if (!writes || writes.length === 0) return;
    // Firestore commit supports up to 500 writes per batch; chunk safely at 200
    for (let i = 0; i < writes.length; i += 200) {
        await firestoreRequest(':commit', 'POST', { writes: writes.slice(i, i + 200) });
    }
}

module.exports = {
    getServiceAccountConfig,
    mintFirebaseCustomToken,
    toFirestoreValue,
    toFirestoreFields,
    fromFirestoreValue,
    fromFirestoreDocument,
    docPath,
    querySessionsByClassCode,
    listSessionsMeta,
    commitWrites
};
