// Logistics Screen (VRP Mode) — Owned Fleet, Clarke-Wright Routing & Strategic Purchase
function LogisticsScreen({ gameState, isSubmitting, onSubmitDecision, onBackToHome }) {
    const depot = LOGISTICS_CONFIG.depot;
    const maxRouteHours = LOGISTICS_CONFIG.maxRouteHours || 40;
    const truckTypes = LOGISTICS_CONFIG.truckTypes;

    const defaultOwnedFleet = [
        { id: 'default-big-1', type: 'big', label: 'Big Truck #1' },
        { id: 'default-small-1', type: 'small', label: 'Small Truck #1' }
    ];
    const [ownedFleet] = React.useState(
        (gameState.logistics && gameState.logistics.ownedFleet) || defaultOwnedFleet
    );

    const [selectedTruckId, setSelectedTruckId] = React.useState(null);
    const [selectedCustomers, setSelectedCustomers] = React.useState([]);
    const [vehicleSpeed, setVehicleSpeed] = React.useState(70);
    const [deployedFleet, setDeployedFleet] = React.useState([]);
    const [editingDeployId, setEditingDeployId] = React.useState(null);
    const [isAutoSuggested, setIsAutoSuggested] = React.useState(false);
    const [purchasedThisTurn, setPurchasedThisTurn] = React.useState([]);
    const [truckPurchaseCost, setTruckPurchaseCost] = React.useState(0);
    const [feedback, setFeedback] = React.useState('');
    const [confirmEmptySubmit, setConfirmEmptySubmit] = React.useState(false);

    const garageFleet = [...ownedFleet, ...purchasedThisTurn];
    const selectedOwned = garageFleet.find((t) => t.id === selectedTruckId) || null;
    const selectedSpecs = selectedOwned ? truckTypes[selectedOwned.type] : null;
    const maxStops = selectedSpecs ? selectedSpecs.maxStops : 0;
    const vehicleCapacity = selectedSpecs ? selectedSpecs.capacity : 0;

    const activeCustomers = React.useMemo(() => {
        const activeMap = gameState.activeDemands || {};
        return LOGISTICS_CUSTOMERS.map((c) => ({
            ...c,
            demand: activeMap[c.id] || 0
        }));
    }, [gameState.activeDemands]);

    const totalDemand = activeCustomers
        .filter((c) => selectedCustomers.includes(c.id))
        .reduce((sum, c) => sum + c.demand, 0);
    const currentDemandToDistribute = activeCustomers.reduce((sum, c) => sum + c.demand, 0);
    const futureSalesForecast = gameState.nextDemandForecast || gameState.currentDemandForecast || gameState.systemRequirement || 0;

    const currentStats = selectedOwned
        ? LogisticsRouter.evaluateRoute(selectedOwned.type, selectedCustomers, activeCustomers, vehicleSpeed, depot)
        : { distance: 0, cost: 0, speedFactor: 1, routeHours: 0, isOverTime: false, maxRouteHours };

    const activeLogisticsDiscount = LogisticsRouter.getActiveLogisticsDiscount(gameState);
    const eventLogisticsMultiplier = LogisticsRouter.getActiveLogisticsEventMultiplier(gameState);
    const advisorEnabled = isAdvisorEnabled(gameState);
    const totalTurns = getGameTotalTurns(gameState);
    const activeEvent = getActiveMarketEvent(gameState);
    const rawFleetCost = deployedFleet.reduce((sum, t) => sum + t.cost, 0);
    const discountedRouteCost = Math.round(rawFleetCost * (1 - activeLogisticsDiscount) * eventLogisticsMultiplier);
    const totalUnitsDelivered = deployedFleet.reduce((sum, t) => sum + t.delivered, 0);
    const totalDemandTarget = currentDemandToDistribute || gameState.currentDemandForecast || gameState.systemRequirement || 1800;

    const theoreticalMinCost = (totalUnitsDelivered / 2000) * 15000;
    const efficiency = rawFleetCost > 0 ? Math.min(1, theoreticalMinCost / rawFleetCost) : null;

    const assignedCustomers = React.useMemo(() => {
        const ids = new Set();
        deployedFleet.forEach((t) => {
            if (t.deployId !== editingDeployId) {
                t.route.forEach((id) => ids.add(id));
            }
        });
        return ids;
    }, [deployedFleet, editingDeployId]);

    const deployedOwnedIds = React.useMemo(() => {
        return new Set(
            deployedFleet
                .filter((t) => t.deployId !== editingDeployId)
                .map((t) => t.ownedId)
        );
    }, [deployedFleet, editingDeployId]);

    const toggleCustomer = (id) => {
        setFeedback('');
        if (!selectedOwned) {
            setFeedback('Select a truck from your garage first before clicking cities on the map.');
            return;
        }
        setIsAutoSuggested(false);

        if (selectedCustomers.includes(id)) {
            setSelectedCustomers((prev) => prev.filter((cId) => cId !== id));
            return;
        }

        const check = LogisticsRouter.validateStopAddition({
            truckType: selectedOwned.type,
            currentRoute: selectedCustomers,
            candidateId: id,
            customers: activeCustomers,
            assignedCustomers,
            speed: vehicleSpeed,
            depot
        });

        if (!check.ok) {
            setFeedback(check.reason);
            return;
        }

        setSelectedCustomers((prev) => [...prev, id]);
    };

    const handleSelectOwnedTruck = (truck) => {
        setFeedback('');
        setConfirmEmptySubmit(false);
        if (selectedTruckId === truck.id) {
            setSelectedTruckId(null);
            setSelectedCustomers([]);
            setEditingDeployId(null);
            setIsAutoSuggested(false);
            return;
        }
        const existing = deployedFleet.find((d) => d.ownedId === truck.id);
        if (existing) {
            setSelectedTruckId(truck.id);
            setSelectedCustomers([...existing.route]);
            setEditingDeployId(existing.deployId);
            setVehicleSpeed(existing.speed);
            setIsAutoSuggested(false);
        } else {
            const suggested = advisorEnabled
                ? LogisticsRouter.suggestRouteClarkeWright(
                    truck.type,
                    activeCustomers,
                    assignedCustomers,
                    vehicleSpeed,
                    depot
                )
                : [];
            setSelectedTruckId(truck.id);
            setSelectedCustomers(suggested);
            setEditingDeployId(null);
            setIsAutoSuggested(advisorEnabled && suggested.length > 0);
        }
    };

    const canSaveRoute = Boolean(selectedOwned && selectedCustomers.length > 0 && !currentStats.isOverTime);

    const handleSaveToFleet = () => {
        if (!selectedOwned || selectedCustomers.length === 0) return;
        const stats = LogisticsRouter.evaluateRoute(
            selectedOwned.type,
            selectedCustomers,
            activeCustomers,
            vehicleSpeed,
            depot
        );
        if (stats.isOverTime) {
            setFeedback(`Route takes ${stats.routeHours.toFixed(1)}h, exceeding the ${maxRouteHours}h limit. Increase speed or remove a stop.`);
            return;
        }

        const newEntry = {
            deployId: editingDeployId || Date.now(),
            ownedId: selectedOwned.id,
            type: selectedOwned.type,
            label: selectedOwned.label,
            speed: vehicleSpeed,
            route: [...selectedCustomers],
            cost: stats.cost,
            distance: stats.distance,
            delivered: totalDemand
        };

        if (editingDeployId) {
            setDeployedFleet((prev) => prev.map((t) => (t.deployId === editingDeployId ? newEntry : t)));
        } else {
            setDeployedFleet((prev) => [...prev, newEntry]);
        }

        setSelectedTruckId(null);
        setSelectedCustomers([]);
        setEditingDeployId(null);
        setIsAutoSuggested(false);
        setFeedback('');
        setConfirmEmptySubmit(false);
    };

    const handleEditDeployed = (deployed) => {
        setFeedback('');
        setSelectedTruckId(deployed.ownedId);
        setSelectedCustomers([...deployed.route]);
        setEditingDeployId(deployed.deployId);
        setVehicleSpeed(deployed.speed);
        setIsAutoSuggested(false);
    };

    const handleRemoveDeployed = (deployId) => {
        setDeployedFleet((prev) => prev.filter((t) => t.deployId !== deployId));
        if (editingDeployId === deployId) {
            setEditingDeployId(null);
            setSelectedTruckId(null);
            setSelectedCustomers([]);
            setIsAutoSuggested(false);
        }
    };

    const handleBuyTruck = (type) => {
        const specs = truckTypes[type];
        const cost = specs.purchaseCost || 0;
        const countOfType =
            ownedFleet.filter((t) => t.type === type).length +
            purchasedThisTurn.filter((t) => t.type === type).length;
        const newTruck = {
            id: `bought-${type}-${Date.now()}`,
            type,
            label: `${specs.name} #${countOfType + 1}`
        };
        setPurchasedThisTurn((prev) => [...prev, newTruck]);
        setTruckPurchaseCost((prev) => prev + cost);
    };

    // Cleanly removes any deployed route or active selection tied to a canceled purchase
    const handleCancelPurchase = (truckId) => {
        const truck = purchasedThisTurn.find((t) => t.id === truckId);
        if (!truck) return;
        const cost = truckTypes[truck.type].purchaseCost || 0;
        setPurchasedThisTurn((prev) => prev.filter((t) => t.id !== truckId));
        setTruckPurchaseCost((prev) => Math.max(0, prev - cost));
        setDeployedFleet((prev) => prev.filter((d) => d.ownedId !== truckId));
        if (selectedTruckId === truckId) {
            setSelectedTruckId(null);
            setSelectedCustomers([]);
            setEditingDeployId(null);
            setIsAutoSuggested(false);
        }
    };

    const submitFinalPlan = () => {
        const newOwnedFleet = [...ownedFleet, ...purchasedThisTurn];
        onSubmitDecision({
            fleet: deployedFleet,
            transportCost: rawFleetCost,
            totalDelivered: totalUnitsDelivered,
            totalDemandTarget,
            efficiency,
            truckPurchaseCost,
            newOwnedFleet
        });
    };

    const handleSubmit = () => {
        if (isSubmitting) return;
        if (deployedFleet.length === 0 && !confirmEmptySubmit) {
            setConfirmEmptySubmit(true);
            setFeedback('No trucks are deployed. Submitting now leaves all demand unmet with a ₺10/unit penalty. Click submit again to confirm.');
            return;
        }
        submitFinalPlan();
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <ModuleHeader
                title="Logistics & Dispatch"
                iconKey="truck"
                accentColor="#C84B24"
                currentTurn={gameState.currentTurn}
                totalTurns={totalTurns}
                subtitle={`Assign routes across Turkey using your ${garageFleet.length}-truck fleet`}
                onBack={onBackToHome}
            />

            {activeEvent && activeEvent.effects && activeEvent.effects.logisticsCostMultiplier && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 flex items-center gap-2.5 text-sm text-[#8F241D]">
                    <Icon name="alert" size={16} className="shrink-0" />
                    <span>
                        <strong>Active Event — {activeEvent.title}:</strong> {activeEvent.summary}
                    </span>
                </div>
            )}

            {feedback && (
                <div className="max-w-7xl mx-auto mb-5 px-4 py-3 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/30 flex items-center justify-between gap-3 text-sm text-[#7A4406]">
                    <div className="flex items-center gap-2.5">
                        <Icon name="alert" size={16} className="text-[#B4690E] shrink-0" />
                        <span>{feedback}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => { setFeedback(''); setConfirmEmptySubmit(false); }}
                        className="text-xs font-medium underline shrink-0"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-enter">
                {/* Left Column: Garage, Speed, Deployed Fleet & Purchases */}
                <div className="lg:col-span-4 space-y-5">
                    {/* Demand Timing */}
                    <div className="surface-card rounded-2xl p-5 space-y-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Delivery demand
                        </h2>
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-3.5 rounded-xl bg-[#FCEEE9] border border-[#C84B24]/20">
                                <p className="text-xs text-[#C84B24]">Distribute now</p>
                                <p className="font-mono text-2xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {currentDemandToDistribute.toLocaleString()}
                                </p>
                                <p className="text-[11px] text-[#7A746A]">active city units</p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                <p className="text-xs text-[#7A746A]">Next forecast</p>
                                <p className="font-mono text-2xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                                    {futureSalesForecast.toLocaleString()}
                                </p>
                                <p className="text-[11px] text-[#7A746A]">for fleet sizing</p>
                            </div>
                        </div>
                        <div className="flex justify-between text-xs text-[#57524A] pt-1">
                            <span>Finished stock ready to ship</span>
                            <span className="font-mono font-medium text-[#1E7E4E] tabular-nums">
                                {gameState.inventory.finishedProducts.toLocaleString()} units
                            </span>
                        </div>
                    </div>

                    {/* Garage & Route Builder */}
                    <div className="surface-card rounded-2xl p-5 space-y-4">
                        <div>
                            <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                Fleet garage ({garageFleet.length})
                            </h2>
                            <p className="text-xs text-[#7A746A] mt-0.5">
                                Pick a truck to auto-suggest a Clarke-Wright route, then customize stops on the map
                            </p>
                        </div>

                        <div className="space-y-2">
                            {garageFleet.map((truck) => {
                                const specs = truckTypes[truck.type];
                                const isSelected = selectedTruckId === truck.id;
                                const isDeployed = deployedOwnedIds.has(truck.id);
                                const isBought = purchasedThisTurn.some((t) => t.id === truck.id);
                                return (
                                    <button
                                        key={truck.id}
                                        type="button"
                                        onClick={() => handleSelectOwnedTruck(truck)}
                                        className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-colors ${
                                            isSelected
                                                ? 'border-[#C84B24] bg-[#FDF7F4] ring-1 ring-[#C84B24]'
                                                : isDeployed
                                                    ? 'border-[#1E7E4E]/35 bg-[#E8F5EE]/70'
                                                    : 'border-[#1C1B18]/10 bg-[#FDFBF7] hover:border-[#1C1B18]/30'
                                        }`}
                                    >
                                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isSelected ? 'bg-[#C84B24] text-white' : isDeployed ? 'bg-[#1E7E4E] text-white' : 'bg-[#EBE5D9] text-[#1C1B18]'}`}>
                                            <Icon name={specs.iconKey || 'truck'} size={17} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium text-[#1C1B18] truncate">{truck.label}</p>
                                            <p className="font-mono text-[11px] text-[#7A746A] tabular-nums">
                                                {specs.capacity} cap · {specs.maxStops} stops
                                            </p>
                                        </div>
                                        <span className={`stamp-badge text-[11px] px-2 py-0.5 rounded-md shrink-0 ${
                                            isSelected
                                                ? 'bg-[#C84B24] text-white'
                                                : isDeployed
                                                    ? 'bg-[#E8F5EE] text-[#1E7E4E]'
                                                    : isBought
                                                        ? 'bg-[#FDF3E3] text-[#B4690E]'
                                                        : 'bg-[#EBE5D9] text-[#7A746A]'
                                        }`}>
                                            {isSelected ? 'Editing' : isDeployed ? 'Deployed' : isBought ? 'New' : 'Idle'}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {selectedOwned && (
                            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-3">
                                <div className="flex justify-between text-xs">
                                    <span className="text-[#57524A]">Stops ({selectedOwned.label})</span>
                                    <span className="font-mono font-medium tabular-nums text-[#1C1B18]">
                                        {selectedCustomers.length} / {maxStops}
                                    </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-[#DFD7C8] overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-[#C84B24]"
                                        style={{ width: `${(selectedCustomers.length / Math.max(1, maxStops)) * 100}%` }}
                                    />
                                </div>

                                {/* Speed Slider */}
                                <div className="pt-1">
                                    <div className="flex justify-between text-xs mb-1">
                                        <label htmlFor="speed-slider" className="text-[#57524A]">Cruise speed</label>
                                        <span className="font-mono font-medium text-[#1C1B18] tabular-nums">
                                            {vehicleSpeed} km/h ({vehicleSpeed >= 70 ? '+' : ''}{((currentStats.speedFactor - 1) * 100).toFixed(0)}% fuel)
                                        </span>
                                    </div>
                                    <input
                                        id="speed-slider"
                                        type="range"
                                        min="40"
                                        max="100"
                                        value={vehicleSpeed}
                                        onChange={(e) => setVehicleSpeed(Number(e.target.value))}
                                        className="w-full"
                                    />
                                </div>

                                {currentStats.isOverTime && (
                                    <p className="text-xs text-[#C23B32] font-medium">
                                        Exceeds {maxRouteHours}h limit ({currentStats.routeHours.toFixed(1)}h). Increase speed or remove a stop before deploying.
                                    </p>
                                )}

                                <div className="flex gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={handleSaveToFleet}
                                        disabled={!canSaveRoute}
                                        className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
                                            canSaveRoute
                                                ? 'bg-[#1E7E4E] hover:bg-[#17653E] text-white'
                                                : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                                        }`}
                                    >
                                        {editingDeployId ? 'Update route' : 'Deploy truck'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedTruckId(null);
                                            setSelectedCustomers([]);
                                            setEditingDeployId(null);
                                            setIsAutoSuggested(false);
                                        }}
                                        className="px-3.5 py-2.5 rounded-lg bg-[#EBE5D9] text-[#57524A] text-sm font-medium hover:bg-[#DFD7C8]"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Deployed Fleet List */}
                    <div className="surface-card rounded-2xl p-5 space-y-3">
                        <h2 className="font-display text-base font-medium text-[#1C1B18]">
                            Deployed routes ({deployedFleet.length})
                        </h2>
                        {deployedFleet.length === 0 ? (
                            <p className="text-xs text-[#7A746A] p-4 rounded-xl bg-[#F4F1EA] text-center">
                                No trucks dispatched yet. Select a truck above to build its route.
                            </p>
                        ) : (
                            <div className="space-y-2.5 max-h-64 overflow-y-auto">
                                {deployedFleet.map((truck) => (
                                    <div key={truck.deployId} className="p-3.5 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/10">
                                        <div className="flex items-start justify-between gap-2 mb-2">
                                            <div>
                                                <p className="text-sm font-medium text-[#1C1B18]">{truck.label}</p>
                                                <p className="font-mono text-[11px] text-[#57524A] tabular-nums">
                                                    {truck.route.length} stops · {Math.round(truck.delivered)}u · ₺{Math.round(truck.cost).toLocaleString()}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleEditDeployed(truck)}
                                                    className="text-xs font-medium text-[#265C9B] hover:underline"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveDeployed(truck.deployId)}
                                                    className="text-xs font-medium text-[#C23B32] hover:underline"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {truck.route.map((rId) => {
                                                const cust = activeCustomers.find((c) => c.id === rId);
                                                return (
                                                    <span key={rId} className="text-[11px] px-2 py-0.5 rounded bg-[#FDFBF7] border border-[#1C1B18]/10 text-[#57524A]">
                                                        {cust ? cust.name : rId}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Fleet Purchase */}
                    <div className="surface-card rounded-2xl p-5 space-y-3.5">
                        <div>
                            <h2 className="font-display text-base font-medium text-[#1C1B18]">
                                Expand permanent fleet
                            </h2>
                            <p className="text-xs text-[#7A746A] mt-0.5">
                                Purchased trucks join your garage immediately and stay for all future rounds
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            {['small', 'big'].map((type) => {
                                const spec = truckTypes[type];
                                return (
                                    <button
                                        key={type}
                                        type="button"
                                        onClick={() => handleBuyTruck(type)}
                                        className="p-3.5 rounded-xl border border-[#1C1B18]/10 bg-[#F4F1EA] hover:border-[#1C1B18]/35 text-left transition-colors"
                                    >
                                        <div className="flex items-center justify-between mb-1.5">
                                            <Icon name={spec.iconKey || 'truck'} size={16} className="text-[#1C1B18]" />
                                            <Icon name="plus" size={14} className="text-[#C84B24]" />
                                        </div>
                                        <p className="text-sm font-medium text-[#1C1B18]">{spec.name}</p>
                                        <p className="font-mono text-xs font-medium text-[#C84B24] tabular-nums">
                                            ₺{spec.purchaseCost.toLocaleString()}
                                        </p>
                                        <p className="font-mono text-[10px] text-[#7A746A] mt-0.5">
                                            {spec.capacity} cap · {spec.maxStops} stops
                                        </p>
                                    </button>
                                );
                            })}
                        </div>

                        {purchasedThisTurn.length > 0 && (
                            <div className="space-y-1.5 pt-2 border-t border-[#1C1B18]/10">
                                {purchasedThisTurn.map((t) => (
                                    <div key={t.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-[#FDF3E3]">
                                        <span className="font-medium text-[#1C1B18]">{t.label}</span>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-[#7A4406] tabular-nums">
                                                ₺{truckTypes[t.type].purchaseCost.toLocaleString()}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleCancelPurchase(t.id)}
                                                className="text-[#C23B32] hover:underline font-medium"
                                            >
                                                Undo
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <RoleInfoPanel role="Logistics" title="How Logistics works">
                        <p>
                            Logistics delivers only this round's active demand from existing finished-goods stock. Each truck leaves Company Base, visits its stops in sequence, and returns to base within the 40-hour time cap.
                        </p>
                        <p className="mt-2 font-mono text-xs">
                            Cost = Base + Distance × Rate × (1 + (Speed − 70) / 100)
                        </p>
                    </RoleInfoPanel>
                </div>

                {/* Right Column (8 cols): Interactive Map + Payload/Summary */}
                <div className="lg:col-span-8 space-y-5">
                    <div className="surface-card rounded-2xl p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2.5">
                                    <h2 className="font-display text-lg font-medium text-[#1C1B18]">
                                        Anatolian route map
                                    </h2>
                                    {isAutoSuggested && (
                                        <span className="stamp-badge text-[11px] px-2 py-0.5 rounded-md bg-[#E8F5EE] text-[#1E7E4E]">
                                            Clarke-Wright suggested
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-[#7A746A] mt-0.5">
                                    {selectedOwned
                                        ? `Editing ${selectedOwned.label} — click open cities to append or remove stops`
                                        : 'Select a truck from your garage to begin routing'}
                                </p>
                            </div>

                            {selectedOwned && (
                                <div className="flex items-center gap-2">
                                    {advisorEnabled && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const suggested = LogisticsRouter.suggestRouteClarkeWright(
                                                    selectedOwned.type,
                                                    activeCustomers,
                                                    assignedCustomers,
                                                    vehicleSpeed,
                                                    depot
                                                );
                                                setSelectedCustomers(suggested);
                                                setIsAutoSuggested(suggested.length > 0);
                                                setFeedback('');
                                            }}
                                            className="px-3 py-1.5 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-xs font-medium hover:bg-[#DFD7C8]"
                                        >
                                            Auto-suggest route
                                        </button>
                                    )}
                                    {selectedCustomers.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedCustomers([]);
                                                setIsAutoSuggested(false);
                                            }}
                                            className="px-3 py-1.5 rounded-lg bg-[#FCEAE8] text-[#C23B32] text-xs font-medium hover:bg-[#F7D7D4]"
                                        >
                                            Clear stops
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        <TurkeyMap
                            customers={activeCustomers}
                            selectedCustomers={selectedCustomers}
                            onCustomerClick={toggleCustomer}
                            routeOrder={selectedCustomers}
                            vehicleSpeed={vehicleSpeed}
                            assignedCustomers={assignedCustomers}
                            depot={depot}
                        />

                        {selectedCustomers.length > 0 && (
                            <div className="pt-3 border-t border-[#1C1B18]/10">
                                <p className="text-xs font-medium text-[#57524A] mb-2">
                                    Route sequence (Depot → {selectedCustomers.length} stops → Depot)
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {selectedCustomers.map((id, idx) => {
                                        const c = activeCustomers.find((item) => item.id === id);
                                        if (!c) return null;
                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                onClick={() => toggleCustomer(id)}
                                                title="Click to remove stop"
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F1EA] hover:bg-[#FCEAE8] border border-[#1C1B18]/10 text-xs transition-colors"
                                            >
                                                <span className="font-mono text-[11px] font-semibold text-[#C84B24]">{idx + 1}.</span>
                                                <span className="font-medium text-[#1C1B18]">{c.name}</span>
                                                <span className="font-mono text-[11px] text-[#7A746A]">{c.demand}u</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Bottom Two-Column Telemetry & Dispatch Submit */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Selected Truck Telemetry */}
                        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
                            <div>
                                <h3 className="font-display text-base font-medium text-[#1C1B18] mb-3">
                                    Active truck readout
                                </h3>
                                {selectedOwned ? (
                                    <div className="space-y-3">
                                        <div>
                                            <div className="flex justify-between text-xs text-[#57524A] mb-1">
                                                <span>Payload</span>
                                                <span className="font-mono tabular-nums text-[#1C1B18]">
                                                    {totalDemand.toLocaleString()} / {vehicleCapacity.toLocaleString()} units ({((totalDemand / Math.max(1, vehicleCapacity)) * 100).toFixed(0)}%)
                                                </span>
                                            </div>
                                            <div className="w-full h-2 rounded-full bg-[#EBE5D9] overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-[#1F7A6B] transition-[width] duration-150"
                                                    style={{ width: `${Math.min(100, (totalDemand / Math.max(1, vehicleCapacity)) * 100)}%` }}
                                                />
                                            </div>
                                        </div>

                                        <dl className="divide-y divide-[#1C1B18]/10 text-xs">
                                            <div className="py-1.5 flex justify-between">
                                                <dt className="text-[#57524A]">Base dispatch</dt>
                                                <dd className="font-mono tabular-nums">₺{selectedSpecs.baseCost.toLocaleString()}</dd>
                                            </div>
                                            <div className="py-1.5 flex justify-between">
                                                <dt className="text-[#57524A]">Distance ({currentStats.distance.toFixed(0)} km)</dt>
                                                <dd className="font-mono tabular-nums">₺{Math.round(currentStats.distance * selectedSpecs.costPerKm * currentStats.speedFactor).toLocaleString()}</dd>
                                            </div>
                                            <div className="pt-2 flex justify-between text-sm font-medium text-[#1C1B18]">
                                                <dt>Route cost</dt>
                                                <dd className="font-mono tabular-nums">₺{Math.round(currentStats.cost).toLocaleString()}</dd>
                                            </div>
                                        </dl>
                                    </div>
                                ) : (
                                    <p className="text-sm text-[#7A746A] py-4">
                                        Select any truck in your garage to inspect payload, route hours, and operating cost.
                                    </p>
                                )}
                            </div>

                            <div className="p-3 rounded-xl bg-[#F4F1EA] text-[11px] text-[#57524A] space-y-1">
                                <p><strong className="text-[#1C1B18]">Small:</strong> {truckTypes.small.capacity} cap · {truckTypes.small.maxStops} stops · ₺{truckTypes.small.baseCost.toLocaleString()} + ₺{truckTypes.small.costPerKm}/km</p>
                                <p><strong className="text-[#1C1B18]">Big:</strong> {truckTypes.big.capacity.toLocaleString()} cap · {truckTypes.big.maxStops} stops · ₺{truckTypes.big.baseCost.toLocaleString()} + ₺{truckTypes.big.costPerKm.toFixed(1)}/km</p>
                            </div>
                        </div>

                        {/* Total Fleet Summary & Submit */}
                        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
                            <div className="space-y-3">
                                <h3 className="font-display text-base font-medium text-[#1C1B18]">
                                    Total dispatch summary
                                </h3>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                        <p className="text-xs text-[#7A746A]">Units scheduled</p>
                                        <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums">
                                            {totalUnitsDelivered.toLocaleString()}
                                        </p>
                                        <p className="text-[11px] text-[#7A746A] font-mono tabular-nums">
                                            {((totalUnitsDelivered / Math.max(1, totalDemandTarget)) * 100).toFixed(0)}% of demand
                                        </p>
                                    </div>
                                    <div className="p-3 rounded-xl bg-[#F4F1EA]">
                                        <p className="text-xs text-[#7A746A]">Total cost</p>
                                        <p className="font-mono text-xl font-medium text-[#1C1B18] tabular-nums">
                                            ₺{(discountedRouteCost + truckPurchaseCost).toLocaleString()}
                                        </p>
                                        <p className="text-[11px] text-[#7A746A]">
                                            {deployedFleet.length} active · {purchasedThisTurn.length} bought
                                        </p>
                                    </div>
                                </div>

                                {activeLogisticsDiscount > 0 && (
                                    <p className="text-xs text-[#1E7E4E] font-medium">
                                        Active logistics discount applied: −{(activeLogisticsDiscount * 100).toFixed(0)}% on route costs
                                    </p>
                                )}

                                {totalUnitsDelivered > gameState.inventory.finishedProducts && (
                                    <div className="p-3 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/30 text-xs text-[#7A4406]">
                                        Scheduled load ({totalUnitsDelivered.toLocaleString()}u) exceeds finished stock on hand (<strong>{gameState.inventory.finishedProducts.toLocaleString()}u</strong>). Sales revenue is capped at available inventory.
                                    </div>
                                )}

                                {totalUnitsDelivered < totalDemandTarget && (
                                    <div className="p-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/20 text-xs text-[#8F241D]">
                                        Unmet demand: <strong>{(totalDemandTarget - totalUnitsDelivered).toLocaleString()} units</strong> (est. penalty ₺{((totalDemandTarget - totalUnitsDelivered) * (LOGISTICS_CONFIG.lostSalesPenalty || 10)).toLocaleString()})
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={Boolean(isSubmitting)}
                                className={`w-full py-3.5 px-5 rounded-xl font-medium text-base inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ${
                                    isSubmitting
                                        ? 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                                        : 'bg-[#C84B24] hover:bg-[#A93D1B] text-white active:scale-[0.98]'
                                }`}
                            >
                                <span>
                                    {isSubmitting
                                        ? 'Submitting logistics plan...'
                                        : confirmEmptySubmit
                                            ? 'Confirm empty dispatch'
                                            : 'Submit logistics plan'}
                                </span>
                                {!isSubmitting && <Icon name="arrowRight" size={17} />}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
