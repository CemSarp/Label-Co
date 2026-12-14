// Shared Helper Functions — Forecasting, Events, Demand Realization, Scoring & Round Roll-Forward

function calculateMovingAverage(demandHistory, periods = 3) {
    const p = Math.min(periods, demandHistory.length);
    if (p === 0) return 0;
    const recentDemands = demandHistory.slice(-p).map((d) => d.demand);
    const sum = recentDemands.reduce((a, b) => a + b, 0);
    return Math.round(sum / recentDemands.length);
}

function calculateExponentialSmoothing(demandHistory, alpha = 0.3) {
    if (!demandHistory || demandHistory.length === 0) return 0;
    if (demandHistory.length < 2) return demandHistory[0].demand;

    let forecast = demandHistory[0].demand;
    for (let i = 1; i < demandHistory.length; i++) {
        forecast = alpha * demandHistory[i].demand + (1 - alpha) * forecast;
    }
    return Math.round(forecast);
}

function calculateTrendForecast(demandHistory) {
    if (!demandHistory || demandHistory.length === 0) return 1800;
    if (demandHistory.length === 1) return demandHistory[0].demand;

    const n = demandHistory.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

    demandHistory.forEach((record, idx) => {
        const x = idx + 1;
        const y = record.demand;
        sumX += x;
        sumY += y;
        sumXY += x * y;
        sumX2 += x * x;
    });

    const denominator = n * sumX2 - sumX * sumX;
    if (denominator === 0) return Math.round(sumY / n);
    const slope = (n * sumXY - sumX * sumY) / denominator;
    const intercept = (sumY - slope * sumX) / n;

    const nextDemand = slope * (n + 1) + intercept;
    return Math.max(0, Math.round(nextDemand));
}

function generateActualDemand(baseDemand, variability = 0.14, rng = Math.random) {
    const randomFactor = 1 + (rng() * 2 - 1) * variability;
    return Math.round(baseDemand * randomFactor);
}

function getGameTotalTurns(gameState) {
    return (
        (gameState && gameState.totalTurns) ||
        (gameState && gameState.settings && gameState.settings.totalTurns) ||
        (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.totalTurns) ||
        12
    );
}

function getActiveMarketEvent(gameState, roundOverride) {
    const round = roundOverride !== undefined ? roundOverride : (gameState && gameState.currentTurn);
    if (!gameState || !gameState.marketEvents || !round) return null;
    return gameState.marketEvents[round] || gameState.marketEvents[String(round)] || null;
}

function getUpcomingMarketEvent(gameState) {
    if (!gameState) return null;
    const nextRound = (gameState.currentTurn || 1) + 1;
    if (nextRound > getGameTotalTurns(gameState)) return null;
    return getActiveMarketEvent(gameState, nextRound);
}

function isAdvisorEnabled(gameState) {
    return !(gameState && gameState.settings && gameState.settings.advisorMode === 'challenge');
}

function resolveDemandScenario(options) {
    const opts = options || {};
    const round = opts.round || 1;
    const expectedDemand = opts.expectedDemand || 0;
    const effectiveVariability = opts.effectiveVariability === undefined ? SALES_CONFIG.demandVariability : opts.effectiveVariability;
    const demandMultiplier = opts.demandMultiplier === undefined ? 1 : opts.demandMultiplier;
    const eventDemandMultiplier = opts.eventDemandMultiplier === undefined ? 1 : opts.eventDemandMultiplier;
    const seed = opts.classCode || opts.demandScenarioSeed
        ? `${opts.demandScenarioSeed || opts.classCode}:demand:${round}`
        : null;
    const rng = seed ? createSeededRandom(seed) : Math.random;
    const randomValue = rng();
    const randomFactor = 1 + (randomValue * 2 - 1) * effectiveVariability;
    const baseDemand = Math.round(expectedDemand * randomFactor);
    const actualDemand = Math.max(200, Math.round(baseDemand * demandMultiplier * eventDemandMultiplier));

    return {
        seed,
        round,
        expectedDemand: Math.round(expectedDemand),
        effectiveVariability,
        demandMultiplier,
        eventDemandMultiplier,
        randomFactor,
        baseDemand,
        actualDemand
    };
}

