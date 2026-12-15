const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { EventEmitter } = require('events');

const root = path.resolve(__dirname, '..');

function loadBrowserModules(files, exportNames) {
    const context = {
        React: {
            useState: function () {},
            useEffect: function () {},
            useMemo: function (fn) { return fn(); }
        },
        console,
        Math,
        Set,
        Map,
        Array,
        Object,
        Number,
        Boolean,
        JSON,
        module: { exports: {} }
    };
    vm.createContext(context);

    const body = files.map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
    const exportCode = '\nmodule.exports = { ' + exportNames.join(', ') + ' };';
    vm.runInContext(body + exportCode, context, { filename: 'browser-modules.js' });
    return context.module.exports;
}

const modules = loadBrowserModules(
    [
        'js/config/gameConfig.js',
        'js/shared/helpers.js',
        'js/purchasing/purchasingCalculator.js',
        'js/logistics/logisticsRouter.js',
        'js/engine/simulationEngine.js'
    ],
    [
        'GameConfig',
        'createInitialGameState',
        'rollPlanningTargetsForward',
        'buildSalesAdvisorHistory',
        'calculateMovingAverage',
        'calculateForecastVarianceFee',
        'resolveDemandScenario',
        'createSeededRandom',
        'evaluateTeamPerformance',
        'getActiveMarketEvent',
        'getUpcomingMarketEvent',
        'isInvestmentVoteTurn',
        'isAdvisorEnabled',
        'STRATEGIC_DECISIONS',
        'PurchasingCalculator',
        'LogisticsRouter',
        'SimulationEngine'
    ]
);

const firebaseModules = loadBrowserModules(
    ['js/firebase/firebaseService.js'],
    ['FirebaseService']
);

const verifyPinHandler = require(path.join(root, 'api/verify-instructor-pin.js'));
const verifySessionHandler = require(path.join(root, 'api/verify-admin-session.js'));

function assertPlainDeepEqual(actual, expected) {
    assert.deepStrictEqual(
        JSON.parse(JSON.stringify(actual)),
        JSON.parse(JSON.stringify(expected))
    );
}

function testInitialStateHasBalancedDefaultsAndCampaignSettings() {
    const state = modules.createInitialGameState({ totalTurns: 12, advisorMode: 'guided', eventsEnabled: true });

    assert.strictEqual(state.totalTurns, 12);
    assert.strictEqual(state.settings.advisorMode, 'guided');
    assert.strictEqual(state.capacity, 1400);
    assert.strictEqual(state.inventory.boxes, 1200);
    assert.strictEqual(state.inventory.labels, 1200);
    assert.strictEqual(state.inventory.finishedProducts, 2000);
    assert.strictEqual(state.currentDemandForecast, 1800);
    assert.strictEqual(state.nextDemandForecast, null);
    assert.strictEqual(
        Object.values(state.activeDemands).reduce((sum, demand) => sum + demand, 0),
        1800
    );
    assert.ok(state.activeRoundDemandScenario);
    assert.strictEqual(state.activeRoundDemandScenario.round, 1);
    assert.strictEqual(state.activeRoundDemandScenario.actualDemand, 1800);
    assert.ok(Object.keys(state.marketEvents).length >= 3);

    const challengeSprint = modules.createInitialGameState({ totalTurns: 8, advisorMode: 'challenge', eventsEnabled: false });
    assert.strictEqual(challengeSprint.totalTurns, 8);
    assert.strictEqual(modules.isAdvisorEnabled(challengeSprint), false);
    assert.strictEqual(Object.keys(challengeSprint.marketEvents).length, 0);
}

