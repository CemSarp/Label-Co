import { useEffect, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  GAME_CONFIG,
  calculateDistance,
  type ActiveCityCustomer,
  type EvaluatedTruckRoute,
  type TruckTypeId,
} from '../../engine';
import { TRUCK_PALETTE } from './palette';

function mapTo3D(x: number, y: number): [number, number] {
  // Maps 0..100 Turkey coordinate grid to [-4.75..4.75, -2.4..2.4]
  return [(x - 50) * 0.095, (y - 50) * 0.048];
}

// Sculpted Turkey coastline in 0..100 coordinate space enclosing all 20 Anatolian cities + Gebze HQ
const TURKEY_COAST_POINTS: [number, number][] = [
  [5, 13],
  [14, 11],
  [22, 14],
  [35, 11],
  [48, 9],
  [59, 10],
  [70, 14],
  [82, 14],
  [94, 15],
  [98, 28],
  [99, 55],
  [96, 74],
  [86, 83],
  [74, 86],
  [63, 86],
  [58, 81],
  [49, 86],
  [36, 83],
  [26, 82],
  [13, 75],
  [6, 63],
  [5, 49],
  [7, 36],
  [5, 24],
];

function SculptedTurkeyLandmass() {
  const { landGeo, plateauGeo } = useMemo(() => {
    const shape = new THREE.Shape();
    TURKEY_COAST_POINTS.forEach(([x, y], idx) => {
      const [wx, wz] = mapTo3D(x, y);
      // Rotating plane by -PI/2 around X maps shape (sx, sy) -> 3D (sx, 0, -sy)
      if (idx === 0) shape.moveTo(wx, -wz);
      else shape.lineTo(wx, -wz);
    });
    shape.closePath();

    const land = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    land.rotateX(-Math.PI / 2);

    // Subtle elevated Central/Eastern Anatolian plateau relief
    const plateauShape = new THREE.Shape();
    const plateauPts: [number, number][] = [
      [34, 24],
      [68, 22],
      [90, 25],
      [94, 52],
      [88, 70],
      [64, 68],
      [42, 66],
      [30, 50],
    ];
    plateauPts.forEach(([x, y], idx) => {
      const [wx, wz] = mapTo3D(x, y);
      if (idx === 0) plateauShape.moveTo(wx, -wz);
      else plateauShape.lineTo(wx, -wz);
    });
    plateauShape.closePath();

    const plateau = new THREE.ExtrudeGeometry(plateauShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.04,
      bevelSegments: 1,
    });
    plateau.rotateX(-Math.PI / 2);

    return { landGeo: land, plateauGeo: plateau };
  }, []);

  return (
    <group>
      <mesh geometry={landGeo} position={[0, -0.22, 0]} receiveShadow>
        <meshStandardMaterial color="#EFE9DC" roughness={0.86} />
      </mesh>
      <mesh geometry={plateauGeo} position={[0, 0.01, 0]} receiveShadow>
        <meshStandardMaterial color="#E5DEC9" roughness={0.92} />
      </mesh>
    </group>
  );
}

interface RouteTimeline {
  truckId: string;
  truckType: TruckTypeId;
  label: string;
  color: string;
  speed: number;
  routeHours: number;
  isOverTime: boolean;
  vertices: { pos: [number, number, number]; cumKm: number; cityId?: string }[];
  stopArrivalHours: Map<string, number>;
}

