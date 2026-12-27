import { GAME_CONFIG, createSeededRandom } from './config';
import type {
  DemandRecord,
  DemandScenario,
  ForecastMethod,
  MarketEvent,
  PromoTierId,
  PublicGameState,
  SalesDecisionInput,
  SlaTierId,
} from './types';

export interface ForecastDiagnostics {
  method: Exclude<ForecastMethod, 'manual'>;
  label: string;
  nextEstimate: number;
  mape: number; // 0..1
  mad: number;
  trackingSignal: number; // bias indicator
  fittedSeries: { turn: number; actual: number; fitted: number }[];
}

export function calculateMovingAverage(history: DemandRecord[], periods = 3): number {
  if (!history.length) return GAME_CONFIG.sales.initialForecast;
  const p = Math.max(1, Math.min(periods, history.length));
  const slice = history.slice(-p);
  return Math.round(slice.reduce((sum, r) => sum + r.demand, 0) / slice.length);
}

export function calculateExponentialSmoothing(history: DemandRecord[], alpha = 0.3): number {
  if (!history.length) return GAME_CONFIG.sales.initialForecast;
  const a = Math.max(0.05, Math.min(0.95, alpha));
  let level = history[0].demand;
  for (let i = 1; i < history.length; i++) {
    level = a * history[i].demand + (1 - a) * level;
  }
  return Math.round(level);
}

// Holt's Double Exponential Smoothing — captures linear trend without MA/SES lag bias
export function calculateHoltTrend(
  history: DemandRecord[],
  alpha = 0.35,
  beta = 0.25
): { forecast: number; level: number; trend: number } {
  if (!history.length) {
    return { forecast: GAME_CONFIG.sales.initialForecast, level: GAME_CONFIG.sales.initialForecast, trend: 0 };
  }
  if (history.length === 1) {
    return { forecast: history[0].demand, level: history[0].demand, trend: 0 };
  }

  const a = Math.max(0.05, Math.min(0.95, alpha));
  const b = Math.max(0.05, Math.min(0.95, beta));
  let level = history[0].demand;
  let trend = history[1].demand - history[0].demand;

  for (let i = 1; i < history.length; i++) {
    const prevLevel = level;
    level = a * history[i].demand + (1 - a) * (level + trend);
    trend = b * (level - prevLevel) + (1 - b) * trend;
  }

  return {
    forecast: Math.max(100, Math.round(level + trend)),
    level,
    trend,
  };
}

export function calculateLinearTrend(history: DemandRecord[]): number {
  if (!history.length) return GAME_CONFIG.sales.initialForecast;
  if (history.length === 1) return history[0].demand;

  const n = history.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;

  history.forEach((rec, idx) => {
    const x = idx + 1;
    const y = rec.demand;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
  });

  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return Math.round(sumY / n);
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return Math.max(200, Math.round(slope * (n + 1) + intercept));
}

export function backtestForecastModels(
  history: DemandRecord[],
  params: { maWindow?: number; sesAlpha?: number; holtAlpha?: number; holtBeta?: number } = {}
): Record<Exclude<ForecastMethod, 'manual'>, ForecastDiagnostics> {
  const maWindow = Math.max(2, Math.min(6, Math.round(params.maWindow ?? 3)));
  const sesAlpha = Math.max(0.1, Math.min(0.9, params.sesAlpha ?? 0.3));
  const holtAlpha = Math.max(0.1, Math.min(0.9, params.holtAlpha ?? 0.35));
  const holtBeta = Math.max(0.05, Math.min(0.8, params.holtBeta ?? 0.25));

  const evalMethod = (
    method: Exclude<ForecastMethod, 'manual'>,
    label: string,
    predictAt: (prefix: DemandRecord[]) => number
  ): ForecastDiagnostics => {
    const fittedSeries: { turn: number; actual: number; fitted: number }[] = [];
    let absErrSum = 0;
    let pctErrSum = 0;
    let signedErrSum = 0;

    for (let i = 3; i < history.length; i++) {
      const prefix = history.slice(0, i);
      const fitted = predictAt(prefix);
      const actual = history[i].demand;
      const err = actual - fitted;
      absErrSum += Math.abs(err);
      pctErrSum += actual > 0 ? Math.abs(err) / actual : 0;
      signedErrSum += err;
      fittedSeries.push({ turn: history[i].turn, actual, fitted });
    }

    const count = Math.max(1, fittedSeries.length);
    const mad = Math.round(absErrSum / count);
    const mape = pctErrSum / count;
    const trackingSignal = mad > 0 ? Math.round((signedErrSum / mad) * 10) / 10 : 0;

    return {
      method,
      label,
      nextEstimate: predictAt(history),
      mape,
      mad,
      trackingSignal,
      fittedSeries,
    };
  };

  return {
    moving_average: evalMethod('moving_average', `Moving Avg (N=${maWindow})`, (h) =>
      calculateMovingAverage(h, maWindow)
    ),
    exponential_smoothing: evalMethod('exponential_smoothing', `Exp. Smoothing (α=${sesAlpha.toFixed(2)})`, (h) =>
      calculateExponentialSmoothing(h, sesAlpha)
    ),
    holt_trend: evalMethod('holt_trend', `Holt's Trend (α=${holtAlpha.toFixed(2)}, β=${holtBeta.toFixed(2)})`, (h) =>
      calculateHoltTrend(h, holtAlpha, holtBeta).forecast
    ),
  };
}

