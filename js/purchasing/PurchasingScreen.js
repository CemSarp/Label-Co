// Purchasing Management Screen
// Uses PurchasingCalculator as the single source of truth for pricing,
// Supplier Partnership investment benefits, EOQ advisor, and coverage.

function PurchasingScreen({ gameState, isSubmitting, draftModeReason, onSubmitDecision, onBackToHome }) {
    const [boxOrder, setBoxOrder] = useState({ supplierId: '', quantity: '' });
    const [labelOrder, setLabelOrder] = useState({ supplierId: '', quantity: '' });
    const [showEoqFormula, setShowEoqFormula] = useState(false);
    const [showShipments, setShowShipments] = useState(false);
    const [showOrderHistory, setShowOrderHistory] = useState(false);
    const [warehouseUpgrade, setWarehouseUpgrade] = useState(null);

    const plan = PurchasingCalculator.evaluateOrderPlan(
        gameState,
        boxOrder,
        labelOrder,
        warehouseUpgrade
    );

    const {
        suppliers,
        currentTurn,
        targetTurn,
        requirement,
        boxCosts,
        labelCosts,
        boxArrivalTurn,
        labelArrivalTurn,
        rawTotal,
        bundleDiscount,
        finalOrderTotal,
        warehouseUpgradeCost,
        storage,
        grandTotal,
        coverage,
        advice,
        validation
    } = plan;

    const { boxes: boxInventory, labels: labelInventory, finishedProducts } = gameState.inventory;
    const arrivingThisTurn = gameState.purchasing.arrivedThisTurn || [];
    const futureOrders = gameState.purchasing.pendingOrders || [];
    const activeConstruction = gameState.purchasing.activeConstruction;
    const salesForecast = gameState.nextDemandForecast || gameState.currentDemandForecast || gameState.systemRequirement || 0;
    const partnershipActive = suppliers.some((s) => s.discountApplied);
    const advisorEnabled = isAdvisorEnabled(gameState);
    const activeEvent = getActiveMarketEvent(gameState);
    const upcomingEvent = getUpcomingMarketEvent(gameState);
    const totalTurns = getGameTotalTurns(gameState);

    const handleSubmitOrders = () => {
        if (!validation.isValid || !validation.hasAnyOrder || isSubmitting || draftModeReason) return;
        onSubmitDecision({
            orders: {
                boxes: {
                    supplierId: boxOrder.supplierId,
                    quantity: boxCosts.quantity,
                    cost: boxCosts.final,
                    supplier: boxCosts.supplier
                },
                labels: {
                    supplierId: labelOrder.supplierId,
                    quantity: labelCosts.quantity,
                    cost: labelCosts.final,
                    supplier: labelCosts.supplier
                }
            },
            financials: {
                rawTotal,
                discount: bundleDiscount,
                finalTotal: finalOrderTotal
            },
            targetTurn,
            desiredProduction: requirement,
            warehouseUpgrade: warehouseUpgrade || undefined
        });
    };

    // Dedicated skip handler: always submits zero box & label orders cleanly
    const handleSkipOrders = () => {
        if (isSubmitting || draftModeReason) return;
        onSubmitDecision({
            orders: {
                boxes: { supplierId: '', quantity: 0, cost: 0, supplier: null },
                labels: { supplierId: '', quantity: 0, cost: 0, supplier: null }
            },
            financials: {
                rawTotal: 0,
                discount: 0,
                finalTotal: 0
            },
            targetTurn,
            desiredProduction: requirement,
            warehouseUpgrade: warehouseUpgrade || undefined
        });
    };

    const applyAdvisorRecommendation = (material) => {
        const rec = material === 'boxes' ? advice.boxes : advice.labels;
        if (!rec || rec.Q <= 0 || !rec.supplier) return;
        const payload = { supplierId: String(rec.supplier.id), quantity: String(rec.Q) };
        if (material === 'boxes') setBoxOrder(payload);
        else setLabelOrder(payload);
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <ModuleHeader
                title="Purchasing & Procurement"
                iconKey="shoppingCart"
                accentColor="#265C9B"
                currentTurn={currentTurn}
                totalTurns={totalTurns}
                subtitle={`Source boxes and labels to support Round ${targetTurn} production (${requirement.toLocaleString()} units)`}
                onBack={onBackToHome}
            />

            {draftModeReason && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#EAF1FA] border border-[#265C9B]/25 flex items-center gap-2.5 text-sm text-[#1B426E]">
                    <Icon name="edit" size={16} className="shrink-0" />
                    <span>
                        <strong>Draft mode — {draftModeReason}.</strong> You can compare suppliers and prepare quantities now; submit unlocks automatically once Production locks the Round {targetTurn} MPS.
                    </span>
                </div>
            )}

            {(activeEvent && (activeEvent.effects.materialPriceMultiplier || activeEvent.effects.leadTimePenalty)) && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 flex items-center gap-2.5 text-sm text-[#8F241D]">
                    <Icon name="alert" size={16} className="shrink-0" />
                    <span>
                        <strong>Active Event — {activeEvent.title}:</strong> {activeEvent.summary} Supplier table below reflects live rates.
                    </span>
                </div>
            )}
            {(upcomingEvent && (upcomingEvent.effects.materialPriceMultiplier || upcomingEvent.effects.leadTimePenalty)) && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/30 flex items-center gap-2.5 text-sm text-[#7A4406]">
                    <Icon name="compass" size={16} className="shrink-0" />
                    <span>
                        <strong>Next Round Bulletin (R{upcomingEvent.round}) — {upcomingEvent.title}:</strong> {upcomingEvent.actionHint}
                    </span>
                </div>
            )}

            {partnershipActive && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#E8F5EE] border border-[#1E7E4E]/25 flex items-center gap-2.5 text-sm text-[#145836]">
                    <Icon name="handshake" size={17} />
                    <span>
                        <strong>Supplier Partnership active:</strong> 15% material price reduction and −1 round lead time (min 1) are applied to all supplier rates below.
                    </span>
                </div>
            )}

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-enter">
                {/* Left Column: Targets, Inventory, EOQ Advisor */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5 space-y-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Production material target
                        </h2>
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-3.5 rounded-xl bg-[#EAF1FA] border border-[#265C9B]/20">
                                <p className="text-xs text-[#265C9B]">Round {targetTurn} MPS</p>
                                <p className="font-mono text-2xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {requirement.toLocaleString()}
                                </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Sales forecast</p>
                                <p className="font-mono text-2xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {salesForecast.toLocaleString()}
                                </p>
                            </div>
                        </div>
                        <p className="text-xs text-[#7A746A] leading-relaxed">
                            Orders arriving after Round {targetTurn} supply later rounds and do not cover this round's target.
                        </p>
                    </div>

                    <div className="surface-card rounded-2xl p-5">
                        <h2 className="font-display text-base font-medium text-[#1C1B18] mb-3">
                            Current stock
                        </h2>
                        <dl className="divide-y divide-[#1C1B18]/10 text-sm">
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A]">Boxes on hand</dt>
                                <dd className="font-mono font-medium tabular-nums">{boxInventory.toLocaleString()} units</dd>
                            </div>
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A]">Labels on hand</dt>
                                <dd className="font-mono font-medium tabular-nums">{labelInventory.toLocaleString()} units</dd>
                            </div>
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A]">Finished goods</dt>
                                <dd className="font-mono font-medium text-[#1E7E4E] tabular-nums">{finishedProducts.toLocaleString()} units</dd>
                            </div>
                        </dl>
                    </div>

                    {/* EOQ Purchasing Advisor */}
                    {advisorEnabled ? (
                        <div className="surface-card rounded-2xl p-5 space-y-3.5">
                            <div className="flex items-center justify-between">
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                    EOQ purchasing advisor
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setShowEoqFormula(!showEoqFormula)}
                                    className="text-xs font-medium text-[#C84B24] hover:underline"
                                >
                                    {showEoqFormula ? 'Hide model' : 'How it calculates'}
                                </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="p-3.5 rounded-xl bg-[#F4F1EA] flex flex-col justify-between">
                                    <div>
                                        <p className="text-xs text-[#7A746A]">Boxes</p>
                                        {advice.boxes.Q > 0 ? (
                                            <>
                                                <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                                    {advice.boxes.Q.toLocaleString()}
                                                </p>
                                                <p className="text-xs text-[#57524A] mt-0.5">{advice.boxes.supplier.name}</p>
                                                <p className="font-mono text-[11px] text-[#7A746A]">
                                                    Arrives R{currentTurn + advice.boxes.supplier.leadTime}
                                                </p>
                                                {advice.boxes.Q + boxInventory > storage.warehouseCapacity && (
                                                    <p className="text-[11px] text-[#C23B32] font-medium mt-1">Exceeds warehouse</p>
                                                )}
                                            </>
                                        ) : (
                                            <p className="text-sm font-medium text-[#1E7E4E] mt-1">Stock sufficient</p>
                                        )}
                                    </div>
                                    {advice.boxes.Q > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => applyAdvisorRecommendation('boxes')}
                                            className="mt-2.5 w-full py-1.5 rounded-lg bg-[#1C1B18] text-white text-xs font-medium hover:bg-[#33312C] transition-colors"
                                        >
                                            Apply
                                        </button>
                                    )}
                                </div>

                                <div className="p-3.5 rounded-xl bg-[#F4F1EA] flex flex-col justify-between">
                                    <div>
                                        <p className="text-xs text-[#7A746A]">Labels</p>
                                        {advice.labels.Q > 0 ? (
                                            <>
                                                <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                                    {advice.labels.Q.toLocaleString()}
                                                </p>
                                                <p className="text-xs text-[#57524A] mt-0.5">{advice.labels.supplier.name}</p>
                                                <p className="font-mono text-[11px] text-[#7A746A]">
                                                    Arrives R{currentTurn + advice.labels.supplier.leadTime}
                                                </p>
                                                {advice.labels.Q + labelInventory > storage.warehouseCapacity && (
                                                    <p className="text-[11px] text-[#C23B32] font-medium mt-1">Exceeds warehouse</p>
                                                )}
                                            </>
                                        ) : (
                                            <p className="text-sm font-medium text-[#1E7E4E] mt-1">Stock sufficient</p>
                                        )}
                                    </div>
                                    {advice.labels.Q > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => applyAdvisorRecommendation('labels')}
                                            className="mt-2.5 w-full py-1.5 rounded-lg bg-[#1C1B18] text-white text-xs font-medium hover:bg-[#33312C] transition-colors"
                                        >
                                            Apply
                                        </button>
                                    )}
                                </div>
                            </div>

                            {showEoqFormula && (
                                <div className="p-3.5 rounded-xl bg-[#F4F1EA] text-xs text-[#57524A] space-y-1.5 leading-relaxed">
                                    <p>
                                        Balances setup fee (₺{PURCHASING_CONFIG.orderingCost.toLocaleString()}), holding cost, quantity discounts, and stockout penalties across lead times.
                                    </p>
                                    <p>
                                        Warehouse capacity is evaluated separately — verify the warehouse meter before placing bulk orders.
                                    </p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="surface-card rounded-2xl p-5">
                            <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-[#FDF3E3] text-[#7A4406]">Challenge mode</span>
                            <h2 className="font-display text-base font-medium text-[#1C1B18] mt-2">EOQ advisor disabled</h2>
                            <p className="text-xs text-[#57524A] mt-1 leading-relaxed">
                                Calculate batch sizes manually using setup fee (₺{PURCHASING_CONFIG.orderingCost.toLocaleString()}), holding costs, and supplier lead times.
                            </p>
                        </div>
                    )}

                    {/* Shipments Drawer */}
                    <div className="surface-card rounded-2xl p-5">
                        <button
                            type="button"
                            onClick={() => setShowShipments(!showShipments)}
                            className="w-full flex items-center justify-between text-left"
                        >
                            <div>
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">Shipments</h2>
                                <p className="text-xs text-[#7A746A]">
                                    {arrivingThisTurn.length} arrived · {futureOrders.length} in transit
                                </p>
                            </div>
                            <Icon name="chevronDown" size={16} className={`text-[#7A746A] transition-transform duration-150 ${showShipments ? 'rotate-180' : ''}`} />
                        </button>

                        {showShipments && (
                            <div className="mt-4 space-y-3 border-t border-[#1C1B18]/10 pt-3">
                                {arrivingThisTurn.length > 0 && (
                                    <div className="space-y-1.5">
                                        <p className="text-xs font-medium text-[#1E7E4E]">Arrived this round</p>
                                        {arrivingThisTurn.map((o, i) => (
                                            <div key={i} className="p-2.5 rounded-lg bg-[#E8F5EE] text-xs flex justify-between">
                                                <span className="font-medium text-[#1C1B18]">{o.supplierName}</span>
                                                <span className="font-mono text-[#1E7E4E] tabular-nums">
                                                    {o.boxes > 0 ? `${o.boxes} box` : `${o.labels} lbl`}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {futureOrders.length > 0 ? (
                                    <div className="space-y-1.5">
                                        <p className="text-xs font-medium text-[#B4690E]">In transit</p>
                                        {futureOrders.map((o, i) => (
                                            <div key={i} className="p-2.5 rounded-lg bg-[#FDF3E3] text-xs flex justify-between">
                                                <span>
                                                    <strong className="text-[#1C1B18]">{o.supplierName}</strong> · {o.boxes > 0 ? `${o.boxes} box` : `${o.labels} lbl`}
                                                </span>
                                                <span className="font-mono text-[#B4690E]">R{o.arrivalTurn}</span>
                                            </div>
                                        ))}
                                    </div>
                                ) : arrivingThisTurn.length === 0 ? (
                                    <p className="text-xs text-[#7A746A]">No active shipments</p>
                                ) : null}
                            </div>
                        )}
                    </div>

                    <RoleInfoPanel role="Purchasing" title="How Purchasing works">
                        <p>
                            Purchasing orders boxes and labels for Production's saved target. Lead times determine when stock enters the warehouse: a 1-round lead time arrives at the start of Round {targetTurn}.
                        </p>
                        <p className="mt-2">
                            Ordering both boxes and labels from the same supplier in the same round earns a 10% bundle discount off the combined order cost.
                        </p>
                    </RoleInfoPanel>
                </div>

                {/* Middle Column: Order Form, Coverage & Submit */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5 space-y-5">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Place purchase orders
                        </h2>

                        {/* Boxes Order */}
                        <div className="p-4 rounded-xl bg-[#F4F1EA] space-y-2.5">
                            <div className="flex items-center justify-between">
                                <label htmlFor="box-supplier" className="text-sm font-medium text-[#1C1B18]">Boxes</label>
                                {boxArrivalTurn && (
                                    <span className={`font-mono text-xs ${boxArrivalTurn > targetTurn ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}`}>
                                        Arrives R{boxArrivalTurn}
                                    </span>
                                )}
                            </div>
                            <select
                                id="box-supplier"
                                value={boxOrder.supplierId}
                                onChange={(e) => setBoxOrder({ ...boxOrder, supplierId: e.target.value })}
                                className="w-full rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/15 px-3 py-2 text-sm text-[#1C1B18]"
                            >
                                <option value="">Select supplier</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} — ₺{s.prices.boxes}/unit · {formatRoundDuration(s.leadTime)}
                                    </option>
                                ))}
                            </select>
                            <input
                                type="number"
                                value={boxOrder.quantity}
                                onChange={(e) => setBoxOrder({ ...boxOrder, quantity: e.target.value })}
                                className="w-full rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/15 px-3 py-2 font-mono text-sm tabular-nums text-[#1C1B18]"
                                placeholder="Box quantity"
                                min="0"
                            />
                            {boxArrivalTurn && boxArrivalTurn > targetTurn && (
                                <p className="text-xs text-[#C23B32]">
                                    Arrives after Round {targetTurn} production runs
                                </p>
                            )}
                        </div>

                        {/* Labels Order */}
                        <div className="p-4 rounded-xl bg-[#F4F1EA] space-y-2.5">
                            <div className="flex items-center justify-between">
                                <label htmlFor="label-supplier" className="text-sm font-medium text-[#1C1B18]">Labels</label>
                                {labelArrivalTurn && (
                                    <span className={`font-mono text-xs ${labelArrivalTurn > targetTurn ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}`}>
                                        Arrives R{labelArrivalTurn}
                                    </span>
                                )}
                            </div>
                            <select
                                id="label-supplier"
                                value={labelOrder.supplierId}
                                onChange={(e) => setLabelOrder({ ...labelOrder, supplierId: e.target.value })}
                                className="w-full rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/15 px-3 py-2 text-sm text-[#1C1B18]"
                            >
                                <option value="">Select supplier</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} — ₺{s.prices.labels}/unit · {formatRoundDuration(s.leadTime)}
                                    </option>
                                ))}
                            </select>
                            <input
                                type="number"
                                value={labelOrder.quantity}
                                onChange={(e) => setLabelOrder({ ...labelOrder, quantity: e.target.value })}
                                className="w-full rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/15 px-3 py-2 font-mono text-sm tabular-nums text-[#1C1B18]"
                                placeholder="Label quantity"
                                min="0"
                            />
                            {labelArrivalTurn && labelArrivalTurn > targetTurn && (
                                <p className="text-xs text-[#C23B32]">
                                    Arrives after Round {targetTurn} production runs
                                </p>
                            )}
                        </div>

                        {/* Coverage Preview */}
                        <div className="p-4 rounded-xl bg-[#EAF1FA] border border-[#265C9B]/20 space-y-2.5">
                            <p className="text-xs font-medium text-[#265C9B]">
                                Round {targetTurn} coverage preview
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="p-2.5 rounded-lg bg-[#FDFBF7]">
                                    <p className="text-[11px] text-[#7A746A]">Boxes ready</p>
                                    <p className={`font-mono text-base font-medium tabular-nums ${coverage.boxShortageByTarget > 0 ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}`}>
                                        {coverage.boxesAvailableByTarget.toLocaleString()} / {requirement.toLocaleString()}
                                    </p>
                                </div>
                                <div className="p-2.5 rounded-lg bg-[#FDFBF7]">
                                    <p className="text-[11px] text-[#7A746A]">Labels ready</p>
                                    <p className={`font-mono text-base font-medium tabular-nums ${coverage.labelShortageByTarget > 0 ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}`}>
                                        {coverage.labelsAvailableByTarget.toLocaleString()} / {requirement.toLocaleString()}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Cost Breakdown */}
                        <dl className="divide-y divide-[#1C1B18]/10 text-xs">
                            {boxCosts.base > 0 && (
                                <div className="py-1.5 flex justify-between">
                                    <dt className="text-[#57524A]">Boxes + setup (₺{boxCosts.setupFee.toLocaleString()})</dt>
                                    <dd className="font-mono tabular-nums text-[#1C1B18]">₺{Math.round(boxCosts.final).toLocaleString()}</dd>
                                </div>
                            )}
                            {labelCosts.base > 0 && (
                                <div className="py-1.5 flex justify-between">
                                    <dt className="text-[#57524A]">Labels + setup (₺{labelCosts.setupFee.toLocaleString()})</dt>
                                    <dd className="font-mono tabular-nums text-[#1C1B18]">₺{Math.round(labelCosts.final).toLocaleString()}</dd>
                                </div>
                            )}
                            {bundleDiscount > 0 && (
                                <div className="py-1.5 flex justify-between text-[#1E7E4E]">
                                    <dt>Same-supplier bundle (10%)</dt>
                                    <dd className="font-mono font-medium tabular-nums">-₺{Math.round(bundleDiscount).toLocaleString()}</dd>
                                </div>
                            )}
                            {warehouseUpgradeCost > 0 && (
                                <div className="py-1.5 flex justify-between">
                                    <dt className="text-[#57524A]">Warehouse upgrade</dt>
                                    <dd className="font-mono tabular-nums">₺{warehouseUpgradeCost.toLocaleString()}</dd>
                                </div>
                            )}
                            <div className="py-1.5 flex justify-between text-[#7A746A]">
                                <dt>Raw holding ({boxInventory} box, {labelInventory} lbl)</dt>
                                <dd className="font-mono tabular-nums">₺{storage.holdingCost.toLocaleString()}</dd>
                            </div>
                            {storage.overCapacity > 0 && (
                                <div className="py-1.5 flex justify-between text-[#C23B32]">
                                    <dt>Overflow penalty ({storage.overCapacity} units)</dt>
                                    <dd className="font-mono font-medium tabular-nums">₺{storage.overflowPenalty.toLocaleString()}</dd>
                                </div>
                            )}
                            <div className="pt-2.5 flex justify-between text-sm font-medium text-[#1C1B18]">
                                <dt>Total round outlay</dt>
                                <dd className="font-mono text-base tabular-nums">₺{Math.round(grandTotal).toLocaleString()}</dd>
                            </div>
                        </dl>

                        <div className="space-y-2.5 pt-1">
                            <button
                                type="button"
                                onClick={handleSubmitOrders}
                                disabled={!validation.isValid || !validation.hasAnyOrder || Boolean(isSubmitting) || Boolean(draftModeReason)}
                                className={`w-full py-3.5 px-5 rounded-xl font-medium text-base inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ${
                                    validation.isValid && validation.hasAnyOrder && !isSubmitting && !draftModeReason
                                        ? 'bg-[#C84B24] hover:bg-[#A93D1B] text-white active:scale-[0.98]'
                                        : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                                }`}
                            >
                                <span>
                                    {draftModeReason
                                        ? 'Waiting for Production MPS...'
                                        : isSubmitting
                                            ? 'Submitting purchase orders...'
                                            : !validation.isValid
                                                ? 'Select supplier for entered quantity'
                                                : validation.hasAnyOrder
                                                    ? 'Confirm purchase orders'
                                                    : 'Enter quantities to order'}
                                </span>
                                {validation.isValid && validation.hasAnyOrder && !isSubmitting && !draftModeReason && <Icon name="arrowRight" size={17} />}
                            </button>

                            <button
                                type="button"
                                onClick={handleSkipOrders}
                                disabled={Boolean(isSubmitting) || Boolean(draftModeReason)}
                                className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-[background-color,transform] duration-150 ${
                                    isSubmitting || draftModeReason
                                        ? 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                                        : 'bg-[#EBE5D9] text-[#1C1B18] hover:bg-[#DFD7C8] active:scale-[0.98]'
                                }`}
                            >
                                {draftModeReason ? 'Waiting for Production...' : isSubmitting ? 'Submitting...' : 'Skip — place no material orders this round'}
                            </button>
                        </div>
                    </div>

                    {gameState.purchasing.history.length > 0 && (
                        <div className="surface-card rounded-2xl p-5">
                            <button
                                type="button"
                                onClick={() => setShowOrderHistory(!showOrderHistory)}
                                className="w-full flex items-center justify-between text-left"
                            >
                                <span className="font-display text-sm font-medium text-[#1C1B18]">
                                    Order history ({gameState.purchasing.history.length})
                                </span>
                                <Icon name="chevronDown" size={16} className={`text-[#7A746A] transition-transform duration-150 ${showOrderHistory ? 'rotate-180' : ''}`} />
                            </button>
                            {showOrderHistory && (
                                <div className="mt-3 space-y-2 max-h-56 overflow-y-auto pt-3 border-t border-[#1C1B18]/10">
                                    {gameState.purchasing.history.map((h, i) => (
                                        <div key={i} className="p-2.5 rounded-lg bg-[#F4F1EA] text-xs flex justify-between">
                                            <div>
                                                <span className="font-mono font-medium text-[#1C1B18]">Round {h.turn}</span>
                                                <span className="text-[#7A746A] ml-2">
                                                    {h.results.orders.boxes.quantity} box · {h.results.orders.labels.quantity} lbl
                                                </span>
                                            </div>
                                            <span className="font-mono tabular-nums text-[#1C1B18]">
                                                ₺{Math.round(h.results.costs ? h.results.costs.total : h.results.financials.finalTotal).toLocaleString()}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Right Column: Supplier Matrix & Warehouse Upgrades */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5">
                        <h2 className="font-display text-base font-medium text-[#1C1B18] mb-3">
                            Supplier directory
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead>
                                    <tr className="border-b border-[#1C1B18]/10 text-[#7A746A]">
                                        <th className="py-2 pr-2 font-medium">Supplier</th>
                                        <th className="py-2 px-2 font-medium text-right">Box</th>
                                        <th className="py-2 px-2 font-medium text-right">Label</th>
                                        <th className="py-2 pl-2 font-medium text-right">Lead</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1C1B18]/10">
                                    {suppliers.map((s) => (
                                        <tr key={s.id}>
                                            <td className="py-2.5 pr-2">
                                                <p className="font-medium text-[#1C1B18]">{s.name}</p>
                                                <p className="text-[11px] text-[#7A746A]">
                                                    {s.discountTiers.filter((t) => t.discount > 0).length > 0
                                                        ? s.discountTiers
                                                            .filter((t) => t.discount > 0)
                                                            .map((t) => `${t.minQuantity}+ (-${t.discount * 100}%)`)
                                                            .join(', ')
                                                        : 'No volume tier'}
                                                </p>
                                            </td>
                                            <td className="py-2.5 px-2 text-right font-mono tabular-nums">₺{s.prices.boxes}</td>
                                            <td className="py-2.5 px-2 text-right font-mono tabular-nums">₺{s.prices.labels}</td>
                                            <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                                                <span className={s.leadTime === 1 ? 'text-[#1E7E4E] font-medium' : s.leadTime === 2 ? 'text-[#B4690E]' : 'text-[#C23B32]'}>
                                                    R+{s.leadTime}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <p className="text-xs text-[#7A746A] mt-3 leading-relaxed">
                            Order both materials from the same supplier for an extra 10% bundle discount.
                        </p>
                    </div>

                    {/* Warehouse Card */}
                    <div className="surface-card rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="font-display text-base font-medium text-[#1C1B18]">Warehouse</h2>
                            <span className={`font-mono text-xs tabular-nums ${storage.overCapacity > 0 ? 'text-[#C23B32] font-medium' : 'text-[#57524A]'}`}>
                                {storage.totalInventory.toLocaleString()} / {storage.warehouseCapacity.toLocaleString()}
                            </span>
                        </div>

                        <div className="w-full h-2 rounded-full bg-[#EBE5D9] overflow-hidden">
                            <div
                                className={`h-full rounded-full ${storage.overCapacity > 0 ? 'bg-[#C23B32]' : 'bg-[#265C9B]'}`}
                                style={{ width: `${Math.min(100, (storage.totalInventory / Math.max(1, storage.warehouseCapacity)) * 100)}%` }}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs text-[#57524A]">
                            <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                                <span className="text-[#7A746A] block">Box holding</span>
                                <span className="font-mono font-medium text-[#1C1B18]">₺{storage.boxHoldingRate}/unit</span>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#F4F1EA]">
                                <span className="text-[#7A746A] block">Label holding</span>
                                <span className="font-mono font-medium text-[#1C1B18]">₺{storage.labelHoldingRate}/unit</span>
                            </div>
                        </div>

                        {!activeConstruction ? (
                            <div className="space-y-2">
                                <p className="text-xs font-medium text-[#57524A]">Permanent warehouse upgrades</p>
                                {Object.entries(PURCHASING_CONFIG.warehouseUpgrades).map(([key, cfg]) => {
                                    const selected = warehouseUpgrade === key;
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setWarehouseUpgrade(selected ? null : key)}
                                            className={`w-full p-3.5 rounded-xl border text-left transition-colors ${
                                                selected
                                                    ? 'border-[#265C9B] bg-[#EAF1FA] ring-1 ring-[#265C9B]'
                                                    : 'border-[#1C1B18]/10 bg-[#FDFBF7] hover:border-[#1C1B18]/30'
                                            }`}
                                        >
                                            <div className="flex justify-between items-start gap-2">
                                                <div>
                                                    <p className="text-sm font-medium text-[#1C1B18]">{cfg.name}</p>
                                                    <p className="text-xs text-[#57524A] mt-0.5">
                                                        +{cfg.capacityBoost * 100}% space · −{cfg.holdingCostReduction * 100}% holding · {formatRoundDuration(cfg.constructionTurns)} build
                                                    </p>
                                                </div>
                                                <span className="font-mono text-xs font-medium text-[#1C1B18] tabular-nums shrink-0">
                                                    ₺{cfg.cost.toLocaleString()}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="p-3.5 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/20 text-xs text-[#7A4406]">
                                <p className="font-medium text-[#1C1B18]">
                                    {PURCHASING_CONFIG.warehouseUpgrades[activeConstruction.type].name} under construction
                                </p>
                                <p className="mt-0.5 font-mono">
                                    Completes at Round {activeConstruction.arrivalTurn} ({formatRoundDuration(Math.max(1, activeConstruction.arrivalTurn - currentTurn))} remaining)
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
