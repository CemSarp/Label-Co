"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/engine/index.ts
var index_exports = {};
__export(index_exports, {
  CORRIDOR_META: () => CORRIDOR_META,
  GAME_CONFIG: () => GAME_CONFIG,
  ROLES: () => ROLES,
  ROLE_META: () => ROLE_META,
  advanceToNextRound: () => advanceToNextRound,
  applyInvestmentVoteAndAdvance: () => applyInvestmentVoteAndAdvance,
  backtestForecastModels: () => backtestForecastModels,
  calculateBullwhipRatio: () => calculateBullwhipRatio,
  calculateDistance: () => calculateDistance,
  calculateExponentialSmoothing: () => calculateExponentialSmoothing,
  calculateForecastAccuracy: () => calculateForecastAccuracy,
  calculateForecastVarianceFee: () => calculateForecastVarianceFee,
  calculateHoltTrend: () => calculateHoltTrend,
  calculateLinearTrend: () => calculateLinearTrend,
  calculateMaterialAdvice: () => calculateMaterialAdvice,
  calculateMovingAverage: () => calculateMovingAverage,
  calculatePriceElasticityMultiplier: () => calculatePriceElasticityMultiplier,
  calculateRouteDistance: () => calculateRouteDistance,
  calculateStorageCosts: () => calculateStorageCosts,
  computeAiCopilotDecision: () => computeAiCopilotDecision,
  createCampaign: () => createCampaign,
  createSeededRandom: () => createSeededRandom,
  evaluateLogisticsPlan: () => evaluateLogisticsPlan,
  evaluateOrderLine: () => evaluateOrderLine,
  evaluateProductionPlan: () => evaluateProductionPlan,
  evaluatePurchasingPlan: () => evaluatePurchasingPlan,
  evaluateSingleRoute: () => evaluateSingleRoute,
  evaluateTeamPerformance: () => evaluateTeamPerformance,
  executeScheduledProductionRun: () => executeScheduledProductionRun,
  generateActiveDemands: () => generateActiveDemands,
  generateMarketEventSchedule: () => generateMarketEventSchedule,
  getActiveCustomers: () => getActiveCustomers,
  getActiveInvestmentEffects: () => getActiveInvestmentEffects,
  getAvailableCapacity: () => getAvailableCapacity,
  getEffectiveSuppliers: () => getEffectiveSuppliers,
  getLogisticsCostFactors: () => getLogisticsCostFactors,
  getPromoSpec: () => getPromoSpec,
  getSlaSpec: () => getSlaSpec,
  hashStringToUint32: () => hashStringToUint32,
  improveRouteTwoOpt: () => improveRouteTwoOpt,
  isInvestmentVoteTurn: () => isInvestmentVoteTurn,
  projectCommercialOutcome: () => projectCommercialOutcome,
  resolveDemandScenario: () => resolveDemandScenario,
  resolveRound: () => resolveRound,
  resolveTeamInvestmentVote: () => resolveTeamInvestmentVote,
  sanitizeLogisticsInput: () => sanitizeLogisticsInput,
  sanitizeProductionInput: () => sanitizeProductionInput,
  sanitizePurchasingInput: () => sanitizePurchasingInput,
  sanitizeSalesInput: () => sanitizeSalesInput,
  suggestRouteClarkeWright: () => suggestRouteClarkeWright
});
module.exports = __toCommonJS(index_exports);

