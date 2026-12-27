import type {
  InvestmentId,
  PlayerSeat,
  PublicGameState,
  RoleDraftSignal,
  RoleId,
  RoundResults,
  SessionStatus,
} from '../engine';

export type ViewPhase = 'lobby' | 'playing' | 'round_summary' | 'voting' | 'completed';

export interface SessionSnapshot {
  mode: 'solo' | 'multi';
  roomCode: string | null;
  classCode: string | null;
  teamName: string | null;
  myRole: RoleId | null; // null in solo mode (controls all 4 roles)
  playerName: string | null;
  status: SessionStatus;
  viewPhase: ViewPhase;
  currentTurn: number;
  roundDeadlineAt: number | null;
  players: Record<RoleId, PlayerSeat | null>;
  submissions: Record<RoleId, boolean>;
  votes: Partial<Record<RoleId, InvestmentId | 'skip'>>;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
  gameState: PublicGameState;
  lastRoundResults: RoundResults | null;
  pendingDecisions: Partial<Record<RoleId, unknown>>;
  busy: boolean;
  error: string | null;
}

// Narrow SessionPort seam satisfied by SoloSessionAdapter and MultiplayerSessionAdapter
export interface SessionPort {
  getSnapshot(): SessionSnapshot;
  subscribe(listener: (snapshot: SessionSnapshot) => void): () => void;
  updateDraft(role: RoleId, signal: Omit<RoleDraftSignal, 'role' | 'updatedAt'>): void;
  lockDecision(role: RoleId, decision: unknown): Promise<void>;
  unlockDecision(role: RoleId): Promise<void>;
  autoFillRemainingWithCopilot?(): Promise<void>;
  startRoom?(): Promise<void>;
  continueFromSummary(): void;
  castVote(optionId: InvestmentId | 'skip'): Promise<void>;
  clearError(): void;
  destroy(): void;
}

// ---- Session Storage Persistence ----

const STUDENT_KEY = 'label_co_v2_student_session';
const ADMIN_KEY = 'label_co_v2_admin_session';

export interface StoredStudentSession {
  roomCode: string;
  classCode?: string | null;
  role: RoleId;
  playerName: string;
  reclaimPin: string;
}

export interface StoredAdminSession {
  token: string;
  expiresAt: number;
}

export function saveStudentSession(data: StoredStudentSession | null) {
  try {
    if (!data) window.sessionStorage.removeItem(STUDENT_KEY);
    else window.sessionStorage.setItem(STUDENT_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function readStudentSession(): StoredStudentSession | null {
  try {
    const raw = window.sessionStorage.getItem(STUDENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.roomCode || !parsed.role || !parsed.playerName) return null;
    return parsed as StoredStudentSession;
  } catch {
    return null;
  }
}

export function saveAdminSession(data: StoredAdminSession | null) {
  try {
    if (!data) window.sessionStorage.removeItem(ADMIN_KEY);
    else window.sessionStorage.setItem(ADMIN_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function readAdminSession(): StoredAdminSession | null {
  try {
    const raw = window.sessionStorage.getItem(ADMIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token || !parsed.expiresAt || Date.now() >= parsed.expiresAt) {
      window.sessionStorage.removeItem(ADMIN_KEY);
      return null;
    }
    return parsed as StoredAdminSession;
  } catch {
    return null;
  }
}
