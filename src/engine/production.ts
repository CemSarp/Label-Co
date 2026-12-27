import { GAME_CONFIG, createSeededRandom } from './config';
import type {
  CapacityExpansionId,
  MaintenanceTierId,
  ProductionDecisionInput,
  ProductionExecutionSummary,
  PublicGameState,
  QualityTierId,
} from './types';

export function getActiveInvestmentEffects(state: PublicGameState, turnOverride?: number) {
  const turn = turnOverride ?? state.currentTurn;
  const inv = state.investment.activeInvestment;
  if (!inv || turn >= inv.endTurn) return null;
  return inv.effects;
}

export function getAvailableCapacity(state: PublicGameState, turnOverride?: number) {
  const turn = turnOverride ?? state.currentTurn;
  const invEffects = getActiveInvestmentEffects(state, turn);
  const pendingBonus =
    state.capacity.pendingExpansion && state.capacity.pendingExpansion.arrivalTurn <= turn
      ? state.capacity.pendingExpansion.increase
      : 0;
  const regularCapacity = state.capacity.base + pendingBonus + (invEffects?.capacityBonus ?? 0);
  const maxOvertimeCapacity = Math.round(regularCapacity * state.capacity.overtimeRatio);
  return {
    regularCapacity,
    maxOvertimeCapacity,
    totalCapacity: regularCapacity + maxOvertimeCapacity,
  };
}

export interface ProductionPlanPreview {
  nextTurn: number;
  regularCapacityNext: number;
  maxOvertimeNext: number;
  totalCapacityNext: number;
  regularUnits: number;
  overtimeUnits: number;
  plannedMPS: number;
  utilizationRatio: number;
  expectedScrapRate: number;
  expectedGoodOutput: number;
  expectedScrapUnits: number;
  projectedBoxesAvailable: number;
  projectedLabelsAvailable: number;
  netBoxesRequired: number;
  netLabelsRequired: number;
  conversionCostEstimate: number;
  overtimeCostEstimate: number;
  maintenanceCost: number;
  qualityCost: number;
  capacityCapexCost: number;
  estimatedTotalPlanCost: number;
  crisisProbability: number;
}

export function evaluateProductionPlan(
  state: PublicGameState,
  rawInput: Partial<ProductionDecisionInput>
): ProductionPlanPreview {
  const input = sanitizeProductionInput(state, rawInput);
  const nextTurn = state.currentTurn + 1;
  const cap = getAvailableCapacity(state, nextTurn);
  const expSpec = GAME_CONFIG.production.capacityExpansions[input.capacityExpansion];
  // Capacity expansion ordered this round finishes at start of nextTurn + 1 (1-round installation lead time)
  const regularCapacityNext = cap.regularCapacity;
  const maxOvertimeNext = cap.maxOvertimeCapacity;
  const totalCapacityNext = cap.totalCapacity;

  const plannedMPS = Math.max(0, Math.min(totalCapacityNext, input.mpsQuantity));
  const regularUnits = Math.min(plannedMPS, regularCapacityNext);
  const overtimeUnits = Math.max(0, plannedMPS - regularCapacityNext);

  const maint = GAME_CONFIG.production.maintenanceTiers[input.maintenanceTier];
  const quality = GAME_CONFIG.production.qualityTiers[input.qualityTier];
  const invEffects = getActiveInvestmentEffects(state, nextTurn);
  const upcomingEvent = state.upcomingEvent;
  const eventScrapDelta =
    upcomingEvent?.effects.scrapDelta
      ? input.qualityTier === 'spc'
        ? upcomingEvent.effects.scrapDelta * 0.25
        : upcomingEvent.effects.scrapDelta
      : 0;

  const expectedScrapRate = Math.max(
    0.002,
    quality.baseScrapRate + eventScrapDelta - (invEffects?.scrapReduction ?? 0)
  );
  const expectedScrapUnits = Math.floor(plannedMPS * expectedScrapRate);
  const expectedGoodOutput = Math.max(0, plannedMPS - expectedScrapUnits);

  const arrivingBoxesNext = state.purchasing.pendingOrders
    .filter((o) => o.arrivalTurn <= nextTurn)
    .reduce((sum, o) => sum + o.boxes, 0);
  const arrivingLabelsNext = state.purchasing.pendingOrders
    .filter((o) => o.arrivalTurn <= nextTurn)
    .reduce((sum, o) => sum + o.labels, 0);

  const projectedBoxesAvailable = state.inventory.boxes + arrivingBoxesNext;
  const projectedLabelsAvailable = state.inventory.labels + arrivingLabelsNext;
  const netBoxesRequired = Math.max(0, plannedMPS - projectedBoxesAvailable);
  const netLabelsRequired = Math.max(0, plannedMPS - projectedLabelsAvailable);

  const conversionCostEstimate = Math.round(regularUnits * GAME_CONFIG.production.regularConversionCost);
  const overtimeCostEstimate = Math.round(overtimeUnits * GAME_CONFIG.production.overtimeConversionCost);

  return {
    nextTurn,
    regularCapacityNext,
    maxOvertimeNext,
    totalCapacityNext,
    regularUnits,
    overtimeUnits,
    plannedMPS,
    utilizationRatio: regularCapacityNext > 0 ? plannedMPS / regularCapacityNext : 0,
    expectedScrapRate,
    expectedGoodOutput,
    expectedScrapUnits,
    projectedBoxesAvailable,
    projectedLabelsAvailable,
    netBoxesRequired,
    netLabelsRequired,
    conversionCostEstimate,
    overtimeCostEstimate,
    maintenanceCost: maint.cost,
    qualityCost: quality.cost,
    capacityCapexCost: expSpec.cost,
    estimatedTotalPlanCost:
      conversionCostEstimate +
      overtimeCostEstimate +
      maint.cost +
      quality.cost +
      expSpec.cost,
    crisisProbability: maint.crisisProbability,
  };
}

