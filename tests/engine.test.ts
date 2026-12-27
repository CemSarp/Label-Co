import { describe, expect, it } from 'vitest';
import {
  GAME_CONFIG,
  advanceToNextRound,
  applyInvestmentVoteAndAdvance,
  backtestForecastModels,
  calculateBullwhipRatio,
  calculateForecastVarianceFee,
  calculateHoltTrend,
  calculatePriceElasticityMultiplier,
  computeAiCopilotDecision,
  createCampaign,
  evaluateLogisticsPlan,
  evaluateProductionPlan,
  evaluatePurchasingPlan,
  evaluateTeamPerformance,
  getActiveCustomers,
  improveRouteTwoOpt,
  isInvestmentVoteTurn,
  resolveRound,
  resolveTeamInvestmentVote,
  suggestRouteClarkeWright,
} from '../src/engine';

describe('SimulationEngine v2 — Deep Domain & IE Mathematical Verification', () => {
  it('initializes balanced public/private state without leaking future events', () => {
    const { publicState, privateState } = createCampaign({
      totalTurns: 12,
      advisorMode: 'guided',
      eventsEnabled: true,
      classCode: 'ENS491',
    });

    expect(publicState.currentTurn).toBe(1);
    expect(publicState.totalTurns).toBe(12);
    expect(publicState.financials.cash).toBe(100000);
    expect(publicState.financials.netWorth).toBe(100000);
    expect(publicState.capacity.base).toBe(1400);
    expect(publicState.inventory).toEqual({ boxes: 1200, labels: 1200, finishedProducts: 2000 });
    expect(Object.values(publicState.activeDemands).reduce((s, v) => s + v, 0)).toBe(1800);

    // Public state MUST NOT leak events beyond currentTurn + 1
    expect(Object.keys(privateState.fullEventSchedule).length).toBeGreaterThanOrEqual(3);
    expect(publicState.visibleMarketEvents.every((e) => e.round <= 2)).toBe(true);
  });

  it('Holt Double Exponential Smoothing outperforms lagging MA on upward-trending demand', () => {
    const trending = [
      { turn: 1, demand: 1300 },
      { turn: 2, demand: 1380 },
      { turn: 3, demand: 1460 },
      { turn: 4, demand: 1540 },
      { turn: 5, demand: 1620 },
      { turn: 6, demand: 1700 },
      { turn: 7, demand: 1780 },
    ];
    const diag = backtestForecastModels(trending);
    expect(diag.holt_trend.mape).toBeLessThan(diag.moving_average.mape);
    expect(diag.holt_trend.mape).toBeLessThan(diag.exponential_smoothing.mape);
    const holt = calculateHoltTrend(trending);
    expect(holt.forecast).toBeGreaterThan(1820);
  });

  it('nonlinear price elasticity prevents single-price dominance', () => {
    const lowPriceMult = calculatePriceElasticityMultiplier(50);
    const baseMult = calculatePriceElasticityMultiplier(59);
    const highPriceMult = calculatePriceElasticityMultiplier(70);

    expect(lowPriceMult).toBeGreaterThan(1.2);
    expect(baseMult).toBe(1);
    expect(highPriceMult).toBeLessThan(0.78);
    // Extreme pricing doesn't produce absurdly higher total demand
    expect(calculateForecastVarianceFee(2300, 1800)).toBe(820);
    expect(calculateForecastVarianceFee(1850, 1800)).toBe(0);
  });

  it('Production supports regular + overtime band, TPM risk tiers, SPC scrap, and 1-round CapEx lead time', () => {
    const { publicState } = createCampaign({ totalTurns: 12, seed: 'PROD-TEST' });
    const plan = evaluateProductionPlan(publicState, {
      mpsQuantity: 1700, // 1400 regular + 300 overtime
      maintenanceTier: 'predictive',
      qualityTier: 'spc',
      capacityExpansion: 'medium',
    });

    expect(plan.regularUnits).toBe(1400);
    expect(plan.overtimeUnits).toBe(300);
    expect(plan.conversionCostEstimate).toBe(1400 * 12);
    expect(plan.overtimeCostEstimate).toBe(300 * 18.5);
    expect(plan.maintenanceCost).toBe(7000);
    expect(plan.qualityCost).toBe(3200);
    expect(plan.capacityCapexCost).toBe(13500);
    expect(plan.crisisProbability).toBe(0.03);
    expect(plan.expectedScrapRate).toBeLessThan(0.01);
  });

  it('Purchasing evaluates dual-sourcing, 10% same-supplier bundle, QA audit, air expedite, and combined warehouse overflow', () => {
    const { publicState } = createCampaign({ totalTurns: 12, seed: 'PURCH-TEST', eventsEnabled: false });
    publicState.purchasing.pendingOrders.push({
      id: 'po-r0-delta',
      orderedTurn: 0,
      arrivalTurn: 4,
      supplierId: 3,
      supplierName: 'Delta Traders',
      boxes: 1000,
      labels: 0,
    });

    const plan = evaluatePurchasingPlan(publicState, {
      boxPrimary: { supplierId: 2, quantity: 1500 },
      boxSecondary: { supplierId: 1, quantity: 300 },
      labelPrimary: { supplierId: 2, quantity: 1500 },
      qaAudit: true,
      expediteOrderId: 'po-r0-delta',
      warehouseUpgrade: 'normal',
    });

    expect(plan.sameSupplierBundleEligible).toBe(true);
    expect(plan.bundleDiscount).toBeGreaterThan(0);
    expect(plan.qaAuditCost).toBe(1500);
    expect(plan.expediteCost).toBe(2200 + 1000 * 1.5);
    expect(plan.warehouseUpgradeCost).toBe(3000);
    expect(plan.timeline).toHaveLength(3);
    // Expedited order shifts from R4 -> R3
    expect(plan.timeline.find((t) => t.turn === 3)?.arrivingBoxes).toBeGreaterThanOrEqual(2500);
  });

  it('Logistics enforces 40h clock, improves tours via 2-Opt, and prices 3PL outsourcing', () => {
    const { publicState } = createCampaign({ totalTurns: 12, seed: 'LOG-TEST', eventsEnabled: false });
    const customers = getActiveCustomers(publicState);
    const activeCities = customers.filter((c) => c.demand > 0);

    // 2-Opt improves a deliberately crisscrossed tour
    const crissCross = activeCities.slice(0, 6).map((c) => c.id);
    const opt = improveRouteTwoOpt(crissCross, customers);
    expect(opt.afterKm).toBeLessThanOrEqual(opt.beforeKm);

    // Clarke-Wright + 2-Opt stays valid within capacity & 40h clock
    const cw = suggestRouteClarkeWright('big', customers, new Set(), 70, true);
    expect(cw.stops.length).toBeGreaterThan(0);
    const evaluation = evaluateLogisticsPlan(publicState, {
      routes: [{ truckId: 'default-big-1', stops: cw.stops, speed: 70 }],
      outsourcedCityIds: activeCities
        .filter((c) => !cw.stops.includes(c.id))
        .slice(0, 2)
        .map((c) => c.id),
      buyTrucks: ['small'],
    });
    expect(evaluation.isValid).toBe(true);
    expect(evaluation.outsourcedCost).toBe(
      evaluation.outsourcedUnits * GAME_CONFIG.logistics.thirdPartyRatePerUnit
    );
    expect(evaluation.truckCapexCost).toBe(9000);
    expect(evaluation.newOwnedFleet).toHaveLength(3);
  });

  it('maintains exact ₺1 accounting conservation across full 8, 12, and 20-round campaigns', () => {
    for (const totalTurns of [8, 12, 20] as const) {
      let { publicState, privateState } = createCampaign({
        totalTurns,
        seed: `FULL-CAMPAIGN-${totalTurns}`,
        eventsEnabled: true,
      });

      for (let round = 1; round <= totalTurns; round++) {
        expect(publicState.currentTurn).toBe(round);
        const prevCash = publicState.financials.cash;

        const decisions = {
          sales: computeAiCopilotDecision(publicState, 'sales'),
          production: computeAiCopilotDecision(publicState, 'production'),
          purchasing: computeAiCopilotDecision(publicState, 'purchasing'),
          logistics: computeAiCopilotDecision(publicState, 'logistics'),
        };

        const out = resolveRound(publicState, privateState, decisions);
        const f = out.results.financials;

        // Exact cost summation identity
        const sumCosts =
          f.productionCost +
          f.purchasingCost +
          f.logisticsCost +
          f.salesPromoCost +
          f.fixedOverhead +
          f.forecastVarianceFee +
          f.lostSalesPenalty +
          f.overdraftInterest;
        expect(f.totalCosts).toBe(sumCosts);
        expect(f.roundProfitLoss).toBe(f.revenue + f.salvageValue - f.totalCosts);
        expect(f.cash).toBe(prevCash + f.roundProfitLoss);
        expect(f.netWorth).toBe(f.cash);

        if (round === totalTurns) {
          expect(out.isCompleted).toBe(true);
          expect(f.salvageValue).toBeGreaterThanOrEqual(0);
          publicState = out.resolvedState;
        } else if (out.needsVote) {
          expect(isInvestmentVoteTurn(round, totalTurns)).toBe(true);
          const winner = resolveTeamInvestmentVote(
            {
              sales: 'factory_modernization',
              production: 'factory_modernization',
              purchasing: 'supplier_partnership',
              logistics: 'fleet_upgrade',
            },
            out.resolvedState,
            privateState.seed
          );
          const cashBeforeVote = out.resolvedState.financials.cash;
          const next = applyInvestmentVoteAndAdvance(out.resolvedState, out.privateState, winner);
          expect(next.publicState.financials.cash).toBe(cashBeforeVote - (winner?.cost ?? 0));
          publicState = next.publicState;
          privateState = next.privateState;
        } else {
          const next = advanceToNextRound(out.resolvedState, out.privateState);
          publicState = next.publicState;
          privateState = next.privateState;
        }
      }

      const evalSummary = evaluateTeamPerformance(publicState);
      expect(evalSummary.compositeScore).toBeGreaterThanOrEqual(40);
      expect(evalSummary.compositeScore).toBeLessThanOrEqual(100);
      expect(['A', 'B', 'C', 'D', 'F']).toContain(evalSummary.grade.letter);
      expect(calculateBullwhipRatio(publicState.metrics.orderSeries, publicState.metrics.demandSeries)).not.toBeNull();
    }
  });

  it('classroom seed produces identical demand & events regardless of team decisions (fairness)', () => {
    const teamA = createCampaign({ totalTurns: 12, classCode: 'CLS491' });
    const teamB = createCampaign({ totalTurns: 12, classCode: 'CLS491' });
    expect(teamA.publicState.activeDemands).toEqual(teamB.publicState.activeDemands);
    expect(teamA.privateState.fullEventSchedule).toEqual(teamB.privateState.fullEventSchedule);
  });

  it('Monte Carlo balance check: disciplined Co-Pilot beats naive high-price and naive reactive strategies', () => {
    const runPolicy = (seed: string, mode: 'copilot' | 'naive_greedy' | 'naive_discount') => {
      let { publicState, privateState } = createCampaign({ totalTurns: 12, seed, eventsEnabled: true });
      for (let r = 1; r <= 12; r++) {
        const base = {
          sales: computeAiCopilotDecision(publicState, 'sales'),
          production: computeAiCopilotDecision(publicState, 'production'),
          purchasing: computeAiCopilotDecision(publicState, 'purchasing'),
          logistics: computeAiCopilotDecision(publicState, 'logistics'),
        };
        if (mode === 'naive_greedy') {
          base.sales = { ...base.sales, unitPrice: 72, promoTier: 'campaign', slaTier: 'priority' };
          base.production = { ...base.production, maintenanceTier: 'reactive', qualityTier: 'standard' };
        } else if (mode === 'naive_discount') {
          base.sales = { ...base.sales, unitPrice: 49, promoTier: 'campaign', slaTier: 'standard' };
          base.production = { ...base.production, mpsQuantity: 1000, maintenanceTier: 'reactive' };
        }
        const out = resolveRound(publicState, privateState, base);
        if (out.isCompleted) {
          publicState = out.resolvedState;
        } else if (out.needsVote) {
          const next = applyInvestmentVoteAndAdvance(out.resolvedState, out.privateState, null);
          publicState = next.publicState;
          privateState = next.privateState;
        } else {
          const next = advanceToNextRound(out.resolvedState, out.privateState);
          publicState = next.publicState;
          privateState = next.privateState;
        }
      }
      return evaluateTeamPerformance(publicState).compositeScore;
    };

    let copilotSum = 0;
    let greedySum = 0;
    let discountSum = 0;
    for (let i = 0; i < 15; i++) {
      const seed = `MC-SEED-${i}`;
      copilotSum += runPolicy(seed, 'copilot');
      greedySum += runPolicy(seed, 'naive_greedy');
      discountSum += runPolicy(seed, 'naive_discount');
    }
    expect(copilotSum / 15).toBeGreaterThan(greedySum / 15);
    expect(copilotSum / 15).toBeGreaterThan(discountSum / 15);
  });
});