// Nonlinear price elasticity: Q(P) = Q0 * (P / P0)^(-epsilon)
// Eliminates single-strategy dominance: optimal price depends on plant capacity & inventory!
export function calculatePriceElasticityMultiplier(unitPrice: number): number {
  const clamped = Math.max(
    GAME_CONFIG.sales.minPrice,
    Math.min(GAME_CONFIG.sales.maxPrice, unitPrice)
  );
  const ratio = clamped / GAME_CONFIG.sales.basePrice;
  const multiplier = Math.pow(ratio, -GAME_CONFIG.sales.priceElasticity);
  return Math.round(multiplier * 1000) / 1000;
}

export function getPromoSpec(tier: PromoTierId) {
  return GAME_CONFIG.sales.promoTiers[tier] ?? GAME_CONFIG.sales.promoTiers.none;
}

export function getSlaSpec(tier: SlaTierId) {
  return GAME_CONFIG.sales.slaTiers[tier] ?? GAME_CONFIG.sales.slaTiers.standard;
}

export function calculateForecastAccuracy(forecast: number, actualDemand: number): number {
  if (!actualDemand || actualDemand <= 0) return 0;
  return Math.max(0, 1 - Math.abs(actualDemand - forecast) / actualDemand);
}

export function calculateForecastVarianceFee(forecast: number, actualDemand: number): number {
  if (!actualDemand || actualDemand <= 0) return 0;
  const tolerance = Math.round(actualDemand * GAME_CONFIG.sales.forecastToleranceRatio);
  const excessError = Math.max(0, Math.abs(actualDemand - forecast) - tolerance);
  return Math.round(excessError * GAME_CONFIG.sales.forecastVarianceFeePerUnit);
}

export function projectCommercialOutcome(
  state: PublicGameState,
  input: SalesDecisionInput,
  upcomingEvent: MarketEvent | null
) {
  const history = state.sales.demandHistory;
  const baseTrend = calculateLinearTrend(history) * (1 + GAME_CONFIG.sales.marketGrowthRate);
  const priceMult = calculatePriceElasticityMultiplier(input.unitPrice);
  const promo = getPromoSpec(input.promoTier);
  const promoMult = 1 + promo.demandBoost;
  const hasConsecutivePromoDip =
    input.promoTier !== 'none' &&
    state.sales.currentPromoTier !== 'none' &&
    state.sales.lastPromoTurn === state.currentTurn;
  const dipMult = hasConsecutivePromoDip ? GAME_CONFIG.sales.postPromoDipMultiplier : 1.0;
  const eventDemandMult = upcomingEvent?.effects.demandMultiplier ?? 1.0;
  const eventPriceBonus = upcomingEvent?.effects.priceBonusPerUnit ?? 0;
  const sla = getSlaSpec(input.slaTier);

  const expectedMarketDemand = Math.max(
    300,
    Math.round(baseTrend * priceMult * promoMult * dipMult * eventDemandMult)
  );
  const effectiveUnitPrice = input.unitPrice + eventPriceBonus + sla.priceBonusPerUnit;
  const investmentEffects =
    state.investment.activeInvestment &&
    state.currentTurn + 1 < state.investment.activeInvestment.endTurn
      ? state.investment.activeInvestment.effects
      : null;
  const effectiveVariability = Math.max(
    0.05,
    GAME_CONFIG.sales.demandVariability - (investmentEffects?.demandVariabilityReduction ?? 0)
  );

  return {
    expectedMarketDemand,
    bandLow: Math.round(expectedMarketDemand * (1 - effectiveVariability)),
    bandHigh: Math.round(expectedMarketDemand * (1 + effectiveVariability)),
    priceMultiplier: priceMult,
    promoMultiplier: promoMult,
    postPromoDipMultiplier: dipMult,
    hasConsecutivePromoDip,
    effectiveUnitPrice,
    promoCost: promo.cost,
    projectedRevenue: Math.round(input.forecast * effectiveUnitPrice),
    effectiveVariability,
  };
}

