// Home Screen — Operations Command Board
function HomeScreen({
    onStartTurn,
    currentTurn,
    totalTurns,
    onGoToLogistics,
    onGoToSales,
    onGoToPurchasing,
    completedModules,
    onAdvanceTurn,
    isResolvingRound,
    onSyncNow,
    onExit,
    gameState,
    gameMode,
    sessionInfo,
    sessionData
}) {
    const isMultiplayer = gameMode === 'multi' && sessionInfo;
    const myRole = isMultiplayer ? sessionInfo.role : null;

    const isSalesDone = isMultiplayer ? Boolean(sessionData && sessionData.submissions && sessionData.submissions.sales) : Boolean(completedModules && completedModules.sales);
    const isProductionDone = isMultiplayer ? Boolean(sessionData && sessionData.submissions && sessionData.submissions.production) : Boolean(completedModules && completedModules.production);
    const isPurchasingDone = isMultiplayer ? Boolean(sessionData && sessionData.submissions && sessionData.submissions.purchasing) : Boolean(completedModules && completedModules.purchasing);
    const isLogisticsDone = isMultiplayer ? Boolean(sessionData && sessionData.submissions && sessionData.submissions.logistics) : Boolean(completedModules && completedModules.logistics);
    const allDone = isSalesDone && isProductionDone && isPurchasingDone && isLogisticsDone;

    // Two-Track Parallelism:
    //   Fulfillment Track (Round T): Logistics runs immediately at t=0
    //   S&OP Planning Track (Round T+1): Sales -> Production -> Purchasing
    // Waiting roles (Production / Purchasing) can still open their desk in Draft Mode.
    const canAccessSales = !isMultiplayer || myRole === 'sales';
    const canAccessProduction = !isMultiplayer || myRole === 'production';
    const canAccessPurchasing = !isMultiplayer || myRole === 'purchasing';
    const canAccessLogistics = !isMultiplayer || myRole === 'logistics';
    const isProductionDraft = Boolean(isMultiplayer && myRole === 'production' && !isSalesDone);
    const isPurchasingDraft = Boolean(isMultiplayer && myRole === 'purchasing' && !isProductionDone);
    const shiftExecution = gameState && gameState.production && gameState.production.currentExecution;
    const showShiftSummary = Boolean(
        shiftExecution &&
        shiftExecution.executedAtRoundStart &&
        shiftExecution.targetTurn === currentTurn &&
        shiftExecution.mpsQuantity > 0
    );

    const getPlayerForRole = (role) => {
        if (!isMultiplayer || !sessionData || !sessionData.players) return null;
        return sessionData.players[role];
    };

    const netWorth = gameState && gameState.financials ? gameState.financials.netWorth : 100000;
    const netDelta = netWorth - 100000;
    const activeInv = gameState && gameState.investment ? gameState.investment.activeInvestment : null;
    const currentForecast = (gameState && (gameState.currentDemandForecast || gameState.systemRequirement)) || 1800;
    const nextForecast = gameState && gameState.nextDemandForecast;
    const savedCurrentGoal = (gameState && gameState.production && gameState.production.currentGoal && gameState.production.currentGoal.mpsQuantity) || 0;
    const savedNextGoal = (gameState && gameState.productionMRP && gameState.productionMRP.mpsQuantity) || 0;
    const boxes = (gameState && gameState.inventory && gameState.inventory.boxes) || 0;
    const labels = (gameState && gameState.inventory && gameState.inventory.labels) || 0;
    const finished = (gameState && gameState.inventory && gameState.inventory.finishedProducts) || 0;
    const activeCityDemand = Object.values((gameState && gameState.activeDemands) || {}).reduce((sum, d) => sum + d, 0);
    const completedCount = [isSalesDone, isProductionDone, isPurchasingDone, isLogisticsDone].filter(Boolean).length;

    const activeEvent = getActiveMarketEvent(gameState);
    const upcomingEvent = getUpcomingMarketEvent(gameState);
    const challengeMode = !isAdvisorEnabled(gameState);

    const nextVoteTurn = (() => {
        for (let t = currentTurn; t < totalTurns; t++) {
            if (isInvestmentVoteTurn(t, totalTurns)) return t;
        }
        return null;
    })();

    const stations = [
        {
            id: 'sales',
            step: '01',
            title: 'Sales & Forecasting',
            subtitle: `Forecast Round ${currentTurn + 1} demand and choose next round's market strategy`,
            icon: 'trendingUp',
            accent: '#1F7A6B',
            done: isSalesDone,
            canAccess: canAccessSales,
            waitingLabel: null,
            actionLabel: 'Open forecasting desk',
            onClick: onGoToSales,
            handoffLabel: nextForecast ? `Round ${currentTurn + 1} forecast` : `Locked Round ${currentTurn} forecast`,
            handoffValue: `${(nextForecast || currentForecast).toLocaleString()} units`
        },
        {
            id: 'production',
            step: '02',
            title: 'Production & MRP',
            subtitle: showShiftSummary
                ? `Round ${currentTurn} shift complete (${shiftExecution.actualProduction.toLocaleString()}u produced) · Plan Round ${currentTurn + 1} MPS`
                : `Plan Round ${currentTurn + 1} Master Production Schedule and plant capacity`,
            icon: 'factory',
            accent: '#B86B11',
            done: isProductionDone,
            canAccess: canAccessProduction,
            isDraft: isProductionDraft,
            waitingLabel: isProductionDraft ? 'Draft (waiting Sales)' : null,
            actionLabel: isProductionDraft ? 'Open draft desk' : 'Open factory floor',
            onClick: onStartTurn,
            handoffLabel: savedNextGoal > 0 ? `Saved Round ${currentTurn + 1} MPS` : 'Plant capacity',
            handoffValue: savedNextGoal > 0 ? `${savedNextGoal.toLocaleString()} units` : `${(gameState ? gameState.capacity : 1400).toLocaleString()} units`
        },
        {
            id: 'purchasing',
            step: '03',
            title: 'Purchasing & EOQ',
            subtitle: `Source boxes and labels for Round ${currentTurn + 1} production target`,
            icon: 'shoppingCart',
            accent: '#265C9B',
            done: isPurchasingDone,
            canAccess: canAccessPurchasing,
            isDraft: isPurchasingDraft,
            waitingLabel: isPurchasingDraft ? 'Draft (waiting Production)' : null,
            actionLabel: isPurchasingDraft ? 'Open draft desk' : 'Open procurement desk',
            onClick: onGoToPurchasing,
            handoffLabel: 'Raw materials in warehouse',
            handoffValue: `${boxes.toLocaleString()} box · ${labels.toLocaleString()} lbl`
        },
        {
            id: 'logistics',
            step: '04',
            title: 'Logistics & Dispatch',
            subtitle: `Fulfillment track (active immediately) · Deliver Round ${currentTurn} city orders (${activeCityDemand.toLocaleString()} units)`,
            icon: 'truck',
            accent: '#C84B24',
            done: isLogisticsDone,
            canAccess: canAccessLogistics,
            isDraft: false,
            waitingLabel: null,
            actionLabel: 'Open dispatch map',
            onClick: onGoToLogistics,
            handoffLabel: 'Ready finished goods',
            handoffValue: `${finished.toLocaleString()} units`
        }
    ];

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-6xl mx-auto space-y-5 animate-enter">
                {/* Top Command Bar */}
                <header className="surface-card rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <BrandMark size={32} />
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="font-display text-xl font-medium text-[#1C1B18] tracking-tight leading-tight">
                                    Label &amp; Co. Operations Board
                                </h1>
                                {challengeMode && (
                                    <span className="stamp-badge text-[11px] px-2 py-0.5 rounded-md bg-[#FDF3E3] text-[#7A4406] border border-[#B4690E]/20">
                                        Challenge mode
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-[#7A746A]">
                                {isMultiplayer ? `Multiplayer room ${sessionInfo.roomCode}` : 'Solo campaign'} · Fixed overhead ₺{(GAME_CONFIG.fixedOverheadPerRound || 0).toLocaleString()}/round
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 flex-wrap">
                        <div className="text-right">
                            <p className="text-xs text-[#7A746A]">Company net worth</p>
                            <div className="flex items-baseline gap-2 justify-end">
                                <span className={`font-mono text-xl font-medium tabular-nums ${netWorth >= 100000 ? 'text-[#1E7E4E]' : 'text-[#C23B32]'}`}>
                                    ₺{netWorth.toLocaleString()}
                                </span>
                                <span className="font-mono text-xs text-[#7A746A] tabular-nums">
                                    {netDelta >= 0 ? '+' : ''}₺{netDelta.toLocaleString()}
                                </span>
                            </div>
                        </div>

                        <div className="h-8 w-px bg-[#1C1B18]/10 hidden sm:block"></div>

                        {onSyncNow && (
                            <button
                                type="button"
                                onClick={onSyncNow}
                                title="Sync latest room state from server"
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F4F1EA] border border-[#1C1B18]/10 text-[#57524A] hover:text-[#1C1B18] text-xs font-medium transition-colors"
                            >
                                <Icon name="refresh" size={14} />
                                <span>Sync</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={onExit}
                            className="px-4 py-2 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-sm font-medium hover:bg-[#FCEAE8] hover:text-[#C23B32] active:scale-[0.98] transition-[background-color,color,transform] duration-150"
                        >
                            Exit game
                        </button>
                    </div>
                </header>

                {/* Market Bulletin — Active or Foreshadowed Next-Round Event */}
                {(activeEvent || upcomingEvent) && (
                    <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {activeEvent && (
                            <div className="px-5 py-4 rounded-2xl bg-[#1C1B18] text-[#F4F1EA] flex items-start gap-3.5 md:col-span-2">
                                <div className="w-9 h-9 rounded-xl bg-[#C84B24] text-white flex items-center justify-center shrink-0 mt-0.5">
                                    <Icon name="compass" size={17} />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-[#C84B24] text-white">
                                            Active in Round {currentTurn}
                                        </span>
                                        <h2 className="font-display text-sm font-medium text-white">{activeEvent.title}</h2>
                                    </div>
                                    <p className="text-xs text-[#D8D1C4] mt-1">{activeEvent.summary}</p>
                                </div>
                            </div>
                        )}
                        {upcomingEvent && (
                            <div className="px-5 py-4 rounded-2xl bg-[#FDF3E3] border border-[#B4690E]/30 flex items-start gap-3.5 md:col-span-2">
                                <div className="w-9 h-9 rounded-xl bg-[#B4690E] text-white flex items-center justify-center shrink-0 mt-0.5">
                                    <Icon name="alert" size={17} />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-[#B4690E]/15 text-[#7A4406]">
                                            Market bulletin · Next round (R{upcomingEvent.round})
                                        </span>
                                        <h2 className="font-display text-sm font-medium text-[#1C1B18]">{upcomingEvent.title}</h2>
                                    </div>
                                    <p className="text-xs text-[#57524A] mt-1">
                                        {upcomingEvent.summary} <span className="font-medium text-[#7A4406]">{upcomingEvent.actionHint}</span>
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {/* Round-Start Factory Shift Ticket (Two-Track Parallelism) */}
                {showShiftSummary && (
                    <section className={`px-5 py-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                        shiftExecution.crisis
                            ? 'bg-[#FCEAE8] border-[#C23B32]/30 text-[#8F241D]'
                            : 'bg-[#E8F5EE] border-[#1E7E4E]/25 text-[#145836]'
                    }`}>
                        <div className="flex items-start gap-3">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${
                                shiftExecution.crisis ? 'bg-[#C23B32]' : 'bg-[#1E7E4E]'
                            }`}>
                                <Icon name={shiftExecution.crisis ? 'zap' : 'factory'} size={17} />
                            </div>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-display text-sm font-medium text-[#1C1B18]">
                                        Round {currentTurn} factory shift complete
                                    </span>
                                    <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-white/70 text-[#1C1B18] tabular-nums">
                                        +{shiftExecution.actualProduction.toLocaleString()} finished units
                                    </span>
                                </div>
                                <p className="text-xs mt-0.5">
                                    Planned {shiftExecution.mpsQuantity.toLocaleString()} → Effective {shiftExecution.effectiveMPS.toLocaleString()} · Scrap {shiftExecution.scrap.toLocaleString()}u
                                    {shiftExecution.crisis ? ` · Crisis: ${shiftExecution.crisis.name} (${shiftExecution.crisis.effect})` : ' · Stock is live for Logistics dispatch now.'}
                                </p>
                            </div>
                        </div>
                    </section>
                )}

                {/* Campaign Round Track & Active Status */}
                <section className="surface-card rounded-2xl p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                        <div className="flex items-center gap-3">
                            <span className="stamp-badge text-sm font-medium px-3 py-1 rounded-lg bg-[#1C1B18] text-[#F4F1EA]">
                                Round {currentTurn} / {totalTurns}
                            </span>
                            <span className="text-sm text-[#57524A]">
                                {completedCount} of 4 department plans submitted
                            </span>
                        </div>

                        {activeInv ? (
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FDF3E3] border border-[#B4690E]/20 text-xs text-[#7A4406]">
                                <Icon name={activeInv.iconKey || 'award'} size={14} className="text-[#B4690E]" />
                                <span className="font-medium">{activeInv.name}</span>
                                <span className="font-mono text-[#9A5B13]">through R{activeInv.endTurn - 1}</span>
                            </div>
                        ) : nextVoteTurn ? (
                            <span className="text-xs font-mono text-[#7A746A]">
                                Next board vote after Round {nextVoteTurn}
                            </span>
                        ) : (
                            <span className="text-xs font-mono text-[#7A746A]">
                                Final stretch
                            </span>
                        )}
                    </div>

                    <div
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${totalTurns}, minmax(0, 1fr))` }}
                        role="progressbar"
                        aria-valuenow={currentTurn}
                        aria-valuemin={1}
                        aria-valuemax={totalTurns}
                    >
                        {Array.from({ length: totalTurns }, (_, idx) => {
                            const roundNum = idx + 1;
                            const isPast = roundNum < currentTurn;
                            const isCurrent = roundNum === currentTurn;
                            const isVoteRound = isInvestmentVoteTurn(roundNum, totalTurns);
                            const hasEvent = Boolean(getActiveMarketEvent(gameState, roundNum));
                            return (
                                <div
                                    key={roundNum}
                                    title={
                                        isVoteRound
                                            ? `Round ${roundNum} (Investment Vote)`
                                            : hasEvent
                                                ? `Round ${roundNum} (Market Event)`
                                                : `Round ${roundNum}`
                                    }
                                    className="flex flex-col items-center gap-1"
                                >
                                    <div
                                        className={`w-full h-2.5 rounded-sm transition-colors ${
                                            isCurrent
                                                ? 'bg-[#C84B24]'
                                                : isPast
                                                    ? 'bg-[#1C1B18]'
                                                    : isVoteRound
                                                        ? 'bg-[#D8CFC0] ring-1 ring-[#B4690E]/50'
                                                        : 'bg-[#EBE5D9]'
                                        }`}
                                    />
                                    <span className={`font-mono text-[10px] tabular-nums ${isCurrent ? 'text-[#C84B24] font-semibold' : 'text-[#7A746A]'}`}>
                                        {roundNum}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Live Supply Chain Handoff Strip */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Active customer orders</p>
                        <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                            {activeCityDemand.toLocaleString()} <span className="text-xs font-sans text-[#7A746A]">units</span>
                        </p>
                    </div>
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Finished goods ready</p>
                        <p className={`font-mono text-xl font-medium tabular-nums mt-0.5 ${finished < activeCityDemand ? 'text-[#B4690E]' : 'text-[#1E7E4E]'}`}>
                            {finished.toLocaleString()} <span className="text-xs font-sans text-[#7A746A]">units</span>
                        </p>
                    </div>
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Raw material stock</p>
                        <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                            {boxes.toLocaleString()} <span className="text-xs font-sans text-[#7A746A]">/</span> {labels.toLocaleString()}
                        </p>
                    </div>
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Saved Round {currentTurn + 1} goal</p>
                        <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                            {savedNextGoal > 0 ? savedNextGoal.toLocaleString() : '—'} <span className="text-xs font-sans text-[#7A746A]">{savedNextGoal > 0 ? 'units' : 'pending'}</span>
                        </p>
                    </div>
                </section>

                {/* 4-Station Supply Chain Pipeline */}
                <section>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Department stations
                        </h2>
                        <p className="text-xs text-[#7A746A]">
                            Two-track flow: Fulfillment (Logistics) ∥ S&amp;OP Planning (Sales → Production → Purchasing)
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {stations.map((station) => {
                            const disabled = station.done || !station.canAccess;
                            const player = getPlayerForRole(station.id);

                            let statusBadge;
                            if (station.done) {
                                statusBadge = (
                                    <span className="stamp-badge whitespace-nowrap shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-md bg-[#E8F5EE] text-[#1E7E4E]">
                                        <Icon name="check" size={13} /> Submitted
                                    </span>
                                );
                            } else if (station.isDraft) {
                                statusBadge = (
                                    <span className="stamp-badge whitespace-nowrap shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-md bg-[#EAF1FA] text-[#265C9B]">
                                        <Icon name="edit" size={12} />
                                        {station.waitingLabel}
                                    </span>
                                );
                            } else if (!station.canAccess) {
                                statusBadge = (
                                    <span className="stamp-badge whitespace-nowrap shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-md bg-[#EBE5D9] text-[#7A746A]">
                                        <Icon name="lock" size={12} />
                                        {station.waitingLabel || (player ? player.name : 'Locked')}
                                    </span>
                                );
                            } else {
                                statusBadge = (
                                    <span className="stamp-badge whitespace-nowrap shrink-0 text-xs px-2.5 py-0.5 rounded-md bg-[#FDF3E3] text-[#B4690E]">
                                        Action needed
                                    </span>
                                );
                            }

                            return (
                                <button
                                    key={station.id}
                                    type="button"
                                    onClick={station.onClick}
                                    disabled={disabled}
                                    className={`group surface-card rounded-2xl p-5 text-left flex flex-col justify-between transition-[border-color,background-color,transform] duration-150 ${
                                        station.done
                                            ? 'bg-[#FDFBF7]/75 opacity-85 cursor-default'
                                            : !station.canAccess
                                                ? 'bg-[#EBE5D9]/55 opacity-70 cursor-not-allowed'
                                                : 'hover:border-[#1C1B18]/40 active:scale-[0.99] cursor-pointer'
                                    }`}
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-3 mb-4">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                                                    style={{ backgroundColor: station.done ? '#1E7E4E' : station.accent }}
                                                >
                                                    <Icon name={station.done ? 'check' : station.icon} size={18} />
                                                </div>
                                                <div>
                                                    <span className="font-mono text-[11px] text-[#7A746A]">Station {station.step}</span>
                                                    <h3 className="font-display text-lg font-medium text-[#1C1B18] leading-snug">
                                                        {station.title}
                                                    </h3>
                                                </div>
                                            </div>
                                            {statusBadge}
                                        </div>

                                        <p className="text-sm text-[#57524A] leading-relaxed">
                                            {station.subtitle}
                                        </p>
                                    </div>

                                    <div className="mt-5 pt-4 border-t border-[#1C1B18]/10 flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[11px] text-[#7A746A]">{station.handoffLabel}</p>
                                            <p className="font-mono text-sm font-medium text-[#1C1B18] tabular-nums">
                                                {station.handoffValue}
                                            </p>
                                        </div>
                                        {!disabled && (
                                            <span
                                                className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
                                                style={{ color: station.accent }}
                                            >
                                                <span>{station.actionLabel}</span>
                                                <Icon name="arrowRight" size={15} className="group-hover:translate-x-0.5 transition-transform duration-150" />
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Resolve Round Action Bar */}
                {allDone && (
                    <section className="bg-[#1C1B18] text-[#F4F1EA] rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-enter">
                        <div className="flex items-center gap-3.5">
                            <div className="w-10 h-10 rounded-xl bg-[#1E7E4E] text-white flex items-center justify-center shrink-0">
                                <Icon name="checkCircle" size={20} />
                            </div>
                            <div>
                                <h3 className="font-display text-lg font-medium text-white">
                                    All four department plans are locked in
                                </h3>
                                <p className="text-sm text-[#A69F93]">
                                    Resolve Round {currentTurn} to settle revenue, operating overhead, and updated net worth.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onAdvanceTurn}
                            disabled={Boolean(isResolvingRound)}
                            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-medium text-base transition-[background-color,transform] duration-150 shrink-0 ${
                                isResolvingRound
                                    ? 'bg-[#57524A] text-[#D8D1C4] cursor-wait'
                                    : 'bg-[#C84B24] hover:bg-[#A93D1B] text-white active:scale-[0.98]'
                            }`}
                        >
                            <span>{isResolvingRound ? `Resolving Round ${currentTurn}...` : `Resolve Round ${currentTurn}`}</span>
                            {!isResolvingRound && <Icon name="arrowRight" size={18} />}
                        </button>
                    </section>
                )}
            </div>
        </div>
    );
}
