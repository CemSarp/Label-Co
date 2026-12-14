// Logistics Router Module
// Pure VRP utilities shared by LogisticsScreen, TurkeyMap, and SimulationEngine:
// Euclidean distance scaling, depot-inclusive route evaluation, constraint
// validation (capacity, max stops, 40h route limit), and Clarke-Wright savings.

const LogisticsRouter = (function () {
    const KM_PER_UNIT = 10;

    function calculateDistance(p1, p2) {
        if (!p1 || !p2) return 0;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        return Math.sqrt(dx * dx + dy * dy) * KM_PER_UNIT;
    }

    function calculateRouteDistance(routeIds, customers, depot) {
        if (!Array.isArray(routeIds) || routeIds.length === 0) return 0;
        const lookup = new Map((customers || []).map((c) => [c.id, c]));
        let distance = 0;

        if (depot) {
            const first = lookup.get(routeIds[0]);
            if (first) distance += calculateDistance(depot, first);
            for (let i = 0; i < routeIds.length - 1; i++) {
                const c1 = lookup.get(routeIds[i]);
                const c2 = lookup.get(routeIds[i + 1]);
                if (c1 && c2) distance += calculateDistance(c1, c2);
            }
            const last = lookup.get(routeIds[routeIds.length - 1]);
            if (last) distance += calculateDistance(last, depot);
        } else if (routeIds.length > 1) {
            for (let i = 0; i < routeIds.length - 1; i++) {
                const c1 = lookup.get(routeIds[i]);
                const c2 = lookup.get(routeIds[i + 1]);
                if (c1 && c2) distance += calculateDistance(c1, c2);
            }
        }

        return distance;
    }

    function getActiveLogisticsDiscount(gameState) {
        const strategyBonus = typeof getLogisticsBonus === 'function'
            ? getLogisticsBonus(getCurrentStrategicChoices(gameState))
            : 0;
        const investmentEffects = typeof getActiveInvestmentEffects === 'function'
            ? getActiveInvestmentEffects(gameState)
            : null;
        const fleetReduction = (investmentEffects && investmentEffects.transportCostReduction) || 0;
        return Math.min(0.5, strategyBonus + fleetReduction);
    }

    function getActiveLogisticsEventMultiplier(gameState) {
        const activeEvent = typeof getActiveMarketEvent === 'function'
            ? getActiveMarketEvent(gameState)
            : null;
        return (activeEvent && activeEvent.effects && activeEvent.effects.logisticsCostMultiplier) || 1;
    }

    function evaluateRoute(truckType, routeIds, customers, speed, depot) {
        const specs = GameConfig.logistics.truckTypes[truckType];
        const maxRouteHours = GameConfig.logistics.maxRouteHours || 40;
        if (!specs || !Array.isArray(routeIds) || routeIds.length === 0) {
            return {
                distance: 0,
                cost: specs ? specs.baseCost : 0,
                speedFactor: 1 + ((speed || 70) - 70) * 0.01,
                routeHours: 0,
                isOverTime: false,
                maxRouteHours
            };
        }

        const distance = calculateRouteDistance(routeIds, customers, depot);
        const speedFactor = 1 + (speed - 70) * 0.01;
        const cost = specs.baseCost + distance * specs.costPerKm * speedFactor;
        const routeHours = speed > 0 ? distance / speed : 0;

        return {
            distance,
            cost,
            speedFactor,
            routeHours,
            isOverTime: routeHours > maxRouteHours,
            maxRouteHours
        };
    }

    function validateStopAddition(params) {
        const {
            truckType,
            currentRoute,
            candidateId,
            customers,
            assignedCustomers,
            speed,
            depot
        } = params;
        const specs = GameConfig.logistics.truckTypes[truckType];
        if (!specs) return { ok: false, reason: 'Select a truck from your garage first.' };

        const customer = customers.find((c) => c.id === candidateId);
        if (!customer || customer.demand <= 0) {
            return { ok: false, reason: 'This city has no demand in the current round.' };
        }
        if (assignedCustomers && assignedCustomers.has(candidateId)) {
            return { ok: false, reason: `${customer.name} is already assigned to another deployed truck.` };
        }

        const currentDemand = customers
            .filter((c) => currentRoute.includes(c.id))
            .reduce((sum, c) => sum + c.demand, 0);

        if (currentDemand + customer.demand > specs.capacity) {
            return {
                ok: false,
                reason: `${specs.name} capacity exceeded (${currentDemand + customer.demand} / ${specs.capacity} units).`
            };
        }
        if (currentRoute.length >= specs.maxStops) {
            return {
                ok: false,
                reason: `${specs.name} allows at most ${specs.maxStops} stops per route.`
            };
        }

        const testStats = evaluateRoute(truckType, [...currentRoute, candidateId], customers, speed, depot);
        if (testStats.isOverTime) {
            return {
                ok: false,
                reason: `Adding ${customer.name} takes ${testStats.routeHours.toFixed(1)}h, exceeding the ${testStats.maxRouteHours}h limit. Increase speed or drop a stop.`
            };
        }

        return { ok: true, reason: null, stats: testStats };
    }

    function suggestRouteClarkeWright(truckType, eligibleCustomers, alreadyAssigned, speed, depot) {
        const specs = GameConfig.logistics.truckTypes[truckType];
        const maxRouteHours = GameConfig.logistics.maxRouteHours || 40;
        if (!specs) return [];

        const capacity = specs.capacity;
        const maxStops = specs.maxStops;
        const assigned = alreadyAssigned || new Set();
        const pool = (eligibleCustomers || []).filter((c) => c.demand > 0 && !assigned.has(c.id));
        if (pool.length === 0) return [];

        let routes = pool.map((c) => ({ stops: [c.id], demand: c.demand }));

        const savings = [];
        for (let i = 0; i < pool.length; i++) {
            for (let j = i + 1; j < pool.length; j++) {
                const ci = pool[i];
                const cj = pool[j];
                savings.push({
                    a: ci.id,
                    b: cj.id,
                    saving: calculateDistance(depot, ci) + calculateDistance(depot, cj) - calculateDistance(ci, cj)
                });
            }
        }
        savings.sort((x, y) => y.saving - x.saving);

        const tryMerge = (tail, head) => {
            const ri = routes.find((r) => r.stops[r.stops.length - 1] === tail);
            const rj = routes.find((r) => r.stops[0] === head);
            if (!ri || !rj || ri === rj) return false;

            const mergedStops = [...ri.stops, ...rj.stops];
            const mergedDemand = ri.demand + rj.demand;
            if (mergedDemand > capacity) return false;
            if (mergedStops.length > maxStops) return false;
            if (speed > 0 && calculateRouteDistance(mergedStops, pool, depot) / speed > maxRouteHours) {
                return false;
            }

            routes = routes.filter((r) => r !== ri && r !== rj);
            routes.push({ stops: mergedStops, demand: mergedDemand });
            return true;
        };

        for (const { a, b } of savings) {
            if (!tryMerge(a, b)) tryMerge(b, a);
        }

        const valid = routes.filter(
            (r) =>
                r.demand <= capacity &&
                r.stops.length <= maxStops &&
                (speed === 0 || calculateRouteDistance(r.stops, pool, depot) / speed <= maxRouteHours)
        );

        if (valid.length === 0) {
            const fallback = pool
                .filter(
                    (c) =>
                        c.demand <= capacity &&
                        (speed === 0 || calculateRouteDistance([c.id], pool, depot) / speed <= maxRouteHours)
                )
                .sort((a, b) => b.demand - a.demand);
            return fallback.length ? [fallback[0].id] : [];
        }

        valid.sort((a, b) => b.demand - a.demand);
        return valid[0].stops;
    }

    return {
        KM_PER_UNIT,
        calculateDistance,
        calculateRouteDistance,
        getActiveLogisticsDiscount,
        getActiveLogisticsEventMultiplier,
        evaluateRoute,
        validateStopAddition,
        suggestRouteClarkeWright
    };
})();
