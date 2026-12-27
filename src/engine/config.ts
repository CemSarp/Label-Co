import type {
  CampaignTurns,
  CapacityExpansionId,
  CityCustomer,
  CorridorId,
  CrisisSpec,
  InvestmentOption,
  MaintenanceTierId,
  MarketEvent,
  PromoTierId,
  QualityTierId,
  RoleId,
  SlaTierId,
  SupplierSpec,
  TruckSpec,
  TruckTypeId,
  WarehouseUpgradeId,
} from './types';

export const ROLES: readonly RoleId[] = [
  'sales',
  'production',
  'purchasing',
  'logistics',
] as const;

export const ROLE_META: Record<
  RoleId,
  { name: string; title: string; shortCode: string; accent: string; summary: string }
> = {
  sales: {
    name: 'Sales & Demand',
    title: 'VP Sales & Demand',
    shortCode: 'SA',
    accent: '#1F7A6B',
    summary: 'Forecasting models, nonlinear price elasticity, promos & B2B SLA contracts',
  },
  production: {
    name: 'Production & Ops',
    title: 'VP Production & Operations',
    shortCode: 'PR',
    accent: '#B86B11',
    summary: 'MPS regular/overtime scheduling, TPM reliability, Six Sigma SPC & CapEx',
  },
  purchasing: {
    name: 'Purchasing & Stock',
    title: 'VP Purchasing & Inventory',
    shortCode: 'PU',
    accent: '#265C9B',
    summary: 'Dual-sourcing EOQ, ROP safety stock, air expedite, QA audit & warehouse bays',
  },
  logistics: {
    name: 'Logistics & Fleet',
    title: 'VP Logistics & Distribution',
    shortCode: 'LO',
    accent: '#C84B24',
    summary: '3D Anatolian CVRP routing, Clarke-Wright & 2-Opt, cruise speed & 3PL spot outsourcing',
  },
};

export const CORRIDOR_META: Record<CorridorId, { name: string; color: string }> = {
  marmara: { name: 'Marmara Hub', color: '#1F7A6B' },
  aegean_med: { name: 'Aegean & Med', color: '#265C9B' },
  central: { name: 'Central Anatolia', color: '#B86B11' },
  east: { name: 'Eastern Corridor', color: '#C84B24' },
};

