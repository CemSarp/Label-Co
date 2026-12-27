import { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronUp, RefreshCw, SlidersHorizontal } from 'lucide-react';
import {
  GAME_CONFIG,
  backtestForecastModels,
  calculateLinearTrend,
  calculatePriceElasticityMultiplier,
  getAvailableCapacity,
  getPromoSpec,
  getSlaSpec,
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
import { ConceptHint } from '../../components/ui/ConceptHint';
import { MissionBanner } from '../../components/ui/MissionBanner';
import { ModuleHeader } from '../../components/ui/ModuleHeader';
import { Scene3DShell } from '../../components/ui/Scene3DShell';

const DemandStage3D = lazy(() => import('./DemandStage3D'));
const PROMO_ORDER: PromoTierId[] = ['none', 'trade', 'campaign'];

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

// Interactive Drag-on-Curve 2D Price Elasticity & Profit Equilibrium Chart
function PriceElasticityCurve({
  gameState,
  unitPrice,
  promoTier,
  slaTier,
  plantMaxCap,
  isLocked,
  onChangePrice,
}: {
  gameState: PublicGameState;
  unitPrice: number;
  promoTier: PromoTierId;
  slaTier: SlaTierId;
  plantMaxCap: number;
  isLocked: boolean;
  onChangePrice: (price: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);

  const minP = GAME_CONFIG.sales.minPrice;
  const maxP = GAME_CONFIG.sales.maxPrice;
  const W = 540;
  const H = 175;
  const pad = { l: 48, r: 48, t: 22, b: 30 };

  const baseTrend = useMemo(
    () => calculateLinearTrend(gameState.sales.demandHistory) * (1 + GAME_CONFIG.sales.marketGrowthRate),
    [gameState.sales.demandHistory]
  );
  const promo = getPromoSpec(promoTier);
  const sla = getSlaSpec(slaTier);
  const hasConsecDip =
    promoTier !== 'none' &&
    gameState.sales.currentPromoTier !== 'none' &&
    gameState.sales.lastPromoTurn === gameState.currentTurn;
  const dipMult = hasConsecDip ? GAME_CONFIG.sales.postPromoDipMultiplier : 1;
  const eventDemandMult = gameState.upcomingEvent?.effects.demandMultiplier ?? 1;
  const eventPriceBonus = gameState.upcomingEvent?.effects.priceBonusPerUnit ?? 0;

  // Approximate unit variable cost (~₺25.50: Beta box ₺9 + label ₺4.50 + reg prod ₺12)
  const estUnitVarCost = 25.5;

  const samples = useMemo(() => {
    const pts: { p: number; demand: number; profit: number }[] = [];
    for (let p = minP; p <= maxP; p += 1) {
      const q = Math.max(
        300,
        Math.round(
          baseTrend *
            calculatePriceElasticityMultiplier(p) *
            (1 + promo.demandBoost) *
            dipMult *
            eventDemandMult
        )
      );
      const sold = Math.min(q, plantMaxCap);
      const shortage = Math.max(0, q - plantMaxCap);
      const fillRate = q > 0 ? sold / q : 1;
      const effP = p + eventPriceBonus + (fillRate >= sla.targetFillRate ? sla.priceBonusPerUnit : 0);
      const profit = Math.round(
        sold * (effP - estUnitVarCost) - shortage * sla.lostSalesPenaltyPerUnit - promo.cost
      );
      pts.push({ p, demand: q, profit });
    }
    return pts;
  }, [baseTrend, promo, sla, dipMult, eventDemandMult, eventPriceBonus, plantMaxCap, minP, maxP]);

  const maxQ = Math.max(plantMaxCap * 1.25, ...samples.map((s) => s.demand));
  const minProf = Math.min(0, ...samples.map((s) => s.profit));
  const maxProf = Math.max(20000, ...samples.map((s) => s.profit));

  const xOf = (p: number) => pad.l + ((p - minP) / (maxP - minP)) * (W - pad.l - pad.r);
  const yQ = (q: number) => H - pad.b - (q / maxQ) * (H - pad.t - pad.b);
  const yProf = (prof: number) =>
    H - pad.b - ((prof - minProf) / Math.max(1, maxProf - minProf)) * (H - pad.t - pad.b);

  const demandPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.p).toFixed(1)} ${yQ(s.demand).toFixed(1)}`)
    .join(' ');
  const profitPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.p).toFixed(1)} ${yProf(s.profit).toFixed(1)}`)
    .join(' ');

  const bestPoint = samples.reduce((best, s) => (s.profit > best.profit ? s : best), samples[0]);
  const curSample = samples.reduce(
    (closest, s) => (Math.abs(s.p - unitPrice) < Math.abs(closest.p - unitPrice) ? s : closest),
    samples[0]
  );

  const updatePriceFromClientX = (clientX: number) => {
    if (isLocked || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const ratio = Math.max(0, Math.min(1, (relX - pad.l) / (W - pad.l - pad.r)));
    const snapped = Math.round((minP + ratio * (maxP - minP)) * 2) / 2;
    onChangePrice(Math.max(minP, Math.min(maxP, snapped)));
  };

  return (
    <div className="rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/10 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-[#1C1B18]">
          Drag directly on the curve to test price vs. factory capacity
        </span>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span className="text-[#1F7A6B]">━ Demand (units)</span>
          <span className="text-[#C84B24]">━ Est. Profit (₺)</span>
          <span className="text-[#B86B11]">┅ Plant Cap ({plantMaxCap}u)</span>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full h-auto select-none ${isLocked ? 'cursor-default' : 'cursor-ew-resize'}`}
        role="img"
        aria-label="Interactive price elasticity and contribution profit equilibrium curve"
        onPointerDown={(e) => {
          if (isLocked) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updatePriceFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (dragging) updatePriceFromClientX(e.clientX);
        }}
        onPointerUp={() => setDragging(false)}
      >
        {/* Horizontal Factory Capacity Ceiling Line */}
        <line
          x1={pad.l}
          y1={yQ(plantMaxCap)}
          x2={W - pad.r}
          y2={yQ(plantMaxCap)}
          stroke="#B86B11"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <text x={pad.l + 4} y={yQ(plantMaxCap) - 4} className="fill-[#B86B11] text-[9px] font-mono">
          Max Plant Output ({plantMaxCap}u)
        </text>

        {/* Axes */}
        <line x1={pad.l} y1={H - pad.b} x2={W - pad.r} y2={H - pad.b} stroke="rgba(28,27,24,0.2)" />
        {[48, 54, 59, 65, 72].map((tick) => (
          <text
            key={tick}
            x={xOf(tick)}
            y={H - 10}
            textAnchor="middle"
            className="fill-[#7A746A] text-[10px] font-mono"
          >
            ₺{tick}
          </text>
        ))}

        {/* Demand & Profit Curves */}
        <path d={demandPath} fill="none" stroke="#1F7A6B" strokeWidth="2.4" />
        <path d={profitPath} fill="none" stroke="#C84B24" strokeWidth="2.4" />

        {/* Sweet-spot marker */}
        <circle
          cx={xOf(bestPoint.p)}
          cy={yProf(bestPoint.profit)}
          r={4}
          fill="#FDFBF7"
          stroke="#C84B24"
          strokeWidth="1.8"
        />

        {/* Draggable current price cursor */}
        <line
          x1={xOf(unitPrice)}
          y1={pad.t}
          x2={xOf(unitPrice)}
          y2={H - pad.b}
          stroke="#1C1B18"
          strokeWidth="1.4"
          strokeDasharray="3 3"
        />
        <circle cx={xOf(unitPrice)} cy={yQ(curSample.demand)} r={5.5} fill="#1F7A6B" stroke="#FDFBF7" strokeWidth="2" />
        <circle cx={xOf(unitPrice)} cy={yProf(curSample.profit)} r={6.5} fill="#C84B24" stroke="#FDFBF7" strokeWidth="2" />
        <rect
          x={Math.min(W - pad.r - 82, Math.max(pad.l, xOf(unitPrice) - 38))}
          y={2}
          width={80}
          height={16}
          rx={4}
          fill="#1C1B18"
        />
        <text
          x={Math.min(W - pad.r - 42, Math.max(pad.l + 40, xOf(unitPrice) + 2))}
          y={13}
          textAnchor="middle"
          className="fill-[#FDFBF7] text-[9px] font-mono font-semibold"
        >
          ₺{unitPrice.toFixed(1)} · {curSample.demand}u
        </text>
      </svg>
    </div>
  );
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
  const [showTuning, setShowTuning] = useState(false);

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

  // Direct 3D Dock Click Callbacks
  const handleCyclePromo = () => {
    setPromoTier((cur) => PROMO_ORDER[(PROMO_ORDER.indexOf(cur) + 1) % PROMO_ORDER.length]);
  };
  const handleToggleSla = () => {
    setSlaTier((cur) => (cur === 'priority' ? 'standard' : 'priority'));
  };

  // Shared-coordinate 2D SVG Forecast Chart
  const recentHistory = gameState.sales.demandHistory.slice(-7);
  const chartW = 640;
  const chartH = 210;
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
        className="w-full h-auto max-h-[260px]"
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

  const spillover = Math.max(0, commercial.expectedMarketDemand - nextCap.totalCapacity);
  const forecastDrift = Math.abs(forecast - commercial.expectedMarketDemand);
  const impactSentence =
    spillover > 0
      ? `Heads-up: At ₺${unitPrice.toFixed(2)}/u, expected demand (${commercial.expectedMarketDemand.toLocaleString()}u) exceeds plant max capacity (${nextCap.totalCapacity.toLocaleString()}u) by ${spillover.toLocaleString()}u (red spillover pallets). Consider raising price or keeping Standard 92% SLA.`
      : commercial.expectedMarketDemand > nextCap.regularCapacity
      ? `At ₺${unitPrice.toFixed(2)}/u, expected demand (${commercial.expectedMarketDemand.toLocaleString()}u) fits inside plant capacity using ${Math.round(commercial.expectedMarketDemand - nextCap.regularCapacity).toLocaleString()}u of factory overtime.`
      : `Sweet spot: Expected demand (${commercial.expectedMarketDemand.toLocaleString()}u) fits cleanly within Regular factory capacity (${nextCap.regularCapacity.toLocaleString()}u) — safe for Priority 97% SLA bonus!`;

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
        subtitle={`Plan Round ${gameState.currentTurn + 1}'s customer demand forecast, selling price, marketing promos, and B2B delivery contract`}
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

      <MissionBanner
        title={`Sales Mission — Price smartly for Round ${gameState.currentTurn + 1} so demand matches what the factory can actually build`}
        goal="Your forecast guides Production & Purchasing! Use the interactive 3D shipping dock below to spot red stockout spillover pallets, and click the 3D billboard or SLA seal directly."
        steps={[
          'Drag the price curve below to find the profit sweet spot (raise price if red spillover pallets appear on the 3D dock).',
          'Click the 3D Promo Billboard or 3D SLA Contract Seal (or use the cards) to shape demand and earn +₺3.50/u SLA bonuses.',
          'Pick the lowest-error forecast model (usually Holt’s Trend), apply it, and lock your Round ' + (gameState.currentTurn + 1) + ' forecast.',
        ]}
        accentColor="#1F7A6B"
      />

      {/* Interactive Direct-Click 3D Customer Fulfillment Dock */}
      <Scene3DShell
        title="3D Customer Fulfillment Dock (Click Billboard & SLA Seal to Edit)"
        subtitle="Watch live green/amber/red shipping pallets react to your price · Click 3D Billboard to cycle promo · Click 3D Contract Seal to toggle SLA"
        render3D={({ paused }) => (
          <DemandStage3D
            expectedDemand={commercial.expectedMarketDemand}
            forecast={forecast}
            regularCapacity={nextCap.regularCapacity}
            plantCapacity={nextCap.totalCapacity}
            variability={commercial.effectiveVariability}
            unitPrice={commercial.effectiveUnitPrice}
            promoTier={promoTier}
            slaTier={slaTier}
            isLocked={isLocked}
            paused={paused}
            onCyclePromo={handleCyclePromo}
            onToggleSla={handleToggleSla}
          />
        )}
        render2DFallback={render2DForecastSvg}
      />

      {/* 4 Balanced Commercial Decisions Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Decision 1 (Forecasting Diagnostics + Chart) & Decision 2 (Interactive Price Curve) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Decision 2 placed prominently right below dock? Keep numbered 1 & 2 clear */}
          <section className="surface-card rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  1. Unit price &amp; demand elasticity (₺{GAME_CONFIG.sales.minPrice}–₺{GAME_CONFIG.sales.maxPrice})
                </h2>
                <ConceptHint conceptKey="elasticity" />
              </div>
              <span className="font-mono text-xl font-semibold text-[#1F7A6B] tabular-nums">
                ₺{unitPrice.toFixed(2)} / unit
              </span>
            </div>

            {advisorEnabled && (
              <PriceElasticityCurve
                gameState={gameState}
                unitPrice={unitPrice}
                promoTier={promoTier}
                slaTier={slaTier}
                plantMaxCap={nextCap.totalCapacity}
                isLocked={isLocked}
                onChangePrice={setUnitPrice}
              />
            )}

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
              <span>₺48 (High volume · +41% demand)</span>
              <span>₺59 (Base 1.00x)</span>
              <span>₺72 (High margin · -28% demand)</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                <div className="text-[#7A746A]">Elasticity factor</div>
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

          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  2. Forecasting workbench (Round {gameState.currentTurn + 1})
                </h2>
                <ConceptHint conceptKey="holt" />
                <ConceptHint conceptKey="mape" label="Error metrics" />
              </div>
              <span className="stamp-badge text-xs text-[#57524A]">
                Miss fee: ₺2/u beyond ±5%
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
                    <th scope="col" className="px-3 py-2 font-medium text-right">Base est.</th>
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

            {/* Progressive Disclosure: Smoothing Parameter Sliders */}
            <div className="border-t border-[#1C1B18]/10 pt-2">
              <button
                type="button"
                onClick={() => setShowTuning((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#1C1B18]"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showTuning ? 'Hide smoothing parameters (α / β / N)' : 'Tune smoothing parameters (α / β / N)'}</span>
                {showTuning ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showTuning && (
                <div className="mt-2.5 p-3.5 rounded-xl bg-[#F4F1EA] flex flex-wrap items-center gap-4 text-xs">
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
              )}
            </div>
          </section>
        </div>

        {/* Right 5 cols: Decision 3 (Promotions), Decision 4 (SLA Contract) & Lock Panel */}
        <div className="lg:col-span-5 space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                3. Promotional demand shaping
              </h2>
              <span className="text-[11px] text-[#7A746A]">Or click 3D Billboard</span>
            </div>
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  4. Customer B2B SLA contract
                </h2>
                <ConceptHint conceptKey="sla" />
              </div>
              <span className="text-[11px] text-[#7A746A]">Or click 3D Seal</span>
            </div>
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
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="sales-forecast-input"
                  className="text-xs font-medium text-[#57524A]"
                >
                  Committed Round {gameState.currentTurn + 1} demand forecast (units)
                </label>
                {advisorEnabled && !isLocked && forecastDrift > 35 && (
                  <button
                    type="button"
                    onClick={() => setForecast(commercial.expectedMarketDemand)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E6F4F1] text-[#1F7A6B] text-[11px] font-medium hover:bg-[#D5ECE6]"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Match expected ({commercial.expectedMarketDemand})</span>
                  </button>
                )}
              </div>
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
                  Expected ±{Math.round(commercial.effectiveVariability * 100)}% noise band:{' '}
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

            {/* Plain-English Live Plan Impact */}
            <div
              className={`p-3 rounded-xl text-xs leading-relaxed border ${
                spillover > 0
                  ? 'bg-[#FCEAE8]/70 border-[#C23B32]/25 text-[#8F241D]'
                  : 'bg-[#E6F4F1]/60 border-[#1F7A6B]/25 text-[#14554A]'
              }`}
            >
              <strong className="font-semibold">Plan impact:</strong> {impactSentence}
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
