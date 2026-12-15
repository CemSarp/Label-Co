const { useState, useEffect } = React;

// =============================================================================
// GAME CONFIGURATION
// =============================================================================
// Single source of truth for economic constants, suppliers, customer cities,
// foreshadowed market events, campaign presets, and initial state factory.
// =============================================================================

const GameConfig = {

    // -------------------------------------------------------------------------
    // CORE — Global simulation constants shared across all modules
    // -------------------------------------------------------------------------
    core: {
        totalTurns: 12,                 // Default classroom standard (selectable: 8, 12, or 20)
        campaignPresets: [
            { id: 'sprint', turns: 8, label: 'Quick Sprint', durationHint: '~15 min', description: 'Fast 8-round run with 1 strategic board vote' },
            { id: 'standard', turns: 12, label: 'Classroom Standard', durationHint: '~25 min', description: 'Balanced 12-round course session with 2 board votes' },
            { id: 'full', turns: 20, label: 'Full Campaign', durationHint: '~40 min', description: 'Extended 20-round executive run with 4 board votes' }
        ],
        baseCapacity: 1400,             // Balanced starting plant capacity (units/round)
        startingNetWorth: 100000,       // Opening capital (₺)
        fixedOverheadPerRound: 16000,   // Facility rent, base labor & fleet upkeep per round (₺)
        conversionCost: 12,             // Assembly cost per finished unit (₺)
        scrapProbability: 0.05,
        scrapAmount: 0.02,              // 2% baseline scrap rate
        salvageRates: {                 // Final-round ending inventory credit (~50% direct value)
            box: 4.5,
            label: 2.25,
            finishedProduct: 18
        }
    },

    // -------------------------------------------------------------------------
    // SALES — Demand model, pricing, forecast alignment, and strategy options
    // -------------------------------------------------------------------------
    sales: {
        initialDemandHistory: [
            { turn: -9, demand: 1280 },
            { turn: -8, demand: 1330 },
            { turn: -7, demand: 1390 },
            { turn: -6, demand: 1440 },
            { turn: -5, demand: 1500 },
            { turn: -4, demand: 1560 },
            { turn: -3, demand: 1620 },
            { turn: -2, demand: 1680 },
            { turn: -1, demand: 1740 },
            { turn: 0, demand: 1800 }
        ],
        demandVariability: 0.14,        // ±14% stochastic noise per round
        smoothingAlpha: 0.3,
        basePrice: 59,                  // Base selling price per unit (₺)
        marketGrowthRate: 0.005,        // +0.5% per round baseline growth
        forecastToleranceRatio: 0.05,   // 5% error tolerance before planning variance fee applies
        forecastVarianceFeePerUnit: 2,  // ₺/unit rescheduling overhead for forecast error beyond 5%

        strategicDecisions: [
            {
                id: 'overall_strategy',
                question: 'Market Strategy',
                description: 'Select your overall market strategy',
                options: [
                    {
                        value: 'none',
                        label: 'No Strategy',
                        effect: 'Standard operation at ₺59/unit, no extra costs or boosts',
                        demandImpact: 0,
                        priceMultiplier: 1.0,
                        logisticsImpact: 0,
                        scrapReduction: 0,
                        cost: 0
                    },
                    {
                        value: 'basic',
                        label: 'Discount Strategy (₺5,000)',
                        effect: '+8% demand, discounted pricing (₺53.10/unit), slight quality/logistics boost',
                        demandImpact: 0.08,
                        priceMultiplier: 0.90,
                        logisticsImpact: 0.05,
                        scrapReduction: 0.01,
                        cost: 5000
                    },
                    {
                        value: 'premium',
                        label: 'Premium Strategy (₺15,000)',
                        effect: '+15% demand, premium pricing (₺67.85/unit), high quality/logistics boost',
                        demandImpact: 0.15,
                        priceMultiplier: 1.15,
                        logisticsImpact: 0.10,
                        scrapReduction: 0.02,
                        cost: 15000
                    }
                ]
            }
        ]
    },

    // -------------------------------------------------------------------------
    // FORESHADOWED MARKET EVENTS — Announced 1 round in advance for strategic play
    // Deterministic per classCode/seed so every competing team faces the same arc.
    // -------------------------------------------------------------------------
    events: {
        catalog: [
            {
                id: 'retail_surge',
                title: 'Seasonal Packaging Surge',
                category: 'demand',
                summary: 'Major retail promotions lift expected market demand by +18%.',
                actionHint: 'Sales should raise next round forecast; Production should verify plant capacity.',
                effects: { demandMultiplier: 1.18 }
            },
            {
                id: 'pulp_tightness',
                title: 'Raw Pulp Supply Tightness',
                category: 'purchasing',
                summary: 'Corrugated board and label stock prices rise +20% for one round.',
                actionHint: 'Purchasing can pre-order stock this round before supplier rates climb.',
                effects: { materialPriceMultiplier: 1.20 }
            },
            {
                id: 'diesel_surcharge',
                title: 'Anatolian Diesel Surcharge',
                category: 'logistics',
                summary: 'Highway fuel surcharges increase route transport costs by +25%.',
                actionHint: 'Logistics should tighten stops and lower cruise speed within the 40h cap.',
                effects: { logisticsCostMultiplier: 1.25 }
            },
            {
                id: 'market_cooldown',
                title: 'Regional Order Cooldown',
                category: 'demand',
                summary: 'B2B customers draw down inventory, pulling expected demand down by −14%.',
                actionHint: 'Avoid overproducing next round to keep finished-goods holding costs low.',
                effects: { demandMultiplier: 0.86 }
            },
            {
                id: 'export_contract',
                title: 'Premium Export Contract',
                category: 'sales',
                summary: 'High-margin export orders raise demand +12% and boost selling price by +₺4/unit.',
                actionHint: 'Maximize fulfillment next round to capture the higher unit margin.',
                effects: { demandMultiplier: 1.12, priceBonusPerUnit: 4 }
            },
            {
                id: 'port_congestion',
                title: 'Port Congestion Advisory',
                category: 'purchasing',
                summary: 'Long-distance supplier deliveries take +1 extra round of lead time.',
                actionHint: 'Rely on safety stock or short-lead suppliers until transit clears.',
                effects: { leadTimePenalty: 1 }
            }
        ]
    },

    // -------------------------------------------------------------------------
    // PURCHASING — Ordering rules, warehouse, suppliers, and crises
    // -------------------------------------------------------------------------
    purchasing: {
        orderingCost: 1000,
        holdingCostPerUnit: 0.90,
        holdingCostBox: 1.0,
        holdingCostLabel: 0.80,
        overflowPenaltyPerUnit: 5,

        calculatePurchaseAdvice: (demand, holdingCost, materialType, context) => {
            if (typeof PurchasingCalculator !== 'undefined') {
                return PurchasingCalculator.calculatePurchaseAdvice(demand, holdingCost, materialType, context);
            }
            const ctx = context || {};
            const suppliers = ctx.suppliers || GameConfig.purchasing.suppliers;
            const currentStock = ctx.currentStock || 0;
            const pendingArrivals = ctx.pendingArrivals || 0;
            const plannedRequirement = Math.max(0, Math.round(
                ctx.rawNeed !== undefined ? ctx.rawNeed : demand
            ));

            const netDemand = Math.max(0, plannedRequirement - currentStock - pendingArrivals);
            if (netDemand <= 0) {
                return { supplier: null, Q: 0, netDemand: 0, reason: 'Stock covers demand.' };
            }

            const S = GameConfig.purchasing.orderingCost || 1000;
            const D = plannedRequirement;
            const H = holdingCost > 0 ? holdingCost : 1;
            const lostSalesPenalty = (GameConfig.logistics && GameConfig.logistics.lostSalesPenalty) || 10;

            let bestOption = null;
            let lowestEvaluatedCost = Infinity;

            for (const supplier of suppliers) {
                let stockoutUnits = 0;
                if (supplier.leadTime > 1) {
                    const turnsMissed = supplier.leadTime - 1;
                    const requiredBeforeArrival = turnsMissed * D;
                    const survivalBuffer = currentStock + pendingArrivals;
                    stockoutUnits = Math.max(0, requiredBeforeArrival - survivalBuffer);
                }

                for (const tier of supplier.discountTiers) {
                    const theoreticalEOQ = Math.round(Math.sqrt((2 * D * S) / H));
                    const candidateQ = theoreticalEOQ < tier.minQuantity
                        ? Math.max(netDemand, tier.minQuantity)
                        : Math.max(netDemand, theoreticalEOQ);

                    let unitPrice = supplier.prices[materialType] * (1 - tier.discount);
                    if (supplier.isBundle) {
                        unitPrice *= 0.95;
                    }

                    const purchaseCostPerTurn = D * unitPrice;
                    const setupCostPerTurn = (D / candidateQ) * S;
                    const holdingCostPerTurn = (candidateQ / 2) * H;
                    const unamortizedStockoutPenalty = stockoutUnits * lostSalesPenalty;
                    const totalEvaluatedCost = purchaseCostPerTurn + setupCostPerTurn + holdingCostPerTurn + unamortizedStockoutPenalty;

                    if (totalEvaluatedCost < lowestEvaluatedCost) {
                        lowestEvaluatedCost = totalEvaluatedCost;
                        bestOption = { supplier, Q: candidateQ };
                    }
                }
            }

            if (!bestOption) return { supplier: null, Q: 0, netDemand, reason: 'No viable option found.' };
            return { supplier: bestOption.supplier, Q: bestOption.Q, netDemand, reason: null };
        },

        warehouseUpgrades: {
            normal: {
                name: 'Normal Upgrade',
                capacityBoost: 0.20,
                holdingCostReduction: 0.05,
                cost: 2500,
                constructionTurns: 2
            },
            large: {
                name: 'Large Upgrade',
                capacityBoost: 0.40,
                holdingCostReduction: 0.10,
                cost: 6000,
                constructionTurns: 4
            }
        },

        suppliers: [
            {
                id: 1,
                name: 'Alpha Supplies',
                prices: { boxes: 11, labels: 5.50 },
                leadTime: 1,
                discountTiers: [
                    { minQuantity: 0, discount: 0 }
                ]
            },
            {
                id: 2,
                name: 'Beta Materials',
                prices: { boxes: 9, labels: 4.50 },
                leadTime: 2,
                discountTiers: [
                    { minQuantity: 0, discount: 0 },
                    { minQuantity: 1500, discount: 0.05 },
                    { minQuantity: 3000, discount: 0.10 }
                ]
            },
            {
                id: 3,
                name: 'Delta Traders',
                prices: { boxes: 7, labels: 3.50 },
                leadTime: 3,
                discountTiers: [
                    { minQuantity: 0, discount: 0 },
                    { minQuantity: 4000, discount: 0.15 }
                ]
            }
        ],

        crises: [
            {
                id: 1,
                name: 'Supplier Strike',
                effect: 'Material prices increased by 50%',
                priceMultiplier: 1.5
            },
            {
                id: 2,
                name: 'Logistics Delay',
                effect: 'Expedited shipping required (+₺500 Flat Charge)',
                flatPenalty: 500
            },
            {
                id: 3,
                name: 'Quality Control Failure',
                effect: '20% of received materials rejected',
                quantityMultiplier: 0.8
            }
        ]
    },

    // -------------------------------------------------------------------------
    // PRODUCTION — Holding cost and random disruptions
    // -------------------------------------------------------------------------
    production: {
        holdingCostFinishedProduct: 2.20,
        crises: [
            {
                id: 1,
                name: 'Label Printing Failure',
                effect: 'Production cost increased by 50%',
                costMultiplier: 1.5
            },
            {
                id: 4,
                name: 'Software Crash',
                effect: 'Production occurs with 10% scrap rate',
                scrapIncrease: 0.10
            },
            {
                id: 8,
                name: 'Double Machine Failure',
                effect: 'Planned production is cancelled',
                productionCancel: true
            },
            {
                id: 9,
                name: 'Box Folding Failure',
                effect: '20% of production goes to scrap',
                scrapIncrease: 0.20
            }
        ]
    },

    // -------------------------------------------------------------------------
    // LOGISTICS — Vehicle fleet and Anatolian delivery network
    // -------------------------------------------------------------------------
    logistics: {
        depot: {
            id: 'DEPOT',
            name: 'Company Base',
            x: 11,
            y: 12
        },

        maxRouteHours: 40,

        truckTypes: {
            small: {
                id: 'small',
                name: 'Small Truck',
                capacity: 600,
                maxStops: 4,
                baseCost: 1000,
                costPerKm: 2.5,
                iconKey: 'truckSmall',
                purchaseCost: 9000
            },
            big: {
                id: 'big',
                name: 'Big Truck',
                capacity: 1200,
                maxStops: 8,
                baseCost: 2500,
                costPerKm: 5.0,
                iconKey: 'truckBig',
                purchaseCost: 19000
            }
        },
        lostSalesPenalty: 10,

        customers: [
            { id: 'M001', name: 'Istanbul', demand: 600, x: 15, y: 20 },
            { id: 'M002', name: 'Ankara', demand: 450, x: 45, y: 35 },
            { id: 'M003', name: 'Izmir', demand: 400, x: 10, y: 55 },
            { id: 'M004', name: 'Antalya', demand: 350, x: 30, y: 75 },
            { id: 'M005', name: 'Bursa', demand: 380, x: 20, y: 30 },
            { id: 'M006', name: 'Adana', demand: 310, x: 60, y: 75 },
            { id: 'M007', name: 'Konya', demand: 280, x: 40, y: 60 },
            { id: 'M008', name: 'Gaziantep', demand: 290, x: 70, y: 80 },
            { id: 'M009', name: 'Kayseri', demand: 250, x: 55, y: 50 },
            { id: 'M010', name: 'Samsun', demand: 220, x: 60, y: 15 },
            { id: 'M011', name: 'Trabzon', demand: 210, x: 80, y: 20 },
            { id: 'M012', name: 'Erzurum', demand: 180, x: 85, y: 35 },
            { id: 'M013', name: 'Van', demand: 160, x: 95, y: 55 },
            { id: 'M014', name: 'Diyarbakir', demand: 240, x: 80, y: 70 },
            { id: 'M015', name: 'Urfa', demand: 230, x: 75, y: 80 },
            { id: 'M016', name: 'Mersin', demand: 260, x: 55, y: 80 },
            { id: 'M017', name: 'Malatya', demand: 190, x: 70, y: 55 },
            { id: 'M018', name: 'Eskisehir', demand: 200, x: 30, y: 40 },
            { id: 'M019', name: 'Denizli', demand: 170, x: 20, y: 65 },
            { id: 'M020', name: 'Maras', demand: 150, x: 65, y: 70 }
        ]
    },

    // -------------------------------------------------------------------------
    // INVESTMENT — Strategic board votes every 4 rounds
    // -------------------------------------------------------------------------
    investment: {
        votingInterval: 4,
        options: [
            {
                id: 'market_research',
                name: 'Market Research',
                description: 'Detailed market analysis reduces demand uncertainty',
                cost: 25000,
                duration: 4,
                iconKey: 'trendingUp',
                effects: {
                    demandVariabilityReduction: 0.05
                }
            },
            {
                id: 'factory_modernization',
                name: 'Factory Modernization',
                description: 'New equipment increases capacity and reduces scrap',
                cost: 25000,
                duration: 4,
                iconKey: 'factory',
                effects: {
                    capacityBonus: 250,
                    scrapReduction: 0.01
                }
            },
            {
                id: 'supplier_partnership',
                name: 'Supplier Partnership',
                description: 'Strategic partnership reduces material costs and lead times',
                cost: 25000,
                duration: 4,
                iconKey: 'handshake',
                effects: {
                    materialCostReduction: 0.15,
                    leadTimeReduction: 1
                }
            },
            {
                id: 'fleet_upgrade',
                name: 'Fleet Upgrade',
                description: 'Modern vehicles reduce transportation costs',
                cost: 25000,
                duration: 4,
                iconKey: 'truck',
                effects: {
                    transportCostReduction: 0.20
                }
            }
        ]
    }
};