function testPlanningTargetsRollForwardAndMatchRealMarketDemand() {
    const state = modules.createInitialGameState({ classCode: 'CLASS1', totalTurns: 12 });
    const nextState = modules.rollPlanningTargetsForward(
        {
            ...state,
            currentTurn: 1,
            nextDemandForecast: 2345,
            nextStrategicChoices: { overall_strategy: 'premium' },
            production: {
                ...state.production,
                nextGoal: { targetTurn: 2, mpsQuantity: 1400, boxesNeeded: 200, labelsNeeded: 200 }
            }
        },
        { classCode: 'CLASS1' }
    );

    assert.strictEqual(nextState.currentDemandForecast, 2345);
    assert.ok(nextState.activeRoundDemandScenario);
    assert.strictEqual(nextState.activeRoundDemandScenario.round, 2);
    // City demands sum to REAL market demand, not the inflated 2345 forecast (closes over-forecasting exploit)
    const citySum = Object.values(nextState.activeDemands).reduce((sum, d) => sum + d, 0);
    assert.strictEqual(citySum, nextState.activeRoundDemandScenario.actualDemand);
    assert.notStrictEqual(citySum, 2345);
    assert.strictEqual(nextState.production.currentGoal.mpsQuantity, 1400);
    assert.strictEqual(nextState.productionMRP.targetTurn, 3);
}

function testClassDemandScenarioAndEventsAreDeterministic() {
    const teamA = modules.createInitialGameState({ classCode: 'ENS491', totalTurns: 12 });
    const teamB = modules.createInitialGameState({ classCode: 'ENS491', totalTurns: 12 });
    const otherClass = modules.createInitialGameState({ classCode: 'ENS492', totalTurns: 12 });

    assertPlainDeepEqual(teamA.marketEvents, teamB.marketEvents);
    assertPlainDeepEqual(teamA.activeDemands, teamB.activeDemands);
    assertPlainDeepEqual(teamA.salesData.demandHistory, teamB.salesData.demandHistory);

    const nextA = modules.rollPlanningTargetsForward({ ...teamA, nextDemandForecast: 1900 }, { classCode: 'ENS491' });
    const nextB = modules.rollPlanningTargetsForward({ ...teamB, nextDemandForecast: 2400 }, { classCode: 'ENS491' });
    // Even if Team B over-forecasts, both teams face identical actual market demand on Round 2
    assert.strictEqual(nextA.activeRoundDemandScenario.actualDemand, nextB.activeRoundDemandScenario.actualDemand);
    assertPlainDeepEqual(nextA.activeDemands, nextB.activeDemands);

    const input = { classCode: 'ENS491', round: 2, expectedDemand: 1875, effectiveVariability: 0.14, demandMultiplier: 1.08 };
    assert.notStrictEqual(
        modules.resolveDemandScenario(input).randomFactor,
        modules.resolveDemandScenario({ ...input, classCode: 'ENS492' }).randomFactor
    );
    assert.ok(otherClass);
}

function testForecastVarianceFeeAndFixedOverheadReconcile() {
    const state = modules.createInitialGameState({ totalTurns: 12 });
    const { results } = modules.SimulationEngine.resolveRound(state, {
        sales: { forecast: 1800 },
        production: { costs: { total: 4000, holding: 1000 } },
        purchasing: { financials: { grandTotal: 3000, holdingCost: 3000, overflowPenalty: 0 } },
        logistics: { transportCost: 12000, totalDelivered: 1200, routeDistance: 500, customerCount: 6, efficiency: 0.75 }
    });

    const f = results.financials;
    assert.strictEqual(f.fixedOverhead, 16000);
    const sumOfItems =
        f.productionCost +
        f.purchasingCost +
        f.logisticsCost +
        f.strategicCost +
        f.fixedOverhead +
        f.forecastVarianceFee +
        f.lostSalesPenalty;
    assert.strictEqual(f.totalCosts, sumOfItems);
    assert.strictEqual(f.roundProfitLoss, f.revenue - f.totalCosts);

    // Over-forecasting by 500 units on 1800 actual incurs a variance fee beyond 5% (90u) -> (500-90)*2 = 820
    assert.strictEqual(modules.calculateForecastVarianceFee(2300, 1800), 820);
    // Within 5% tolerance incurs 0 fee
    assert.strictEqual(modules.calculateForecastVarianceFee(1850, 1800), 0);
}