// src/engine/config.ts
var ROLES = [
  "sales",
  "production",
  "purchasing",
  "logistics"
];
var ROLE_META = {
  sales: {
    name: "Sales & Demand",
    title: "VP Sales & Demand",
    shortCode: "SA",
    accent: "#1F7A6B",
    summary: "Forecasting models, nonlinear price elasticity, promos & B2B SLA contracts"
  },
  production: {
    name: "Production & Ops",
    title: "VP Production & Operations",
    shortCode: "PR",
    accent: "#B86B11",
    summary: "MPS regular/overtime scheduling, TPM reliability, Six Sigma SPC & CapEx"
  },
  purchasing: {
    name: "Purchasing & Stock",
    title: "VP Purchasing & Inventory",
    shortCode: "PU",
    accent: "#265C9B",
    summary: "Dual-sourcing EOQ, ROP safety stock, air expedite, QA audit & warehouse bays"
  },
  logistics: {
    name: "Logistics & Fleet",
    title: "VP Logistics & Distribution",
    shortCode: "LO",
    accent: "#C84B24",
    summary: "3D Anatolian CVRP routing, Clarke-Wright & 2-Opt, cruise speed & 3PL spot outsourcing"
  }
};
var CORRIDOR_META = {
  marmara: { name: "Marmara Hub", color: "#1F7A6B" },
  aegean_med: { name: "Aegean & Med", color: "#265C9B" },
  central: { name: "Central Anatolia", color: "#B86B11" },
  east: { name: "Eastern Corridor", color: "#C84B24" }
};
var GAME_CONFIG = {
  core: {
    defaultTurns: 12,
    campaignPresets: [
      {
        id: "sprint",
        turns: 8,
        label: "Quick Sprint",
        durationHint: "~15 min",
        description: "Fast 8-round run with 1 strategic board vote"
      },
      {
        id: "standard",
        turns: 12,
        label: "Classroom Standard",
        durationHint: "~25 min",
        description: "Balanced 12-round course session with 2 board votes"
      },
      {
        id: "full",
        turns: 20,
        label: "Full Campaign",
        durationHint: "~40 min",
        description: "Extended 20-round executive run with 4 board votes"
      }
    ],
    startingCapital: 1e5,
    fixedOverheadPerRound: 16e3,
    overdraftInterestRate: 0.04,
    // 4% per round on negative working-capital cash
    salvageRates: {
      box: 4.5,
      label: 2.25,
      finishedProduct: 18
    },
    initialInventory: {
      boxes: 1200,
      labels: 1200,
      finishedProducts: 2e3
    }
  },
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
    initialForecast: 1800,
    basePrice: 59,
    minPrice: 48,
    maxPrice: 72,
    priceElasticity: 1.65,
    demandVariability: 0.14,
    marketGrowthRate: 6e-3,
    forecastToleranceRatio: 0.05,
    forecastVarianceFeePerUnit: 2,
    postPromoDipMultiplier: 0.97,
    // -3% demand hangover when running promos back-to-back
    promoTiers: {
      none: {
        id: "none",
        label: "Organic Demand",
        cost: 0,
        demandBoost: 0,
        description: "No promotional outlay; steady baseline ordering without bullwhip dips."
      },
      trade: {
        id: "trade",
        label: "Trade Promotion",
        cost: 4500,
        demandBoost: 0.07,
        description: "+7% volume lift for next round; back-to-back promos trigger a 3% hangover dip."
      },
      campaign: {
        id: "campaign",
        label: "National Campaign",
        cost: 10500,
        demandBoost: 0.13,
        description: "+13% volume lift for next round; ensure factory & fleet can fulfill the spike."
      }
    },
    slaTiers: {
      standard: {
        id: "standard",
        label: "Standard SLA (92%)",
        targetFillRate: 0.92,
        priceBonusPerUnit: 0,
        lostSalesPenaltyPerUnit: 10,
        description: "Base unit price with standard \u20BA10/u lost-sales penalty."
      },
      priority: {
        id: "priority",
        label: "Priority B2B SLA (97%)",
        targetFillRate: 0.97,
        priceBonusPerUnit: 3.5,
        lostSalesPenaltyPerUnit: 16,
        description: "+\u20BA3.50/u bonus if fill rate >= 97%, else \u20BA16/u SLA breach penalty on shortages."
      }
    }
  },
  production: {
    baseCapacity: 1400,
    overtimeRatio: 0.25,
    // up to +25% flexible overtime above base capacity
    regularConversionCost: 12,
    overtimeConversionCost: 18.5,
    holdingCostFinishedProduct: 2.2,
    maintenanceTiers: {
      reactive: {
        id: "reactive",
        label: "Reactive Repair",
        cost: 0,
        crisisProbability: 0.22,
        oeeBonus: 0,
        description: "\u20BA0 upfront; 22% risk of unplanned line breakdown during shift."
      },
      scheduled: {
        id: "scheduled",
        label: "Scheduled PM",
        cost: 3500,
        crisisProbability: 0.09,
        oeeBonus: 0.02,
        description: "\u20BA3,500/round; cuts breakdown risk to 9% and stabilizes line cadence."
      },
      predictive: {
        id: "predictive",
        label: "Predictive TPM",
        cost: 7e3,
        crisisProbability: 0.03,
        oeeBonus: 0.05,
        description: "\u20BA7,000/round; sensor diagnostics cut breakdown risk to 3% (+5% OEE)."
      }
    },
    qualityTiers: {
      standard: {
        id: "standard",
        label: "Standard Sampling",
        cost: 0,
        baseScrapRate: 0.028,
        crisisScrapFactor: 1,
        description: "\u20BA0 upfront; 2.8% baseline defect rate."
      },
      spc: {
        id: "spc",
        label: "Six Sigma SPC",
        cost: 3200,
        baseScrapRate: 8e-3,
        crisisScrapFactor: 0.5,
        description: "\u20BA3,200/round; lowers baseline scrap to 0.8% and halves scrap spikes."
      }
    },
    capacityExpansions: {
      none: {
        id: "none",
        label: "Hold Capacity",
        increase: 0,
        cost: 0,
        leadTimeRounds: 0
      },
      small: {
        id: "small",
        label: "Small Line (+150u)",
        increase: 150,
        cost: 6500,
        leadTimeRounds: 1
      },
      medium: {
        id: "medium",
        label: "Medium Cell (+350u)",
        increase: 350,
        cost: 13500,
        leadTimeRounds: 1
      },
      large: {
        id: "large",
        label: "Full Packaging Line (+600u)",
        increase: 600,
        cost: 22e3,
        leadTimeRounds: 1
      }
    },
    crises: [
      {
        id: "label_printer_fault",
        name: "Label Applicator Drift",
        effect: "+45% conversion cost for emergency line recalibration",
        costMultiplier: 1.45
      },
      {
        id: "plc_firmware_halt",
        name: "PLC Controller Glitch",
        effect: "10% defect scrap on the production run",
        scrapIncrease: 0.1
      },
      {
        id: "die_cutter_jam",
        name: "Corrugator Die-Cutter Jam",
        effect: "18% scrap loss across cardboard folding",
        scrapIncrease: 0.18
      },
      {
        id: "main_drive_failure",
        name: "Main Drive Overheat",
        effect: "Shift halted at 40% output (60% unplanned downtime)",
        scrapIncrease: 0.6
      }
    ]
  },
  purchasing: {
    orderingCost: 1e3,
    // per distinct purchase order line
    sameSupplierBundleDiscount: 0.1,
    holdingCostBox: 1,
    holdingCostLabel: 0.8,
    overflowPenaltyPerUnit: 5,
    initialWarehouseCapacity: 4e3,
    qaAuditCost: 1500,
    qaCrisisMitigationFactor: 0.2,
    // cuts 20% QC rejection down to 4%
    expediteFixedFee: 2200,
    expeditePerUnitFee: 1.5,
    crisisProbability: 0.12,
    warehouseUpgrades: {
      none: {
        id: "none",
        name: "No Expansion",
        capacityBoost: 0,
        holdingCostReduction: 0,
        cost: 0,
        constructionTurns: 0
      },
      normal: {
        id: "normal",
        name: "High-Bay Racks (+25%)",
        capacityBoost: 0.25,
        holdingCostReduction: 0.05,
        cost: 3e3,
        constructionTurns: 2
      },
      large: {
        id: "large",
        name: "Automated AS/RS Wing (+50%)",
        capacityBoost: 0.5,
        holdingCostReduction: 0.1,
        cost: 6500,
        constructionTurns: 4
      }
    },
    suppliers: [
      {
        id: 1,
        name: "Alpha Supplies",
        shortName: "Alpha",
        color: "#C84B24",
        prices: { boxes: 11, labels: 5.5 },
        leadTime: 1,
        discountTiers: [{ minQuantity: 0, discount: 0 }]
      },
      {
        id: 2,
        name: "Beta Materials",
        shortName: "Beta",
        color: "#265C9B",
        prices: { boxes: 9, labels: 4.5 },
        leadTime: 2,
        discountTiers: [
          { minQuantity: 0, discount: 0 },
          { minQuantity: 1500, discount: 0.05 },
          { minQuantity: 3e3, discount: 0.1 }
        ]
      },
      {
        id: 3,
        name: "Delta Traders",
        shortName: "Delta",
        color: "#1F7A6B",
        prices: { boxes: 7, labels: 3.5 },
        leadTime: 3,
        discountTiers: [
          { minQuantity: 0, discount: 0 },
          { minQuantity: 3500, discount: 0.15 }
        ]
      }
    ],
    crises: [
      {
        id: "supplier_strike",
        name: "Paper Mill Strike",
        effect: "Spot material surcharge (+40% order cost)",
        priceMultiplier: 1.4
      },
      {
        id: "customs_clearance",
        name: "Port Clearance Bottleneck",
        effect: "Expedited customs handling (+\u20BA900 flat fee)",
        flatPenalty: 900
      },
      {
        id: "incoming_qc_fail",
        name: "Incoming Substrate Defect",
        effect: "20% of ordered lot rejected at receiving dock (4% with QA Audit)",
        quantityMultiplier: 0.8
      }
    ]
  },
  logistics: {
    depot: {
      id: "DEPOT",
      name: "Gebze Hub (Istanbul)",
      x: 14,
      y: 18
    },
    kmPerUnit: 10,
    maxRouteHours: 40,
    minSpeed: 45,
    maxSpeed: 100,
    defaultSpeed: 70,
    thirdPartyRatePerUnit: 16,
    // 3PL spot outsourcing rate (₺/unit)
    truckTypes: {
      small: {
        id: "small",
        name: "Regional Van",
        capacity: 600,
        maxStops: 4,
        baseCost: 1e3,
        costPerKm: 2.5,
        purchaseCost: 9e3
      },
      big: {
        id: "big",
        name: "Box Truck",
        capacity: 1200,
        maxStops: 8,
        baseCost: 2400,
        costPerKm: 4.8,
        purchaseCost: 19e3
      },
      semi: {
        id: "semi",
        name: "Articulated Semi",
        capacity: 1800,
        maxStops: 10,
        baseCost: 3600,
        costPerKm: 6.4,
        purchaseCost: 31e3
      }
    },
    customers: [
      { id: "M001", name: "Istanbul", corridor: "marmara", baseWeight: 1.45, x: 15, y: 20 },
      { id: "M005", name: "Bursa", corridor: "marmara", baseWeight: 1.05, x: 20, y: 31 },
      { id: "M018", name: "Eskisehir", corridor: "marmara", baseWeight: 0.72, x: 31, y: 39 },
      { id: "M003", name: "Izmir", corridor: "aegean_med", baseWeight: 1.15, x: 10, y: 55 },
      { id: "M019", name: "Denizli", corridor: "aegean_med", baseWeight: 0.65, x: 21, y: 64 },
      { id: "M004", name: "Antalya", corridor: "aegean_med", baseWeight: 0.95, x: 31, y: 76 },
      { id: "M016", name: "Mersin", corridor: "aegean_med", baseWeight: 0.78, x: 52, y: 80 },
      { id: "M006", name: "Adana", corridor: "aegean_med", baseWeight: 0.9, x: 60, y: 75 },
      { id: "M002", name: "Ankara", corridor: "central", baseWeight: 1.2, x: 44, y: 35 },
      { id: "M007", name: "Konya", corridor: "central", baseWeight: 0.85, x: 40, y: 61 },
      { id: "M009", name: "Kayseri", corridor: "central", baseWeight: 0.76, x: 56, y: 50 },
      { id: "M010", name: "Samsun", corridor: "central", baseWeight: 0.7, x: 58, y: 15 },
      { id: "M020", name: "Maras", corridor: "east", baseWeight: 0.56, x: 66, y: 68 },
      { id: "M008", name: "Gaziantep", corridor: "east", baseWeight: 0.84, x: 70, y: 79 },
      { id: "M015", name: "Urfa", corridor: "east", baseWeight: 0.68, x: 77, y: 80 },
      { id: "M017", name: "Malatya", corridor: "east", baseWeight: 0.6, x: 71, y: 55 },
      { id: "M011", name: "Trabzon", corridor: "east", baseWeight: 0.64, x: 79, y: 20 },
      { id: "M012", name: "Erzurum", corridor: "east", baseWeight: 0.54, x: 86, y: 35 },
      { id: "M014", name: "Diyarbakir", corridor: "east", baseWeight: 0.72, x: 82, y: 69 },
      { id: "M013", name: "Van", corridor: "east", baseWeight: 0.5, x: 94, y: 54 }
    ]
  },
  events: {
    catalog: [
      {
        id: "retail_surge",
        title: "Seasonal Packaging Surge",
        category: "demand",
        summary: "E-commerce promotions lift regional packaging demand by +18%.",
        actionHint: "Sales should raise forecast or firm up price; Production can activate Overtime.",
        effects: { demandMultiplier: 1.18 }
      },
      {
        id: "pulp_tightness",
        title: "Kraft Pulp Tightness",
        category: "purchasing",
        summary: "Raw corrugated stock and adhesive reels rise +20% for one round.",
        actionHint: "Purchasing can pre-order stock this round before vendor quotes spike.",
        effects: { materialPriceMultiplier: 1.2 }
      },
      {
        id: "diesel_surcharge",
        title: "Anatolian Diesel Surcharge",
        category: "logistics",
        summary: "Highway diesel spikes push private fleet route costs up +25%.",
        actionHint: "Logistics should tighten stops, lower cruise speed, or offload eastern cities to 3PL.",
        effects: { logisticsCostMultiplier: 1.25 }
      },
      {
        id: "market_cooldown",
        title: "Regional Order Cooldown",
        category: "demand",
        summary: "B2B accounts destock warehouses, pulling demand down -14%.",
        actionHint: "Trim MPS or lower price slightly to avoid excess finished-goods holding charges.",
        effects: { demandMultiplier: 0.86 }
      },
      {
        id: "export_contract",
        title: "EU Export Packaging Tender",
        category: "sales",
        summary: "Export orders boost demand +12% and raise realized selling price +\u20BA4/unit.",
        actionHint: "Protect fill rate next round to capture high-margin export volume.",
        effects: { demandMultiplier: 1.12, priceBonusPerUnit: 4 }
      },
      {
        id: "port_congestion",
        title: "Marmara Port Congestion",
        category: "purchasing",
        summary: "New supplier shipments take +1 extra round of transit lead time.",
        actionHint: "Lean on safety stock, Alpha 1R, or Air-Freight Expedite on in-transit orders.",
        effects: { leadTimePenalty: 1 }
      },
      {
        id: "grid_brownout",
        title: "Industrial Zone Voltage Dip",
        category: "production",
        summary: "Power fluctuations add +2.5% scrap unless Six Sigma SPC is active.",
        actionHint: "Production should enable Six Sigma SPC or Scheduled PM before the shift.",
        effects: { scrapDelta: 0.025 }
      },
      {
        id: "freight_rebate",
        title: "Green Corridor Toll Rebate",
        category: "logistics",
        summary: "Intercity highway rebates cut private fleet dispatch costs by -18%.",
        actionHint: "Great round to serve distant eastern cities with owned fleet instead of 3PL.",
        effects: { logisticsCostMultiplier: 0.82 }
      }
    ]
  },
  investment: {
    votingInterval: 4,
    options: [
      {
        id: "market_research",
        name: "Market Intelligence Lab",
        description: "Cuts random demand noise by 5 percentage points for 4 rounds.",
        cost: 25e3,
        duration: 4,
        effects: { demandVariabilityReduction: 0.05 }
      },
      {
        id: "factory_modernization",
        name: "Factory Automation",
        description: "+250 regular plant capacity and -1% baseline scrap for 4 rounds.",
        cost: 25e3,
        duration: 4,
        effects: { capacityBonus: 250, scrapReduction: 0.01 }
      },
      {
        id: "supplier_partnership",
        name: "Strategic Supplier Alliance",
        description: "-15% material unit prices and -1 round supplier lead time (min 1R) for 4 rounds.",
        cost: 25e3,
        duration: 4,
        effects: { materialCostReduction: 0.15, leadTimeReduction: 1 }
      },
      {
        id: "fleet_upgrade",
        name: "Aerodynamic Fleet Retrofit",
        description: "-20% private fleet transport costs across Anatolia for 4 rounds.",
        cost: 25e3,
        duration: 4,
        effects: { transportCostReduction: 0.2 }
      }
    ]
  }
};
function hashStringToUint32(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function createSeededRandom(seedInput) {
  let state = hashStringToUint32(seedInput) || 2654435769;
  return function seededRandom() {
    state = state + 1831565813 | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function generateMarketEventSchedule(totalTurns, seed, eventsEnabled) {
  if (!eventsEnabled) return {};
  const eventTurns = [3, 6, 9, 13, 17].filter((t) => t <= totalTurns);
  const rng = createSeededRandom(`${seed}:market-events`);
  const pool = [...GAME_CONFIG.events.catalog];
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
function generateActiveDemands(targetDemand, seed, minLocations = 12, maxLocations = 16) {
  const rng = createSeededRandom(seed);
  const customers = [...GAME_CONFIG.logistics.customers];
  const safeTarget = Math.max(300, Math.round(targetDemand || 1800));
  const numLocations = Math.floor(rng() * (maxLocations - minLocations + 1)) + minLocations;
  for (let i = customers.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [customers[i], customers[j]] = [customers[j], customers[i]];
  }
  const selected = customers.slice(0, numLocations);
  const weights = selected.map((c) => c.baseWeight * (0.75 + rng() * 0.5));
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const demands = {};
  let running = 0;
  selected.forEach((c, idx) => {
    if (idx === selected.length - 1) {
      demands[c.id] = Math.max(20, safeTarget - running);
    } else {
      const val = Math.max(20, Math.round(weights[idx] / totalWeight * safeTarget));
      demands[c.id] = val;
      running += val;
    }
  });
  const actualSum = Object.values(demands).reduce((s, v) => s + v, 0);
  if (actualSum !== safeTarget && selected.length > 0) {
    const largestId = selected.reduce(
      (best, c) => demands[c.id] > demands[best] ? c.id : best,
      selected[0].id
    );
    demands[largestId] = Math.max(20, demands[largestId] + (safeTarget - actualSum));
  }
  return demands;
}

// src/engine/forecasting.ts
function calculateMovingAverage(history, periods = 3) {
  if (!history.length) return GAME_CONFIG.sales.initialForecast;
  const p = Math.max(1, Math.min(periods, history.length));
  const slice = history.slice(-p);
  return Math.round(slice.reduce((sum, r) => sum + r.demand, 0) / slice.length);
}
function calculateExponentialSmoothing(history, alpha = 0.3) {
  if (!history.length) return GAME_CONFIG.sales.initialForecast;
  const a = Math.max(0.05, Math.min(0.95, alpha));
  let level = history[0].demand;
  for (let i = 1; i < history.length; i++) {
    level = a * history[i].demand + (1 - a) * level;
  }
  return Math.round(level);
}
function calculateHoltTrend(history, alpha = 0.35, beta = 0.25) {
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
    trend
  };
}
function calculateLinearTrend(history) {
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
function backtestForecastModels(history, params = {}) {
  const maWindow = Math.max(2, Math.min(6, Math.round(params.maWindow ?? 3)));
  const sesAlpha = Math.max(0.1, Math.min(0.9, params.sesAlpha ?? 0.3));
  const holtAlpha = Math.max(0.1, Math.min(0.9, params.holtAlpha ?? 0.35));
  const holtBeta = Math.max(0.05, Math.min(0.8, params.holtBeta ?? 0.25));
  const evalMethod = (method, label, predictAt) => {
    const fittedSeries = [];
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
    const trackingSignal = mad > 0 ? Math.round(signedErrSum / mad * 10) / 10 : 0;
    return {
      method,
      label,
      nextEstimate: predictAt(history),
      mape,
      mad,
      trackingSignal,
      fittedSeries
    };
  };
  return {
    moving_average: evalMethod(
      "moving_average",
      `Moving Avg (N=${maWindow})`,
      (h) => calculateMovingAverage(h, maWindow)
    ),
    exponential_smoothing: evalMethod(
      "exponential_smoothing",
      `Exp. Smoothing (\u03B1=${sesAlpha.toFixed(2)})`,
      (h) => calculateExponentialSmoothing(h, sesAlpha)
    ),
    holt_trend: evalMethod(
      "holt_trend",
      `Holt's Trend (\u03B1=${holtAlpha.toFixed(2)}, \u03B2=${holtBeta.toFixed(2)})`,
      (h) => calculateHoltTrend(h, holtAlpha, holtBeta).forecast
    )
  };
}
function calculatePriceElasticityMultiplier(unitPrice) {
  const clamped = Math.max(
    GAME_CONFIG.sales.minPrice,
    Math.min(GAME_CONFIG.sales.maxPrice, unitPrice)
  );
  const ratio = clamped / GAME_CONFIG.sales.basePrice;
  const multiplier = Math.pow(ratio, -GAME_CONFIG.sales.priceElasticity);
  return Math.round(multiplier * 1e3) / 1e3;
}
function getPromoSpec(tier) {
  return GAME_CONFIG.sales.promoTiers[tier] ?? GAME_CONFIG.sales.promoTiers.none;
}
function getSlaSpec(tier) {
  return GAME_CONFIG.sales.slaTiers[tier] ?? GAME_CONFIG.sales.slaTiers.standard;
}
function calculateForecastAccuracy(forecast, actualDemand) {
  if (!actualDemand || actualDemand <= 0) return 0;
  return Math.max(0, 1 - Math.abs(actualDemand - forecast) / actualDemand);
}
function calculateForecastVarianceFee(forecast, actualDemand) {
  if (!actualDemand || actualDemand <= 0) return 0;
  const tolerance = Math.round(actualDemand * GAME_CONFIG.sales.forecastToleranceRatio);
  const excessError = Math.max(0, Math.abs(actualDemand - forecast) - tolerance);
  return Math.round(excessError * GAME_CONFIG.sales.forecastVarianceFeePerUnit);
}
function projectCommercialOutcome(state, input, upcomingEvent) {
  const history = state.sales.demandHistory;
  const baseTrend = calculateLinearTrend(history) * (1 + GAME_CONFIG.sales.marketGrowthRate);
  const priceMult = calculatePriceElasticityMultiplier(input.unitPrice);
  const promo = getPromoSpec(input.promoTier);
  const promoMult = 1 + promo.demandBoost;
  const hasConsecutivePromoDip = input.promoTier !== "none" && state.sales.currentPromoTier !== "none" && state.sales.lastPromoTurn === state.currentTurn;
  const dipMult = hasConsecutivePromoDip ? GAME_CONFIG.sales.postPromoDipMultiplier : 1;
  const eventDemandMult = upcomingEvent?.effects.demandMultiplier ?? 1;
  const eventPriceBonus = upcomingEvent?.effects.priceBonusPerUnit ?? 0;
  const sla = getSlaSpec(input.slaTier);
  const expectedMarketDemand = Math.max(
    300,
    Math.round(baseTrend * priceMult * promoMult * dipMult * eventDemandMult)
  );
  const effectiveUnitPrice = input.unitPrice + eventPriceBonus + sla.priceBonusPerUnit;
  const investmentEffects = state.investment.activeInvestment && state.currentTurn + 1 < state.investment.activeInvestment.endTurn ? state.investment.activeInvestment.effects : null;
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
    effectiveVariability
  };
}
function resolveDemandScenario(params) {
  const trendForecast = calculateLinearTrend(params.demandHistory);
  const expectedDemand = trendForecast * (1 + GAME_CONFIG.sales.marketGrowthRate);
  const effectiveVariability = Math.max(
    0.05,
    GAME_CONFIG.sales.demandVariability - params.variabilityReduction
  );
  const priceMultiplier = calculatePriceElasticityMultiplier(params.unitPrice);
  const promoMultiplier = 1 + getPromoSpec(params.promoTier).demandBoost;
  const postPromoDipMultiplier = params.hasConsecutivePromoDip ? GAME_CONFIG.sales.postPromoDipMultiplier : 1;
  const eventDemandMultiplier = params.activeEvent?.effects.demandMultiplier ?? 1;
  const scenarioSeed = `${params.seed}:demand:${params.round}`;
  const rng = createSeededRandom(scenarioSeed);
  const randomFactor = 1 + (rng() * 2 - 1) * effectiveVariability;
  const actualDemand = Math.max(
    300,
    Math.round(
      expectedDemand * priceMultiplier * promoMultiplier * postPromoDipMultiplier * eventDemandMultiplier * randomFactor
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
    actualDemand
  };
}
function sanitizeSalesInput(raw) {
  const method = raw.forecastMethod === "moving_average" || raw.forecastMethod === "exponential_smoothing" || raw.forecastMethod === "holt_trend" || raw.forecastMethod === "manual" ? raw.forecastMethod : "holt_trend";
  const promoTier = raw.promoTier === "trade" || raw.promoTier === "campaign" ? raw.promoTier : "none";
  const slaTier = raw.slaTier === "priority" ? "priority" : "standard";
  const unitPrice = Math.max(
    GAME_CONFIG.sales.minPrice,
    Math.min(GAME_CONFIG.sales.maxPrice, Math.round((Number(raw.unitPrice) || GAME_CONFIG.sales.basePrice) * 2) / 2)
  );
  const forecast = Math.max(200, Math.min(1e4, Math.round(Number(raw.forecast) || GAME_CONFIG.sales.initialForecast)));
  return {
    forecast,
    forecastMethod: method,
    maWindow: raw.maWindow,
    sesAlpha: raw.sesAlpha,
    holtAlpha: raw.holtAlpha,
    holtBeta: raw.holtBeta,
    unitPrice,
    promoTier,
    slaTier
  };
}

// src/engine/production.ts
function getActiveInvestmentEffects(state, turnOverride) {
  const turn = turnOverride ?? state.currentTurn;
  const inv = state.investment.activeInvestment;
  if (!inv || turn >= inv.endTurn) return null;
  return inv.effects;
}
function getAvailableCapacity(state, turnOverride) {
  const turn = turnOverride ?? state.currentTurn;
  const invEffects = getActiveInvestmentEffects(state, turn);
  const pendingBonus = state.capacity.pendingExpansion && state.capacity.pendingExpansion.arrivalTurn <= turn ? state.capacity.pendingExpansion.increase : 0;
  const regularCapacity = state.capacity.base + pendingBonus + (invEffects?.capacityBonus ?? 0);
  const maxOvertimeCapacity = Math.round(regularCapacity * state.capacity.overtimeRatio);
  return {
    regularCapacity,
    maxOvertimeCapacity,
    totalCapacity: regularCapacity + maxOvertimeCapacity
  };
}
function evaluateProductionPlan(state, rawInput) {
  const input = sanitizeProductionInput(state, rawInput);
  const nextTurn = state.currentTurn + 1;
  const cap = getAvailableCapacity(state, nextTurn);
  const expSpec = GAME_CONFIG.production.capacityExpansions[input.capacityExpansion];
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
  const eventScrapDelta = upcomingEvent?.effects.scrapDelta ? input.qualityTier === "spc" ? upcomingEvent.effects.scrapDelta * 0.25 : upcomingEvent.effects.scrapDelta : 0;
  const expectedScrapRate = Math.max(
    2e-3,
    quality.baseScrapRate + eventScrapDelta - (invEffects?.scrapReduction ?? 0)
  );
  const expectedScrapUnits = Math.floor(plannedMPS * expectedScrapRate);
  const expectedGoodOutput = Math.max(0, plannedMPS - expectedScrapUnits);
  const arrivingBoxesNext = state.purchasing.pendingOrders.filter((o) => o.arrivalTurn <= nextTurn).reduce((sum, o) => sum + o.boxes, 0);
  const arrivingLabelsNext = state.purchasing.pendingOrders.filter((o) => o.arrivalTurn <= nextTurn).reduce((sum, o) => sum + o.labels, 0);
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
    estimatedTotalPlanCost: conversionCostEstimate + overtimeCostEstimate + maint.cost + quality.cost + expSpec.cost,
    crisisProbability: maint.crisisProbability
  };
}
function sanitizeProductionInput(state, raw) {
  const nextCap = getAvailableCapacity(state, state.currentTurn + 1);
  const mpsQuantity = Math.max(
    0,
    Math.min(nextCap.totalCapacity, Math.round(Number(raw.mpsQuantity) || 0))
  );
  const maintenanceTier = raw.maintenanceTier === "scheduled" || raw.maintenanceTier === "predictive" ? raw.maintenanceTier : "reactive";
  const qualityTier = raw.qualityTier === "spc" ? "spc" : "standard";
  const hasPending = Boolean(state.capacity.pendingExpansion);
  const candidateExp = !hasPending && (raw.capacityExpansion === "small" || raw.capacityExpansion === "medium" || raw.capacityExpansion === "large") ? raw.capacityExpansion : "none";
  return {
    mpsQuantity,
    maintenanceTier,
    qualityTier,
    capacityExpansion: candidateExp
  };
}
function executeScheduledProductionRun(state, seed) {
  const plannedMPS = Math.max(0, state.production.currentGoalMPS || 0);
  const maint = GAME_CONFIG.production.maintenanceTiers[state.production.currentMaintenanceTier];
  const quality = GAME_CONFIG.production.qualityTiers[state.production.currentQualityTier];
  const invEffects = getActiveInvestmentEffects(state);
  const cap = getAvailableCapacity(state);
  const rng = createSeededRandom(`${seed}:prod-shift:${state.currentTurn}`);
  const crisis = plannedMPS > 0 && rng() < maint.crisisProbability ? GAME_CONFIG.production.crises[Math.floor(rng() * GAME_CONFIG.production.crises.length)] : null;
  const eventScrapDelta = state.activeEvent?.effects.scrapDelta ? state.production.currentQualityTier === "spc" ? state.activeEvent.effects.scrapDelta * 0.25 : state.activeEvent.effects.scrapDelta : 0;
  let scrapRate = Math.max(
    2e-3,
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
  const oee = plannedMPS > 0 ? Math.min(1, Math.max(0, availability * performance * yieldRate + maint.oeeBonus)) : 0;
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
  const execution = {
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
    executedAtRoundStart: true
  };
  const nextInventory = {
    boxes: Math.max(0, state.inventory.boxes - effectiveMPS),
    labels: Math.max(0, state.inventory.labels - effectiveMPS),
    finishedProducts: state.inventory.finishedProducts + actualProduction
  };
  return {
    nextInventory,
    execution,
    crisisEntry: crisis ? { turn: state.currentTurn, role: "Production", crisis } : null
  };
}

// src/engine/purchasing.ts
function getEffectiveSuppliers(state) {
  const invEffects = getActiveInvestmentEffects(state);
  const costReduction = invEffects?.materialCostReduction ?? 0;
  const leadReduction = invEffects?.leadTimeReduction ?? 0;
  const eventPriceMult = state.activeEvent?.effects.materialPriceMultiplier ?? 1;
  const eventLeadPenalty = state.activeEvent?.effects.leadTimePenalty ?? 0;
  return GAME_CONFIG.purchasing.suppliers.map((s) => ({
    ...s,
    basePrices: { ...s.prices },
    baseLeadTime: s.leadTime,
    prices: {
      boxes: Math.round(s.prices.boxes * (1 - costReduction) * eventPriceMult * 100) / 100,
      labels: Math.round(s.prices.labels * (1 - costReduction) * eventPriceMult * 100) / 100
    },
    leadTime: Math.max(1, s.leadTime - leadReduction + eventLeadPenalty),
    discountApplied: costReduction > 0 || leadReduction > 0,
    eventAdjusted: eventPriceMult !== 1 || eventLeadPenalty !== 0
  }));
}
function evaluateOrderLine(line, material, suppliers, currentTurn) {
  const quantity = Math.max(0, Math.min(2e4, Math.floor(Number(line?.quantity) || 0)));
  if (quantity <= 0 || !line?.supplierId) {
    return {
      supplier: null,
      quantity: 0,
      unitPrice: 0,
      baseCost: 0,
      discountRate: 0,
      discountAmount: 0,
      setupFee: 0,
      lineTotal: 0,
      arrivalTurn: null
    };
  }
  const supplier = suppliers.find((s) => s.id === Number(line.supplierId)) ?? null;
  if (!supplier) {
    return {
      supplier: null,
      quantity: 0,
      unitPrice: 0,
      baseCost: 0,
      discountRate: 0,
      discountAmount: 0,
      setupFee: 0,
      lineTotal: 0,
      arrivalTurn: null
    };
  }
  const unitPrice = supplier.prices[material];
  const baseCost = quantity * unitPrice;
  let discountRate = 0;
  for (const tier of supplier.discountTiers) {
    if (quantity >= tier.minQuantity) discountRate = tier.discount;
  }
  const discountAmount = baseCost * discountRate;
  const setupFee = GAME_CONFIG.purchasing.orderingCost;
  const lineTotal = Math.round(baseCost - discountAmount + setupFee);
  return {
    supplier,
    quantity,
    unitPrice,
    baseCost,
    discountRate,
    discountAmount,
    setupFee,
    lineTotal,
    arrivalTurn: currentTurn + supplier.leadTime
  };
}
function calculateStorageCosts(state) {
  const boxes = state.inventory.boxes;
  const labels = state.inventory.labels;
  const warehouseCapacity = state.purchasing.warehouseCapacity;
  const boxHoldingRate = state.purchasing.holdingCostBox;
  const labelHoldingRate = state.purchasing.holdingCostLabel;
  const boxHoldingCost = Math.round(boxes * boxHoldingRate);
  const labelHoldingCost = Math.round(labels * labelHoldingRate);
  const holdingCost = boxHoldingCost + labelHoldingCost;
  const totalInventory = boxes + labels;
  const overCapacity = Math.max(0, totalInventory - warehouseCapacity);
  const overflowPenalty = Math.round(overCapacity * GAME_CONFIG.purchasing.overflowPenaltyPerUnit);
  return {
    boxHoldingRate,
    labelHoldingRate,
    boxHoldingCost,
    labelHoldingCost,
    holdingCost,
    totalInventory,
    warehouseCapacity,
    overCapacity,
    overflowPenalty,
    totalStorageCost: holdingCost + overflowPenalty
  };
}
function calculateMaterialAdvice(expectedRoundDemand, holdingRate, material, currentStock, pendingByNextRound, suppliers, demandSigma) {
  const D = Math.max(300, Math.round(expectedRoundDemand));
  const S = GAME_CONFIG.purchasing.orderingCost;
  const H = Math.max(0.25, holdingRate);
  const eoq = Math.round(Math.sqrt(2 * D * S / H));
  const z = 1.65;
  let best = null;
  const netNext = Math.max(0, D - currentStock - pendingByNextRound);
  for (const supplier of suppliers) {
    const safetyStock = Math.round(z * demandSigma * Math.sqrt(supplier.leadTime));
    const reorderPoint = Math.round(D * supplier.leadTime + safetyStock);
    const pipelineTarget = Math.max(0, reorderPoint - currentStock - pendingByNextRound);
    const turnsMissed = Math.max(0, supplier.leadTime - 1);
    const survivalStock = currentStock + pendingByNextRound;
    const stockoutUnits = Math.max(0, turnsMissed * D - survivalStock);
    for (const tier of supplier.discountTiers) {
      const candidateQ = Math.max(
        pipelineTarget,
        tier.minQuantity > 0 && tier.minQuantity <= Math.max(eoq * 1.4, pipelineTarget * 1.5) ? tier.minQuantity : eoq
      );
      if (candidateQ <= 0) continue;
      const unitPrice = supplier.prices[material] * (1 - tier.discount);
      const costPerTurn = D * unitPrice + D / candidateQ * S + candidateQ / 2 * H + stockoutUnits * 12;
      if (!best || costPerTurn < best.score) {
        best = { supplier, qty: Math.round(candidateQ), score: costPerTurn, ss: safetyStock, rop: reorderPoint };
      }
    }
  }
  const baseSS = Math.round(z * demandSigma);
  const baseROP = D + baseSS;
  if (currentStock + pendingByNextRound >= baseROP && netNext === 0) {
    return {
      supplier: null,
      recommendedQ: 0,
      eoq,
      safetyStock: baseSS,
      reorderPoint: baseROP,
      netRequirement: 0,
      reason: "On-hand + in-transit stock exceeds reorder point."
    };
  }
  if (!best) {
    return {
      supplier: suppliers[0] ?? null,
      recommendedQ: Math.max(netNext, eoq),
      eoq,
      safetyStock: baseSS,
      reorderPoint: baseROP,
      netRequirement: netNext,
      reason: "Fast replenishment recommended."
    };
  }
  return {
    supplier: best.supplier,
    recommendedQ: best.qty,
    eoq,
    safetyStock: best.ss,
    reorderPoint: best.rop,
    netRequirement: netNext,
    reason: `Lowest total cost per round (Lead ${best.supplier.leadTime}R, ROP ${best.rop.toLocaleString()}u).`
  };
}
function sanitizePurchasingInput(state, raw) {
  const cleanLine = (line) => {
    const qty = Math.max(0, Math.min(2e4, Math.floor(Number(line?.quantity) || 0)));
    const supId = line?.supplierId ? Number(line.supplierId) : null;
    const validSup = supId && GAME_CONFIG.purchasing.suppliers.some((s) => s.id === supId) ? supId : null;
    return { supplierId: qty > 0 ? validSup : null, quantity: validSup ? qty : 0 };
  };
  const canUpgrade = !state.purchasing.activeConstruction;
  const upgrade = canUpgrade && (raw.warehouseUpgrade === "normal" || raw.warehouseUpgrade === "large") ? raw.warehouseUpgrade : "none";
  const expediteCandidate = raw.expediteOrderId ? state.purchasing.pendingOrders.find(
    (o) => o.id === raw.expediteOrderId && !o.expedited && o.arrivalTurn > state.currentTurn + 1
  ) : null;
  return {
    boxPrimary: cleanLine(raw.boxPrimary),
    boxSecondary: cleanLine(raw.boxSecondary),
    labelPrimary: cleanLine(raw.labelPrimary),
    labelSecondary: cleanLine(raw.labelSecondary),
    qaAudit: Boolean(raw.qaAudit),
    expediteOrderId: expediteCandidate ? expediteCandidate.id : null,
    warehouseUpgrade: upgrade
  };
}
function evaluatePurchasingPlan(state, rawInput, expectedNextMPS) {
  const input = sanitizePurchasingInput(state, rawInput);
  const suppliers = getEffectiveSuppliers(state);
  const currentTurn = state.currentTurn;
  const boxPrimary = evaluateOrderLine(input.boxPrimary, "boxes", suppliers, currentTurn);
  const boxSecondary = evaluateOrderLine(input.boxSecondary, "boxes", suppliers, currentTurn);
  const labelPrimary = evaluateOrderLine(input.labelPrimary, "labels", suppliers, currentTurn);
  const labelSecondary = evaluateOrderLine(input.labelSecondary, "labels", suppliers, currentTurn);
  const rawOrderTotal = boxPrimary.lineTotal + boxSecondary.lineTotal + labelPrimary.lineTotal + labelSecondary.lineTotal;
  const sameSupplierBundleEligible = Boolean(
    boxPrimary.supplier && labelPrimary.supplier && boxPrimary.quantity > 0 && labelPrimary.quantity > 0 && boxPrimary.supplier.id === labelPrimary.supplier.id
  );
  const bundleBase = boxPrimary.lineTotal + labelPrimary.lineTotal;
  const bundleDiscount = sameSupplierBundleEligible ? Math.round(bundleBase * GAME_CONFIG.purchasing.sameSupplierBundleDiscount) : 0;
  const finalOrderCost = Math.max(0, rawOrderTotal - bundleDiscount);
  const hasAnyOrder = boxPrimary.quantity + boxSecondary.quantity + labelPrimary.quantity + labelSecondary.quantity > 0;
  const qaAuditCost = input.qaAudit && hasAnyOrder ? GAME_CONFIG.purchasing.qaAuditCost : 0;
  let expediteCost = 0;
  const expeditedOrder = input.expediteOrderId ? state.purchasing.pendingOrders.find((o) => o.id === input.expediteOrderId) : null;
  if (expeditedOrder) {
    const units = expeditedOrder.boxes + expeditedOrder.labels;
    expediteCost = Math.round(
      GAME_CONFIG.purchasing.expediteFixedFee + units * GAME_CONFIG.purchasing.expeditePerUnitFee
    );
  }
  const upgradeSpec = GAME_CONFIG.purchasing.warehouseUpgrades[input.warehouseUpgrade];
  const warehouseUpgradeCost = upgradeSpec.cost;
  const storage = calculateStorageCosts(state);
  const burnPerRound = Math.max(
    400,
    Math.round(expectedNextMPS ?? (state.sales.currentForecast || 1600))
  );
  const futurePending = state.purchasing.pendingOrders.map((o) => ({
    ...o,
    arrivalTurn: o.id === input.expediteOrderId ? Math.max(currentTurn + 1, o.arrivalTurn - 1) : o.arrivalTurn
  }));
  const newLines = [
    { arrivalTurn: boxPrimary.arrivalTurn, boxes: boxPrimary.quantity, labels: 0 },
    { arrivalTurn: boxSecondary.arrivalTurn, boxes: boxSecondary.quantity, labels: 0 },
    { arrivalTurn: labelPrimary.arrivalTurn, boxes: 0, labels: labelPrimary.quantity },
    { arrivalTurn: labelSecondary.arrivalTurn, boxes: 0, labels: labelSecondary.quantity }
  ].filter((l) => l.arrivalTurn !== null && (l.boxes > 0 || l.labels > 0));
  let runningBoxes = state.inventory.boxes;
  let runningLabels = state.inventory.labels;
  let projectedPeakStock = runningBoxes + runningLabels;
  const timeline = [];
  for (let offset = 1; offset <= 3; offset++) {
    const t = currentTurn + offset;
    const arrivingBoxes = futurePending.filter((o) => o.arrivalTurn === t).reduce((s, o) => s + o.boxes, 0) + newLines.filter((l) => l.arrivalTurn === t).reduce((s, l) => s + l.boxes, 0);
    const arrivingLabels = futurePending.filter((o) => o.arrivalTurn === t).reduce((s, o) => s + o.labels, 0) + newLines.filter((l) => l.arrivalTurn === t).reduce((s, l) => s + l.labels, 0);
    const preBurnBoxes = runningBoxes + arrivingBoxes;
    const preBurnLabels = runningLabels + arrivingLabels;
    const peakHere = preBurnBoxes + preBurnLabels;
    if (peakHere > projectedPeakStock) projectedPeakStock = peakHere;
    runningBoxes = Math.max(0, preBurnBoxes - burnPerRound);
    runningLabels = Math.max(0, preBurnLabels - burnPerRound);
    const cap = state.purchasing.activeConstruction && state.purchasing.activeConstruction.arrivalTurn <= t ? Math.round(
      state.purchasing.warehouseCapacity * (1 + GAME_CONFIG.purchasing.warehouseUpgrades[state.purchasing.activeConstruction.type].capacityBoost)
    ) : state.purchasing.warehouseCapacity;
    const combined = runningBoxes + runningLabels;
    timeline.push({
      turn: t,
      arrivingBoxes,
      arrivingLabels,
      projectedBurn: burnPerRound,
      projectedBoxes: runningBoxes,
      projectedLabels: runningLabels,
      combinedStock: combined,
      warehouseCapacity: cap,
      overflowUnits: Math.max(0, peakHere - cap)
    });
  }
  const pendingBoxesNext = futurePending.filter((o) => o.arrivalTurn <= currentTurn + 1).reduce((s, o) => s + o.boxes, 0);
  const pendingLabelsNext = futurePending.filter((o) => o.arrivalTurn <= currentTurn + 1).reduce((s, o) => s + o.labels, 0);
  const demandSigma = Math.round(burnPerRound * 0.14);
  return {
    suppliers,
    boxPrimary,
    boxSecondary,
    labelPrimary,
    labelSecondary,
    rawOrderTotal,
    sameSupplierBundleEligible,
    bundleDiscount,
    finalOrderCost,
    qaAuditCost,
    expediteCost,
    expeditedOrderId: input.expediteOrderId ?? null,
    validUpgradeId: input.warehouseUpgrade,
    warehouseUpgradeCost,
    storage,
    grandTotal: finalOrderCost + qaAuditCost + expediteCost + warehouseUpgradeCost + storage.totalStorageCost,
    projectedPeakStock,
    timeline,
    advice: {
      boxes: calculateMaterialAdvice(
        burnPerRound,
        storage.boxHoldingRate,
        "boxes",
        state.inventory.boxes,
        pendingBoxesNext,
        suppliers,
        demandSigma
      ),
      labels: calculateMaterialAdvice(
        burnPerRound,
        storage.labelHoldingRate,
        "labels",
        state.inventory.labels,
        pendingLabelsNext,
        suppliers,
        demandSigma
      )
    }
  };
}

// src/engine/logistics.ts
function calculateDistance(p1, p2) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.sqrt(dx * dx + dy * dy) * GAME_CONFIG.logistics.kmPerUnit;
}
function getActiveCustomers(state) {
  return GAME_CONFIG.logistics.customers.map((c) => ({
    ...c,
    demand: Math.max(0, Math.round(state.activeDemands[c.id] || 0))
  }));
}
function calculateRouteDistance(stopIds, customers, includeDepot = true) {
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
function getLogisticsCostFactors(state) {
  const invEffects = getActiveInvestmentEffects(state);
  const discountRate = Math.min(0.4, invEffects?.transportCostReduction ?? 0);
  const eventMultiplier = state.activeEvent?.effects.logisticsCostMultiplier ?? 1;
  return { discountRate, eventMultiplier };
}
function evaluateSingleRoute(truck, stops, speed, customers, discountRate, eventMultiplier) {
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
      validationError: null
    };
  }
  const distance = calculateRouteDistance(uniqueStops, customers, true);
  const speedFactor = 1 + (cleanSpeed - 70) * 0.01;
  const rawRouteCost = Math.round(spec.baseCost + distance * spec.costPerKm * speedFactor);
  const adjustedRouteCost = Math.round(rawRouteCost * (1 - discountRate) * eventMultiplier);
  const routeHours = Math.round(distance / cleanSpeed * 10) / 10;
  const isOverTime = routeHours > GAME_CONFIG.logistics.maxRouteHours;
  const deliveredUnits = uniqueStops.reduce((sum, id) => sum + (custMap.get(id)?.demand ?? 0), 0);
  let validationError = null;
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
    validationError
  };
}
function improveRouteTwoOpt(stopIds, customers) {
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
          ...best.slice(k + 1)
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
    savedKm: Math.max(0, Math.round((beforeKm - bestDist) * 10) / 10)
  };
}
function suggestRouteClarkeWright(truckType, customers, alreadyAssigned, speed, applyTwoOpt = false) {
  const spec = GAME_CONFIG.logistics.truckTypes[truckType];
  const depot = GAME_CONFIG.logistics.depot;
  const maxHours = GAME_CONFIG.logistics.maxRouteHours;
  const cleanSpeed = Math.max(GAME_CONFIG.logistics.minSpeed, Math.min(GAME_CONFIG.logistics.maxSpeed, speed));
  const pool = customers.filter((c) => c.demand > 0 && !alreadyAssigned.has(c.id));
  if (!pool.length) return { stops: [], clarkeWrightKm: 0, optimizedKm: 0, savedKm: 0 };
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
    if (mergedDemand > spec.capacity || mergedStops.length > spec.maxStops) return false;
    if (calculateRouteDistance(mergedStops, pool, true) / cleanSpeed > maxHours) return false;
    routes = routes.filter((r) => r !== ri && r !== rj);
    routes.push({ stops: mergedStops, demand: mergedDemand });
    return true;
  };
  for (const { a, b } of savings) {
    if (!tryMerge(a, b)) tryMerge(b, a);
  }
  const valid = routes.filter(
    (r) => r.demand <= spec.capacity && r.stops.length <= spec.maxStops && calculateRouteDistance(r.stops, pool, true) / cleanSpeed <= maxHours
  ).sort((a, b) => b.demand - a.demand);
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
    savedKm: opt.savedKm
  };
}
function sanitizeLogisticsInput(state, raw) {
  const ownedMap = new Map(state.logistics.ownedFleet.map((t) => [t.id, t]));
  const seenCities = /* @__PURE__ */ new Set();
  const cleanRoutes = [];
  for (const route of raw.routes || []) {
    if (!route || !ownedMap.has(route.truckId)) continue;
    if (cleanRoutes.some((r) => r.truckId === route.truckId)) continue;
    const stops = [];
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
      )
    });
  }
  const outsourcedCityIds = [];
  for (const cid of raw.outsourcedCityIds || []) {
    if ((state.activeDemands[cid] || 0) > 0 && !seenCities.has(cid)) {
      seenCities.add(cid);
      outsourcedCityIds.push(cid);
    }
  }
  const buyTrucks = (raw.buyTrucks || []).filter((t) => t === "small" || t === "big" || t === "semi").slice(0, 3);
  return { routes: cleanRoutes, outsourcedCityIds, buyTrucks };
}
function evaluateLogisticsPlan(state, rawInput) {
  const input = sanitizeLogisticsInput(state, rawInput);
  const customers = getActiveCustomers(state);
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const { discountRate, eventMultiplier } = getLogisticsCostFactors(state);
  const ownedMap = new Map(state.logistics.ownedFleet.map((t) => [t.id, t]));
  const evaluatedRoutes = [];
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
  const newOwnedFleet = [...state.logistics.ownedFleet];
  input.buyTrucks.forEach((type, idx) => {
    const spec = GAME_CONFIG.logistics.truckTypes[type];
    truckCapexCost += spec.purchaseCost;
    const existingOfType = newOwnedFleet.filter((t) => t.type === type).length;
    newOwnedFleet.push({
      id: `truck-r${state.currentTurn}-${type}-${idx + 1}-${newOwnedFleet.length + 1}`,
      type,
      label: `${spec.name} #${existingOfType + 1}`
    });
  });
  const operatingTransportCost = adjustedFleetRouteCost + outsourcedCost;
  const benchmarkCost = totalDelivered * 9.5;
  const efficiency = operatingTransportCost > 0 ? Math.min(1, Math.round(benchmarkCost / operatingTransportCost * 1e3) / 1e3) : totalDelivered === 0 ? 0 : 1;
  const customerCount = evaluatedRoutes.reduce((s, r) => s + r.stops.length, 0) + input.outsourcedCityIds.length;
  const errors = evaluatedRoutes.filter((r) => !r.isValid && r.validationError).map((r) => r.validationError);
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
    errors
  };
}

