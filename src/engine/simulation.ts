import {
  GAME_CONFIG,
  createSeededRandom,
  generateActiveDemands,
  generateMarketEventSchedule,
} from './config';
import {
  calculateForecastAccuracy,
  calculateForecastVarianceFee,
  getPromoSpec,
  getSlaSpec,
  resolveDemandScenario,
  sanitizeSalesInput,
} from './forecasting';
import { evaluateLogisticsPlan } from './logistics';
import {
  executeScheduledProductionRun,
  sanitizeProductionInput,
} from './production';
import { evaluatePurchasingPlan, sanitizePurchasingInput } from './purchasing';
import type {
  ActiveInvestment,
  AdvisorMode,
  CampaignSettings,
  CampaignTurns,
  CausalInsight,
  InvestmentId,
  MarketEvent,
  PendingPurchaseOrder,
  PerformanceEvaluation,
  PrivateGameState,
  PublicGameState,
  RoundAlert,
  RoundDecisionBundle,
  RoundResults,
} from './types';

function computeInventoryBookValue(inv: PublicGameState['inventory']): number {
  return Math.round(
    inv.boxes * GAME_CONFIG.core.salvageRates.box +
      inv.labels * GAME_CONFIG.core.salvageRates.label +
      inv.finishedProducts * GAME_CONFIG.core.salvageRates.finishedProduct
  );
}

function variance(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / values.length;
}

export function calculateBullwhipRatio(orderSeries: number[], demandSeries: number[]): number | null {
  if (orderSeries.length < 3 || demandSeries.length < 3) return null;
  const demStd = Math.sqrt(variance(demandSeries));
  if (demStd < 5) return 1.0;
  const ordStd = Math.sqrt(variance(orderSeries));
  return Math.round((ordStd / demStd) * 100) / 100;
}

export function isInvestmentVoteTurn(currentTurn: number, totalTurns: number): boolean {
  const interval = GAME_CONFIG.investment.votingInterval;
  return currentTurn > 0 && currentTurn % interval === 0 && currentTurn < totalTurns;
}

function getVisibleEventsForTurn(
  schedule: Record<number, MarketEvent>,
  currentTurn: number,
  totalTurns: number
) {
  const activeEvent = schedule[currentTurn] ?? null;
  const upcomingEvent = currentTurn + 1 <= totalTurns ? (schedule[currentTurn + 1] ?? null) : null;
  const visibleMarketEvents = Object.values(schedule)
    .filter((evt) => evt.round <= currentTurn + 1)
    .sort((a, b) => a.round - b.round);
  return { activeEvent, upcomingEvent, visibleMarketEvents };
}

export interface CreateCampaignOptions {
  totalTurns?: CampaignTurns;
  advisorMode?: AdvisorMode;
  eventsEnabled?: boolean;
  roundTimerSeconds?: number;
  classCode?: string | null;
  seed?: string;
}

