import { GAME_CONFIG } from './config';
import { getActiveInvestmentEffects } from './production';
import type {
  EffectiveSupplier,
  OrderLineInput,
  PublicGameState,
  PurchasingDecisionInput,
  WarehouseUpgradeId,
} from './types';

export interface EvaluatedOrderLine {
  supplier: EffectiveSupplier | null;
  quantity: number;
  unitPrice: number;
  baseCost: number;
  discountRate: number;
  discountAmount: number;
  setupFee: number;
  lineTotal: number;
  arrivalTurn: number | null;
}

export interface MaterialAdvice {
  supplier: EffectiveSupplier | null;
  recommendedQ: number;
  eoq: number;
  safetyStock: number;
  reorderPoint: number;
  netRequirement: number;
  reason: string;
}

export interface TimelineRoundProjection {
  turn: number;
  arrivingBoxes: number;
  arrivingLabels: number;
  projectedBurn: number;
  projectedBoxes: number;
  projectedLabels: number;
  combinedStock: number;
  warehouseCapacity: number;
  overflowUnits: number;
}

export interface PurchasingPlanEvaluation {
  suppliers: EffectiveSupplier[];
  boxPrimary: EvaluatedOrderLine;
  boxSecondary: EvaluatedOrderLine;
  labelPrimary: EvaluatedOrderLine;
  labelSecondary: EvaluatedOrderLine;
  rawOrderTotal: number;
  sameSupplierBundleEligible: boolean;
  bundleDiscount: number;
  finalOrderCost: number;
  qaAuditCost: number;
  expediteCost: number;
  expeditedOrderId: string | null;
  validUpgradeId: WarehouseUpgradeId;
  warehouseUpgradeCost: number;
  storage: {
    boxHoldingRate: number;
    labelHoldingRate: number;
    boxHoldingCost: number;
    labelHoldingCost: number;
    holdingCost: number;
    totalInventory: number;
    warehouseCapacity: number;
    overCapacity: number;
    overflowPenalty: number;
    totalStorageCost: number;
  };
  grandTotal: number;
  projectedPeakStock: number;
  timeline: TimelineRoundProjection[];
  advice: {
    boxes: MaterialAdvice;
    labels: MaterialAdvice;
  };
}

export function getEffectiveSuppliers(state: PublicGameState): EffectiveSupplier[] {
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
      labels: Math.round(s.prices.labels * (1 - costReduction) * eventPriceMult * 100) / 100,
    },
    leadTime: Math.max(1, s.leadTime - leadReduction + eventLeadPenalty),
    discountApplied: costReduction > 0 || leadReduction > 0,
    eventAdjusted: eventPriceMult !== 1 || eventLeadPenalty !== 0,
  }));
}

export function evaluateOrderLine(
  line: OrderLineInput | undefined,
  material: 'boxes' | 'labels',
  suppliers: EffectiveSupplier[],
  currentTurn: number
): EvaluatedOrderLine {
  const quantity = Math.max(0, Math.min(20000, Math.floor(Number(line?.quantity) || 0)));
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
      arrivalTurn: null,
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
      arrivalTurn: null,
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
    arrivalTurn: currentTurn + supplier.leadTime,
  };
}

export function calculateStorageCosts(state: PublicGameState) {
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
    totalStorageCost: holdingCost + overflowPenalty,
  };
}

// EOQ + Safety Stock (z * sigma * sqrt(L)) + Reorder Point advisor
export function calculateMaterialAdvice(
  expectedRoundDemand: number,
  holdingRate: number,
  material: 'boxes' | 'labels',
  currentStock: number,
  pendingByNextRound: number,
  suppliers: EffectiveSupplier[],
  demandSigma: number
): MaterialAdvice {
  const D = Math.max(300, Math.round(expectedRoundDemand));
  const S = GAME_CONFIG.purchasing.orderingCost;
  const H = Math.max(0.25, holdingRate);
  const eoq = Math.round(Math.sqrt((2 * D * S) / H));
  const z = 1.65; // ~95% cycle service level

  let best: { supplier: EffectiveSupplier; qty: number; score: number; ss: number; rop: number } | null = null;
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
        tier.minQuantity > 0 && tier.minQuantity <= Math.max(eoq * 1.4, pipelineTarget * 1.5)
          ? tier.minQuantity
          : eoq
      );
      if (candidateQ <= 0) continue;
      const unitPrice = supplier.prices[material] * (1 - tier.discount);
      const costPerTurn =
        D * unitPrice + (D / candidateQ) * S + (candidateQ / 2) * H + stockoutUnits * 12;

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
      reason: 'On-hand + in-transit stock exceeds reorder point.',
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
      reason: 'Fast replenishment recommended.',
    };
  }

  return {
    supplier: best.supplier,
    recommendedQ: best.qty,
    eoq,
    safetyStock: best.ss,
    reorderPoint: best.rop,
    netRequirement: netNext,
    reason: `Lowest total cost per round (Lead ${best.supplier.leadTime}R, ROP ${best.rop.toLocaleString()}u).`,
  };
}

