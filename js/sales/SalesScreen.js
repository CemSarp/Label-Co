// Sales Forecasting Screen
function SalesScreen({ gameState, isSubmitting, onSubmitDecision, onBackToHome }) {
    const [forecastValue, setForecastValue] = useState('');
    const [forecastMethod, setForecastMethod] = useState('moving_average');
    const [strategicChoices, setStrategicChoices] = useState(
        gameState.nextStrategicChoices || getNextStrategicChoices(gameState)
    );
    const [movingAveragePeriods, setMovingAveragePeriods] = useState(3);
    const [smoothingAlpha, setSmoothingAlpha] = useState(SALES_CONFIG.smoothingAlpha);
    const [showMethodDetails, setShowMethodDetails] = useState(false);

    const targetTurn = gameState.currentTurn + 1;
    const totalTurns = getGameTotalTurns(gameState);
    const upcomingEvent = getUpcomingMarketEvent(gameState);
    const salesData = (gameState && gameState.salesData) || {
        demandHistory: SALES_CONFIG.initialDemandHistory,
        forecastHistory: [],
        strategicDecisions: { overall_strategy: 'none' }
    };

    const investmentEffects = getActiveInvestmentEffects(gameState);
    const variabilityReduction = (investmentEffects && investmentEffects.demandVariabilityReduction) || 0;
    const effectiveVariability = Math.max(0.05, SALES_CONFIG.demandVariability - variabilityReduction);
    const volatilityPct = Math.round(effectiveVariability * 100);

    const salesAdvisorHistory = buildSalesAdvisorHistory(gameState, salesData);
    const suggestedForecast = forecastMethod === 'moving_average'
        ? calculateMovingAverage(salesAdvisorHistory, movingAveragePeriods)
        : calculateExponentialSmoothing(salesAdvisorHistory, smoothingAlpha);

    const totalStrategicCost = getTotalStrategicCost(strategicChoices);
    const priceMultiplier = getPriceMultiplier(strategicChoices);
    const parsedForecast = Math.max(0, Math.round(Number(forecastValue) || 0));
    const potentialRevenue = parsedForecast > 0
        ? Math.round(parsedForecast * SALES_CONFIG.basePrice * priceMultiplier)
        : 0;

    const currentForecast = gameState.currentDemandForecast || gameState.systemRequirement;
    const visibleDemandHistory = salesData.demandHistory.slice(-5);

    const seriesBars = [
        ...visibleDemandHistory.map((record, index) => ({
            key: `hist-${index}`,
            value: record.demand,
            topLabel: `R-${visibleDemandHistory.length - index}`,
            subLabel: 'Actual',
            kind: 'history'
        })),
        {
            key: 'current',
            value: currentForecast,
            topLabel: `R${gameState.currentTurn}`,
            subLabel: 'Locked',
            kind: 'current'
        },
        {
            key: 'suggested',
            value: suggestedForecast,
            topLabel: `R${targetTurn}`,
            subLabel: 'Advisor',
            kind: 'suggested'
        },
        ...(parsedForecast > 0
            ? [{
                key: 'yours',
                value: parsedForecast,
                topLabel: `R${targetTurn}`,
                subLabel: 'Your plan',
                kind: 'yours'
            }]
            : [])
    ];

    const chartValues = seriesBars.map((b) => b.value).filter((v) => v > 0);
    const maxVal = Math.max(...chartValues, 100);
    const minVal = Math.max(0, Math.floor((Math.min(...chartValues, maxVal) * 0.75) / 100) * 100);
    const chartTop = Math.ceil((maxVal * 1.12) / 100) * 100;
    const chartRange = Math.max(100, chartTop - minVal);
    const getBarHeight = (value) => Math.max(24, Math.round(((value - minVal) / chartRange) * 200));

    const handleSubmit = () => {
        if (parsedForecast > 0 && !isSubmitting) {
            onSubmitDecision({
                forecast: parsedForecast,
                forecastMethod,
                strategicChoices,
                targetTurn
            });
        }
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <ModuleHeader
                title="Sales & Forecasting"
                iconKey="trendingUp"
                accentColor="#1F7A6B"
                currentTurn={gameState.currentTurn}
                totalTurns={totalTurns}
                subtitle={`Forecast Round ${targetTurn} demand and set next round's market strategy`}
                onBack={onBackToHome}
            />

            {upcomingEvent && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/30 flex items-center gap-2.5 text-sm text-[#7A4406]">
                    <Icon name="alert" size={16} className="text-[#B4690E] shrink-0" />
                    <span>
                        <strong>Round {upcomingEvent.round} Bulletin — {upcomingEvent.title}:</strong> {upcomingEvent.summary}
                    </span>
                </div>
            )}

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-enter">
                {/* Left Column: Market Brief & Finished Stock */}
                <div className="lg:col-span-3 space-y-5">
                    <div className="surface-card rounded-2xl p-5">
                        <h2 className="font-display text-base font-medium text-[#1C1B18] mb-3.5">
                            Market parameters
                        </h2>
                        <dl className="divide-y divide-[#1C1B18]/10 text-sm">
                            <div className="py-2 flex justify-between items-center">
                                <dt className="text-[#57524A]">Market growth</dt>
                                <dd className="font-mono font-medium text-[#1E7E4E] tabular-nums">
                                    +{(SALES_CONFIG.marketGrowthRate * 100).toFixed(1)}% / round
                                </dd>
                            </div>
                            <div className="py-2 flex justify-between items-center">
                                <dt className="text-[#57524A]">Base price</dt>
                                <dd className="font-mono font-medium text-[#1C1B18] tabular-nums">
                                    ₺{SALES_CONFIG.basePrice}
                                </dd>
                            </div>
                            <div className="py-2 flex justify-between items-center">
                                <dt className="text-[#57524A]">Demand volatility</dt>
                                <dd className="font-mono font-medium text-[#B4690E] tabular-nums">
                                    ±{volatilityPct}%
                                    {variabilityReduction > 0 && (
                                        <span className="ml-1 text-[11px] text-[#1E7E4E]">(boosted)</span>
                                    )}
                                </dd>
                            </div>
                            <div className="py-2 flex justify-between items-center">
                                <dt className="text-[#57524A]">Current Round Forecast</dt>
                                <dd className="font-mono font-medium text-[#1F7A6B] tabular-nums">
                                    {currentForecast.toLocaleString()}
                                </dd>
                            </div>
                            <div className="py-2 flex justify-between items-center">
                                <dt className="text-[#57524A]">Planning target</dt>
                                <dd className="font-mono font-medium text-[#1C1B18] tabular-nums">
                                    Round {targetTurn}
                                </dd>
                            </div>
                        </dl>
                    </div>

                    <div className="surface-card rounded-2xl p-5">
                        <p className="text-xs text-[#7A746A]">Finished goods available</p>
                        <p className="font-mono text-2xl font-medium text-[#1E7E4E] tabular-nums mt-1">
                            {gameState.inventory.finishedProducts.toLocaleString()} <span className="text-sm font-sans text-[#7A746A]">units</span>
                        </p>
                        <p className="text-xs text-[#57524A] mt-2 leading-relaxed">
                            Current round deliveries use the locked forecast ({currentForecast.toLocaleString()} units). Your forecast sets next round's baseline.
                        </p>
                    </div>

                    <RoleInfoPanel role="Sales" title="How Sales works">
                        <p>
                            Sales does not change this round's demand. This round already has a locked forecast and Logistics will distribute against that current demand.
                        </p>
                        <p className="mt-2">
                            Your forecast and strategy are saved for Round {targetTurn}. When the round advances, that saved forecast becomes the active demand forecast used by Production, Purchasing, Logistics, and the forecast accuracy score.
                        </p>
                    </RoleInfoPanel>
                </div>

                {/* Middle Column: Demand Chart & Market Strategy */}
                <div className="lg:col-span-5 space-y-5">
                    {/* Crafted Demand Chart */}
                    <div className="surface-card rounded-2xl p-6">
                        <div className="flex items-center justify-between gap-3 mb-4">
                            <div>
                                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                    Demand trajectory
                                </h2>
                                <p className="text-xs text-[#7A746A]">
                                    Last 5 realized rounds, active forecast, and Round {targetTurn} plan
                                </p>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-[#57524A]">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-[#D4CCBE]"></span> Actual
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-[#1F7A6B]"></span> Locked
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-[#C84B24]"></span> Your plan
                                </span>
                            </div>
                        </div>

                        <div className="relative rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/10 px-4 pt-6 pb-4">
                            {/* Reference grid lines */}
                            <div className="pointer-events-none absolute inset-x-3 top-6 bottom-14 flex flex-col justify-between">
                                {[chartTop, Math.round((chartTop + minVal) / 2), minVal].map((tick, idx) => (
                                    <div key={idx} className="flex items-center gap-1.5">
                                        <span className="font-mono text-[10px] text-[#7A746A] w-8 text-right tabular-nums">
                                            {tick}
                                        </span>
                                        <div className="flex-1 border-t border-dashed border-[#1C1B18]/10" />
                                    </div>
                                ))}
                            </div>

                            <div className="relative flex items-end justify-between gap-1.5 pl-9 h-[244px]">
                                {seriesBars.map((bar) => {
                                    const barStyle =
                                        bar.kind === 'history'
                                            ? 'bg-[#CFC7B8]'
                                            : bar.kind === 'current'
                                                ? 'bg-[#1F7A6B]'
                                                : bar.kind === 'suggested'
                                                    ? 'bg-[#FDFBF7] border-2 border-dashed border-[#1F7A6B]'
                                                    : 'bg-[#C84B24]';

                                    const valueColor =
                                        bar.kind === 'yours'
                                            ? 'text-[#C84B24]'
                                            : bar.kind === 'current' || bar.kind === 'suggested'
                                                ? 'text-[#1F7A6B]'
                                                : 'text-[#57524A]';

                                    return (
                                        <div key={bar.key} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full">
                                            <span className={`font-mono text-[10px] font-medium tabular-nums mb-1.5 whitespace-nowrap ${valueColor}`}>
                                                {bar.value.toLocaleString()}
                                            </span>
                                            <div
                                                className={`w-full max-w-[38px] rounded-t-md transition-[height] duration-200 ${barStyle}`}
                                                style={{ height: `${getBarHeight(bar.value)}px` }}
                                            />
                                            <div className="mt-2 text-center leading-tight">
                                                <span className="font-mono text-[10px] text-[#1C1B18] block">{bar.topLabel}</span>
                                                <span className="text-[9.5px] text-[#7A746A] block truncate">{bar.subLabel}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Market Strategy */}
                    <div className="surface-card rounded-2xl p-6">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Market strategy for Round {targetTurn}
                        </h2>
                        <p className="text-xs text-[#7A746A] mt-0.5 mb-4">
                            Applies next round across demand volume, selling price, scrap reduction, and transport discount
                        </p>

                        <div className="space-y-2.5">
                            {STRATEGIC_DECISIONS.map((decision) =>
                                decision.options.map((option) => {
                                    const selected = strategicChoices[decision.id] === option.value;
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            onClick={() =>
                                                setStrategicChoices({
                                                    ...strategicChoices,
                                                    [decision.id]: option.value
                                                })
                                            }
                                            className={`w-full p-4 rounded-xl border text-left transition-[border-color,background-color] duration-150 ${
                                                selected
                                                    ? 'border-[#1F7A6B] bg-[#EEF7F5] ring-1 ring-[#1F7A6B]'
                                                    : 'border-[#1C1B18]/10 bg-[#FDFBF7] hover:border-[#1C1B18]/30'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-sm font-medium text-[#1C1B18]">{option.label}</p>
                                                    <p className="text-xs text-[#57524A] mt-1 leading-relaxed">{option.effect}</p>
                                                </div>
                                                <span className="font-mono text-xs font-medium tabular-nums shrink-0 text-[#57524A]">
                                                    {option.cost > 0 ? `₺${option.cost.toLocaleString()}` : '₺0'}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column: Forecast Method, Entry & Submit */}
                <div className="lg:col-span-4 space-y-5">
                    <div className="surface-card rounded-2xl p-5">
                        <div className="flex items-center justify-between mb-3.5">
                            <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                Forecasting advisor
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowMethodDetails(!showMethodDetails)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C84B24] hover:underline"
                            >
                                <Icon name="sliders" size={14} />
                                <span>{showMethodDetails ? 'Hide parameters' : 'Tune parameters'}</span>
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => setForecastMethod('moving_average')}
                                className={`p-3.5 rounded-xl border text-left transition-colors ${
                                    forecastMethod === 'moving_average'
                                        ? 'border-[#1C1B18] bg-[#1C1B18] text-[#F4F1EA]'
                                        : 'border-[#1C1B18]/10 bg-[#F4F1EA] text-[#1C1B18] hover:border-[#1C1B18]/30'
                                }`}
                            >
                                <p className="text-sm font-medium">Moving average</p>
                                <p className={`text-xs mt-0.5 font-mono tabular-nums ${forecastMethod === 'moving_average' ? 'text-[#A69F93]' : 'text-[#7A746A]'}`}>
                                    N = {movingAveragePeriods} rounds
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setForecastMethod('exponential_smoothing')}
                                className={`p-3.5 rounded-xl border text-left transition-colors ${
                                    forecastMethod === 'exponential_smoothing'
                                        ? 'border-[#1C1B18] bg-[#1C1B18] text-[#F4F1EA]'
                                        : 'border-[#1C1B18]/10 bg-[#F4F1EA] text-[#1C1B18] hover:border-[#1C1B18]/30'
                                }`}
                            >
                                <p className="text-sm font-medium">Exp. smoothing</p>
                                <p className={`text-xs mt-0.5 font-mono tabular-nums ${forecastMethod === 'exponential_smoothing' ? 'text-[#A69F93]' : 'text-[#7A746A]'}`}>
                                    α = {smoothingAlpha.toFixed(1)}
                                </p>
                            </button>
                        </div>

                        {showMethodDetails && (
                            <div className="mt-3.5 p-3.5 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/10 space-y-2.5">
                                {forecastMethod === 'moving_average' ? (
                                    <>
                                        <div className="flex justify-between text-xs">
                                            <label htmlFor="ma-slider" className="font-medium text-[#1C1B18]">Window (N)</label>
                                            <span className="font-mono tabular-nums text-[#57524A]">{movingAveragePeriods} rounds</span>
                                        </div>
                                        <input
                                            id="ma-slider"
                                            type="range"
                                            min="1"
                                            max="10"
                                            value={movingAveragePeriods}
                                            onChange={(e) => setMovingAveragePeriods(parseInt(e.target.value, 10))}
                                            className="w-full"
                                        />
                                        <p className="font-mono text-[11px] text-[#57524A]">
                                            F(t+1) = Sum of last {movingAveragePeriods} periods / {movingAveragePeriods}
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex justify-between text-xs">
                                            <label htmlFor="alpha-slider" className="font-medium text-[#1C1B18]">Smoothing factor (α)</label>
                                            <span className="font-mono tabular-nums text-[#57524A]">{smoothingAlpha.toFixed(1)}</span>
                                        </div>
                                        <input
                                            id="alpha-slider"
                                            type="range"
                                            min="0.1"
                                            max="1.0"
                                            step="0.1"
                                            value={smoothingAlpha}
                                            onChange={(e) => setSmoothingAlpha(parseFloat(e.target.value))}
                                            className="w-full"
                                        />
                                        <p className="font-mono text-[11px] text-[#57524A]">
                                            F(t+1) = α × D(t) + (1 − α) × F(t)
                                        </p>
                                    </>
                                )}
                            </div>
                        )}

                        <div className="mt-3.5 p-3.5 rounded-xl bg-[#EEF7F5] border border-[#1F7A6B]/20 flex items-center justify-between gap-3">
                            <div>
                                <p className="text-xs text-[#1F7A6B]">Advisor estimate</p>
                                <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums">
                                    {suggestedForecast.toLocaleString()} units
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setForecastValue(String(suggestedForecast))}
                                className="px-3 py-1.5 rounded-lg bg-[#1F7A6B] text-white text-xs font-medium hover:bg-[#186357] active:scale-[0.98] transition-[background-color,transform] duration-150"
                            >
                                Apply value
                            </button>
                        </div>
                    </div>

                    {/* Forecast Entry */}
                    <div className="surface-card rounded-2xl p-5 space-y-4">
                        <div>
                            <label htmlFor="sales-forecast-input" className="font-display text-base font-medium text-[#1C1B18] block">
                                Demand forecast for Round {targetTurn}
                            </label>
                            <p className="text-xs text-[#7A746A] mt-0.5">
                                Expected band: {Math.floor(suggestedForecast * (1 - effectiveVariability)).toLocaleString()} – {Math.ceil(suggestedForecast * (1 + effectiveVariability)).toLocaleString()} units
                            </p>
                        </div>

                        <input
                            id="sales-forecast-input"
                            type="number"
                            value={forecastValue}
                            onChange={(e) => setForecastValue(e.target.value)}
                            className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-4 py-3 font-mono text-xl font-medium text-[#1C1B18] tabular-nums focus:bg-[#FDFBF7]"
                            placeholder={String(suggestedForecast)}
                            min="1"
                        />

                        {parsedForecast > 0 && (
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-1.5 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-[#57524A]">Projected revenue</span>
                                    <span className="font-mono font-medium text-[#1E7E4E] tabular-nums">
                                        ₺{potentialRevenue.toLocaleString()}
                                    </span>
                                </div>
                                <div className="flex justify-between text-xs text-[#7A746A]">
                                    <span>Unit selling price</span>
                                    <span className="font-mono tabular-nums">
                                        ₺{(SALES_CONFIG.basePrice * priceMultiplier).toFixed(2)} / unit
                                    </span>
                                </div>
                                <div className="flex justify-between text-xs text-[#7A746A]">
                                    <span>Strategy fee (next round)</span>
                                    <span className="font-mono tabular-nums">
                                        ₺{totalStrategicCost.toLocaleString()}
                                    </span>
                                </div>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={parsedForecast <= 0 || Boolean(isSubmitting)}
                            className={`w-full py-3.5 px-5 rounded-xl font-medium text-base inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ${
                                parsedForecast > 0 && !isSubmitting
                                    ? 'bg-[#C84B24] hover:bg-[#A93D1B] text-white active:scale-[0.98]'
                                    : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                            }`}
                        >
                            <span>
                                {isSubmitting
                                    ? 'Submitting forecast...'
                                    : parsedForecast > 0
                                        ? 'Submit Round ' + targetTurn + ' forecast'
                                        : 'Enter forecast units'}
                            </span>
                            {parsedForecast > 0 && !isSubmitting && <Icon name="arrowRight" size={17} />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