export const GAME_CONFIG = {
  core: {
    defaultTurns: 12 as CampaignTurns,
    campaignPresets: [
      {
        id: 'sprint',
        turns: 8 as CampaignTurns,
        label: 'Quick Sprint',
        durationHint: '~15 min',
        description: 'Fast 8-round run with 1 strategic board vote',
      },
      {
        id: 'standard',
        turns: 12 as CampaignTurns,
        label: 'Classroom Standard',
        durationHint: '~25 min',
        description: 'Balanced 12-round course session with 2 board votes',
      },
      {
        id: 'full',
        turns: 20 as CampaignTurns,
        label: 'Full Campaign',
        durationHint: '~40 min',
        description: 'Extended 20-round executive run with 4 board votes',
      },
    ],
    startingCapital: 100000,
    fixedOverheadPerRound: 16000,
    overdraftInterestRate: 0.04, // 4% per round on negative working-capital cash
    salvageRates: {
      box: 4.5,
      label: 2.25,
      finishedProduct: 18,
    },
    initialInventory: {
      boxes: 1200,
      labels: 1200,
      finishedProducts: 2000,
    },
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
      { turn: 0, demand: 1800 },
    ],
    initialForecast: 1800,
    basePrice: 59,
    minPrice: 48,
    maxPrice: 72,
    priceElasticity: 1.65,
    demandVariability: 0.14,
    marketGrowthRate: 0.006,
    forecastToleranceRatio: 0.05,
    forecastVarianceFeePerUnit: 2,
    postPromoDipMultiplier: 0.97, // -3% demand hangover when running promos back-to-back

    promoTiers: {
      none: {
        id: 'none' as PromoTierId,
        label: 'Organic Demand',
        cost: 0,
        demandBoost: 0,
        description: 'No promotional outlay; steady baseline ordering without bullwhip dips.',
      },
      trade: {
        id: 'trade' as PromoTierId,
        label: 'Trade Promotion',
        cost: 4500,
        demandBoost: 0.07,
        description: '+7% volume lift for next round; back-to-back promos trigger a 3% hangover dip.',
      },
      campaign: {
        id: 'campaign' as PromoTierId,
        label: 'National Campaign',
        cost: 10500,
        demandBoost: 0.13,
        description: '+13% volume lift for next round; ensure factory & fleet can fulfill the spike.',
      },
    },

    slaTiers: {
      standard: {
        id: 'standard' as SlaTierId,
        label: 'Standard SLA (92%)',
        targetFillRate: 0.92,
        priceBonusPerUnit: 0,
        lostSalesPenaltyPerUnit: 10,
        description: 'Base unit price with standard ₺10/u lost-sales penalty.',
      },
      priority: {
        id: 'priority' as SlaTierId,
        label: 'Priority B2B SLA (97%)',
        targetFillRate: 0.97,
        priceBonusPerUnit: 3.5,
        lostSalesPenaltyPerUnit: 16,
        description: '+₺3.50/u bonus if fill rate >= 97%, else ₺16/u SLA breach penalty on shortages.',
      },
    },
  },

  production: {
    baseCapacity: 1400,
    overtimeRatio: 0.25, // up to +25% flexible overtime above base capacity
    regularConversionCost: 12,
    overtimeConversionCost: 18.5,
    holdingCostFinishedProduct: 2.2,

    maintenanceTiers: {
      reactive: {
        id: 'reactive' as MaintenanceTierId,
        label: 'Reactive Repair',
        cost: 0,
        crisisProbability: 0.22,
        oeeBonus: 0,
        description: '₺0 upfront; 22% risk of unplanned line breakdown during shift.',
      },
      scheduled: {
        id: 'scheduled' as MaintenanceTierId,
        label: 'Scheduled PM',
        cost: 3500,
        crisisProbability: 0.09,
        oeeBonus: 0.02,
        description: '₺3,500/round; cuts breakdown risk to 9% and stabilizes line cadence.',
      },
      predictive: {
        id: 'predictive' as MaintenanceTierId,
        label: 'Predictive TPM',
        cost: 7000,
        crisisProbability: 0.03,
        oeeBonus: 0.05,
        description: '₺7,000/round; sensor diagnostics cut breakdown risk to 3% (+5% OEE).',
      },
    },

    qualityTiers: {
      standard: {
        id: 'standard' as QualityTierId,
        label: 'Standard Sampling',
        cost: 0,
        baseScrapRate: 0.028,
        crisisScrapFactor: 1.0,
        description: '₺0 upfront; 2.8% baseline defect rate.',
      },
      spc: {
        id: 'spc' as QualityTierId,
        label: 'Six Sigma SPC',
        cost: 3200,
        baseScrapRate: 0.008,
        crisisScrapFactor: 0.5,
        description: '₺3,200/round; lowers baseline scrap to 0.8% and halves scrap spikes.',
      },
    },

    capacityExpansions: {
      none: {
        id: 'none' as CapacityExpansionId,
        label: 'Hold Capacity',
        increase: 0,
        cost: 0,
        leadTimeRounds: 0,
      },
      small: {
        id: 'small' as CapacityExpansionId,
        label: 'Small Line (+150u)',
        increase: 150,
        cost: 6500,
        leadTimeRounds: 1,
      },
      medium: {
        id: 'medium' as CapacityExpansionId,
        label: 'Medium Cell (+350u)',
        increase: 350,
        cost: 13500,
        leadTimeRounds: 1,
      },
      large: {
        id: 'large' as CapacityExpansionId,
        label: 'Full Packaging Line (+600u)',
        increase: 600,
        cost: 22000,
        leadTimeRounds: 1,
      },
    },

    crises: [
      {
        id: 'label_printer_fault',
        name: 'Label Applicator Drift',
        effect: '+45% conversion cost for emergency line recalibration',
        costMultiplier: 1.45,
      },
      {
        id: 'plc_firmware_halt',
        name: 'PLC Controller Glitch',
        effect: '10% defect scrap on the production run',
        scrapIncrease: 0.10,
      },
      {
        id: 'die_cutter_jam',
        name: 'Corrugator Die-Cutter Jam',
        effect: '18% scrap loss across cardboard folding',
        scrapIncrease: 0.18,
      },
      {
        id: 'main_drive_failure',
        name: 'Main Drive Overheat',
        effect: 'Shift halted at 40% output (60% unplanned downtime)',
        scrapIncrease: 0.60,
      },
    ] as CrisisSpec[],
  },

  purchasing: {
    orderingCost: 1000, // per distinct purchase order line
    sameSupplierBundleDiscount: 0.10,
    holdingCostBox: 1.0,
    holdingCostLabel: 0.8,
    overflowPenaltyPerUnit: 5,
    initialWarehouseCapacity: 4000,
    qaAuditCost: 1500,
    qaCrisisMitigationFactor: 0.2, // cuts 20% QC rejection down to 4%
    expediteFixedFee: 2200,
    expeditePerUnitFee: 1.5,
    crisisProbability: 0.12,

    warehouseUpgrades: {
      none: {
        id: 'none' as WarehouseUpgradeId,
        name: 'No Expansion',
        capacityBoost: 0,
        holdingCostReduction: 0,
        cost: 0,
        constructionTurns: 0,
      },
      normal: {
        id: 'normal' as WarehouseUpgradeId,
        name: 'High-Bay Racks (+25%)',
        capacityBoost: 0.25,
        holdingCostReduction: 0.05,
        cost: 3000,
        constructionTurns: 2,
      },
      large: {
        id: 'large' as WarehouseUpgradeId,
        name: 'Automated AS/RS Wing (+50%)',
        capacityBoost: 0.50,
        holdingCostReduction: 0.10,
        cost: 6500,
        constructionTurns: 4,
      },
    },

    suppliers: [
      {
        id: 1,
        name: 'Alpha Supplies',
        shortName: 'Alpha',
        color: '#C84B24',
        prices: { boxes: 11.0, labels: 5.5 },
        leadTime: 1,
        discountTiers: [{ minQuantity: 0, discount: 0 }],
      },
      {
        id: 2,
        name: 'Beta Materials',
        shortName: 'Beta',
        color: '#265C9B',
        prices: { boxes: 9.0, labels: 4.5 },
        leadTime: 2,
        discountTiers: [
          { minQuantity: 0, discount: 0 },
          { minQuantity: 1500, discount: 0.05 },
          { minQuantity: 3000, discount: 0.10 },
        ],
      },
      {
        id: 3,
        name: 'Delta Traders',
        shortName: 'Delta',
        color: '#1F7A6B',
        prices: { boxes: 7.0, labels: 3.5 },
        leadTime: 3,
        discountTiers: [
          { minQuantity: 0, discount: 0 },
          { minQuantity: 3500, discount: 0.15 },
        ],
      },
    ] as SupplierSpec[],

    crises: [
      {
        id: 'supplier_strike',
        name: 'Paper Mill Strike',
        effect: 'Spot material surcharge (+40% order cost)',
        priceMultiplier: 1.4,
      },
      {
        id: 'customs_clearance',
        name: 'Port Clearance Bottleneck',
        effect: 'Expedited customs handling (+₺900 flat fee)',
        flatPenalty: 900,
      },
      {
        id: 'incoming_qc_fail',
        name: 'Incoming Substrate Defect',
        effect: '20% of ordered lot rejected at receiving dock (4% with QA Audit)',
        quantityMultiplier: 0.8,
      },
    ] as CrisisSpec[],
  },

  logistics: {
    depot: {
      id: 'DEPOT',
      name: 'Gebze Hub (Istanbul)',
      x: 14,
      y: 18,
    },
    kmPerUnit: 10,
    maxRouteHours: 40,
    minSpeed: 45,
    maxSpeed: 100,
    defaultSpeed: 70,
    thirdPartyRatePerUnit: 16, // 3PL spot outsourcing rate (₺/unit)

    truckTypes: {
      small: {
        id: 'small',
        name: 'Regional Van',
        capacity: 600,
        maxStops: 4,
        baseCost: 1000,
        costPerKm: 2.5,
        purchaseCost: 9000,
      },
      big: {
        id: 'big',
        name: 'Box Truck',
        capacity: 1200,
        maxStops: 8,
        baseCost: 2400,
        costPerKm: 4.8,
        purchaseCost: 19000,
      },
      semi: {
        id: 'semi',
        name: 'Articulated Semi',
        capacity: 1800,
        maxStops: 10,
        baseCost: 3600,
        costPerKm: 6.4,
        purchaseCost: 31000,
      },
    } as Record<TruckTypeId, TruckSpec>,

    customers: [
      { id: 'M001', name: 'Istanbul', corridor: 'marmara', baseWeight: 1.45, x: 15, y: 20 },
      { id: 'M005', name: 'Bursa', corridor: 'marmara', baseWeight: 1.05, x: 20, y: 31 },
      { id: 'M018', name: 'Eskisehir', corridor: 'marmara', baseWeight: 0.72, x: 31, y: 39 },
      { id: 'M003', name: 'Izmir', corridor: 'aegean_med', baseWeight: 1.15, x: 10, y: 55 },
      { id: 'M019', name: 'Denizli', corridor: 'aegean_med', baseWeight: 0.65, x: 21, y: 64 },
      { id: 'M004', name: 'Antalya', corridor: 'aegean_med', baseWeight: 0.95, x: 31, y: 76 },
      { id: 'M016', name: 'Mersin', corridor: 'aegean_med', baseWeight: 0.78, x: 52, y: 80 },
      { id: 'M006', name: 'Adana', corridor: 'aegean_med', baseWeight: 0.90, x: 60, y: 75 },
      { id: 'M002', name: 'Ankara', corridor: 'central', baseWeight: 1.20, x: 44, y: 35 },
      { id: 'M007', name: 'Konya', corridor: 'central', baseWeight: 0.85, x: 40, y: 61 },
      { id: 'M009', name: 'Kayseri', corridor: 'central', baseWeight: 0.76, x: 56, y: 50 },
      { id: 'M010', name: 'Samsun', corridor: 'central', baseWeight: 0.70, x: 58, y: 15 },
      { id: 'M020', name: 'Maras', corridor: 'east', baseWeight: 0.56, x: 66, y: 68 },
      { id: 'M008', name: 'Gaziantep', corridor: 'east', baseWeight: 0.84, x: 70, y: 79 },
      { id: 'M015', name: 'Urfa', corridor: 'east', baseWeight: 0.68, x: 77, y: 80 },
      { id: 'M017', name: 'Malatya', corridor: 'east', baseWeight: 0.60, x: 71, y: 55 },
      { id: 'M011', name: 'Trabzon', corridor: 'east', baseWeight: 0.64, x: 79, y: 20 },
      { id: 'M012', name: 'Erzurum', corridor: 'east', baseWeight: 0.54, x: 86, y: 35 },
      { id: 'M014', name: 'Diyarbakir', corridor: 'east', baseWeight: 0.72, x: 82, y: 69 },
      { id: 'M013', name: 'Van', corridor: 'east', baseWeight: 0.50, x: 94, y: 54 },
    ] as CityCustomer[],
  },

  events: {
    catalog: [
      {
        id: 'retail_surge',
        title: 'Seasonal Packaging Surge',
        category: 'demand',
        summary: 'E-commerce promotions lift regional packaging demand by +18%.',
        actionHint: 'Sales should raise forecast or firm up price; Production can activate Overtime.',
        effects: { demandMultiplier: 1.18 },
      },
      {
        id: 'pulp_tightness',
        title: 'Kraft Pulp Tightness',
        category: 'purchasing',
        summary: 'Raw corrugated stock and adhesive reels rise +20% for one round.',
        actionHint: 'Purchasing can pre-order stock this round before vendor quotes spike.',
        effects: { materialPriceMultiplier: 1.20 },
      },
      {
        id: 'diesel_surcharge',
        title: 'Anatolian Diesel Surcharge',
        category: 'logistics',
        summary: 'Highway diesel spikes push private fleet route costs up +25%.',
        actionHint: 'Logistics should tighten stops, lower cruise speed, or offload eastern cities to 3PL.',
        effects: { logisticsCostMultiplier: 1.25 },
      },
      {
        id: 'market_cooldown',
        title: 'Regional Order Cooldown',
        category: 'demand',
        summary: 'B2B accounts destock warehouses, pulling demand down -14%.',
        actionHint: 'Trim MPS or lower price slightly to avoid excess finished-goods holding charges.',
        effects: { demandMultiplier: 0.86 },
      },
      {
        id: 'export_contract',
        title: 'EU Export Packaging Tender',
        category: 'sales',
        summary: 'Export orders boost demand +12% and raise realized selling price +₺4/unit.',
        actionHint: 'Protect fill rate next round to capture high-margin export volume.',
        effects: { demandMultiplier: 1.12, priceBonusPerUnit: 4 },
      },
      {
        id: 'port_congestion',
        title: 'Marmara Port Congestion',
        category: 'purchasing',
        summary: 'New supplier shipments take +1 extra round of transit lead time.',
        actionHint: 'Lean on safety stock, Alpha 1R, or Air-Freight Expedite on in-transit orders.',
        effects: { leadTimePenalty: 1 },
      },
      {
        id: 'grid_brownout',
        title: 'Industrial Zone Voltage Dip',
        category: 'production',
        summary: 'Power fluctuations add +2.5% scrap unless Six Sigma SPC is active.',
        actionHint: 'Production should enable Six Sigma SPC or Scheduled PM before the shift.',
        effects: { scrapDelta: 0.025 },
      },
      {
        id: 'freight_rebate',
        title: 'Green Corridor Toll Rebate',
        category: 'logistics',
        summary: 'Intercity highway rebates cut private fleet dispatch costs by -18%.',
        actionHint: 'Great round to serve distant eastern cities with owned fleet instead of 3PL.',
        effects: { logisticsCostMultiplier: 0.82 },
      },
    ] as Omit<MarketEvent, 'round' | 'announcedRound'>[],
  },

  investment: {
    votingInterval: 4,
    options: [
      {
        id: 'market_research',
        name: 'Market Intelligence Lab',
        description: 'Cuts random demand noise by 5 percentage points for 4 rounds.',
        cost: 25000,
        duration: 4,
        effects: { demandVariabilityReduction: 0.05 },
      },
      {
        id: 'factory_modernization',
        name: 'Factory Automation',
        description: '+250 regular plant capacity and -1% baseline scrap for 4 rounds.',
        cost: 25000,
        duration: 4,
        effects: { capacityBonus: 250, scrapReduction: 0.01 },
      },
      {
        id: 'supplier_partnership',
        name: 'Strategic Supplier Alliance',
        description: '-15% material unit prices and -1 round supplier lead time (min 1R) for 4 rounds.',
        cost: 25000,
        duration: 4,
        effects: { materialCostReduction: 0.15, leadTimeReduction: 1 },
      },
      {
        id: 'fleet_upgrade',
        name: 'Aerodynamic Fleet Retrofit',
        description: '-20% private fleet transport costs across Anatolia for 4 rounds.',
        cost: 25000,
        duration: 4,
        effects: { transportCostReduction: 0.20 },
      },
    ] as InvestmentOption[],
  },
} as const;

