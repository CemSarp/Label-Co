import { GAME_CONFIG } from './config';
import { getActiveInvestmentEffects } from './production';
import type {
  ActiveCityCustomer,
  LogisticsDecisionInput,
  OwnedTruck,
  PublicGameState,
  RoutePlanInput,
  TruckTypeId,
} from './types';

export interface EvaluatedTruckRoute {
  truckId: string;
  truckType: TruckTypeId;
  label: string;
  stops: string[];
  speed: number;
  distance: number;
  routeHours: number;
  isOverTime: boolean;
  deliveredUnits: number;
  capacity: number;
  maxStops: number;
  speedFactor: number;
  rawRouteCost: number;
  adjustedRouteCost: number;
  isValid: boolean;
  validationError: string | null;
}

export interface LogisticsPlanEvaluation {
  routes: EvaluatedTruckRoute[];
  outsourcedCityIds: string[];
  outsourcedUnits: number;
  outsourcedCost: number;
  fleetDelivered: number;
  totalDelivered: number;
  totalActiveDemand: number;
  finishedGoodsAvailable: number;
  deliverableUnits: number;
  unassignedUnits: number;
  totalDistance: number;
  rawFleetRouteCost: number;
  adjustedFleetRouteCost: number;
  discountRate: number;
  eventMultiplier: number;
  buyTrucks: TruckTypeId[];
  truckCapexCost: number;
  newOwnedFleet: OwnedTruck[];
  totalLogisticsCost: number;
  efficiency: number;
  customerCount: number;
  isValid: boolean;
  errors: string[];
}

export function calculateDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.sqrt(dx * dx + dy * dy) * GAME_CONFIG.logistics.kmPerUnit;
}

export function getActiveCustomers(state: PublicGameState): ActiveCityCustomer[] {
  return GAME_CONFIG.logistics.customers.map((c) => ({
    ...c,
    demand: Math.max(0, Math.round(state.activeDemands[c.id] || 0)),
  }));
}

export function calculateRouteDistance(
  stopIds: string[],
  customers: ActiveCityCustomer[],
  includeDepot = true
): number {
  if (!stopIds.length) return 0;
  const map = new Map(customers.map((c) => [c.id, c]));
  const depot = GAME_CONFIG.logistics.depot;
  let dist = 0;

  if (includeDepot) {
    const first = map.get(stopIds[0]);
    if (first) dist += calculateDistance(depot, first);
  }
  for (let i = 0; i < stopIds.length - 1; i++) {
    const a = map.get(stopIds[i]);
    const b = map.get(stopIds[i + 1]);
    if (a && b) dist += calculateDistance(a, b);
  }
  if (includeDepot) {
    const last = map.get(stopIds[stopIds.length - 1]);
    if (last) dist += calculateDistance(last, depot);
  }
  return Math.round(dist * 10) / 10;
}

export function getLogisticsCostFactors(state: PublicGameState) {
  const invEffects = getActiveInvestmentEffects(state);
  const discountRate = Math.min(0.4, invEffects?.transportCostReduction ?? 0);
  const eventMultiplier = state.activeEvent?.effects.logisticsCostMultiplier ?? 1;
  return { discountRate, eventMultiplier };
}

