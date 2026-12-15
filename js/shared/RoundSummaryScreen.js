// Round Summary Screen — End-of-Round Ledger & Department Breakdown
function RoundSummaryScreen({ roundResults, gameState, sessionData, onContinue }) {
    const r = roundResults;
    const totalTurns = getGameTotalTurns(gameState);
    const isLastTurn = r.turn >= totalTurns;
    const isVotingNext = Boolean(sessionData && sessionData.status === 'voting');
    const pl = r.financials.roundProfitLoss;
    const lostSalesPenalty = r.financials.lostSalesPenalty || 0;
    const fixedOverhead = r.financials.fixedOverhead || 0;
    const forecastVarianceFee = r.financials.forecastVarianceFee || 0;

    const MetricCell = ({ label, value, tone = 'neutral', sub }) => {
        const valueTone =
            tone === 'positive' ? 'text-[#1E7E4E]' :
            tone === 'negative' ? 'text-[#C23B32]' :
            tone === 'warning' ? 'text-[#B4690E]' :
            'text-[#1C1B18]';

        return (
            <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                <p className="text-xs text-[#7A746A]">{label}</p>
                <p className={`font-mono text-lg font-medium tabular-nums mt-0.5 ${valueTone}`}>
                    {value}
                </p>
                {sub && <p className="text-[11px] text-[#7A746A] mt-0.5">{sub}</p>}
            </div>
        );
    };

    const formatMethodLabel = (method) => {
        if (method === 'moving_average') return 'Moving average';
        if (method === 'exponential_smoothing') return 'Exponential smoothing';
        if (method === 'sample_forecast') return 'Opening baseline';
        return method || 'Manual';
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-6xl mx-auto space-y-6 animate-enter">
                {/* Header & Headline Financial Result */}
                <header className="bg-[#1C1B18] text-[#F4F1EA] rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div>
                        <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-white/10 text-[#D8D1C4]">
                            {formatRoundLabel(r.turn)} closed
                        </span>
                        <h1 className="font-display text-2xl sm:text-3xl font-medium text-white tracking-tight mt-2.5">
                            Round {r.turn} summary
                        </h1>
                        <p className="text-sm text-[#A69F93] mt-1">
                            Market demand realized, deliveries settled, and ledger reconciled.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                        <div className="px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10">
                            <p className="text-xs text-[#A69F93]">Round P/L</p>
                            <p className={`font-mono text-xl font-medium tabular-nums mt-0.5 ${pl >= 0 ? 'text-[#4CC38A]' : 'text-[#F26D68]'}`}>
                                {pl >= 0 ? '+' : ''}₺{pl.toLocaleString()}
                            </p>
                        </div>
                        <div className="px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10">
                            <p className="text-xs text-[#A69F93]">Updated net worth</p>
                            <p className={`font-mono text-xl font-medium tabular-nums mt-0.5 ${r.financials.netWorth >= 100000 ? 'text-white' : 'text-[#F26D68]'}`}>
                                ₺{r.financials.netWorth.toLocaleString()}
                            </p>
                        </div>
                        <div className="col-span-2 sm:col-span-1 px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10">
                            <p className="text-xs text-[#A69F93]">Units sold / demand</p>
                            <p className="font-mono text-xl font-medium tabular-nums text-white mt-0.5">
                                {r.sales.unitsSold.toLocaleString()} <span className="text-xs text-[#A69F93]">/ {r.sales.actualDemand.toLocaleString()}</span>
                            </p>
                        </div>
                    </div>
                </header>

                {/* Operational Alerts */}
                {r.alerts && r.alerts.length > 0 && (
                    <section className="space-y-2.5">
                        {r.alerts.map((alert, i) => {
                            const style =
                                alert.type === 'crisis'
                                    ? 'bg-[#FCEAE8] border-[#C23B32]/30 text-[#8F241D]'
                                    : alert.type === 'warning'
                                        ? 'bg-[#FDF3E3] border-[#B4690E]/30 text-[#7A4406]'
                                        : 'bg-[#EAF1FA] border-[#265C9B]/25 text-[#1B426E]';
                            return (
                                <div key={i} className={`px-4 py-3 rounded-xl border flex items-start gap-3 text-sm ${style}`}>
                                    <Icon name={alert.iconKey || 'alert'} size={17} className="mt-0.5 shrink-0" />
                                    <div>
                                        <p className="font-medium">{alert.title}</p>
                                        <p className="text-xs opacity-90 mt-0.5">{alert.message}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </section>
                )}

                {/* 4-Department Result Cards */}
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Sales */}
                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-[#1F7A6B] text-white flex items-center justify-center">
                                    <Icon name="trendingUp" size={16} />
                                </span>
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">Sales</h2>
                            </div>
                            <span className="text-xs text-[#7A746A]">{formatMethodLabel(r.sales.forecastMethod)}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <MetricCell label="Current Round Forecast" value={r.sales.forecast.toLocaleString()} />
                            <MetricCell label="Actual demand" value={r.sales.actualDemand.toLocaleString()} />
                            <MetricCell
                                label="Forecast accuracy"
                                value={`${(r.sales.forecastAccuracy * 100).toFixed(1)}%`}
                                tone={r.sales.forecastAccuracy >= 0.85 ? 'positive' : r.sales.forecastAccuracy >= 0.7 ? 'warning' : 'negative'}
                            />
                            <MetricCell
                                label="Lost sales"
                                value={r.sales.lostSales.toLocaleString()}
                                tone={r.sales.lostSales > 0 ? 'negative' : 'neutral'}
                            />
                        </div>
                        {r.sales.nextForecast && (
                            <p className="text-xs text-[#1F7A6B] font-medium mt-3 font-mono tabular-nums">
                                Next round forecast submitted: {r.sales.nextForecast.toLocaleString()} units
                            </p>
                        )}
                    </div>

                    {/* Production */}
                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-[#B86B11] text-white flex items-center justify-center">
                                    <Icon name="factory" size={16} />
                                </span>
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">Production</h2>
                            </div>
                            <span className="font-mono text-xs text-[#7A746A] tabular-nums">
                                Cost ₺{r.production.totalCost.toLocaleString()}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <MetricCell label="Saved goal" value={r.production.mpsQuantity.toLocaleString()} />
                            <MetricCell
                                label="Effective MPS"
                                value={r.production.effectiveMPS.toLocaleString()}
                                tone={r.production.effectiveMPS < r.production.mpsQuantity ? 'warning' : 'neutral'}
                                sub={r.production.effectiveMPS < r.production.mpsQuantity ? 'capped by stock' : null}
                            />
                            <MetricCell label="Actual output" value={r.production.actualProduction.toLocaleString()} tone="positive" />
                            <MetricCell
                                label="Efficiency · Scrap"
                                value={`${(r.production.efficiency * 100).toFixed(1)}%`}
                                sub={`${r.production.scrap.toLocaleString()} units scrapped`}
                                tone={r.production.scrap > 0 ? 'warning' : 'neutral'}
                            />
                        </div>
                        {r.production.nextGoal && (
                            <p className="text-xs text-[#B86B11] font-medium mt-3 font-mono tabular-nums">
                                Next production goal: {r.production.nextGoal.mpsQuantity.toLocaleString()} units for Round {r.production.nextGoal.targetTurn}
                            </p>
                        )}
                    </div>

                    {/* Purchasing */}
                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-[#265C9B] text-white flex items-center justify-center">
                                    <Icon name="shoppingCart" size={16} />
                                </span>
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">Purchasing</h2>
                            </div>
                            <span className="font-mono text-xs text-[#7A746A] tabular-nums">
                                Cost ₺{r.purchasing.totalCost.toLocaleString()}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <MetricCell
                                label="Boxes ordered"
                                value={r.purchasing.orders.boxes.quantity.toLocaleString()}
                                sub={r.purchasing.orders.boxes.quantity > 0 ? r.purchasing.orders.boxes.supplierName : 'No order'}
                            />
                            <MetricCell
                                label="Labels ordered"
                                value={r.purchasing.orders.labels.quantity.toLocaleString()}
                                sub={r.purchasing.orders.labels.quantity > 0 ? r.purchasing.orders.labels.supplierName : 'No order'}
                            />
                            <MetricCell
                                label="Projected boxes left"
                                value={r.purchasing.endingBoxes.toLocaleString()}
                                sub={r.purchasing.targetTurn ? `after Round ${r.purchasing.targetTurn} goal` : null}
                            />
                            <MetricCell
                                label="Projected labels left"
                                value={r.purchasing.endingLabels.toLocaleString()}
                                sub={r.purchasing.targetTurn ? `after Round ${r.purchasing.targetTurn} goal` : null}
                            />
                        </div>
                        {typeof r.purchasing.desiredProduction === 'number' && (
                            <p className="text-xs text-[#57524A] mt-3">
                                Target {r.purchasing.desiredProduction.toLocaleString()} units ·{' '}
                                {r.purchasing.boxShortage || r.purchasing.labelShortage ? (
                                    <span className="text-[#C23B32] font-medium">
                                        Short {r.purchasing.boxShortage} boxes, {r.purchasing.labelShortage} labels
                                    </span>
                                ) : (
                                    <span className="text-[#1E7E4E] font-medium">Covered by target round</span>
                                )}
                            </p>
                        )}
                    </div>

                    {/* Logistics */}
                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-[#C84B24] text-white flex items-center justify-center">
                                    <Icon name="truck" size={16} />
                                </span>
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">Logistics</h2>
                            </div>
                            <span className="font-mono text-xs text-[#7A746A] tabular-nums">
                                Cost ₺{r.logistics.transportCost.toLocaleString()}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <MetricCell label="Route distance" value={`${Math.round(r.logistics.routeDistance).toLocaleString()} km`} />
                            <MetricCell label="Cities served" value={r.logistics.customerCount.toLocaleString()} />
                            <MetricCell
                                label="Route efficiency"
                                value={r.logistics.efficiency !== null ? `${(r.logistics.efficiency * 100).toFixed(0)}%` : 'N/A'}
                                tone={r.logistics.efficiency >= 0.8 ? 'positive' : r.logistics.efficiency >= 0.5 ? 'warning' : 'negative'}
                            />
                            <MetricCell label="Transport cost" value={`₺${r.logistics.transportCost.toLocaleString()}`} />
                        </div>
                    </div>
                </section>

                {/* Reconciling Financial Ledger */}
                <section className="surface-card rounded-2xl p-6">
                    <h2 className="font-display text-base font-medium text-[#1C1B18] mb-4">
                        Financial closing statement
                    </h2>
                    <div className="divide-y divide-[#1C1B18]/10 text-sm">
                        <div className="py-2.5 flex justify-between">
                            <span className="text-[#57524A]">Sales revenue ({r.sales.unitsSold.toLocaleString()} units)</span>
                            <span className="font-mono font-medium text-[#1E7E4E] tabular-nums">+₺{r.financials.revenue.toLocaleString()}</span>
                        </div>
                        {(r.financials.salvageValue || 0) > 0 && (
                            <div className="py-2.5 flex justify-between">
                                <span className="text-[#57524A]">End-of-campaign inventory salvage credit</span>
                                <span className="font-mono font-medium text-[#1E7E4E] tabular-nums">+₺{r.financials.salvageValue.toLocaleString()}</span>
                            </div>
                        )}
                        <div className="py-2.5 flex justify-between">
                            <span className="text-[#57524A]">
                                Production cost (incl. ₺{(r.financials.finishedGoodsHolding || 0).toLocaleString()} finished goods holding)
                            </span>
                            <span className="font-mono text-[#C23B32] tabular-nums">-₺{r.financials.productionCost.toLocaleString()}</span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                            <span className="text-[#57524A]">
                                Purchasing cost (incl. ₺{(r.financials.rawMaterialHolding || 0).toLocaleString()} raw holding{r.financials.overflowPenalty > 0 ? ` + ₺${r.financials.overflowPenalty.toLocaleString()} overflow` : ''})
                            </span>
                            <span className="font-mono text-[#C23B32] tabular-nums">-₺{r.financials.purchasingCost.toLocaleString()}</span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                            <span className="text-[#57524A]">Logistics &amp; fleet cost</span>
                            <span className="font-mono text-[#C23B32] tabular-nums">-₺{r.financials.logisticsCost.toLocaleString()}</span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                            <span className="text-[#57524A]">Market strategy cost</span>
                            <span className="font-mono text-[#C23B32] tabular-nums">-₺{r.financials.strategicCost.toLocaleString()}</span>
                        </div>
                        {fixedOverhead > 0 && (
                            <div className="py-2.5 flex justify-between">
                                <span className="text-[#57524A]">Fixed plant &amp; fleet overhead</span>
                                <span className="font-mono text-[#C23B32] tabular-nums">-₺{fixedOverhead.toLocaleString()}</span>
                            </div>
                        )}
                        {forecastVarianceFee > 0 && (
                            <div className="py-2.5 flex justify-between">
                                <span className="text-[#57524A]">Forecast planning variance (&gt;5% error)</span>
                                <span className="font-mono text-[#C23B32] tabular-nums">-₺{forecastVarianceFee.toLocaleString()}</span>
                            </div>
                        )}
                        {lostSalesPenalty > 0 && (
                            <div className="py-2.5 flex justify-between">
                                <span className="text-[#57524A]">Lost sales penalty ({r.sales.lostSales.toLocaleString()} × ₺{LOGISTICS_CONFIG.lostSalesPenalty || 10})</span>
                                <span className="font-mono text-[#C23B32] tabular-nums">-₺{lostSalesPenalty.toLocaleString()}</span>
                            </div>
                        )}
                        <div className="pt-3.5 flex justify-between items-baseline font-medium">
                            <span className="text-[#1C1B18]">Round net profit / loss</span>
                            <span className={`font-mono text-lg tabular-nums ${pl >= 0 ? 'text-[#1E7E4E]' : 'text-[#C23B32]'}`}>
                                {pl >= 0 ? '+' : ''}₺{pl.toLocaleString()}
                            </span>
                        </div>
                    </div>
                </section>

                {/* Continue Action */}
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={onContinue}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C84B24] hover:bg-[#A93D1B] text-white font-medium text-base active:scale-[0.98] transition-[background-color,transform] duration-150"
                    >
                        <span>
                            {isLastTurn
                                ? 'View final report'
                                : isVotingNext
                                    ? 'Open team investment vote'
                                    : `Continue to Round ${r.turn + 1}`}
                        </span>
                        <Icon name="arrowRight" size={18} />
                    </button>
                </div>
            </div>
        </div>
    );
}
