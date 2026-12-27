import { lazy, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Compass,
  Factory,
  LogOut,
  ShoppingCart,
  TrendingUp,
  Truck,
  Unlock,
} from 'lucide-react';
import {
  ROLE_META,
  ROLES,
  isInvestmentVoteTurn,
  type RoleId,
} from '../../engine';
import type { SessionSnapshot } from '../../session/SessionPort';
import { BrandMark, formatSignedTL, formatTL } from '../../components/ui/BrandMark';
import { ConceptHint } from '../../components/ui/ConceptHint';
import { MissionBanner } from '../../components/ui/MissionBanner';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Scene3DShell } from '../../components/ui/Scene3DShell';
import { SopFlowStrip } from '../../components/ui/SopFlowStrip';

const CampusTwin3D = lazy(() => import('./CampusTwin3D'));

const ROLE_ICONS = {
  sales: TrendingUp,
  production: Factory,
  purchasing: ShoppingCart,
  logistics: Truck,
};

interface HomeScreenProps {
  snapshot: SessionSnapshot;
  onOpenRole: (role: RoleId) => void;
  onUnlockRole: (role: RoleId) => void;
  onAutoFillRemaining?: () => void;
  onExit: () => void;
}

export function HomeScreen({
  snapshot,
  onOpenRole,
  onUnlockRole,
  onAutoFillRemaining,
  onExit,
}: HomeScreenProps) {
  const [confirmExit, setConfirmExit] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const { gameState, submissions, drafts, players, myRole, mode, roundDeadlineAt } = snapshot;

  useEffect(() => {
    if (!roundDeadlineAt) {
      setRemainingSec(null);
      return;
    }
    const tick = () => {
      setRemainingSec(Math.max(0, Math.ceil((roundDeadlineAt - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [roundDeadlineAt]);

  const activeDemand = Object.values(gameState.activeDemands).reduce((s, v) => s + v, 0);
  const netDelta = gameState.financials.netWorth - gameState.financials.startingCapital;
  const lockedCount = ROLES.filter((r) => submissions[r]).length;
  const seatedHumanCount = ROLES.filter((r) => Boolean(players[r])).length;

  // Next scheduled board vote round
  let nextVoteRound: number | null = null;
  for (let t = gameState.currentTurn; t < gameState.totalTurns; t++) {
    if (isInvestmentVoteTurn(t, gameState.totalTurns)) {
      nextVoteRound = t;
      break;
    }
  }

  const getDraftSnippet = (role: RoleId): string => {
    const d = drafts[role];
    if (role === 'sales') {
      if (d?.forecast) return `Draft R${gameState.currentTurn + 1}: ${d.forecast.toLocaleString()}u @ ₺${d.unitPrice ?? 59}`;
      return `Active R${gameState.currentTurn}: ${gameState.sales.currentForecast.toLocaleString()}u @ ₺${gameState.sales.currentPrice}`;
    }
    if (role === 'production') {
      if (d?.mpsQuantity !== undefined) return `Draft R${gameState.currentTurn + 1} MPS: ${d.mpsQuantity.toLocaleString()}u`;
      return `Plant cap: ${gameState.capacity.base.toLocaleString()}u (+25% OT)`;
    }
    if (role === 'purchasing') {
      if (d?.plannedBoxes !== undefined) {
        return `Draft PO: ${(d.plannedBoxes || 0).toLocaleString()} boxes, ${(d.plannedLabels || 0).toLocaleString()} labels`;
      }
      return `Raw stock: ${gameState.inventory.boxes.toLocaleString()} / ${gameState.inventory.labels.toLocaleString()}`;
    }
    if (d?.plannedDelivered !== undefined) {
      return `Draft dispatch: ${d.plannedDelivered.toLocaleString()}u (${(d.outsourcedUnits || 0).toLocaleString()} 3PL)`;
    }
    return `Active orders: ${activeDemand.toLocaleString()}u · ${gameState.logistics.ownedFleet.length} trucks`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-enter">
      {/* Top Operations Header */}
      <header className="surface-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <BrandMark size={38} />
          <div>
            <h1 className="font-display text-lg sm:text-xl font-medium text-[#1C1B18] tracking-tight">
              Label &amp; Co. Operations Board
            </h1>
            <p className="text-xs text-[#7A746A]">
              {mode === 'solo' ? 'Solo executive campaign' : `${snapshot.teamName || `Room ${snapshot.roomCode}`}`} ·
              Fixed overhead ₺16,000/round ·{' '}
              {gameState.settings.advisorMode === 'challenge' ? 'Challenge mode' : 'Guided mode'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {remainingSec !== null && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs tabular-nums ${
                remainingSec <= 30 ? 'bg-[#FCEAE8] text-[#C23B32]' : 'bg-[#EBE5D9] text-[#1C1B18]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {Math.floor(remainingSec / 60)}:{String(remainingSec % 60).padStart(2, '0')}
              </span>
            </div>
          )}

          <div className="text-right">
            <div className="text-[11px] text-[#7A746A]">Liquid cash (net worth)</div>
            <div className="flex items-baseline gap-2 justify-end">
              <span
                className={`font-mono text-lg font-semibold tabular-nums ${
                  gameState.financials.cash < 0 ? 'text-[#C23B32]' : 'text-[#1E7E4E]'
                }`}
              >
                {formatTL(gameState.financials.cash)}
              </span>
              <span className="font-mono text-xs text-[#7A746A] tabular-nums">
                {formatSignedTL(netDelta)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EBE5D9] text-xs font-medium text-[#1C1B18] hover:bg-[#E0D8C8] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* Market Event Bulletins (Active & 1-Round Foreshadowed) */}
      {(gameState.activeEvent || gameState.upcomingEvent) && (
        <div className="grid md:grid-cols-2 gap-3">
          {gameState.activeEvent && (
            <div className="rounded-xl px-4 py-3 bg-[#FCEAE8] border border-[#C84B24]/25 flex items-start gap-3">
              <Compass className="w-4 h-4 text-[#C84B24] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-medium text-[#1C1B18]">
                  Active now (R{gameState.currentTurn}) · {gameState.activeEvent.title}
                </div>
                <p className="text-[#57524A]">{gameState.activeEvent.summary}</p>
              </div>
            </div>
          )}
          {gameState.upcomingEvent && (
            <div className="rounded-xl px-4 py-3 bg-[#FDF3E3] border border-[#B4690E]/25 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-[#B4690E] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-medium text-[#1C1B18]">
                  Market bulletin · Next round (R{gameState.upcomingEvent.round}) · {gameState.upcomingEvent.title}
                </div>
                <p className="text-[#57524A]">
                  {gameState.upcomingEvent.summary} {gameState.upcomingEvent.actionHint}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Round-Start Shift Summary Banner (when Round > 1) */}
      {gameState.currentTurn > 1 && gameState.production.currentExecution && (
        <div className="rounded-xl px-4 py-3 bg-[#E6F4F1] border border-[#1F7A6B]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[#1C1B18]">
            <strong>Opening tick complete (R{gameState.currentTurn}):</strong>{' '}
            {gameState.purchasing.arrivedThisTurn.length > 0
              ? `${gameState.purchasing.arrivedThisTurn.length} shipment(s) unloaded at dock; `
              : ''}
            Factory produced{' '}
            <span className="font-mono font-medium">
              {gameState.production.currentExecution.actualProduction.toLocaleString()}
            </span>{' '}
            good units ({gameState.production.currentExecution.scrap.toLocaleString()} scrap).{' '}
            <span className="font-mono font-medium">
              {gameState.inventory.finishedProducts.toLocaleString()}
            </span>{' '}
            finished units ready to ship.
          </div>
          {gameState.production.currentExecution.crisis && (
            <span className="stamp-badge px-2 py-0.5 rounded bg-[#C23B32] text-white">
              Disruption: {gameState.production.currentExecution.crisis.name}
            </span>
          )}
        </div>
      )}

      {/* Plain-English Round Coach for students */}
      <MissionBanner
        title={`Round ${gameState.currentTurn} Mission — Coordinate all 4 desks to fulfill orders profitably`}
        goal="You sell cardboard boxes + labels across Turkey. Round T deliveries use finished goods already on your dock; Sales, Production & Purchasing plan ahead for Round T+1."
        steps={[
          'Click any building in the 3D Campus (or desk card below) to make that department’s choices.',
          'Watch teammates’ live Draft signals so Sales forecasts, Production MPS, and Purchasing orders stay aligned.',
          'Lock all active desks (or use AI Co-Pilot in Solo) to close the round and see exactly what drove profit.',
        ]}
        accentColor="#C84B24"
        defaultOpen={gameState.currentTurn === 1}
      />

      {/* Interactive Clickable 3D Living Supply Chain Campus */}
      <Scene3DShell
        title="Interactive 3D Supply Chain Campus"
        subtitle="Click Warehouse, Factory, Fleet Yard, or Market Hub directly to open its workbench · Buildings turn red when bottlenecks form"
        heightClass="h-[250px] sm:h-[285px]"
        render3D={({ paused }) => (
          <CampusTwin3D
            gameState={gameState}
            submissions={submissions}
            drafts={drafts}
            allowedRole={mode === 'solo' ? null : myRole}
            paused={paused}
            onSelectRole={onOpenRole}
          />
        )}
        render2DFallback={() => (
          <div className="p-4 h-full flex items-center">
            <div className="w-full">
              <SopFlowStrip gameState={gameState} drafts={drafts} />
            </div>
          </div>
        )}
      />

      {/* Signature End-to-End S&OP Material Flow Strip */}
      <SopFlowStrip gameState={gameState} drafts={drafts} />

      {/* Campaign Round Progress Bar (Mobile-safe scrollable flex) */}
      <div className="surface-card rounded-2xl px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="stamp-badge px-2.5 py-1 rounded-md bg-[#1C1B18] text-[#FDFBF7] font-medium">
              Round {gameState.currentTurn} / {gameState.totalTurns}
            </span>
            <span className="text-[#57524A]">
              {lockedCount} of {mode === 'solo' ? 4 : seatedHumanCount} active desks locked
            </span>
          </div>
          <span className="text-[#7A746A]">
            {nextVoteRound ? `Next board vote after Round ${nextVoteRound}` : 'Final sprint'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {Array.from({ length: gameState.totalTurns }, (_, idx) => {
            const r = idx + 1;
            const isPast = r < gameState.currentTurn;
            const isNow = r === gameState.currentTurn;
            const isVote = isInvestmentVoteTurn(r, gameState.totalTurns);
            return (
              <div key={r} className="flex-1 min-w-[26px] text-center space-y-1">
                <div
                  className={`h-2 rounded-full transition-colors ${
                    isNow
                      ? 'bg-[#C84B24]'
                      : isPast
                      ? 'bg-[#1C1B18]'
                      : isVote
                      ? 'bg-[#D6C8B0]'
                      : 'bg-[#EBE5D9]'
                  }`}
                />
                <div
                  className={`font-mono text-[10px] tabular-nums ${
                    isNow ? 'text-[#C84B24] font-semibold' : 'text-[#7A746A]'
                  }`}
                >
                  {r}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4 Equally Balanced Department Workbenches */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-medium text-[#1C1B18] flex items-center gap-1">
            <span>Executive workbenches</span>
            <ConceptHint conceptKey="sop" />
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#7A746A]">
              All 4 desks open concurrently · Live S&amp;OP drafts synced
            </span>
            {mode === 'solo' && onAutoFillRemaining && lockedCount < 4 && (
              <button
                type="button"
                onClick={onAutoFillRemaining}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C1B18] text-[#FDFBF7] text-xs font-medium hover:bg-[#32302B] transition-colors"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>AI Co-Pilot finish remaining ({4 - lockedCount})</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {ROLES.map((roleId, idx) => {
            const meta = ROLE_META[roleId];
            const IconComp = ROLE_ICONS[roleId];
            const isLocked = submissions[roleId];
            const seat = players[roleId];
            const isAiCovered = mode === 'multi' && !seat;
            const canEnter = mode === 'solo' || myRole === roleId;

            return (
              <article
                key={roleId}
                className={`surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  canEnter ? 'hover:border-[#1C1B18]/25' : 'opacity-80'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: meta.accent }}
                      >
                        <IconComp className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-mono text-[11px] text-[#7A746A]">
                          Desk 0{idx + 1} · {seat ? seat.name : 'AI Co-Pilot'}
                        </div>
                        <h3 className="font-display text-base font-medium text-[#1C1B18]">
                          {meta.title}
                        </h3>
                      </div>
                    </div>

                    {isAiCovered ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EBE5D9] text-[11px] font-medium text-[#57524A]">
                        <Bot className="w-3 h-3" />
                        AI Co-Pilot
                      </span>
                    ) : isLocked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E6F4F1] text-[11px] font-medium text-[#1F7A6B]">
                        <CheckCircle2 className="w-3 h-3" />
                        Locked
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-md bg-[#FDF3E3] text-[11px] font-medium text-[#B4690E]">
                        {canEnter ? 'Action needed' : 'Drafting'}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#57524A] leading-relaxed">{meta.summary}</p>
                </div>

                <div className="pt-3 border-t border-[#1C1B18]/8 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#57524A] tabular-nums">
                    {getDraftSnippet(roleId)}
                  </span>

                  <div className="flex items-center gap-2">
                    {canEnter && isLocked && (
                      <button
                        type="button"
                        onClick={() => onUnlockRole(roleId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/15 text-xs font-medium text-[#57524A] hover:text-[#1C1B18] hover:bg-[#EBE5D9] transition-colors"
                      >
                        <Unlock className="w-3 h-3" />
                        <span>Unlock</span>
                      </button>
                    )}
                    {canEnter && (
                      <button
                        type="button"
                        onClick={() => onOpenRole(roleId)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                        style={{ color: meta.accent }}
                      >
                        <span>{isLocked ? 'Review desk' : 'Open workbench'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <ModalDialog
        open={confirmExit}
        title="Leave active campaign?"
        description="Returning to the mode selector will close this local view. In multiplayer, you can rejoin later using your room code and personal Reconnect PIN."
        onClose={() => setConfirmExit(false)}
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setConfirmExit(false)}
            className="px-4 py-2 rounded-lg bg-[#EBE5D9] text-sm font-medium text-[#1C1B18] hover:bg-[#E0D8C8]"
          >
            Stay in game
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmExit(false);
              onExit();
            }}
            className="px-4 py-2 rounded-lg bg-[#C23B32] text-sm font-medium text-white hover:bg-[#A62F27]"
          >
            Exit campaign
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
