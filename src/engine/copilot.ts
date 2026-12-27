import { GAME_CONFIG } from './config';
import { calculateHoltTrend, projectCommercialOutcome } from './forecasting';
import { getActiveCustomers, suggestRouteClarkeWright } from './logistics';
import { getAvailableCapacity } from './production';
import { evaluatePurchasingPlan } from './purchasing';
import type {
  LogisticsDecisionInput,
  ProductionDecisionInput,
  PublicGameState,
  PurchasingDecisionInput,
  RoleId,
  SalesDecisionInput,
} from './types';

export interface CopilotDecisions {
  sales: SalesDecisionInput;
  production: ProductionDecisionInput;
  purchasing: PurchasingDecisionInput;
  logistics: LogisticsDecisionInput;
}

// Deterministic AI Co-Pilot planner used for 1-3 player teams, single-role practice,
// and instructor deadlock recovery. Makes disciplined IE decisions without cheating.
export function computeAiCopilotDecision<R extends RoleId>(
  state: PublicGameState,
  role: R
): CopilotDecisions[R] {
  if (role === 'sales') {
    const holt = calculateHoltTrend(state.sales.demandHistory);
    const cap = getAvailableCapacity(state, state.currentTurn + 1);
    const fgSurplus = state.inventory.finishedProducts - state.sales.currentForecast;
    // Price dynamically around capacity & finished-goods balance
    let targetPrice: number = GAME_CONFIG.sales.basePrice;
    if (fgSurplus > 500) targetPrice = 56;
    else if (holt.forecast > cap.totalCapacity * 1.05) targetPrice = 63;

    const draftInput: SalesDecisionInput = {
      forecast: holt.forecast,
      forecastMethod: 'holt_trend',
      holtAlpha: 0.35,
      holtBeta: 0.25,
      unitPrice: targetPrice,
      promoTier: 'none',
      slaTier: state.inventory.finishedProducts >= state.sales.currentForecast ? 'priority' : 'standard',
    };
    const projection = projectCommercialOutcome(state, draftInput, state.upcomingEvent);
    return {
      ...draftInput,
      forecast: projection.expectedMarketDemand,
    } as CopilotDecisions[R];
  }

  if (role === 'production') {
    const holt = calculateHoltTrend(state.sales.demandHistory);
    const cap = getAvailableCapacity(state, state.currentTurn + 1);
    const expectedFGAfterRound = Math.max(0, state.inventory.finishedProducts - state.sales.currentForecast);
    const desiredOutput = Math.max(0, holt.forecast + 250 - expectedFGAfterRound);
    const mps = Math.min(cap.totalCapacity, Math.round(desiredOutput / 0.99));

    const shouldExpand =
      !state.capacity.pendingExpansion &&
      state.currentTurn <= state.totalTurns - 3 &&
      state.financials.cash > 65000 &&
      holt.forecast > cap.regularCapacity * 1.15;

    return {
      mpsQuantity: mps,
      maintenanceTier: mps > 800 ? 'scheduled' : 'reactive',
      qualityTier: mps > 1000 ? 'spc' : 'standard',
      capacityExpansion: shouldExpand ? 'medium' : 'none',
    } as CopilotDecisions[R];
  }

  if (role === 'purchasing') {
    const holt = calculateHoltTrend(state.sales.demandHistory);
    const preview = evaluatePurchasingPlan(state, {}, holt.forecast);
    const boxAdv = preview.advice.boxes;
    const labelAdv = preview.advice.labels;

    // Bundle from same supplier when both need restocking to capture 10% savings
    const boxSupId = boxAdv.supplier?.id ?? null;
    const labelSupId =
      labelAdv.recommendedQ > 0
        ? boxSupId ?? labelAdv.supplier?.id ?? null
        : null;

    return {
      boxPrimary: {
        supplierId: boxAdv.recommendedQ > 0 ? boxSupId : null,
        quantity: boxAdv.recommendedQ,
      },
      labelPrimary: {
        supplierId: labelAdv.recommendedQ > 0 ? labelSupId : null,
        quantity: labelAdv.recommendedQ,
      },
      qaAudit: boxAdv.recommendedQ + labelAdv.recommendedQ >= 1600,
      expediteOrderId: null,
      warehouseUpgrade:
        !state.purchasing.activeConstruction &&
        preview.projectedPeakStock > state.purchasing.warehouseCapacity * 0.95 &&
        state.currentTurn <= state.totalTurns - 4 &&
        state.financials.cash > 45000
          ? 'normal'
          : 'none',
    } as CopilotDecisions[R];
  }

  // Logistics AI Co-Pilot: Clarke-Wright + 2-Opt across owned trucks, 3PL for remaining high-value cities
  const customers = getActiveCustomers(state);
  const assigned = new Set<string>();
  const routes: LogisticsDecisionInput['routes'] = [];
  const fleetSorted = [...state.logistics.ownedFleet].sort(
    (a, b) => GAME_CONFIG.logistics.truckTypes[b.type].capacity - GAME_CONFIG.logistics.truckTypes[a.type].capacity
  );

  let remainingGoods = state.inventory.finishedProducts;
  for (const truck of fleetSorted) {
    if (remainingGoods <= 0) break;
    const suggestion = suggestRouteClarkeWright(truck.type, customers, assigned, 70, true);
    if (suggestion.stops.length > 0) {
      suggestion.stops.forEach((id) => assigned.add(id));
      const delivered = suggestion.stops.reduce(
        (sum, id) => sum + (state.activeDemands[id] || 0),
        0
      );
      remainingGoods -= delivered;
      routes.push({ truckId: truck.id, stops: suggestion.stops, speed: 70 });
    }
  }

  // Outsource remaining reachable cities up to finished goods cap via 3PL if margin justifies ₺16/u
  const outsourcedCityIds: string[] = [];
  const remainingCities = customers
    .filter((c) => c.demand > 0 && !assigned.has(c.id))
    .sort((a, b) => b.demand - a.demand);
  for (const city of remainingCities) {
    if (remainingGoods >= city.demand) {
      outsourcedCityIds.push(city.id);
      remainingGoods -= city.demand;
    }
  }

  return {
    routes,
    outsourcedCityIds,
    buyTrucks: [],
  } as unknown as CopilotDecisions[R];
}
