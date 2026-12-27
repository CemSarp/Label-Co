import { ArrowRight, TrendingDown, TrendingUp } from 'lucide-react';
import type { PublicGameState, RoundResults } from '../../engine';
import { formatPct, formatSignedTL, formatTL } from '../../components/ui/BrandMark';

interface RoundSummaryScreenProps {
  results: RoundResults;
  gameState: PublicGameState;
  nextActionLabel: string;
  onContinue: () => void;
}

export function RoundSummaryScreen({
  results,
  gameState,
  nextActionLabel,
  onContinue,
}: RoundSummaryScreenProps) {
  const f = results.financials;
  const positive = f.roundProfitLoss >= 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-enter">
      <header className="surface-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="stamp-badge text-xs px-2.5 py-1 rounded bg-[#1C1B18] text-[#FDFBF7]">
            Round {results.turn} / {gameState.totalTurns} closed
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#1C1B18] mt-2">
            Executive Round Closing Ledger
          </h1>
          <p className="text-sm text-[#57524A] mt-0.5">
            {results.sales.unitsSold.toLocaleString()} / {results.sales.actualDemand.toLocaleString()} units fulfilled
            ({formatPct(results.sales.serviceLevel, 1)} service level) · Forecast accuracy {formatPct(results.sales.forecastAccuracy, 1)}
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs text-[#7A746A]">Round net profit / loss</div>
          <div
            className={`font-mono text-2xl sm:text-3xl font-semibold tabular-nums ${
              positive ? 'text-[#1E7E4E]' : 'text-[#C23B32]'
            }`}
          >
            {formatSignedTL(f.roundProfitLoss)}
          </div>
          <div className="font-mono text-xs text-[#57524A] tabular-nums">
            Liquid cash: {formatTL(f.cash)} · Equity: {formatTL(f.totalEquity)}
          </div>
        </div>
      </header>

      {/* Causal Root-Cause Attribution (beats The Fresh Connection's opaque debriefs!) */}
      {results.causalInsights.length > 0 && (
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-medium text-[#1C1B18]">
            Causal P&amp;L attribution — What drove this round
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {results.causalInsights.map((item, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3.5 border flex items-start gap-3 ${
                  item.direction === 'positive'
                    ? 'bg-[#E6F4F1]/60 border-[#1F7A6B]/20'
                    : 'bg-[#FCEAE8]/70 border-[#C23B32]/20'
                }`}
              >
                {item.direction === 'positive' ? (
                  <TrendingUp className="w-4 h-4 text-[#1E7E4E] shrink-0 mt-0.5" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-[#C23B32] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#1C1B18]">{item.headline}</span>
                    {item.impactAmount !== 0 && (
                      <span
                        className={`font-mono text-xs font-medium tabular-nums ${
                          item.impactAmount > 0 ? 'text-[#1E7E4E]' : 'text-[#C23B32]'
                        }`}
                      >
                        {formatSignedTL(item.impactAmount)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#57524A] leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4 Department Scorecards */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#1F7A6B] font-medium">Sales &amp; Demand</div>
          <div className="font-mono text-lg font-medium tabular-nums">
            {formatPct(results.sales.forecastAccuracy)} acc
          </div>
          <div className="text-xs text-[#57524A] tabular-nums">
            Actual {results.sales.actualDemand} vs Fcst {results.sales.forecast} · ₺{results.sales.unitPrice.toFixed(2)}/u
          </div>
        </div>
        <div className="surface-card rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#B86B11] font-medium">Production &amp; Ops</div>
          <div className="font-mono text-lg font-medium tabular-nums">
            {results.production.actualProduction.toLocaleString()} u
          </div>
          <div className="text-xs text-[#57524A] tabular-nums">
            OEE {formatPct(results.production.oee)} · {results.production.scrap} scrap · {results.production.overtimeUnits} OT
          </div>
        </div>
        <div className="surface-card rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#265C9B] font-medium">Purchasing &amp; Stock</div>
          <div className="font-mono text-lg font-medium tabular-nums">
            {formatTL(results.purchasing.totalCost)}
          </div>
          <div className="text-xs text-[#57524A] tabular-nums">
            Ordered {results.purchasing.boxesOrdered}b / {results.purchasing.labelsOrdered}l · End {results.purchasing.endingBoxes}b / {results.purchasing.endingLabels}l
          </div>
        </div>
        <div className="surface-card rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#C84B24] font-medium">Logistics &amp; Fleet</div>
          <div className="font-mono text-lg font-medium tabular-nums">
            {formatPct(results.logistics.efficiency)} eff
          </div>
          <div className="text-xs text-[#57524A] tabular-nums">
            {results.logistics.routeDistance.toLocaleString()} km · {results.logistics.outsourcedDelivered}u 3PL
          </div>
        </div>
      </section>

      {/* Reconciling P&L Table */}
      <section className="surface-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-medium text-[#1C1B18]">
            Financial closing statement
          </h2>
          {results.bullwhipRatio !== null && (
            <span className="stamp-badge text-xs px-2.5 py-1 rounded bg-[#EBE5D9] text-[#57524A]">
              Bullwhip ratio: {results.bullwhipRatio.toFixed(2)}x
            </span>
          )}
        </div>

        <div className="divide-y divide-[#1C1B18]/8 text-sm">
          <div className="py-2 flex justify-between">
            <span className="text-[#57524A]">
              Sales revenue ({results.sales.unitsSold.toLocaleString()} units @ ₺{results.sales.unitPrice.toFixed(2)})
            </span>
            <span className="font-mono font-medium text-[#1E7E4E] tabular-nums">
              +{formatTL(f.revenue)}
            </span>
          </div>
          {f.salvageValue > 0 && (
            <div className="py-2 flex justify-between">
              <span className="text-[#57524A]">Final-round ending inventory salvage credit</span>
              <span className="font-mono font-medium text-[#1E7E4E] tabular-nums">
                +{formatTL(f.salvageValue)}
              </span>
            </div>
          )}
          {[
            ['Production (conversion, OT, TPM, SPC, FG holding, CapEx)', f.productionCost],
            ['Purchasing (orders, QA audit, expedite, storage, upgrades)', f.purchasingCost],
            ['Logistics (private fleet, 3PL spot outsourcing, truck CapEx)', f.logisticsCost],
            ['Sales promotional campaign', f.salesPromoCost],
            ['Fixed plant & fleet overhead', f.fixedOverhead],
            ['Forecast planning variance (>5% error)', f.forecastVarianceFee],
            ['Unfulfilled demand / SLA breach penalty', f.lostSalesPenalty],
            ['Working-capital overdraft interest (4%)', f.overdraftInterest],
          ].map(([label, val]) => (
            <div key={String(label)} className="py-2 flex justify-between">
              <span className="text-[#57524A]">{label}</span>
              <span className="font-mono tabular-nums text-[#C23B32]">
                -{formatTL(Number(val))}
              </span>
            </div>
          ))}
          <div className="pt-3 flex justify-between text-base font-medium">
            <span className="text-[#1C1B18]">Round net profit / loss</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                positive ? 'text-[#1E7E4E]' : 'text-[#C23B32]'
              }`}
            >
              {formatSignedTL(f.roundProfitLoss)}
            </span>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] transition-colors"
        >
          <span>{nextActionLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