function DetailedMiniTruck({
  truckType,
  color,
  stranded,
}: {
  truckType: TruckTypeId;
  color: string;
  stranded: boolean;
}) {
  const trailerLen = truckType === 'semi' ? 0.44 : truckType === 'big' ? 0.30 : 0.20;
  const trailerH = truckType === 'semi' ? 0.19 : truckType === 'big' ? 0.17 : 0.14;
  const bodyColor = stranded ? '#C23B32' : color;

  return (
    <group>
      {/* Rear cargo box / trailer */}
      <RoundedBox
        args={[0.17, trailerH, trailerLen]}
        radius={0.025}
        position={[0, trailerH / 2 + 0.05, -0.06]}
      >
        <meshStandardMaterial
          color={bodyColor}
          roughness={0.38}
          emissive={stranded ? '#C23B32' : '#000000'}
          emissiveIntensity={stranded ? 0.45 : 0}
        />
      </RoundedBox>
      {/* Front Cab */}
      <RoundedBox
        args={[0.15, 0.13, 0.12]}
        radius={0.02}
        position={[0, 0.115, trailerLen / 2 + 0.01]}
      >
        <meshStandardMaterial color="#FDFBF7" roughness={0.35} />
      </RoundedBox>
      {/* Windshield */}
      <mesh position={[0, 0.135, trailerLen / 2 + 0.072]}>
        <boxGeometry args={[0.12, 0.055, 0.01]} />
        <meshStandardMaterial color="#1C1B18" roughness={0.2} />
      </mesh>
      {/* Wheels */}
      {[-0.08, 0.08].map((wx) => (
        <group key={wx}>
          <mesh position={[wx, 0.035, trailerLen / 2 + 0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, 0.025, 10]} />
            <meshStandardMaterial color="#1C1B18" roughness={0.8} />
          </mesh>
          <mesh position={[wx, 0.035, -trailerLen / 2 + 0.02]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, 0.025, 10]} />
            <meshStandardMaterial color="#1C1B18" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function SimulatedTruckMarker({
  timeline,
  simHour,
}: {
  timeline: RouteTimeline;
  simHour: number;
}) {
  const { pos, rotY, stranded, completed } = useMemo(() => {
    const verts = timeline.vertices;
    if (verts.length < 2) {
      return { pos: [0, 0.08, 0] as [number, number, number], rotY: 0, stranded: false, completed: true };
    }
    const maxAllowedKm = GAME_CONFIG.logistics.maxRouteHours * timeline.speed;
    const rawKm = simHour * timeline.speed;
    const totalKm = verts[verts.length - 1].cumKm;
    const clampedKm = timeline.isOverTime ? Math.min(rawKm, maxAllowedKm) : Math.min(rawKm, totalKm);
    const isStranded = timeline.isOverTime && rawKm >= maxAllowedKm;
    const isCompleted = !timeline.isOverTime && rawKm >= totalKm;

    for (let i = 0; i < verts.length - 1; i++) {
      const a = verts[i];
      const b = verts[i + 1];
      if (clampedKm <= b.cumKm || i === verts.length - 2) {
        const segLen = Math.max(0.001, b.cumKm - a.cumKm);
        const f = Math.max(0, Math.min(1, (clampedKm - a.cumKm) / segLen));
        const px = a.pos[0] + (b.pos[0] - a.pos[0]) * f;
        const pz = a.pos[2] + (b.pos[2] - a.pos[2]) * f;
        const dx = b.pos[0] - a.pos[0];
        const dz = b.pos[2] - a.pos[2];
        return {
          pos: [px, 0.14, pz] as [number, number, number],
          rotY: Math.atan2(dx, dz),
          stranded: isStranded,
          completed: isCompleted,
        };
      }
    }
    return { pos: verts[0].pos, rotY: 0, stranded: isStranded, completed: isCompleted };
  }, [timeline, simHour]);

  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <DetailedMiniTruck truckType={timeline.truckType} color={timeline.color} stranded={stranded} />
      {stranded && (
        <Html position={[0, 0.42, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="px-1.5 py-0.5 rounded bg-[#C23B32] text-white text-[9px] font-mono font-bold whitespace-nowrap shadow">
            40h LIMIT!
          </div>
        </Html>
      )}
      {completed && simHour > 1 && (
        <Html position={[0, 0.36, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="px-1.5 py-0.5 rounded bg-[#1E7E4E] text-white text-[8px] font-mono font-semibold whitespace-nowrap shadow">
            Back at HQ ({timeline.routeHours}h)
          </div>
        </Html>
      )}
    </group>
  );
}

function CourierParcelArc({
  start,
  end,
  simHour,
}: {
  start: [number, number, number];
  end: [number, number, number];
  simHour: number;
}) {
  const mid: [number, number, number] = [
    (start[0] + end[0]) / 2,
    0.72,
    (start[2] + end[2]) / 2,
  ];
  const t = Math.min(1, simHour / 18); // 3PL parcel arrives around hour 18
  const x = (1 - t) * (1 - t) * start[0] + 2 * (1 - t) * t * mid[0] + t * t * end[0];
  const y = (1 - t) * (1 - t) * start[1] + 2 * (1 - t) * t * mid[1] + t * t * end[1];
  const z = (1 - t) * (1 - t) * start[2] + 2 * (1 - t) * t * mid[2] + t * t * end[2];

  return (
    <group>
      <Line
        points={[start, mid, end]}
        color="#64748B"
        dashed
        dashSize={0.18}
        gapSize={0.12}
        lineWidth={1.6}
      />
      {t < 1 && (
        <mesh position={[x, y, z]}>
          <boxGeometry args={[0.11, 0.11, 0.11]} />
          <meshStandardMaterial color="#64748B" roughness={0.4} />
        </mesh>
      )}
    </group>
  );
}

function ReplayClockDriver({
  active,
  onTick,
}: {
  active: boolean;
  onTick: (deltaHours: number) => void;
}) {
  useFrame((_, delta) => {
    if (!active) return;
    // 40 simulated hours in ~14 real seconds (~2.85h/sec)
    onTick(Math.min(delta, 0.1) * 2.85);
  });
  return null;
}

export interface AnatoliaMap3DProps {
  customers: ActiveCityCustomer[];
  routes: EvaluatedTruckRoute[];
  activeTruckId: string | null;
  outsourcedCityIds: string[];
  paused: boolean;
  onToggleCity: (cityId: string) => void;
  onToggleOutsource?: (cityId: string) => void;
}

export default function AnatoliaMap3D({
  customers,
  routes,
  activeTruckId,
  outsourcedCityIds,
  paused,
  onToggleCity,
  onToggleOutsource,
}: AnatoliaMap3DProps) {
  const [hoveredCityId, setHoveredCityId] = useState<string | null>(null);
  const [simHour, setSimHour] = useState<number>(14);
  const [playingReplay, setPlayingReplay] = useState<boolean>(true);

  const depot = GAME_CONFIG.logistics.depot;
  const [depX, depZ] = mapTo3D(depot.x, depot.y);
  const custMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  useEffect(() => {
    document.body.style.cursor = hoveredCityId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredCityId]);

  const routeTimelines: RouteTimeline[] = useMemo(() => {
    return routes
      .map((route, rIdx) => {
        if (route.stops.length === 0) return null;
        const color = TRUCK_PALETTE[rIdx % TRUCK_PALETTE.length];
        const vertices: RouteTimeline['vertices'] = [
          { pos: [depX, 0.14, depZ], cumKm: 0 },
        ];
        const stopArrivalHours = new Map<string, number>();
        let prevMapPt: { x: number; y: number } = depot;
        let cumKm = 0;

        for (const cid of route.stops) {
          const c = custMap.get(cid);
          if (!c) continue;
          cumKm += calculateDistance(prevMapPt, c);
          const [cx, cz] = mapTo3D(c.x, c.y);
          vertices.push({ pos: [cx, 0.14, cz], cumKm, cityId: cid });
          stopArrivalHours.set(cid, Math.round((cumKm / route.speed) * 10) / 10);
          prevMapPt = c;
        }
        cumKm += calculateDistance(prevMapPt, depot);
        vertices.push({ pos: [depX, 0.14, depZ], cumKm });

        return {
          truckId: route.truckId,
          truckType: route.truckType,
          label: route.label,
          color,
          speed: route.speed,
          routeHours: route.routeHours,
          isOverTime: route.isOverTime,
          vertices,
          stopArrivalHours,
        };
      })
      .filter((t): t is RouteTimeline => Boolean(t));
  }, [routes, custMap, depX, depZ, depot]);

  const cityAssignment = useMemo(() => {
    const map = new Map<
      string,
      {
        color: string;
        stopNumber?: number;
        is3PL?: boolean;
        arrivalHour?: number;
        truckLabel?: string;
      }
    >();
    outsourcedCityIds.forEach((cid) =>
      map.set(cid, { color: '#64748B', is3PL: true, arrivalHour: 18 })
    );
    routeTimelines.forEach((tl) => {
      let sIdx = 0;
      tl.stopArrivalHours.forEach((arrH, cid) => {
        sIdx += 1;
        map.set(cid, {
          color: tl.color,
          stopNumber: sIdx,
          arrivalHour: arrH,
          truckLabel: tl.label,
        });
      });
    });
    return map;
  }, [routeTimelines, outsourcedCityIds]);

  const hasActiveDispatches = routeTimelines.length > 0 || outsourcedCityIds.length > 0;
  const deliveredByNow = useMemo(() => {
    let count = 0;
    cityAssignment.forEach((info) => {
      if (
        info.arrivalHour !== undefined &&
        info.arrivalHour <= GAME_CONFIG.logistics.maxRouteHours &&
        simHour >= info.arrivalHour
      ) {
        count += 1;
      }
    });
    return count;
  }, [cityAssignment, simHour]);

  const handleTick = (deltaH: number) => {
    setSimHour((prev) => {
      const next = prev + deltaH;
      return next > 40 ? 0 : next;
    });
  };

  return (
    <div
      className="relative w-full h-full"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas camera={{ position: [0.15, 5.7, 6.2], fov: 38 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.86} />
        <directionalLight position={[5, 9, 5]} intensity={1.08} />
        <directionalLight position={[-5, 4, -4]} intensity={0.35} color="#FFF2D6" />

        <ReplayClockDriver
          active={!paused && playingReplay && hasActiveDispatches}
          onTick={handleTick}
        />

        {/* Muted warm coastal sea plane */}
        <mesh position={[0, -0.23, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[16, 10]} />
          <meshStandardMaterial color="#D8D3C6" roughness={0.95} />
        </mesh>

        {/* Sculpted 3D Turkey Coastline & Anatolian Plateau */}
        <SculptedTurkeyLandmass />

        {/* Gebze HQ Depot */}
        <group position={[depX, 0.04, depZ]}>
          <RoundedBox args={[0.36, 0.52, 0.36]} radius={0.04} position={[0, 0.26, 0]}>
            <meshStandardMaterial color="#1C1B18" roughness={0.4} />
          </RoundedBox>
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.14, 8]} />
            <meshStandardMaterial color="#C84B24" />
          </mesh>
          <Html position={[0, 0.78, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18] text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
              HQ Gebze
            </div>
          </Html>
        </group>

        {/* 20 Interactive City Demand Towers */}
        {customers.map((city) => {
          if (city.demand <= 0) return null;
          const [cx, cz] = mapTo3D(city.x, city.y);
          const height = Math.max(0.26, (city.demand / 300) * 1.1);
          const assigned = cityAssignment.get(city.id);
          const delivered =
            Boolean(assigned) &&
            assigned!.arrivalHour !== undefined &&
            assigned!.arrivalHour <= GAME_CONFIG.logistics.maxRouteHours &&
            simHour >= assigned!.arrivalHour;
          const color = delivered ? '#1E7E4E' : assigned ? assigned.color : '#8C857A';
          const isHovered = hoveredCityId === city.id;

          return (
            <group key={city.id} position={[cx, 0.04, cz]}>
              {/* Delivery completion ground halo */}
              {delivered && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                  <ringGeometry args={[0.2, 0.29, 20]} />
                  <meshStandardMaterial color="#1E7E4E" transparent opacity={0.65} />
                </mesh>
              )}

              <mesh
                position={[0, height / 2, 0]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredCityId(city.id);
                }}
                onPointerOut={() => setHoveredCityId((cur) => (cur === city.id ? null : cur))}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey && onToggleOutsource) {
                    onToggleOutsource(city.id);
                  } else {
                    onToggleCity(city.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.stopPropagation();
                  e.nativeEvent.preventDefault();
                  onToggleOutsource?.(city.id);
                }}
              >
                <cylinderGeometry args={[0.15, 0.19, height, 14]} />
                <meshStandardMaterial
                  color={color}
                  roughness={0.42}
                  emissive={delivered || isHovered ? color : assigned ? assigned.color : '#000000'}
                  emissiveIntensity={isHovered ? 0.42 : delivered ? 0.25 : assigned ? 0.12 : 0}
                />
              </mesh>

              {(isHovered || assigned) && (
                <Html position={[0, height + 0.16, 0]} center style={{ pointerEvents: 'none' }}>
                  {isHovered ? (
                    <div className="px-2 py-0.5 rounded bg-[#1C1B18]/94 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
                      {city.name} · {city.demand}u
                      {assigned?.arrivalHour !== undefined
                        ? ` · ${assigned.is3PL ? '3PL' : `ETA ${assigned.arrivalHour}h`}`
                        : ` · 3PL ₺${(city.demand * GAME_CONFIG.logistics.thirdPartyRatePerUnit).toLocaleString()}`}
                    </div>
                  ) : assigned?.stopNumber ? (
                    <div
                      className="w-4 h-4 rounded-full text-white text-[9px] font-mono font-bold flex items-center justify-center shadow"
                      style={{ backgroundColor: delivered ? '#1E7E4E' : assigned.color }}
                    >
                      {delivered ? '✓' : assigned.stopNumber}
                    </div>
                  ) : (
                    <div
                      className="px-1 py-0.5 rounded text-white text-[8px] font-mono font-bold shadow"
                      style={{ backgroundColor: delivered ? '#1E7E4E' : '#64748B' }}
                    >
                      {delivered ? '3PL✓' : '3PL'}
                    </div>
                  )}
                </Html>
              )}
            </group>
          );
        })}

        {/* Multi-Truck Route Lines & Time-Synced Detailed Miniature Trucks */}
        {routeTimelines.map((tl) => {
          const isEditing = tl.truckId === activeTruckId;
          return (
            <group key={tl.truckId}>
              <Line
                points={tl.vertices.map((v) => v.pos)}
                color={tl.isOverTime ? '#C23B32' : tl.color}
                lineWidth={isEditing ? 3.2 : 2}
                transparent
                opacity={isEditing ? 1 : 0.72}
              />
              <SimulatedTruckMarker timeline={tl} simHour={simHour} />
            </group>
          );
        })}

        {/* 3PL Outsourced Courier Arcs */}
        {outsourcedCityIds.map((cid) => {
          const c = custMap.get(cid);
          if (!c) return null;
          const [cx, cz] = mapTo3D(c.x, c.y);
          return (
            <CourierParcelArc
              key={`3pl-${cid}`}
              start={[depX, 0.14, depZ]}
              end={[cx, 0.18, cz]}
              simHour={simHour}
            />
          );
        })}

        <OrbitControls
          enablePan={false}
          minDistance={4.8}
          maxDistance={10.8}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 6}
        />
      </Canvas>

      {/* Interactive 0h -> 40h Dispatch Replay Scrubber Bar */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#1C1B18]/90 text-[#FDFBF7] px-3 py-2 rounded-xl backdrop-blur-sm text-[11px]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlayingReplay((p) => !p)}
            disabled={!hasActiveDispatches}
            aria-label={playingReplay ? 'Pause dispatch replay' : 'Play dispatch replay'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white font-medium disabled:opacity-40"
          >
            {playingReplay && !paused ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{playingReplay && !paused ? 'Replay' : 'Paused'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSimHour(0)}
            disabled={!hasActiveDispatches}
            aria-label="Reset clock to 0 hours"
            className="p-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <span className="font-mono font-semibold tabular-nums text-[#F4F1EA]">
            {simHour.toFixed(1)}h / 40h
          </span>
        </div>

        <input
          type="range"
          aria-label="Scrub 40-hour dispatch clock"
          min={0}
          max={40}
          step={0.5}
          value={simHour}
          onChange={(e) => {
            setPlayingReplay(false);
            setSimHour(Number(e.target.value));
          }}
          className="flex-1 min-w-[120px] max-w-[260px] accent-[#C84B24]"
        />

        <div className="font-mono text-[10px] text-[#D8D1C4] hidden md:block">
          Delivered: <strong className="text-[#4CC38A]">{deliveredByNow}/{cityAssignment.size}</strong> · Left-click: Route · Right/Shift-click: 3PL
        </div>
      </div>
    </div>
  );
}
