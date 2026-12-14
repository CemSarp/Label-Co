// Anatolian Dispatch Map — Tabletop Cartographic SVG Component
function TurkeyMap({
    customers,
    selectedCustomers,
    onCustomerClick,
    routeOrder,
    vehicleSpeed,
    assignedCustomers = new Set(),
    depot
}) {
    const mapWidth = 960;
    const mapHeight = 420;

    const allPoints = [...customers, ...(depot ? [depot] : [])];
    const allX = allPoints.map((p) => p.x);
    const allY = allPoints.map((p) => p.y);
    const minX = Math.min(...allX) - 7;
    const maxX = Math.max(...allX) + 7;
    const minY = Math.min(...allY) - 8;
    const maxY = Math.max(...allY) + 10;

    const scaleX = (x) => ((x - minX) / (maxX - minX)) * (mapWidth - 64) + 32;
    const scaleY = (y) => ((y - minY) / (maxY - minY)) * (mapHeight - 64) + 32;

    const routeSequence = routeOrder || selectedCustomers;
    const totalDistance = LogisticsRouter.calculateRouteDistance(routeSequence, customers, depot);

    const maxRouteHours = (LOGISTICS_CONFIG && LOGISTICS_CONFIG.maxRouteHours) || 40;
    const totalTimeHours = vehicleSpeed > 0 ? totalDistance / vehicleSpeed : 0;
    const timeRatio = Math.min(1, totalTimeHours / maxRouteHours);
    const isOverTime = totalTimeHours > maxRouteHours;
    const hours = Math.floor(totalTimeHours);
    const minutes = Math.round((totalTimeHours - hours) * 60);

    // Simplified cartographic highway corridors in coordinate space
    const highways = [
        { x1: 15, y1: 20, x2: 45, y2: 35 },
        { x1: 15, y1: 20, x2: 20, y2: 30 },
        { x1: 20, y1: 30, x2: 10, y2: 55 },
        { x1: 10, y1: 55, x2: 20, y2: 65 },
        { x1: 20, y1: 65, x2: 30, y2: 75 },
        { x1: 45, y1: 35, x2: 30, y2: 40 },
        { x1: 45, y1: 35, x2: 40, y2: 60 },
        { x1: 40, y1: 60, x2: 55, y2: 80 },
        { x1: 45, y1: 35, x2: 55, y2: 50 },
        { x1: 55, y1: 50, x2: 60, y2: 75 },
        { x1: 60, y1: 75, x2: 70, y2: 80 },
        { x1: 55, y1: 50, x2: 70, y2: 55 },
        { x1: 70, y1: 55, x2: 80, y2: 70 },
        { x1: 45, y1: 35, x2: 60, y2: 15 },
        { x1: 60, y1: 15, x2: 80, y2: 20 },
        { x1: 80, y1: 20, x2: 85, y2: 35 },
        { x1: 85, y1: 35, x2: 95, y2: 55 }
    ];

    // Stylized Anatolian peninsula polygon mapped to the same coordinate bounds
    const anatoliaCoords = [
        [4, 15], [14, 10], [26, 14], [42, 11], [62, 10], [84, 14], [98, 22],
        [100, 42], [99, 64], [86, 82], [72, 86], [56, 86], [42, 82], [28, 82],
        [14, 74], [5, 62], [6, 42], [4, 28]
    ];
    const anatoliaPath = anatoliaCoords
        .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${scaleX(x).toFixed(1)} ${scaleY(y).toFixed(1)}`)
        .join(' ') + ' Z';

    const depotX = depot ? scaleX(depot.x) : null;
    const depotY = depot ? scaleY(depot.y) : null;

    const findCustomer = (id) => customers.find((c) => c.id === id);

    return (
        <div className="w-full space-y-3">
            {/* Live Route Telemetry Bar */}
            {routeSequence.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/10">
                    <div className="grid grid-cols-3 gap-4 mb-2.5">
                        <div>
                            <p className="text-[11px] text-[#7A746A]">Total distance</p>
                            <p className="font-mono text-base font-medium text-[#1C1B18] tabular-nums">
                                {totalDistance.toFixed(0)} km
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-[#7A746A]">Travel time (@ {vehicleSpeed} km/h)</p>
                            <p className={`font-mono text-base font-medium tabular-nums ${isOverTime ? 'text-[#C23B32]' : 'text-[#1E7E4E]'}`}>
                                {hours > 0 ? `${hours}h ` : ''}{minutes}m
                            </p>
                        </div>
                        <div className="text-right">
                            <p className="text-[11px] text-[#7A746A]">Route clock limit</p>
                            <p className={`font-mono text-base font-medium tabular-nums ${isOverTime ? 'text-[#C23B32]' : 'text-[#1C1B18]'}`}>
                                {totalTimeHours.toFixed(1)}h / {maxRouteHours}h
                            </p>
                        </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-[#DFD7C8] overflow-hidden">
                        <div
                            className={`h-full rounded-full transition-[width] duration-200 ${
                                isOverTime ? 'bg-[#C23B32]' : timeRatio > 0.85 ? 'bg-[#B4690E]' : 'bg-[#1E7E4E]'
                            }`}
                            style={{ width: `${Math.min(100, timeRatio * 100)}%` }}
                        />
                    </div>
                </div>
            )}

            {/* Cartographic SVG Board */}
            <div className="w-full rounded-xl overflow-hidden border border-[#1C1B18]/12 bg-[#E7E2D6]">
                <svg
                    width="100%"
                    viewBox={`0 0 ${mapWidth} ${mapHeight}`}
                    className="block w-full h-auto"
                    role="img"
                    aria-label="Turkey delivery route map"
                >
                    <defs>
                        <pattern id="mapGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1C1B18" strokeOpacity="0.045" strokeWidth="1" />
                        </pattern>
                        <marker id="arrowRoute" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                            <polygon points="0 0, 8 3, 0 6" fill="#C84B24" />
                        </marker>
                        <marker id="arrowDepot" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                            <polygon points="0 0, 8 3, 0 6" fill="#B86B11" />
                        </marker>
                    </defs>

                    {/* Sea & Grid */}
                    <rect width={mapWidth} height={mapHeight} fill="#E6E1D5" />
                    <rect width={mapWidth} height={mapHeight} fill="url(#mapGrid)" />

                    {/* Sea Labels */}
                    <text x="480" y="24" textAnchor="middle" fontSize="10" fill="#7A746A" fontFamily="JetBrains Mono, monospace" letterSpacing="3">
                        BLACK SEA
                    </text>
                    <text x="370" y="408" textAnchor="middle" fontSize="10" fill="#7A746A" fontFamily="JetBrains Mono, monospace" letterSpacing="3">
                        MEDITERRANEAN SEA
                    </text>

                    {/* Stylized Anatolian Landmass */}
                    <path
                        d={anatoliaPath}
                        fill="#FDFBF7"
                        stroke="#BFB6A6"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                    />

                    {/* Subtle Highway Corridors */}
                    {highways.map((road, idx) => (
                        <line
                            key={`hw-${idx}`}
                            x1={scaleX(road.x1)}
                            y1={scaleY(road.y1)}
                            x2={scaleX(road.x2)}
                            y2={scaleY(road.y2)}
                            stroke="#DED6C7"
                            strokeWidth="1.5"
                            strokeDasharray="4 4"
                        />
                    ))}

                    {/* Depot Legs (Outbound & Return) */}
                    {depot && routeSequence.length > 0 && (() => {
                        const firstStop = findCustomer(routeSequence[0]);
                        const lastStop = findCustomer(routeSequence[routeSequence.length - 1]);
                        return (
                            <>
                                {firstStop && (
                                    <line
                                        x1={depotX}
                                        y1={depotY}
                                        x2={scaleX(firstStop.x)}
                                        y2={scaleY(firstStop.y)}
                                        stroke="#B86B11"
                                        strokeWidth="2.2"
                                        strokeDasharray="6 4"
                                        markerEnd="url(#arrowDepot)"
                                    />
                                )}
                                {lastStop && (
                                    <line
                                        x1={scaleX(lastStop.x)}
                                        y1={scaleY(lastStop.y)}
                                        x2={depotX}
                                        y2={depotY}
                                        stroke="#B86B11"
                                        strokeWidth="2.2"
                                        strokeDasharray="6 4"
                                        markerEnd="url(#arrowDepot)"
                                    />
                                )}
                            </>
                        );
                    })()}

                    {/* Active Route Stop-to-Stop Vectors */}
                    {routeSequence.length > 1 && routeSequence.map((customerId, index) => {
                        if (index === 0) return null;
                        const prev = findCustomer(routeSequence[index - 1]);
                        const curr = findCustomer(customerId);
                        if (!prev || !curr) return null;
                        return (
                            <line
                                key={`leg-${index}`}
                                x1={scaleX(prev.x)}
                                y1={scaleY(prev.y)}
                                x2={scaleX(curr.x)}
                                y2={scaleY(curr.y)}
                                stroke="#C84B24"
                                strokeWidth="2.8"
                                markerEnd="url(#arrowRoute)"
                            />
                        );
                    })}

                    {/* Company Depot Marker (label placed above HQ to clear Istanbul below) */}
                    {depot && (
                        <g>
                            <rect
                                x={depotX - 34}
                                y={depotY - 30}
                                width="68"
                                height="15"
                                rx="4"
                                fill="#1C1B18"
                            />
                            <text
                                x={depotX}
                                y={depotY - 19.5}
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="500"
                                fill="#F4F1EA"
                                fontFamily="Plus Jakarta Sans, sans-serif"
                                className="pointer-events-none"
                            >
                                Depot Base
                            </text>
                            <rect
                                x={depotX - 11}
                                y={depotY - 11}
                                width="22"
                                height="22"
                                rx="5"
                                fill="#1C1B18"
                                stroke="#F4F1EA"
                                strokeWidth="2"
                            />
                            <text
                                x={depotX}
                                y={depotY + 3.5}
                                textAnchor="middle"
                                fontSize="9.5"
                                fontWeight="600"
                                fill="#F4F1EA"
                                fontFamily="JetBrains Mono, monospace"
                                className="pointer-events-none"
                            >
                                HQ
                            </text>
                        </g>
                    )}

                    {/* Customer City Nodes */}
                    {customers.map((customer) => {
                        const cx = scaleX(customer.x);
                        const cy = scaleY(customer.y);
                        const routeIndex = routeSequence.indexOf(customer.id);
                        const isInRoute = routeIndex !== -1;
                        const isAssigned = assignedCustomers.has(customer.id);
                        const hasDemand = customer.demand > 0;

                        let fill = '#E5DFD3';
                        let stroke = '#9E9689';
                        let r = hasDemand ? 7.5 : 5;

                        if (isAssigned) {
                            fill = '#1F7A6B';
                            stroke = '#145247';
                            r = 10;
                        } else if (isInRoute) {
                            fill = '#C84B24';
                            stroke = '#1C1B18';
                            r = 11.5;
                        } else if (hasDemand) {
                            fill = '#FDFBF7';
                            stroke = '#1C1B18';
                        }

                        const isUrfa = customer.id === 'M015';
                        const labelX = isUrfa ? cx + 12 : cx;

                        return (
                            <g
                                key={customer.id}
                                className={isAssigned || !hasDemand ? 'cursor-not-allowed' : 'cursor-pointer'}
                                onClick={() => !isAssigned && onCustomerClick(customer.id)}
                                opacity={!hasDemand ? 0.5 : 1}
                            >
                                {/* Invisible hit area for easier clicking */}
                                <circle cx={cx} cy={cy} r="17" fill="transparent" />
                                <circle
                                    cx={cx}
                                    cy={cy}
                                    r={r}
                                    fill={fill}
                                    stroke={stroke}
                                    strokeWidth={isInRoute || isAssigned ? 2 : 1.5}
                                />

                                {isInRoute && (
                                    <text
                                        x={cx}
                                        y={cy + 3.5}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="600"
                                        fill="#FFFFFF"
                                        fontFamily="JetBrains Mono, monospace"
                                        className="pointer-events-none"
                                    >
                                        {routeIndex + 1}
                                    </text>
                                )}

                                {isAssigned && (
                                    <path
                                        d={`M ${cx - 3.5} ${cy} L ${cx - 1} ${cy + 2.5} L ${cx + 4} ${cy - 2.5}`}
                                        fill="none"
                                        stroke="#FFFFFF"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        className="pointer-events-none"
                                    />
                                )}

                                {/* City Name */}
                                <text
                                    x={labelX}
                                    y={cy + (isInRoute || isAssigned ? 23 : 19)}
                                    textAnchor="middle"
                                    fontSize="10.5"
                                    fontWeight={isInRoute || hasDemand ? '600' : '400'}
                                    fill={isInRoute ? '#1C1B18' : '#3E3A34'}
                                    fontFamily="Plus Jakarta Sans, sans-serif"
                                    className="pointer-events-none"
                                >
                                    {customer.name}
                                </text>

                                {/* Demand Tag */}
                                {hasDemand && (
                                    <text
                                        x={labelX}
                                        y={cy + (isInRoute || isAssigned ? 34 : 30)}
                                        textAnchor="middle"
                                        fontSize="9.5"
                                        fontWeight="500"
                                        fill={isInRoute ? '#C84B24' : isAssigned ? '#1F7A6B' : '#7A746A'}
                                        fontFamily="JetBrains Mono, monospace"
                                        className="pointer-events-none"
                                    >
                                        {customer.demand}u
                                    </text>
                                )}
                            </g>
                        );
                    })}

                    {/* Scale Bar */}
                    <g transform="translate(24, 386)">
                        <line x1="0" y1="6" x2="80" y2="6" stroke="#57524A" strokeWidth="1.5" />
                        <line x1="0" y1="2" x2="0" y2="10" stroke="#57524A" strokeWidth="1.5" />
                        <line x1="80" y1="2" x2="80" y2="10" stroke="#57524A" strokeWidth="1.5" />
                        <text x="40" y="0" textAnchor="middle" fontSize="9" fill="#57524A" fontFamily="JetBrains Mono, monospace">
                            ~100 km
                        </text>
                    </g>
                </svg>
            </div>

            {/* Quiet Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#57524A]">
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-sm bg-[#1C1B18] inline-block"></span>
                    Company depot
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#C84B24] border border-[#1C1B18] inline-block"></span>
                    Active route stop
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#1F7A6B] inline-block"></span>
                    Assigned to another truck
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#FDFBF7] border border-[#1C1B18] inline-block"></span>
                    Open demand city
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-6 border-t-2 border-dashed border-[#B86B11] inline-block"></span>
                    Depot leg
                </span>
            </div>
        </div>
    );
}
