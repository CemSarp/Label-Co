import { lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  PackageCheck,
  Plus,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  CORRIDOR_META,
  GAME_CONFIG,
  evaluateLogisticsPlan,
  getActiveCustomers,
  improveRouteTwoOpt,
  suggestRouteClarkeWright,
  type LogisticsDecisionInput,
  type PublicGameState,
  type RoleDraftSignal,
  type RoutePlanInput,
  type TruckTypeId,
} from '../../engine';
import { formatPct, formatTL } from '../../components/ui/BrandMark';
import { ModuleHeader } from '../../components/ui/ModuleHeader';
import { Scene3DShell } from '../../components/ui/Scene3DShell';
import { AnatoliaMap2D } from './AnatoliaMap2D';
import { TRUCK_PALETTE } from './palette';

const AnatoliaMap3D = lazy(() => import('./AnatoliaMap3D'));

interface LogisticsScreenProps {
  gameState: PublicGameState;
  isLocked: boolean;
  busy: boolean;
  onDraftChange: (signal: Omit<RoleDraftSignal, 'role' | 'updatedAt'>) => void;
  onLockDecision: (decision: LogisticsDecisionInput) => void;
  onUnlock: () => void;
  onBack: () => void;
}

export function LogisticsScreen({
  gameState,
  isLocked,
  busy,
  onDraftChange,
  onLockDecision,
  onUnlock,
  onBack,
}: LogisticsScreenProps) {
  const advisorEnabled = gameState.settings.advisorMode === 'guided';
  const customers = useMemo(() => getActiveCustomers(gameState), [gameState]);
  const activeCities = useMemo(
    () => customers.filter((c) => c.demand > 0).sort((a, b) => b.demand - a.demand),
    [customers]
  );

  const [routes, setRoutes] = useState<RoutePlanInput[]>(() =>
    gameState.logistics.ownedFleet.map((t) => ({
      truckId: t.id,
      stops: [],
      speed: GAME_CONFIG.logistics.defaultSpeed,
    }))
  );
  const [activeTruckId, setActiveTruckId] = useState<string>(
    () => gameState.logistics.ownedFleet[0]?.id ?? ''
  );
  const [outsourcedCityIds, setOutsourcedCityIds] = useState<string[]>([]);
  const [buyTrucks, setBuyTrucks] = useState<TruckTypeId[]>([]);
  const [heuristicReport, setHeuristicReport] = useState<string>('');

  // Keep route slots synced whenever ownedFleet changes across rounds
  useEffect(() => {
    setRoutes((prev) => {
      const prevMap = new Map(prev.map((r) => [r.truckId, r]));
      return gameState.logistics.ownedFleet.map(
        (t) => prevMap.get(t.id) ?? { truckId: t.id, stops: [], speed: 70 }
      );
    });
    if (!gameState.logistics.ownedFleet.some((t) => t.id === activeTruckId)) {
      setActiveTruckId(gameState.logistics.ownedFleet[0]?.id ?? '');
    }
  }, [gameState.logistics.ownedFleet, activeTruckId]);

  const plan = useMemo(
    () =>
      evaluateLogisticsPlan(gameState, {
        routes,
        outsourcedCityIds,
        buyTrucks,
      }),
    [gameState, routes, outsourcedCityIds, buyTrucks]
  );

  useEffect(() => {
    onDraftChange({
      plannedDelivered: plan.totalDelivered,
      outsourcedUnits: plan.outsourcedUnits,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.totalDelivered, plan.outsourcedUnits]);

  const activeRoute = routes.find((r) => r.truckId === activeTruckId) ?? routes[0];
  const activeTruck = gameState.logistics.ownedFleet.find((t) => t.id === activeRoute?.truckId);
  const activeEval = plan.routes.find((r) => r.truckId === activeRoute?.truckId);

  const toggleCityStop = (cityId: string) => {
    if (isLocked || !activeRoute) return;
    // Remove from 3PL if previously outsourced
    setOutsourcedCityIds((prev) => prev.filter((id) => id !== cityId));

    setRoutes((prev) =>
      prev.map((r) => {
        if (r.truckId === activeRoute.truckId) {
          const exists = r.stops.includes(cityId);
          return {
            ...r,
            stops: exists ? r.stops.filter((id) => id !== cityId) : [...r.stops, cityId],
          };
        }
        // Remove city from any other truck if reassigned
        return { ...r, stops: r.stops.filter((id) => id !== cityId) };
      })
    );
  };

  const toggleOutsourceCity = (cityId: string) => {
    if (isLocked) return;
    const isAlready = outsourcedCityIds.includes(cityId);
    if (isAlready) {
      setOutsourcedCityIds((prev) => prev.filter((id) => id !== cityId));
    } else {
      // Remove from any owned truck route first
      setRoutes((prev) => prev.map((r) => ({ ...r, stops: r.stops.filter((id) => id !== cityId) })));
      setOutsourcedCityIds((prev) => [...prev, cityId]);
    }
  };

  const moveStop = (idx: number, dir: -1 | 1) => {
    if (isLocked || !activeRoute) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= activeRoute.stops.length) return;
    const nextStops = [...activeRoute.stops];
    [nextStops[idx], nextStops[nextIdx]] = [nextStops[nextIdx], nextStops[idx]];
    setRoutes((prev) =>
      prev.map((r) => (r.truckId === activeRoute.truckId ? { ...r, stops: nextStops } : r))
    );
  };

  const runHeuristic = (useTwoOpt: boolean) => {
    if (isLocked || !activeRoute || !activeTruck) return;
    const assignedElsewhere = new Set<string>(outsourcedCityIds);
    routes.forEach((r) => {
      if (r.truckId !== activeRoute.truckId) r.stops.forEach((s) => assignedElsewhere.add(s));
    });
    const res = suggestRouteClarkeWright(
      activeTruck.type,
      customers,
      assignedElsewhere,
      activeRoute.speed,
      useTwoOpt
    );
    setRoutes((prev) =>
      prev.map((r) => (r.truckId === activeRoute.truckId ? { ...r, stops: res.stops } : r))
    );
    setHeuristicReport(
      useTwoOpt
        ? `Clarke-Wright (${res.clarkeWrightKm} km) → 2-Opt (${res.optimizedKm} km, saved ${res.savedKm} km)`
        : `Clarke-Wright heuristic generated ${res.stops.length} stops (${res.clarkeWrightKm} km)`
    );
  };

  const runTwoOptOnCurrent = () => {
    if (isLocked || !activeRoute || activeRoute.stops.length < 3) return;
    const opt = improveRouteTwoOpt(activeRoute.stops, customers);
    setRoutes((prev) =>
      prev.map((r) => (r.truckId === activeRoute.truckId ? { ...r, stops: opt.stops } : r))
    );
    setHeuristicReport(`2-Opt improved sequence: ${opt.beforeKm} km → ${opt.afterKm} km (saved ${opt.savedKm} km)`);
  };

  const custMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-enter">
      <ModuleHeader
        role="logistics"
        currentTurn={gameState.currentTurn}
        totalTurns={gameState.totalTurns}
        subtitle={`Dispatch Round ${gameState.currentTurn} deliveries across Anatolia (${plan.totalActiveDemand.toLocaleString()}u orders · ${gameState.inventory.finishedProducts.toLocaleString()}u finished stock ready)`}
        isLocked={isLocked}
        onUnlock={onUnlock}
        onBack={onBack}
        rightMeta={
          <span className="stamp-badge text-xs px-2.5 py-1.5 rounded-lg bg-[#E6F4F1] text-[#1F7A6B]">
            Assigned {plan.totalDelivered.toLocaleString()} / {plan.totalActiveDemand.toLocaleString()} u
          </span>
        }
      />

      {/* Interactive 3D Extruded Anatolian Network + Instant 2D Precision Map Toggle */}
      <Scene3DShell
        title="3D Extruded Anatolian Supply Network (Multi-Truck Live Dispatch)"
        subtitle="Click city towers to assign stops · Simultaneous truck arcs · Switch to 2D Top-Down for rapid precision routing"
        heightClass="h-[340px] sm:h-[390px]"
        toolbarExtra={
          advisorEnabled && activeTruck ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isLocked}
                onClick={() => runHeuristic(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E6F4F1] text-[#1F7A6B] text-xs font-medium hover:bg-[#D5ECE6] disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>C-W + 2-Opt</span>
              </button>
              {activeRoute && activeRoute.stops.length >= 3 && (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={runTwoOptOnCurrent}
                  className="px-2.5 py-1.5 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-xs font-medium hover:bg-[#E0D8C8] disabled:opacity-50"
                >
                  2-Opt tour
                </button>
              )}
            </div>
          ) : null
        }
        render3D={({ paused }) => (
          <AnatoliaMap3D
            customers={customers}
            routes={plan.routes}
            activeTruckId={activeTruckId}
            outsourcedCityIds={outsourcedCityIds}
            paused={paused}
            onToggleCity={toggleCityStop}
          />
        )}
        render2DFallback={() => (
          <AnatoliaMap2D
            customers={customers}
            routes={plan.routes}
            activeTruckId={activeTruckId}
            outsourcedCityIds={outsourcedCityIds}
            onToggleCity={toggleCityStop}
          />
        )}
      />

      {heuristicReport && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E6F4F1] border border-[#1F7A6B]/20 text-xs text-[#1F7A6B] font-mono">
          {heuristicReport}
        </div>
      )}

      {!plan.isValid && (
        <div role="alert" className="px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-xs text-[#8F241D] space-y-1">
          {plan.errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Decision 1 (Fleet Garage & Active Route Builder) + Decision 2 (Speed/Clock) */}
        <div className="lg:col-span-7 space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-medium text-[#1C1B18]">
                1 &amp; 2. Fleet dispatch garage &amp; cruise speed
              </h2>
              <span className="font-mono text-xs text-[#7A746A]">40h driver clock cap</span>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {gameState.logistics.ownedFleet.map((truck, idx) => {
                const spec = GAME_CONFIG.logistics.truckTypes[truck.type];
                const rEval = plan.routes.find((r) => r.truckId === truck.id);
                const selected = truck.id === activeTruckId;
                const color = TRUCK_PALETTE[idx % TRUCK_PALETTE.length];
                return (
                  <button
                    key={truck.id}
                    type="button"
                    onClick={() => setActiveTruckId(truck.id)}
                    className={`text-left p-3.5 rounded-xl border transition-colors ${
                      selected
                        ? 'border-[#1C1B18] bg-[#FDFBF7] ring-2 ring-[#1C1B18]/10'
                        : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1B18]">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                        {truck.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#57524A]">
                        {rEval ? `${rEval.deliveredUnits}/${spec.capacity}u` : `0/${spec.capacity}u`}
                      </span>
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] font-mono text-[#7A746A] tabular-nums">
                      <span>{rEval ? `${rEval.stops.length}/${spec.maxStops} stops` : `0/${spec.maxStops} stops`}</span>
                      <span>
                        {rEval ? `${rEval.routeHours}h · ${formatTL(rEval.adjustedRouteCost)}` : 'Idle'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeRoute && activeTruck && (
              <div className="p-4 rounded-xl bg-[#F4F1EA] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#1C1B18]">
                    Editing {activeTruck.label} ({activeRoute.stops.length} stops)
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isLocked || activeRoute.stops.length === 0}
                      onClick={() =>
                        setRoutes((prev) =>
                          prev.map((r) =>
                            r.truckId === activeRoute.truckId ? { ...r, stops: [] } : r
                          )
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-[#C23B32] hover:underline disabled:opacity-40"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear stops</span>
                    </button>
                  </div>
                </div>

                {/* Cruise Speed Slider vs 40h Clock */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#57524A]">Cruise speed (fuel factor)</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {activeRoute.speed} km/h ({activeRoute.speed >= 70 ? '+' : ''}
                      {activeRoute.speed - 70}% fuel) ·{' '}
                      <span className={activeEval?.isOverTime ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}>
                        {activeEval?.routeHours ?? 0}h / 40h
                      </span>
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Active truck cruise speed"
                    disabled={isLocked}
                    min={GAME_CONFIG.logistics.minSpeed}
                    max={GAME_CONFIG.logistics.maxSpeed}
                    step={5}
                    value={activeRoute.speed}
                    onChange={(e) => {
                      const spd = Number(e.target.value);
                      setRoutes((prev) =>
                        prev.map((r) =>
                          r.truckId === activeRoute.truckId ? { ...r, speed: spd } : r
                        )
                      );
                    }}
                    className="w-full"
                  />
                </div>

                {/* Reorderable Stop Sequence Pills */}
                {activeRoute.stops.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeRoute.stops.map((cid, idx) => {
                      const c = custMap.get(cid);
                      return (
                        <span
                          key={cid}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#1C1B18]/12 text-xs font-mono"
                        >
                          <span className="text-[#7A746A]">{idx + 1}.</span>
                          <span>{c?.name}</span>
                          <span className="text-[#57524A]">({c?.demand}u)</span>
                          {!isLocked && (
                            <>
                              <button
                                type="button"
                                aria-label={`Move ${c?.name} earlier`}
                                onClick={() => moveStop(idx, -1)}
                                className="p-0.5 hover:text-[#C84B24]"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${c?.name} later`}
                                onClick={() => moveStop(idx, 1)}
                                className="p-0.5 hover:text-[#C84B24]"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${c?.name}`}
                                onClick={() => toggleCityStop(cid)}
                                className="p-0.5 hover:text-[#C23B32]"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#7A746A]">
                    Click cities on the 3D/2D map or use the corridor board on the right to build this truck&apos;s route.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Decision 4: Fleet CapEx */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#C84B24]" />
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  4. Permanent fleet expansion (joins garage next round)
                </h2>
              </div>
              {buyTrucks.length > 0 && (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setBuyTrucks([])}
                  className="text-xs text-[#C23B32] hover:underline"
                >
                  Undo ({buyTrucks.length})
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {Object.values(GAME_CONFIG.logistics.truckTypes).map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  disabled={isLocked || buyTrucks.length >= 3}
                  onClick={() => setBuyTrucks((prev) => [...prev, spec.id])}
                  className="text-left p-3 rounded-xl border border-[#1C1B18]/12 bg-white hover:border-[#C84B24] transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1C1B18]">{spec.name}</span>
                    <Plus className="w-3.5 h-3.5 text-[#C84B24]" />
                  </div>
                  <div className="font-mono text-xs text-[#57524A] mt-0.5">
                    {formatTL(spec.purchaseCost)}
                  </div>
                  <div className="text-[11px] text-[#7A746A] mt-1">
                    {spec.capacity}u · {spec.maxStops} stops · ₺{spec.costPerKm}/km
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right 5 cols: Decision 3 (Corridor & 3PL Spot Outsourcing Selector) + Summary & Lock */}
        <div className="lg:col-span-5 space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-[#265C9B]" />
                <h2 className="font-display text-base font-medium text-[#1C1B18]">
                  3. City orders &amp; 3PL spot outsourcing (₺16/u)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#7A746A]">
                {activeCities.length} active cities
              </span>
            </div>

            <div className="max-h-[280px] overflow-y-auto divide-y divide-[#1C1B18]/8 border border-[#1C1B18]/10 rounded-xl bg-white">
              {activeCities.map((city) => {
                const is3PL = outsourcedCityIds.includes(city.id);
                const onTruckIdx = routes.findIndex((r) => r.stops.includes(city.id));
                const corr = CORRIDOR_META[city.corridor];
                return (
                  <div
                    key={city.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#1C1B18] flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: corr.color }} />
                        <span>{city.name}</span>
                        <span className="font-mono text-[#57524A] tabular-nums">{city.demand}u</span>
                      </div>
                      <div className="text-[10px] text-[#7A746A]">
                        {corr.name} · 3PL cost {formatTL(city.demand * GAME_CONFIG.logistics.thirdPartyRatePerUnit)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => toggleCityStop(city.id)}
                        className={`px-2 py-1 rounded text-[11px] font-medium ${
                          onTruckIdx !== -1
                            ? 'bg-[#1C1B18] text-white'
                            : 'bg-[#EBE5D9] text-[#1C1B18] hover:bg-[#E0D8C8]'
                        }`}
                      >
                        {onTruckIdx !== -1 ? `T#${onTruckIdx + 1}` : '+ Route'}
                      </button>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => toggleOutsourceCity(city.id)}
                        className={`px-2 py-1 rounded text-[11px] font-medium ${
                          is3PL
                            ? 'bg-[#64748B] text-white'
                            : 'border border-[#1C1B18]/15 text-[#57524A] hover:bg-[#F4F1EA]'
                        }`}
                      >
                        3PL
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="surface-card rounded-2xl p-5 space-y-3.5">
            <h2 className="font-display text-sm font-medium text-[#1C1B18]">
              Dispatch summary
            </h2>
            <div className="p-3.5 rounded-xl bg-[#F4F1EA] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#57524A]">Owned fleet ({plan.totalDistance} km)</span>
                <span className="font-mono tabular-nums">
                  {plan.fleetDelivered.toLocaleString()}u · {formatTL(plan.adjustedFleetRouteCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">3PL spot carrier outsourcing</span>
                <span className="font-mono tabular-nums">
                  {plan.outsourcedUnits.toLocaleString()}u · {formatTL(plan.outsourcedCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">New truck CapEx ({buyTrucks.length})</span>
                <span className="font-mono tabular-nums">{formatTL(plan.truckCapexCost)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">Estimated route efficiency</span>
                <span className="font-mono font-semibold text-[#1F7A6B] tabular-nums">
                  {formatPct(plan.efficiency)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#1C1B18]/10 font-semibold">
                <span>Total logistics outlay</span>
                <span className="font-mono tabular-nums">{formatTL(plan.totalLogisticsCost)}</span>
              </div>
            </div>

            {plan.totalDelivered > gameState.inventory.finishedProducts && (
              <div className="text-xs text-[#B4690E] bg-[#FDF3E3] px-3 py-2 rounded-lg">
                Note: Assigned {plan.totalDelivered}u exceeds finished goods ready ({gameState.inventory.finishedProducts}u). Actual sold units will cap at available stock.
              </div>
            )}

            <button
              type="button"
              disabled={isLocked || busy || !plan.isValid}
              onClick={() =>
                onLockDecision({
                  routes,
                  outsourcedCityIds,
                  buyTrucks,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-55 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>
                {isLocked
                  ? 'Logistics Dispatch Locked'
                  : busy
                  ? 'Locking dispatch...'
                  : 'Lock Anatolian Dispatch Plan'}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
