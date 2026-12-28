import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  GAME_CONFIG,
  calculateDistance,
  type ActiveCityCustomer,
  type EvaluatedTruckRoute,
  type TruckTypeId,
} from '../../engine';
import {
  BallisticSparks,
  ParticlePlume,
  RealisticVehicle,
  STUDIO_GL_CONFIG,
  SpringLiftGroup,
  StudioRig,
} from '../../components/three/SceneKit';
import {
  getAnatoliaTerrainTextures,
  getWaterTextures,
} from '../../components/three/textures';
import { TRUCK_PALETTE } from './palette';

function mapTo3D(x: number, y: number): [number, number] {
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

/** Animated Shimmering Mediterranean / Aegean / Black Sea Plane */
function AnimatedSeaSurface({ paused }: { paused: boolean }) {
  const water = useMemo(() => getWaterTextures(), []);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const dt = Math.min(rawDelta, 0.05);
    water.map.offset.x = (water.map.offset.x + dt * 0.025) % 1;
    water.map.offset.y = (water.map.offset.y + dt * 0.015) % 1;
    water.bumpMap.offset.x = (water.bumpMap.offset.x - dt * 0.02) % 1;
    water.bumpMap.offset.y = (water.bumpMap.offset.y + dt * 0.018) % 1;
  });

  return (
    <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[48, 34]} />
      <meshStandardMaterial
        map={water.map}
        bumpMap={water.bumpMap}
        bumpScale={0.04}
        metalness={0.28}
        roughness={0.34}
      />
    </mesh>
  );
}

