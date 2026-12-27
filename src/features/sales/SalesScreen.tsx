import { lazy, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, SlidersHorizontal } from 'lucide-react';
import {
  GAME_CONFIG,
  backtestForecastModels,
  getAvailableCapacity,
  projectCommercialOutcome,
  type ForecastMethod,
  type PromoTierId,
  type PublicGameState,
  type RoleDraftSignal,
  type RoleId,
  type SalesDecisionInput,
  type SlaTierId,
} from '../../engine';
import { formatPct, formatTL } from '../../components/ui/BrandMark';
import { ModuleHeader } from '../../components/ui/ModuleHeader';
import { Scene3DShell } from '../../components/ui/Scene3DShell';

const DemandStage3D = lazy(() => import('./DemandStage3D'));

interface SalesScreenProps {
  gameState: PublicGameState;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
  isLocked: boolean;
  busy: boolean;
  onDraftChange: (signal: Omit<RoleDraftSignal, 'role' | 'updatedAt'>) => void;
  onLockDecision: (decision: SalesDecisionInput) => void;
  onUnlock: () => void;
  onBack: () => void;
}

export function SalesScreen({
  gameState,
  drafts,
  isLocked,
  busy,
  onDraftChange,
  onLockDecision,
  onUnlock,
  onBack,
}: SalesScreenProps) {
  const advisorEnabled = gameState.settings.advisorMode === 'guided';
  const [method, setMethod] = useState<ForecastMethod>('holt_trend');
  const [maWindow, setMaWindow] = useState(3);
  const [sesAlpha, setSesAlpha] = useState(0.35);
  const [holtAlpha, setHoltAlpha] = useState(0.35);
  const [holtBeta, setHoltBeta] = useState(0.25);

  const [unitPrice, setUnitPrice] = useState<number>(gameState.sales.currentPrice || 59);
  const [promoTier, setPromoTier] = useState<PromoTierId>('none');
  const [slaTier, setSlaTier] = useState<SlaTierId>(gameState.sales.currentSlaTier || 'standard');

  const diagnostics = useMemo(
    () =>
      backtestForecastModels(gameState.sales.demandHistory, {
        maWindow,
        sesAlpha,
        holtAlpha,
        holtBeta,
      }),
    [gameState.sales.demandHistory, maWindow, sesAlpha, holtAlpha, holtBeta]
  );

  const [forecast, setForecast] = useState<number>(() => diagnostics.holt_trend.nextEstimate);

  const commercial = useMemo(
    () =>
      projectCommercialOutcome(
        gameState,
        {
          forecast,
          forecastMethod: method,
          maWindow,
          sesAlpha,
          holtAlpha,
          holtBeta,
          unitPrice,
          promoTier,
          slaTier,
        },
        gameState.upcomingEvent
      ),
    [gameState, forecast, method, maWindow, sesAlpha, holtAlpha, holtBeta, unitPrice, promoTier, slaTier]
  );

  const nextCap = useMemo(
    () => getAvailableCapacity(gameState, gameState.currentTurn + 1),
    [gameState]
  );

  useEffect(() => {
    onDraftChange({ forecast, unitPrice, promoTier, slaTier });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecast, unitPrice, promoTier, slaTier]);

  const activeDiag =
    method === 'moving_average'
      ? diagnostics.moving_average
      : method === 'exponential_smoothing'
      ? diagnostics.exponential_smoothing
      : diagnostics.holt_trend;

  // Shared-coordinate 2D SVG Forecast Chart (fixes v1 Y-axis misalignment!)
  const recentHistory = gameState.sales.demandHistory.slice(-7);
  const chartW = 640;
  const chartH = 220;
  const pad = { l: 48, r: 22, t: 20, b: 34 };
  const allVals = [
    ...recentHistory.map((h) => h.demand),
    forecast,
    commercial.bandHigh,
    commercial.bandLow,
    activeDiag.nextEstimate,
  ];
  const yMin = Math.max(0, Math.floor((Math.min(...allVals) * 0.86) / 100) * 100);
  const yMax = Math.ceil((Math.max(...allVals) * 1.1) / 100) * 100;
  const ySpan = Math.max(200, yMax - yMin);
  const totalSlots = recentHistory.length + 1;
  const slotX = (i: number) =>
    pad.l + ((i + 0.5) / totalSlots) * (chartW - pad.l - pad.r);
  const valY = (v: number) => chartH - pad.b - ((v - yMin) / ySpan) * (chartH - pad.t - pad.b);

  const render2DForecastSvg = () => (
    <div className="p-4 h-full flex flex-col justify-center bg-[#FDFBF7]">
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="w-full h-auto max-h-[280px]"
        role="img"
        aria-label="Demand trajectory and forecasting comparison chart"
      >
        {[yMin, Math.round((yMin + yMax) / 2), yMax].map((tick) => (
          <g key={tick}>
            <line
              x1={pad.l}
              y1={valY(tick)}
              x2={chartW - pad.r}
              y2={valY(tick)}
              stroke="rgba(28,27,24,0.10)"
              strokeDasharray="3 3"
            />
            <text
              x={pad.l - 8}
              y={valY(tick) + 4}
              textAnchor="end"
              className="fill-[#7A746A] text-[10px] font-mono"
            >
              {tick}
            </text>
          </g>
        ))}

        {/* Shaded volatility confidence band on next round */}
        <rect
          x={slotX(recentHistory.length) - 24}
          y={valY(commercial.bandHigh)}
          width={48}
          height={Math.max(4, valY(commercial.bandLow) - valY(commercial.bandHigh))}
          rx={4}
          fill="rgba(31,122,107,0.14)"
        />

        {/* Historical bars */}
        {recentHistory.map((h, i) => {
          const x = slotX(i);
          const top = valY(h.demand);
          const barH = Math.max(2, chartH - pad.b - top);
          return (
            <g key={h.turn}>
              <rect x={x - 16} y={top} width={32} height={barH} rx={4} fill="#D5CEC0" />
              <text
                x={x}
                y={top - 5}
                textAnchor="middle"
                className="fill-[#57524A] text-[10px] font-mono"
              >
                {h.demand}
              </text>
              <text
                x={x}
                y={chartH - 12}
                textAnchor="middle"
                className="fill-[#7A746A] text-[10px] font-mono"
              >
                {h.turn <= 0 ? `H${h.turn}` : `R${h.turn}`}
              </text>
            </g>
          );
        })}

        {/* Next round committed forecast bar */}
        <g>
          <rect
            x={slotX(recentHistory.length) - 16}
            y={valY(forecast)}
            width={32}
            height={Math.max(2, chartH - pad.b - valY(forecast))}
            rx={4}
            fill="#C84B24"
          />
          <text
            x={slotX(recentHistory.length)}
            y={valY(forecast) - 6}
            textAnchor="middle"
            className="fill-[#C84B24] text-[11px] font-mono font-semibold"
          >
            {forecast}
          </text>
          <text
            x={slotX(recentHistory.length)}
            y={chartH - 12}
            textAnchor="middle"
            className="fill-[#1C1B18] text-[10px] font-mono font-semibold"
          >
            R{gameState.currentTurn + 1} Plan
          </text>
        </g>
      </svg>
    </div>
  );

  const handleSubmit = () => {
    onLockDecision({
      forecast,
      forecastMethod: method,
      maWindow,
      sesAlpha,
      holtAlpha,
      holtBeta,
      unitPrice,
      promoTier,
      slaTier,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-enter">
      <ModuleHeader
        role="sales"
        currentTurn={gameState.currentTurn}
        totalTurns={gameState.totalTurns}
        subtitle={`Plan Round ${gameState.currentTurn + 1} demand forecast, unit pricing elasticity, promo spend, and B2B SLA`}
        isLocked={isLocked}
        onUnlock={onUnlock}
        onBack={onBack}
        rightMeta={
          drafts.production?.mpsQuantity !== undefined ? (
            <span className="stamp-badge text-xs px-2.5 py-1.5 rounded-lg bg-[#FDF3E3] text-[#B86B11]">
              Prod draft MPS: {drafts.production.mpsQuantity.toLocaleString()}u
            </span>
          ) : null
        }
      />

      {/* Interactive 3D Regional Demand & Elasticity Stage + 2D Toggle */}
      <Scene3DShell
        title="3D Regional Demand & Capacity Equilibrium Stage"
        subtitle="Drag to orbit · Click any region · Adjust price & promo below to see real-time demand vs. plant capacity"
        render3D={({ paused }) => (
          <DemandStage3D
            expectedDemand={commercial.expectedMarketDemand}
            forecast={forecast}
            plantCapacity={nextCap.totalCapacity}
            variability={commercial.effectiveVariability}
            unitPrice={commercial.effectiveUnitPrice}
            paused={paused}
          />
        )}
        render2DFallback={render2DForecastSvg}
      />

      {/* Always-visible 2D SVG Trajectory + 4 Balanced Decisions Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Decision 1 (Forecasting Diagnostics + Chart) & Decision 2 (Price Elasticity) */}
        <div className="lg:col-span-7 space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  1. Forecasting workbench (Round {gameState.currentTurn + 1})
                </h2>
                <p className="text-xs text-[#7A746A]">
                  Compare MA, SES, and Holt&apos;s Linear Trend backtest errors before committing your forecast
                </p>
              </div>
              <span className="stamp-badge text-xs text-[#57524A]">
                Variance fee: ₺2/u beyond ±5%
              </span>
            </div>

            {render2DForecastSvg()}

            {/* Backtest diagnostics table */}
            <div className="responsive-table-wrap rounded-xl border border-[#1C1B18]/10">
              <table className="text-left text-xs">
                <thead className="bg-[#F4F1EA] text-[#57524A]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Model</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">MAPE</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">MAD</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Bias (TS)</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Next est.</th>
                    {advisorEnabled && <th scope="col" className="px-3 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1B18]/8 bg-white">
                  {(['moving_average', 'exponential_smoothing', 'holt_trend'] as const).map((m) => {
                    const row = diagnostics[m];
                    const selected = method === m;
                    return (
                      <tr key={m} className={selected ? 'bg-[#E6F4F1]/45' : ''}>
                        <th scope="row" className="px-3 py-2 font-medium text-[#1C1B18]">
                          <button
                            type="button"
                            onClick={() => setMethod(m)}
                            className="text-left hover:underline"
                          >
                            {row.label}
                          </button>
                        </th>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatPct(row.mape, 1)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{row.mad}u</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {row.trackingSignal > 0 ? `+${row.trackingSignal}` : row.trackingSignal}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                          {advisorEnabled ? `${row.nextEstimate}u` : 'Hidden'}
                        </td>
                        {advisorEnabled && (
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => {
                                setMethod(m);
                                // Adjust model base estimate by player's chosen price/promo/event multipliers
                                const adjusted = Math.round(
                                  row.nextEstimate *
                                    commercial.priceMultiplier *
                                    commercial.promoMultiplier *
                                    commercial.postPromoDipMultiplier *
                                    (gameState.upcomingEvent?.effects.demandMultiplier ?? 1)
                                );
                                setForecast(adjusted);
                              }}
                              className="px-2 py-1 rounded bg-[#1F7A6B] text-white text-[11px] font-medium hover:bg-[#186054] disabled:opacity-50"
                            >
                              Apply
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Model Parameter Sliders */}
            <div className="p-3.5 rounded-xl bg-[#F4F1EA] flex flex-wrap items-center gap-4 text-xs">
              <SlidersHorizontal className="w-4 h-4 text-[#57524A] shrink-0" />
              {method === 'moving_average' && (
                <label className="flex items-center gap-2 flex-1 min-w-[180px]">
                  <span className="text-[#57524A]">Window N = {maWindow}</span>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={maWindow}
                    onChange={(e) => setMaWindow(Number(e.target.value))}
                    className="flex-1"
                  />
                </label>
              )}
              {method === 'exponential_smoothing' && (
                <label className="flex items-center gap-2 flex-1 min-w-[180px]">
                  <span className="text-[#57524A]">α = {sesAlpha.toFixed(2)}</span>
                  <input
                    type="range"
                    min={0.1}
                    max={0.9}
                    step={0.05}
                    value={sesAlpha}
                    onChange={(e) => setSesAlpha(Number(e.target.value))}
                    className="flex-1"
                  />
                </label>
              )}
              {(method === 'holt_trend' || method === 'manual') && (
                <>
                  <label className="flex items-center gap-2 flex-1 min-w-[150px]">
                    <span className="text-[#57524A]">Level α = {holtAlpha.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.9}
                      step={0.05}
                      value={holtAlpha}
                      onChange={(e) => setHoltAlpha(Number(e.target.value))}
                      className="flex-1"
                    />
                  </label>
                  <label className="flex items-center gap-2 flex-1 min-w-[150px]">
                    <span className="text-[#57524A]">Trend β = {holtBeta.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0.05}
                      max={0.8}
                      step={0.05}
                      value={holtBeta}
                      onChange={(e) => setHoltBeta(Number(e.target.value))}
                      className="flex-1"
                    />
                  </label>
                </>
              )}
            </div>
          </section>

          {/* Decision 2: Nonlinear Unit Pricing Elasticity */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  2. Unit price &amp; demand elasticity (₺{GAME_CONFIG.sales.minPrice}–₺{GAME_CONFIG.sales.maxPrice})
                </h2>
                <p className="text-xs text-[#7A746A]">
                  Q(P) = Q₀ · (P / 59)⁻¹·⁶⁵ — raise price when capacity is tight; cut price to clear surplus stock
                </p>
              </div>
              <span className="font-mono text-xl font-semibold text-[#1F7A6B] tabular-nums">
                ₺{unitPrice.toFixed(2)} / unit
              </span>
            </div>

            <input
              type="range"
              aria-label="Unit selling price"
              disabled={isLocked}
              min={GAME_CONFIG.sales.minPrice}
              max={GAME_CONFIG.sales.maxPrice}
              step={0.5}
              value={unitPrice}
              onChange={(e) => setUnitPrice(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#7A746A] tabular-nums">
              <span>₺48 (Volume push · +41% demand)</span>
              <span>₺59 (Base 1.00x)</span>
              <span>₺72 (Margin defend · -28% demand)</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">Elasticity multiplier</div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {commercial.priceMultiplier.toFixed(2)}x
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">Expected demand</div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {advisorEnabled ? `${commercial.expectedMarketDemand.toLocaleString()} u` : 'Estimate manually'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">Plant max cap (R{gameState.currentTurn + 1})</div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {nextCap.totalCapacity.toLocaleString()} u
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 cols: Decision 3 (Promotions), Decision 4 (SLA Contract) & Lock Panel */}
        <div className="lg:col-span-5 space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-medium text-[#1C1B18]">
              3. Promotional demand shaping
            </h2>
            <div className="space-y-2">
              {Object.values(GAME_CONFIG.sales.promoTiers).map((tier) => {
                const active = promoTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setPromoTier(tier.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'border-[#1F7A6B] bg-[#E6F4F1]/50'
                        : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#1C1B18]">{tier.label}</span>
                      <span className="font-mono text-xs text-[#57524A] tabular-nums">
                        {formatTL(tier.cost)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#57524A] mt-1">{tier.description}</p>
                  </button>
                );
              })}
            </div>
            {commercial.hasConsecutivePromoDip && (
              <div className="p-2.5 rounded-lg bg-[#FDF3E3] border border-[#B4690E]/25 flex items-start gap-2 text-xs text-[#8A510B]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Consecutive promotion hangover: running promos back-to-back triggers a -3% post-promo demand dip.
                </span>
              </div>
            )}
          </section>

          <section className="surface-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-medium text-[#1C1B18]">
              4. Customer B2B SLA contract tier
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {Object.values(GAME_CONFIG.sales.slaTiers).map((tier) => {
                const active = slaTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setSlaTier(tier.id)}
                    className={`text-left p-3 rounded-xl border transition-colors ${
                      active
                        ? 'border-[#1F7A6B] bg-[#E6F4F1]/50'
                        : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#1C1B18]">{tier.label}</div>
                    <p className="text-[11px] text-[#57524A] mt-1 leading-relaxed">{tier.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Commit Card */}
          <section className="surface-card rounded-2xl p-5 space-y-4 border-[#1F7A6B]/30">
            <div>
              <label
                htmlFor="sales-forecast-input"
                className="block text-xs font-medium text-[#57524A] mb-1.5"
              >
                Committed Round {gameState.currentTurn + 1} demand forecast (units)
              </label>
              <input
                id="sales-forecast-input"
                type="number"
                min={200}
                max={10000}
                disabled={isLocked}
                value={forecast}
                onChange={(e) => {
                  setMethod('manual');
                  setForecast(Math.max(200, Math.round(Number(e.target.value) || 0)));
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1C1B18]/18 bg-white font-mono text-lg font-semibold tabular-nums"
              />
              {advisorEnabled && (
                <div className="mt-1.5 text-[11px] font-mono text-[#7A746A] tabular-nums">
                  Expected ±{Math.round(commercial.effectiveVariability * 100)}% band:{' '}
                  {commercial.bandLow.toLocaleString()} – {commercial.bandHigh.toLocaleString()} u
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#57524A]">Projected gross revenue</span>
                <span className="font-mono font-semibold text-[#1E7E4E] tabular-nums">
                  {formatTL(commercial.projectedRevenue)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">Effective selling price (if SLA met)</span>
                <span className="font-mono tabular-nums">₺{commercial.effectiveUnitPrice.toFixed(2)}/u</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">Promo outlay (next round)</span>
                <span className="font-mono tabular-nums">{formatTL(commercial.promoCost)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={isLocked || busy}
              onClick={handleSubmit}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-55 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>
                {isLocked
                  ? `Round ${gameState.currentTurn + 1} Sales Plan Locked`
                  : busy
                  ? 'Locking plan...'
                  : `Lock Round ${gameState.currentTurn + 1} Commercial Plan`}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