function hashStringToUint32(input) {
    const text = String(input || '');
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function createSeededRandom(seedInput) {
    let state = hashStringToUint32(seedInput) || 0x9e3779b9;
    return function seededRandom() {
        state += 0x6D2B79F5;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Build a deterministic schedule of foreshadowed market events for a campaign.
// Events fire at well-paced milestone rounds (e.g., R3, R6, R9, R13, R17) and are
// announced 1 round ahead so teams can adapt proactively.
function generateMarketEventSchedule(totalTurns, seedInput) {
    const turns = Number(totalTurns) || GameConfig.core.totalTurns;
    const eventTurns = [3, 6, 9, 13, 17].filter((t) => t <= turns);
    const catalog = GameConfig.events.catalog;
    const rng = seedInput ? createSeededRandom(`${seedInput}:market-events`) : Math.random;

    const pool = [...catalog];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const schedule = {};
    eventTurns.forEach((roundNum, idx) => {
        const evt = pool[idx % pool.length];
        schedule[roundNum] = {
            ...evt,
            round: roundNum,
            announcedRound: roundNum - 1
        };
    });
    return schedule;
}

function createNeutralStrategicChoices() {
    return { overall_strategy: 'none' };
}

function createEmptyProductionGoal(targetTurn) {
    return {
        targetTurn,
        mpsQuantity: 0,
        boxesNeeded: 0,
        labelsNeeded: 0
    };
}

function createProductionGoal(targetTurn, mpsQuantity, boxesNeeded, labelsNeeded) {
    return {
        targetTurn,
        mpsQuantity: Math.max(0, Math.round(mpsQuantity || 0)),
        boxesNeeded: Math.max(0, Math.round(boxesNeeded || 0)),
        labelsNeeded: Math.max(0, Math.round(labelsNeeded || 0))
    };
}

function generateActiveDemands(targetDemand, minLocations = 12, maxLocations = 17, rng = Math.random) {
    const customers = GameConfig.logistics.customers;
    const safeTarget = Math.max(200, Math.round(targetDemand || 1800));
    const numLocations = Math.floor(rng() * (maxLocations - minLocations + 1)) + minLocations;

    const shuffled = [...customers];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const selected = shuffled.slice(0, numLocations);

    const weights = selected.map(() => rng() * 0.5 + 0.5);
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);

    const demands = {};
    let currentSum = 0;

    selected.forEach((c, index) => {
        if (index === selected.length - 1) {
            demands[c.id] = Math.max(10, safeTarget - currentSum);
        } else {
            let demand = Math.round((weights[index] / totalWeight) * safeTarget);
            if (demand < 10) demand = 10;
            demands[c.id] = demand;
            currentSum += demand;
        }
    });

    return demands;
}

function createInitialGameState(options) {
    const opts = options || {};
    const totalTurns = [8, 12, 20].includes(Number(opts.totalTurns))
        ? Number(opts.totalTurns)
        : GameConfig.core.totalTurns;
    const advisorMode = opts.advisorMode === 'challenge' ? 'challenge' : 'guided';
    const eventsEnabled = opts.eventsEnabled !== false;

    const demandScenarioSeed = opts.demandScenarioSeed || opts.classCode || null;
    const historicalRng = demandScenarioSeed
        ? createSeededRandom(`${demandScenarioSeed}:initial-history`)
        : Math.random;
    const activeDemandRng = demandScenarioSeed
        ? createSeededRandom(`${demandScenarioSeed}:active-demands:1`)
        : Math.random;

    const initialForecast = 1800;
    const neutralStrategy = createNeutralStrategicChoices();
    const eventSchedule = eventsEnabled
        ? generateMarketEventSchedule(totalTurns, demandScenarioSeed)
        : {};

    return {
        currentTurn: 1,
        totalTurns,
        settings: {
            totalTurns,
            advisorMode,
            eventsEnabled
        },
        classCode: opts.classCode || null,
        demandScenarioSeed,
        demandScenarioHistory: [],
        marketEvents: eventSchedule,
        activeRoundDemandScenario: {
            seed: demandScenarioSeed ? `${demandScenarioSeed}:demand:1` : null,
            round: 1,
            expectedDemand: initialForecast,
            effectiveVariability: 0,
            demandMultiplier: 1,
            eventDemandMultiplier: 1,
            randomFactor: 1,
            baseDemand: initialForecast,
            actualDemand: initialForecast
        },
        capacity: GameConfig.core.baseCapacity,

        // Centralized inventory — balanced so Round 1 Purchasing is an active decision
        inventory: {
            boxes: 1200,
            labels: 1200,
            finishedProducts: 2000
        },

        currentDemandForecast: initialForecast,
        nextDemandForecast: null,
        currentForecastMethod: 'sample_forecast',
        nextForecastMethod: null,
        currentStrategicChoices: neutralStrategy,
        nextStrategicChoices: neutralStrategy,

        systemRequirement: initialForecast,
        activeDemands: generateActiveDemands(initialForecast, 12, 17, activeDemandRng),

        completedModules: {
            sales: false,
            production: false,
            purchasing: false,
            logistics: false
        },

        history: [
            { turn: 0, efficiency: 0.85, actualProduction: 1190, scrap: 0 }
        ],

        totalCost: 0,
        cumulativeEfficiency: 0,

        salesData: {
            demandHistory: GameConfig.sales.initialDemandHistory.map((record) => ({
                turn: record.turn,
                demand: Math.round(record.demand * (1 + (historicalRng() * 0.16 - 0.08)))
            })),
            forecastHistory: [],
            currentForecast: initialForecast,
            pendingForecast: null,
            actualDemand: null,
            forecastAccuracy: null,
            strategicDecisions: neutralStrategy,
            pendingStrategicDecisions: neutralStrategy,
            revenue: 0,
            totalRevenue: 0
        },

        purchasing: {
            currentTurn: 1,
            history: [],
            totalCost: 0,
            pendingOrders: [],
            warehouseCapacity: 4000,
            holdingCostBox: GameConfig.purchasing.holdingCostBox,
            holdingCostLabel: GameConfig.purchasing.holdingCostLabel,
            upgradeCount: 0,
            activeConstruction: null,
            totalHoldingCost: 0
        },

        financials: {
            netWorth: GameConfig.core.startingNetWorth,
            revenueHistory: [],
            costHistory: [],
            netWorthHistory: [{ turn: 0, netWorth: GameConfig.core.startingNetWorth }]
        },

        logistics: {
            history: [],
            totalCost: 0,
            ownedFleet: [
                { id: 'default-big-1', type: 'big', label: 'Big Truck #1' },
                { id: 'default-small-1', type: 'small', label: 'Small Truck #1' }
            ]
        },

        crisisLog: [],

        production: {
            currentGoal: createEmptyProductionGoal(1),
            nextGoal: null,
            lastExecutedGoal: null,
            currentExecution: null
        },

        productionMRP: createEmptyProductionGoal(2),

        investment: {
            activeInvestment: null,
            history: [],
            lastVoteTurn: 0
        }
    };
}

const initialGameState = createInitialGameState();

// Backwards-compatible shims
const GAME_CONFIG = GameConfig.core;
const SALES_CONFIG = GameConfig.sales;
const PURCHASING_CONFIG = GameConfig.purchasing;
const PRODUCTION_CONFIG = GameConfig.production;
const LOGISTICS_CONFIG = GameConfig.logistics;
const LOGISTICS_CUSTOMERS = GameConfig.logistics.customers;
const SUPPLIERS = GameConfig.purchasing.suppliers;
const PURCHASING_CRISES = GameConfig.purchasing.crises;
const CRISIS_SCENARIOS = GameConfig.production.crises;
const STRATEGIC_DECISIONS = GameConfig.sales.strategicDecisions;
const INVESTMENT_OPTIONS = GameConfig.investment.options;