function testForeshadowedMarketEventsAffectPurchasingAndLogistics() {
    const state = modules.createInitialGameState({ totalTurns: 12, eventsEnabled: true });
    state.currentTurn = 3;
    state.purchasing.currentTurn = 3;
    state.marketEvents = {
        3: {
            id: 'pulp_tightness',
            title: 'Raw Pulp Supply Tightness',
            effects: { materialPriceMultiplier: 1.20, logisticsCostMultiplier: 1.25 }
        }
    };

    const suppliers = modules.PurchasingCalculator.getEffectiveSuppliers(state);
    const alpha = suppliers.find((s) => s.id === 1);
    assert.strictEqual(alpha.prices.boxes, 13.2); // 11 * 1.20

    assert.strictEqual(modules.LogisticsRouter.getActiveLogisticsEventMultiplier(state), 1.25);
    const { results } = modules.SimulationEngine.applyLogisticsDecision(state, {
        fleet: [{ distance: 300, route: ['M001'] }],
        transportCost: 10000,
        totalDelivered: 600,
        efficiency: 0.8
    });
    assert.strictEqual(results.transportCost, 12500);
}

function testInvestmentVoteAndMultiplayerMajorityTally() {
    const baseState = {
        ...modules.createInitialGameState({ totalTurns: 12 }),
        currentTurn: 4,
        completedModules: { sales: true, production: true, purchasing: true, logistics: true },
        nextDemandForecast: 1950
    };
    const resolved = modules.SimulationEngine.resolveRound(baseState, {
        sales: { forecast: 1950 },
        production: { costs: { total: 5000, holding: 500 } },
        purchasing: { financials: { grandTotal: 2000, holdingCost: 2000, overflowPenalty: 0 } },
        logistics: { transportCost: 8000, totalDelivered: 1700, routeDistance: 500, customerCount: 5, efficiency: 0.8 }
    });

    const winner = modules.SimulationEngine.resolveTeamInvestmentVote(
        { sales: 'supplier_partnership', production: 'supplier_partnership', purchasing: 'fleet_upgrade', logistics: 'skip' },
        resolved.newGameState,
        'ROOM99'
    );
    assert.strictEqual(winner.id, 'supplier_partnership');

    const netWorthBeforeVote = resolved.newGameState.financials.netWorth;
    const nextState = modules.SimulationEngine.applyInvestmentVoteAndAdvance(resolved.newGameState, winner);
    assert.strictEqual(nextState.currentTurn, 5);
    assert.strictEqual(nextState.completedModules.sales, false);
    assert.strictEqual(nextState.investment.activeInvestment.startTurn, 5);
    assert.strictEqual(nextState.investment.activeInvestment.endTurn, 9);
    assert.strictEqual(nextState.financials.netWorth, netWorthBeforeVote - 25000);
}

function testCompositeGradingScalesByCampaignLength() {
    const sprintState = modules.createInitialGameState({ totalTurns: 8 });
    sprintState.financials.netWorth = 155000;
    const fullState = modules.createInitialGameState({ totalTurns: 20 });
    fullState.financials.netWorth = 155000;

    const sprintEval = modules.evaluateTeamPerformance(sprintState);
    const fullEval = modules.evaluateTeamPerformance(fullState);

    // Same ₺155k is much stronger in an 8-round sprint than a 20-round full campaign
    assert.ok(sprintEval.compositeScore > fullEval.compositeScore);
}

