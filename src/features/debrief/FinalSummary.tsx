import { useState } from 'react';
import { Award, Printer, RotateCcw } from 'lucide-react';
import { evaluateTeamPerformance, type PublicGameState } from '../../engine';
import { formatPct, formatSignedTL, formatTL } from '../../components/ui/BrandMark';

interface FinalSummaryProps {
  gameState: PublicGameState;
  onRestart: () => void;
}

export function FinalSummary({ gameState, onRestart }: FinalSummaryProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const evalData = evaluateTeamPerformance(gameState);
  const nwSeries = gameState.financials.netWorthHistory;
  const orderSeries = gameState.metrics.orderSeries;
  const demandSeries = gameState.metrics.demandSeries;

  // Shared SVG geometry for Net Worth Trajectory
  const W = 680;
  const H = 230;
  const pad = { l: 64, r: 20, t: 18, b: 32 };
  const allVals = [...nwSeries.map((p) => p.netWorth), gameState.financials.startingCapital];
  const minVal = Math.min(...allVals) * 0.95;
  const maxVal = Math.max(...allVals) * 1.05;
  const span = Math.max(1000, maxVal - minVal);
  const toX = (i: number) =>
    pad.l + (nwSeries.length > 1 ? (i / (nwSeries.length - 1)) * (W - pad.l - pad.r) : 0);
  const toY = (v: number) => H - pad.b - ((v - minVal) / span) * (H - pad.t - pad.b);

  const linePath = nwSeries
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.netWorth).toFixed(1)}`)
    .join(' ');
  const baselineY = toY(gameState.financials.startingCapital);

  // Bullwhip SVG geometry
  const bwMax = Math.max(2200, ...orderSeries, ...demandSeries);
  const bwToX = (i: number) =>
    pad.l + (demandSeries.length > 1 ? (i / (demandSeries.length - 1)) * (W - pad.l - pad.r) : 0);
  const bwToY = (v: number) => H - pad.b - (v / Math.max(1, bwMax)) * (H - pad.t - pad.b);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-enter">
      {/* Executive Stamp Hero */}
      <header className="surface-card rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-2 stamp-badge text-xs px-2.5 py-1 rounded bg-[#EBE5D9] text-[#57524A]">
            <Award className="w-3.5 h-3.5 text-[#C84B24]" />
            <span>{gameState.totalTurns}-round campaign debrief</span>
          </div>
          <h1 className="font-display text-3xl font-medium text-[#1C1B18] tracking-tight">
            Executive Performance Report
          </h1>
          <p className="text-sm text-[#57524A]">{evalData.grade.desc}</p>
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right">
            <div className="text-xs text-[#7A746A]">Composite score</div>
            <div className="font-mono text-3xl font-semibold text-[#1C1B18] tabular-nums">
              {evalData.compositeScore} / 100
            </div>
            <div className="font-mono text-xs text-[#57524A] tabular-nums">
              Final net worth {formatTL(gameState.financials.netWorth)} ({formatSignedTL(evalData.netGain)})
            </div>
          </div>
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center font-display text-3xl font-semibold text-white shrink-0"
            style={{ backgroundColor: evalData.grade.color }}
          >
            {evalData.grade.letter}
          </div>
        </div>
      </header>

      {/* 5 Executive Pillars */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Net worth growth', value: `${evalData.financialScore}/100`, sub: formatSignedTL(evalData.netGain) },
          { label: 'Service level', value: formatPct(evalData.serviceLevel, 1), sub: 'Customer fill rate' },
          { label: 'Forecast accuracy', value: formatPct(evalData.avgForecastAccuracy, 1), sub: '1 − MAPE avg' },
          { label: 'Plant OEE / Fleet', value: formatPct((evalData.avgOee + evalData.avgLogisticsEff) / 2, 1), sub: `OEE ${formatPct(evalData.avgOee)} · VRP ${formatPct(evalData.avgLogisticsEff)}` },
          { label: 'Bullwhip index', value: evalData.bullwhipRatio === null ? '—' : `${evalData.bullwhipRatio.toFixed(2)}x`, sub: `${evalData.bullwhipScore}/100 stability` },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card rounded-xl p-4 space-y-1">
            <div className="text-xs text-[#7A746A]">{kpi.label}</div>
            <div className="font-mono text-xl font-semibold text-[#1C1B18] tabular-nums">{kpi.value}</div>
            <div className="text-[11px] text-[#57524A] tabular-nums">{kpi.sub}</div>
          </div>
        ))}
      </section>

      {/* Net Worth Trajectory SVG Chart */}
      <section className="surface-card rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-medium text-[#1C1B18]">
              Net worth &amp; working-capital trajectory
            </h2>
            <p className="text-xs text-[#7A746A]">
              Dashed line marks starting capital ({formatTL(gameState.financials.startingCapital)})
            </p>
          </div>
          {hoverIdx !== null && nwSeries[hoverIdx] && (
            <span className="stamp-badge text-xs px-2.5 py-1 rounded bg-[#1C1B18] text-[#FDFBF7]">
              R{nwSeries[hoverIdx].turn}: {formatTL(nwSeries[hoverIdx].netWorth)}
            </span>
          )}
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Net worth trajectory chart">
          {[minVal, (minVal + maxVal) / 2, maxVal].map((tick, idx) => (
            <g key={idx}>
              <line
                x1={pad.l}
                y1={toY(tick)}
                x2={W - pad.r}
                y2={toY(tick)}
                stroke="rgba(28,27,24,0.08)"
              />
              <text
                x={pad.l - 8}
                y={toY(tick) + 4}
                textAnchor="end"
                className="fill-[#7A746A] text-[10px] font-mono"
              >
                {formatTL(tick)}
              </text>
            </g>
          ))}
          <line
            x1={pad.l}
            y1={baselineY}
            x2={W - pad.r}
            y2={baselineY}
            stroke="#7A746A"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <path d={linePath} fill="none" stroke="#C84B24" strokeWidth="2.5" strokeLinejoin="round" />
          {nwSeries.map((pt, i) => (
            <g key={pt.turn}>
              <circle
                cx={toX(i)}
                cy={toY(pt.netWorth)}
                r={hoverIdx === i ? 5.5 : 3.5}
                fill="#C84B24"
                stroke="#FDFBF7"
                strokeWidth="1.5"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              />
              <text
                x={toX(i)}
                y={H - 10}
                textAnchor="middle"
                className="fill-[#7A746A] text-[10px] font-mono"
              >
                R{pt.turn}
              </text>
            </g>
          ))}
        </svg>
      </section>

      {/* Bullwhip Order vs Demand Chart */}
      {demandSeries.length >= 2 && (
        <section className="surface-card rounded-2xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                Bullwhip amplification — Upstream orders vs. Customer demand
              </h2>
              <p className="text-xs text-[#7A746A]">
                Teal: realized market demand · Cobalt: average raw material order batch per round
              </p>
            </div>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Bullwhip order versus demand chart">
            <path
              d={demandSeries
                .map((v, i) => `${i === 0 ? 'M' : 'L'} ${bwToX(i).toFixed(1)} ${bwToY(v).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#1F7A6B"
              strokeWidth="2.2"
            />
            <path
              d={orderSeries
                .map((v, i) => `${i === 0 ? 'M' : 'L'} ${bwToX(i).toFixed(1)} ${bwToY(v).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#265C9B"
              strokeWidth="2.2"
              strokeDasharray="6 3"
            />
            {demandSeries.map((_, i) => (
              <text
                key={i}
                x={bwToX(i)}
                y={H - 10}
                textAnchor="middle"
                className="fill-[#7A746A] text-[10px] font-mono"
              >
                R{i + 1}
              </text>
            ))}
          </svg>
        </section>
      )}

      {/* Executive Takeaways */}
      <section className="surface-card rounded-2xl p-6 space-y-3">
        <h2 className="font-display text-base font-medium text-[#1C1B18]">
          Industrial Engineering debrief takeaways
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {evalData.takeaways.map((t, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-4 border ${
                t.type === 'strength'
                  ? 'bg-[#E6F4F1]/50 border-[#1F7A6B]/20'
                  : 'bg-[#FDF3E3]/70 border-[#B4690E]/25'
              }`}
            >
              <div className="text-xs font-semibold text-[#1C1B18]">{t.title}</div>
              <p className="text-xs text-[#57524A] mt-1 leading-relaxed">{t.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="no-print flex flex-wrap justify-between gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EBE5D9] text-sm font-medium text-[#1C1B18] hover:bg-[#E0D8C8]"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save PDF report</span>
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B]"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Start new campaign</span>
        </button>
      </div>
    </div>
  );
}
