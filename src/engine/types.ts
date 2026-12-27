export type RoleId = 'sales' | 'production' | 'purchasing' | 'logistics';

export type CampaignTurns = 8 | 12 | 20;
export type AdvisorMode = 'guided' | 'challenge';

export type ForecastMethod =
  | 'moving_average'
  | 'exponential_smoothing'
  | 'holt_trend'
  | 'manual';

export type PromoTierId = 'none' | 'trade' | 'campaign';
export type SlaTierId = 'standard' | 'priority';
export type MaintenanceTierId = 'reactive' | 'scheduled' | 'predictive';
export type QualityTierId = 'standard' | 'spc';
export type CapacityExpansionId = 'none' | 'small' | 'medium' | 'large';
export type WarehouseUpgradeId = 'none' | 'normal' | 'large';
export type TruckTypeId = 'small' | 'big' | 'semi';
export type CorridorId = 'marmara' | 'aegean_med' | 'central' | 'east';

export type InvestmentId =
  | 'market_research'
  | 'factory_modernization'
  | 'supplier_partnership'
  | 'fleet_upgrade';

export interface CampaignSettings {
  totalTurns: CampaignTurns;
  advisorMode: AdvisorMode;
  eventsEnabled: boolean;
  roundTimerSeconds: number; // 0 = untimed
}

export interface DemandRecord {
  turn: number;
  demand: number;
}

export interface MarketEventEffects {
  demandMultiplier?: number;
  priceBonusPerUnit?: number;
  materialPriceMultiplier?: number;
  leadTimePenalty?: number;
  logisticsCostMultiplier?: number;
  scrapDelta?: number;
}

export interface MarketEvent {
  id: string;
  title: string;
  category: 'demand' | 'sales' | 'purchasing' | 'logistics' | 'production';
  summary: string;
  actionHint: string;
  effects: MarketEventEffects;
  round: number;
  announcedRound: number;
}

export interface SupplierDiscountTier {
  minQuantity: number;
  discount: number;
}

export interface SupplierSpec {
  id: number;
  name: string;
  shortName: string;
  color: string;
  prices: { boxes: number; labels: number };
  leadTime: number;
  discountTiers: SupplierDiscountTier[];
}

export interface EffectiveSupplier extends SupplierSpec {
  basePrices: { boxes: number; labels: number };
  baseLeadTime: number;
  discountApplied: boolean;
  eventAdjusted: boolean;
}

export interface CityCustomer {
  id: string;
  name: string;
  corridor: CorridorId;
  baseWeight: number;
  x: number;
  y: number;
}

export interface ActiveCityCustomer extends CityCustomer {
  demand: number;
}

export interface TruckSpec {
  id: TruckTypeId;
  name: string;
  capacity: number;
  maxStops: number;
  baseCost: number;
  costPerKm: number;
  purchaseCost: number;
}

export interface OwnedTruck {
  id: string;
  type: TruckTypeId;
  label: string;
}

export interface CrisisSpec {
  id: string;
  name: string;
  effect: string;
  costMultiplier?: number;
  scrapIncrease?: number;
  productionCancel?: boolean;
  priceMultiplier?: number;
  flatPenalty?: number;
  quantityMultiplier?: number;
}

export interface CrisisLogEntry {
  turn: number;
  role: 'Production' | 'Purchasing';
  crisis: CrisisSpec;
}

export interface InvestmentEffects {
  demandVariabilityReduction?: number;
  capacityBonus?: number;
  scrapReduction?: number;
  materialCostReduction?: number;
  leadTimeReduction?: number;
  transportCostReduction?: number;
}

export interface InvestmentOption {
  id: InvestmentId;
  name: string;
  description: string;
  cost: number;
  duration: number;
  effects: InvestmentEffects;
}

export interface ActiveInvestment extends InvestmentOption {
  startTurn: number;
  endTurn: number;
}