function testSupplierPartnershipInvestmentAppliesCostAndLeadTimeReductions() {
    const state = {
        ...modules.createInitialGameState({ eventsEnabled: false }),
        currentTurn: 5,
        purchasing: { ...modules.createInitialGameState().purchasing, currentTurn: 5 },
        investment: {
            activeInvestment: {
                id: 'supplier_partnership',
                name: 'Supplier Partnership',
                startTurn: 5,
                endTurn: 9,
                effects: { materialCostReduction: 0.15, leadTimeReduction: 1 }
            },
            history: [],
            lastVoteTurn: 4
        }
    };

    const effectiveSuppliers = modules.PurchasingCalculator.getEffectiveSuppliers(state);
    const beta = effectiveSuppliers.find((s) => s.id === 2);
    assert.strictEqual(beta.leadTime, 1);
    assert.strictEqual(beta.prices.boxes, 7.65);

    const { results } = modules.SimulationEngine.applyPurchasingDecision(
        state,
        { orders: { boxes: { supplierId: '2', quantity: 1000 }, labels: { supplierId: '', quantity: 0 } } },
        () => 0.99
    );
    assert.strictEqual(results.financials.finalTotal, 8650);
    assert.strictEqual(results.pendingOrders[0].arrivalTurn, 6);
}

function testLogisticsRouterEnforces40HourTimeLimitAndClarkeWright() {
    const customers = modules.GameConfig.logistics.customers.map((c) => ({ ...c, demand: 150 }));
    const depot = modules.GameConfig.logistics.depot;
    const longRouteStats = modules.LogisticsRouter.evaluateRoute('big', ['M013', 'M012', 'M011'], customers, 40, depot);
    assert.strictEqual(longRouteStats.isOverTime, true);

    const suggested = modules.LogisticsRouter.suggestRouteClarkeWright('small', customers, new Set(), 70, depot);
    assert.ok(suggested.length > 0 && suggested.length <= 4);
    assert.strictEqual(modules.LogisticsRouter.evaluateRoute('small', suggested, customers, 70, depot).isOverTime, false);
}

function testFirebaseParallelHandoffAndStateMerge() {
    const firebaseService = fs.readFileSync(path.join(root, 'js/firebase/firebaseService.js'), 'utf8');
    assert.ok(firebaseService.includes("production: ['sales']"));
    assert.ok(firebaseService.includes("purchasing: ['production']"));
    assert.ok(firebaseService.includes("logistics: ['production']"));
    assert.ok(firebaseService.includes('resolveAndAdvanceTurn'));
    assert.ok(firebaseService.includes('experimentalAutoDetectLongPolling'));
    assert.ok(firebaseService.includes('fetchSessionFromServer'));
    assert.ok(firebaseService.includes('submitInvestmentVote'));
    assert.ok(firebaseService.includes('setClassPaused'));

    const latest = {
        ...modules.createInitialGameState(),
        completedModules: { sales: true, production: true, purchasing: true, logistics: false },
        purchasing: { ...modules.createInitialGameState().purchasing, totalCost: 9500 }
    };
    const logState = {
        ...modules.createInitialGameState(),
        completedModules: { sales: true, production: true, purchasing: false, logistics: true },
        logistics: { ...modules.createInitialGameState().logistics, totalCost: 14000 }
    };
    const merged = firebaseModules.FirebaseService.mergeSubmittedGameState('logistics', latest, logState);
    assert.strictEqual(merged.completedModules.purchasing, true);
    assert.strictEqual(merged.completedModules.logistics, true);
    assert.strictEqual(merged.purchasing.totalCost, 9500);
    assert.strictEqual(merged.logistics.totalCost, 14000);
}

function testPlayerFacingRoundTerminology() {
    const files = [
        'js/shared/ModuleHeader.js',
        'js/sales/SalesScreen.js',
        'js/production/ProductionScreen.js',
        'js/purchasing/PurchasingScreen.js',
        'js/logistics/LogisticsScreen.js',
        'js/shared/RoundSummaryScreen.js'
    ];
    const combined = files.map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
    assert.ok(!combined.includes('Production Goal for Week'));
    assert.ok(!combined.includes('Current Week Forecast'));
    assert.ok(!combined.includes('per turn'));
    assert.ok(combined.includes('Production Goal for Round'));
    assert.ok(combined.includes('Current Round Forecast'));
    assert.ok(combined.includes('formatRoundLabel(currentTurn)'));
}