export function createCampaign(options: CreateCampaignOptions = {}): {
  publicState: PublicGameState;
  privateState: PrivateGameState;
} {
  const totalTurns: CampaignTurns =
    options.totalTurns === 8 || options.totalTurns === 12 || options.totalTurns === 20
      ? options.totalTurns
      : GAME_CONFIG.core.defaultTurns;

  const settings: CampaignSettings = {
    totalTurns,
    advisorMode: options.advisorMode === 'challenge' ? 'challenge' : 'guided',
    eventsEnabled: options.eventsEnabled !== false,
    roundTimerSeconds: Math.max(0, Math.min(900, Math.round(options.roundTimerSeconds ?? 0))),
  };

  const classCode = options.classCode ? options.classCode.trim().toUpperCase() : null;
  const seed = options.seed || classCode || `SOLO-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const histRng = createSeededRandom(`${seed}:initial-history`);
  const demandHistory = GAME_CONFIG.sales.initialDemandHistory.map((rec) => ({
    turn: rec.turn,
    demand: Math.round(rec.demand * (1 + (histRng() * 0.14 - 0.07))),
  }));

  const fullEventSchedule = generateMarketEventSchedule(totalTurns, seed, settings.eventsEnabled);
  const { activeEvent, upcomingEvent, visibleMarketEvents } = getVisibleEventsForTurn(
    fullEventSchedule,
    1,
    totalTurns
  );

  const initialForecast = GAME_CONFIG.sales.initialForecast;
  const activeDemands = generateActiveDemands(initialForecast, `${seed}:active-demands:1`);
  const initialInventory = { ...GAME_CONFIG.core.initialInventory };
  const invValue = computeInventoryBookValue(initialInventory);
  const startingCapital = GAME_CONFIG.core.startingCapital;

  const publicState: PublicGameState = {
    version: 2,
    currentTurn: 1,
    totalTurns,
    settings,
    classCode,
    activeEvent,
    upcomingEvent,
    visibleMarketEvents,
    activeDemands,
    inventory: initialInventory,
    capacity: {
      base: GAME_CONFIG.production.baseCapacity,
      overtimeRatio: GAME_CONFIG.production.overtimeRatio,
      pendingExpansion: null,
    },
    sales: {
      currentForecast: initialForecast,
      currentForecastMethod: 'holt_trend',
      currentPrice: GAME_CONFIG.sales.basePrice,
      currentPromoTier: 'none',
      currentSlaTier: 'standard',
      lastPromoTurn: 0,
      demandHistory,
      forecastHistory: [],
      totalRevenue: 0,
    },
    production: {
      currentGoalMPS: 0,
      currentMaintenanceTier: 'reactive',
      currentQualityTier: 'standard',
      currentExecution: {
        targetTurn: 1,
        plannedMPS: 0,
        effectiveMPS: 0,
        regularUnits: 0,
        overtimeUnits: 0,
        materialCap: 1200,
        availableCapacity: Math.round(GAME_CONFIG.production.baseCapacity * (1 + GAME_CONFIG.production.overtimeRatio)),
        actualProduction: 0,
        scrap: 0,
        scrapRate: 0,
        oee: 0,
        conversionCost: 0,
        overtimeCost: 0,
        maintenanceCost: 0,
        qualityCost: 0,
        holdingCost: Math.round(
          initialInventory.finishedProducts * GAME_CONFIG.production.holdingCostFinishedProduct
        ),
        crisis: null,
        executedAtRoundStart: true,
      },
      history: [],
      totalCost: 0,
    },
    purchasing: {
      pendingOrders: [],
      arrivedThisTurn: [],
      warehouseCapacity: GAME_CONFIG.purchasing.initialWarehouseCapacity,
      holdingCostBox: GAME_CONFIG.purchasing.holdingCostBox,
      holdingCostLabel: GAME_CONFIG.purchasing.holdingCostLabel,
      upgradeCount: 0,
      activeConstruction: null,
      history: [],
      totalCost: 0,
      totalHoldingCost: 0,
    },
    logistics: {
      ownedFleet: [
        { id: 'default-big-1', type: 'big', label: 'Box Truck #1' },
        { id: 'default-small-1', type: 'small', label: 'Regional Van #1' },
      ],
      history: [],
      totalCost: 0,
    },
    financials: {
      startingCapital,
      cash: startingCapital,
      inventoryValue: invValue,
      netWorth: startingCapital,
      cumulativeOverdraftInterest: 0,
      revenueHistory: [],
      costHistory: [],
      netWorthHistory: [
        {
          turn: 0,
          netWorth: startingCapital,
          cash: startingCapital,
          equity: startingCapital + invValue,
        },
      ],
    },
    metrics: {
      orderSeries: [],
      demandSeries: [],
      bullwhipRatio: null,
    },
    crisisLog: [],
    investment: {
      activeInvestment: null,
      history: [],
      lastVoteTurn: 0,
    },
    lastRoundResults: null,
  };

  const privateState: PrivateGameState = {
    seed,
    fullEventSchedule,
    activeRoundDemandScenario: {
      seed: `${seed}:demand:1`,
      round: 1,
      trendForecast: initialForecast,
      expectedDemand: initialForecast,
      effectiveVariability: 0,
      priceMultiplier: 1,
      promoMultiplier: 1,
      postPromoDipMultiplier: 1,
      eventDemandMultiplier: 1,
      randomFactor: 1,
      actualDemand: initialForecast,
    },
  };

  return { publicState, privateState };
}

export function resolveRound(
  state: PublicGameState,
  privateState: PrivateGameState,
  rawDecisions: RoundDecisionBundle
): {
  resolvedState: PublicGameState;
  privateState: PrivateGameState;
  results: RoundResults;
  needsVote: boolean;
  isCompleted: boolean;
} {
  const turn = state.currentTurn;
  const salesInput = sanitizeSalesInput(rawDecisions.sales);
  const prodInput = sanitizeProductionInput(state, rawDecisions.production);
  const purchInput = sanitizePurchasingInput(state, rawDecisions.purchasing);
  const logEval = evaluateLogisticsPlan(state, rawDecisions.logistics);

  // 1. Production closing (Round T shift already executed at t=0; add Round T capacity CapEx if ordered)
  const shiftExec = state.production.currentExecution ?? executeScheduledProductionRun(state, privateState.seed).execution;
  const expSpec = GAME_CONFIG.production.capacityExpansions[prodInput.capacityExpansion];
  const capacityCapexCost = expSpec.cost;
  const productionTotalCost =
    shiftExec.conversionCost +
    shiftExec.overtimeCost +
    shiftExec.maintenanceCost +
    shiftExec.qualityCost +
    shiftExec.holdingCost +
    capacityCapexCost;

  const nextPendingCapacity =
    expSpec.increase > 0
      ? {
          id: prodInput.capacityExpansion,
          increase: expSpec.increase,
          arrivalTurn: turn + expSpec.leadTimeRounds,
        }
      : state.capacity.pendingExpansion;

  // 2. Purchasing closing (deterministic crisis roll)
  const purchEval = evaluatePurchasingPlan(state, purchInput, prodInput.mpsQuantity);
  const totalUnitsOrdered =
    purchEval.boxPrimary.quantity +
    purchEval.boxSecondary.quantity +
    purchEval.labelPrimary.quantity +
    purchEval.labelSecondary.quantity;

  const purchRng = createSeededRandom(`${privateState.seed}:purch-crisis:${turn}`);
  const purchCrisis =
    totalUnitsOrdered > 0 && purchRng() < GAME_CONFIG.purchasing.crisisProbability
      ? GAME_CONFIG.purchasing.crises[Math.floor(purchRng() * GAME_CONFIG.purchasing.crises.length)]
      : null;

  let orderCost = purchEval.finalOrderCost;
  let qtyFactor = 1.0;

  if (purchCrisis) {
    if (purchCrisis.priceMultiplier) {
      orderCost = Math.round(orderCost * purchCrisis.priceMultiplier);
    }
    if (purchCrisis.flatPenalty) {
      orderCost += purchCrisis.flatPenalty;
    }
    if (purchCrisis.quantityMultiplier) {
      const rejectFraction = 1 - purchCrisis.quantityMultiplier;
      const effectiveReject = purchInput.qaAudit
        ? rejectFraction * GAME_CONFIG.purchasing.qaCrisisMitigationFactor
        : rejectFraction;
      qtyFactor = 1 - effectiveReject;
    }
  }

  const updatedPendingOrders: PendingPurchaseOrder[] = state.purchasing.pendingOrders.map((o) =>
    o.id === purchEval.expeditedOrderId
      ? { ...o, arrivalTurn: Math.max(turn + 1, o.arrivalTurn - 1), expedited: true }
      : { ...o }
  );

  const pushOrder = (
    suffix: string,
    supplierId: number | undefined,
    supplierName: string | undefined,
    arrivalTurn: number | null,
    boxes: number,
    labels: number
  ) => {
    const effBoxes = Math.floor(boxes * qtyFactor);
    const effLabels = Math.floor(labels * qtyFactor);
    if (!supplierId || !supplierName || !arrivalTurn || effBoxes + effLabels <= 0) return;
    updatedPendingOrders.push({
      id: `po-r${turn}-${suffix}`,
      orderedTurn: turn,
      arrivalTurn,
      supplierId,
      supplierName,
      boxes: effBoxes,
      labels: effLabels,
    });
  };

  pushOrder('b1', purchEval.boxPrimary.supplier?.id, purchEval.boxPrimary.supplier?.name, purchEval.boxPrimary.arrivalTurn, purchEval.boxPrimary.quantity, 0);
  pushOrder('b2', purchEval.boxSecondary.supplier?.id, purchEval.boxSecondary.supplier?.name, purchEval.boxSecondary.arrivalTurn, purchEval.boxSecondary.quantity, 0);
  pushOrder('l1', purchEval.labelPrimary.supplier?.id, purchEval.labelPrimary.supplier?.name, purchEval.labelPrimary.arrivalTurn, 0, purchEval.labelPrimary.quantity);
  pushOrder('l2', purchEval.labelSecondary.supplier?.id, purchEval.labelSecondary.supplier?.name, purchEval.labelSecondary.arrivalTurn, 0, purchEval.labelSecondary.quantity);

  const nextActiveConstruction =
    purchEval.validUpgradeId !== 'none'
      ? {
          type: purchEval.validUpgradeId,
          arrivalTurn: turn + GAME_CONFIG.purchasing.warehouseUpgrades[purchEval.validUpgradeId].constructionTurns,
        }
      : state.purchasing.activeConstruction;

  const purchasingTotalCost =
    orderCost +
    purchEval.qaAuditCost +
    purchEval.expediteCost +
    purchEval.warehouseUpgradeCost +
    purchEval.storage.totalStorageCost;

  // 3. Sales & Logistics settlement against Round T pre-realized demand
  const activeScenario = privateState.activeRoundDemandScenario;
  const actualDemand = activeScenario.actualDemand;
  const unitsSold = Math.min(actualDemand, state.inventory.finishedProducts, logEval.totalDelivered);
  const lostSales = Math.max(0, actualDemand - unitsSold);
  const serviceLevel = actualDemand > 0 ? unitsSold / actualDemand : 1;

  const activeSla = getSlaSpec(state.sales.currentSlaTier);
  const slaMet = serviceLevel >= activeSla.targetFillRate;
  const eventPriceBonus = state.activeEvent?.effects.priceBonusPerUnit ?? 0;
  const realizedUnitPrice =
    state.sales.currentPrice + eventPriceBonus + (slaMet ? activeSla.priceBonusPerUnit : 0);
  const revenue = Math.round(unitsSold * realizedUnitPrice);

  const forecastError = Math.abs(actualDemand - state.sales.currentForecast);
  const forecastAccuracy = calculateForecastAccuracy(state.sales.currentForecast, actualDemand);
  const forecastVarianceFee = calculateForecastVarianceFee(state.sales.currentForecast, actualDemand);
  const salesPromoCost = getPromoSpec(state.sales.currentPromoTier).cost;
  const lostSalesPenalty = Math.round(lostSales * activeSla.lostSalesPenaltyPerUnit);
  const fixedOverhead = GAME_CONFIG.core.fixedOverheadPerRound;

  const endingInventory = {
    boxes: state.inventory.boxes,
    labels: state.inventory.labels,
    finishedProducts: Math.max(0, state.inventory.finishedProducts - unitsSold),
  };

  const isFinalRound = turn >= state.totalTurns;
  const salvageValue = isFinalRound ? computeInventoryBookValue(endingInventory) : 0;

  const operatingCostsBeforeInterest =
    productionTotalCost +
    purchasingTotalCost +
    logEval.totalLogisticsCost +
    salesPromoCost +
    fixedOverhead +
    forecastVarianceFee +
    lostSalesPenalty;

  const cashBeforeInterest = state.financials.cash + revenue + salvageValue - operatingCostsBeforeInterest;
  const overdraftInterest =
    cashBeforeInterest < 0
      ? Math.round(Math.abs(cashBeforeInterest) * GAME_CONFIG.core.overdraftInterestRate)
      : 0;

  const totalCosts = operatingCostsBeforeInterest + overdraftInterest;
  const roundProfitLoss = revenue + salvageValue - totalCosts;
  const newCash = state.financials.cash + roundProfitLoss;
  const newNetWorth = newCash;
  const newInvValue = isFinalRound ? 0 : computeInventoryBookValue(endingInventory);
  const newEquity = newCash + newInvValue;

  // Bullwhip tracking: upstream total material order batch (average of box + label orders) vs realized demand
  const avgOrderedBatch = Math.round(
    (purchEval.boxPrimary.quantity +
      purchEval.boxSecondary.quantity +
      purchEval.labelPrimary.quantity +
      purchEval.labelSecondary.quantity) /
      2
  );
  const nextOrderSeries = [...state.metrics.orderSeries, avgOrderedBatch];
  const nextDemandSeries = [...state.metrics.demandSeries, actualDemand];
  const bullwhipRatio = calculateBullwhipRatio(nextOrderSeries, nextDemandSeries);

  // Structured alerts & Causal Root-Cause Attribution
  const alerts: RoundAlert[] = [];
  if (state.activeEvent) {
    alerts.push({
      type: 'info',
      category: 'event',
      title: `Market Event: ${state.activeEvent.title}`,
      message: state.activeEvent.summary,
    });
  }
  if (shiftExec.crisis) {
    alerts.push({
      type: 'crisis',
      category: 'production',
      title: `Plant Disruption: ${shiftExec.crisis.name}`,
      message: shiftExec.crisis.effect,
    });
  }
  if (purchCrisis) {
    alerts.push({
      type: 'crisis',
      category: 'purchasing',
      title: `Supply Disruption: ${purchCrisis.name}`,
      message: purchCrisis.effect,
    });
  }
  if (lostSales > 0) {
    alerts.push({
      type: 'warning',
      category: 'logistics',
      title: slaMet ? 'Unfulfilled Demand' : 'SLA Breach & Lost Sales',
      message: `${lostSales.toLocaleString()} units missed (₺${lostSalesPenalty.toLocaleString()} penalty at ₺${activeSla.lostSalesPenaltyPerUnit}/u).`,
    });
  }
  if (state.sales.currentSlaTier === 'priority' && slaMet) {
    alerts.push({
      type: 'positive',
      category: 'sales',
      title: 'Priority B2B SLA Bonus Earned',
      message: `${(serviceLevel * 100).toFixed(1)}% fill rate unlocked +₺${activeSla.priceBonusPerUnit.toFixed(2)}/u contract bonus.`,
    });
  }
  if (purchEval.storage.overflowPenalty > 0) {
    alerts.push({
      type: 'warning',
      category: 'purchasing',
      title: 'Warehouse Overflow',
      message: `${purchEval.storage.overCapacity.toLocaleString()} excess units incurred ₺${purchEval.storage.overflowPenalty.toLocaleString()} aisle penalty.`,
    });
  }
  if (overdraftInterest > 0) {
    alerts.push({
      type: 'warning',
      category: 'finance',
      title: 'Working-Capital Credit Line Drawn',
      message: `Negative cash balance triggered ₺${overdraftInterest.toLocaleString()} financing interest (4%).`,
    });
  }

  const causalInsights = buildCausalInsights({
    revenue,
    unitsSold,
    actualDemand,
    lostSales,
    lostSalesPenalty,
    slaMet,
    slaTier: state.sales.currentSlaTier,
    forecastAccuracy,
    forecastVarianceFee,
    overtimeCost: shiftExec.overtimeCost,
    scrap: shiftExec.scrap,
    overflowPenalty: purchEval.storage.overflowPenalty,
    bundleDiscount: purchEval.bundleDiscount,
    outsourcedCost: logEval.outsourcedCost,
    logisticsEfficiency: logEval.efficiency,
    overdraftInterest,
  });

  const results: RoundResults = {
    turn,
    activeEvent: state.activeEvent,
    sales: {
      forecast: state.sales.currentForecast,
      forecastMethod: state.sales.currentForecastMethod,
      nextForecast: salesInput.forecast,
      actualDemand,
      unitsSold,
      lostSales,
      serviceLevel,
      forecastError,
      forecastAccuracy,
      unitPrice: realizedUnitPrice,
      slaTier: state.sales.currentSlaTier,
      slaMet,
      promoTier: state.sales.currentPromoTier,
      promoCost: salesPromoCost,
      revenue,
    },
    production: {
      ...shiftExec,
      nextMPS: prodInput.mpsQuantity,
      capacityCapexCost,
      totalCost: productionTotalCost,
    },
    purchasing: {
      boxesOrdered: purchEval.boxPrimary.quantity + purchEval.boxSecondary.quantity,
      labelsOrdered: purchEval.labelPrimary.quantity + purchEval.labelSecondary.quantity,
      orderCost,
      bundleDiscount: purchEval.bundleDiscount,
      holdingCost: purchEval.storage.holdingCost,
      overflowPenalty: purchEval.storage.overflowPenalty,
      expediteCost: purchEval.expediteCost,
      qaAuditCost: purchEval.qaAuditCost,
      upgradeCost: purchEval.warehouseUpgradeCost,
      totalCost: purchasingTotalCost,
      endingBoxes: endingInventory.boxes,
      endingLabels: endingInventory.labels,
      crisis: purchCrisis,
    },
    logistics: {
      truckCount: logEval.routes.length,
      routeDistance: logEval.totalDistance,
      fleetDelivered: logEval.fleetDelivered,
      outsourcedDelivered: logEval.outsourcedUnits,
      totalDelivered: logEval.totalDelivered,
      routeCost: logEval.adjustedFleetRouteCost,
      outsourcedCost: logEval.outsourcedCost,
      truckCapexCost: logEval.truckCapexCost,
      totalCost: logEval.totalLogisticsCost,
      efficiency: logEval.efficiency,
      customerCount: logEval.customerCount,
    },
    financials: {
      revenue,
      salvageValue,
      productionCost: productionTotalCost,
      purchasingCost: purchasingTotalCost,
      logisticsCost: logEval.totalLogisticsCost,
      salesPromoCost,
      fixedOverhead,
      forecastVarianceFee,
      lostSalesPenalty,
      overdraftInterest,
      totalCosts,
      roundProfitLoss,
      cash: newCash,
      inventoryValue: newInvValue,
      totalEquity: newEquity,
      netWorth: newNetWorth,
      netWorthDelta: roundProfitLoss,
    },
    bullwhipRatio,
    alerts,
    causalInsights,
  };

  const nextCrisisLog = [...state.crisisLog];
  if (purchCrisis) {
    nextCrisisLog.push({ turn, role: 'Purchasing', crisis: purchCrisis });
  }

  // Save next round's committed plans onto the resolved state so advanceToNextRound (or post-vote advance) can activate them cleanly
  const resolvedState: PublicGameState = {
    ...state,
    inventory: endingInventory,
    capacity: {
      ...state.capacity,
      pendingExpansion: nextPendingCapacity,
    },
    sales: {
      ...state.sales,
      // Store next round's locked commercial params until advanceToNextRound activates them
      currentForecast: salesInput.forecast,
      currentForecastMethod: salesInput.forecastMethod,
      currentPrice: salesInput.unitPrice,
      currentPromoTier: salesInput.promoTier,
      currentSlaTier: salesInput.slaTier,
      lastPromoTurn:
        state.sales.currentPromoTier !== 'none' ? turn : state.sales.lastPromoTurn,
      demandHistory: [...state.sales.demandHistory, { turn, demand: actualDemand }].slice(-12),
      forecastHistory: [
        ...state.sales.forecastHistory,
        {
          turn,
          forecast: state.sales.currentForecast,
          forecastMethod: state.sales.currentForecastMethod,
          actualDemand,
          unitsSold,
          accuracy: forecastAccuracy,
          unitPrice: realizedUnitPrice,
          slaTier: state.sales.currentSlaTier,
          slaMet,
          revenue,
        },
      ],
      totalRevenue: state.sales.totalRevenue + revenue,
    },
    production: {
      ...state.production,
      currentGoalMPS: prodInput.mpsQuantity,
      currentMaintenanceTier: prodInput.maintenanceTier,
      currentQualityTier: prodInput.qualityTier,
      history: [
        ...state.production.history,
        {
          turn,
          plannedMPS: shiftExec.plannedMPS,
          effectiveMPS: shiftExec.effectiveMPS,
          actualProduction: shiftExec.actualProduction,
          scrap: shiftExec.scrap,
          oee: shiftExec.oee,
          overtimeUnits: shiftExec.overtimeUnits,
          totalCost: productionTotalCost,
          crisisName: shiftExec.crisis?.name ?? null,
        },
      ],
      totalCost: state.production.totalCost + productionTotalCost,
    },
    purchasing: {
      ...state.purchasing,
      pendingOrders: updatedPendingOrders,
      activeConstruction: nextActiveConstruction,
      history: [
        ...state.purchasing.history,
        {
          turn,
          boxesOrdered: results.purchasing.boxesOrdered,
          labelsOrdered: results.purchasing.labelsOrdered,
          orderCost,
          holdingCost: purchEval.storage.holdingCost,
          overflowPenalty: purchEval.storage.overflowPenalty,
          expediteCost: purchEval.expediteCost,
          qaAuditCost: purchEval.qaAuditCost,
          upgradeCost: purchEval.warehouseUpgradeCost,
          totalCost: purchasingTotalCost,
          crisisName: purchCrisis?.name ?? null,
        },
      ],
      totalCost: state.purchasing.totalCost + purchasingTotalCost,
      totalHoldingCost: state.purchasing.totalHoldingCost + purchEval.storage.totalStorageCost,
    },
    logistics: {
      ownedFleet: logEval.newOwnedFleet,
      history: [
        ...state.logistics.history,
        {
          turn,
          truckCount: logEval.routes.length,
          routeDistance: logEval.totalDistance,
          fleetDelivered: logEval.fleetDelivered,
          outsourcedDelivered: logEval.outsourcedUnits,
          totalDelivered: logEval.totalDelivered,
          routeCost: logEval.adjustedFleetRouteCost,
          outsourcedCost: logEval.outsourcedCost,
          truckCapexCost: logEval.truckCapexCost,
          totalCost: logEval.totalLogisticsCost,
          efficiency: logEval.efficiency,
          customerCount: logEval.customerCount,
        },
      ],
      totalCost: state.logistics.totalCost + logEval.totalLogisticsCost,
    },
    financials: {
      ...state.financials,
      cash: newCash,
      inventoryValue: newInvValue,
      netWorth: newNetWorth,
      cumulativeOverdraftInterest: state.financials.cumulativeOverdraftInterest + overdraftInterest,
      revenueHistory: [
        ...state.financials.revenueHistory,
        { turn, sales: revenue, salvage: salvageValue, total: revenue + salvageValue },
      ],
      costHistory: [
        ...state.financials.costHistory,
        {
          turn,
          production: productionTotalCost,
          purchasing: purchasingTotalCost,
          logistics: logEval.totalLogisticsCost,
          salesPromo: salesPromoCost,
          fixedOverhead,
          forecastVarianceFee,
          lostSalesPenalty,
          overdraftInterest,
          investmentCapex: 0,
          total: totalCosts,
        },
      ],
      netWorthHistory: [
        ...state.financials.netWorthHistory,
        { turn, netWorth: newNetWorth, cash: newCash, equity: newEquity },
      ],
    },
    metrics: {
      orderSeries: nextOrderSeries,
      demandSeries: nextDemandSeries,
      bullwhipRatio,
    },
    crisisLog: nextCrisisLog,
    lastRoundResults: results,
  };

  const needsVote =
    !isFinalRound &&
    isInvestmentVoteTurn(turn, state.totalTurns) &&
    state.investment.lastVoteTurn !== turn;

  return {
    resolvedState,
    privateState,
    results,
    needsVote,
    isCompleted: isFinalRound,
  };
}

export function advanceToNextRound(
  resolvedState: PublicGameState,
  privateState: PrivateGameState
): { publicState: PublicGameState; privateState: PrivateGameState } {
  const nextTurn = resolvedState.currentTurn + 1;

  // 1. Receive arriving raw material shipments
  const arrivedThisTurn: PendingPurchaseOrder[] = [];
  const stillPending: PendingPurchaseOrder[] = [];
  let arrivedBoxes = 0;
  let arrivedLabels = 0;

  for (const order of resolvedState.purchasing.pendingOrders) {
    if (order.arrivalTurn <= nextTurn) {
      arrivedBoxes += order.boxes;
      arrivedLabels += order.labels;
      arrivedThisTurn.push(order);
    } else {
      stillPending.push(order);
    }
  }

  // 2. Complete finished Warehouse construction & Capacity expansion
  let warehouseCapacity = resolvedState.purchasing.warehouseCapacity;
  let holdingCostBox = resolvedState.purchasing.holdingCostBox;
  let holdingCostLabel = resolvedState.purchasing.holdingCostLabel;
  let upgradeCount = resolvedState.purchasing.upgradeCount;
  let activeConstruction = resolvedState.purchasing.activeConstruction;

  if (activeConstruction && activeConstruction.arrivalTurn <= nextTurn) {
    const spec = GAME_CONFIG.purchasing.warehouseUpgrades[activeConstruction.type];
    warehouseCapacity = Math.round(warehouseCapacity * (1 + spec.capacityBoost));
    holdingCostBox = Math.round(holdingCostBox * (1 - spec.holdingCostReduction) * 100) / 100;
    holdingCostLabel = Math.round(holdingCostLabel * (1 - spec.holdingCostReduction) * 100) / 100;
    upgradeCount += 1;
    activeConstruction = null;
  }

  let baseCapacity = resolvedState.capacity.base;
  let pendingExpansion = resolvedState.capacity.pendingExpansion;
  if (pendingExpansion && pendingExpansion.arrivalTurn <= nextTurn) {
    baseCapacity += pendingExpansion.increase;
    pendingExpansion = null;
  }

  // 3. Expire completed strategic board investment
  let activeInvestment = resolvedState.investment.activeInvestment;
  const invHistory = [...resolvedState.investment.history];
  if (activeInvestment && activeInvestment.endTurn <= nextTurn) {
    invHistory.push(activeInvestment);
    activeInvestment = null;
  }

  // 4. Reveal Round T+1 active event & Round T+2 bulletin
  const { activeEvent, upcomingEvent, visibleMarketEvents } = getVisibleEventsForTurn(
    privateState.fullEventSchedule,
    nextTurn,
    resolvedState.totalTurns
  );

  // 5. Realize Round T+1 demand scenario & Anatolian city allocations
  const invEffects = activeInvestment && nextTurn < activeInvestment.endTurn ? activeInvestment.effects : null;
  const hasConsecutivePromoDip =
    resolvedState.sales.currentPromoTier !== 'none' &&
    resolvedState.sales.lastPromoTurn === resolvedState.currentTurn;

  const nextDemandScenario = resolveDemandScenario({
    seed: privateState.seed,
    round: nextTurn,
    demandHistory: resolvedState.sales.demandHistory,
    unitPrice: resolvedState.sales.currentPrice,
    promoTier: resolvedState.sales.currentPromoTier,
    hasConsecutivePromoDip,
    variabilityReduction: invEffects?.demandVariabilityReduction ?? 0,
    activeEvent,
  });

  const nextActiveDemands = generateActiveDemands(
    nextDemandScenario.actualDemand,
    `${privateState.seed}:active-demands:${nextTurn}`
  );

  const preShiftState: PublicGameState = {
    ...resolvedState,
    currentTurn: nextTurn,
    activeEvent,
    upcomingEvent,
    visibleMarketEvents,
    activeDemands: nextActiveDemands,
    inventory: {
      boxes: resolvedState.inventory.boxes + arrivedBoxes,
      labels: resolvedState.inventory.labels + arrivedLabels,
      finishedProducts: resolvedState.inventory.finishedProducts,
    },
    capacity: {
      ...resolvedState.capacity,
      base: baseCapacity,
      pendingExpansion,
    },
    purchasing: {
      ...resolvedState.purchasing,
      pendingOrders: stillPending,
      arrivedThisTurn,
      warehouseCapacity,
      holdingCostBox,
      holdingCostLabel,
      upgradeCount,
      activeConstruction,
    },
    investment: {
      ...resolvedState.investment,
      activeInvestment,
      history: invHistory,
    },
  };

  // 6. Automatically execute Round T+1's locked factory shift at t = 0
  const shiftResult = executeScheduledProductionRun(preShiftState, privateState.seed);
  const nextCrisisLog = shiftResult.crisisEntry
    ? [...preShiftState.crisisLog, shiftResult.crisisEntry]
    : preShiftState.crisisLog;

  const nextPublicState: PublicGameState = {
    ...preShiftState,
    inventory: shiftResult.nextInventory,
    financials: {
      ...preShiftState.financials,
      inventoryValue: computeInventoryBookValue(shiftResult.nextInventory),
    },
    production: {
      ...preShiftState.production,
      currentExecution: shiftResult.execution,
    },
    crisisLog: nextCrisisLog,
  };

  return {
    publicState: nextPublicState,
    privateState: {
      ...privateState,
      activeRoundDemandScenario: nextDemandScenario,
    },
  };
}

export function resolveTeamInvestmentVote(
  votes: Partial<Record<string, InvestmentId | 'skip'>>,
  state: PublicGameState,
  seed: string
): ActiveInvestment | null {
  const counts: Record<string, number> = {};
  Object.values(votes).forEach((choice) => {
    const key = choice || 'skip';
    counts[key] = (counts[key] || 0) + 1;
  });

  const entries = Object.entries(counts);
  if (!entries.length) return null;

  const maxVotes = Math.max(...entries.map(([, c]) => c));
  const leaders = entries
    .filter(([, c]) => c === maxVotes)
    .map(([id]) => id)
    .sort();

  let winningId = leaders[0];
  if (leaders.length > 1) {
    const rng = createSeededRandom(`${seed}:vote:${state.currentTurn}`);
    winningId = leaders[Math.floor(rng() * leaders.length)];
  }

  if (winningId === 'skip') return null;
  const option = GAME_CONFIG.investment.options.find((o) => o.id === winningId);
  if (!option) return null;

  const startTurn = state.currentTurn + 1;
  return {
    ...option,
    startTurn,
    endTurn: startTurn + option.duration,
  };
}

export function applyInvestmentVoteAndAdvance(
  state: PublicGameState,
  privateState: PrivateGameState,
  chosen: ActiveInvestment | null
): { publicState: PublicGameState; privateState: PrivateGameState } {
  const costHistory = state.financials.costHistory.map((c) => ({ ...c }));
  let newCash = state.financials.cash;
  const netWorthHistory = state.financials.netWorthHistory.map((n) => ({ ...n }));

  if (chosen) {
    const idx = costHistory.findIndex((c) => c.turn === state.currentTurn);
    if (idx !== -1) {
      costHistory[idx] = {
        ...costHistory[idx],
        investmentCapex: costHistory[idx].investmentCapex + chosen.cost,
        total: costHistory[idx].total + chosen.cost,
      };
    }
    newCash -= chosen.cost;
    const nwIdx = netWorthHistory.findIndex((n) => n.turn === state.currentTurn);
    if (nwIdx !== -1) {
      netWorthHistory[nwIdx] = {
        ...netWorthHistory[nwIdx],
        netWorth: newCash,
        cash: newCash,
        equity: newCash + state.financials.inventoryValue,
      };
    }
  }

  const nextHistory = [...state.investment.history];
  if (state.investment.activeInvestment) {
    nextHistory.push(state.investment.activeInvestment);
  }

  const stateWithVote: PublicGameState = {
    ...state,
    investment: {
      activeInvestment: chosen,
      history: nextHistory,
      lastVoteTurn: state.currentTurn,
    },
    financials: {
      ...state.financials,
      cash: newCash,
      netWorth: newCash,
      costHistory,
      netWorthHistory,
    },
  };

  return advanceToNextRound(stateWithVote, privateState);
}

function buildCausalInsights(params: {
  revenue: number;
  unitsSold: number;
  actualDemand: number;
  lostSales: number;
  lostSalesPenalty: number;
  slaMet: boolean;
  slaTier: string;
  forecastAccuracy: number;
  forecastVarianceFee: number;
  overtimeCost: number;
  scrap: number;
  overflowPenalty: number;
  bundleDiscount: number;
  outsourcedCost: number;
  logisticsEfficiency: number;
  overdraftInterest: number;
}): CausalInsight[] {
  const insights: CausalInsight[] = [];

  if (params.slaTier === 'priority' && params.slaMet) {
    insights.push({
      direction: 'positive',
      department: 'sales',
      headline: 'Priority SLA premium captured',
      impactAmount: Math.round(params.unitsSold * 3.5),
      detail: `Fulfilled ${params.unitsSold.toLocaleString()} / ${params.actualDemand.toLocaleString()} units above the 97% SLA threshold.`,
    });
  } else if (params.forecastAccuracy >= 0.94) {
    insights.push({
      direction: 'positive',
      department: 'sales',
      headline: 'Sharp demand forecast precision',
      impactAmount: 0,
      detail: `${(params.forecastAccuracy * 100).toFixed(1)}% accuracy avoided forecast variance fees and steadied upstream MPS.`,
    });
  }

  if (params.bundleDiscount > 0) {
    insights.push({
      direction: 'positive',
      department: 'purchasing',
      headline: 'Same-supplier bundle rebate',
      impactAmount: params.bundleDiscount,
      detail: `Saved ₺${params.bundleDiscount.toLocaleString()} by consolidating primary box and label orders.`,
    });
  }

  if (params.lostSales > 0) {
    insights.push({
      direction: 'negative',
      department: 'logistics',
      headline: 'Stockout / fulfillment shortfall',
      impactAmount: -params.lostSalesPenalty,
      detail: `${params.lostSales.toLocaleString()} unfulfilled units cost ₺${params.lostSalesPenalty.toLocaleString()} in direct penalties plus missed margin.`,
    });
  }

  if (params.overflowPenalty > 0) {
    insights.push({
      direction: 'negative',
      department: 'purchasing',
      headline: 'Warehouse capacity overflow',
      impactAmount: -params.overflowPenalty,
      detail: `Excess raw stock incurred ₺${params.overflowPenalty.toLocaleString()} aisle-overflow penalties; stagger lead times or expand racks.`,
    });
  }

  if (params.overtimeCost > 0) {
    insights.push({
      direction: 'negative',
      department: 'production',
      headline: 'Overtime shift premium paid',
      impactAmount: -params.overtimeCost,
      detail: `Running beyond regular capacity cost ₺${params.overtimeCost.toLocaleString()} at ₺18.50/u; compare against permanent CapEx.`,
    });
  }

  if (params.forecastVarianceFee > 0) {
    insights.push({
      direction: 'negative',
      department: 'sales',
      headline: 'Forecast planning variance fee',
      impactAmount: -params.forecastVarianceFee,
      detail: `Forecast miss beyond 5% tolerance incurred ₺${params.forecastVarianceFee.toLocaleString()} in schedule expediting fees.`,
    });
  }

  if (params.overdraftInterest > 0) {
    insights.push({
      direction: 'negative',
      department: 'finance',
      headline: 'Working-capital overdraft interest',
      impactAmount: -params.overdraftInterest,
      detail: `Negative cash balance cost ₺${params.overdraftInterest.toLocaleString()} (4% financing rate).`,
    });
  }

  return insights.slice(0, 4);
}

export function evaluateTeamPerformance(state: PublicGameState): PerformanceEvaluation {
  const totalTurns = state.totalTurns;
  const startingCapital = state.financials.startingCapital;
  const netGain = state.financials.netWorth - startingCapital;

  // Target gain scales fairly with campaign length (~₺12,500/round = 100 financial score)
  const targetGain = totalTurns * 12500;
  const financialScore = Math.max(0, Math.min(100, 50 + (netGain / Math.max(1, targetGain)) * 50));

  const fh = state.sales.forecastHistory;
  const avgForecastAccuracy = fh.length
    ? fh.reduce((s, h) => s + h.accuracy, 0) / fh.length
    : 1;
  const totalDemand = fh.reduce((s, h) => s + h.actualDemand, 0);
  const totalSold = fh.reduce((s, h) => s + h.unitsSold, 0);
  const serviceLevel = totalDemand > 0 ? Math.min(1, totalSold / totalDemand) : 1;

  const ph = state.production.history.filter((h) => h.plannedMPS > 0);
  const avgOee = ph.length ? ph.reduce((s, h) => s + h.oee, 0) / ph.length : 0.78;

  const lh = state.logistics.history.filter((h) => h.totalDelivered > 0);
  const avgLogisticsEff = lh.length
    ? lh.reduce((s, h) => s + h.efficiency, 0) / lh.length
    : 0.78;

  const bw = state.metrics.bullwhipRatio;
  // Standard deviation amplitude ratio: <= 1.2x = 100pts; 2.5x = 68pts; >= 5.5x = 10pts
  const bullwhipScore =
    bw === null ? 80 : Math.max(10, Math.min(100, Math.round(100 - Math.max(0, bw - 1.2) * 21)));

  const compositeScore = Math.round(
    financialScore * 0.4 +
      serviceLevel * 100 * 0.2 +
      avgForecastAccuracy * 100 * 0.15 +
      ((avgOee * 0.5 + avgLogisticsEff * 0.5) * 100) * 0.15 +
      bullwhipScore * 0.1
  );

  let grade: PerformanceEvaluation['grade'];
  if (compositeScore >= 84 && state.financials.netWorth >= startingCapital + totalTurns * 8000) {
    grade = { letter: 'A', color: '#1E7E4E', desc: 'Executive-level end-to-end S&OP execution' };
  } else if (compositeScore >= 73 && state.financials.netWorth >= startingCapital + totalTurns * 3500) {
    grade = { letter: 'B', color: '#1F7A6B', desc: 'Disciplined margins, reliable fill rate, low bullwhip' };
  } else if (compositeScore >= 60 && state.financials.netWorth >= startingCapital) {
    grade = { letter: 'C', color: '#B4690E', desc: 'Profitable run with measurable room to tighten operations' };
  } else if (compositeScore >= 46 || state.financials.netWorth >= startingCapital * 0.75) {
    grade = { letter: 'D', color: '#C84B24', desc: 'Margin leakage across stockouts, overtime, or holding costs' };
  } else {
    grade = { letter: 'F', color: '#C23B32', desc: 'Sustained cash burn — revisit pricing, capacity & safety stock' };
  }

  const takeaways: PerformanceEvaluation['takeaways'] = [];
  if (serviceLevel >= 0.94) {
    takeaways.push({
      type: 'strength',
      title: 'High customer fulfillment',
      detail: `Delivered ${(serviceLevel * 100).toFixed(1)}% of Anatolian demand across ${totalTurns} rounds.`,
    });
  } else {
    takeaways.push({
      type: 'improve',
      title: 'Close fulfillment gaps',
      detail: `Fill rate averaged ${(serviceLevel * 100).toFixed(1)}%. Align MPS, safety stock, and 3PL overflow capacity.`,
    });
  }

  if (bw !== null && bw <= 1.35) {
    takeaways.push({
      type: 'strength',
      title: 'Bullwhip dampened',
      detail: `Order-to-demand variance ratio stayed controlled at ${bw.toFixed(2)}x.`,
    });
  } else if (bw !== null) {
    takeaways.push({
      type: 'improve',
      title: 'Upstream bullwhip oscillation',
      detail: `Bullwhip ratio reached ${bw.toFixed(2)}x. Smooth procurement cadence using Holt's trend and steady ROP.`,
    });
  }

  if (avgForecastAccuracy >= 0.9) {
    takeaways.push({
      type: 'strength',
      title: 'Accurate demand sensing',
      detail: `Forecast precision averaged ${(avgForecastAccuracy * 100).toFixed(1)}%, keeping variance fees minimal.`,
    });
  } else {
    takeaways.push({
      type: 'improve',
      title: 'Tighten demand forecasting',
      detail: `Accuracy averaged ${(avgForecastAccuracy * 100).toFixed(1)}%. Holt's Double Exponential Smoothing tracks upward trends better than raw MA.`,
    });
  }

  if (state.financials.cumulativeOverdraftInterest > 0) {
    takeaways.push({
      type: 'improve',
      title: 'Working-capital liquidity strain',
      detail: `Paid ₺${state.financials.cumulativeOverdraftInterest.toLocaleString()} in overdraft interest. Pace CapEx and bulk buys with cash inflow.`,
    });
  }

  return {
    compositeScore,
    financialScore: Math.round(financialScore),
    serviceLevel,
    avgForecastAccuracy,
    avgOee,
    avgLogisticsEff,
    bullwhipRatio: bw,
    bullwhipScore,
    netGain,
    grade,
    takeaways,
  };
}