export function evaluateSingleRoute(
  truck: OwnedTruck,
  stops: string[],
  speed: number,
  customers: ActiveCityCustomer[],
  discountRate: number,
  eventMultiplier: number
): EvaluatedTruckRoute {
  const spec = GAME_CONFIG.logistics.truckTypes[truck.type];
  const cleanSpeed = Math.max(
    GAME_CONFIG.logistics.minSpeed,
    Math.min(GAME_CONFIG.logistics.maxSpeed, Math.round(speed || GAME_CONFIG.logistics.defaultSpeed))
  );
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const uniqueStops = Array.from(new Set(stops)).filter((id) => {
    const c = custMap.get(id);
    return Boolean(c && c.demand > 0);
  });

  if (uniqueStops.length === 0) {
    return {
      truckId: truck.id,
      truckType: truck.type,
      label: truck.label,
      stops: [],
      speed: cleanSpeed,
      distance: 0,
      routeHours: 0,
      isOverTime: false,
      deliveredUnits: 0,
      capacity: spec.capacity,
      maxStops: spec.maxStops,
      speedFactor: 1 + (cleanSpeed - 70) * 0.01,
      rawRouteCost: 0,
      adjustedRouteCost: 0,
      isValid: true,
      validationError: null,
    };
  }

  const distance = calculateRouteDistance(uniqueStops, customers, true);
  const speedFactor = 1 + (cleanSpeed - 70) * 0.01;
  const rawRouteCost = Math.round(spec.baseCost + distance * spec.costPerKm * speedFactor);
  const adjustedRouteCost = Math.round(rawRouteCost * (1 - discountRate) * eventMultiplier);
  const routeHours = Math.round((distance / cleanSpeed) * 10) / 10;
  const isOverTime = routeHours > GAME_CONFIG.logistics.maxRouteHours;
  const deliveredUnits = uniqueStops.reduce((sum, id) => sum + (custMap.get(id)?.demand ?? 0), 0);

  let validationError: string | null = null;
  if (deliveredUnits > spec.capacity) {
    validationError = `${truck.label} exceeds payload (${deliveredUnits}/${spec.capacity}u).`;
  } else if (uniqueStops.length > spec.maxStops) {
    validationError = `${truck.label} exceeds max stops (${uniqueStops.length}/${spec.maxStops}).`;
  } else if (isOverTime) {
    validationError = `${truck.label} exceeds ${GAME_CONFIG.logistics.maxRouteHours}h driver clock (${routeHours}h).`;
  }

  return {
    truckId: truck.id,
    truckType: truck.type,
    label: truck.label,
    stops: uniqueStops,
    speed: cleanSpeed,
    distance,
    routeHours,
    isOverTime,
    deliveredUnits,
    capacity: spec.capacity,
    maxStops: spec.maxStops,
    speedFactor,
    rawRouteCost,
    adjustedRouteCost,
    isValid: validationError === null,
    validationError,
  };
}

// 2-Opt Local Search improvement on a single tour (teaches classic TSP/VRP post-optimization)
export function improveRouteTwoOpt(
  stopIds: string[],
  customers: ActiveCityCustomer[]
): { stops: string[]; beforeKm: number; afterKm: number; savedKm: number } {
  const beforeKm = calculateRouteDistance(stopIds, customers, true);
  if (stopIds.length < 3) {
    return { stops: [...stopIds], beforeKm, afterKm: beforeKm, savedKm: 0 };
  }

  let best = [...stopIds];
  let bestDist = beforeKm;
  let improved = true;

  while (improved) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let k = i + 1; k < best.length; k++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, k + 1).reverse(),
          ...best.slice(k + 1),
        ];
        const candDist = calculateRouteDistance(candidate, customers, true);
        if (candDist + 0.1 < bestDist) {
          best = candidate;
          bestDist = candDist;
          improved = true;
        }
      }
    }
  }

  return {
    stops: best,
    beforeKm,
    afterKm: bestDist,
    savedKm: Math.max(0, Math.round((beforeKm - bestDist) * 10) / 10),
  };
}

