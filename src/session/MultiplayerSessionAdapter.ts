import {
  createCampaign,
  type InvestmentId,
  type RoleDraftSignal,
  type RoleId,
  type SessionDocument,
} from '../engine';
import { firebaseClient } from './firebaseClient';
import type { SessionPort, SessionSnapshot, ViewPhase } from './SessionPort';

export class MultiplayerSessionAdapter implements SessionPort {
  private roomCode: string;
  private role: RoleId;
  private snapshot: SessionSnapshot;
  private listeners = new Set<(snap: SessionSnapshot) => void>();
  private unsubSession: (() => void) | null = null;
  private unsubDrafts: (() => void) | null = null;
  private draftTimer: number | null = null;
  private lastSeenTurn = 0;
  private hasHydrated = false;

  constructor(params: {
    roomCode: string;
    classCode?: string | null;
    role: RoleId;
    playerName: string;
  }) {
    this.roomCode = params.roomCode.toUpperCase();
    this.role = params.role;
    const placeholder = createCampaign().publicState;

    this.snapshot = {
      mode: 'multi',
      roomCode: this.roomCode,
      classCode: params.classCode ?? null,
      teamName: null,
      myRole: params.role,
      playerName: params.playerName,
      status: 'lobby',
      viewPhase: 'lobby',
      currentTurn: 0,
      roundDeadlineAt: null,
      players: { sales: null, production: null, purchasing: null, logistics: null },
      submissions: { sales: false, production: false, purchasing: false, logistics: false },
      votes: {},
      drafts: {},
      gameState: placeholder,
      lastRoundResults: null,
      pendingDecisions: {},
      busy: false,
      error: null,
    };

    this.unsubSession = firebaseClient.subscribeSession(
      this.roomCode,
      (doc) => this.applyRemoteSession(doc),
      (err) => this.emit({ error: err.message || 'Lost live connection to room.' })
    );

    this.unsubDrafts = firebaseClient.subscribeDrafts(this.roomCode, (drafts) => {
      this.emit({ drafts });
    });
  }

  private emit(next: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  private applyRemoteSession(doc: SessionDocument) {
    const prevPhase = this.snapshot.viewPhase;
    const prevTurn = this.lastSeenTurn;
    const isFirst = !this.hasHydrated;
    this.hasHydrated = true;
    this.lastSeenTurn = doc.currentTurn;

    let nextPhase: ViewPhase = prevPhase;

    if (doc.status === 'lobby' || doc.status === 'waiting_for_instructor') {
      nextPhase = 'lobby';
    } else if (doc.status === 'completed') {
      if (isFirst || prevPhase === 'completed') nextPhase = 'completed';
      else if (prevPhase !== 'round_summary') nextPhase = doc.lastRoundResults ? 'round_summary' : 'completed';
    } else if (doc.status === 'voting') {
      if (isFirst) nextPhase = 'voting';
      else if (prevPhase !== 'round_summary' && prevPhase !== 'voting') {
        nextPhase = doc.lastRoundResults ? 'round_summary' : 'voting';
      }
    } else if (doc.status === 'playing') {
      if (isFirst || prevPhase === 'lobby' || prevPhase === 'voting') {
        nextPhase = 'playing';
      } else if (doc.currentTurn > prevTurn && prevTurn > 0) {
        nextPhase = doc.lastRoundResults ? 'round_summary' : 'playing';
      }
    }
    // Note: when doc.status === 'paused', we deliberately keep nextPhase unchanged
    // so active workbenches stay mounted under the native <dialog> pause overlay!

    this.emit({
      classCode: doc.classCode ?? this.snapshot.classCode,
      teamName: doc.teamName ?? null,
      status: doc.status,
      viewPhase: nextPhase,
      currentTurn: doc.currentTurn,
      roundDeadlineAt: doc.roundDeadlineAt ?? null,
      players: doc.players,
      submissions: doc.submissions,
      votes: doc.votes || {},
      gameState: doc.gameState,
      lastRoundResults: doc.lastRoundResults ?? null,
      busy: false,
    });
  }

  getSnapshot(): SessionSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snap: SessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  updateDraft(role: RoleId, signal: Omit<RoleDraftSignal, 'role' | 'updatedAt'>): void {
    if (role !== this.role) return;
    const full: RoleDraftSignal = { ...signal, role, updatedAt: Date.now() };
    this.emit({ drafts: { ...this.snapshot.drafts, [role]: full } });

    if (this.draftTimer !== null) window.clearTimeout(this.draftTimer);
    this.draftTimer = window.setTimeout(() => {
      firebaseClient.writeDraft(this.roomCode, role, full);
    }, 650);
  }

  async startRoom(): Promise<void> {
    this.emit({ busy: true, error: null });
    try {
      await firebaseClient.startRoom(this.roomCode);
      this.emit({ busy: false });
    } catch (err) {
      this.emit({ busy: false, error: (err as Error).message || 'Could not start room.' });
    }
  }

  async lockDecision(role: RoleId, decision: unknown): Promise<void> {
    if (role !== this.role) return;
    this.emit({ busy: true, error: null });
    try {
      await firebaseClient.lockDecision(this.roomCode, role, this.snapshot.currentTurn, decision);
      this.emit({
        busy: false,
        pendingDecisions: { ...this.snapshot.pendingDecisions, [role]: decision },
      });
    } catch (err) {
      this.emit({ busy: false, error: (err as Error).message || 'Failed to lock decision.' });
    }
  }

  async unlockDecision(role: RoleId): Promise<void> {
    if (role !== this.role) return;
    this.emit({ busy: true, error: null });
    try {
      await firebaseClient.unlockDecision(this.roomCode, role, this.snapshot.currentTurn);
      this.emit({ busy: false });
    } catch (err) {
      this.emit({ busy: false, error: (err as Error).message || 'Failed to unlock decision.' });
    }
  }

  continueFromSummary(): void {
    if (this.snapshot.status === 'voting') {
      this.emit({ viewPhase: 'voting' });
    } else if (this.snapshot.status === 'completed') {
      this.emit({ viewPhase: 'completed' });
    } else {
      this.emit({ viewPhase: 'playing' });
    }
  }

  async castVote(optionId: InvestmentId | 'skip'): Promise<void> {
    this.emit({ busy: true, error: null });
    try {
      await firebaseClient.castVote(this.roomCode, this.role, this.snapshot.currentTurn, optionId);
      this.emit({ busy: false });
    } catch (err) {
      this.emit({ busy: false, error: (err as Error).message || 'Failed to submit vote.' });
    }
  }

  clearError(): void {
    this.emit({ error: null });
  }

  destroy(): void {
    if (this.draftTimer !== null) window.clearTimeout(this.draftTimer);
    this.unsubSession?.();
    this.unsubDrafts?.();
    this.listeners.clear();
  }
}
