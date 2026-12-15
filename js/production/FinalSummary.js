// Final Summary Screen — Campaign Debrief & Stamped Grade Report
function FinalSummary({ gameState, onRestart }) {
    const prodHistory = gameState.history.filter((h) => h.turn > 0);
    const avgEfficiency = prodHistory.length > 0
        ? prodHistory.reduce((sum, h) => sum + h.efficiency, 0) / prodHistory.length
        : 0;
    const totalProduction = prodHistory.reduce((sum, h) => sum + h.actualProduction, 0);
    const totalScrap = prodHistory.reduce((sum, h) => sum + h.scrap, 0);

    const f = gameState.financials;
    const totalRevenue = f.revenueHistory.reduce((sum, r) => sum + r.total, 0);
    const totalSalvageCredit = f.revenueHistory.reduce((sum, r) => sum + (r.salvage || 0), 0);
    const totalSalesRevenue = totalRevenue - totalSalvageCredit;
    const totalCosts = f.costHistory.reduce((sum, c) => sum + c.total, 0);
    const totalProdCosts = f.costHistory.reduce((sum, c) => sum + (c.production || 0), 0);
    const totalPurchCosts = f.costHistory.reduce((sum, c) => sum + (c.purchasing || 0), 0);
    const totalLogCosts = f.costHistory.reduce((sum, c) => sum + (c.logistics || 0), 0);
    const totalStrategicCosts = f.costHistory.reduce((sum, c) => sum + (c.strategic || 0), 0);
    const totalFixedOverhead = f.costHistory.reduce((sum, c) => sum + (c.fixedOverhead || 0), 0);
    const totalForecastVariance = f.costHistory.reduce((sum, c) => sum + (c.forecastVarianceFee || 0), 0);
    const totalLostSalesPenalty = f.costHistory.reduce((sum, c) => sum + (c.lostSalesPenalty || 0), 0);

    const sd = gameState.salesData;
    const avgAccuracy = sd.forecastHistory.length > 0
        ? sd.forecastHistory.reduce((sum, h) => sum + h.accuracy, 0) / sd.forecastHistory.length
        : 0;

    const logHistory = gameState.logistics.history;
    const avgLogEff = logHistory.length > 0
        ? logHistory.reduce((sum, h) => sum + h.efficiency, 0) / logHistory.length
        : 0;

    const purchHistory = gameState.purchasing.history;
    const totalShortages = purchHistory.reduce((sum, h) => {
        const p = h.results.projections || {};
        return sum + (p.boxShortage || 0) + (p.labelShortage || 0);
    }, 0);

    const totalTurns = getGameTotalTurns(gameState);
    const perf = evaluateTeamPerformance(gameState);
    const grade = perf.grade;
    const takeaways = generateTakeaways(gameState);
    const delta = f.netWorth - 100000;

    // Crafted Main Trajectory SVG Chart (Net Worth over Rounds)
    const NetWorthChart = ({ history }) => {
        if (!history || history.length < 2) return null;
        const w = 640;
        const h = 180;
        const padX = 48;
        const padY = 18;
        const vals = history.map((d) => d.netWorth);
        const max = Math.max(...vals, 110000);
        const min = Math.min(...vals, 90000);
        const range = max - min || 1;
        const xFor = (i) => padX + (i / (history.length - 1)) * (w - padX - 16);
        const yFor = (v) => padY + ((max - v) / range) * (h - padY * 2);
        const baselineY = yFor(100000);
        const linePoints = history.map((d, i) => `${xFor(i)},${yFor(d.netWorth)}`).join(' ');

        return (
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44" role="img" aria-label="Net worth trajectory">
                {/* Starting capital baseline */}
                <line
                    x1={padX}
                    y1={baselineY}
                    x2={w - 16}
                    y2={baselineY}
                    stroke="#7A746A"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                    opacity="0.55"
                />
                <text x={padX - 6} y={baselineY + 3} textAnchor="end" fontSize="9" fill="#7A746A" fontFamily="JetBrains Mono, monospace">
                    100k
                </text>
                <text x={padX - 6} y={padY + 4} textAnchor="end" fontSize="9" fill="#7A746A" fontFamily="JetBrains Mono, monospace">
                    {Math.round(max / 1000)}k
                </text>
                <text x={padX - 6} y={h - padY} textAnchor="end" fontSize="9" fill="#7A746A" fontFamily="JetBrains Mono, monospace">
                    {Math.round(min / 1000)}k
                </text>

                <polyline
                    points={linePoints}
                    fill="none"
                    stroke={f.netWorth >= 100000 ? '#1E7E4E' : '#C23B32'}
                    strokeWidth="2.25"
                    strokeLinejoin="round"
                />
                {history.map((d, i) => (
                    <circle
                        key={i}
                        cx={xFor(i)}
                        cy={yFor(d.netWorth)}
                        r={i === history.length - 1 ? 4 : 2.5}
                        fill={f.netWorth >= 100000 ? '#1E7E4E' : '#C23B32'}
                    />
                ))}
            </svg>
        );
    };

    const MiniBarChart = ({ data, color, label }) => {
        if (data.length === 0) return null;
        const max = Math.max(...data.map((d) => d.value), 1);
        return (
            <div className="mt-4 pt-3 border-t border-[#1C1B18]/10">
                <p className="text-xs text-[#7A746A] mb-2">{label}</p>
                <div className="flex items-end gap-1 h-16">
                    {data.map((d, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                            <div
                                title={`${d.label}: ${Math.round(d.value)}`}
                                className="w-full rounded-t-sm"
                                style={{
                                    height: `${Math.max(4, (d.value / max) * 52)}px`,
                                    backgroundColor: color
                                }}
                            />
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-8">
            <div className="max-w-6xl mx-auto space-y-6 animate-enter">
                {/* Executive Header + Stamped Grade Seal */}
                <header className="bg-[#1C1B18] text-[#F4F1EA] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                    <div>
                        <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-white/10 text-[#D8D1C4]">
                            {totalTurns}-round campaign complete · Composite score {perf.compositeScore}/100
                        </span>
                        <h1 className="font-display text-3xl sm:text-4xl font-medium text-white tracking-tight mt-3">
                            Final performance report
                        </h1>
                        <p className="text-sm text-[#A69F93] mt-1">
                            {grade.desc} · Service level {(perf.serviceLevel * 100).toFixed(1)}%
                        </p>
                    </div>

                    <div className="flex items-center gap-5">
                        <div className="text-right">
                            <p className="text-xs text-[#A69F93]">Final net worth</p>
                            <p className={`font-mono text-3xl font-medium tabular-nums ${f.netWorth >= 100000 ? 'text-[#4CC38A]' : 'text-[#F26D68]'}`}>
                                ₺{f.netWorth.toLocaleString()}
                            </p>
                            <p className="font-mono text-xs text-[#A69F93] tabular-nums">
                                {delta >= 0 ? '+' : ''}₺{delta.toLocaleString()} vs ₺100,000 start
                            </p>
                        </div>

                        <div
                            className="w-20 h-20 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0"
                            style={{ borderColor: grade.color, backgroundColor: 'rgba(255,255,255,0.04)' }}
                        >
                            <span className="font-mono text-[10px] text-[#A69F93]">Grade</span>
                            <span className="font-display text-4xl font-semibold leading-none" style={{ color: grade.color }}>
                                {grade.letter}
                            </span>
                        </div>
                    </div>
                </header>

                {/* Primary Chart + Cost Breakdown */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-8 surface-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                Net worth trajectory
                            </h2>
                            <span className="font-mono text-xs text-[#7A746A] tabular-nums">
                                {f.netWorthHistory.length - 1} rounds logged
                            </span>
                        </div>
                        <NetWorthChart history={f.netWorthHistory} />
                    </div>

                    <div className="lg:col-span-4 surface-card rounded-2xl p-6 flex flex-col justify-between">
                        <div>
                            <h2 className="font-display text-base font-medium text-[#1C1B18] mb-3">
                                Lifetime financial ledger
                            </h2>
                            <dl className="divide-y divide-[#1C1B18]/10 text-sm">
                                <div className="py-2 flex justify-between">
                                    <dt className="text-[#57524A]">Sales revenue</dt>
                                    <dd className="font-mono font-medium text-[#1E7E4E] tabular-nums">+₺{totalSalesRevenue.toLocaleString()}</dd>
                                </div>
                                {totalSalvageCredit > 0 && (
                                    <div className="py-2 flex justify-between">
                                        <dt className="text-[#57524A]">Ending inventory salvage</dt>
                                        <dd className="font-mono font-medium text-[#1E7E4E] tabular-nums">+₺{totalSalvageCredit.toLocaleString()}</dd>
                                    </div>
                                )}
                                <div className="py-2 flex justify-between">
                                    <dt className="text-[#57524A]">Production</dt>
                                    <dd className="font-mono tabular-nums text-[#57524A]">-₺{totalProdCosts.toLocaleString()}</dd>
                                </div>
                                <div className="py-2 flex justify-between">
                                    <dt className="text-[#57524A]">Purchasing</dt>
                                    <dd className="font-mono tabular-nums text-[#57524A]">-₺{totalPurchCosts.toLocaleString()}</dd>
                                </div>
                                <div className="py-2 flex justify-between">
                                    <dt className="text-[#57524A]">Logistics</dt>
                                    <dd className="font-mono tabular-nums text-[#57524A]">-₺{totalLogCosts.toLocaleString()}</dd>
                                </div>
                                <div className="py-2 flex justify-between">
                                    <dt className="text-[#57524A]">Strategy &amp; investments</dt>
                                    <dd className="font-mono tabular-nums text-[#57524A]">-₺{totalStrategicCosts.toLocaleString()}</dd>
                                </div>
                                {totalFixedOverhead > 0 && (
                                    <div className="py-2 flex justify-between">
                                        <dt className="text-[#57524A]">Fixed overhead</dt>
                                        <dd className="font-mono tabular-nums text-[#57524A]">-₺{totalFixedOverhead.toLocaleString()}</dd>
                                    </div>
                                )}
                                {totalForecastVariance > 0 && (
                                    <div className="py-2 flex justify-between">
                                        <dt className="text-[#57524A]">Forecast variance fees</dt>
                                        <dd className="font-mono tabular-nums text-[#57524A]">-₺{totalForecastVariance.toLocaleString()}</dd>
                                    </div>
                                )}
                                {totalLostSalesPenalty > 0 && (
                                    <div className="py-2 flex justify-between">
                                        <dt className="text-[#C23B32]">Lost sales penalties</dt>
                                        <dd className="font-mono tabular-nums text-[#C23B32]">-₺{totalLostSalesPenalty.toLocaleString()}</dd>
                                    </div>
                                )}
                                <div className="pt-2.5 flex justify-between font-medium">
                                    <dt className="text-[#1C1B18]">Total costs</dt>
                                    <dd className="font-mono text-[#C23B32] tabular-nums">-₺{totalCosts.toLocaleString()}</dd>
                                </div>
                            </dl>
                        </div>
                    </div>
                </section>

                {/* 4-Department Performance Grid */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center gap-2.5 mb-4">
                            <span className="w-8 h-8 rounded-lg bg-[#1F7A6B] text-white flex items-center justify-center">
                                <Icon name="trendingUp" size={16} />
                            </span>
                            <h3 className="font-display text-base font-medium text-[#1C1B18]">Sales</h3>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Revenue</p>
                                <p className="font-mono text-base font-medium text-[#1E7E4E] tabular-nums">₺{totalRevenue.toLocaleString()}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Avg accuracy</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{(avgAccuracy * 100).toFixed(1)}%</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Rounds</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{sd.forecastHistory.length}</p>
                            </div>
                        </div>
                        <MiniBarChart
                            data={sd.forecastHistory.map((h) => ({ label: `R${h.turn}`, value: h.accuracy * 100 }))}
                            color="#1F7A6B"
                            label="Forecast accuracy by round (%)"
                        />
                    </div>

                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center gap-2.5 mb-4">
                            <span className="w-8 h-8 rounded-lg bg-[#B86B11] text-white flex items-center justify-center">
                                <Icon name="factory" size={16} />
                            </span>
                            <h3 className="font-display text-base font-medium text-[#1C1B18]">Production</h3>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Output</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{totalProduction.toLocaleString()}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Scrap</p>
                                <p className="font-mono text-base font-medium text-[#C23B32] tabular-nums">{totalScrap.toLocaleString()}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Avg eff.</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{(avgEfficiency * 100).toFixed(1)}%</p>
                            </div>
                        </div>
                        <MiniBarChart
                            data={prodHistory.map((h) => ({ label: `R${h.turn}`, value: h.actualProduction }))}
                            color="#B86B11"
                            label="Output by round (units)"
                        />
                    </div>

                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center gap-2.5 mb-4">
                            <span className="w-8 h-8 rounded-lg bg-[#265C9B] text-white flex items-center justify-center">
                                <Icon name="shoppingCart" size={16} />
                            </span>
                            <h3 className="font-display text-base font-medium text-[#1C1B18]">Purchasing</h3>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Spend</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">₺{totalPurchCosts.toLocaleString()}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Shortages</p>
                                <p className={`font-mono text-base font-medium tabular-nums ${totalShortages > 0 ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}`}>
                                    {totalShortages.toLocaleString()}
                                </p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Warehouse</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{gameState.purchasing.warehouseCapacity.toLocaleString()}</p>
                            </div>
                        </div>
                        <p className="text-xs text-[#7A746A] mt-3 font-mono tabular-nums">
                            Storage &amp; holding cost: ₺{Math.round(gameState.purchasing.totalHoldingCost).toLocaleString()}
                        </p>
                    </div>

                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center gap-2.5 mb-4">
                            <span className="w-8 h-8 rounded-lg bg-[#C84B24] text-white flex items-center justify-center">
                                <Icon name="truck" size={16} />
                            </span>
                            <h3 className="font-display text-base font-medium text-[#1C1B18]">Logistics</h3>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Total cost</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">₺{totalLogCosts.toLocaleString()}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Avg eff.</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{(avgLogEff * 100).toFixed(0)}%</p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Fleet size</p>
                                <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">{(gameState.logistics.ownedFleet || []).length}</p>
                            </div>
                        </div>
                        <MiniBarChart
                            data={logHistory.map((h) => ({ label: `R${h.turn}`, value: h.efficiency * 100 }))}
                            color="#C84B24"
                            label="Route efficiency by round (%)"
                        />
                    </div>
                </section>

                {/* Takeaways */}
                <section className="surface-card rounded-2xl p-6">
                    <h2 className="font-display text-base font-medium text-[#1C1B18] mb-4">
                        Industrial engineering takeaways
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {takeaways.map((t, i) => (
                            <div key={i} className="p-4 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/10">
                                <p className="text-sm font-medium text-[#1C1B18]">{t.title}</p>
                                <p className="text-xs text-[#57524A] mt-1 leading-relaxed">{t.description}</p>
                                {t.concept && (
                                    <p className="font-mono text-[11px] text-[#C84B24] mt-2">{t.concept}</p>
                                )}
                            </div>
                        ))}
                    </div>
                </section>

                {/* Footer Actions */}
                <div className="no-print flex flex-wrap justify-end gap-3">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#EBE5D9] text-[#1C1B18] text-sm font-medium hover:bg-[#DFD7C8] transition-colors"
                    >
                        <Icon name="printer" size={16} />
                        <span>Print report</span>
                    </button>
                    <button
                        type="button"
                        onClick={onRestart}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C84B24] hover:bg-[#A93D1B] text-white text-sm font-medium active:scale-[0.98] transition-[background-color,transform] duration-150"
                    >
                        <Icon name="refresh" size={16} />
                        <span>Start new campaign</span>
                    </button>
                </div>
            </div>
        </div>
    );
}

// Generate algorithmic takeaways from game state
function generateTakeaways(gameState) {
    const takeaways = [];
    const f = gameState.financials;
    const prodHistory = gameState.history.filter((h) => h.turn > 0);
    const sd = gameState.salesData;

    if (f.netWorth >= 150000) {
        takeaways.push({
            type: 'positive',
            title: 'Strong financial discipline',
            description: `Net worth grew by ₺${(f.netWorth - 100000).toLocaleString()}, showing tight alignment between revenue and operating costs.`,
            concept: 'Total Cost of Ownership (TCO)'
        });
    } else if (f.netWorth < 100000) {
        takeaways.push({
            type: 'warning',
            title: 'Operating loss across campaign',
            description: `Net worth declined by ₺${(100000 - f.netWorth).toLocaleString()}. Review holding costs, penalties, and route utilization.`,
            concept: 'Break-Even Analysis'
        });
    }

    if (sd.forecastHistory.length > 0) {
        const avgAcc = sd.forecastHistory.reduce((s, h) => s + h.accuracy, 0) / sd.forecastHistory.length;
        if (avgAcc >= 0.9) {
            takeaways.push({
                type: 'positive',
                title: 'High forecast accuracy',
                description: `Average accuracy reached ${(avgAcc * 100).toFixed(1)}%, curbing both excess holding costs and missed demand.`,
                concept: 'Demand Forecasting (MA & Exponential Smoothing)'
            });
        } else if (avgAcc < 0.75) {
            takeaways.push({
                type: 'warning',
                title: 'Forecast variance amplified upstream',
                description: `Average accuracy was ${(avgAcc * 100).toFixed(1)}%. Large forecast misses force excess stock or lost sales.`,
                concept: 'Bullwhip Effect'
            });
        }
    }

    if (prodHistory.length > 0) {
        const avgEff = prodHistory.reduce((s, h) => s + h.efficiency, 0) / prodHistory.length;
        const totalScrap = prodHistory.reduce((s, h) => s + h.scrap, 0);
        const totalProd = prodHistory.reduce((s, h) => s + h.actualProduction, 0);

        if (totalScrap > totalProd * 0.1) {
            takeaways.push({
                type: 'warning',
                title: 'Elevated scrap rate',
                description: `${totalScrap.toLocaleString()} units were scrapped (${((totalScrap / Math.max(1, totalProd + totalScrap)) * 100).toFixed(1)}% of output).`,
                concept: 'Quality Control & Process Capability'
            });
        }

        if (avgEff < 0.6) {
            takeaways.push({
                type: 'warning',
                title: 'Underutilized plant capacity',
                description: `Average production efficiency was ${(avgEff * 100).toFixed(1)}%. Match MPS closer to effective demand and material arrivals.`,
                concept: 'MPS / MRP Synchronization'
            });
        }
    }

    const totalShortages = gameState.purchasing.history.reduce((sum, h) => {
        const p = h.results.projections || {};
        return sum + (p.boxShortage || 0) + (p.labelShortage || 0);
    }, 0);

    if (totalShortages > 0) {
        takeaways.push({
            type: 'warning',
            title: 'Raw material shortages',
            description: `${totalShortages.toLocaleString()} units of material shortage occurred across the campaign.`,
            concept: 'EOQ, Reorder Point & Lead-Time Planning'
        });
    }

    takeaways.push({
        type: 'info',
        title: 'End-to-end chain integration',
        description: 'Every department feeds the next with a one-round lag: Sales forecasts demand, Production converts stock, Purchasing guards lead times, and Logistics captures revenue.',
        concept: 'Integrated Supply Chain Management'
    });

    return takeaways;
}
