import { lazy, useEffect, useMemo, useState } from 'react';
import { Check, ShieldCheck, Wrench } from 'lucide-react';
import {
  GAME_CONFIG,
  evaluateProductionPlan,
  type CapacityExpansionId,
  type MaintenanceTierId,
  type ProductionDecisionInput,
  type PublicGameState,
  type QualityTierId,
  type RoleDraftSignal,
  type RoleId,
} from '../../engine';
import { formatPct, formatTL } from '../../components/ui/BrandMark';
import { ConceptHint } from '../../components/ui/ConceptHint';
import { MissionBanner } from '../../components/ui/MissionBanner';
import { ModuleHeader } from '../../components/ui/ModuleHeader';
import { Scene3DShell } from '../../components/ui/Scene3DShell';

const FactoryTwin3D = lazy(() => import('./FactoryTwin3D'));

const MAINT_ORDER: MaintenanceTierId[] = ['reactive', 'scheduled', 'predictive'];
const EXP_ORDER: CapacityExpansionId[] = ['none', 'small', 'medium', 'large'];

interface ProductionScreenProps {
  gameState: PublicGameState;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
  isLocked: boolean;
  busy: boolean;
  onDraftChange: (signal: Omit<RoleDraftSignal, 'role' | 'updatedAt'>) => void;
  onLockDecision: (decision: ProductionDecisionInput) => void;
  onUnlock: () => void;
  onBack: () => void;
}

