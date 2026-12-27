import { ArrowRight, Activity, Factory, Package, Truck, Warehouse } from 'lucide-react';
import type { PublicGameState, RoleDraftSignal, RoleId } from '../../engine';
import { ConceptHint } from './ConceptHint';

interface SopFlowStripProps {
  gameState: PublicGameState;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
}

// Signature Live End-to-End S&OP Material Flow Strip
// Connects Suppliers -> Raw Warehouse -> Packaging Plant -> Anatolian Fleet
export function SopFlowStrip({ gameState, drafts }: SopFlowStripProps) {
  const incomingBoxes = gameState.purchasing.pendingOrders.reduce((s, o) => s + o.boxes, 0);
  const incomingLabels = gameState.purchasing.pendingOrders.reduce((s, o) => s + o.labels, 0);
  const rawTotal = gameState.inventory.boxes + gameState.inventory.labels;
  const whRatio = gameState.purchasing.warehouseCapacity > 0
    ? rawTotal / gameState.purchasing.warehouseCapacity
    : 0;
  const whOverflow = rawTotal > gameState.purchasing.warehouseCapacity;

  const activeDemand = Object.values(gameState.activeDemands).reduce((s, v) => s + v, 0);
  const fgShortage = gameState.inventory.finishedProducts < activeDemand;
  const bullwhip = gameState.metrics.bullwhipRatio;

  const nodes = [
    {
      label: 'Inbound pipeline',
      icon: Package,
      accent: '#265C9B',
      primary: `${(incomingBoxes + incomingLabels).toLocaleString()} u`,
      sub: drafts.purchasing?.plannedBoxes !== undefined
        ? `Draft +${((drafts.purchasing.plannedBoxes || 0) + (drafts.purchasing.plannedLabels || 0)).toLocaleString()} u`
        : `${gameState.purchasing.pendingOrders.length} active POs`,
      alert: false,
    },
    {
      label: 'Raw warehouse',
      icon: Warehouse,
      accent: whOverflow ? '#C23B32' : '#265C9B',
      primary: `${gameState.inventory.boxes.toLocaleString()} / ${gameState.inventory.labels.toLocaleString()}`,
      sub: `${Math.round(whRatio * 100)}% of ${gameState.purchasing.warehouseCapacity.toLocaleString()} cap`,
      alert: whOverflow,
    },
    {
      label: 'Plant floor',
      icon: Factory,
      accent: '#B86B11',
      primary: `${gameState.capacity.base.toLocaleString()} u/R`,
      sub: drafts.production?.mpsQuantity !== undefined
        ? `Draft MPS ${drafts.production.mpsQuantity.toLocaleString()} u`
        : `Shift output ${(gameState.production.currentExecution?.actualProduction ?? 0).toLocaleString()} u`,
      alert: Boolean(gameState.production.currentExecution?.crisis),
    },
    {
      label: 'Dispatch & market',
      icon: Truck,
      accent: fgShortage ? '#C23B32' : '#C84B24',
      primary: `${gameState.inventory.finishedProducts.toLocaleString()} FG`,
      sub: `Orders ${activeDemand.toLocaleString()} u`,
      alert: fgShortage,
    },
  ];

  return (
    <div className="surface-card rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="grid grid-cols-2 lg:flex lg:items-center gap-2 lg:gap-3 flex-1">
        {nodes.map((node, idx) => {
          const IconComp = node.icon;
          return (
            <div key={node.label} className="flex items-center gap-2 min-w-0">
              <div
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border flex-1 min-w-0 ${
                  node.alert
                    ? 'bg-[#FCEAE8] border-[#C23B32]/30'
                    : 'bg-[#F4F1EA]/70 border-[#1C1B18]/8'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 text-white"
                  style={{ backgroundColor: node.accent }}
                >
                  <IconComp className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] text-[#7A746A] truncate">{node.label}</div>
                  <div className="font-mono text-xs font-medium text-[#1C1B18] tabular-nums truncate">
                    {node.primary}
                  </div>
                  <div className="text-[11px] text-[#57524A] tabular-nums truncate">{node.sub}</div>
                </div>
              </div>
              {idx < nodes.length - 1 && (
                <ArrowRight className="hidden lg:block w-3.5 h-3.5 text-[#7A746A] shrink-0" />
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2.5 lg:border-l lg:border-[#1C1B18]/10 lg:pl-4 shrink-0">
        <Activity className="w-4 h-4 text-[#57524A]" />
        <div>
          <div className="text-[11px] text-[#7A746A] flex items-center gap-0.5">
            <span>Bullwhip ratio</span>
            <ConceptHint conceptKey="bullwhip" />
          </div>
          <div className="font-mono text-xs font-medium tabular-nums text-[#1C1B18]">
            {bullwhip === null ? 'Calibrating (R3+)' : `${bullwhip.toFixed(2)}x`}
          </div>
        </div>
      </div>
    </div>
  );
}