// Clarke-Wright Savings heuristic for a single truck against unassigned active cities
export function suggestRouteClarkeWright(
  truckType: TruckTypeId,
  customers: ActiveCityCustomer[],
  alreadyAssigned: Set<string>,
  speed: number,
  applyTwoOpt = false
): { stops: string[]; clarkeWrightKm: number; optimizedKm: number; savedKm: number } {
  const spec = GAME_CONFIG.logistics.truckTypes[truckType];
  const depot = GAME_CONFIG.logistics.depot;
  const maxHours = GAME_CONFIG.logistics.maxRouteHours;
  const cleanSpeed = Math.max(GAME_CONFIG.logistics.minSpeed, Math.min(GAME_CONFIG.logistics.maxSpeed, speed));

  const pool = customers.filter((c) => c.demand > 0 && !alreadyAssigned.has(c.id));
  if (!pool.length) return { stops: [], clarkeWrightKm: 0, optimizedKm: 0, savedKm: 0 };

  let routes = pool.map((c) => ({ stops: [c.id], demand: c.demand }));
  const savings: { a: string; b: string; saving: number }[] = [];

  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const ci = pool[i];
      const cj = pool[j];
      savings.push({
        a: ci.id,
        b: cj.id,
        saving: calculateDistance(depot, ci) + calculateDistance(depot, cj) - calculateDistance(ci, cj),
      });
    }
  }
  savings.sort((x, y) => y.saving - x.saving);

  const tryMerge = (tail: string, head: string) => {
    const ri = routes.find((r) => r.stops[r.stops.length - 1] === tail);
    const rj = routes.find((r) => r.stops[0] === head);
    if (!ri || !rj || ri === rj) return false;
    const mergedStops = [...ri.stops, ...rj.stops];
    const mergedDemand = ri.demand + rj.demand;
    if (mergedDemand > spec.capacity || mergedStops.length > spec.maxStops) return false;
    if (calculateRouteDistance(mergedStops, pool, true) / cleanSpeed > maxHours) return false;

    routes = routes.filter((r) => r !== ri && r !== rj);
    routes.push({ stops: mergedStops, demand: mergedDemand });
    return true;
  };

  for (const { a, b } of savings) {
    if (!tryMerge(a, b)) tryMerge(b, a);
  }

  const valid = routes
    .filter(
      (r) =>
        r.demand <= spec.capacity &&
        r.stops.length <= spec.maxStops &&
        calculateRouteDistance(r.stops, pool, true) / cleanSpeed <= maxHours
    )
    .sort((a, b) => b.demand - a.demand);

  const cwStops = valid.length ? valid[0].stops : [];
  const cwKm = calculateRouteDistance(cwStops, customers, true);

  if (!applyTwoOpt || cwStops.length < 3) {
    return { stops: cwStops, clarkeWrightKm: cwKm, optimizedKm: cwKm, savedKm: 0 };
  }

  const opt = improveRouteTwoOpt(cwStops, customers);
  return {
    stops: opt.stops,
    clarkeWrightKm: cwKm,
    optimizedKm: opt.afterKm,
    savedKm: opt.savedKm,
  };
}

export function sanitizeLogisticsInput(
  state: PublicGameState,
  raw: Partial<LogisticsDecisionInput>
): LogisticsDecisionInput {
  const ownedMap = new Map(state.logistics.ownedFleet.map((t) => [t.id, t]));
  const seenCities = new Set<string>();
  const cleanRoutes: RoutePlanInput[] = [];

  for (const route of raw.routes || []) {
    if (!route || !ownedMap.has(route.truckId)) continue;
    if (cleanRoutes.some((r) => r.truckId === route.truckId)) continue;
    const stops: string[] = [];
    for (const stopId of route.stops || []) {
      if ((state.activeDemands[stopId] || 0) > 0 && !seenCities.has(stopId)) {
        seenCities.add(stopId);
        stops.push(stopId);
      }
    }
    cleanRoutes.push({
      truckId: route.truckId,
      stops,
      speed: Math.max(
        GAME_CONFIG.logistics.minSpeed,
        Math.min(GAME_CONFIG.logistics.maxSpeed, Math.round(Number(route.speed) || 70))
      ),
    });
  }

  const outsourcedCityIds: string[] = [];
  for (const cid of raw.outsourcedCityIds || []) {
    if ((state.activeDemands[cid] || 0) > 0 && !seenCities.has(cid)) {
      seenCities.add(cid);
      outsourcedCityIds.push(cid);
    }
  }

  const buyTrucks: TruckTypeId[] = (raw.buyTrucks || [])
    .filter((t): t is TruckTypeId => t === 'small' || t === 'big' || t === 'semi')
    .slice(0, 3); // cap at 3 trucks bought per round

  return { routes: cleanRoutes, outsourcedCityIds, buyTrucks };
}