// ---------------------------------------------------------------------------
// Raw Player Decision Inputs (validated and recomputed by SimulationEngine)
// ---------------------------------------------------------------------------

export interface SalesDecisionInput {
  forecast: number;
  forecastMethod: ForecastMethod;
  maWindow?: number;
  sesAlpha?: number;
  holtAlpha?: number;
  holtBeta?: number;
  unitPrice: number;
  promoTier: PromoTierId;
  slaTier: SlaTierId;
}

export interface ProductionDecisionInput {
  mpsQuantity: number;
  maintenanceTier: MaintenanceTierId;
  qualityTier: QualityTierId;
  capacityExpansion: CapacityExpansionId;
}

export interface OrderLineInput {
  supplierId: number | null;
  quantity: number;
}

export interface PurchasingDecisionInput {
  boxPrimary: OrderLineInput;
  boxSecondary?: OrderLineInput;
  labelPrimary: OrderLineInput;
  labelSecondary?: OrderLineInput;
  qaAudit: boolean;
  expediteOrderId?: string | null;
  warehouseUpgrade: WarehouseUpgradeId;
}

export interface RoutePlanInput {
  truckId: string;
  stops: string[];
  speed: number;
}

export interface LogisticsDecisionInput {
  routes: RoutePlanInput[];
  outsourcedCityIds: string[];
  buyTrucks: TruckTypeId[];
}

export interface RoundDecisionBundle {
  sales: SalesDecisionInput;
  production: ProductionDecisionInput;
  purchasing: PurchasingDecisionInput;
  logistics: LogisticsDecisionInput;
}

export interface RoleDraftSignal {
  role: RoleId;
  updatedAt: number;
  forecast?: number;
  unitPrice?: number;
  promoTier?: PromoTierId;
  slaTier?: SlaTierId;
  mpsQuantity?: number;
  maintenanceTier?: MaintenanceTierId;
  qualityTier?: QualityTierId;
  plannedBoxes?: number;
  plannedLabels?: number;
  plannedDelivered?: number;
  outsourcedUnits?: number;
}

// ---------------------------------------------------------------------------
// Simulation State & History
// ---------------------------------------------------------------------------

export interface PendingPurchaseOrder {
  id: string;
  orderedTurn: number;
  arrivalTurn: number;
  supplierId: number;
  supplierName: string;
  boxes: number;
  labels: number;
  expedited?: boolean;
}

export interface ProductionExecutionSummary {
  targetTurn: number;
  plannedMPS: number;
  effectiveMPS: number;
  regularUnits: number;
  overtimeUnits: number;
  materialCap: number;
  availableCapacity: number;
  actualProduction: number;
  scrap: number;
  scrapRate: number;
  oee: number;
  conversionCost: number;
  overtimeCost: number;
  maintenanceCost: number;
  qualityCost: number;
  holdingCost: number;
  crisis: CrisisSpec | null;
  executedAtRoundStart: boolean;
}

export interface DemandScenario {
  seed: string;
  round: number;
  trendForecast: number;
  expectedDemand: number;
  effectiveVariability: number;
  priceMultiplier: number;
  promoMultiplier: number;
  postPromoDipMultiplier: number;
  eventDemandMultiplier: number;
  randomFactor: number;
  actualDemand: number;
}

export interface ForecastHistoryEntry {
  turn: number;
  forecast: number;
  forecastMethod: ForecastMethod;
  actualDemand: number;
  unitsSold: number;
  accuracy: number;
  unitPrice: number;
  slaTier: SlaTierId;
  slaMet: boolean;
  revenue: number;
}

export interface ProductionHistoryEntry {
  turn: number;
  plannedMPS: number;
  effectiveMPS: number;
  actualProduction: number;
  scrap: number;
  oee: number;
  overtimeUnits: number;
  totalCost: number;
  crisisName: string | null;
}

