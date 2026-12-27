import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Factory,
  Landmark,
  Menu,
  Package,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { isInvestmentVoteTurn, type PublicGameState } from '../../engine';
import { formatPct, formatSignedTL, formatTL } from './BrandMark';

type PanelId =
  | 'finance'
  | 'inventory'
  | 'demand'
  | 'production'
  | 'pipeline'
  | 'logistics'
  | 'crises'
  | 'investments';

const PANELS: { id: PanelId; label: string; icon: typeof Landmark }[] = [
  { id: 'finance', label: 'Finance & cash', icon: Landmark },
  { id: 'inventory', label: 'Inventory & dock', icon: Warehouse },
  { id: 'demand', label: 'Demand & SLA', icon: BarChart3 },
  { id: 'production', label: 'Factory OEE', icon: Factory },
  { id: 'pipeline', label: 'Supply pipeline', icon: Package },
  { id: 'logistics', label: 'Fleet telemetry', icon: Truck },
  { id: 'crises', label: 'Disruption log', icon: AlertTriangle },
  { id: 'investments', label: 'Board votes', icon: Award },
];

function TelemetryContent({
  panel,
  gameState,
}: {
  panel: PanelId;
  gameState: PublicGameState;
}) {
  if (panel === 'finance') {
    const f = gameState.financials;
    const delta = f.netWorth - f.startingCapital;
    return (
      <div className="space-y-3 text-xs">
        <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
          <div className="text-[#A8A196]">Liquid cash (net worth)</div>
          <div className="font-mono text-lg font-medium text-[#F4F1EA] tabular-nums">
            {formatTL(f.cash)}
          </div>
          <div className={`font-mono tabular-nums ${delta >= 0 ? 'text-[#4CC38A]' : 'text-[#F0786E]'}`}>
            {formatSignedTL(delta)} vs start
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-lg bg-white/5">
            <div className="text-[#A8A196]">Inventory value</div>
            <div className="font-mono text-sm text-[#F4F1EA] tabular-nums">
              {formatTL(f.inventoryValue)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white/5">
            <div className="text-[#A8A196]">Total equity</div>
            <div className="font-mono text-sm text-[#F4F1EA] tabular-nums">
              {formatTL(f.cash + f.inventoryValue)}
            </div>
          </div>
        </div>
        {f.cumulativeOverdraftInterest > 0 && (
          <div className="p-2.5 rounded-lg bg-[#C23B32]/20 border border-[#C23B32]/40 text-[#F8B4AE]">
            Credit line interest paid: {formatTL(f.cumulativeOverdraftInterest)}
          </div>
        )}
        <div className="space-y-1.5 pt-1">
          <div className="text-[#A8A196] font-medium">Recent rounds</div>
          {f.netWorthHistory.slice(-5).map((h) => (
            <div key={h.turn} className="flex justify-between font-mono tabular-nums text-[#D8D1C4]">
              <span>Round {h.turn}</span>
              <span>{formatTL(h.netWorth)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (panel === 'inventory') {
    const inv = gameState.inventory;
    const rawUsed = inv.boxes + inv.labels;
    const cap = gameState.purchasing.warehouseCapacity;
    const pct = Math.min(140, Math.round((rawUsed / Math.max(1, cap)) * 100));
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-[#A8A196]">Raw boxes</span>
            <span className="font-mono tabular-nums text-[#F4F1EA]">{inv.boxes.toLocaleString()} u</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A8A196]">Raw labels</span>
            <span className="font-mono tabular-nums text-[#F4F1EA]">{inv.labels.toLocaleString()} u</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A8A196]">Finished goods ready</span>
            <span className="font-mono tabular-nums text-[#4CC38A]">
              {inv.finishedProducts.toLocaleString()} u
            </span>
          </div>
        </div>
        <div className="p-3 rounded-lg bg-white/5 space-y-1.5">
          <div className="flex justify-between text-[#D8D1C4]">
            <span>Warehouse occupancy</span>
            <span className="font-mono tabular-nums">{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full ${rawUsed > cap ? 'bg-[#E5655C]' : 'bg-[#4E8AD6]'}`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
          <div className="font-mono text-[11px] text-[#A8A196] tabular-nums">
            {rawUsed.toLocaleString()} / {cap.toLocaleString()} units
          </div>
        </div>
      </div>
    );
  }

  if (panel === 'demand') {
    const fh = gameState.sales.forecastHistory.slice(-5);
    return (
      <div className="space-y-3 text-xs">
        <div className="p-3 rounded-lg bg-white/5 space-y-1">
          <div className="text-[#A8A196]">Active terms (R{gameState.currentTurn})</div>
          <div className="font-mono text-sm text-[#F4F1EA] tabular-nums">
            Forecast {gameState.sales.currentForecast.toLocaleString()} u · ₺{gameState.sales.currentPrice}
          </div>
          <div className="text-[#D8D1C4]">
            SLA: {gameState.sales.currentSlaTier === 'priority' ? 'Priority 97%' : 'Standard 92%'}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-[#A8A196] font-medium">Forecast vs Actual</div>
          {fh.length === 0 ? (
            <p className="text-[#A8A196]">No resolved rounds yet.</p>
          ) : (
            fh.map((h) => (
              <div key={h.turn} className="flex justify-between font-mono tabular-nums text-[#D8D1C4]">
                <span>R{h.turn}</span>
                <span>
                  {h.forecast} / {h.actualDemand} ({formatPct(h.accuracy)})
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (panel === 'production') {
    const exec = gameState.production.currentExecution;
    return (
      <div className="space-y-3 text-xs">
        <div className="p-3 rounded-lg bg-white/5 space-y-1">
          <div className="text-[#A8A196]">Plant capacity</div>
          <div className="font-mono text-base text-[#F4F1EA] tabular-nums">
            {gameState.capacity.base.toLocaleString()} u regular
          </div>
          <div className="text-[#D8D1C4] font-mono tabular-nums">
            +{Math.round(gameState.capacity.base * gameState.capacity.overtimeRatio)} u overtime band
          </div>
        </div>
        {exec && (
          <div className="space-y-1.5">
            <div className="text-[#A8A196] font-medium">Round {exec.targetTurn} shift output</div>
            <div className="flex justify-between font-mono tabular-nums text-[#D8D1C4]">
              <span>Good output</span>
              <span>{exec.actualProduction.toLocaleString()} u</span>
            </div>
            <div className="flex justify-between font-mono tabular-nums text-[#D8D1C4]">
              <span>Scrap</span>
              <span>
                {exec.scrap.toLocaleString()} u ({formatPct(exec.scrapRate, 1)})
              </span>
            </div>
            <div className="flex justify-between font-mono tabular-nums text-[#D8D1C4]">
              <span>Shift OEE</span>
              <span>{formatPct(exec.oee)}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (panel === 'pipeline') {
    const pending = gameState.purchasing.pendingOrders;
    return (
      <div className="space-y-2.5 text-xs">
        <div className="text-[#A8A196] font-medium">
          In-transit shipments ({pending.length})
        </div>
        {pending.length === 0 ? (
          <p className="text-[#A8A196]">No pending supplier shipments.</p>
        ) : (
          pending.map((o) => (
            <div key={o.id} className="p-2.5 rounded-lg bg-white/5 space-y-0.5">
              <div className="flex justify-between font-medium text-[#F4F1EA]">
                <span>{o.supplierName}</span>
                <span className="font-mono text-[#6FA7EC]">Arrives R{o.arrivalTurn}</span>
              </div>
              <div className="font-mono text-[#D8D1C4] tabular-nums">
                {o.boxes > 0 ? `${o.boxes.toLocaleString()} boxes ` : ''}
                {o.labels > 0 ? `${o.labels.toLocaleString()} labels` : ''}
                {o.expedited ? ' · Expedited' : ''}
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  if (panel === 'logistics') {
    const hist = gameState.logistics.history.slice(-5);
    return (
      <div className="space-y-3 text-xs">
        <div className="p-3 rounded-lg bg-white/5">
          <div className="text-[#A8A196]">Owned fleet ({gameState.logistics.ownedFleet.length})</div>
          <div className="mt-1 space-y-1 text-[#D8D1C4]">
            {gameState.logistics.ownedFleet.map((t) => (
              <div key={t.id} className="flex justify-between font-mono">
                <span>{t.label}</span>
                <span className="text-[#A8A196]">{t.type}</span>
              </div>
            ))}
          </div>
        </div>
        {hist.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[#A8A196] font-medium">Recent dispatches</div>
            {hist.map((h) => (
              <div key={h.turn} className="flex justify-between font-mono tabular-nums text-[#D8D1C4]">
                <span>R{h.turn}</span>
                <span>
                  {h.totalDelivered}u · {formatTL(h.totalCost)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (panel === 'crises') {
    const log = gameState.crisisLog.slice(-6).reverse();
    return (
      <div className="space-y-2 text-xs">
        <div className="text-[#A8A196] font-medium">
          Disruption log ({gameState.crisisLog.length})
        </div>
        {log.length === 0 ? (
          <p className="text-[#A8A196]">No operational disruptions recorded.</p>
        ) : (
          log.map((c, idx) => (
            <div key={`${c.turn}-${idx}`} className="p-2.5 rounded-lg bg-[#C23B32]/15 border border-[#C23B32]/30">
              <div className="font-medium text-[#F8B4AE]">
                R{c.turn} · {c.crisis.name}
              </div>
              <div className="text-[#D8D1C4] mt-0.5">{c.crisis.effect}</div>
            </div>
          ))
        )}
      </div>
    );
  }

  // Board investments — dynamic schedule scaled strictly to gameState.totalTurns!
  const voteRounds: number[] = [];
  for (let t = 1; t < gameState.totalTurns; t++) {
    if (isInvestmentVoteTurn(t, gameState.totalTurns)) voteRounds.push(t);
  }
  const activeInv = gameState.investment.activeInvestment;
  return (
    <div className="space-y-3 text-xs">
      <div className="p-3 rounded-lg bg-white/5 space-y-1">
        <div className="text-[#A8A196]">Active board investment</div>
        {activeInv ? (
          <>
            <div className="font-medium text-[#F4F1EA]">{activeInv.name}</div>
            <div className="text-[#4CC38A] font-mono tabular-nums">
              Active R{activeInv.startTurn}–R{activeInv.endTurn - 1}
            </div>
          </>
        ) : (
          <div className="text-[#D8D1C4]">None active</div>
        )}
      </div>
      <div className="text-[#A8A196]">
        Scheduled vote rounds ({gameState.totalTurns}R):{' '}
        <span className="font-mono text-[#F4F1EA]">
          {voteRounds.length ? voteRounds.map((r) => `R${r}`).join(', ') : 'None'}
        </span>
      </div>
    </div>
  );
}

export function TelemetryDrawer({
  gameState,
  expanded,
  onToggleExpanded,
}: {
  gameState: PublicGameState;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const [activePanel, setActivePanel] = useState<PanelId>('finance');
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const el = mobileDialogRef.current;
    if (!el) return;
    if (mobileOpen && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!mobileOpen && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [mobileOpen]);

  const activeMeta = PANELS.find((p) => p.id === activePanel) ?? PANELS[0];

  return (
    <>
      {/* Mobile floating trigger button (fixes hidden md:flex omission!) */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open company telemetry drawer"
        aria-expanded={mobileOpen}
        className="md:hidden fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#1C1B18] text-[#F4F1EA] shadow-lg text-xs font-medium"
      >
        <Menu className="w-4 h-4" />
        <span>Telemetry</span>
      </button>

      {/* Mobile native <dialog> drawer */}
      <dialog
        ref={mobileDialogRef}
        className="telemetry-drawer-dialog md:hidden"
        aria-label="Company telemetry drawer"
        onCancel={() => setMobileOpen(false)}
        onPointerDown={(e) => {
          const rect = mobileDialogRef.current?.getBoundingClientRect();
          if (rect && e.clientX > rect.right) setMobileOpen(false);
        }}
      >
        <div className="h-full flex flex-col">
          <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
            <span className="font-display text-sm font-medium text-[#F4F1EA]">
              Company telemetry · R{gameState.currentTurn}
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close telemetry drawer"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#D8D1C4] hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="px-3 py-2 border-b border-white/10 flex gap-1.5 overflow-x-auto">
            {PANELS.map((p) => {
              const IconComp = p.icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePanel(p.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs ${
                    activePanel === p.id
                      ? 'bg-[#C84B24] text-white'
                      : 'bg-white/5 text-[#D8D1C4]'
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
          <div className="p-4 overflow-y-auto flex-1">
            <TelemetryContent panel={activePanel} gameState={gameState} />
          </div>
        </div>
      </dialog>

      {/* Desktop persistent charcoal telemetry rail + slide panel */}
      <aside
        aria-label="Company telemetry"
        className={`hidden md:flex fixed top-0 left-0 bottom-0 z-30 bg-[#1C1B18] text-[#F4F1EA] border-r border-white/10 transition-[width] duration-200 ${
          expanded ? 'w-80' : 'w-14'
        }`}
      >
        <div className="w-14 shrink-0 flex flex-col items-center py-3 border-r border-white/10">
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-label={expanded ? 'Collapse telemetry panel' : 'Expand telemetry panel'}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#D8D1C4] hover:bg-white/10 transition-colors mb-3"
          >
            {expanded ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          <nav className="flex-1 flex flex-col items-center gap-1.5" aria-label="Telemetry panels">
            {PANELS.map((p) => {
              const IconComp = p.icon;
              const isSelected = expanded && activePanel === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePanel(p.id);
                    if (!expanded) onToggleExpanded();
                  }}
                  aria-label={p.label}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                    isSelected
                      ? 'bg-[#C84B24] text-white'
                      : 'text-[#A8A196] hover:bg-white/10 hover:text-[#F4F1EA]'
                  }`}
                >
                  <IconComp className="w-4 h-4" />
                </button>
              );
            })}
          </nav>

          <span className="font-mono text-[11px] text-[#A8A196] tabular-nums">
            R{gameState.currentTurn}
          </span>
        </div>

        {expanded && (
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-4 py-3.5 border-b border-white/10">
              <div className="font-display text-sm font-medium text-[#F4F1EA]">
                {activeMeta.label}
              </div>
              <div className="text-[11px] text-[#A8A196] font-mono">
                Round {gameState.currentTurn} / {gameState.totalTurns}
              </div>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              <TelemetryContent panel={activePanel} gameState={gameState} />
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
