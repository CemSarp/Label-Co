import { GAME_CONFIG, type ActiveCityCustomer, type EvaluatedTruckRoute } from '../../engine';
import { TRUCK_PALETTE } from './palette';

interface AnatoliaMap2DProps {
  customers: ActiveCityCustomer[];
  routes: EvaluatedTruckRoute[];
  activeTruckId: string | null;
  outsourcedCityIds: string[];
  onToggleCity: (cityId: string) => void;
  onToggleOutsource?: (cityId: string) => void;
}

export function AnatoliaMap2D({
  customers,
  routes,
  activeTruckId,
  outsourcedCityIds,
  onToggleCity,
  onToggleOutsource,
}: AnatoliaMap2DProps) {
  const W = 940;
  const H = 400;
  const toSvg = (x: number, y: number) => ({
    x: 45 + (x / 100) * (W - 90),
    y: 34 + (y / 100) * (H - 68),
  });
  const depotPos = toSvg(GAME_CONFIG.logistics.depot.x, GAME_CONFIG.logistics.depot.y);
  const custMap = new Map(customers.map((c) => [c.id, c]));

  const assignment = new Map<string, { color: string; stopNum?: number; is3PL?: boolean }>();
  outsourcedCityIds.forEach((cid) => assignment.set(cid, { color: '#64748B', is3PL: true }));
  routes.forEach((route, idx) => {
    const color = TRUCK_PALETTE[idx % TRUCK_PALETTE.length];
    route.stops.forEach((cid, sIdx) => assignment.set(cid, { color, stopNum: sIdx + 1 }));
  });

  // Label collision offsets for tightly spaced southeastern cities
  const labelOffsets: Record<string, [number, number]> = {
    M001: [16, 4],
    M005: [14, 14],
    M016: [-20, 22],
    M006: [0, -18],
    M020: [0, -17],
    M008: [0, 22],
    M015: [22, 18],
  };

  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center bg-[#F4F1EA] p-2"
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-full max-h-[345px]"
        role="img"
        aria-label="Interactive 2D Anatolian delivery network map"
      >
        {/* Stylized Anatolian silhouette */}
        <path
          d="M 80 120 L 140 60 L 290 70 L 470 55 L 680 55 L 860 90 L 895 210 L 845 315 L 690 345 L 555 340 L 420 355 L 270 330 L 130 315 L 70 230 Z"
          fill="#FDFBF7"
          stroke="rgba(28,27,24,0.16)"
          strokeWidth="1.5"
        />

        {/* Simultaneous multi-truck route lines */}
        {routes.map((route, rIdx) => {
          if (!route.stops.length) return null;
          const color = TRUCK_PALETTE[rIdx % TRUCK_PALETTE.length];
          const isEditing = route.truckId === activeTruckId;
          const pts = [
            depotPos,
            ...route.stops
              .map((cid) => custMap.get(cid))
              .filter((c): c is ActiveCityCustomer => Boolean(c))
              .map((c) => toSvg(c.x, c.y)),
            depotPos,
          ];
          return (
            <polyline
              key={route.truckId}
              points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke={route.isOverTime ? '#C23B32' : color}
              strokeWidth={isEditing ? 3 : 2}
              strokeOpacity={isEditing ? 0.95 : 0.6}
              strokeLinejoin="round"
            />
          );
        })}

        {/* 3PL dashed rays */}
        {outsourcedCityIds.map((cid) => {
          const c = custMap.get(cid);
          if (!c) return null;
          const p = toSvg(c.x, c.y);
          return (
            <line
              key={`3pl-${cid}`}
              x1={depotPos.x}
              y1={depotPos.y}
              x2={p.x}
              y2={p.y}
              stroke="#64748B"
              strokeDasharray="6 4"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Depot marker */}
        <g transform={`translate(${depotPos.x}, ${depotPos.y})`}>
          <rect x={-10} y={-10} width={20} height={20} rx={4} fill="#1C1B18" />
          <text y={4} textAnchor="middle" className="fill-[#FDFBF7] text-[9px] font-mono font-bold">
            HQ
          </text>
        </g>

        {/* Keyboard-accessible city stop buttons */}
        {customers.map((city) => {
          if (city.demand <= 0) return null;
          const pos = toSvg(city.x, city.y);
          const info = assignment.get(city.id);
          const [dx, dy] = labelOffsets[city.id] || [0, 21];
          return (
            <g
              key={city.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              role="button"
              tabIndex={0}
              aria-label={`${city.name}, ${city.demand} units${info?.stopNum ? `, stop ${info.stopNum}` : info?.is3PL ? ', outsourced 3PL' : ', unassigned'}`}
              onClick={(e) => {
                if (e.shiftKey && onToggleOutsource) {
                  onToggleOutsource(city.id);
                } else {
                  onToggleCity(city.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                onToggleOutsource?.(city.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onToggleCity(city.id);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <circle
                r={info ? 12 : 9.5}
                fill={info ? info.color : '#FDFBF7'}
                stroke={info ? '#FDFBF7' : '#57524A'}
                strokeWidth="2"
              />
              {info?.stopNum && (
                <text y={3.5} textAnchor="middle" className="fill-white text-[10px] font-mono font-bold">
                  {info.stopNum}
                </text>
              )}
              {info?.is3PL && (
                <text y={3} textAnchor="middle" className="fill-white text-[8px] font-mono font-bold">
                  3PL
                </text>
              )}
              <text
                x={dx}
                y={dy}
                textAnchor="middle"
                className="fill-[#1C1B18] text-[10px] font-medium pointer-events-none"
              >
                {city.name} ({city.demand})
              </text>
            </g>
          );
        })}
      </svg>
      <div className="text-[11px] font-mono text-[#7A746A]">
        Left-click city = toggle on active truck · Right-click / Shift+click = toggle 3PL outsourcing
      </div>
    </div>
  );
}