export function sanitizePurchasingInput(
  state: PublicGameState,
  raw: Partial<PurchasingDecisionInput>
): PurchasingDecisionInput {
  const cleanLine = (line?: OrderLineInput): OrderLineInput => {
    const qty = Math.max(0, Math.min(20000, Math.floor(Number(line?.quantity) || 0)));
    const supId = line?.supplierId ? Number(line.supplierId) : null;
    const validSup = supId && GAME_CONFIG.purchasing.suppliers.some((s) => s.id === supId) ? supId : null;
    return { supplierId: qty > 0 ? validSup : null, quantity: validSup ? qty : 0 };
  };

  const canUpgrade = !state.purchasing.activeConstruction;
  const upgrade: WarehouseUpgradeId =
    canUpgrade && (raw.warehouseUpgrade === 'normal' || raw.warehouseUpgrade === 'large')
      ? raw.warehouseUpgrade
      : 'none';

  // Validate expedite target is an existing order arriving after currentTurn + 1
  const expediteCandidate = raw.expediteOrderId
    ? state.purchasing.pendingOrders.find(
        (o) =>
          o.id === raw.expediteOrderId &&
          !o.expedited &&
          o.arrivalTurn > state.currentTurn + 1
      )
    : null;

  return {
    boxPrimary: cleanLine(raw.boxPrimary),
    boxSecondary: cleanLine(raw.boxSecondary),
    labelPrimary: cleanLine(raw.labelPrimary),
    labelSecondary: cleanLine(raw.labelSecondary),
    qaAudit: Boolean(raw.qaAudit),
    expediteOrderId: expediteCandidate ? expediteCandidate.id : null,
    warehouseUpgrade: upgrade,
  };
}

