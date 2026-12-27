import { lazy, useEffect, useMemo, useState } from 'react';
import { Check, Plane, ShieldCheck, Warehouse } from 'lucide-react';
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
import { ModuleHeader } from '../../components/ui/ModuleHeader';
import { Scene3DShell } from '../../components/ui/Scene3DShell';

const WarehouseTwin3D = lazy(() => import('./WarehouseTwin3D'));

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
  }, [plan.boxPrimary.quantity, plan.boxSecondary.quantity, plan.labelPrimary.quantity, plan.labelSecondary.quantity]);

  const expeditableOrders = gameState.purchasing.pendingOrders.filter(
    (o) => !o.expedited && o.arrivalTurn > gameState.currentTurn + 1
  );

  // 2D Multi-Round Inventory Sawtooth & Warehouse Ceiling SVG
  const renderTimeline2D = () => {
    const W = 620;
    const H = 210;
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
        cap: plan.storage.warehouseCapacity,
      },
      ...plan.timeline.map((t) => ({
        label: `R${t.turn}`,
        boxes: t.projectedBoxes,
        labels: t.projectedLabels,
        cap: t.warehouseCapacity,
      })),
    ];
    const slotX = (i: number) => pad.l + ((i + 0.5) / cols.length) * (W - pad.l - pad.r);
    const capY = toY(plan.storage.warehouseCapacity);

    return (
      <div className="p-4 h-full flex flex-col justify-center bg-[#FDFBF7]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[260px]" role="img" aria-label="Multi-round inventory pipeline timeline">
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
        subtitle="Manage dual-sourcing box & label procurement, safety stock ROP, QA audits, air-freight expediting, and warehouse capacity"
        isLocked={isLocked}
        onUnlock={onUnlock}
        onBack={onBack}
        rightMeta={
          <span className="stamp-badge text-xs px-2.5 py-1.5 rounded-lg bg-[#FDF3E3] text-[#B86B11]">
            Target MPS signal: {expectedMps.toLocaleString()} u/R
          </span>
        }
      />

      {/* Interactive 3D Warehouse & Loading Dock Digital Twin */}
      <Scene3DShell
        title="3D Automated Warehouse & Loading Dock Twin"
        subtitle="Ochre = Boxes · Cobalt = Labels · Red aisle pallets = Overflow · Click approaching R+2/R+3 trucks to expedite"
        render3D={({ paused }) => (
          <WarehouseTwin3D
            boxes={gameState.inventory.boxes}
            labels={gameState.inventory.labels}
            warehouseCapacity={plan.storage.warehouseCapacity}
            projectedPeakStock={plan.projectedPeakStock}
            currentTurn={gameState.currentTurn}
            pendingOrders={gameState.purchasing.pendingOrders}
            selectedExpediteId={expediteOrderId}
            warehouseUpgrade={warehouseUpgrade}
            paused={paused}
            onSelectExpedite={(id) =>
              setExpediteOrderId((cur) => (cur === id ? null : id))
            }
          />
        )}
        render2DFallback={renderTimeline2D}
      />

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Decisions 1 & 2 (Dual-Sourcing Boxes & Labels) + Supplier Directory */}
        <div className="lg:col-span-7 space-y-5">
          {/* Supplier Matrix */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-medium text-[#1C1B18]">
                Active supplier terms (Setup fee ₺1,000/PO · 10% primary bundle rebate)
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
                    <th scope="col" className="px-3 py-2 font-medium text-right">Lead</th>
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
                        R+{s.leadTime} (R{gameState.currentTurn + s.leadTime})
                      </td>
                      <td className="px-3 py-2 text-[#57524A]">
                        {s.discountTiers.length <= 1
                          ? 'No bulk tier'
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

          {/* Decision 1 & 2: Dual-Sourcing Box & Label Orders */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                1 &amp; 2. Dual-sourcing purchase orders (Boxes &amp; Labels)
              </h2>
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

            {/* Boxes Primary + Secondary Hedge */}
            <div className="p-4 rounded-xl border border-[#1C1B18]/10 bg-white space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-[#1C1B18]">Corrugated Boxes</span>
                <span className="font-mono text-[#7A746A]">
                  On hand: {gameState.inventory.boxes.toLocaleString()}u
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Primary box supplier"
                  disabled={isLocked}
                  value={boxPrimarySup ?? ''}
                  onChange={(e) => setBoxPrimarySup(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/15 text-xs bg-[#FDFBF7]"
                >
                  <option value="">Primary supplier...</option>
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
                  placeholder="Primary box qty"
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/15 font-mono text-xs tabular-nums"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Secondary hedge box supplier"
                  disabled={isLocked}
                  value={boxSecSup ?? ''}
                  onChange={(e) => setBoxSecSup(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/12 text-xs bg-[#F4F1EA]"
                >
                  <option value="">Optional secondary hedge supplier...</option>
                  {plan.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      Hedge: {s.name} — ₺{s.prices.boxes} · R+{s.leadTime}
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
                  placeholder="Secondary qty"
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/12 font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            {/* Labels Primary + Secondary Hedge */}
            <div className="p-4 rounded-xl border border-[#1C1B18]/10 bg-white space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-[#1C1B18]">Adhesive Labels</span>
                <span className="font-mono text-[#7A746A]">
                  On hand: {gameState.inventory.labels.toLocaleString()}u
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Primary label supplier"
                  disabled={isLocked}
                  value={labelPrimarySup ?? ''}
                  onChange={(e) => setLabelPrimarySup(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/15 text-xs bg-[#FDFBF7]"
                >
                  <option value="">Primary supplier...</option>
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
                  placeholder="Primary label qty"
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/15 font-mono text-xs tabular-nums"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Secondary hedge label supplier"
                  disabled={isLocked}
                  value={labelSecSup ?? ''}
                  onChange={(e) => setLabelSecSup(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/12 text-xs bg-[#F4F1EA]"
                >
                  <option value="">Optional secondary hedge supplier...</option>
                  {plan.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      Hedge: {s.name} — ₺{s.prices.labels} · R+{s.leadTime}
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
                  placeholder="Secondary qty"
                  className="px-3 py-2 rounded-lg border border-[#1C1B18]/12 font-mono text-xs tabular-nums"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 cols: Pipeline 2D Chart, Decision 3 (QA Audit & Air Expedite), Decision 4 (Warehouse Upgrade) & Submit */}
        <div className="lg:col-span-5 space-y-5">
          <section className="surface-card rounded-2xl p-4 space-y-2">
            <h2 className="font-display text-sm font-medium text-[#1C1B18] px-1">
              3-Round Inventory &amp; Warehouse Ceiling Projection
            </h2>
            {renderTimeline2D()}
          </section>

          {/* Decision 3: QA Audit + Air-Freight Expedite */}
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
                  Cuts substrate QC rejection crises from 20% down to 4% when ordering this round.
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
                  No R+2/R+3 in-transit orders eligible to expedite right now.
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

          {/* Decision 4: Warehouse Upgrade & Submit */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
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