export interface PurchasingHistoryEntry {
  turn: number;
  boxesOrdered: number;
  labelsOrdered: number;
  orderCost: number;
  holdingCost: number;
  overflowPenalty: number;
  expediteCost: number;
  qaAuditCost: number;
  upgradeCost: number;
  totalCost: number;
  crisisName: string | null;
}

export interface LogisticsHistoryEntry {
  turn: number;
  truckCount: number;
  routeDistance: number;
  fleetDelivered: number;
  outsourcedDelivered: number;
  totalDelivered: number;
  routeCost: number;
  outsourcedCost: number;
  truckCapexCost: number;
  totalCost: number;
  efficiency: number;
  customerCount: number;
}

export interface RevenueHistoryEntry {
  turn: number;
  sales: number;
  salvage: number;
  total: number;
}

export interface CostHistoryEntry {
  turn: number;
  production: number;
  purchasing: number;
  logistics: number;
  salesPromo: number;
  fixedOverhead: number;
  forecastVarianceFee: number;
  lostSalesPenalty: number;
  overdraftInterest: number;
  investmentCapex: number;
  total: number;
}

export interface RoundAlert {
  type: 'info' | 'warning' | 'crisis' | 'positive';
  category: 'sales' | 'production' | 'purchasing' | 'logistics' | 'finance' | 'event';
  title: string;
  message: string;
}

export interface CausalInsight {
  direction: 'positive' | 'negative';
  department: RoleId | 'finance';
  headline: string;
  impactAmount: number;
  detail: string;
}

export interface RoundResults {
  turn: number;
  activeEvent: MarketEvent | null;
  sales: {
    forecast: number;
    forecastMethod: ForecastMethod;
    nextForecast: number;
    actualDemand: number;
    unitsSold: number;
    lostSales: number;
    serviceLevel: number;
    forecastError: number;
    forecastAccuracy: number;
    unitPrice: number;
    slaTier: SlaTierId;
    slaMet: boolean;
    promoTier: PromoTierId;
    promoCost: number;
    revenue: number;
  };
  production: ProductionExecutionSummary & {
    nextMPS: number;
    capacityCapexCost: number;
    totalCost: number;
  };
  purchasing: {
    boxesOrdered: number;
    labelsOrdered: number;
    orderCost: number;
    bundleDiscount: number;
    holdingCost: number;
    overflowPenalty: number;
    expediteCost: number;
    qaAuditCost: number;
    upgradeCost: number;
    totalCost: number;
    endingBoxes: number;
    endingLabels: number;
    crisis: CrisisSpec | null;
  };
  logistics: {
    truckCount: number;
    routeDistance: number;
    fleetDelivered: number;
    outsourcedDelivered: number;
    totalDelivered: number;
    routeCost: number;
    outsourcedCost: number;
    truckCapexCost: number;
    totalCost: number;
    efficiency: number;
    customerCount: number;
  };
  financials: {
    revenue: number;
    salvageValue: number;
    productionCost: number;
    purchasingCost: number;
    logisticsCost: number;
    salesPromoCost: number;
    fixedOverhead: number;
    forecastVarianceFee: number;
    lostSalesPenalty: number;
    overdraftInterest: number;
    totalCosts: number;
    roundProfitLoss: number;
    cash: number;
    inventoryValue: number;
    totalEquity: number;
    netWorth: number;
    netWorthDelta: number;
  };
  bullwhipRatio: number | null;
  alerts: RoundAlert[];
  causalInsights: CausalInsight[];
}

