import { lazy, useEffect, useMemo, useState } from 'react';
import { Check, Plane, Plus, ShieldCheck, Warehouse } from 'lucide-react';
import {
  GAME_CONFIG,
  evaluatePurchasingPlan,
  type PublicGameState,
  type PurchasingDecisionInput,
  type RoleDraftSignal,
  type RoleId,
  type WarehouseUpgradeId,
} from '../../engine';
import { formatTL } from '../../components/ui/BrandMark';
import { ConceptHint } from '../../components/ui/ConceptHint';
import { MissionBanner } from '../../components/ui/MissionBanner';
import { ModuleHeader } from '../../components/ui/ModuleHeader';
import { Scene3DShell } from '../../components/ui/Scene3DShell';

const WarehouseTwin3D = lazy(() => import('./WarehouseTwin3D'));
const UPG_ORDER: WarehouseUpgradeId[] = ['none', 'normal', 'large'];

interface PurchasingScreenProps {
  gameState: PublicGameState;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
  isLocked: boolean;
  busy: boolean;
  onDraftChange: (signal: Omit<RoleDraftSignal, 'role' | 'updatedAt'>) => void;
  onLockDecision: (decision: PurchasingDecisionInput) => void;
  onUnlock: () => void;
  onBack: () => void;
}

export function PurchasingScreen({
  gameState,
  drafts,
  isLocked,
  busy,
  onDraftChange,
  onLockDecision,
  onUnlock,
  onBack,
}: PurchasingScreenProps) {
  const advisorEnabled = gameState.settings.advisorMode === 'guided';
  const expectedMps = drafts.production?.mpsQuantity ?? gameState.sales.currentForecast;

  const [boxPrimarySup, setBoxPrimarySup] = useState<number | null>(2);
  const [boxPrimaryQty, setBoxPrimaryQty] = useState<number>(0);
  const [boxSecSup, setBoxSecSup] = useState<number | null>(null);
  const [boxSecQty, setBoxSecQty] = useState<number>(0);

  const [labelPrimarySup, setLabelPrimarySup] = useState<number | null>(2);
  const [labelPrimaryQty, setLabelPrimaryQty] = useState<number>(0);
  const [labelSecSup, setLabelSecSup] = useState<number | null>(null);
  const [labelSecQty, setLabelSecQty] = useState<number>(0);
  const [showDualSourcing, setShowDualSourcing] = useState(false);

  const [qaAudit, setQaAudit] = useState(false);
  const [expediteOrderId, setExpediteOrderId] = useState<string | null>(null);
  const [warehouseUpgrade, setWarehouseUpgrade] = useState<WarehouseUpgradeId>('none');

  const plan = useMemo(
    () =>
      evaluatePurchasingPlan(
        gameState,
        {
          boxPrimary: { supplierId: boxPrimarySup, quantity: boxPrimaryQty },
          boxSecondary: { supplierId: boxSecSup, quantity: boxSecQty },
          labelPrimary: { supplierId: labelPrimarySup, quantity: labelPrimaryQty },
          labelSecondary: { supplierId: labelSecSup, quantity: labelSecQty },
          qaAudit,
          expediteOrderId,
          warehouseUpgrade,
        },
        expectedMps
      ),
    [
      gameState,
      boxPrimarySup,
      boxPrimaryQty,
      boxSecSup,
      boxSecQty,
      labelPrimarySup,
      labelPrimaryQty,
      labelSecSup,
      labelSecQty,
      qaAudit,
      expediteOrderId,
      warehouseUpgrade,
      expectedMps,
    ]
  );

  useEffect(() => {
    onDraftChange({
      plannedBoxes: plan.boxPrimary.quantity + plan.boxSecondary.quantity,
      plannedLabels: plan.labelPrimary.quantity + plan.labelSecondary.quantity,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    plan.boxPrimary.quantity,
    plan.boxSecondary.quantity,
    plan.labelPrimary.quantity,
    plan.labelSecondary.quantity,
  ]);

  // Direct 3D Dock Click -> adds a smart matched bundle from that supplier!
  const handleQuickOrderSupplier = (supplierId: number) => {
    const qty = supplierId === 1 ? 500 : supplierId === 2 ? 1500 : 2000;
    if (boxPrimaryQty === 0 || boxPrimarySup === supplierId) {
      setBoxPrimarySup(supplierId);
      setBoxPrimaryQty((q) => (boxPrimarySup === supplierId ? q + qty : qty));
      setLabelPrimarySup(supplierId);
      setLabelPrimaryQty((q) => (labelPrimarySup === supplierId ? q + qty : qty));
    } else {
      // Split cleanly into secondary hedge supplier!
      setShowDualSourcing(true);
      setBoxSecSup(supplierId);
      setBoxSecQty((q) => q + qty);
      setLabelSecSup(supplierId);
      setLabelSecQty((q) => q + qty);
    }
  };

  const handleCycleUpgrade = () => {
    if (gameState.purchasing.activeConstruction) return;
    setWarehouseUpgrade((cur) => UPG_ORDER[(UPG_ORDER.indexOf(cur) + 1) % UPG_ORDER.length]);
  };

  const expeditableOrders = gameState.purchasing.pendingOrders.filter(
    (o) => !o.expedited && o.arrivalTurn > gameState.currentTurn + 1
  );

  const nextRoundProj = plan.timeline[0];
  const overflowPeak = Math.max(0, plan.projectedPeakStock - plan.storage.warehouseCapacity);
  const impactSentence =
    overflowPeak > 0
      ? `Warning: Peak stock hits ${plan.projectedPeakStock.toLocaleString()}u (+${overflowPeak.toLocaleString()}u over rack limit = ₺${(overflowPeak * 5).toLocaleString()} overflow risk). Trim batch size, stagger a 2R/3R supplier, or expand racks.`
      : nextRoundProj && (nextRoundProj.projectedBoxes === 0 || nextRoundProj.projectedLabels === 0)
      ? `Heads-up: Stock runs tight in Round ${gameState.currentTurn + 1}. Consider ordering fast 1R Alpha boxes/labels so the factory doesn't starve.`
      : `Healthy pipeline: Round ${gameState.currentTurn + 1} is covered cleanly with ${nextRoundProj?.projectedBoxes.toLocaleString() ?? 0} buffer boxes left and ₺0 overflow risk.`;

  const renderTimeline2D = () => {
    const W = 620;
    const H = 205;
    const pad = { l: 48, r: 22, t: 20, b: 32 };
    const maxV = Math.max(
      plan.storage.warehouseCapacity * 1.15,
      plan.projectedPeakStock * 1.08,
      2000
    );
    const toY = (v: number) => H - pad.b - (v / maxV) * (H - pad.t - pad.b);
    const cols = [
      {
        label: `Now (R${gameState.currentTurn})`,
        boxes: gameState.inventory.boxes,
        labels: gameState.inventory.labels,
      },
      ...plan.timeline.map((t) => ({
        label: `R${t.turn}`,
        boxes: t.projectedBoxes,
        labels: t.projectedLabels,
      })),
    ];
    const slotX = (i: number) => pad.l + ((i + 0.5) / cols.length) * (W - pad.l - pad.r);
    const capY = toY(plan.storage.warehouseCapacity);

    return (
      <div className="p-4 h-full flex flex-col justify-center bg-[#FDFBF7]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[250px]" role="img" aria-label="Multi-round inventory pipeline timeline">
          <line
            x1={pad.l}
            y1={capY}
            x2={W - pad.r}
            y2={capY}
            stroke="#C23B32"
            strokeDasharray="5 4"
            strokeWidth="1.5"
          />
          <text x={W - pad.r} y={capY - 5} textAnchor="end" className="fill-[#C23B32] text-[10px] font-mono">
            Warehouse cap ({plan.storage.warehouseCapacity.toLocaleString()}u)
          </text>
          {cols.map((col, idx) => {
            const x = slotX(idx);
            const total = col.boxes + col.labels;
            const bH = Math.max(0, H - pad.b - toY(col.boxes));
            const lH = Math.max(0, H - pad.b - toY(col.labels));
            return (
              <g key={col.label}>
                <rect x={x - 22} y={H - pad.b - bH} width={44} height={bH} fill="#C68537" />
                <rect x={x - 22} y={H - pad.b - bH - lH} width={44} height={lH} fill="#265C9B" rx={3} />
                <text x={x} y={toY(total) - 6} textAnchor="middle" className="fill-[#1C1B18] text-[10px] font-mono">
                  {total.toLocaleString()}
                </text>
                <text x={x} y={H - 10} textAnchor="middle" className="fill-[#57524A] text-[10px] font-mono">
                  {col.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-enter">
      <ModuleHeader
        role="purchasing"
        currentTurn={gameState.currentTurn}
        totalTurns={gameState.totalTurns}
        subtitle="Keep the factory supplied with raw boxes & labels while balancing price, lead time, and warehouse space"
        isLocked={isLocked}
        onUnlock={onUnlock}
        onBack={onBack}
        rightMeta={
          <span className="stamp-badge text-xs px-2.5 py-1.5 rounded-lg bg-[#FDF3E3] text-[#B86B11]">
            Target MPS signal: {expectedMps.toLocaleString()} u/R
          </span>
        }
      />

      <MissionBanner
        title="Purchasing Mission — Buy raw materials ahead of lead times without overflowing your racks"
        goal="Suppliers take 1 to 3 rounds to arrive. Click any supplier semi-truck directly in the 3D dock below to add a quick matched bundle, or fine-tune quantities in the order desk."
        steps={[
          'Alpha arrives next round (fast, pricier); Beta takes 2 rounds (bulk tiers); Delta takes 3 rounds (cheapest).',
          'Order Boxes + Labels from the same primary supplier to unlock 10% off — watch the red floor stacks if peak stock exceeds 4,000u.',
          'Click the 3D QA Arch to protect big lots against defects, or click the right yard to preview rack expansions.',
        ]}
        accentColor="#265C9B"
        defaultOpen={gameState.currentTurn <= 2}
      />

      {/* Directly Interactive 3D Warehouse & Click-to-Order Loading Docks */}
      <Scene3DShell
        title="Click-to-Order 3D Warehouse & Supplier Loading Docks"
        subtitle="Click Alpha / Beta / Delta semi-trucks to add orders · Click QA Arch or Expansion Yard · Translucent pallets preview your incoming order"
        render3D={({ paused }) => (
          <WarehouseTwin3D
            boxes={gameState.inventory.boxes}
            labels={gameState.inventory.labels}
            plannedNewBoxes={plan.boxPrimary.quantity + plan.boxSecondary.quantity}
            plannedNewLabels={plan.labelPrimary.quantity + plan.labelSecondary.quantity}
            warehouseCapacity={plan.storage.warehouseCapacity}
            projectedPeakStock={plan.projectedPeakStock}
            currentTurn={gameState.currentTurn}
            suppliers={plan.suppliers}
            pendingOrders={gameState.purchasing.pendingOrders}
            qaAudit={qaAudit}
            warehouseUpgrade={warehouseUpgrade}
            disabled={isLocked}
            paused={paused}
            onQuickOrderSupplier={handleQuickOrderSupplier}
            onToggleQaAudit={() => setQaAudit((q) => !q)}
            onCycleUpgrade={handleCycleUpgrade}
          />
        )}
        render2DFallback={renderTimeline2D}
      />

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Supplier Matrix */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-medium text-[#1C1B18] flex items-center gap-1">
                <span>Active supplier terms (₺1,000 setup/PO · 10% primary bundle rebate)</span>
                <ConceptHint conceptKey="dual_sourcing" />
              </h2>
              {plan.sameSupplierBundleEligible && (
                <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-[#E6F4F1] text-[#1F7A6B]">
                  -10% bundle active (-{formatTL(plan.bundleDiscount)})
                </span>
              )}
            </div>
            <div className="responsive-table-wrap rounded-xl border border-[#1C1B18]/10">
              <table className="text-left text-xs">
                <thead className="bg-[#F4F1EA] text-[#57524A]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Supplier</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Box</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Label</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Arrives</th>
                    <th scope="col" className="px-3 py-2 font-medium">Volume tiers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1B18]/8 bg-white">
                  {plan.suppliers.map((s) => (
                    <tr key={s.id}>
                      <th scope="row" className="px-3 py-2 font-medium text-[#1C1B18]">
                        {s.name}
                      </th>
                      <td className="px-3 py-2 text-right font-mono">₺{s.prices.boxes.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">₺{s.prices.labels.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        R{gameState.currentTurn + s.leadTime} ({s.leadTime}R)
                      </td>
                      <td className="px-3 py-2 text-[#57524A]">
                        {s.discountTiers.length <= 1
                          ? 'Fast express (no tier)'
                          : s.discountTiers
                              .filter((t) => t.discount > 0)
                              .map((t) => `${t.minQuantity}+ (-${Math.round(t.discount * 100)}%)`)
                              .join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Decisions 1 & 2: Clean Primary Orders + Progressive Disclosure Secondary Hedge */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-medium text-[#1C1B18] flex items-center gap-1">
                <span>1 &amp; 2. Order boxes &amp; labels</span>
                <ConceptHint conceptKey="eoq_rop" />
              </h2>
              <div className="flex items-center gap-2">
                {(boxPrimaryQty > 0 || labelPrimaryQty > 0) && !isLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setBoxPrimaryQty(0);
                      setBoxSecQty(0);
                      setLabelPrimaryQty(0);
                      setLabelSecQty(0);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EBE5D9] text-xs font-medium text-[#57524A] hover:text-[#1C1B18]"
                  >
                    Clear orders
                  </button>
                )}
                {advisorEnabled && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      const bAdv = plan.advice.boxes;
                      const lAdv = plan.advice.labels;
                      if (bAdv.supplier && bAdv.recommendedQ > 0) {
                        setBoxPrimarySup(bAdv.supplier.id);
                        setBoxPrimaryQty(bAdv.recommendedQ);
                      }
                      if (lAdv.supplier && lAdv.recommendedQ > 0) {
                        setLabelPrimarySup(bAdv.supplier?.id ?? lAdv.supplier.id);
                        setLabelPrimaryQty(lAdv.recommendedQ);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#265C9B] text-white text-xs font-medium hover:bg-[#1E4A7D] disabled:opacity-50"
                  >
                    Apply EOQ + ROP suggestion
                  </button>
                )}
              </div>
            </div>

            {advisorEnabled && (
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#F4F1EA] space-y-0.5">
                  <div className="font-medium text-[#1C1B18]">Boxes EOQ / ROP Advisor</div>
                  <div className="font-mono text-[#265C9B] tabular-nums">
                    EOQ {plan.advice.boxes.eoq}u · ROP {plan.advice.boxes.reorderPoint}u · Rec:{' '}
                    {plan.advice.boxes.recommendedQ > 0
                      ? `${plan.advice.boxes.recommendedQ}u (${plan.advice.boxes.supplier?.shortName})`
                      : 'Hold'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F4F1EA] space-y-0.5">
                  <div className="font-medium text-[#1C1B18]">Labels EOQ / ROP Advisor</div>
                  <div className="font-mono text-[#265C9B] tabular-nums">
                    EOQ {plan.advice.labels.eoq}u · ROP {plan.advice.labels.reorderPoint}u · Rec:{' '}
                    {plan.advice.labels.recommendedQ > 0
                      ? `${plan.advice.labels.recommendedQ}u (${plan.advice.labels.supplier?.shortName})`
                      : 'Hold'}
                  </div>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {/* Boxes card */}
              <div className="p-4 rounded-xl border border-[#1C1B18]/10 bg-white space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-[#1C1B18]">Corrugated Boxes</span>
                  <span className="font-mono text-[#7A746A]">Stock: {gameState.inventory.boxes}u</span>
                </div>
                <select
                  aria-label="Primary box supplier"
                  disabled={isLocked}
                  value={boxPrimarySup ?? ''}
                  onChange={(e) => setBoxPrimarySup(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 text-xs bg-[#FDFBF7]"
                >
                  <option value="">Choose supplier...</option>
                  {plan.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — ₺{s.prices.boxes} · R+{s.leadTime}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  aria-label="Primary box quantity"
                  min={0}
                  max={20000}
                  step={100}
                  disabled={isLocked}
                  value={boxPrimaryQty}
                  onChange={(e) => setBoxPrimaryQty(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  placeholder="Box qty"
                  className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 font-mono text-sm font-semibold tabular-nums"
                />
                {showDualSourcing && (
                  <div className="pt-2 border-t border-[#1C1B18]/8 space-y-2">
                    <div className="text-[11px] text-[#7A746A]">Secondary hedge supplier</div>
                    <select
                      aria-label="Secondary hedge box supplier"
                      disabled={isLocked}
                      value={boxSecSup ?? ''}
                      onChange={(e) => setBoxSecSup(e.target.value ? Number(e.target.value) : null)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/12 text-xs bg-[#F4F1EA]"
                    >
                      <option value="">None</option>
                      {plan.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shortName} — ₺{s.prices.boxes} · R+{s.leadTime}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      aria-label="Secondary hedge box quantity"
                      min={0}
                      max={20000}
                      step={100}
                      disabled={isLocked}
                      value={boxSecQty}
                      onChange={(e) => setBoxSecQty(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/12 font-mono text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>

              {/* Labels card */}
              <div className="p-4 rounded-xl border border-[#1C1B18]/10 bg-white space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-[#1C1B18]">Adhesive Labels</span>
                  <span className="font-mono text-[#7A746A]">Stock: {gameState.inventory.labels}u</span>
                </div>
                <select
                  aria-label="Primary label supplier"
                  disabled={isLocked}
                  value={labelPrimarySup ?? ''}
                  onChange={(e) => setLabelPrimarySup(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 text-xs bg-[#FDFBF7]"
                >
                  <option value="">Choose supplier...</option>
                  {plan.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — ₺{s.prices.labels} · R+{s.leadTime}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  aria-label="Primary label quantity"
                  min={0}
                  max={20000}
                  step={100}
                  disabled={isLocked}
                  value={labelPrimaryQty}
                  onChange={(e) => setLabelPrimaryQty(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  placeholder="Label qty"
                  className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 font-mono text-sm font-semibold tabular-nums"
                />
                {showDualSourcing && (
                  <div className="pt-2 border-t border-[#1C1B18]/8 space-y-2">
                    <div className="text-[11px] text-[#7A746A]">Secondary hedge supplier</div>
                    <select
                      aria-label="Secondary hedge label supplier"
                      disabled={isLocked}
                      value={labelSecSup ?? ''}
                      onChange={(e) => setLabelSecSup(e.target.value ? Number(e.target.value) : null)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/12 text-xs bg-[#F4F1EA]"
                    >
                      <option value="">None</option>
                      {plan.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shortName} — ₺{s.prices.labels} · R+{s.leadTime}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      aria-label="Secondary hedge label quantity"
                      min={0}
                      max={20000}
                      step={100}
                      disabled={isLocked}
                      value={labelSecQty}
                      onChange={(e) => setLabelSecQty(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/12 font-mono text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowDualSourcing((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#265C9B] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {showDualSourcing
                  ? 'Hide secondary hedge supplier slots'
                  : 'Advanced: split order with a secondary hedge supplier (Dual-Sourcing)'}
              </span>
            </button>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <section className="surface-card rounded-2xl p-4 space-y-2">
            <h2 className="font-display text-sm font-medium text-[#1C1B18] px-1">
              3-Round Inventory &amp; Warehouse Ceiling Projection
            </h2>
            {renderTimeline2D()}
          </section>

          <section className="surface-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-medium text-[#1C1B18]">
              3. Inbound risk &amp; air-freight expedite
            </h2>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => setQaAudit((q) => !q)}
              className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 transition-colors ${
                qaAudit
                  ? 'border-[#265C9B] bg-[#EEF4FB]'
                  : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#265C9B] shrink-0 mt-0.5" />
              <div className="text-xs flex-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#1C1B18]">Incoming QA Lot Audit</span>
                  <span className="font-mono text-[#57524A]">₺1,500</span>
                </div>
                <p className="text-[11px] text-[#57524A] mt-0.5">
                  Cuts supplier defect rejections from 20% down to 4% when ordering this round.
                </p>
              </div>
            </button>

            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-[#1C1B18]">
                <Plane className="w-3.5 h-3.5 text-[#C84B24]" />
                <span>Air-Freight Expedite (−1 round lead time)</span>
              </div>
              {expeditableOrders.length === 0 ? (
                <p className="text-[11px] text-[#7A746A]">
                  No R+2/R+3 in-transit orders eligible right now.
                </p>
              ) : (
                <select
                  aria-label="Select shipment to air-freight expedite"
                  disabled={isLocked}
                  value={expediteOrderId ?? ''}
                  onChange={(e) => setExpediteOrderId(e.target.value || null)}
                  className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white text-xs"
                >
                  <option value="">Do not expedite any shipment (₺0)</option>
                  {expeditableOrders.map((o) => {
                    const units = o.boxes + o.labels;
                    const cost = Math.round(
                      GAME_CONFIG.purchasing.expediteFixedFee +
                        units * GAME_CONFIG.purchasing.expeditePerUnitFee
                    );
                    return (
                      <option key={o.id} value={o.id}>
                        {o.supplierName} ({units}u): R{o.arrivalTurn} → R{o.arrivalTurn - 1} (+{formatTL(cost)})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          </section>

          <section className="surface-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-[#265C9B]" />
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                4. Warehouse rack capacity ({plan.storage.warehouseCapacity.toLocaleString()}u)
              </h2>
            </div>

            {gameState.purchasing.activeConstruction ? (
              <div className="p-3 rounded-xl bg-[#EEF4FB] text-xs text-[#265C9B]">
                Expansion under construction — completes at start of Round{' '}
                {gameState.purchasing.activeConstruction.arrivalTurn}.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {Object.values(GAME_CONFIG.purchasing.warehouseUpgrades).map((upg) => (
                  <button
                    key={upg.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setWarehouseUpgrade(upg.id)}
                    className={`text-left p-2.5 rounded-xl border text-[11px] transition-colors ${
                      warehouseUpgrade === upg.id
                        ? 'border-[#265C9B] bg-[#EEF4FB]'
                        : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                    }`}
                  >
                    <div className="font-semibold text-[#1C1B18]">{upg.name}</div>
                    <div className="font-mono text-[#57524A] mt-0.5">{formatTL(upg.cost)}</div>
                  </button>
                ))}
              </div>
            )}

            {/* Plain-English Live Consequence Preview */}
            <div className="p-3.5 rounded-xl bg-[#EEF4FB] border border-[#265C9B]/20 text-xs text-[#57524A] leading-relaxed">
              <strong className="text-[#1C1B18]">Plan impact: </strong>
              {impactSentence}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[#57524A]">Orders + setup (net of bundle)</span>
                <span className="font-mono tabular-nums">{formatTL(plan.finalOrderCost)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">Holding &amp; overflow storage</span>
                <span className="font-mono tabular-nums">{formatTL(plan.storage.totalStorageCost)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">QA audit + expedite + upgrade</span>
                <span className="font-mono tabular-nums">
                  {formatTL(plan.qaAuditCost + plan.expediteCost + plan.warehouseUpgradeCost)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#1C1B18]/10 font-semibold">
                <span>Total procurement outlay</span>
                <span className="font-mono tabular-nums">{formatTL(plan.grandTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={isLocked || busy}
              onClick={() =>
                onLockDecision({
                  boxPrimary: { supplierId: boxPrimarySup, quantity: boxPrimaryQty },
                  boxSecondary: { supplierId: boxSecSup, quantity: boxSecQty },
                  labelPrimary: { supplierId: labelPrimarySup, quantity: labelPrimaryQty },
                  labelSecondary: { supplierId: labelSecSup, quantity: labelSecQty },
                  qaAudit,
                  expediteOrderId,
                  warehouseUpgrade,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-55 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>
                {isLocked
                  ? 'Purchasing Plan Locked'
                  : busy
                  ? 'Locking orders...'
                  : 'Lock Procurement & Warehouse Plan'}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