async function testAdminPinRateLimitingAndSignedSessionToken() {
    process.env.ADMIN_PIN = '4910';
    process.env.ADMIN_SESSION_SECRET = 'test-hmac-secret';
    verifyPinHandler._resetRateLimiter();

    const makeRes = () => ({
        statusCode: 200,
        headers: {},
        body: '',
        setHeader(k, v) { this.headers[k] = v; },
        end(payload) { this.body = payload; }
    });

    // Valid PIN issues signed adminToken
    const resOk = makeRes();
    await verifyPinHandler({ method: 'POST', headers: { 'x-forwarded-for': '10.0.0.1' }, body: { pin: '4910' } }, resOk);
    assert.strictEqual(resOk.statusCode, 200);
    const okPayload = JSON.parse(resOk.body);
    assert.strictEqual(okPayload.valid, true);
    assert.ok(okPayload.adminToken && okPayload.expiresAt > Date.now());

    // Server verifies issued token
    const resVerify = makeRes();
    await verifySessionHandler({
        method: 'POST',
        headers: { authorization: `Bearer ${okPayload.adminToken}` },
        body: {}
    }, resVerify);
    assert.strictEqual(resVerify.statusCode, 200);
    assert.strictEqual(JSON.parse(resVerify.body).valid, true);

    // Tampered token is rejected with 401
    const resTampered = makeRes();
    await verifySessionHandler({
        method: 'POST',
        headers: { authorization: `Bearer ${okPayload.adminToken}tamper` },
        body: {}
    }, resTampered);
    assert.strictEqual(resTampered.statusCode, 401);

    // 5 failed attempts trigger 429 rate limit on 6th attempt
    for (let i = 0; i < 5; i++) {
        const r = makeRes();
        await verifyPinHandler({ method: 'POST', headers: { 'x-forwarded-for': '10.0.0.9' }, body: { pin: '0000' } }, r);
        assert.strictEqual(r.statusCode, 200);
        assert.strictEqual(JSON.parse(r.body).valid, false);
    }
    const resBlocked = makeRes();
    await verifyPinHandler({ method: 'POST', headers: { 'x-forwarded-for': '10.0.0.9' }, body: { pin: '4910' } }, resBlocked);
    assert.strictEqual(resBlocked.statusCode, 429);

    // Raw stream fallback still works
    const reqStream = new EventEmitter();
    reqStream.method = 'POST';
    reqStream.headers = { 'x-forwarded-for': '10.0.0.2' };
    const resStream = makeRes();
    const p = verifyPinHandler(reqStream, resStream);
    reqStream.emit('data', '{"pin":"4910"}');
    reqStream.emit('end');
    await p;
    assert.strictEqual(resStream.statusCode, 200);
    assert.strictEqual(JSON.parse(resStream.body).valid, true);
}

(async function runAll() {
    testInitialStateHasBalancedDefaultsAndCampaignSettings();
    testPlanningTargetsRollForwardAndMatchRealMarketDemand();
    testClassDemandScenarioAndEventsAreDeterministic();
    testForecastVarianceFeeAndFixedOverheadReconcile();
    testForeshadowedMarketEventsAffectPurchasingAndLogistics();
    testInvestmentVoteAndMultiplayerMajorityTally();
    testCompositeGradingScalesByCampaignLength();
    testSupplierPartnershipInvestmentAppliesCostAndLeadTimeReductions();
    testLogisticsRouterEnforces40HourTimeLimitAndClarkeWright();
    testFirebaseParallelHandoffAndStateMerge();
    testPlayerFacingRoundTerminology();
    await testAdminPinRateLimitingAndSignedSessionToken();

    console.log('All 12 comprehensive engine, multiplayer, and admin-security test suites passed');
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