export function sanitizeProductionInput(
  state: PublicGameState,
  raw: Partial<ProductionDecisionInput>
): ProductionDecisionInput {
  const nextCap = getAvailableCapacity(state, state.currentTurn + 1);
  const mpsQuantity = Math.max(
    0,
    Math.min(nextCap.totalCapacity, Math.round(Number(raw.mpsQuantity) || 0))
  );
  const maintenanceTier: MaintenanceTierId =
    raw.maintenanceTier === 'scheduled' || raw.maintenanceTier === 'predictive'
      ? raw.maintenanceTier
      : 'reactive';
  const qualityTier: QualityTierId = raw.qualityTier === 'spc' ? 'spc' : 'standard';

  // Only allow new capacity expansion if no expansion is currently being installed
  const hasPending = Boolean(state.capacity.pendingExpansion);
  const candidateExp: CapacityExpansionId =
    !hasPending &&
    (raw.capacityExpansion === 'small' ||
      raw.capacityExpansion === 'medium' ||
      raw.capacityExpansion === 'large')
      ? raw.capacityExpansion
      : 'none';

  return {
    mpsQuantity,
    maintenanceTier,
    qualityTier,
    capacityExpansion: candidateExp,
  };
}

// Executed deterministically at t = 0 of Round T (after raw material arrivals)
export function executeScheduledProductionRun(
  state: PublicGameState,
  seed: string
): {
  nextInventory: PublicGameState['inventory'];
  execution: ProductionExecutionSummary;
  crisisEntry: { turn: number; role: 'Production'; crisis: NonNullable<ProductionExecutionSummary['crisis']> } | null;
} {
  const plannedMPS = Math.max(0, state.production.currentGoalMPS || 0);
  const maint = GAME_CONFIG.production.maintenanceTiers[state.production.currentMaintenanceTier];
  const quality = GAME_CONFIG.production.qualityTiers[state.production.currentQualityTier];
  const invEffects = getActiveInvestmentEffects(state);
  const cap = getAvailableCapacity(state);
  const rng = createSeededRandom(`${seed}:prod-shift:${state.currentTurn}`);

  const crisis =
    plannedMPS > 0 && rng() < maint.crisisProbability
      ? GAME_CONFIG.production.crises[Math.floor(rng() * GAME_CONFIG.production.crises.length)]
      : null;

  const eventScrapDelta =
    state.activeEvent?.effects.scrapDelta
      ? state.production.currentQualityTier === 'spc'
        ? state.activeEvent.effects.scrapDelta * 0.25
        : state.activeEvent.effects.scrapDelta
      : 0;

  let scrapRate = Math.max(
    0.002,
    quality.baseScrapRate + eventScrapDelta - (invEffects?.scrapReduction ?? 0)
  );
  let costMultiplier = 1;

  if (crisis) {
    if (crisis.scrapIncrease) {
      const mitigatedCrisisScrap = crisis.scrapIncrease * quality.crisisScrapFactor;
      scrapRate = Math.min(0.8, Math.max(scrapRate, mitigatedCrisisScrap));
    }
    if (crisis.costMultiplier) {
      costMultiplier = crisis.costMultiplier;
    }
  }

  const materialCap = Math.min(state.inventory.boxes, state.inventory.labels);
  const effectiveMPS = Math.min(plannedMPS, materialCap, cap.totalCapacity);
  const regularUnits = Math.min(effectiveMPS, cap.regularCapacity);
  const overtimeUnits = Math.max(0, effectiveMPS - cap.regularCapacity);

  const scrap = Math.floor(effectiveMPS * scrapRate);
  const actualProduction = Math.max(0, effectiveMPS - scrap);

  const availability = plannedMPS > 0 ? effectiveMPS / Math.max(1, plannedMPS) : 1;
  const performance = cap.regularCapacity > 0 ? Math.min(1, effectiveMPS / cap.regularCapacity) : 0;
  const yieldRate = effectiveMPS > 0 ? actualProduction / effectiveMPS : 1;
  const oee =
    plannedMPS > 0
      ? Math.min(1, Math.max(0, availability * performance * yieldRate + maint.oeeBonus))
      : 0;

  const conversionCost = Math.round(
    regularUnits * GAME_CONFIG.production.regularConversionCost * costMultiplier
  );
  const overtimeCost = Math.round(
    overtimeUnits * GAME_CONFIG.production.overtimeConversionCost * costMultiplier
  );
  const maintenanceCost = plannedMPS > 0 ? maint.cost : 0;
  const qualityCost = plannedMPS > 0 ? quality.cost : 0;
  const holdingCost = Math.round(
    state.inventory.finishedProducts * GAME_CONFIG.production.holdingCostFinishedProduct
  );

  const execution: ProductionExecutionSummary = {
    targetTurn: state.currentTurn,
    plannedMPS,
    effectiveMPS,
    regularUnits,
    overtimeUnits,
    materialCap,
    availableCapacity: cap.totalCapacity,
    actualProduction,
    scrap,
    scrapRate,
    oee,
    conversionCost,
    overtimeCost,
    maintenanceCost,
    qualityCost,
    holdingCost,
    crisis,
    executedAtRoundStart: true,
  };

  const nextInventory = {
    boxes: Math.max(0, state.inventory.boxes - effectiveMPS),
    labels: Math.max(0, state.inventory.labels - effectiveMPS),
    finishedProducts: state.inventory.finishedProducts + actualProduction,
  };

  return {
    nextInventory,
    execution,
    crisisEntry: crisis ? { turn: state.currentTurn, role: 'Production', crisis } : null,
  };
}
