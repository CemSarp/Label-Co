// Simulation Engine Module
// Pure, deterministic domain engine for Label & Co.
// Owns all round decisions, crisis resolution, financial closing,
// investment voting, and next-round state transitions. Zero React or DOM dependencies.

const SimulationEngine = (function () {
    function applySalesDecision(gameState, decision) {
        const { forecast, forecastMethod, strategicChoices } = decision;
        const targetTurn = decision.targetTurn || (gameState.currentTurn + 1);
        const cleanForecast = Math.max(1, Math.round(Number(forecast) || 0));

        const salesDecisionRecord = {
            forecast: cleanForecast,
            forecastMethod,
            strategicChoices,
            targetTurn
        };

        const newState = {
            ...gameState,
            nextDemandForecast: cleanForecast,
            nextForecastMethod: forecastMethod,
            nextStrategicChoices: strategicChoices,
            salesData: {
                ...gameState.salesData,
                pendingForecast: cleanForecast,
                pendingForecastMethod: forecastMethod,
                pendingStrategicDecisions: strategicChoices
            },
            completedModules: { ...gameState.completedModules, sales: true }
        };

        return { newState, decisionRecord: salesDecisionRecord };
    }

    // Execute Round T's already-locked factory goal automatically when Round T begins
    // (after raw material arrivals), so Logistics knows exact post-production finished stock
    // at t=0 and can run in parallel with the Sales -> Production -> Purchasing planning track.
    function executeScheduledProductionRun(gameState, rng = Math.random) {
        const currentGoal = (gameState.production && gameState.production.currentGoal)
            ? gameState.production.currentGoal
            : createEmptyProductionGoal(gameState.currentTurn);
        const currentGoalQuantity = Math.max(0, currentGoal.mpsQuantity || 0);

        const crisis = currentGoalQuantity > 0 && rng() < 0.2
            ? CRISIS_SCENARIOS[Math.floor(rng() * CRISIS_SCENARIOS.length)]
            : null;

        const activeStrategicChoices = getCurrentStrategicChoices(gameState);
        const scrapReduction = getScrapReduction(activeStrategicChoices);

        const investmentEffects = getActiveInvestmentEffects(gameState);
        const investmentScrapReduction = (investmentEffects && investmentEffects.scrapReduction) || 0;
        const investmentCapacityBonus = (investmentEffects && investmentEffects.capacityBonus) || 0;

        let scrapRate = Math.max(0, GAME_CONFIG.scrapAmount - scrapReduction - investmentScrapReduction);
        let costMultiplier = 1;
        let productionCancelled = false;

        if (crisis) {
            if (crisis.scrapIncrease) {
                scrapRate = Math.max(0, crisis.scrapIncrease - scrapReduction - investmentScrapReduction);
            }
            if (crisis.costMultiplier) costMultiplier = crisis.costMultiplier;
            if (crisis.productionCancel) productionCancelled = true;
        }

        const availableBoxes = gameState.inventory.boxes;
        const availableLabels = gameState.inventory.labels;
        const materialCap = Math.min(availableBoxes, availableLabels);
        const executionCapacity = gameState.capacity + investmentCapacityBonus;
        const effectiveMPS = Math.min(currentGoalQuantity, materialCap, executionCapacity);

        let actualProduction = effectiveMPS;
        let scrap = 0;

        if (productionCancelled) {
            actualProduction = 0;
            scrap = effectiveMPS;
        } else {
            scrap = Math.floor(effectiveMPS * scrapRate);
            actualProduction = effectiveMPS - scrap;
        }

        const capacityUtilization = executionCapacity > 0 ? actualProduction / executionCapacity : 0;
        const fireRate = effectiveMPS > 0 ? scrap / effectiveMPS : 0;
        const efficiency = Math.max(0, capacityUtilization - fireRate);

        const conversionCost = actualProduction * GAME_CONFIG.conversionCost * costMultiplier;
        const holdingRate = GameConfig.production.holdingCostFinishedProduct || 2.20;
        const holdingCost = Math.round(gameState.inventory.finishedProducts * holdingRate);

        const executionSummary = {
            targetTurn: currentGoal.targetTurn || gameState.currentTurn,
            mpsQuantity: currentGoalQuantity,
            effectiveMPS,
            materialCap,
            actualProduction,
            scrap,
            efficiency,
            conversionCost,
            holdingCost,
            crisis,
            executedAtRoundStart: true
        };

        const newInventory = {
            ...gameState.inventory,
            boxes: Math.max(0, availableBoxes - effectiveMPS),
            labels: Math.max(0, availableLabels - effectiveMPS),
            finishedProducts: gameState.inventory.finishedProducts + actualProduction
        };

        const newCrisisLog = crisis
            ? [...(gameState.crisisLog || []), { turn: gameState.currentTurn, role: 'Production', crisis }]
            : [...(gameState.crisisLog || [])];

        return {
            ...gameState,
            inventory: newInventory,
            production: {
                ...(gameState.production || {}),
                currentGoal,
                currentExecution: executionSummary,
                lastExecutedGoal: {
                    ...currentGoal,
                    effectiveMPS,
                    actualProduction,
                    scrap
                }
            },
            crisisLog: newCrisisLog
        };
    }

    function applyProductionDecision(gameState, decision, rng = Math.random) {
        const { mpsQuantity, capacityInvestment, mrp } = decision;
        const selectedInvestment = capacityInvestment || { increase: 0, cost: 0 };
        const currentGoal = (gameState.production && gameState.production.currentGoal)
            ? gameState.production.currentGoal
            : createEmptyProductionGoal(gameState.currentTurn);
        const nextTargetTurn = gameState.currentTurn + 1;
        const nextProductionGoal = createProductionGoal(
            nextTargetTurn,
            mpsQuantity,
            mrp ? mrp.boxesNeeded : 0,
            mrp ? mrp.labelsNeeded : 0
        );

        const preExecuted = gameState.production &&
            gameState.production.currentExecution &&
            gameState.production.currentExecution.executedAtRoundStart &&
            gameState.production.currentExecution.targetTurn === gameState.currentTurn
            ? gameState.production.currentExecution
            : null;

        let workingState = gameState;
        let exec = preExecuted;
        if (!exec) {
            workingState = executeScheduledProductionRun(gameState, rng);
            exec = workingState.production.currentExecution;
        }

        const newCapacity = workingState.capacity + (selectedInvestment.increase || 0);
        const investmentCostVal = selectedInvestment.cost || 0;
        const totalCost = exec.conversionCost + investmentCostVal + exec.holdingCost;

        const results = {
            targetTurn: exec.targetTurn,
            mpsQuantity: exec.mpsQuantity,
            effectiveMPS: exec.effectiveMPS,
            materialCap: exec.materialCap,
            actualProduction: exec.actualProduction,
            scrap: exec.scrap,
            efficiency: exec.efficiency,
            nextGoal: nextProductionGoal,
            costs: {
                conversion: exec.conversionCost,
                investment: investmentCostVal,
                holding: exec.holdingCost,
                total: totalCost
            },
            crisis: exec.crisis
        };

        const newHistory = [
            ...workingState.history,
            {
                turn: workingState.currentTurn,
                targetTurn: exec.targetTurn,
                plannedProduction: exec.mpsQuantity,
                nextPlannedProduction: nextProductionGoal.mpsQuantity,
                efficiency: exec.efficiency,
                actualProduction: exec.actualProduction,
                scrap: exec.scrap
            }
        ];

        const newState = {
            ...workingState,
            capacity: newCapacity,
            production: {
                ...(workingState.production || {}),
                currentGoal,
                nextGoal: nextProductionGoal,
                currentExecution: exec,
                lastExecutedGoal: {
                    ...currentGoal,
                    effectiveMPS: exec.effectiveMPS,
                    actualProduction: exec.actualProduction,
                    scrap: exec.scrap
                }
            },
            purchasing: { ...workingState.purchasing },
            history: newHistory,
            totalCost: workingState.totalCost + totalCost,
            completedModules: { ...workingState.completedModules, production: true },
            productionMRP: nextProductionGoal
        };

        return { newState, results };
    }

    function applyPurchasingDecision(gameState, decision, rng = Math.random) {
        const { orders, warehouseUpgrade } = decision;
        const currentTurn = gameState.purchasing.currentTurn || gameState.currentTurn;

        // Re-evaluate through PurchasingCalculator so active Supplier Partnership
        // discounts and lead-time reductions are guaranteed consistent with the UI.
        const plan = PurchasingCalculator.evaluateOrderPlan(
            gameState,
            orders && orders.boxes ? orders.boxes : { quantity: 0 },
            orders && orders.labels ? orders.labels : { quantity: 0 },
            warehouseUpgrade
        );

        const targetTurn = decision.targetTurn || plan.targetTurn;
        const desiredProduction = decision.desiredProduction !== undefined
            ? decision.desiredProduction
            : plan.requirement;

        const hasOrderedUnits = plan.boxCosts.quantity > 0 || plan.labelCosts.quantity > 0;
        const crisis = hasOrderedUnits && rng() < 0.10
            ? PURCHASING_CRISES[Math.floor(rng() * PURCHASING_CRISES.length)]
            : null;

        let finalTotalCost = plan.finalOrderTotal;
        let effectiveBoxQty = plan.boxCosts.quantity;
        let effectiveLabelQty = plan.labelCosts.quantity;

        if (crisis) {
            if (crisis.priceMultiplier) {
                finalTotalCost *= crisis.priceMultiplier;
            }
            if (crisis.flatPenalty) {
                finalTotalCost += crisis.flatPenalty;
            }
            if (crisis.quantityMultiplier) {
                effectiveBoxQty = Math.floor(effectiveBoxQty * crisis.quantityMultiplier);
                effectiveLabelQty = Math.floor(effectiveLabelQty * crisis.quantityMultiplier);
            }
        }

        const newPendingOrders = [...(gameState.purchasing.pendingOrders || [])];
        let newBoxesArrivingByTarget = 0;
        let newLabelsArrivingByTarget = 0;

        if (effectiveBoxQty > 0 && plan.boxCosts.supplier) {
            const arrivalTurn = currentTurn + plan.boxCosts.supplier.leadTime;
            if (arrivalTurn <= targetTurn) newBoxesArrivingByTarget += effectiveBoxQty;
            newPendingOrders.push({
                arrivalTurn,
                boxes: effectiveBoxQty,
                labels: 0,
                supplierName: plan.boxCosts.supplier.name,
                orderedTurn: currentTurn
            });
        }

        if (effectiveLabelQty > 0 && plan.labelCosts.supplier) {
            const arrivalTurn = currentTurn + plan.labelCosts.supplier.leadTime;
            if (arrivalTurn <= targetTurn) newLabelsArrivingByTarget += effectiveLabelQty;
            newPendingOrders.push({
                arrivalTurn,
                boxes: 0,
                labels: effectiveLabelQty,
                supplierName: plan.labelCosts.supplier.name,
                orderedTurn: currentTurn
            });
        }

        const arrivedOrders = gameState.purchasing.arrivedThisTurn || [];

        let newActiveConstruction = gameState.purchasing.activeConstruction
            ? { ...gameState.purchasing.activeConstruction }
            : null;
        if (plan.validUpgradeKey) {
            const upgConfig = PURCHASING_CONFIG.warehouseUpgrades[plan.validUpgradeKey];
            newActiveConstruction = {
                type: plan.validUpgradeKey,
                arrivalTurn: currentTurn + upgConfig.constructionTurns
            };
        }

        const startBoxes = gameState.inventory.boxes;
        const startLabels = gameState.inventory.labels;
        const boxesAvailableByTarget = startBoxes + plan.coverage.pendingBoxesByTarget + newBoxesArrivingByTarget;
        const labelsAvailableByTarget = startLabels + plan.coverage.pendingLabelsByTarget + newLabelsArrivingByTarget;

        const endingBoxes = Math.max(0, boxesAvailableByTarget - desiredProduction);
        const endingLabels = Math.max(0, labelsAvailableByTarget - desiredProduction);
        const boxShortage = Math.max(0, desiredProduction - boxesAvailableByTarget);
        const labelShortage = Math.max(0, desiredProduction - labelsAvailableByTarget);

        const grandTotal = finalTotalCost + plan.warehouseUpgradeCost + plan.storage.totalStorageCost;

        const results = {
            orders: {
                boxes: {
                    supplierId: plan.boxCosts.supplier ? String(plan.boxCosts.supplier.id) : '',
                    supplierName: plan.boxCosts.supplier ? plan.boxCosts.supplier.name : null,
                    quantity: effectiveBoxQty,
                    cost: plan.boxCosts.final
                },
                labels: {
                    supplierId: plan.labelCosts.supplier ? String(plan.labelCosts.supplier.id) : '',
                    supplierName: plan.labelCosts.supplier ? plan.labelCosts.supplier.name : null,
                    quantity: effectiveLabelQty,
                    cost: plan.labelCosts.final
                }
            },
            financials: {
                rawTotal: plan.rawTotal,
                discount: plan.bundleDiscount,
                finalTotal: finalTotalCost,
                warehouseUpgradeCost: plan.warehouseUpgradeCost,
                holdingCost: plan.storage.holdingCost,
                overflowPenalty: plan.storage.overflowPenalty,
                totalStorageCost: plan.storage.totalStorageCost,
                grandTotal
            },
            projections: {
                targetTurn,
                desiredProduction,
                boxesAvailableByTarget,
                labelsAvailableByTarget,
                endingBoxes,
                endingLabels,
                boxShortage,
                labelShortage,
                totalInventory: plan.storage.totalInventory,
                warehouseCapacity: plan.storage.warehouseCapacity,
                overCapacity: plan.storage.overCapacity
            },
            arrivedOrders,
            pendingOrders: newPendingOrders,
            crisis
        };

        const newHistory = [
            ...gameState.purchasing.history,
            {
                turn: currentTurn,
                results: {
                    ...results,
                    costs: { total: grandTotal },
                    effectiveQuantity: effectiveBoxQty + effectiveLabelQty,
                    orderQuantity: plan.boxCosts.quantity + plan.labelCosts.quantity
                }
            }
        ];

        const newCrisisLog = crisis
            ? [...gameState.crisisLog, { turn: currentTurn, role: 'Purchasing', crisis }]
            : [...gameState.crisisLog];

        const newState = {
            ...gameState,
            purchasing: {
                ...gameState.purchasing,
                history: newHistory,
                totalCost: gameState.purchasing.totalCost + grandTotal,
                pendingOrders: newPendingOrders,
                warehouseCapacity: gameState.purchasing.warehouseCapacity,
                holdingCostBox: gameState.purchasing.holdingCostBox || PURCHASING_CONFIG.holdingCostBox,
                holdingCostLabel: gameState.purchasing.holdingCostLabel || PURCHASING_CONFIG.holdingCostLabel,
                totalHoldingCost: gameState.purchasing.totalHoldingCost + plan.storage.totalStorageCost,
                activeConstruction: newActiveConstruction,
                currentTurn
            },
            completedModules: { ...gameState.completedModules, purchasing: true },
            crisisLog: newCrisisLog
        };

        return { newState, results };
    }

    function applyLogisticsDecision(gameState, decision) {
        const {
            fleet: fleetPlan,
            transportCost,
            totalDelivered,
            efficiency,
            truckPurchaseCost,
            newOwnedFleet
        } = decision;
        const safeFleetPlan = fleetPlan || [];
        const routeDistance = safeFleetPlan.reduce((sum, truck) => sum + (truck.distance || 0), 0);
        const customerCount = new Set(safeFleetPlan.flatMap((truck) => truck.route || [])).size;

        const totalLogisticsDiscount = LogisticsRouter.getActiveLogisticsDiscount(gameState);
        const eventCostMultiplier = LogisticsRouter.getActiveLogisticsEventMultiplier(gameState);
        const adjustedRouteCost = Math.round((transportCost || 0) * (1 - totalLogisticsDiscount) * eventCostMultiplier);
        const adjustedCost = adjustedRouteCost + (truckPurchaseCost || 0);

        const newLogisticsHistory = [
            ...gameState.logistics.history,
            {
                turn: gameState.currentTurn,
                transportCost: adjustedCost,
                totalDelivered: totalDelivered || 0,
                efficiency: efficiency || 0,
                truckCount: safeFleetPlan.length,
                routeDistance,
                customerCount
            }
        ];

        const results = {
            transportCost: adjustedCost,
            routeCostBeforeDiscount: Math.round(transportCost || 0),
            discountApplied: totalLogisticsDiscount,
            truckPurchaseCost: truckPurchaseCost || 0,
            totalDelivered: totalDelivered || 0,
            fleet: safeFleetPlan,
            efficiency: efficiency || 0,
            routeDistance,
            customerCount
        };

        const newState = {
            ...gameState,
            completedModules: { ...gameState.completedModules, logistics: true },
            logistics: {
                history: newLogisticsHistory,
                totalCost: gameState.logistics.totalCost + adjustedCost,
                ownedFleet: newOwnedFleet || gameState.logistics.ownedFleet
            }
        };

        return { newState, results };
    }

    function resolveRound(gs, decisions, context) {
        const ctx = context || {};
        const turn = gs.currentTurn;
        const sd = (decisions && decisions.sales) || {};
        const pd = (decisions && decisions.production) || {};
        const pu = (decisions && decisions.purchasing) || {};
        const lg = (decisions && decisions.logistics) || {};
        const classCode = ctx.classCode || gs.classCode || null;
        const demandScenarioSeed = ctx.demandScenarioSeed || gs.demandScenarioSeed || classCode || null;

        // Hidden market resolution — reuses pre-realized Round T market demand when available
        // so Logistics city orders match real customer demand (closing the over-forecasting exploit).
        const strategicChoices = gs.currentStrategicChoices
            || (gs.salesData && gs.salesData.strategicDecisions)
            || createNeutralStrategicChoices();
        const forecast = gs.currentDemandForecast || gs.systemRequirement;
        const forecastMethod = gs.currentForecastMethod || 'sample_forecast';
        const activeEvent = typeof getActiveMarketEvent === 'function' ? getActiveMarketEvent(gs, turn) : null;

        let demandScenario;
        if (gs.activeRoundDemandScenario && gs.activeRoundDemandScenario.round === turn) {
            demandScenario = gs.activeRoundDemandScenario;
        } else {
            const demandHistory = gs.salesData.demandHistory;
            const trendForecast = calculateTrendForecast(demandHistory);
            const expectedDemand = trendForecast * (1 + SALES_CONFIG.marketGrowthRate);
            const demandMultiplier = getDemandMultiplier(strategicChoices);
            const investmentEffects = getActiveInvestmentEffects(gs);
            const variabilityReduction = (investmentEffects && investmentEffects.demandVariabilityReduction) || 0;
            const effectiveVariability = Math.max(0.05, SALES_CONFIG.demandVariability - variabilityReduction);
            const eventDemandMultiplier = (activeEvent && activeEvent.effects && activeEvent.effects.demandMultiplier) || 1;
            demandScenario = resolveDemandScenario({
                classCode,
                demandScenarioSeed,
                round: turn,
                expectedDemand,
                effectiveVariability,
                demandMultiplier,
                eventDemandMultiplier
            });
        }
        const actualDemand = demandScenario.actualDemand;

        // Sales realization
        const availableFinishedProducts = gs.inventory.finishedProducts;
        const logisticsDelivered = lg.totalDelivered !== undefined ? lg.totalDelivered : 0;
        const unitsSold = Math.min(actualDemand, availableFinishedProducts, logisticsDelivered);
        const lostSales = Math.max(0, actualDemand - unitsSold);

        const priceMultiplier = getPriceMultiplier(strategicChoices);
        const eventPriceBonus = (activeEvent && activeEvent.effects && activeEvent.effects.priceBonusPerUnit) || 0;
        const unitPrice = SALES_CONFIG.basePrice * priceMultiplier + eventPriceBonus;
        const revenue = Math.round(unitsSold * unitPrice);

        const forecastError = Math.abs(actualDemand - forecast);
        const forecastAccuracy = calculateForecastAccuracy(forecast, actualDemand);
        const forecastVarianceFee = calculateForecastVarianceFee(forecast, actualDemand);
        const strategicCosts = getTotalStrategicCost(strategicChoices);

        // Financial closing
        const productionCost = Math.round(pd.costs ? pd.costs.total : 0);
        const purchasingCost = Math.round(pu.financials ? pu.financials.grandTotal : 0);
        const logisticsCost = Math.round(lg.transportCost || 0);
        const holdingCostPurch = pu.financials ? (pu.financials.holdingCost || 0) : 0;
        const overflowPenalty = pu.financials ? (pu.financials.overflowPenalty || 0) : 0;
        const fixedOverhead = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.fixedOverheadPerRound) || 0;

        // End-of-campaign inventory salvage credit (prevents horizon gaming on final rounds)
        const totalTurns = typeof getGameTotalTurns === 'function' ? getGameTotalTurns(gs) : (gs.totalTurns || 12);
        const isFinalRound = turn >= totalTurns;
        const endingFinishedAfterSales = Math.max(0, gs.inventory.finishedProducts - unitsSold);
        const salvageRates = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.salvageRates) || {
            box: 4.5,
            label: 2.25,
            finishedProduct: 18
        };
        const salvageValue = isFinalRound
            ? Math.round(
                (gs.inventory.boxes || 0) * salvageRates.box +
                (gs.inventory.labels || 0) * salvageRates.label +
                endingFinishedAfterSales * salvageRates.finishedProduct
            )
            : 0;

        const lostSalesPenalty = lostSales * (LOGISTICS_CONFIG.lostSalesPenalty || 10);
        const totalCosts =
            productionCost +
            purchasingCost +
            logisticsCost +
            strategicCosts +
            fixedOverhead +
            forecastVarianceFee +
            lostSalesPenalty;
        const roundProfitLoss = revenue + salvageValue - totalCosts;

        const newRevenueHistory = [
            ...gs.financials.revenueHistory,
            { turn, sales: revenue, salvage: salvageValue, total: revenue + salvageValue }
        ];

        const newCostHistory = [
            ...gs.financials.costHistory,
            {
                turn,
                production: productionCost,
                purchasing: purchasingCost,
                logistics: logisticsCost,
                sales: strategicCosts,
                strategic: strategicCosts,
                fixedOverhead,
                forecastVarianceFee,
                lostSalesPenalty,
                total: totalCosts
            }
        ];

        const newNetWorth = calculateNetWorth({
            ...gs.financials,
            revenueHistory: newRevenueHistory,
            costHistory: newCostHistory
        });
        const previousNetWorth = gs.financials.netWorth;
        const netWorthDelta = newNetWorth - previousNetWorth;

        const newNetWorthHistory = [
            ...gs.financials.netWorthHistory,
            { turn, netWorth: newNetWorth }
        ];

        // Structured alerts (icon keys resolved by UI layer, no raw emojis)
        const alerts = [];
        if (activeEvent) {
            alerts.push({ type: 'info', iconKey: 'compass', title: `Market Event: ${activeEvent.title}`, message: activeEvent.summary });
        }
        if (pd.crisis) {
            alerts.push({ type: 'crisis', iconKey: 'zap', title: `Production Crisis: ${pd.crisis.name}`, message: pd.crisis.effect });
        }
        if (pu.crisis) {
            alerts.push({ type: 'crisis', iconKey: 'zap', title: `Purchasing Crisis: ${pu.crisis.name}`, message: pu.crisis.effect });
        }
        if (lostSales > 0) {
            const penaltyMsg = lostSalesPenalty > 0 ? ` Penalty: ₺${lostSalesPenalty.toLocaleString()} applied.` : '';
            alerts.push({ type: 'warning', iconKey: 'alert', title: 'Lost Sales', message: `${lostSales.toLocaleString()} units could not be fulfilled.${penaltyMsg}` });
        }
        if (forecastVarianceFee > 0) {
            alerts.push({ type: 'info', iconKey: 'trendingUp', title: 'Forecast Planning Variance', message: `Forecast differed from actual demand by ${forecastError.toLocaleString()} units (₺${forecastVarianceFee.toLocaleString()} rescheduling overhead beyond 5% tolerance).` });
        }
        if (pu.projections && (pu.projections.boxShortage > 0 || pu.projections.labelShortage > 0)) {
            alerts.push({ type: 'warning', iconKey: 'box', title: 'Material Shortage', message: `Boxes: ${pu.projections.boxShortage || 0}, Labels: ${pu.projections.labelShortage || 0} units short.` });
        }
        if (overflowPenalty > 0) {
            alerts.push({ type: 'warning', iconKey: 'warehouse', title: 'Overflow Penalty', message: `Warehouse overflow penalty of ₺${overflowPenalty.toLocaleString()} applied.` });
        }
        if (pd.effectiveMPS !== undefined && pd.effectiveMPS < pd.mpsQuantity) {
            alerts.push({ type: 'info', iconKey: 'factory', title: 'Material Constraint', message: `Production capped at ${pd.effectiveMPS.toLocaleString()} units (planned ${pd.mpsQuantity.toLocaleString()}).` });
        }

        const results = {
            turn,
            sales: {
                forecast,
                forecastMethod,
                nextForecast: sd.forecast || gs.nextDemandForecast || null,
                actualDemand,
                unitsSold,
                lostSales,
                forecastError,
                forecastAccuracy,
                revenue,
                strategicChoices,
                strategicCosts,
                demandScenario
            },
            production: {
                targetTurn: pd.targetTurn || turn,
                mpsQuantity: pd.mpsQuantity || 0,
                effectiveMPS: pd.effectiveMPS || 0,
                materialCap: pd.materialCap || 0,
                actualProduction: pd.actualProduction || 0,
                scrap: pd.scrap || 0,
                efficiency: pd.efficiency || 0,
                nextGoal: pd.nextGoal || null,
                totalCost: productionCost,
                crisis: pd.crisis || null
            },
            purchasing: {
                orders: pu.orders || { boxes: { quantity: 0 }, labels: { quantity: 0 } },
                targetTurn: pu.projections ? pu.projections.targetTurn : null,
                desiredProduction: pu.projections ? pu.projections.desiredProduction : null,
                endingBoxes: pu.projections ? pu.projections.endingBoxes : gs.inventory.boxes,
                endingLabels: pu.projections ? pu.projections.endingLabels : gs.inventory.labels,
                boxShortage: pu.projections ? pu.projections.boxShortage : 0,
                labelShortage: pu.projections ? pu.projections.labelShortage : 0,
                arrivedOrders: pu.arrivedOrders || [],
                pendingOrders: pu.pendingOrders || gs.purchasing.pendingOrders,
                totalCost: purchasingCost,
                crisis: pu.crisis || null
            },
            logistics: {
                routeDistance: lg.routeDistance || 0,
                transportCost: logisticsCost,
                efficiency: lg.efficiency !== undefined ? lg.efficiency : 0,
                customerCount: lg.customerCount || 0
            },
            financials: {
                revenue,
                salvageValue,
                productionCost,
                purchasingCost,
                logisticsCost,
                strategicCost: strategicCosts,
                fixedOverhead,
                forecastVarianceFee,
                lostSalesPenalty,
                holdingCost: holdingCostPurch + (pd.costs ? pd.costs.holding : 0),
                rawMaterialHolding: holdingCostPurch,
                finishedGoodsHolding: pd.costs ? pd.costs.holding : 0,
                overflowPenalty,
                totalCosts,
                roundProfitLoss,
                netWorth: newNetWorth,
                netWorthDelta
            },
            activeEvent,
            alerts
        };

        const newInventory = {
            ...gs.inventory,
            finishedProducts: Math.max(0, gs.inventory.finishedProducts - unitsSold)
        };

        const updatedSalesData = {
            ...gs.salesData,
            forecastHistory: [
                ...gs.salesData.forecastHistory,
                { turn, forecast, forecastMethod, actualDemand, unitsSold, accuracy: forecastAccuracy, revenue }
            ],
            demandHistory: [
                ...gs.salesData.demandHistory,
                { turn, demand: actualDemand }
            ].slice(-10),
            actualDemand,
            unitsSold,
            forecastAccuracy,
            revenue,
            currentForecast: forecast,
            strategicDecisions: strategicChoices,
            totalRevenue: gs.salesData.totalRevenue + revenue
        };

        const newGameState = {
            ...gs,
            classCode,
            demandScenarioSeed,
            demandScenarioHistory: [
                ...(gs.demandScenarioHistory || []),
                demandScenario
            ].slice(-10),
            inventory: newInventory,
            salesData: updatedSalesData,
            financials: {
                ...gs.financials,
                netWorth: newNetWorth,
                revenueHistory: newRevenueHistory,
                costHistory: newCostHistory,
                netWorthHistory: newNetWorthHistory
            }
        };

        return { newGameState, results };
    }

    function advanceToNextRound(currentState, context) {
        const nextTurn = currentState.currentTurn + 1;
        const nextPurchasingState = { ...currentState.purchasing, currentTurn: nextTurn };

        const newlyArrived = [];
        const stillPending = [];
        let boxesArrived = 0;
        let labelsArrived = 0;

        for (const order of nextPurchasingState.pendingOrders || []) {
            if (order.arrivalTurn <= nextTurn) {
                boxesArrived += order.boxes || 0;
                labelsArrived += order.labels || 0;
                newlyArrived.push(order);
            } else {
                stillPending.push(order);
            }
        }

        const nextInventoryState = {
            ...currentState.inventory,
            boxes: currentState.inventory.boxes + boxesArrived,
            labels: currentState.inventory.labels + labelsArrived
        };

        nextPurchasingState.pendingOrders = stillPending;
        nextPurchasingState.arrivedThisTurn = newlyArrived;

        if (nextPurchasingState.activeConstruction && nextPurchasingState.activeConstruction.arrivalTurn <= nextTurn) {
            const upgConfig = PURCHASING_CONFIG.warehouseUpgrades[nextPurchasingState.activeConstruction.type];
            if (upgConfig) {
                nextPurchasingState.warehouseCapacity = Math.round(nextPurchasingState.warehouseCapacity * (1 + upgConfig.capacityBoost));
                nextPurchasingState.holdingCostBox = Math.round((nextPurchasingState.holdingCostBox || PURCHASING_CONFIG.holdingCostBox) * (1 - upgConfig.holdingCostReduction) * 100) / 100;
                nextPurchasingState.holdingCostLabel = Math.round((nextPurchasingState.holdingCostLabel || PURCHASING_CONFIG.holdingCostLabel) * (1 - upgConfig.holdingCostReduction) * 100) / 100;
                nextPurchasingState.upgradeCount = (nextPurchasingState.upgradeCount || 0) + 1;
            }
            nextPurchasingState.activeConstruction = null;
        }

        const nextInvestment = { ...currentState.investment };
        if (nextInvestment.activeInvestment && nextInvestment.activeInvestment.endTurn <= nextTurn) {
            nextInvestment.history = [...nextInvestment.history, nextInvestment.activeInvestment];
            nextInvestment.activeInvestment = null;
        }

        const preRollState = {
            ...currentState,
            inventory: nextInventoryState,
            purchasing: nextPurchasingState,
            investment: nextInvestment,
            completedModules: { sales: false, production: false, purchasing: false, logistics: false },
            logistics: { ...currentState.logistics }
        };

        const rolledState = rollPlanningTargetsForward(preRollState, context || {});
        // Execute Round T+1's locked factory shift immediately on arrival so Logistics has final
        // finished-goods inventory at t=0 and can operate in parallel with Sales -> Production -> Purchasing.
        const shiftRng = rolledState.demandScenarioSeed
            ? createSeededRandom(`${rolledState.demandScenarioSeed}:prod-shift:${nextTurn}`)
            : Math.random;
        return executeScheduledProductionRun(rolledState, shiftRng);
    }

    function applyInvestmentVoteAndAdvance(gameState, chosenInvestment, context) {
        let updatedCostHistory = gameState.financials.costHistory.map((c) => ({ ...c }));
        let newNetWorth = gameState.financials.netWorth;
        let newNetWorthHistory = gameState.financials.netWorthHistory.map((n) => ({ ...n }));

        if (chosenInvestment) {
            const investmentCost = chosenInvestment.cost;
            const existingIndex = updatedCostHistory.findIndex((c) => c.turn === gameState.currentTurn);
            if (existingIndex !== -1) {
                const existing = updatedCostHistory[existingIndex];
                updatedCostHistory[existingIndex] = {
                    ...existing,
                    strategic: (existing.strategic || 0) + investmentCost,
                    total: existing.total + investmentCost
                };
            } else {
                updatedCostHistory.push({
                    turn: gameState.currentTurn,
                    production: 0,
                    purchasing: 0,
                    logistics: 0,
                    sales: 0,
                    strategic: investmentCost,
                    lostSalesPenalty: 0,
                    total: investmentCost
                });
            }

            newNetWorth = calculateNetWorth({ ...gameState.financials, costHistory: updatedCostHistory });
            newNetWorthHistory = [
                ...newNetWorthHistory.filter((n) => n.turn !== gameState.currentTurn),
                { turn: gameState.currentTurn, netWorth: newNetWorth }
            ];
        }

        const investmentHistory = [...gameState.investment.history];
        if (gameState.investment.activeInvestment) {
            investmentHistory.push(gameState.investment.activeInvestment);
        }

        const nextTurn = gameState.currentTurn + 1;
        const normalizedInvestment = chosenInvestment
            ? {
                ...chosenInvestment,
                startTurn: nextTurn,
                endTurn: nextTurn + (chosenInvestment.duration || GameConfig.investment.votingInterval || 4)
            }
            : null;

        const stateWithVote = {
            ...gameState,
            investment: {
                activeInvestment: normalizedInvestment,
                history: investmentHistory,
                lastVoteTurn: gameState.currentTurn
            },
            financials: {
                ...gameState.financials,
                netWorth: newNetWorth,
                costHistory: updatedCostHistory,
                netWorthHistory: newNetWorthHistory
            }
        };

        // Advance cleanly to nextTurn so the current round is never double-resolved
        return advanceToNextRound(stateWithVote, context);
    }

    // Tally 4-player multiplayer investment votes (majority wins; deterministic tiebreak)
    function resolveTeamInvestmentVote(votesByRole, gameState, seedKey) {
        const counts = {};
        Object.values(votesByRole || {}).forEach((choiceId) => {
            const key = choiceId || 'skip';
            counts[key] = (counts[key] || 0) + 1;
        });

        const entries = Object.entries(counts);
        if (entries.length === 0) return null;

        const maxVotes = Math.max(...entries.map(([, c]) => c));
        const leaders = entries.filter(([, c]) => c === maxVotes).map(([id]) => id).sort();

        let winningId = leaders[0];
        if (leaders.length > 1) {
            const rng = createSeededRandom(`${seedKey || 'team'}:vote:${gameState.currentTurn}`);
            winningId = leaders[Math.floor(rng() * leaders.length)];
        }

        if (winningId === 'skip') return null;
        const option = INVESTMENT_OPTIONS.find((o) => o.id === winningId);
        if (!option) return null;
        if (gameState.financials.netWorth < option.cost) return null;

        const nextStart = gameState.currentTurn + 1;
        return {
            id: option.id,
            name: option.name,
            iconKey: option.iconKey,
            cost: option.cost,
            duration: option.duration,
            startTurn: nextStart,
            endTurn: nextStart + option.duration,
            effects: option.effects
        };
    }

    return {
        applySalesDecision,
        executeScheduledProductionRun,
        applyProductionDecision,
        applyPurchasingDecision,
        applyLogisticsDecision,
        resolveRound,
        advanceToNextRound,
        applyInvestmentVoteAndAdvance,
        resolveTeamInvestmentVote
    };
})();