export function hashStringToUint32(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRandom(seedInput: string): () => number {
  let state = hashStringToUint32(seedInput) || 0x9e3779b9;
  return function seededRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMarketEventSchedule(
  totalTurns: CampaignTurns,
  seed: string,
  eventsEnabled: boolean
): Record<number, MarketEvent> {
  if (!eventsEnabled) return {};
  const eventTurns = [3, 6, 9, 13, 17].filter((t) => t <= totalTurns);
  const rng = createSeededRandom(`${seed}:market-events`);
  const pool = [...GAME_CONFIG.events.catalog];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const schedule: Record<number, MarketEvent> = {};
  eventTurns.forEach((roundNum, idx) => {
    const evt = pool[idx % pool.length];
    schedule[roundNum] = {
      ...evt,
      round: roundNum,
      announcedRound: roundNum - 1,
    };
  });
  return schedule;
}

export function generateActiveDemands(
  targetDemand: number,
  seed: string,
  minLocations = 12,
  maxLocations = 16
): Record<string, number> {
  const rng = createSeededRandom(seed);
  const customers = [...GAME_CONFIG.logistics.customers];
  const safeTarget = Math.max(300, Math.round(targetDemand || 1800));
  const numLocations =
    Math.floor(rng() * (maxLocations - minLocations + 1)) + minLocations;

  for (let i = customers.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [customers[i], customers[j]] = [customers[j], customers[i]];
  }
  const selected = customers.slice(0, numLocations);

  const weights = selected.map((c) => c.baseWeight * (0.75 + rng() * 0.5));
  const totalWeight = weights.reduce((s, w) => s + w, 0);

  const demands: Record<string, number> = {};
  let running = 0;

  selected.forEach((c, idx) => {
    if (idx === selected.length - 1) {
      demands[c.id] = Math.max(20, safeTarget - running);
    } else {
      const val = Math.max(20, Math.round((weights[idx] / totalWeight) * safeTarget));
      demands[c.id] = val;
      running += val;
    }
  });

  // Exact conservation correction if rounding pushed sum slightly off
  const actualSum = Object.values(demands).reduce((s, v) => s + v, 0);
  if (actualSum !== safeTarget && selected.length > 0) {
    const largestId = selected.reduce(
      (best, c) => (demands[c.id] > demands[best] ? c.id : best),
      selected[0].id
    );
    demands[largestId] = Math.max(20, demands[largestId] + (safeTarget - actualSum));
  }

  return demands;
}