export function evaluateLogisticsPlan(
  state: PublicGameState,
  rawInput: Partial<LogisticsDecisionInput>
): LogisticsPlanEvaluation {
  const input = sanitizeLogisticsInput(state, rawInput);
  const customers = getActiveCustomers(state);
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const { discountRate, eventMultiplier } = getLogisticsCostFactors(state);
  const ownedMap = new Map(state.logistics.ownedFleet.map((t) => [t.id, t]));

  const evaluatedRoutes: EvaluatedTruckRoute[] = [];
  for (const route of input.routes) {
    const truck = ownedMap.get(route.truckId);
    if (!truck) continue;
    const evaluated = evaluateSingleRoute(
      truck,
      route.stops,
      route.speed,
      customers,
      discountRate,
      eventMultiplier
    );
    if (evaluated.stops.length > 0) {
      evaluatedRoutes.push(evaluated);
    }
  }

  const fleetDelivered = evaluatedRoutes.reduce((s, r) => s + r.deliveredUnits, 0);
  const outsourcedUnits = input.outsourcedCityIds.reduce(
    (s, cid) => s + (custMap.get(cid)?.demand ?? 0),
    0
  );
  const outsourcedCost = Math.round(outsourcedUnits * GAME_CONFIG.logistics.thirdPartyRatePerUnit);
  const totalDelivered = fleetDelivered + outsourcedUnits;
  const totalActiveDemand = customers.reduce((s, c) => s + c.demand, 0);
  const finishedGoodsAvailable = state.inventory.finishedProducts;
  const deliverableUnits = Math.min(totalDelivered, finishedGoodsAvailable);
  const unassignedUnits = Math.max(0, totalActiveDemand - totalDelivered);

  const totalDistance = Math.round(evaluatedRoutes.reduce((s, r) => s + r.distance, 0) * 10) / 10;
  const rawFleetRouteCost = evaluatedRoutes.reduce((s, r) => s + r.rawRouteCost, 0);
  const adjustedFleetRouteCost = evaluatedRoutes.reduce((s, r) => s + r.adjustedRouteCost, 0);

  let truckCapexCost = 0;
  const newOwnedFleet: OwnedTruck[] = [...state.logistics.ownedFleet];
  input.buyTrucks.forEach((type, idx) => {
    const spec = GAME_CONFIG.logistics.truckTypes[type];
    truckCapexCost += spec.purchaseCost;
    const existingOfType = newOwnedFleet.filter((t) => t.type === type).length;
    newOwnedFleet.push({
      id: `truck-r${state.currentTurn}-${type}-${idx + 1}-${newOwnedFleet.length + 1}`,
      type,
      label: `${spec.name} #${existingOfType + 1}`,
    });
  });

  const operatingTransportCost = adjustedFleetRouteCost + outsourcedCost;
  // Benchmark ~₺9.50/unit ideal door-to-door distribution cost across Anatolia
  const benchmarkCost = totalDelivered * 9.5;
  const efficiency =
    operatingTransportCost > 0
      ? Math.min(1, Math.round((benchmarkCost / operatingTransportCost) * 1000) / 1000)
      : totalDelivered === 0
      ? 0
      : 1;

  const customerCount =
    evaluatedRoutes.reduce((s, r) => s + r.stops.length, 0) + input.outsourcedCityIds.length;

  const errors = evaluatedRoutes
    .filter((r) => !r.isValid && r.validationError)
    .map((r) => r.validationError as string);

  return {
    routes: evaluatedRoutes,
    outsourcedCityIds: input.outsourcedCityIds,
    outsourcedUnits,
    outsourcedCost,
    fleetDelivered,
    totalDelivered,
    totalActiveDemand,
    finishedGoodsAvailable,
    deliverableUnits,
    unassignedUnits,
    totalDistance,
    rawFleetRouteCost,
    adjustedFleetRouteCost,
    discountRate,
    eventMultiplier,
    buyTrucks: input.buyTrucks,
    truckCapexCost,
    newOwnedFleet,
    totalLogisticsCost: operatingTransportCost + truckCapexCost,
    efficiency,
    customerCount,
    isValid: errors.length === 0,
    errors,
  };
}