export function evaluatePurchasingPlan(
  state: PublicGameState,
  rawInput: Partial<PurchasingDecisionInput>,
  expectedNextMPS?: number
): PurchasingPlanEvaluation {
  const input = sanitizePurchasingInput(state, rawInput);
  const suppliers = getEffectiveSuppliers(state);
  const currentTurn = state.currentTurn;

  const boxPrimary = evaluateOrderLine(input.boxPrimary, 'boxes', suppliers, currentTurn);
  const boxSecondary = evaluateOrderLine(input.boxSecondary, 'boxes', suppliers, currentTurn);
  const labelPrimary = evaluateOrderLine(input.labelPrimary, 'labels', suppliers, currentTurn);
  const labelSecondary = evaluateOrderLine(input.labelSecondary, 'labels', suppliers, currentTurn);

  const rawOrderTotal =
    boxPrimary.lineTotal + boxSecondary.lineTotal + labelPrimary.lineTotal + labelSecondary.lineTotal;

  // Same-supplier 10% bundle discount when primary boxes & labels come from the same vendor
  const sameSupplierBundleEligible = Boolean(
    boxPrimary.supplier &&
      labelPrimary.supplier &&
      boxPrimary.quantity > 0 &&
      labelPrimary.quantity > 0 &&
      boxPrimary.supplier.id === labelPrimary.supplier.id
  );
  const bundleBase = boxPrimary.lineTotal + labelPrimary.lineTotal;
  const bundleDiscount = sameSupplierBundleEligible
    ? Math.round(bundleBase * GAME_CONFIG.purchasing.sameSupplierBundleDiscount)
    : 0;
  const finalOrderCost = Math.max(0, rawOrderTotal - bundleDiscount);

  const hasAnyOrder =
    boxPrimary.quantity + boxSecondary.quantity + labelPrimary.quantity + labelSecondary.quantity > 0;
  const qaAuditCost = input.qaAudit && hasAnyOrder ? GAME_CONFIG.purchasing.qaAuditCost : 0;

  let expediteCost = 0;
  const expeditedOrder = input.expediteOrderId
    ? state.purchasing.pendingOrders.find((o) => o.id === input.expediteOrderId)
    : null;
  if (expeditedOrder) {
    const units = expeditedOrder.boxes + expeditedOrder.labels;
    expediteCost = Math.round(
      GAME_CONFIG.purchasing.expediteFixedFee + units * GAME_CONFIG.purchasing.expeditePerUnitFee
    );
  }

  const upgradeSpec = GAME_CONFIG.purchasing.warehouseUpgrades[input.warehouseUpgrade];
  const warehouseUpgradeCost = upgradeSpec.cost;
  const storage = calculateStorageCosts(state);

  // Build 3-round forward pipeline timeline (R+1, R+2, R+3)
  const burnPerRound = Math.max(
    400,
    Math.round(expectedNextMPS ?? (state.sales.currentForecast || 1600))
  );
  const futurePending = state.purchasing.pendingOrders.map((o) => ({
    ...o,
    arrivalTurn: o.id === input.expediteOrderId ? Math.max(currentTurn + 1, o.arrivalTurn - 1) : o.arrivalTurn,
  }));

  const newLines = [
    { arrivalTurn: boxPrimary.arrivalTurn, boxes: boxPrimary.quantity, labels: 0 },
    { arrivalTurn: boxSecondary.arrivalTurn, boxes: boxSecondary.quantity, labels: 0 },
    { arrivalTurn: labelPrimary.arrivalTurn, boxes: 0, labels: labelPrimary.quantity },
    { arrivalTurn: labelSecondary.arrivalTurn, boxes: 0, labels: labelSecondary.quantity },
  ].filter((l) => l.arrivalTurn !== null && (l.boxes > 0 || l.labels > 0));

  let runningBoxes = state.inventory.boxes;
  let runningLabels = state.inventory.labels;
  let projectedPeakStock = runningBoxes + runningLabels;
  const timeline: TimelineRoundProjection[] = [];

  for (let offset = 1; offset <= 3; offset++) {
    const t = currentTurn + offset;
    const arrivingBoxes =
      futurePending.filter((o) => o.arrivalTurn === t).reduce((s, o) => s + o.boxes, 0) +
      newLines.filter((l) => l.arrivalTurn === t).reduce((s, l) => s + l.boxes, 0);
    const arrivingLabels =
      futurePending.filter((o) => o.arrivalTurn === t).reduce((s, o) => s + o.labels, 0) +
      newLines.filter((l) => l.arrivalTurn === t).reduce((s, l) => s + l.labels, 0);

    const preBurnBoxes = runningBoxes + arrivingBoxes;
    const preBurnLabels = runningLabels + arrivingLabels;
    const peakHere = preBurnBoxes + preBurnLabels;
    if (peakHere > projectedPeakStock) projectedPeakStock = peakHere;

    runningBoxes = Math.max(0, preBurnBoxes - burnPerRound);
    runningLabels = Math.max(0, preBurnLabels - burnPerRound);

    const cap =
      state.purchasing.activeConstruction && state.purchasing.activeConstruction.arrivalTurn <= t
        ? Math.round(
            state.purchasing.warehouseCapacity *
              (1 + GAME_CONFIG.purchasing.warehouseUpgrades[state.purchasing.activeConstruction.type].capacityBoost)
          )
        : state.purchasing.warehouseCapacity;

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
      overflowUnits: Math.max(0, peakHere - cap),
    });
  }

  const pendingBoxesNext = futurePending
    .filter((o) => o.arrivalTurn <= currentTurn + 1)
    .reduce((s, o) => s + o.boxes, 0);
  const pendingLabelsNext = futurePending
    .filter((o) => o.arrivalTurn <= currentTurn + 1)
    .reduce((s, o) => s + o.labels, 0);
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
    grandTotal:
      finalOrderCost + qaAuditCost + expediteCost + warehouseUpgradeCost + storage.totalStorageCost,
    projectedPeakStock,
    timeline,
    advice: {
      boxes: calculateMaterialAdvice(
        burnPerRound,
        storage.boxHoldingRate,
        'boxes',
        state.inventory.boxes,
        pendingBoxesNext,
        suppliers,
        demandSigma
      ),
      labels: calculateMaterialAdvice(
        burnPerRound,
        storage.labelHoldingRate,
        'labels',
        state.inventory.labels,
        pendingLabelsNext,
        suppliers,
        demandSigma
      ),
    },
  };
}