// src/engine/copilot.ts
function computeAiCopilotDecision(state, role) {
  if (role === "sales") {
    const holt = calculateHoltTrend(state.sales.demandHistory);
    const cap = getAvailableCapacity(state, state.currentTurn + 1);
    const fgSurplus = state.inventory.finishedProducts - state.sales.currentForecast;
    let targetPrice = GAME_CONFIG.sales.basePrice;
    if (fgSurplus > 500) targetPrice = 56;
    else if (holt.forecast > cap.totalCapacity * 1.05) targetPrice = 63;
    const draftInput = {
      forecast: holt.forecast,
      forecastMethod: "holt_trend",
      holtAlpha: 0.35,
      holtBeta: 0.25,
      unitPrice: targetPrice,
      promoTier: "none",
      slaTier: state.inventory.finishedProducts >= state.sales.currentForecast ? "priority" : "standard"
    };
    const projection = projectCommercialOutcome(state, draftInput, state.upcomingEvent);
    return {
      ...draftInput,
      forecast: projection.expectedMarketDemand
    };
  }
  if (role === "production") {
    const holt = calculateHoltTrend(state.sales.demandHistory);
    const cap = getAvailableCapacity(state, state.currentTurn + 1);
    const expectedFGAfterRound = Math.max(0, state.inventory.finishedProducts - state.sales.currentForecast);
    const desiredOutput = Math.max(0, holt.forecast + 250 - expectedFGAfterRound);
    const mps = Math.min(cap.totalCapacity, Math.round(desiredOutput / 0.99));
    const shouldExpand = !state.capacity.pendingExpansion && state.currentTurn <= state.totalTurns - 3 && state.financials.cash > 65e3 && holt.forecast > cap.regularCapacity * 1.15;
    return {
      mpsQuantity: mps,
      maintenanceTier: mps > 800 ? "scheduled" : "reactive",
      qualityTier: mps > 1e3 ? "spc" : "standard",
      capacityExpansion: shouldExpand ? "medium" : "none"
    };
  }
  if (role === "purchasing") {
    const holt = calculateHoltTrend(state.sales.demandHistory);
    const preview = evaluatePurchasingPlan(state, {}, holt.forecast);
    const boxAdv = preview.advice.boxes;
    const labelAdv = preview.advice.labels;
    const boxSupId = boxAdv.supplier?.id ?? null;
    const labelSupId = labelAdv.recommendedQ > 0 ? boxSupId ?? labelAdv.supplier?.id ?? null : null;
    return {
      boxPrimary: {
        supplierId: boxAdv.recommendedQ > 0 ? boxSupId : null,
        quantity: boxAdv.recommendedQ
      },
      labelPrimary: {
        supplierId: labelAdv.recommendedQ > 0 ? labelSupId : null,
        quantity: labelAdv.recommendedQ
      },
      qaAudit: boxAdv.recommendedQ + labelAdv.recommendedQ >= 1600,
      expediteOrderId: null,
      warehouseUpgrade: !state.purchasing.activeConstruction && preview.projectedPeakStock > state.purchasing.warehouseCapacity * 0.95 && state.currentTurn <= state.totalTurns - 4 && state.financials.cash > 45e3 ? "normal" : "none"
    };
  }
  const customers = getActiveCustomers(state);
  const assigned = /* @__PURE__ */ new Set();
  const routes = [];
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
  const outsourcedCityIds = [];
  const remainingCities = customers.filter((c) => c.demand > 0 && !assigned.has(c.id)).sort((a, b) => b.demand - a.demand);
  for (const city of remainingCities) {
    if (remainingGoods >= city.demand) {
      outsourcedCityIds.push(city.id);
      remainingGoods -= city.demand;
    }
  }
  return {
    routes,
    outsourcedCityIds,
    buyTrucks: []
  };
}

