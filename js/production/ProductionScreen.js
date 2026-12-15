// Production MRP Screen
function ProductionScreen({ gameState, isSubmitting, draftModeReason, onSubmitDecision, onBackToHome }) {
    const [mpsQuantity, setMpsQuantity] = useState('');
    const [capacityInvestment, setCapacityInvestment] = useState(0);

    const systemRequirement = gameState.currentDemandForecast || gameState.systemRequirement;
    const nextDemandForecast = gameState.nextDemandForecast;
    const totalTurns = getGameTotalTurns(gameState);
    const nextRound = gameState.currentTurn + 1;
    const currentGoal = (gameState.production && gameState.production.currentGoal)
        ? gameState.production.currentGoal
        : createEmptyProductionGoal(gameState.currentTurn);
    const currentGoalQuantity = currentGoal.mpsQuantity || 0;

    const { boxes, labels, finishedProducts } = gameState.inventory;
    const currentCapacity = gameState.capacity;
    const investmentEffects = getActiveInvestmentEffects(gameState);
    const investmentCapacityBonus = (investmentEffects && investmentEffects.capacityBonus) || 0;
    const currentExecutionCapacity = currentCapacity + investmentCapacityBonus;

    const preExecuted = gameState.production &&
        gameState.production.currentExecution &&
        gameState.production.currentExecution.executedAtRoundStart &&
        gameState.production.currentExecution.targetTurn === gameState.currentTurn
        ? gameState.production.currentExecution
        : null;

    const currentExecutionMPS = preExecuted
        ? preExecuted.effectiveMPS
        : Math.min(currentGoalQuantity, boxes, labels, currentExecutionCapacity);
    const projectedBoxesAfterExecution = preExecuted ? boxes : Math.max(0, boxes - currentExecutionMPS);
    const projectedLabelsAfterExecution = preExecuted ? labels : Math.max(0, labels - currentExecutionMPS);

    const capacityOptions = [
        { value: 0, label: 'Keep current capacity', increase: 0, cost: 0 },
        { value: 1, label: 'Small expansion (+100 units)', increase: 100, cost: 5000 },
        { value: 2, label: 'Medium expansion (+250 units)', increase: 250, cost: 10000 },
        { value: 3, label: 'Large expansion (+500 units)', increase: 500, cost: 18000 }
    ];

    const selectedOption = capacityOptions[capacityInvestment];
    const newCapacity = currentCapacity + selectedOption.increase;
    const futureCapacity = newCapacity + investmentCapacityBonus;

    const hasInput = mpsQuantity !== '';
    const mpsValue = hasInput ? Math.max(0, Math.round(Number(mpsQuantity) || 0)) : 0;

    const mrp = {
        boxesNeeded: Math.max(0, mpsValue - projectedBoxesAfterExecution),
        labelsNeeded: Math.max(0, mpsValue - projectedLabelsAfterExecution)
    };

    const isValid = hasInput && mpsValue >= 0 && mpsValue <= futureCapacity;
    const needsExpansion = mpsValue > currentExecutionCapacity && mpsValue <= futureCapacity;
    const exceedsFutureCapacity = mpsValue > futureCapacity;
    const showProcurementNeed = hasInput && (mrp.boxesNeeded > 0 || mrp.labelsNeeded > 0);

    // Suggested MPS based on next round forecast minus expected remaining finished goods
    const expectedFinishedAfterCurrent = preExecuted
        ? Math.max(0, finishedProducts - systemRequirement)
        : Math.max(0, finishedProducts + currentExecutionMPS - systemRequirement);
    const referenceDemand = nextDemandForecast || systemRequirement;
    const suggestedMPS = Math.min(futureCapacity, Math.max(0, referenceDemand - expectedFinishedAfterCurrent));

    const conversionEstimate = preExecuted ? preExecuted.conversionCost : currentExecutionMPS * GAME_CONFIG.conversionCost;
    const holdingEstimate = preExecuted ? preExecuted.holdingCost : Math.round(finishedProducts * PRODUCTION_CONFIG.holdingCostFinishedProduct);
    const totalEstimate = conversionEstimate + holdingEstimate + selectedOption.cost;

    const handleSubmit = () => {
        if (!isValid || isSubmitting || draftModeReason) return;
        onSubmitDecision({
            mpsQuantity: mpsValue,
            capacityInvestment: selectedOption,
            mrp
        });
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <ModuleHeader
                title="Production & MRP"
                iconKey="factory"
                accentColor="#B86B11"
                currentTurn={gameState.currentTurn}
                totalTurns={totalTurns}
                subtitle={preExecuted
                    ? `Round ${currentGoal.targetTurn} shift complete · Lock Master Production Schedule for Round ${nextRound}`
                    : `Execute saved Round ${currentGoal.targetTurn} run and lock Master Production Schedule for Round ${nextRound}`}
                onBack={onBackToHome}
            />

            {draftModeReason && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#EAF1FA] border border-[#265C9B]/25 flex items-center gap-2.5 text-sm text-[#1B426E]">
                    <Icon name="edit" size={16} className="shrink-0" />
                    <span>
                        <strong>Draft mode — {draftModeReason}.</strong> You can explore metrics and draft your Round {nextRound} MPS now; submit unlocks automatically once Sales submits.
                    </span>
                </div>
            )}

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-enter">
                {/* Left Column: Current Execution & Stock */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                {preExecuted ? 'Shift executed at round start' : 'Executing this round'}
                            </h2>
                            <span className={`stamp-badge text-xs px-2 py-0.5 rounded-md ${preExecuted ? 'bg-[#E8F5EE] text-[#1E7E4E]' : 'bg-[#EBE5D9] text-[#57524A]'}`}>
                                {preExecuted ? 'Complete' : 'Automatic'}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Saved goal (R{currentGoal.targetTurn})</p>
                                <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {currentGoalQuantity.toLocaleString()}
                                </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Effective run</p>
                                <p className={`font-mono text-xl font-medium tabular-nums mt-0.5 ${currentExecutionMPS < currentGoalQuantity ? 'text-[#B4690E]' : 'text-[#1E7E4E]'}`}>
                                    {currentExecutionMPS.toLocaleString()}
                                </p>
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between text-xs text-[#57524A] mb-1.5">
                                <span>Plant execution capacity</span>
                                <span className="font-mono font-medium text-[#1C1B18] tabular-nums">
                                    {currentExecutionCapacity.toLocaleString()} units
                                    {investmentCapacityBonus > 0 ? ` (+${investmentCapacityBonus} bonus)` : ''}
                                </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-[#EBE5D9] overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-[#B86B11] transition-[width] duration-200"
                                    style={{ width: `${Math.min(100, (currentExecutionMPS / Math.max(1, currentExecutionCapacity)) * 100)}%` }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="surface-card rounded-2xl p-5 space-y-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Plant inventory
                        </h2>
                        <dl className="divide-y divide-[#1C1B18]/10 text-sm">
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A] flex items-center gap-2">
                                    <Icon name="box" size={15} className="text-[#B86B11]" /> Raw boxes
                                </dt>
                                <dd className="font-mono font-medium tabular-nums">{boxes.toLocaleString()} units</dd>
                            </div>
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A] flex items-center gap-2">
                                    <Icon name="tag" size={15} className="text-[#265C9B]" /> Raw labels
                                </dt>
                                <dd className="font-mono font-medium tabular-nums">{labels.toLocaleString()} units</dd>
                            </div>
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A] flex items-center gap-2">
                                    <Icon name="checkCircle" size={15} className="text-[#1E7E4E]" /> Finished goods
                                </dt>
                                <dd className="font-mono font-medium text-[#1E7E4E] tabular-nums">{finishedProducts.toLocaleString()} units</dd>
                            </div>
                        </dl>

                        {currentExecutionMPS > 0 && (
                            <p className="text-xs text-[#57524A] p-3 rounded-lg bg-[#F4F1EA]">
                                After Round {currentGoal.targetTurn} runs, projected raw stock is <span className="font-mono font-medium text-[#1C1B18]">{projectedBoxesAfterExecution.toLocaleString()}</span> boxes and <span className="font-mono font-medium text-[#1C1B18]">{projectedLabelsAfterExecution.toLocaleString()}</span> labels.
                            </p>
                        )}

                        <div className="flex justify-between text-xs text-[#7A746A] pt-1">
                            <span>Finished goods holding rate</span>
                            <span className="font-mono tabular-nums">₺{PRODUCTION_CONFIG.holdingCostFinishedProduct.toFixed(2)} / unit / round</span>
                        </div>
                    </div>

                    <RoleInfoPanel role="Production" title="How Production works">
                        <p>
                            Production runs on a one-round lag. The saved goal from last round executes automatically when you submit, using available boxes, labels, and capacity.
                        </p>
                        <p className="mt-2">
                            The quantity you enter here becomes the Round {nextRound} production goal. Purchasing reads this exact target to order raw materials.
                        </p>
                    </RoleInfoPanel>
                </div>

                {/* Middle Column: MPS Input & Capacity Investment */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5 space-y-4">
                        <div>
                            <label htmlFor="mps-input" className="font-display text-base font-medium text-[#1C1B18] block">
                                Production Goal for Round {nextRound}
                            </label>
                            <p className="text-xs text-[#7A746A] mt-0.5">
                                Max next-round capacity: <span className="font-mono">{futureCapacity.toLocaleString()}</span> units (enter 0 to pause production)
                            </p>
                        </div>

                        <div className="flex gap-2">
                            <input
                                id="mps-input"
                                type="number"
                                value={mpsQuantity}
                                onChange={(e) => setMpsQuantity(e.target.value)}
                                className="flex-1 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-4 py-3 font-mono text-xl font-medium text-[#1C1B18] tabular-nums focus:bg-[#FDFBF7]"
                                placeholder={String(suggestedMPS)}
                                min="0"
                                max={futureCapacity}
                            />
                            <button
                                type="button"
                                onClick={() => setMpsQuantity(String(suggestedMPS))}
                                className="px-3.5 py-2 rounded-xl bg-[#EBE5D9] text-[#1C1B18] text-xs font-medium hover:bg-[#DFD7C8] shrink-0"
                            >
                                Match need ({suggestedMPS})
                            </button>
                        </div>

                        {hasInput && (
                            <div className="space-y-2">
                                <div className="flex justify-between text-xs text-[#57524A]">
                                    <span>Capacity utilization</span>
                                    <span className={`font-mono font-medium tabular-nums ${exceedsFutureCapacity ? 'text-[#C23B32]' : 'text-[#1C1B18]'}`}>
                                        {mpsValue.toLocaleString()} / {futureCapacity.toLocaleString()} ({((mpsValue / Math.max(1, futureCapacity)) * 100).toFixed(0)}%)
                                    </span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-[#EBE5D9] overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-[width] duration-150 ${exceedsFutureCapacity ? 'bg-[#C23B32]' : 'bg-[#1E7E4E]'}`}
                                        style={{ width: `${Math.min(100, (mpsValue / Math.max(1, futureCapacity)) * 100)}%` }}
                                    />
                                </div>

                                {exceedsFutureCapacity && (
                                    <p className="text-xs text-[#C23B32] font-medium">
                                        Exceeds available capacity. Select a larger capacity expansion below or reduce MPS.
                                    </p>
                                )}
                                {needsExpansion && (
                                    <p className="text-xs text-[#1E7E4E] font-medium">
                                        Covered by your selected capacity expansion (+{selectedOption.increase} units).
                                    </p>
                                )}
                            </div>
                        )}

                        {showProcurementNeed && (
                            <div className="p-3.5 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/20 text-xs text-[#7A4406]">
                                <p className="font-medium text-[#1C1B18] mb-0.5">MRP net material request for Purchasing</p>
                                <p className="font-mono tabular-nums">
                                    Boxes needed: {mrp.boxesNeeded.toLocaleString()} · Labels needed: {mrp.labelsNeeded.toLocaleString()}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="surface-card rounded-2xl p-5">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Permanent capacity expansion
                        </h2>
                        <p className="text-xs text-[#7A746A] mt-0.5 mb-3.5">
                            One-time factory upgrade applied permanently from Round {nextRound} onward
                        </p>

                        <div className="space-y-2">
                            {capacityOptions.map((option) => {
                                const selected = capacityInvestment === option.value;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => setCapacityInvestment(option.value)}
                                        className={`w-full px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                                            selected
                                                ? 'border-[#B86B11] bg-[#FDF7EC] ring-1 ring-[#B86B11]'
                                                : 'border-[#1C1B18]/10 bg-[#FDFBF7] hover:border-[#1C1B18]/30'
                                        }`}
                                    >
                                        <span className="text-sm font-medium text-[#1C1B18]">{option.label}</span>
                                        <span className="font-mono text-sm font-medium text-[#57524A] tabular-nums">
                                            ₺{option.cost.toLocaleString()}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {capacityInvestment > 0 && (
                            <p className="text-xs font-mono text-[#B86B11] mt-3 tabular-nums">
                                Base capacity: {currentCapacity.toLocaleString()} → {newCapacity.toLocaleString()} units
                            </p>
                        )}
                    </div>
                </div>

                {/* Right Column: Planning Targets, Cost Preview & Submit */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5 space-y-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Demand signals
                        </h2>
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Current Round Forecast</p>
                                <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {systemRequirement.toLocaleString()}
                                </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#EEF7F5] border border-[#1F7A6B]/20">
                                <p className="text-xs text-[#1F7A6B]">Round {nextRound} forecast</p>
                                <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {nextDemandForecast ? nextDemandForecast.toLocaleString() : 'Pending'}
                                </p>
                            </div>
                        </div>
                        <p className="text-xs text-[#7A746A] leading-relaxed">
                            Purchasing will source raw materials specifically for the Round {nextRound} MPS you submit here.
                        </p>
                    </div>

                    <div className="surface-card rounded-2xl p-5 space-y-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Round {gameState.currentTurn} cost estimate
                        </h2>
                        <dl className="divide-y divide-[#1C1B18]/10 text-sm">
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A]">Conversion ({currentExecutionMPS.toLocaleString()} × ₺{GAME_CONFIG.conversionCost})</dt>
                                <dd className="font-mono tabular-nums">₺{conversionEstimate.toLocaleString()}</dd>
                            </div>
                            <div className="py-2 flex justify-between">
                                <dt className="text-[#57524A]">Finished goods holding</dt>
                                <dd className="font-mono tabular-nums">₺{holdingEstimate.toLocaleString()}</dd>
                            </div>
                            {selectedOption.cost > 0 && (
                                <div className="py-2 flex justify-between">
                                    <dt className="text-[#57524A]">Capacity expansion</dt>
                                    <dd className="font-mono tabular-nums">₺{selectedOption.cost.toLocaleString()}</dd>
                                </div>
                            )}
                            <div className="pt-3 flex justify-between font-medium">
                                <dt className="text-[#1C1B18]">Estimated total</dt>
                                <dd className="font-mono text-lg text-[#1C1B18] tabular-nums">₺{totalEstimate.toLocaleString()}</dd>
                            </div>
                        </dl>
                    </div>

                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={!isValid || Boolean(isSubmitting) || Boolean(draftModeReason)}
                        className={`w-full py-3.5 px-5 rounded-xl font-medium text-base inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ${
                            isValid && !isSubmitting && !draftModeReason
                                ? 'bg-[#C84B24] hover:bg-[#A93D1B] text-white active:scale-[0.98]'
                                : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                        }`}
                    >
                        <span>
                            {draftModeReason
                                ? 'Waiting for Sales forecast...'
                                : isSubmitting
                                    ? 'Submitting production plan...'
                                    : isValid
                                        ? `Confirm Round ${nextRound} production plan`
                                        : 'Enter valid MPS quantity'}
                        </span>
                        {isValid && !isSubmitting && !draftModeReason && <Icon name="arrowRight" size={17} />}
                    </button>
                </div>
            </div>
        </div>
    );
}