function calculateForecastAccuracy(forecast, actualDemand) {
    if (!actualDemand || actualDemand <= 0) return 0;
    const error = Math.abs(actualDemand - forecast);
    const accuracy = 1 - (error / actualDemand);
    return Math.max(0, accuracy);
}

// Planning/expediting variance fee for forecast errors exceeding 5% of actual demand
function calculateForecastVarianceFee(forecast, actualDemand) {
    if (!actualDemand || actualDemand <= 0) return 0;
    const tolerance = Math.round(actualDemand * (SALES_CONFIG.forecastToleranceRatio || 0.05));
    const excessError = Math.max(0, Math.abs(actualDemand - forecast) - tolerance);
    return Math.round(excessError * (SALES_CONFIG.forecastVarianceFeePerUnit || 2));
}

function getTotalStrategicCost(strategicChoices) {
    let total = 0;
    Object.entries(strategicChoices || {}).forEach(([key, value]) => {
        const decision = STRATEGIC_DECISIONS.find((d) => d.id === key);
        if (!decision) return;
        const option = decision.options.find((o) => o.value === value);
        if (!option) return;
        total += option.cost || 0;
    });
    return total;
}

function getPriceMultiplier(strategicChoices) {
    if (!strategicChoices || !strategicChoices.overall_strategy) return 1.0;
    const decision = STRATEGIC_DECISIONS.find((d) => d.id === 'overall_strategy');
    if (!decision) return 1.0;
    const option = decision.options.find((o) => o.value === strategicChoices.overall_strategy);
    return (option && option.priceMultiplier) || 1.0;
}

function calculateNetWorth(financials) {
    const startingCapital = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.startingNetWorth) || 100000;
    const totalRevenue = (financials.revenueHistory || []).reduce((sum, r) => sum + r.total, 0);
    const totalCosts = (financials.costHistory || []).reduce((sum, c) => sum + c.total, 0);
    return startingCapital + totalRevenue - totalCosts;
}

function getDemandMultiplier(strategicChoices) {
    if (!strategicChoices || !strategicChoices.overall_strategy) return 1.0;
    const decision = STRATEGIC_DECISIONS.find((d) => d.id === 'overall_strategy');
    if (!decision) return 1.0;
    const option = decision.options.find((o) => o.value === strategicChoices.overall_strategy);
    return 1.0 + ((option && option.demandImpact) || 0);
}

function getScrapReduction(strategicChoices) {
    if (!strategicChoices || !strategicChoices.overall_strategy) return 0;
    const decision = STRATEGIC_DECISIONS.find((d) => d.id === 'overall_strategy');
    if (!decision) return 0;
    const option = decision.options.find((o) => o.value === strategicChoices.overall_strategy);
    return (option && option.scrapReduction) || 0;
}

function getLogisticsBonus(strategicChoices) {
    if (!strategicChoices || !strategicChoices.overall_strategy) return 0;
    const decision = STRATEGIC_DECISIONS.find((d) => d.id === 'overall_strategy');
    if (!decision) return 0;
    const option = decision.options.find((o) => o.value === strategicChoices.overall_strategy);
    return (option && option.logisticsImpact) || 0;
}

function getCurrentStrategicChoices(gameState) {
    return (
        (gameState && gameState.currentStrategicChoices) ||
        (gameState && gameState.salesData && gameState.salesData.strategicDecisions) ||
        createNeutralStrategicChoices()
    );
}

function getNextStrategicChoices(gameState) {
    return (
        (gameState && gameState.nextStrategicChoices) ||
        getCurrentStrategicChoices(gameState)
    );
}

function formatRoundLabel(round) {
    return `Round ${round}`;
}

function formatRoundShort(round) {
    return `R${round}`;
}

function formatRoundDuration(count) {
    return `${count} round${count === 1 ? '' : 's'}`;
}