// src/engine/simulation.ts
function computeInventoryBookValue(inv) {
  return Math.round(
    inv.boxes * GAME_CONFIG.core.salvageRates.box + inv.labels * GAME_CONFIG.core.salvageRates.label + inv.finishedProducts * GAME_CONFIG.core.salvageRates.finishedProduct
  );
}
function variance(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / values.length;
}
function calculateBullwhipRatio(orderSeries, demandSeries) {
  if (orderSeries.length < 3 || demandSeries.length < 3) return null;
  const demStd = Math.sqrt(variance(demandSeries));
  if (demStd < 5) return 1;
  const ordStd = Math.sqrt(variance(orderSeries));
  return Math.round(ordStd / demStd * 100) / 100;
}
function isInvestmentVoteTurn(currentTurn, totalTurns) {
  const interval = GAME_CONFIG.investment.votingInterval;
  return currentTurn > 0 && currentTurn % interval === 0 && currentTurn < totalTurns;
}
function getVisibleEventsForTurn(schedule, currentTurn, totalTurns) {
  const activeEvent = schedule[currentTurn] ?? null;
  const upcomingEvent = currentTurn + 1 <= totalTurns ? schedule[currentTurn + 1] ?? null : null;
  const visibleMarketEvents = Object.values(schedule).filter((evt) => evt.round <= currentTurn + 1).sort((a, b) => a.round - b.round);
  return { activeEvent, upcomingEvent, visibleMarketEvents };
}
function createCampaign(options = {}) {
  const totalTurns = options.totalTurns === 8 || options.totalTurns === 12 || options.totalTurns === 20 ? options.totalTurns : GAME_CONFIG.core.defaultTurns;
  const settings = {
    totalTurns,
    advisorMode: options.advisorMode === "challenge" ? "challenge" : "guided",
    eventsEnabled: options.eventsEnabled !== false,
    roundTimerSeconds: Math.max(0, Math.min(900, Math.round(options.roundTimerSeconds ?? 0)))
  };
  const classCode = options.classCode ? options.classCode.trim().toUpperCase() : null;
  const seed = options.seed || classCode || `SOLO-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const histRng = createSeededRandom(`${seed}:initial-history`);
  const demandHistory = GAME_CONFIG.sales.initialDemandHistory.map((rec) => ({
    turn: rec.turn,
    demand: Math.round(rec.demand * (1 + (histRng() * 0.14 - 0.07)))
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
  const publicState = {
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
      pendingExpansion: null
    },
    sales: {
      currentForecast: initialForecast,
      currentForecastMethod: "holt_trend",
      currentPrice: GAME_CONFIG.sales.basePrice,
      currentPromoTier: "none",
      currentSlaTier: "standard",
      lastPromoTurn: 0,
      demandHistory,
      forecastHistory: [],
      totalRevenue: 0
    },
    production: {
      currentGoalMPS: 0,
      currentMaintenanceTier: "reactive",
      currentQualityTier: "standard",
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
        executedAtRoundStart: true
      },
      history: [],
      totalCost: 0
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
      totalHoldingCost: 0
    },
    logistics: {
      ownedFleet: [
        { id: "default-big-1", type: "big", label: "Box Truck #1" },
        { id: "default-small-1", type: "small", label: "Regional Van #1" }
      ],
      history: [],
      totalCost: 0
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
          equity: startingCapital + invValue
        }
      ]
    },
    metrics: {
      orderSeries: [],
      demandSeries: [],
      bullwhipRatio: null
    },
    crisisLog: [],
    investment: {
      activeInvestment: null,
      history: [],
      lastVoteTurn: 0
    },
    lastRoundResults: null
  };
  const privateState = {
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
      actualDemand: initialForecast
    }
  };
  return { publicState, privateState };
}
function resolveRound(state, privateState, rawDecisions) {
  const turn = state.currentTurn;
  const salesInput = sanitizeSalesInput(rawDecisions.sales);
  const prodInput = sanitizeProductionInput(state, rawDecisions.production);
  const purchInput = sanitizePurchasingInput(state, rawDecisions.purchasing);
  const logEval = evaluateLogisticsPlan(state, rawDecisions.logistics);
  const shiftExec = state.production.currentExecution ?? executeScheduledProductionRun(state, privateState.seed).execution;
  const expSpec = GAME_CONFIG.production.capacityExpansions[prodInput.capacityExpansion];
  const capacityCapexCost = expSpec.cost;
  const productionTotalCost = shiftExec.conversionCost + shiftExec.overtimeCost + shiftExec.maintenanceCost + shiftExec.qualityCost + shiftExec.holdingCost + capacityCapexCost;
  const nextPendingCapacity = expSpec.increase > 0 ? {
    id: prodInput.capacityExpansion,
    increase: expSpec.increase,
    arrivalTurn: turn + expSpec.leadTimeRounds
  } : state.capacity.pendingExpansion;
  const purchEval = evaluatePurchasingPlan(state, purchInput, prodInput.mpsQuantity);
  const totalUnitsOrdered = purchEval.boxPrimary.quantity + purchEval.boxSecondary.quantity + purchEval.labelPrimary.quantity + purchEval.labelSecondary.quantity;
  const purchRng = createSeededRandom(`${privateState.seed}:purch-crisis:${turn}`);
  const purchCrisis = totalUnitsOrdered > 0 && purchRng() < GAME_CONFIG.purchasing.crisisProbability ? GAME_CONFIG.purchasing.crises[Math.floor(purchRng() * GAME_CONFIG.purchasing.crises.length)] : null;
  let orderCost = purchEval.finalOrderCost;
  let qtyFactor = 1;
  if (purchCrisis) {
    if (purchCrisis.priceMultiplier) {
      orderCost = Math.round(orderCost * purchCrisis.priceMultiplier);
    }
    if (purchCrisis.flatPenalty) {
      orderCost += purchCrisis.flatPenalty;
    }
    if (purchCrisis.quantityMultiplier) {
      const rejectFraction = 1 - purchCrisis.quantityMultiplier;
      const effectiveReject = purchInput.qaAudit ? rejectFraction * GAME_CONFIG.purchasing.qaCrisisMitigationFactor : rejectFraction;
      qtyFactor = 1 - effectiveReject;
    }
  }
  const updatedPendingOrders = state.purchasing.pendingOrders.map(
    (o) => o.id === purchEval.expeditedOrderId ? { ...o, arrivalTurn: Math.max(turn + 1, o.arrivalTurn - 1), expedited: true } : { ...o }
  );
  const pushOrder = (suffix, supplierId, supplierName, arrivalTurn, boxes, labels) => {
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
      labels: effLabels
    });
  };
  pushOrder("b1", purchEval.boxPrimary.supplier?.id, purchEval.boxPrimary.supplier?.name, purchEval.boxPrimary.arrivalTurn, purchEval.boxPrimary.quantity, 0);
  pushOrder("b2", purchEval.boxSecondary.supplier?.id, purchEval.boxSecondary.supplier?.name, purchEval.boxSecondary.arrivalTurn, purchEval.boxSecondary.quantity, 0);
  pushOrder("l1", purchEval.labelPrimary.supplier?.id, purchEval.labelPrimary.supplier?.name, purchEval.labelPrimary.arrivalTurn, 0, purchEval.labelPrimary.quantity);
  pushOrder("l2", purchEval.labelSecondary.supplier?.id, purchEval.labelSecondary.supplier?.name, purchEval.labelSecondary.arrivalTurn, 0, purchEval.labelSecondary.quantity);
  const nextActiveConstruction = purchEval.validUpgradeId !== "none" ? {
    type: purchEval.validUpgradeId,
    arrivalTurn: turn + GAME_CONFIG.purchasing.warehouseUpgrades[purchEval.validUpgradeId].constructionTurns
  } : state.purchasing.activeConstruction;
  const purchasingTotalCost = orderCost + purchEval.qaAuditCost + purchEval.expediteCost + purchEval.warehouseUpgradeCost + purchEval.storage.totalStorageCost;
  const activeScenario = privateState.activeRoundDemandScenario;
  const actualDemand = activeScenario.actualDemand;
  const unitsSold = Math.min(actualDemand, state.inventory.finishedProducts, logEval.totalDelivered);
  const lostSales = Math.max(0, actualDemand - unitsSold);
  const serviceLevel = actualDemand > 0 ? unitsSold / actualDemand : 1;
  const activeSla = getSlaSpec(state.sales.currentSlaTier);
  const slaMet = serviceLevel >= activeSla.targetFillRate;
  const eventPriceBonus = state.activeEvent?.effects.priceBonusPerUnit ?? 0;
  const realizedUnitPrice = state.sales.currentPrice + eventPriceBonus + (slaMet ? activeSla.priceBonusPerUnit : 0);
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
    finishedProducts: Math.max(0, state.inventory.finishedProducts - unitsSold)
  };
  const isFinalRound = turn >= state.totalTurns;
  const salvageValue = isFinalRound ? computeInventoryBookValue(endingInventory) : 0;
  const operatingCostsBeforeInterest = productionTotalCost + purchasingTotalCost + logEval.totalLogisticsCost + salesPromoCost + fixedOverhead + forecastVarianceFee + lostSalesPenalty;
  const cashBeforeInterest = state.financials.cash + revenue + salvageValue - operatingCostsBeforeInterest;
  const overdraftInterest = cashBeforeInterest < 0 ? Math.round(Math.abs(cashBeforeInterest) * GAME_CONFIG.core.overdraftInterestRate) : 0;
  const totalCosts = operatingCostsBeforeInterest + overdraftInterest;
  const roundProfitLoss = revenue + salvageValue - totalCosts;
  const newCash = state.financials.cash + roundProfitLoss;
  const newNetWorth = newCash;
  const newInvValue = isFinalRound ? 0 : computeInventoryBookValue(endingInventory);
  const newEquity = newCash + newInvValue;
  const avgOrderedBatch = Math.round(
    (purchEval.boxPrimary.quantity + purchEval.boxSecondary.quantity + purchEval.labelPrimary.quantity + purchEval.labelSecondary.quantity) / 2
  );
  const nextOrderSeries = [...state.metrics.orderSeries, avgOrderedBatch];
  const nextDemandSeries = [...state.metrics.demandSeries, actualDemand];
  const bullwhipRatio = calculateBullwhipRatio(nextOrderSeries, nextDemandSeries);
  const alerts = [];
  if (state.activeEvent) {
    alerts.push({
      type: "info",
      category: "event",
      title: `Market Event: ${state.activeEvent.title}`,
      message: state.activeEvent.summary
    });
  }
  if (shiftExec.crisis) {
    alerts.push({
      type: "crisis",
      category: "production",
      title: `Plant Disruption: ${shiftExec.crisis.name}`,
      message: shiftExec.crisis.effect
    });
  }
  if (purchCrisis) {
    alerts.push({
      type: "crisis",
      category: "purchasing",
      title: `Supply Disruption: ${purchCrisis.name}`,
      message: purchCrisis.effect
    });
  }
  if (lostSales > 0) {
    alerts.push({
      type: "warning",
      category: "logistics",
      title: slaMet ? "Unfulfilled Demand" : "SLA Breach & Lost Sales",
      message: `${lostSales.toLocaleString()} units missed (\u20BA${lostSalesPenalty.toLocaleString()} penalty at \u20BA${activeSla.lostSalesPenaltyPerUnit}/u).`
    });
  }
  if (state.sales.currentSlaTier === "priority" && slaMet) {
    alerts.push({
      type: "positive",
      category: "sales",
      title: "Priority B2B SLA Bonus Earned",
      message: `${(serviceLevel * 100).toFixed(1)}% fill rate unlocked +\u20BA${activeSla.priceBonusPerUnit.toFixed(2)}/u contract bonus.`
    });
  }
  if (purchEval.storage.overflowPenalty > 0) {
    alerts.push({
      type: "warning",
      category: "purchasing",
      title: "Warehouse Overflow",
      message: `${purchEval.storage.overCapacity.toLocaleString()} excess units incurred \u20BA${purchEval.storage.overflowPenalty.toLocaleString()} aisle penalty.`
    });
  }
  if (overdraftInterest > 0) {
    alerts.push({
      type: "warning",
      category: "finance",
      title: "Working-Capital Credit Line Drawn",
      message: `Negative cash balance triggered \u20BA${overdraftInterest.toLocaleString()} financing interest (4%).`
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
    overdraftInterest
  });
  const results = {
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
      revenue
    },
    production: {
      ...shiftExec,
      nextMPS: prodInput.mpsQuantity,
      capacityCapexCost,
      totalCost: productionTotalCost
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
      crisis: purchCrisis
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
      customerCount: logEval.customerCount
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
      netWorthDelta: roundProfitLoss
    },
    bullwhipRatio,
    alerts,
    causalInsights
  };
  const nextCrisisLog = [...state.crisisLog];
  if (purchCrisis) {
    nextCrisisLog.push({ turn, role: "Purchasing", crisis: purchCrisis });
  }
  const resolvedState = {
    ...state,
    inventory: endingInventory,
    capacity: {
      ...state.capacity,
      pendingExpansion: nextPendingCapacity
    },
    sales: {
      ...state.sales,
      // Store next round's locked commercial params until advanceToNextRound activates them
      currentForecast: salesInput.forecast,
      currentForecastMethod: salesInput.forecastMethod,
      currentPrice: salesInput.unitPrice,
      currentPromoTier: salesInput.promoTier,
      currentSlaTier: salesInput.slaTier,
      lastPromoTurn: state.sales.currentPromoTier !== "none" ? turn : state.sales.lastPromoTurn,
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
          revenue
        }
      ],
      totalRevenue: state.sales.totalRevenue + revenue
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
          crisisName: shiftExec.crisis?.name ?? null
        }
      ],
      totalCost: state.production.totalCost + productionTotalCost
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
          crisisName: purchCrisis?.name ?? null
        }
      ],
      totalCost: state.purchasing.totalCost + purchasingTotalCost,
      totalHoldingCost: state.purchasing.totalHoldingCost + purchEval.storage.totalStorageCost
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
          customerCount: logEval.customerCount
        }
      ],
      totalCost: state.logistics.totalCost + logEval.totalLogisticsCost
    },
    financials: {
      ...state.financials,
      cash: newCash,
      inventoryValue: newInvValue,
      netWorth: newNetWorth,
      cumulativeOverdraftInterest: state.financials.cumulativeOverdraftInterest + overdraftInterest,
      revenueHistory: [
        ...state.financials.revenueHistory,
        { turn, sales: revenue, salvage: salvageValue, total: revenue + salvageValue }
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
          total: totalCosts
        }
      ],
      netWorthHistory: [
        ...state.financials.netWorthHistory,
        { turn, netWorth: newNetWorth, cash: newCash, equity: newEquity }
      ]
    },
    metrics: {
      orderSeries: nextOrderSeries,
      demandSeries: nextDemandSeries,
      bullwhipRatio
    },
    crisisLog: nextCrisisLog,
    lastRoundResults: results
  };
  const needsVote = !isFinalRound && isInvestmentVoteTurn(turn, state.totalTurns) && state.investment.lastVoteTurn !== turn;
  return {
    resolvedState,
    privateState,
    results,
    needsVote,
    isCompleted: isFinalRound
  };
}
function advanceToNextRound(resolvedState, privateState) {
  const nextTurn = resolvedState.currentTurn + 1;
  const arrivedThisTurn = [];
  const stillPending = [];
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
  let activeInvestment = resolvedState.investment.activeInvestment;
  const invHistory = [...resolvedState.investment.history];
  if (activeInvestment && activeInvestment.endTurn <= nextTurn) {
    invHistory.push(activeInvestment);
    activeInvestment = null;
  }
  const { activeEvent, upcomingEvent, visibleMarketEvents } = getVisibleEventsForTurn(
    privateState.fullEventSchedule,
    nextTurn,
    resolvedState.totalTurns
  );
  const invEffects = activeInvestment && nextTurn < activeInvestment.endTurn ? activeInvestment.effects : null;
  const hasConsecutivePromoDip = resolvedState.sales.currentPromoTier !== "none" && resolvedState.sales.lastPromoTurn === resolvedState.currentTurn;
  const nextDemandScenario = resolveDemandScenario({
    seed: privateState.seed,
    round: nextTurn,
    demandHistory: resolvedState.sales.demandHistory,
    unitPrice: resolvedState.sales.currentPrice,
    promoTier: resolvedState.sales.currentPromoTier,
    hasConsecutivePromoDip,
    variabilityReduction: invEffects?.demandVariabilityReduction ?? 0,
    activeEvent
  });
  const nextActiveDemands = generateActiveDemands(
    nextDemandScenario.actualDemand,
    `${privateState.seed}:active-demands:${nextTurn}`
  );
  const preShiftState = {
    ...resolvedState,
    currentTurn: nextTurn,
    activeEvent,
    upcomingEvent,
    visibleMarketEvents,
    activeDemands: nextActiveDemands,
    inventory: {
      boxes: resolvedState.inventory.boxes + arrivedBoxes,
      labels: resolvedState.inventory.labels + arrivedLabels,
      finishedProducts: resolvedState.inventory.finishedProducts
    },
    capacity: {
      ...resolvedState.capacity,
      base: baseCapacity,
      pendingExpansion
    },
    purchasing: {
      ...resolvedState.purchasing,
      pendingOrders: stillPending,
      arrivedThisTurn,
      warehouseCapacity,
      holdingCostBox,
      holdingCostLabel,
      upgradeCount,
      activeConstruction
    },
    investment: {
      ...resolvedState.investment,
      activeInvestment,
      history: invHistory
    }
  };
  const shiftResult = executeScheduledProductionRun(preShiftState, privateState.seed);
  const nextCrisisLog = shiftResult.crisisEntry ? [...preShiftState.crisisLog, shiftResult.crisisEntry] : preShiftState.crisisLog;
  const nextPublicState = {
    ...preShiftState,
    inventory: shiftResult.nextInventory,
    financials: {
      ...preShiftState.financials,
      inventoryValue: computeInventoryBookValue(shiftResult.nextInventory)
    },
    production: {
      ...preShiftState.production,
      currentExecution: shiftResult.execution
    },
    crisisLog: nextCrisisLog
  };
  return {
    publicState: nextPublicState,
    privateState: {
      ...privateState,
      activeRoundDemandScenario: nextDemandScenario
    }
  };
}
function resolveTeamInvestmentVote(votes, state, seed) {
  const counts = {};
  Object.values(votes).forEach((choice) => {
    const key = choice || "skip";
    counts[key] = (counts[key] || 0) + 1;
  });
  const entries = Object.entries(counts);
  if (!entries.length) return null;
  const maxVotes = Math.max(...entries.map(([, c]) => c));
  const leaders = entries.filter(([, c]) => c === maxVotes).map(([id]) => id).sort();
  let winningId = leaders[0];
  if (leaders.length > 1) {
    const rng = createSeededRandom(`${seed}:vote:${state.currentTurn}`);
    winningId = leaders[Math.floor(rng() * leaders.length)];
  }
  if (winningId === "skip") return null;
  const option = GAME_CONFIG.investment.options.find((o) => o.id === winningId);
  if (!option) return null;
  const startTurn = state.currentTurn + 1;
  return {
    ...option,
    startTurn,
    endTurn: startTurn + option.duration
  };
}
function applyInvestmentVoteAndAdvance(state, privateState, chosen) {
  const costHistory = state.financials.costHistory.map((c) => ({ ...c }));
  let newCash = state.financials.cash;
  const netWorthHistory = state.financials.netWorthHistory.map((n) => ({ ...n }));
  if (chosen) {
    const idx = costHistory.findIndex((c) => c.turn === state.currentTurn);
    if (idx !== -1) {
      costHistory[idx] = {
        ...costHistory[idx],
        investmentCapex: costHistory[idx].investmentCapex + chosen.cost,
        total: costHistory[idx].total + chosen.cost
      };
    }
    newCash -= chosen.cost;
    const nwIdx = netWorthHistory.findIndex((n) => n.turn === state.currentTurn);
    if (nwIdx !== -1) {
      netWorthHistory[nwIdx] = {
        ...netWorthHistory[nwIdx],
        netWorth: newCash,
        cash: newCash,
        equity: newCash + state.financials.inventoryValue
      };
    }
  }
  const nextHistory = [...state.investment.history];
  if (state.investment.activeInvestment) {
    nextHistory.push(state.investment.activeInvestment);
  }
  const stateWithVote = {
    ...state,
    investment: {
      activeInvestment: chosen,
      history: nextHistory,
      lastVoteTurn: state.currentTurn
    },
    financials: {
      ...state.financials,
      cash: newCash,
      netWorth: newCash,
      costHistory,
      netWorthHistory
    }
  };
  return advanceToNextRound(stateWithVote, privateState);
}
function buildCausalInsights(params) {
  const insights = [];
  if (params.slaTier === "priority" && params.slaMet) {
    insights.push({
      direction: "positive",
      department: "sales",
      headline: "Priority SLA premium captured",
      impactAmount: Math.round(params.unitsSold * 3.5),
      detail: `Fulfilled ${params.unitsSold.toLocaleString()} / ${params.actualDemand.toLocaleString()} units above the 97% SLA threshold.`
    });
  } else if (params.forecastAccuracy >= 0.94) {
    insights.push({
      direction: "positive",
      department: "sales",
      headline: "Sharp demand forecast precision",
      impactAmount: 0,
      detail: `${(params.forecastAccuracy * 100).toFixed(1)}% accuracy avoided forecast variance fees and steadied upstream MPS.`
    });
  }
  if (params.bundleDiscount > 0) {
    insights.push({
      direction: "positive",
      department: "purchasing",
      headline: "Same-supplier bundle rebate",
      impactAmount: params.bundleDiscount,
      detail: `Saved \u20BA${params.bundleDiscount.toLocaleString()} by consolidating primary box and label orders.`
    });
  }
  if (params.lostSales > 0) {
    insights.push({
      direction: "negative",
      department: "logistics",
      headline: "Stockout / fulfillment shortfall",
      impactAmount: -params.lostSalesPenalty,
      detail: `${params.lostSales.toLocaleString()} unfulfilled units cost \u20BA${params.lostSalesPenalty.toLocaleString()} in direct penalties plus missed margin.`
    });
  }
  if (params.overflowPenalty > 0) {
    insights.push({
      direction: "negative",
      department: "purchasing",
      headline: "Warehouse capacity overflow",
      impactAmount: -params.overflowPenalty,
      detail: `Excess raw stock incurred \u20BA${params.overflowPenalty.toLocaleString()} aisle-overflow penalties; stagger lead times or expand racks.`
    });
  }
  if (params.overtimeCost > 0) {
    insights.push({
      direction: "negative",
      department: "production",
      headline: "Overtime shift premium paid",
      impactAmount: -params.overtimeCost,
      detail: `Running beyond regular capacity cost \u20BA${params.overtimeCost.toLocaleString()} at \u20BA18.50/u; compare against permanent CapEx.`
    });
  }
  if (params.forecastVarianceFee > 0) {
    insights.push({
      direction: "negative",
      department: "sales",
      headline: "Forecast planning variance fee",
      impactAmount: -params.forecastVarianceFee,
      detail: `Forecast miss beyond 5% tolerance incurred \u20BA${params.forecastVarianceFee.toLocaleString()} in schedule expediting fees.`
    });
  }
  if (params.overdraftInterest > 0) {
    insights.push({
      direction: "negative",
      department: "finance",
      headline: "Working-capital overdraft interest",
      impactAmount: -params.overdraftInterest,
      detail: `Negative cash balance cost \u20BA${params.overdraftInterest.toLocaleString()} (4% financing rate).`
    });
  }
  return insights.slice(0, 4);
}
function evaluateTeamPerformance(state) {
  const totalTurns = state.totalTurns;
  const startingCapital = state.financials.startingCapital;
  const netGain = state.financials.netWorth - startingCapital;
  const targetGain = totalTurns * 12500;
  const financialScore = Math.max(0, Math.min(100, 50 + netGain / Math.max(1, targetGain) * 50));
  const fh = state.sales.forecastHistory;
  const avgForecastAccuracy = fh.length ? fh.reduce((s, h) => s + h.accuracy, 0) / fh.length : 1;
  const totalDemand = fh.reduce((s, h) => s + h.actualDemand, 0);
  const totalSold = fh.reduce((s, h) => s + h.unitsSold, 0);
  const serviceLevel = totalDemand > 0 ? Math.min(1, totalSold / totalDemand) : 1;
  const ph = state.production.history.filter((h) => h.plannedMPS > 0);
  const avgOee = ph.length ? ph.reduce((s, h) => s + h.oee, 0) / ph.length : 0.78;
  const lh = state.logistics.history.filter((h) => h.totalDelivered > 0);
  const avgLogisticsEff = lh.length ? lh.reduce((s, h) => s + h.efficiency, 0) / lh.length : 0.78;
  const bw = state.metrics.bullwhipRatio;
  const bullwhipScore = bw === null ? 80 : Math.max(10, Math.min(100, Math.round(100 - Math.max(0, bw - 1.2) * 21)));
  const compositeScore = Math.round(
    financialScore * 0.4 + serviceLevel * 100 * 0.2 + avgForecastAccuracy * 100 * 0.15 + (avgOee * 0.5 + avgLogisticsEff * 0.5) * 100 * 0.15 + bullwhipScore * 0.1
  );
  let grade;
  if (compositeScore >= 84 && state.financials.netWorth >= startingCapital + totalTurns * 8e3) {
    grade = { letter: "A", color: "#1E7E4E", desc: "Executive-level end-to-end S&OP execution" };
  } else if (compositeScore >= 73 && state.financials.netWorth >= startingCapital + totalTurns * 3500) {
    grade = { letter: "B", color: "#1F7A6B", desc: "Disciplined margins, reliable fill rate, low bullwhip" };
  } else if (compositeScore >= 60 && state.financials.netWorth >= startingCapital) {
    grade = { letter: "C", color: "#B4690E", desc: "Profitable run with measurable room to tighten operations" };
  } else if (compositeScore >= 46 || state.financials.netWorth >= startingCapital * 0.75) {
    grade = { letter: "D", color: "#C84B24", desc: "Margin leakage across stockouts, overtime, or holding costs" };
  } else {
    grade = { letter: "F", color: "#C23B32", desc: "Sustained cash burn \u2014 revisit pricing, capacity & safety stock" };
  }
  const takeaways = [];
  if (serviceLevel >= 0.94) {
    takeaways.push({
      type: "strength",
      title: "High customer fulfillment",
      detail: `Delivered ${(serviceLevel * 100).toFixed(1)}% of Anatolian demand across ${totalTurns} rounds.`
    });
  } else {
    takeaways.push({
      type: "improve",
      title: "Close fulfillment gaps",
      detail: `Fill rate averaged ${(serviceLevel * 100).toFixed(1)}%. Align MPS, safety stock, and 3PL overflow capacity.`
    });
  }
  if (bw !== null && bw <= 1.35) {
    takeaways.push({
      type: "strength",
      title: "Bullwhip dampened",
      detail: `Order-to-demand variance ratio stayed controlled at ${bw.toFixed(2)}x.`
    });
  } else if (bw !== null) {
    takeaways.push({
      type: "improve",
      title: "Upstream bullwhip oscillation",
      detail: `Bullwhip ratio reached ${bw.toFixed(2)}x. Smooth procurement cadence using Holt's trend and steady ROP.`
    });
  }
  if (avgForecastAccuracy >= 0.9) {
    takeaways.push({
      type: "strength",
      title: "Accurate demand sensing",
      detail: `Forecast precision averaged ${(avgForecastAccuracy * 100).toFixed(1)}%, keeping variance fees minimal.`
    });
  } else {
    takeaways.push({
      type: "improve",
      title: "Tighten demand forecasting",
      detail: `Accuracy averaged ${(avgForecastAccuracy * 100).toFixed(1)}%. Holt's Double Exponential Smoothing tracks upward trends better than raw MA.`
    });
  }
  if (state.financials.cumulativeOverdraftInterest > 0) {
    takeaways.push({
      type: "improve",
      title: "Working-capital liquidity strain",
      detail: `Paid \u20BA${state.financials.cumulativeOverdraftInterest.toLocaleString()} in overdraft interest. Pace CapEx and bulk buys with cash inflow.`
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
    takeaways
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CORRIDOR_META,
  GAME_CONFIG,
  ROLES,
  ROLE_META,
  advanceToNextRound,
  applyInvestmentVoteAndAdvance,
  backtestForecastModels,
  calculateBullwhipRatio,
  calculateDistance,
  calculateExponentialSmoothing,
  calculateForecastAccuracy,
  calculateForecastVarianceFee,
  calculateHoltTrend,
  calculateLinearTrend,
  calculateMaterialAdvice,
  calculateMovingAverage,
  calculatePriceElasticityMultiplier,
  calculateRouteDistance,
  calculateStorageCosts,
  computeAiCopilotDecision,
  createCampaign,
  createSeededRandom,
  evaluateLogisticsPlan,
  evaluateOrderLine,
  evaluateProductionPlan,
  evaluatePurchasingPlan,
  evaluateSingleRoute,
  evaluateTeamPerformance,
  executeScheduledProductionRun,
  generateActiveDemands,
  generateMarketEventSchedule,
  getActiveCustomers,
  getActiveInvestmentEffects,
  getAvailableCapacity,
  getEffectiveSuppliers,
  getLogisticsCostFactors,
  getPromoSpec,
  getSlaSpec,
  hashStringToUint32,
  improveRouteTwoOpt,
  isInvestmentVoteTurn,
  projectCommercialOutcome,
  resolveDemandScenario,
  resolveRound,
  resolveTeamInvestmentVote,
  sanitizeLogisticsInput,
  sanitizeProductionInput,
  sanitizePurchasingInput,
  sanitizeSalesInput,
  suggestRouteClarkeWright
});