export function resolveDemandScenario(params: {
  seed: string;
  round: number;
  demandHistory: DemandRecord[];
  unitPrice: number;
  promoTier: PromoTierId;
  hasConsecutivePromoDip: boolean;
  variabilityReduction: number;
  activeEvent: MarketEvent | null;
}): DemandScenario {
  const trendForecast = calculateLinearTrend(params.demandHistory);
  const expectedDemand = trendForecast * (1 + GAME_CONFIG.sales.marketGrowthRate);
  const effectiveVariability = Math.max(
    0.05,
    GAME_CONFIG.sales.demandVariability - params.variabilityReduction
  );
  const priceMultiplier = calculatePriceElasticityMultiplier(params.unitPrice);
  const promoMultiplier = 1 + getPromoSpec(params.promoTier).demandBoost;
  const postPromoDipMultiplier = params.hasConsecutivePromoDip
    ? GAME_CONFIG.sales.postPromoDipMultiplier
    : 1.0;
  const eventDemandMultiplier = params.activeEvent?.effects.demandMultiplier ?? 1.0;

  const scenarioSeed = `${params.seed}:demand:${params.round}`;
  const rng = createSeededRandom(scenarioSeed);
  const randomFactor = 1 + (rng() * 2 - 1) * effectiveVariability;

  const actualDemand = Math.max(
    300,
    Math.round(
      expectedDemand *
        priceMultiplier *
        promoMultiplier *
        postPromoDipMultiplier *
        eventDemandMultiplier *
        randomFactor
    )
  );

  return {
    seed: scenarioSeed,
    round: params.round,
    trendForecast,
    expectedDemand: Math.round(expectedDemand),
    effectiveVariability,
    priceMultiplier,
    promoMultiplier,
    postPromoDipMultiplier,
    eventDemandMultiplier,
    randomFactor,
    actualDemand,
  };
}

export function sanitizeSalesInput(raw: Partial<SalesDecisionInput>): SalesDecisionInput {
  const method: ForecastMethod =
    raw.forecastMethod === 'moving_average' ||
    raw.forecastMethod === 'exponential_smoothing' ||
    raw.forecastMethod === 'holt_trend' ||
    raw.forecastMethod === 'manual'
      ? raw.forecastMethod
      : 'holt_trend';

  const promoTier: PromoTierId =
    raw.promoTier === 'trade' || raw.promoTier === 'campaign' ? raw.promoTier : 'none';
  const slaTier: SlaTierId = raw.slaTier === 'priority' ? 'priority' : 'standard';

  const unitPrice = Math.max(
    GAME_CONFIG.sales.minPrice,
    Math.min(GAME_CONFIG.sales.maxPrice, Math.round((Number(raw.unitPrice) || GAME_CONFIG.sales.basePrice) * 2) / 2)
  );
  const forecast = Math.max(200, Math.min(10000, Math.round(Number(raw.forecast) || GAME_CONFIG.sales.initialForecast)));

  return {
    forecast,
    forecastMethod: method,
    maWindow: raw.maWindow,
    sesAlpha: raw.sesAlpha,
    holtAlpha: raw.holtAlpha,
    holtBeta: raw.holtBeta,
    unitPrice,
    promoTier,
    slaTier,
  };
}