function buildSalesAdvisorHistory(gameState, salesData) {
    const actualHistory = ((salesData && salesData.demandHistory) || SALES_CONFIG.initialDemandHistory || [])
        .filter((record) => record && Number.isFinite(Number(record.demand)));
    const currentForecast = gameState.currentDemandForecast || gameState.systemRequirement;

    if (!currentForecast || actualHistory.some((record) => record.turn === gameState.currentTurn)) {
        return actualHistory;
    }

    return [
        ...actualHistory,
        {
            turn: gameState.currentTurn,
            demand: currentForecast,
            forecastProxy: true
        }
    ];
}

function getActiveInvestmentEffects(gameState) {
    const inv = gameState && gameState.investment && gameState.investment.activeInvestment;
    if (!inv) return null;
    if (gameState.currentTurn >= inv.endTurn) return null;
    return inv.effects;
}

// Strategic board vote opens after every 4th round (before the final round)
function isInvestmentVoteTurn(currentTurn, totalTurns) {
    const maxTurns = totalTurns || (typeof GAME_CONFIG !== 'undefined' ? GAME_CONFIG.totalTurns : 12);
    const interval = (typeof GameConfig !== 'undefined' && GameConfig.investment && GameConfig.investment.votingInterval) || 4;
    return currentTurn > 0 && currentTurn % interval === 0 && currentTurn < maxTurns;
}

// Multi-metric campaign evaluation scaled fairly to campaign length (8, 12, or 20 rounds)
function evaluateTeamPerformance(gameState) {
    const totalTurns = getGameTotalTurns(gameState);
    const f = (gameState && gameState.financials) || { netWorth: 100000, revenueHistory: [], costHistory: [] };
    const startingCapital = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.startingNetWorth) || 100000;
    const netGain = f.netWorth - startingCapital;

    // Target net gain scales linearly with campaign length (~₺14,000/round for an A-tier financial score)
    const targetGainForFullFinancialScore = totalTurns * 14000;
    const financialScore = Math.max(0, Math.min(100, 50 + (netGain / Math.max(1, targetGainForFullFinancialScore)) * 50));

    const forecastHistory = (gameState && gameState.salesData && gameState.salesData.forecastHistory) || [];
    const avgAccuracy = forecastHistory.length > 0
        ? forecastHistory.reduce((sum, h) => sum + (h.accuracy || 0), 0) / forecastHistory.length
        : 1;

    const totalActualDemand = forecastHistory.reduce((sum, h) => sum + (h.actualDemand || 0), 0);
    const totalUnitsSold = forecastHistory.reduce((sum, h) => sum + (h.unitsSold !== undefined ? h.unitsSold : (h.actualDemand || 0)), 0);
    const serviceLevel = totalActualDemand > 0 ? Math.min(1, totalUnitsSold / totalActualDemand) : 1;

    const prodHistory = ((gameState && gameState.history) || []).filter((h) => h.turn > 0);
    const avgProdEff = prodHistory.length > 0
        ? prodHistory.reduce((sum, h) => sum + (h.efficiency || 0), 0) / prodHistory.length
        : 0.75;

    const compositeScore = Math.round(
        financialScore * 0.60 +
        serviceLevel * 100 * 0.20 +
        ((avgAccuracy * 0.6 + avgProdEff * 0.4) * 100) * 0.20
    );

    let grade;
    if (compositeScore >= 85 && f.netWorth >= startingCapital + totalTurns * 9000) {
        grade = { letter: 'A', color: '#1E7E4E', desc: 'Outstanding end-to-end supply chain execution' };
    } else if (compositeScore >= 74 && f.netWorth >= startingCapital + totalTurns * 4000) {
        grade = { letter: 'B', color: '#1F7A6B', desc: 'Strong cost discipline and reliable fulfillment' };
    } else if (compositeScore >= 60 && f.netWorth >= startingCapital) {
        grade = { letter: 'C', color: '#B4690E', desc: 'Profitable operation with room to tighten margins' };
    } else if (compositeScore >= 45 || f.netWorth >= startingCapital * 0.75) {
        grade = { letter: 'D', color: '#C84B24', desc: 'Below target — inspect forecast misses, stockouts, and routing' };
    } else {
        grade = { letter: 'F', color: '#C23B32', desc: 'Sustained losses across the campaign' };
    }

    return {
        compositeScore,
        financialScore: Math.round(financialScore),
        serviceLevel,
        avgAccuracy,
        avgProdEff,
        netGain,
        grade
    };
}

