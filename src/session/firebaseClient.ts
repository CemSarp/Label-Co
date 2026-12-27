import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  collection,
  doc,
  onSnapshot,
  setDoc,
  query,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { CampaignSettings, RoleDraftSignal, RoleId, SessionDocument } from '../engine';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

class FirebaseClient {
  app: FirebaseApp | null = null;
  auth: Auth | null = null;
  db: Firestore | null = null;
  uid: string | null = null;
  isAdminAuth = false;
  private initPromise: Promise<boolean> | null = null;

  async init(): Promise<boolean> {
    if (this.db && this.auth) {
      await this.ensureSignedIn();
      return true;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const res = await fetch('/api/runtime-config', {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.firebase) {
          throw new Error(payload.error || 'Firebase runtime config unavailable');
        }
        const cfg: FirebaseWebConfig = payload.firebase;
        this.app = getApps().length ? getApps()[0] : initializeApp(cfg);
        try {
          this.db = initializeFirestore(this.app, {
            experimentalAutoDetectLongPolling: true,
          });
        } catch {
          this.db = getFirestore(this.app);
        }
        this.auth = getAuth(this.app);
        await this.ensureSignedIn();
        return true;
      } catch {
        this.initPromise = null;
        return false;
      }
    })();

    return this.initPromise;
  }

  async ensureSignedIn(): Promise<string | null> {
    if (!this.auth) return null;
    if (this.auth.currentUser) {
      this.uid = this.auth.currentUser.uid;
      return this.uid;
    }
    const cred = await signInAnonymously(this.auth);
    this.uid = cred.user.uid;
    return this.uid;
  }

  async getIdToken(): Promise<string> {
    if (!this.auth) throw new Error('Multiplayer client is not initialized.');
    if (!this.auth.currentUser) await this.ensureSignedIn();
    if (!this.auth.currentUser) throw new Error('Unable to authenticate anonymous session.');
    return this.auth.currentUser.getIdToken();
  }

  async signInAsAdmin(customToken: string | null): Promise<boolean> {
    if (!customToken || !this.auth) return false;
    try {
      const cred = await signInWithCustomToken(this.auth, customToken);
      this.uid = cred.user.uid;
      this.isAdminAuth = true;
      return true;
    } catch {
      return false;
    }
  }

  async signOutAdmin(): Promise<void> {
    this.isAdminAuth = false;
    if (!this.auth) return;
    await signOut(this.auth).catch(() => {});
    await this.ensureSignedIn().catch(() => {});
  }

  subscribeSession(
    roomCode: string,
    onData: (doc: SessionDocument) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!this.db) return () => {};
    const ref = doc(this.db, 'sessions', roomCode);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) onData(snap.data() as SessionDocument);
      },
      (err) => onError?.(err)
    );
  }

  subscribeDrafts(
    roomCode: string,
    onData: (drafts: Partial<Record<RoleId, RoleDraftSignal>>) => void
  ): Unsubscribe {
    if (!this.db) return () => {};
    const ref = collection(this.db, 'sessions', roomCode, 'drafts');
    return onSnapshot(
      ref,
      (snap) => {
        const out: Partial<Record<RoleId, RoleDraftSignal>> = {};
        snap.forEach((d) => {
          const data = d.data() as RoleDraftSignal;
          if (data && data.role) out[data.role] = data;
        });
        onData(out);
      },
      () => {
        // Non-fatal: drafts are progressive live telemetry
      }
    );
  }

  async writeDraft(roomCode: string, role: RoleId, signal: RoleDraftSignal): Promise<void> {
    if (!this.db) return;
    const ref = doc(this.db, 'sessions', roomCode, 'drafts', role);
    await setDoc(ref, signal, { merge: true }).catch(() => {});
  }

  subscribeClass(
    classCode: string,
    onData: (teams: SessionDocument[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!this.db) return () => {};
    const q = query(collection(this.db, 'sessions'), where('classCode', '==', classCode.toUpperCase()));
    return onSnapshot(
      q,
      (snap) => {
        const teams: SessionDocument[] = [];
        snap.forEach((d) => teams.push(d.data() as SessionDocument));
        onData(teams);
      },
      (err) => onError?.(err)
    );
  }

  // ---- Server-Authoritative API calls ----

  async postAuthorized<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const idToken = await this.getIdToken();
    const res = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
        status?: number;
        payload?: Record<string, unknown>;
      };
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data as T;
  }

  async createIndependentRoom(hostName: string, settings: Partial<CampaignSettings>) {
    return this.postAuthorized<{ ok: boolean; roomCode: string }>('/api/session/create', {
      hostName,
      settings,
    });
  }

  async joinRoom(params: {
    roomCode: string;
    playerName: string;
    role: RoleId;
    reclaimPin: string;
    expectedClassCode?: string | null;
  }) {
    return this.postAuthorized<{
      ok: boolean;
      roomCode: string;
      role: RoleId;
      status: string;
      currentTurn: number;
    }>('/api/session/join', params);
  }

  async startRoom(roomCode: string) {
    return this.postAuthorized<{ ok: boolean }>('/api/session/decision', {
      roomCode,
      action: 'start',
    });
  }

  async lockDecision(roomCode: string, role: RoleId, turn: number, decision: unknown) {
    return this.postAuthorized<{ ok: boolean; locked: boolean; resolved: boolean }>(
      '/api/session/decision',
      { roomCode, action: 'lock', role, turn, decision }
    );
  }

  async unlockDecision(roomCode: string, role: RoleId, turn: number) {
    return this.postAuthorized<{ ok: boolean }>('/api/session/decision', {
      roomCode,
      action: 'unlock',
      role,
      turn,
    });
  }

  async castVote(roomCode: string, role: RoleId, turn: number, optionId: string) {
    return this.postAuthorized<{ ok: boolean; finalized: boolean }>('/api/session/vote', {
      roomCode,
      role,
      turn,
      optionId,
    });
  }

  async fetchClassRoster(classCode: string) {
    const code = classCode.trim().toUpperCase();
    const res = await fetch(`/api/class-roster?classCode=${encodeURIComponent(code)}`, {
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load class roster');
    return (data.teams || []) as {
      roomCode: string;
      classCode: string;
      teamName: string;
      status: string;
      currentTurn: number;
      players: Record<RoleId, { occupied: boolean; name: string } | null>;
    }[];
  }

  async verifyInstructorPin(pin: string) {
    const res = await fetch('/api/verify-instructor-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 200) {
      throw new Error(data.error || `Verification failed (${res.status})`);
    }
    return data as {
      valid: boolean;
      adminToken?: string;
      expiresAt?: number;
      firebaseCustomToken?: string | null;
      firebaseAuthReady?: boolean;
      error?: string;
    };
  }

  async verifyAdminSession(adminToken: string) {
    const res = await fetch('/api/verify-admin-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && Boolean(data.valid), ...data } as {
      ok: boolean;
      valid?: boolean;
      expiresAt?: number;
      firebaseCustomToken?: string | null;
      firebaseAuthReady?: boolean;
    };
  }

  async callAdminClassApi<T = Record<string, unknown>>(
    adminToken: string,
    payload: Record<string, unknown>
  ): Promise<T> {
    const res = await fetch('/api/admin/class', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Admin action failed (${res.status})`);
    return data as T;
  }
}

export const firebaseClient = new FirebaseClient();