/** Sculpted Topographic 3D Turkey Landmass with normalized terrain UVs & mountain relief peaks */
function SculptedTurkeyLandmass() {
  const terrain = useMemo(() => getAnatoliaTerrainTextures(), []);

  const landGeo = useMemo(() => {
    const shape = new THREE.Shape();
    TURKEY_COAST_POINTS.forEach(([x, y], idx) => {
      const [wx, wz] = mapTo3D(x, y);
      if (idx === 0) shape.moveTo(wx, -wz);
      else shape.lineTo(wx, -wz);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);

    // Normalize UVs across Turkey bounding box so hypsometric terrain texture maps pixel-accurately!
    const posAttr = geo.attributes.position;
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const pz = posAttr.getZ(i);
      const u = THREE.MathUtils.clamp((px + 4.75) / 9.5, 0, 1);
      const v = THREE.MathUtils.clamp(1 - (pz + 2.4) / 4.8, 0, 1);
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;
    return geo;
  }, []);

  // Stylized topographic relief peaks (Kaçkar, Ağrı/Erzurum, Erciyes, Taurus, Uludağ)
  const mountainPeaks: { pos: [number, number]; r: number; h: number; snow?: boolean }[] = [
    { pos: mapTo3D(88, 25), r: 0.42, h: 0.34, snow: true }, // Kaçkar / Ağrı
    { pos: mapTo3D(78, 27), r: 0.34, h: 0.26 }, // Pontic ridge
    { pos: mapTo3D(91, 44), r: 0.36, h: 0.3, snow: true }, // Eastern highlands
    { pos: mapTo3D(58, 56), r: 0.3, h: 0.24, snow: true }, // Mt. Erciyes
    { pos: mapTo3D(41, 74), r: 0.44, h: 0.24 }, // Taurus ridge
    { pos: mapTo3D(24, 37), r: 0.26, h: 0.18 }, // Uludağ
  ];

  return (
    <group>
      {/* Subtle Turquoise Coastal Shelf Ring */}
      <mesh geometry={landGeo} position={[0, -0.24, 0]} scale={[1.015, 0.3, 1.025]}>
        <meshStandardMaterial color="#B7D7D8" transparent opacity={0.55} roughness={0.4} />
      </mesh>
      {/* Main Hypsometric Topographic Anatolian Peninsula */}
      <mesh geometry={landGeo} position={[0, -0.22, 0]} receiveShadow castShadow>
        <meshStandardMaterial
          map={terrain.map}
          bumpMap={terrain.bumpMap}
          bumpScale={0.06}
          roughness={0.82}
          metalness={0.04}
        />
      </mesh>
      {/* Sculpted Mountain Ridges */}
      {mountainPeaks.map((m, idx) => (
        <group key={idx} position={[m.pos[0], 0.04, m.pos[1]]}>
          <mesh position={[0, m.h / 2, 0]} castShadow receiveShadow>
            <coneGeometry args={[m.r, m.h, 7]} />
            <meshStandardMaterial color="#B8A283" roughness={0.9} flatShading />
          </mesh>
          {m.snow && (
            <mesh position={[0, m.h * 0.78, 0]}>
              <coneGeometry args={[m.r * 0.34, m.h * 0.36, 7]} />
              <meshStandardMaterial color="#F7F5EF" roughness={0.7} flatShading />
            </mesh>
          )}
        </group>
      ))}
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

/** Smooth Elevated 3D Highway Conduit Tube instead of skinny flat line */
function HighwayRouteTube({
  vertices,
  color,
  isEditing,
  isOverTime,
}: {
  vertices: [number, number, number][];
  color: string;
  isEditing: boolean;
  isOverTime: boolean;
}) {
  const tubeGeo = useMemo(() => {
    if (vertices.length < 2) return null;
    const pts = vertices.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
    return new THREE.TubeGeometry(curve, Math.max(24, vertices.length * 14), isEditing ? 0.036 : 0.024, 8, false);
  }, [vertices, isEditing]);

  if (!tubeGeo) return null;
  const col = isOverTime ? '#C23B32' : color;
  return (
    <mesh geometry={tubeGeo} castShadow>
      <meshStandardMaterial
        color={col}
        emissive={col}
        emissiveIntensity={isEditing ? 0.38 : 0.16}
        roughness={0.32}
        metalness={0.25}
        transparent
        opacity={isEditing ? 0.96 : 0.75}
      />
    </mesh>
  );
}

function SimulatedTruckMarker({
  timeline,
  simHour,
  paused,
}: {
  timeline: RouteTimeline;
  simHour: number;
  paused: boolean;
}) {
  const { pos, rotY, stranded, completed } = useMemo(() => {
    const verts = timeline.vertices;
    if (verts.length < 2) {
      return { pos: [0, 0.1, 0] as [number, number, number], rotY: 0, stranded: false, completed: true };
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
          pos: [px, 0.08, pz] as [number, number, number],
          rotY: Math.atan2(dx, dz),
          stranded: isStranded,
          completed: isCompleted,
        };
      }
    }
    return { pos: verts[0].pos, rotY: 0, stranded: isStranded, completed: isCompleted };
  }, [timeline, simHour]);

  const moving = !completed && !stranded && simHour > 0;

  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <RealisticVehicle
        type={timeline.truckType}
        color={timeline.color}
        scale={0.34}
        moving={moving}
        stranded={stranded}
        paused={paused}
      />
      {/* Subtle highway dust / exhaust trail behind moving trucks */}
      {moving && (
        <ParticlePlume
          origin={[0, 0.14, -0.24]}
          color="#EAE4D7"
          count={6}
          speed={1.2}
          spread={0.09}
          rise={0.18}
          size={0.032}
          opacity={0.42}
          paused={paused}
        />
      )}
      {stranded && (
        <>
          <BallisticSparks
            origin={[0, 0.2, 0]}
            color="#EF4444"
            count={10}
            cycleSeconds={1.0}
            spreadVel={0.7}
            upVel={1.2}
            floorY={0.05}
            size={0.03}
            paused={paused}
          />
          <Html position={[0, 0.44, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#C23B32] text-white text-[9px] font-mono font-bold whitespace-nowrap shadow">
              40h LIMIT!
            </div>
          </Html>
        </>
      )}
      {completed && simHour > 1 && (
        <Html position={[0, 0.38, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="px-1.5 py-0.5 rounded bg-[#1E7E4E] text-white text-[8px] font-mono font-semibold whitespace-nowrap shadow">
            Back at HQ ({timeline.routeHours}h)
          </div>
        </Html>
      )}
    </group>
  );
}

/** 3PL Express Air-Freight Cargo Plane gliding along an elevated translucent flight arc */
function ExpressAirCourierArc({
  start,
  end,
  simHour,
  paused,
}: {
  start: [number, number, number];
  end: [number, number, number];
  simHour: number;
  paused: boolean;
}) {
  const { tubeGeo, planePos, planeRotY, inFlight } = useMemo(() => {
    const p0 = new THREE.Vector3(...start);
    const p2 = new THREE.Vector3(...end);
    const mid = new THREE.Vector3(
      (start[0] + end[0]) / 2,
      0.92,
      (start[2] + end[2]) / 2
    );
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
    const geo = new THREE.TubeGeometry(curve, 24, 0.015, 6, false);
    const t = Math.min(1, simHour / 18);
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    return {
      tubeGeo: geo,
      planePos: [pt.x, pt.y, pt.z] as [number, number, number],
      planeRotY: Math.atan2(tan.x, tan.z),
      inFlight: t > 0.01 && t < 0.99,
    };
  }, [start, end, simHour]);

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial
          color="#64748B"
          emissive="#94A3B8"
          emissiveIntensity={0.28}
          transparent
          opacity={0.62}
        />
      </mesh>
      {inFlight && (
        <group position={planePos} rotation={[0, planeRotY, 0]}>
          {/* Fuselage */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.032, 0.022, 0.24, 10]} />
            <meshStandardMaterial color="#F7F5EF" metalness={0.45} roughness={0.25} />
          </mesh>
          {/* Swept Wings */}
          <mesh position={[0, 0, 0.01]} castShadow>
            <boxGeometry args={[0.28, 0.014, 0.07]} />
            <meshStandardMaterial color="#475569" metalness={0.55} roughness={0.3} />
          </mesh>
          {/* Tail Fin */}
          <mesh position={[0, 0.035, -0.095]}>
            <boxGeometry args={[0.014, 0.06, 0.045]} />
            <meshStandardMaterial color="#C84B24" roughness={0.35} />
          </mesh>
          <ParticlePlume
            origin={[0, 0, -0.14]}
            color="#FFFFFF"
            count={6}
            speed={1.4}
            spread={0.04}
            rise={0.04}
            size={0.025}
            opacity={0.5}
            paused={paused}
          />
        </group>
      )}
    </group>
  );
}

/** Expanding Emerald Pulse Halo when a city receives delivery */
function DeliveryPulseRing({ paused }: { paused: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current || paused) return;
    const u = (clock.getElapsedTime() * 0.9) % 1;
    const s = 0.8 + u * 0.95;
    ref.current.scale.set(s, s, 1);
    const mat = ref.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - u) * 0.65;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
      <ringGeometry args={[0.18, 0.26, 24]} />
      <meshBasicMaterial color="#22C55E" transparent opacity={0.55} depthWrite={false} />
    </mesh>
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
  const [simHour, setSimHour] = useState<number>(15);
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
          { pos: [depX, 0.12, depZ], cumKm: 0 },
        ];
        const stopArrivalHours = new Map<string, number>();
        let prevMapPt: { x: number; y: number } = depot;
        let cumKm = 0;

        for (const cid of route.stops) {
          const c = custMap.get(cid);
          if (!c) continue;
          cumKm += calculateDistance(prevMapPt, c);
          const [cx, cz] = mapTo3D(c.x, c.y);
          vertices.push({ pos: [cx, 0.12, cz], cumKm, cityId: cid });
          stopArrivalHours.set(cid, Math.round((cumKm / route.speed) * 10) / 10);
          prevMapPt = c;
        }
        cumKm += calculateDistance(prevMapPt, depot);
        vertices.push({ pos: [depX, 0.12, depZ], cumKm });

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
      <Canvas
        shadows
        camera={{ position: [0.15, 5.5, 6.0], fov: 38 }}
        dpr={[1, 2]}
        gl={STUDIO_GL_CONFIG}
      >
        <StudioRig bg="#C7D7DC" contactY={-0.2} contactScale={16} fogNear={11} fogFar={22} />

        <ReplayClockDriver
          active={!paused && playingReplay && hasActiveDispatches}
          onTick={handleTick}
        />

        {/* Animated Shimmering Mediterranean / Aegean / Black Sea */}
        <AnimatedSeaSurface paused={paused} />

        {/* Topographic Sculpted 3D Turkey Peninsula + Mountain Peaks */}
        <SculptedTurkeyLandmass />

        {/* Architectural Gebze HQ Depot Tower with Rotating Beacon */}
        <group position={[depX, 0.04, depZ]}>
          <RoundedBox args={[0.38, 0.5, 0.38]} radius={0.04} position={[0, 0.25, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#1C1B18" metalness={0.55} roughness={0.35} />
          </RoundedBox>
          <mesh position={[0, 0.56, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.055, 0.16, 12]} />
            <meshStandardMaterial color="#C84B24" emissive="#C84B24" emissiveIntensity={0.85} />
          </mesh>
          <Html position={[0, 0.82, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18] text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
              HQ Gebze
            </div>
          </Html>
        </group>

        {/* 20 Architectural City Demand Beacons with Spring Hover & Emerald Delivery Bursts */}
        {customers.map((city) => {
          if (city.demand <= 0) return null;
          const [cx, cz] = mapTo3D(city.x, city.y);
          const height = Math.max(0.28, (city.demand / 300) * 1.05);
          const assigned = cityAssignment.get(city.id);
          const delivered =
            Boolean(assigned) &&
            assigned!.arrivalHour !== undefined &&
            assigned!.arrivalHour <= GAME_CONFIG.logistics.maxRouteHours &&
            simHour >= assigned!.arrivalHour;
          const justDelivered =
            delivered &&
            assigned!.arrivalHour !== undefined &&
            simHour - assigned!.arrivalHour < 3.5;
          const color = delivered ? '#1E7E4E' : assigned ? assigned.color : '#6B655D';
          const isHovered = hoveredCityId === city.id;

          return (
            <SpringLiftGroup
              key={city.id}
              position={[cx, 0.04, cz]}
              targetY={isHovered ? 0.08 : 0}
              targetScale={isHovered ? 1.08 : 1}
              paused={paused}
            >
              {/* Expanding animated delivery halo */}
              {delivered && <DeliveryPulseRing paused={paused} />}

              {/* Celebration particles when delivery arrives! */}
              {justDelivered && (
                <BallisticSparks
                  origin={[0, height + 0.05, 0]}
                  color="#4CC38A"
                  count={10}
                  cycleSeconds={1.1}
                  spreadVel={0.85}
                  upVel={1.3}
                  floorY={0.04}
                  size={0.028}
                  paused={paused}
                />
              )}

              {/* Stepped Metallic Base Pedestal */}
              <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.19, 0.22, 0.06, 16]} />
                <meshStandardMaterial color="#2C2A26" metalness={0.62} roughness={0.38} />
              </mesh>

              {/* Interactive Clickable Architectural City Tower */}
              <mesh
                position={[0, height / 2 + 0.05, 0]}
                castShadow
                receiveShadow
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
                <cylinderGeometry args={[0.13, 0.165, height, 16]} />
                <meshStandardMaterial
                  color={color}
                  metalness={0.35}
                  roughness={0.32}
                  emissive={delivered || isHovered ? color : assigned ? assigned.color : '#000000'}
                  emissiveIntensity={isHovered ? 0.45 : delivered ? 0.3 : assigned ? 0.12 : 0}
                />
              </mesh>

              {/* Glowing Glass Crown Cap */}
              <mesh position={[0, height + 0.075, 0]}>
                <cylinderGeometry args={[0.135, 0.135, 0.045, 16]} />
                <meshStandardMaterial
                  color="#FDFBF7"
                  emissive={delivered ? '#4CC38A' : assigned ? assigned.color : '#FFFFFF'}
                  emissiveIntensity={delivered ? 0.9 : 0.35}
                  roughness={0.18}
                />
              </mesh>

              {(isHovered || assigned) && (
                <Html position={[0, height + 0.24, 0]} center style={{ pointerEvents: 'none' }}>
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
            </SpringLiftGroup>
          );
        })}

        {/* Multi-Truck 3D Highway Conduit Tubes & Detailed Time-Synced Trucks */}
        {routeTimelines.map((tl) => {
          const isEditing = tl.truckId === activeTruckId;
          return (
            <group key={tl.truckId}>
              <HighwayRouteTube
                vertices={tl.vertices.map((v) => v.pos)}
                color={tl.color}
                isEditing={isEditing}
                isOverTime={tl.isOverTime}
              />
              <SimulatedTruckMarker timeline={tl} simHour={simHour} paused={paused} />
            </group>
          );
        })}

        {/* 3PL Express Air-Freight Cargo Plane Arcs */}
        {outsourcedCityIds.map((cid) => {
          const c = custMap.get(cid);
          if (!c) return null;
          const [cx, cz] = mapTo3D(c.x, c.y);
          return (
            <ExpressAirCourierArc
              key={`3pl-${cid}`}
              start={[depX, 0.14, depZ]}
              end={[cx, 0.18, cz]}
              simHour={simHour}
              paused={paused}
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