// Compute the active round's market demand scenario and city allocation upfront when
// advancing to Round T+1, so Logistics routes real customer demand (not the forecast),
// closing the Sales over-forecasting exploit while keeping classroom seeds identical.
function computeRoundDemandScenario(state, roundNumber, strategyChoices, context) {
    const ctx = context || {};
    const classCode = ctx.classCode || state.classCode || null;
    const demandScenarioSeed = ctx.demandScenarioSeed || state.demandScenarioSeed || classCode || null;
    const demandHistory = (state.salesData && state.salesData.demandHistory) || SALES_CONFIG.initialDemandHistory;
    const trendForecast = calculateTrendForecast(demandHistory);
    const expectedDemand = trendForecast * (1 + SALES_CONFIG.marketGrowthRate);
    const demandMultiplier = getDemandMultiplier(strategyChoices);
    const investmentEffects = getActiveInvestmentEffects({ ...state, currentTurn: roundNumber });
    const variabilityReduction = (investmentEffects && investmentEffects.demandVariabilityReduction) || 0;
    const effectiveVariability = Math.max(0.05, SALES_CONFIG.demandVariability - variabilityReduction);
    const activeEvent = getActiveMarketEvent(state, roundNumber);
    const eventDemandMultiplier = (activeEvent && activeEvent.effects && activeEvent.effects.demandMultiplier) || 1;

    return resolveDemandScenario({
        classCode,
        demandScenarioSeed,
        round: roundNumber,
        expectedDemand,
        effectiveVariability,
        demandMultiplier,
        eventDemandMultiplier
    });
}

function rollPlanningTargetsForward(state, options) {
    const opts = options || {};
    const nextTurn = state.currentTurn + 1;
    const currentStrategy = state.nextStrategicChoices || getCurrentStrategicChoices(state);
    const currentForecast = state.nextDemandForecast || state.currentDemandForecast || state.systemRequirement || 1800;
    const currentForecastMethod = state.nextForecastMethod || state.currentForecastMethod || 'manual';
    const currentProductionGoal = state.production && state.production.nextGoal
        ? state.production.nextGoal
        : createEmptyProductionGoal(nextTurn);
    const classCode = opts.classCode || state.classCode || null;
    const demandScenarioSeed = opts.demandScenarioSeed || state.demandScenarioSeed || classCode || null;
    const activeDemandRng = demandScenarioSeed
        ? createSeededRandom(`${demandScenarioSeed}:active-demands:${nextTurn}`)
        : Math.random;

    // Pre-realize Round T+1 actual customer demand so Logistics delivers genuine market orders
    // rather than an arbitrarily inflated Sales forecast.
    const roundDemandScenario = computeRoundDemandScenario(state, nextTurn, currentStrategy, {
        classCode,
        demandScenarioSeed
    });

    return {
        ...state,
        classCode,
        demandScenarioSeed,
        currentTurn: nextTurn,
        currentDemandForecast: currentForecast,
        nextDemandForecast: null,
        currentForecastMethod,
        nextForecastMethod: null,
        currentStrategicChoices: currentStrategy,
        nextStrategicChoices: currentStrategy,
        systemRequirement: currentForecast,
        activeRoundDemandScenario: roundDemandScenario,
        activeDemands: typeof generateActiveDemands === 'function'
            ? generateActiveDemands(roundDemandScenario.actualDemand, 12, 17, activeDemandRng)
            : state.activeDemands,
        salesData: {
            ...state.salesData,
            currentForecast,
            pendingForecast: null,
            strategicDecisions: currentStrategy,
            pendingStrategicDecisions: currentStrategy
        },
        production: {
            ...(state.production || {}),
            currentGoal: currentProductionGoal,
            nextGoal: null
        },
        productionMRP: createEmptyProductionGoal(nextTurn + 1)
    };
}