export interface PublicGameState {
  version: 2;
  currentTurn: number;
  totalTurns: CampaignTurns;
  settings: CampaignSettings;
  classCode: string | null;
  activeEvent: MarketEvent | null;
  upcomingEvent: MarketEvent | null;
  visibleMarketEvents: MarketEvent[];
  activeDemands: Record<string, number>;
  inventory: {
    boxes: number;
    labels: number;
    finishedProducts: number;
  };
  capacity: {
    base: number;
    overtimeRatio: number;
    pendingExpansion: {
      id: CapacityExpansionId;
      increase: number;
      arrivalTurn: number;
    } | null;
  };
  sales: {
    currentForecast: number;
    currentForecastMethod: ForecastMethod;
    currentPrice: number;
    currentPromoTier: PromoTierId;
    currentSlaTier: SlaTierId;
    lastPromoTurn: number;
    demandHistory: DemandRecord[];
    forecastHistory: ForecastHistoryEntry[];
    totalRevenue: number;
  };
  production: {
    currentGoalMPS: number;
    currentMaintenanceTier: MaintenanceTierId;
    currentQualityTier: QualityTierId;
    currentExecution: ProductionExecutionSummary | null;
    history: ProductionHistoryEntry[];
    totalCost: number;
  };
  purchasing: {
    pendingOrders: PendingPurchaseOrder[];
    arrivedThisTurn: PendingPurchaseOrder[];
    warehouseCapacity: number;
    holdingCostBox: number;
    holdingCostLabel: number;
    upgradeCount: number;
    activeConstruction: {
      type: Exclude<WarehouseUpgradeId, 'none'>;
      arrivalTurn: number;
    } | null;
    history: PurchasingHistoryEntry[];
    totalCost: number;
    totalHoldingCost: number;
  };
  logistics: {
    ownedFleet: OwnedTruck[];
    history: LogisticsHistoryEntry[];
    totalCost: number;
  };
  financials: {
    startingCapital: number;
    cash: number;
    inventoryValue: number;
    netWorth: number;
    cumulativeOverdraftInterest: number;
    revenueHistory: RevenueHistoryEntry[];
    costHistory: CostHistoryEntry[];
    netWorthHistory: { turn: number; netWorth: number; cash: number; equity: number }[];
  };
  metrics: {
    orderSeries: number[];
    demandSeries: number[];
    bullwhipRatio: number | null;
  };
  crisisLog: CrisisLogEntry[];
  investment: {
    activeInvestment: ActiveInvestment | null;
    history: ActiveInvestment[];
    lastVoteTurn: number;
  };
  lastRoundResults: RoundResults | null;
}

export interface PrivateGameState {
  seed: string;
  fullEventSchedule: Record<number, MarketEvent>;
  activeRoundDemandScenario: DemandScenario;
}

export interface PerformanceEvaluation {
  compositeScore: number;
  financialScore: number;
  serviceLevel: number;
  avgForecastAccuracy: number;
  avgOee: number;
  avgLogisticsEff: number;
  bullwhipRatio: number | null;
  bullwhipScore: number;
  netGain: number;
  grade: {
    letter: 'A' | 'B' | 'C' | 'D' | 'F';
    color: string;
    desc: string;
  };
  takeaways: {
    type: 'strength' | 'improve';
    title: string;
    detail: string;
  }[];
}

export type SessionStatus =
  | 'lobby'
  | 'waiting_for_instructor'
  | 'playing'
  | 'paused'
  | 'voting'
  | 'completed';

export interface PlayerSeat {
  name: string;
  uid: string;
  isAi?: boolean;
}

export interface SessionDocument {
  roomCode: string;
  classCode?: string | null;
  teamName?: string | null;
  instructorName?: string | null;
  status: SessionStatus;
  pausedFromStatus?: 'playing' | 'voting' | null;
  currentTurn: number;
  roundDeadlineAt?: number | null;
  players: Record<RoleId, PlayerSeat | null>;
  seatUids: string[];
  submissions: Record<RoleId, boolean>;
  lockedDecisions?: Partial<Record<RoleId, unknown>>;
  votes: Partial<Record<RoleId, InvestmentId | 'skip'>>;
  gameState: PublicGameState;
  lastRoundResults: RoundResults | null;
  createdAt?: string | number;
  updatedAt?: string | number;
}
