import {
  ROLES,
  advanceToNextRound,
  applyInvestmentVoteAndAdvance,
  computeAiCopilotDecision,
  createCampaign,
  evaluateLogisticsPlan,
  resolveRound,
  resolveTeamInvestmentVote,
  type CampaignSettings,
  type InvestmentId,
  type PrivateGameState,
  type PublicGameState,
  type RoleDraftSignal,
  type RoleId,
  type RoundDecisionBundle,
} from '../engine';
import type { SessionPort, SessionSnapshot } from './SessionPort';

export class SoloSessionAdapter implements SessionPort {
  private privateState: PrivateGameState;
  private snapshot: SessionSnapshot;
  private listeners = new Set<(snap: SessionSnapshot) => void>();
  private pendingNeedsVote = false;
  private pendingCompleted = false;
  private resolvedPublicState: PublicGameState | null = null;

  constructor(settings: Partial<CampaignSettings> = {}) {
    const { publicState, privateState } = createCampaign(settings);
    this.privateState = privateState;
    this.snapshot = {
      mode: 'solo',
      roomCode: null,
      classCode: null,
      teamName: 'Solo Executive',
      myRole: null,
      playerName: 'Solo Commander',
      status: 'playing',
      viewPhase: 'playing',
      currentTurn: publicState.currentTurn,
      roundDeadlineAt: null,
      players: {
        sales: { name: 'You', uid: 'solo' },
        production: { name: 'You', uid: 'solo' },
        purchasing: { name: 'You', uid: 'solo' },
        logistics: { name: 'You', uid: 'solo' },
      },
      submissions: { sales: false, production: false, purchasing: false, logistics: false },
      votes: {},
      drafts: {},
      gameState: publicState,
      lastRoundResults: null,
      pendingDecisions: {},
      busy: false,
      error: null,
    };
  }

  private emit(next: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((fn) => fn(this.snapshot));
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
    const nextDraft: RoleDraftSignal = {
      ...signal,
      role,
      updatedAt: Date.now(),
    };
    this.emit({
      drafts: { ...this.snapshot.drafts, [role]: nextDraft },
    });
  }

  async lockDecision(role: RoleId, decision: unknown): Promise<void> {
    if (role === 'logistics') {
      const check = evaluateLogisticsPlan(this.snapshot.gameState, decision as never);
      if (!check.isValid) {
        this.emit({ error: check.errors[0] || 'Invalid logistics plan.' });
        return;
      }
    }

    const nextSubmissions = { ...this.snapshot.submissions, [role]: true };
    const nextPending = { ...this.snapshot.pendingDecisions, [role]: decision };

    const allLocked = ROLES.every((r) => nextSubmissions[r]);
    if (!allLocked) {
      this.emit({
        submissions: nextSubmissions,
        pendingDecisions: nextPending,
        error: null,
      });
      return;
    }

    this.resolveWithBundle(nextPending as RoundDecisionBundle);
  }

  async unlockDecision(role: RoleId): Promise<void> {
    const nextSubmissions = { ...this.snapshot.submissions, [role]: false };
    const nextPending = { ...this.snapshot.pendingDecisions };
    delete nextPending[role];
    this.emit({
      submissions: nextSubmissions,
      pendingDecisions: nextPending,
      error: null,
    });
  }

  async autoFillRemainingWithCopilot(): Promise<void> {
    const bundle: Partial<RoundDecisionBundle> = {
      ...(this.snapshot.pendingDecisions as Partial<RoundDecisionBundle>),
    };
    for (const role of ROLES) {
      if (!this.snapshot.submissions[role]) {
        bundle[role] = computeAiCopilotDecision(this.snapshot.gameState, role) as never;
      }
    }
    this.resolveWithBundle(bundle as RoundDecisionBundle);
  }

  private resolveWithBundle(bundle: RoundDecisionBundle) {
    const out = resolveRound(this.snapshot.gameState, this.privateState, bundle);
    this.privateState = out.privateState;
    this.resolvedPublicState = out.resolvedState;
    this.pendingNeedsVote = out.needsVote;
    this.pendingCompleted = out.isCompleted;

    this.emit({
      status: out.isCompleted ? 'completed' : out.needsVote ? 'voting' : 'playing',
      viewPhase: 'round_summary',
      submissions: { sales: false, production: false, purchasing: false, logistics: false },
      pendingDecisions: {},
      drafts: {},
      gameState: out.resolvedState,
      lastRoundResults: out.results,
      error: null,
    });
  }

  continueFromSummary(): void {
    if (this.pendingCompleted) {
      this.emit({ status: 'completed', viewPhase: 'completed' });
      return;
    }
    if (this.pendingNeedsVote) {
      this.emit({ status: 'voting', viewPhase: 'voting' });
      return;
    }
    const baseState = this.resolvedPublicState ?? this.snapshot.gameState;
    const next = advanceToNextRound(baseState, this.privateState);
    this.privateState = next.privateState;
    this.resolvedPublicState = null;

    this.emit({
      status: 'playing',
      viewPhase: 'playing',
      currentTurn: next.publicState.currentTurn,
      gameState: next.publicState,
      drafts: {},
      submissions: { sales: false, production: false, purchasing: false, logistics: false },
    });
  }

  async castVote(optionId: InvestmentId | 'skip'): Promise<void> {
    const baseState = this.resolvedPublicState ?? this.snapshot.gameState;
    const winner = resolveTeamInvestmentVote({ sales: optionId }, baseState, this.privateState.seed);
    const next = applyInvestmentVoteAndAdvance(baseState, this.privateState, winner);
    this.privateState = next.privateState;
    this.resolvedPublicState = null;
    this.pendingNeedsVote = false;

    this.emit({
      status: 'playing',
      viewPhase: 'playing',
      currentTurn: next.publicState.currentTurn,
      gameState: next.publicState,
      votes: {},
      drafts: {},
    });
  }

  clearError(): void {
    this.emit({ error: null });
  }

  destroy(): void {
    this.listeners.clear();
  }
}
