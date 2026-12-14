// Operations Telemetry Sidebar — Collapsible charcoal rail with 8 structured panels
function InfoSidebar({ gameState, isExpanded, onToggle }) {
    const [activePanel, setActivePanel] = useState('overview');

    const panels = [
        { id: 'overview', icon: 'building', label: 'Company' },
        { id: 'inventory', icon: 'box', label: 'Inventory' },
        { id: 'demand', icon: 'trendingUp', label: 'Demand' },
        { id: 'production', icon: 'factory', label: 'Production' },
        { id: 'supply', icon: 'shoppingCart', label: 'Supply' },
        { id: 'delivery', icon: 'truck', label: 'Delivery' },
        { id: 'crisis', icon: 'zap', label: 'Crises' },
        { id: 'investment', icon: 'award', label: 'Invest' }
    ];

    const handlePanelClick = (panelId) => {
        if (!isExpanded) {
            onToggle();
            setActivePanel(panelId);
        } else {
            setActivePanel(panelId);
        }
    };

    const renderPanelContent = () => {
        switch (activePanel) {
            case 'overview':
                return <OverviewPanel gameState={gameState} />;
            case 'inventory':
                return <InventoryPanel gameState={gameState} />;
            case 'demand':
                return <DemandPanel gameState={gameState} />;
            case 'production':
                return <ProductionPanel gameState={gameState} />;
            case 'supply':
                return <SupplyPanel gameState={gameState} />;
            case 'delivery':
                return <DeliveryPanel gameState={gameState} />;
            case 'crisis':
                return <CrisisPanel gameState={gameState} />;
            case 'investment':
                return <InvestmentPanel gameState={gameState} />;
            default:
                return null;
        }
    };

    const crisisCount = (gameState.crisisLog || []).length;

    return (
        <aside
            aria-label="Company telemetry"
            className={`no-print hidden md:flex fixed left-0 top-0 h-full bg-[#1C1B18] text-[#F4F1EA] z-40 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] border-r border-white/10 ${
                isExpanded ? 'w-72' : 'w-14'
            }`}
        >
            {/* Primary Icon Rail */}
            <div className="w-14 shrink-0 flex flex-col border-r border-white/10">
                <button
                    type="button"
                    onClick={onToggle}
                    title={isExpanded ? 'Collapse telemetry' : 'Expand telemetry'}
                    className="h-14 flex items-center justify-center text-[#D8D1C4] hover:text-white hover:bg-white/5 transition-colors border-b border-white/10"
                >
                    <Icon name={isExpanded ? 'chevronLeft' : 'chevronRight'} size={18} />
                </button>

                <nav className="flex-1 py-2 px-1.5 flex flex-col gap-1">
                    {panels.map((panel) => {
                        const isActive = isExpanded && activePanel === panel.id;
                        return (
                            <button
                                key={panel.id}
                                type="button"
                                onClick={() => handlePanelClick(panel.id)}
                                title={panel.label}
                                className={`relative h-10 w-full rounded-lg flex items-center justify-center transition-colors ${
                                    isActive
                                        ? 'bg-[#C84B24] text-white'
                                        : 'text-[#A69F93] hover:text-[#F4F1EA] hover:bg-white/5'
                                }`}
                            >
                                <Icon name={panel.icon} size={18} />
                                {panel.id === 'crisis' && crisisCount > 0 && !isActive && (
                                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E5484D]"></span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                <div className="p-2 border-t border-white/10 text-center">
                    <span className="font-mono text-[11px] text-[#A69F93] tabular-nums">
                        R{gameState.currentTurn}
                    </span>
                </div>
            </div>

            {/* Detail Drawer */}
            {isExpanded && (
                <div className="flex-1 min-w-0 flex flex-col bg-[#24231F] overflow-hidden">
                    <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
                        <span className="text-sm font-medium text-[#F4F1EA]">
                            {panels.find((p) => p.id === activePanel)?.label || 'Telemetry'}
                        </span>
                        <span className="font-mono text-xs text-[#A69F93] tabular-nums">
                            {formatRoundShort(gameState.currentTurn)} / {getGameTotalTurns(gameState)}
                        </span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4">
                        {renderPanelContent()}
                    </div>
                </div>
            )}
        </aside>
    );
}

function SidebarMetric({ label, value, tone = 'neutral' }) {
    const valueClass =
        tone === 'positive' ? 'text-[#4CC38A]' :
        tone === 'negative' ? 'text-[#F26D68]' :
        tone === 'warning' ? 'text-[#E8A44C]' :
        'text-[#F4F1EA]';

    return (
        <div className="p-3 rounded-lg bg-white/[0.04] border border-white/[0.06]">
            <p className="text-xs text-[#A69F93]">{label}</p>
            <p className={`text-base font-medium font-mono tabular-nums mt-0.5 ${valueClass}`}>
                {value}
            </p>
        </div>
    );
}

function OverviewPanel({ gameState }) {
    const f = gameState.financials;
    const totalRevenue = f.revenueHistory.reduce((sum, r) => sum + r.total, 0);
    const totalCosts = f.costHistory.reduce((sum, c) => sum + c.total, 0);
    const delta = f.netWorth - 100000;

    return (
        <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-white/[0.05] border border-white/10">
                <p className="text-xs text-[#A69F93]">Company net worth</p>
                <p className={`text-2xl font-medium font-mono tabular-nums mt-1 ${f.netWorth >= 100000 ? 'text-[#4CC38A]' : 'text-[#F26D68]'}`}>
                    ₺{f.netWorth.toLocaleString()}
                </p>
                <p className="text-xs font-mono tabular-nums text-[#A69F93] mt-1">
                    {delta >= 0 ? '+' : ''}₺{delta.toLocaleString()} vs start
                </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
                <SidebarMetric label="Revenue" value={`₺${totalRevenue.toLocaleString()}`} tone="positive" />
                <SidebarMetric label="Costs" value={`₺${totalCosts.toLocaleString()}`} tone="negative" />
            </div>

            {f.netWorthHistory.length > 1 && (
                <div className="p-3 rounded-lg bg-white/[0.04] border border-white/[0.06]">
                    <p className="text-xs text-[#A69F93] mb-2">Net worth trend</p>
                    <div className="flex items-end gap-1 h-16">
                        {f.netWorthHistory.slice(-10).map((h, i, arr) => {
                            const vals = arr.map((x) => x.netWorth);
                            const min = Math.min(...vals);
                            const max = Math.max(...vals);
                            const range = max - min || 1;
                            const height = 10 + ((h.netWorth - min) / range) * 48;
                            return (
                                <div key={i} className="flex-1 flex flex-col items-center justify-end">
                                    <div
                                        title={`Round ${h.turn}: ₺${h.netWorth.toLocaleString()}`}
                                        className={`w-full rounded-t-sm ${h.netWorth >= 100000 ? 'bg-[#4CC38A]' : 'bg-[#F26D68]'}`}
                                        style={{ height: `${height}px` }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

function InventoryPanel({ gameState }) {
    const { boxes, labels, finishedProducts } = gameState.inventory;
    const warehouseCap = gameState.purchasing.warehouseCapacity;
    const totalMaterials = boxes + labels;
    const fillPct = Math.min(100, Math.round((totalMaterials / Math.max(1, warehouseCap)) * 100));
    const isOverflow = totalMaterials > warehouseCap;

    return (
        <div className="space-y-3">
            <div className="space-y-2">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs">
                    <span className="text-[#D8D1C4] flex items-center gap-2">
                        <Icon name="box" size={14} className="text-[#E8A44C]" /> Boxes
                    </span>
                    <span className="font-mono font-medium tabular-nums">{boxes.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs">
                    <span className="text-[#D8D1C4] flex items-center gap-2">
                        <Icon name="tag" size={14} className="text-[#6BA4E8]" /> Labels
                    </span>
                    <span className="font-mono font-medium tabular-nums">{labels.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs">
                    <span className="text-[#D8D1C4] flex items-center gap-2">
                        <Icon name="checkCircle" size={14} className="text-[#4CC38A]" /> Finished goods
                    </span>
                    <span className="font-mono font-medium tabular-nums">{finishedProducts.toLocaleString()}</span>
                </div>
            </div>

            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/[0.06]">
                <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#A69F93]">Warehouse load</span>
                    <span className={`font-mono tabular-nums ${isOverflow ? 'text-[#F26D68]' : 'text-[#F4F1EA]'}`}>
                        {totalMaterials.toLocaleString()} / {warehouseCap.toLocaleString()}
                    </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                        className={`h-full rounded-full ${isOverflow ? 'bg-[#F26D68]' : 'bg-[#C84B24]'}`}
                        style={{ width: `${fillPct}%` }}
                    />
                </div>
            </div>

            {(boxes < 200 || labels < 200) && (
                <div className="p-3 rounded-lg bg-[#C23B32]/15 border border-[#C23B32]/30 text-xs text-[#F5B5B0]">
                    <p className="font-medium text-white">Low raw material stock</p>
                    {boxes < 200 && <p className="mt-0.5">Boxes below 200 units</p>}
                    {labels < 200 && <p className="mt-0.5">Labels below 200 units</p>}
                </div>
            )}
        </div>
    );
}

function DemandPanel({ gameState }) {
    const sd = gameState.salesData;
    return (
        <div className="space-y-3">
            <SidebarMetric
                label="Current round forecast"
                value={`${(gameState.currentDemandForecast || gameState.systemRequirement).toLocaleString()} units`}
            />
            {gameState.nextDemandForecast && (
                <SidebarMetric
                    label={`Pending Round ${gameState.currentTurn + 1} forecast`}
                    value={`${gameState.nextDemandForecast.toLocaleString()} units`}
                    tone="positive"
                />
            )}

            <div className="space-y-1.5">
                <p className="text-xs text-[#A69F93]">Recent accuracy</p>
                {sd.forecastHistory.length > 0 ? (
                    sd.forecastHistory.slice(-5).reverse().map((h, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs">
                            <div className="flex justify-between mb-1">
                                <span className="font-mono text-[#D8D1C4]">Round {h.turn}</span>
                                <span className={`font-mono font-medium tabular-nums ${h.accuracy >= 0.9 ? 'text-[#4CC38A]' : h.accuracy >= 0.75 ? 'text-[#E8A44C]' : 'text-[#F26D68]'}`}>
                                    {(h.accuracy * 100).toFixed(0)}%
                                </span>
                            </div>
                            <div className="flex justify-between text-[#A69F93] font-mono tabular-nums">
                                <span>Est {h.forecast.toLocaleString()}</span>
                                <span>Act {h.actualDemand.toLocaleString()}</span>
                            </div>
                        </div>
                    ))
                ) : (
                    <p className="text-xs text-[#7A746A]">No resolved rounds yet</p>
                )}
            </div>
        </div>
    );
}

function ProductionPanel({ gameState }) {
    const history = gameState.history.filter((h) => h.turn > 0);
    const avgEff = history.length > 0
        ? history.reduce((sum, h) => sum + h.efficiency, 0) / history.length
        : 0;
    const totalProd = history.reduce((sum, h) => sum + h.actualProduction, 0);
    const totalScrap = history.reduce((sum, h) => sum + h.scrap, 0);

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
                <SidebarMetric label="Capacity" value={gameState.capacity.toLocaleString()} />
                <SidebarMetric label="Avg efficiency" value={`${(avgEff * 100).toFixed(1)}%`} />
                <SidebarMetric label="Total output" value={totalProd.toLocaleString()} tone="positive" />
                <SidebarMetric label="Total scrap" value={totalScrap.toLocaleString()} tone={totalScrap > 0 ? 'negative' : 'neutral'} />
            </div>

            {gameState.productionMRP && gameState.productionMRP.mpsQuantity > 0 && (
                <SidebarMetric
                    label={`Saved goal (Round ${gameState.productionMRP.targetTurn})`}
                    value={`${gameState.productionMRP.mpsQuantity.toLocaleString()} units`}
                    tone="warning"
                />
            )}

            {history.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs text-[#A69F93]">Recent efficiency</p>
                    {history.slice(-5).map((h, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs">
                            <span className="font-mono text-[#A69F93] w-7">R{h.turn}</span>
                            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-[#4CC38A]"
                                    style={{ width: `${Math.min(100, h.efficiency * 100)}%` }}
                                />
                            </div>
                            <span className="font-mono tabular-nums w-9 text-right text-[#D8D1C4]">
                                {(h.efficiency * 100).toFixed(0)}%
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function SupplyPanel({ gameState }) {
    const pending = gameState.purchasing.pendingOrders || [];
    const arrived = gameState.purchasing.arrivedThisTurn || [];

    return (
        <div className="space-y-3">
            <SidebarMetric
                label="Cumulative spend"
                value={`₺${Math.round(gameState.purchasing.totalCost).toLocaleString()}`}
            />

            {arrived.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs text-[#4CC38A]">Arrived this round</p>
                    {arrived.map((o, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-[#4CC38A]/10 border border-[#4CC38A]/20 text-xs">
                            <p className="font-medium text-[#F4F1EA]">{o.supplierName}</p>
                            <p className="font-mono text-[#A69F93] mt-0.5 tabular-nums">
                                {o.boxes > 0 ? `${o.boxes.toLocaleString()} boxes` : ''}
                                {o.boxes > 0 && o.labels > 0 ? ' · ' : ''}
                                {o.labels > 0 ? `${o.labels.toLocaleString()} labels` : ''}
                            </p>
                        </div>
                    ))}
                </div>
            )}

            <div className="space-y-1.5">
                <p className="text-xs text-[#A69F93]">In transit ({pending.length})</p>
                {pending.length > 0 ? (
                    pending.map((o, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs flex justify-between items-center">
                            <div className="min-w-0">
                                <p className="text-[#F4F1EA] truncate">{o.supplierName}</p>
                                <p className="font-mono text-[#A69F93] text-[11px] tabular-nums">
                                    {o.boxes > 0 ? `${o.boxes.toLocaleString()} box` : `${o.labels.toLocaleString()} lbl`}
                                </p>
                            </div>
                            <span className="font-mono text-xs text-[#E8A44C] shrink-0">R{o.arrivalTurn}</span>
                        </div>
                    ))
                ) : (
                    <p className="text-xs text-[#7A746A]">No shipments in transit</p>
                )}
            </div>
        </div>
    );
}

function DeliveryPanel({ gameState }) {
    const history = gameState.logistics.history;
    const avgEff = history.length > 0
        ? (history.reduce((s, h) => s + h.efficiency, 0) / history.length) * 100
        : 0;

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
                <SidebarMetric label="Total cost" value={`₺${Math.round(gameState.logistics.totalCost).toLocaleString()}`} />
                <SidebarMetric label="Avg efficiency" value={history.length > 0 ? `${avgEff.toFixed(0)}%` : '—'} tone="positive" />
            </div>

            <SidebarMetric
                label="Owned fleet"
                value={`${(gameState.logistics.ownedFleet || []).length} trucks`}
            />

            {history.length > 0 ? (
                <div className="space-y-1.5">
                    <p className="text-xs text-[#A69F93]">Recent dispatches</p>
                    {history.slice(-5).reverse().map((h, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs flex justify-between font-mono tabular-nums">
                            <span className="text-[#A69F93]">R{h.turn}</span>
                            <span className="text-[#F4F1EA]">₺{Math.round(h.transportCost).toLocaleString()}</span>
                            <span className="text-[#4CC38A]">{(h.efficiency * 100).toFixed(0)}%</span>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-xs text-[#7A746A]">No dispatches yet</p>
            )}
        </div>
    );
}

function CrisisPanel({ gameState }) {
    const crises = gameState.crisisLog || [];
    return (
        <div className="space-y-2">
            {crises.length > 0 ? (
                [...crises].reverse().map((c, i) => (
                    <div key={i} className="p-3 rounded-lg bg-[#C23B32]/15 border border-[#C23B32]/30 text-xs">
                        <div className="flex justify-between font-mono text-[#F5B5B0] mb-1">
                            <span>Round {c.turn}</span>
                            <span>{c.role}</span>
                        </div>
                        <p className="font-medium text-white">{c.crisis.name}</p>
                        <p className="text-[#D8D1C4] mt-0.5">{c.crisis.effect}</p>
                    </div>
                ))
            ) : (
                <div className="p-3 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs text-[#A69F93]">
                    No disruptions recorded
                </div>
            )}
        </div>
    );
}

function InvestmentPanel({ gameState }) {
    const inv = gameState.investment;
    const nextVoteTurn = (() => {
        for (let t = gameState.currentTurn; t <= 16; t++) {
            if (t % 4 === 0 && t > (inv.lastVoteTurn || 0)) return t;
        }
        return null;
    })();

    return (
        <div className="space-y-3">
            {inv.activeInvestment ? (
                <div className="p-3.5 rounded-xl bg-[#C84B24]/15 border border-[#C84B24]/40">
                    <div className="flex items-center gap-2 text-white">
                        <Icon name={inv.activeInvestment.iconKey || 'award'} size={16} />
                        <span className="text-sm font-medium">{inv.activeInvestment.name}</span>
                    </div>
                    <p className="text-xs text-[#D8D1C4] mt-1.5 font-mono tabular-nums">
                        Active through Round {inv.activeInvestment.endTurn - 1} ({formatRoundDuration(Math.max(0, inv.activeInvestment.endTurn - gameState.currentTurn))} left)
                    </p>
                </div>
            ) : (
                <div className="p-3 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs text-[#A69F93]">
                    No active strategic investment
                </div>
            )}

            {nextVoteTurn && (
                <SidebarMetric label="Next board vote" value={`After Round ${nextVoteTurn}`} />
            )}

            {inv.history.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs text-[#A69F93]">Past investments</p>
                    {inv.history.map((h, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs flex items-center justify-between gap-2">
                            <span className="text-[#D8D1C4] truncate">{h.name}</span>
                            <span className="font-mono text-[#A69F93] shrink-0">R{h.startTurn}–R{h.endTurn - 1}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
