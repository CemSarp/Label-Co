// Purchasing Calculator Module
// Single source of truth for effective supplier terms (including active
// Supplier Partnership investments), order pricing, bulk/bundle discounts,
// storage costs, target-round material coverage, and EOQ purchase advice.

const PurchasingCalculator = (function () {
    function getEffectiveSuppliers(gameState) {
        const effects = typeof getActiveInvestmentEffects === 'function'
            ? getActiveInvestmentEffects(gameState)
            : null;
        const activeEvent = typeof getActiveMarketEvent === 'function'
            ? getActiveMarketEvent(gameState)
            : null;
        const costReduction = (effects && effects.materialCostReduction) || 0;
        const leadReduction = (effects && effects.leadTimeReduction) || 0;
        const eventPriceMultiplier = (activeEvent && activeEvent.effects && activeEvent.effects.materialPriceMultiplier) || 1;
        const eventLeadPenalty = (activeEvent && activeEvent.effects && activeEvent.effects.leadTimePenalty) || 0;

        return GameConfig.purchasing.suppliers.map((supplier) => ({
            ...supplier,
            basePrices: { ...supplier.prices },
            baseLeadTime: supplier.leadTime,
            prices: {
                boxes: Math.round(supplier.prices.boxes * (1 - costReduction) * eventPriceMultiplier * 100) / 100,
                labels: Math.round(supplier.prices.labels * (1 - costReduction) * eventPriceMultiplier * 100) / 100
            },
            leadTime: Math.max(1, supplier.leadTime - leadReduction + eventLeadPenalty),
            discountApplied: costReduction > 0 || leadReduction > 0,
            eventAdjusted: eventPriceMultiplier !== 1 || eventLeadPenalty !== 0
        }));
    }

    function getSupplierById(suppliers, id) {
        const parsed = parseInt(id, 10);
        if (!Number.isFinite(parsed)) return null;
        return suppliers.find((s) => s.id === parsed) || null;
    }

    function calculateLineCost(order, material, suppliers) {
        const qty = Math.max(0, Math.floor(Number(order && order.quantity) || 0));
        if (qty <= 0) {
            return {
                quantity: 0,
                supplier: null,
                unitPrice: 0,
                base: 0,
                discountRate: 0,
                discountAmount: 0,
                setupFee: 0,
                final: 0
            };
        }

        const supplier = (order && order.supplier && order.supplier.prices)
            ? order.supplier
            : getSupplierById(suppliers, order && order.supplierId);

        if (!supplier) {
            return {
                quantity: qty,
                supplier: null,
                unitPrice: 0,
                base: 0,
                discountRate: 0,
                discountAmount: 0,
                setupFee: 0,
                final: 0
            };
        }

        const unitPrice = supplier.prices[material];
        const baseTotal = qty * unitPrice;

        let bulkDiscountRate = 0;
        if (Array.isArray(supplier.discountTiers)) {
            for (const tier of supplier.discountTiers) {
                if (qty >= tier.minQuantity) {
                    bulkDiscountRate = tier.discount;
                }
            }
        }

        const discountAmount = baseTotal * bulkDiscountRate;
        const setupFee = GameConfig.purchasing.orderingCost;
        const finalCost = baseTotal - discountAmount + setupFee;

        return {
            quantity: qty,
            supplier,
            unitPrice,
            base: baseTotal,
            discountRate: bulkDiscountRate,
            discountAmount,
            setupFee,
            final: finalCost
        };
    }

    function calculateStorageCosts(gameState) {
        const boxInventory = gameState.inventory.boxes || 0;
        const labelInventory = gameState.inventory.labels || 0;
        const warehouseCapacity = gameState.purchasing.warehouseCapacity || 4000;
        const boxHoldingRate = gameState.purchasing.holdingCostBox || GameConfig.purchasing.holdingCostBox || 1.0;
        const labelHoldingRate = gameState.purchasing.holdingCostLabel || GameConfig.purchasing.holdingCostLabel || 0.8;

        const boxHoldingCost = Math.round(boxInventory * boxHoldingRate);
        const labelHoldingCost = Math.round(labelInventory * labelHoldingRate);
        const holdingCost = boxHoldingCost + labelHoldingCost;
        const totalInventory = boxInventory + labelInventory;
        const overCapacity = Math.max(0, totalInventory - warehouseCapacity);
        const overflowPenalty = Math.round(overCapacity * GameConfig.purchasing.overflowPenaltyPerUnit);
        const totalStorageCost = holdingCost + overflowPenalty;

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
            totalStorageCost
        };
    }

    function calculatePurchaseAdvice(demand, holdingCost, materialType, context) {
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
                const totalEvaluatedCost =
                    purchaseCostPerTurn + setupCostPerTurn + holdingCostPerTurn + unamortizedStockoutPenalty;

                if (totalEvaluatedCost < lowestEvaluatedCost) {
                    lowestEvaluatedCost = totalEvaluatedCost;
                    bestOption = { supplier, Q: candidateQ };
                }
            }
        }

        if (!bestOption) {
            return { supplier: null, Q: 0, netDemand, reason: 'No viable option found.' };
        }

        return { supplier: bestOption.supplier, Q: bestOption.Q, netDemand, reason: null };
    }

    function evaluateOrderPlan(gameState, boxOrder, labelOrder, warehouseUpgrade) {
        const suppliers = getEffectiveSuppliers(gameState);
        const currentTurn = gameState.purchasing.currentTurn || gameState.currentTurn;
        const productionPlan = gameState.productionMRP || createEmptyProductionGoal(currentTurn + 1);
        const requirement = productionPlan.mpsQuantity || 0;
        const targetTurn = productionPlan.targetTurn || (currentTurn + 1);

        const boxCosts = calculateLineCost(boxOrder, 'boxes', suppliers);
        const labelCosts = calculateLineCost(labelOrder, 'labels', suppliers);

        const rawTotal = boxCosts.final + labelCosts.final;
        const sameSupplier = Boolean(
            boxCosts.supplier &&
            labelCosts.supplier &&
            boxCosts.supplier.id === labelCosts.supplier.id
        );
        const bothOrdered = boxCosts.quantity > 0 && labelCosts.quantity > 0;
        const bundleDiscount = sameSupplier && bothOrdered ? rawTotal * 0.10 : 0;
        const finalOrderTotal = rawTotal - bundleDiscount;

        const activeConstruction = gameState.purchasing.activeConstruction;
        const validUpgradeKey = warehouseUpgrade && !activeConstruction && GameConfig.purchasing.warehouseUpgrades[warehouseUpgrade]
            ? warehouseUpgrade
            : null;
        const warehouseUpgradeCost = validUpgradeKey
            ? GameConfig.purchasing.warehouseUpgrades[validUpgradeKey].cost
            : 0;

        const storage = calculateStorageCosts(gameState);

        const pendingOrders = gameState.purchasing.pendingOrders || [];
        const pendingBoxesByTarget = pendingOrders
            .filter((o) => o.arrivalTurn <= targetTurn)
            .reduce((sum, o) => sum + (o.boxes || 0), 0);
        const pendingLabelsByTarget = pendingOrders
            .filter((o) => o.arrivalTurn <= targetTurn)
            .reduce((sum, o) => sum + (o.labels || 0), 0);

        const boxArrivalTurn = boxCosts.supplier ? currentTurn + boxCosts.supplier.leadTime : null;
        const labelArrivalTurn = labelCosts.supplier ? currentTurn + labelCosts.supplier.leadTime : null;
        const boxQtyByTarget = boxArrivalTurn && boxArrivalTurn <= targetTurn ? boxCosts.quantity : 0;
        const labelQtyByTarget = labelArrivalTurn && labelArrivalTurn <= targetTurn ? labelCosts.quantity : 0;

        const boxesAvailableByTarget = gameState.inventory.boxes + pendingBoxesByTarget + boxQtyByTarget;
        const labelsAvailableByTarget = gameState.inventory.labels + pendingLabelsByTarget + labelQtyByTarget;
        const endingBoxesByTarget = Math.max(0, boxesAvailableByTarget - requirement);
        const endingLabelsByTarget = Math.max(0, labelsAvailableByTarget - requirement);
        const boxShortageByTarget = Math.max(0, requirement - boxesAvailableByTarget);
        const labelShortageByTarget = Math.max(0, requirement - labelsAvailableByTarget);

        const boxAdvice = calculatePurchaseAdvice(requirement, storage.boxHoldingRate, 'boxes', {
            currentStock: gameState.inventory.boxes,
            pendingArrivals: pendingBoxesByTarget,
            suppliers
        });
        const labelAdvice = calculatePurchaseAdvice(requirement, storage.labelHoldingRate, 'labels', {
            currentStock: gameState.inventory.labels,
            pendingArrivals: pendingLabelsByTarget,
            suppliers
        });

        const hasAnyOrder = boxCosts.quantity > 0 || labelCosts.quantity > 0;
        const boxValid = boxCosts.quantity === 0 || Boolean(boxCosts.supplier);
        const labelValid = labelCosts.quantity === 0 || Boolean(labelCosts.supplier);

        return {
            suppliers,
            currentTurn,
            targetTurn,
            requirement,
            boxCosts,
            labelCosts,
            boxArrivalTurn,
            labelArrivalTurn,
            rawTotal,
            sameSupplier,
            bothOrdered,
            bundleDiscount,
            finalOrderTotal,
            validUpgradeKey,
            warehouseUpgradeCost,
            storage,
            grandTotal: finalOrderTotal + warehouseUpgradeCost + storage.totalStorageCost,
            coverage: {
                pendingBoxesByTarget,
                pendingLabelsByTarget,
                boxesAvailableByTarget,
                labelsAvailableByTarget,
                endingBoxesByTarget,
                endingLabelsByTarget,
                boxShortageByTarget,
                labelShortageByTarget
            },
            advice: {
                boxes: boxAdvice,
                labels: labelAdvice
            },
            validation: {
                hasAnyOrder,
                boxValid,
                labelValid,
                isValid: boxValid && labelValid
            }
        };
    }

    return {
        getEffectiveSuppliers,
        getSupplierById,
        calculateLineCost,
        calculateStorageCosts,
        calculatePurchaseAdvice,
        evaluateOrderPlan
    };
})();