export function ProductionScreen({
  gameState,
  drafts,
  isLocked,
  busy,
  onDraftChange,
  onLockDecision,
  onUnlock,
  onBack,
}: ProductionScreenProps) {
  const advisorEnabled = gameState.settings.advisorMode === 'guided';
  const salesSignalForecast = drafts.sales?.forecast ?? gameState.sales.currentForecast;

  const [mpsQuantity, setMpsQuantity] = useState<number>(() =>
    Math.min(gameState.capacity.base, Math.max(0, salesSignalForecast))
  );
  const [maintenanceTier, setMaintenanceTier] = useState<MaintenanceTierId>(
    gameState.production.currentMaintenanceTier || 'scheduled'
  );
  const [qualityTier, setQualityTier] = useState<QualityTierId>(
    gameState.production.currentQualityTier || 'standard'
  );
  const [capacityExpansion, setCapacityExpansion] = useState<CapacityExpansionId>('none');

  const plan = useMemo(
    () =>
      evaluateProductionPlan(gameState, {
        mpsQuantity,
        maintenanceTier,
        qualityTier,
        capacityExpansion,
      }),
    [gameState, mpsQuantity, maintenanceTier, qualityTier, capacityExpansion]
  );

  useEffect(() => {
    onDraftChange({ mpsQuantity: plan.plannedMPS, maintenanceTier, qualityTier });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.plannedMPS, maintenanceTier, qualityTier]);

  const exec = gameState.production.currentExecution;
  const hasPendingCapEx = Boolean(gameState.capacity.pendingExpansion);

  // Direct 3D interactive callbacks
  const handleCycleMaintenance = () => {
    setMaintenanceTier((cur) => MAINT_ORDER[(MAINT_ORDER.indexOf(cur) + 1) % MAINT_ORDER.length]);
  };
  const handleToggleOvertime = () => {
    setMpsQuantity((cur) =>
      cur > plan.regularCapacityNext ? plan.regularCapacityNext : plan.totalCapacityNext
    );
  };
  const handleToggleQuality = () => {
    setQualityTier((cur) => (cur === 'spc' ? 'standard' : 'spc'));
  };
  const handleCycleExpansion = () => {
    if (hasPendingCapEx) return;
    setCapacityExpansion((cur) => EXP_ORDER[(EXP_ORDER.indexOf(cur) + 1) % EXP_ORDER.length]);
  };

  // Plain-English live consequence sentence
  const impactSentence =
    plan.netBoxesRequired > 0 || plan.netLabelsRequired > 0
      ? `Scheduling ${plan.plannedMPS.toLocaleString()} boxes uses ${plan.regularUnits.toLocaleString()} regular + ${plan.overtimeUnits.toLocaleString()} overtime (${formatTL(plan.overtimeCostEstimate)} OT cost). Purchasing needs to supply ${Math.max(plan.netBoxesRequired, plan.netLabelsRequired).toLocaleString()} more raw sets before Round ${plan.nextTurn}.`
      : `Scheduling ${plan.plannedMPS.toLocaleString()} boxes is fully covered by raw stock (${formatPct(plan.expectedScrapRate, 1)} est. scrap, ${Math.round(plan.crisisProbability * 100)}% breakdown risk).`;

  const renderMrp2D = () => {
    const items = [
      { label: 'On-hand boxes', val: gameState.inventory.boxes, color: '#B86B11' },
      { label: 'R+1 Box arrivals', val: plan.projectedBoxesAvailable - gameState.inventory.boxes, color: '#265C9B' },
      { label: 'Planned MPS', val: plan.plannedMPS, color: '#1C1B18' },
      { label: 'Net material gap', val: plan.netBoxesRequired, color: plan.netBoxesRequired > 0 ? '#C23B32' : '#1E7E4E' },
    ];
    const maxV = Math.max(1600, ...items.map((i) => i.val));
    return (
      <div className="p-4 h-full flex flex-col justify-center bg-[#FDFBF7]">
        <div className="text-xs font-medium text-[#57524A] mb-3 flex items-center gap-1">
          <span>Material check for Round {plan.nextTurn} (1 Box + 1 Label per unit)</span>
          <ConceptHint conceptKey="mrp" />
        </div>
        <div className="space-y-2.5">
          {items.map((it) => (
            <div key={it.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#57524A]">{it.label}</span>
                <span className="font-mono font-semibold tabular-nums">{it.val.toLocaleString()} u</span>
              </div>
              <div className="h-2.5 rounded-full bg-[#EBE5D9] overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${Math.min(100, (it.val / maxV) * 100)}%`,
                    backgroundColor: it.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-enter">
      <ModuleHeader
        role="production"
        currentTurn={gameState.currentTurn}
        totalTurns={gameState.totalTurns}
        subtitle={`Plan Round ${plan.nextTurn}'s factory output, machine reliability, defect control, and permanent line expansions`}
        isLocked={isLocked}
        onUnlock={onUnlock}
        onBack={onBack}
        rightMeta={
          <span className="stamp-badge text-xs px-2.5 py-1.5 rounded-lg bg-[#E6F4F1] text-[#1F7A6B]">
            Sales R{plan.nextTurn} signal: {salesSignalForecast.toLocaleString()} u
          </span>
        }
      />

      <MissionBanner
        title={`Production Mission — Build enough boxes for Round ${plan.nextTurn} without wasting overtime or scrap`}
        goal="Last round's factory shift already finished automatically. Now configure next round's production run — you can click stations directly in the 3D factory below!"
        steps={[
          'Set how many units to manufacture (Regular shift is ₺12/u; Overtime adds +25% capacity at ₺18.50/u).',
          'Click the 3D press (TPM) and vision gate (SPC) to balance upfront cost against breakdown & scrap risk.',
          'Check the red Material Gap bar on the right so Purchasing knows how many raw boxes & labels to order.',
        ]}
        accentColor="#B86B11"
        defaultOpen={gameState.currentTurn <= 2}
      />

      {/* Directly Interactive 3D Smart Factory Floor */}
      <Scene3DShell
        title="Click-to-Configure 3D Packaging Factory"
        subtitle="Click the TPM Press, Overtime Shift bay, Vision SPC scanner, or CapEx pad directly in 3D to change your plan live"
        render3D={({ paused }) => (
          <FactoryTwin3D
            regularCapacity={plan.regularCapacityNext}
            plannedMPS={plan.plannedMPS}
            overtimeUnits={plan.overtimeUnits}
            rawBoxes={gameState.inventory.boxes}
            rawLabels={gameState.inventory.labels}
            finishedGoods={gameState.inventory.finishedProducts}
            scrapRate={plan.expectedScrapRate}
            maintenanceTier={maintenanceTier}
            qualityTier={qualityTier}
            capacityExpansion={capacityExpansion}
            disabled={isLocked}
            paused={paused}
            onCycleMaintenance={handleCycleMaintenance}
            onToggleOvertime={handleToggleOvertime}
            onToggleQuality={handleToggleQuality}
            onCycleExpansion={handleCycleExpansion}
          />
        )}
        render2DFallback={renderMrp2D}
      />

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Decision 1: MPS & Aggregate Regular/Overtime Band */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-medium text-[#1C1B18] flex items-center gap-1">
                  <span>1. Production quantity for Round {plan.nextTurn} (MPS)</span>
                  <ConceptHint conceptKey="overtime" />
                </h2>
                <p className="text-xs text-[#7A746A]">
                  Regular shift up to {plan.regularCapacityNext.toLocaleString()}u (₺12/u) · Overtime band up to +
                  {plan.maxOvertimeNext.toLocaleString()}u (₺18.50/u)
                </p>
              </div>
              {advisorEnabled && (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    const fgAfterThisRound = Math.max(
                      0,
                      gameState.inventory.finishedProducts -
                        Object.values(gameState.activeDemands).reduce((s, v) => s + v, 0)
                    );
                    const need = Math.max(
                      0,
                      Math.round((salesSignalForecast + 200 - fgAfterThisRound) / (1 - plan.expectedScrapRate))
                    );
                    setMpsQuantity(Math.min(plan.totalCapacityNext, need));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#EBE5D9] text-xs font-medium text-[#1C1B18] hover:bg-[#E0D8C8] disabled:opacity-50"
                >
                  Suggest net MPS
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  aria-label="Master production schedule units"
                  disabled={isLocked}
                  min={0}
                  max={plan.totalCapacityNext}
                  step={25}
                  value={plan.plannedMPS}
                  onChange={(e) => setMpsQuantity(Number(e.target.value))}
                  className="flex-1"
                />
                <input
                  type="number"
                  aria-label="MPS quantity numeric input"
                  disabled={isLocked}
                  min={0}
                  max={plan.totalCapacityNext}
                  value={plan.plannedMPS}
                  onChange={(e) => setMpsQuantity(Math.max(0, Number(e.target.value) || 0))}
                  className="w-28 px-3 py-2 rounded-lg border border-[#1C1B18]/18 bg-white font-mono text-sm font-semibold tabular-nums"
                />
              </div>

              <div className="h-3 rounded-full bg-[#EBE5D9] overflow-hidden flex">
                <div
                  className="h-full bg-[#1F7A6B] transition-[width] duration-150"
                  style={{ width: `${(plan.regularUnits / Math.max(1, plan.totalCapacityNext)) * 100}%` }}
                />
                <div
                  className="h-full bg-[#D97706] transition-[width] duration-150"
                  style={{ width: `${(plan.overtimeUnits / Math.max(1, plan.totalCapacityNext)) * 100}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono text-[#57524A] tabular-nums">
                <span>Regular: {plan.regularUnits.toLocaleString()}u (₺12/u)</span>
                <span className={plan.overtimeUnits > 0 ? 'text-[#B86B11] font-semibold' : ''}>
                  Overtime: {plan.overtimeUnits.toLocaleString()}u (₺18.50/u)
                </span>
                <span>Est. good yield: {plan.expectedGoodOutput.toLocaleString()}u</span>
              </div>
            </div>
          </section>

          {/* Decision 2: TPM Preventive Maintenance */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-[#B86B11]" />
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                2. Machine maintenance &amp; reliability
              </h2>
              <ConceptHint conceptKey="tpm" />
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {Object.values(GAME_CONFIG.production.maintenanceTiers).map((tier) => {
                const active = maintenanceTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setMaintenanceTier(tier.id)}
                    className={`text-left p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'border-[#B86B11] bg-[#FDF3E3]/70'
                        : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#1C1B18]">{tier.label}</span>
                      <span className="font-mono text-[11px] text-[#57524A]">{formatTL(tier.cost)}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[#B86B11] mt-1">
                      {Math.round(tier.crisisProbability * 100)}% breakdown risk
                    </div>
                    <p className="text-[11px] text-[#57524A] mt-1 leading-relaxed">{tier.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Decision 3: Quality Control & Six Sigma SPC */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1F7A6B]" />
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                3. Quality inspection &amp; scrap control
              </h2>
              <ConceptHint conceptKey="spc" />
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {Object.values(GAME_CONFIG.production.qualityTiers).map((tier) => {
                const active = qualityTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setQualityTier(tier.id)}
                    className={`text-left p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'border-[#1F7A6B] bg-[#E6F4F1]/55'
                        : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#1C1B18]">{tier.label}</span>
                      <span className="font-mono text-xs text-[#57524A]">{formatTL(tier.cost)}</span>
                    </div>
                    <p className="text-[11px] text-[#57524A] mt-1">{tier.description}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-medium text-[#1C1B18]">
                Round {gameState.currentTurn} opening shift (already completed)
              </h2>
              <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-[#E6F4F1] text-[#1F7A6B]">
                OEE {formatPct(exec?.oee ?? 0)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">Produced</div>
                <div className="font-mono font-semibold tabular-nums">
                  {(exec?.actualProduction ?? 0).toLocaleString()} u
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">Scrap</div>
                <div className="font-mono font-semibold tabular-nums">
                  {(exec?.scrap ?? 0).toLocaleString()} u
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">FG Ready</div>
                <div className="font-mono font-semibold text-[#1E7E4E] tabular-nums">
                  {gameState.inventory.finishedProducts.toLocaleString()} u
                </div>
              </div>
            </div>
            {renderMrp2D()}
          </section>

          <section className="surface-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                4. Permanent factory expansion
              </h2>
              <span className="font-mono text-[11px] text-[#7A746A]">1-round install</span>
            </div>
            {hasPendingCapEx && gameState.capacity.pendingExpansion ? (
              <div className="p-3 rounded-xl bg-[#FDF3E3] text-xs text-[#8A510B]">
                Installation in progress: +{gameState.capacity.pendingExpansion.increase}u coming online at start of Round{' '}
                {gameState.capacity.pendingExpansion.arrivalTurn}.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {Object.values(GAME_CONFIG.production.capacityExpansions).map((exp) => {
                  const active = capacityExpansion === exp.id;
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      disabled={isLocked}
                      onClick={() => setCapacityExpansion(exp.id)}
                      className={`text-left p-3 rounded-xl border text-xs transition-colors ${
                        active
                          ? 'border-[#B86B11] bg-[#FDF3E3]/70'
                          : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                      }`}
                    >
                      <div className="font-semibold text-[#1C1B18]">{exp.label}</div>
                      <div className="font-mono text-[#57524A] mt-0.5">{formatTL(exp.cost)}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Plain-English Live Consequence Preview */}
            <div className="p-3.5 rounded-xl bg-[#FDF3E3]/70 border border-[#B86B11]/20 text-xs text-[#57524A] leading-relaxed">
              <strong className="text-[#1C1B18]">Plan impact: </strong>
              {impactSentence}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#57524A]">Round {plan.nextTurn} shift est. (conv + OT + TPM + SPC)</span>
                <span className="font-mono tabular-nums">
                  {formatTL(
                    plan.conversionCostEstimate +
                      plan.overtimeCostEstimate +
                      plan.maintenanceCost +
                      plan.qualityCost
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">Capacity CapEx paid this round</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatTL(plan.capacityCapexCost)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isLocked || busy}
              onClick={() =>
                onLockDecision({
                  mpsQuantity: plan.plannedMPS,
                  maintenanceTier,
                  qualityTier,
                  capacityExpansion,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-55 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>
                {isLocked
                  ? `Round ${plan.nextTurn} Production Plan Locked`
                  : busy
                  ? 'Locking plan...'
                  : `Lock Round ${plan.nextTurn} MPS & Operations Plan`}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
