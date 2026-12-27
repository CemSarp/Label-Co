import { Award, Check, SkipForward } from 'lucide-react';
import { GAME_CONFIG, ROLE_META, ROLES, type InvestmentId } from '../../engine';
import type { SessionSnapshot } from '../../session/SessionPort';
import { formatTL } from '../../components/ui/BrandMark';

interface InvestmentVoteScreenProps {
  snapshot: SessionSnapshot;
  onCastVote: (choice: InvestmentId | 'skip') => void;
}

export function InvestmentVoteScreen({ snapshot, onCastVote }: InvestmentVoteScreenProps) {
  const { gameState, votes, myRole, mode, players, busy } = snapshot;
  const myVote = myRole ? votes[myRole] : undefined;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-enter">
      <header className="surface-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#1C1B18] text-[#FDFBF7] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="stamp-badge text-xs text-[#C84B24]">
              Board Strategy Vote · After Round {gameState.currentTurn}
            </span>
            <h1 className="font-display text-2xl font-medium text-[#1C1B18] mt-1">
              Allocate ₺25,000 Strategic Upgrade
            </h1>
            <p className="text-sm text-[#57524A] mt-0.5">
              Choose one company-wide initiative active for the next 4 rounds (R{gameState.currentTurn + 1}–R{Math.min(gameState.totalTurns, gameState.currentTurn + 4)}), or skip to preserve cash.
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-[#7A746A]">Available liquid cash</div>
          <div className="font-mono text-xl font-semibold text-[#1C1B18] tabular-nums">
            {formatTL(gameState.financials.cash)}
          </div>
        </div>
      </header>

      {mode === 'multi' && (
        <div className="surface-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-medium text-[#1C1B18]">Live board ballots</span>
          <div className="flex flex-wrap gap-2">
            {ROLES.filter((r) => Boolean(players[r])).map((roleId) => {
              const voted = Boolean(votes[roleId]);
              return (
                <span
                  key={roleId}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium ${
                    voted
                      ? 'bg-[#E6F4F1] text-[#1F7A6B]'
                      : 'bg-[#EBE5D9] text-[#57524A]'
                  }`}
                >
                  {voted && <Check className="w-3 h-3" />}
                  <span>{ROLE_META[roleId].name}: {voted ? 'Voted' : 'Pending'}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        {GAME_CONFIG.investment.options.map((opt) => {
          const selected = myVote === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={busy}
              onClick={() => onCastVote(opt.id)}
              className={`text-left surface-card rounded-2xl p-5 space-y-3 transition-colors ${
                selected
                  ? 'border-[#C84B24] ring-2 ring-[#C84B24]/25 bg-[#FFF9F6]'
                  : 'hover:border-[#1C1B18]/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-base font-medium text-[#1C1B18]">{opt.name}</h2>
                <span className="stamp-badge text-xs px-2.5 py-1 rounded bg-[#EBE5D9] text-[#1C1B18]">
                  {formatTL(opt.cost)}
                </span>
              </div>
              <p className="text-sm text-[#57524A] leading-relaxed">{opt.description}</p>
              <div className="pt-1 flex items-center justify-between text-xs">
                <span className="font-mono text-[#7A746A]">Duration: {opt.duration} rounds</span>
                <span className="font-medium text-[#C84B24]">
                  {selected ? 'Ballot recorded' : mode === 'solo' ? 'Approve upgrade →' : 'Cast vote →'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          disabled={busy}
          onClick={() => onCastVote('skip')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
            myVote === 'skip'
              ? 'border-[#1C1B18] bg-[#1C1B18] text-white'
              : 'border-[#1C1B18]/15 bg-[#FDFBF7] text-[#57524A] hover:bg-[#EBE5D9] hover:text-[#1C1B18]'
          }`}
        >
          <SkipForward className="w-4 h-4" />
          <span>Skip investment — keep ₺25,000 liquid cash</span>
        </button>
      </div>
    </div>
  );
}
