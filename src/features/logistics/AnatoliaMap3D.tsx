import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  GAME_CONFIG,
  type ActiveCityCustomer,
  type EvaluatedTruckRoute,
} from '../../engine';
import { TRUCK_PALETTE } from './palette';

function mapTo3D(x: number, y: number): [number, number] {
  // Maps 0..100 Turkey coordinate grid to [-4.5..4.5, -2.0..2.0]
  return [(x - 50) * 0.092, (y - 50) * 0.046];
}

function AnimatedRouteTruck({
  points,
  color,
  speed,
  paused,
}: {
  points: [number, number, number][];
  color: string;
  speed: number;
  paused: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const curve = useMemo(() => {
    const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    return new THREE.CatmullRomCurve3(vecs);
  }, [points]);

  useFrame(({ clock }) => {
    if (!ref.current || paused) return;
    const t = (clock.getElapsedTime() * (speed / 260)) % 1;
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    ref.current.position.copy(pos);
    ref.current.rotation.y = Math.atan2(tangent.x, tangent.z);
  });

  if (points.length < 2) return null;
  return (
    <group ref={ref} position={points[0]}>
      <RoundedBox args={[0.18, 0.16, 0.34]} radius={0.03} position={[0, 0.1, 0]}>
        <meshStandardMaterial color={color} roughness={0.4} />
      </RoundedBox>
    </group>
  );
}

export interface AnatoliaMap3DProps {
  customers: ActiveCityCustomer[];
  routes: EvaluatedTruckRoute[];
  activeTruckId: string | null;
  outsourcedCityIds: string[];
  paused: boolean;
  onToggleCity: (cityId: string) => void;
}

export default function AnatoliaMap3D({
  customers,
  routes,
  activeTruckId,
  outsourcedCityIds,
  paused,
  onToggleCity,
}: AnatoliaMap3DProps) {
  const [hoveredCityId, setHoveredCityId] = useState<string | null>(null);
  const depot = GAME_CONFIG.logistics.depot;
  const [depX, depZ] = mapTo3D(depot.x, depot.y);

  const cityAssignment = useMemo(() => {
    const map = new Map<string, { color: string; stopNumber?: number; is3PL?: boolean }>();
    outsourcedCityIds.forEach((cid) => map.set(cid, { color: '#64748B', is3PL: true }));
    routes.forEach((route, rIdx) => {
      const color = TRUCK_PALETTE[rIdx % TRUCK_PALETTE.length];
      route.stops.forEach((cid, sIdx) => {
        map.set(cid, { color, stopNumber: sIdx + 1 });
      });
    });
    return map;
  }, [routes, outsourcedCityIds]);

  const custMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0.1, 5.8, 6.2], fov: 38 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.85} />
        <directionalLight position={[5, 9, 5]} intensity={1.05} />
        <directionalLight position={[-5, 4, -4]} intensity={0.35} color="#FFF2D6" />

        {/* Sea backdrop */}
        <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[14, 9]} />
          <meshStandardMaterial color="#DFDCD3" roughness={0.95} />
        </mesh>

        {/* Sculpted Anatolian Peninsula Landmass */}
        <RoundedBox args={[9.4, 0.24, 4.1]} radius={0.14} position={[0.1, -0.08, 0.02]}>
          <meshStandardMaterial color="#EDE7DA" roughness={0.85} />
        </RoundedBox>
        <gridHelper args={[9.2, 18, '#CBC3B3', '#DFD9CB']} position={[0.1, 0.05, 0.02]} />

        {/* Gebze Depot HQ Tower */}
        <group position={[depX, 0.05, depZ]}>
          <RoundedBox args={[0.38, 0.65, 0.38]} radius={0.04} position={[0, 0.325, 0]}>
            <meshStandardMaterial color="#1C1B18" roughness={0.4} />
          </RoundedBox>
          <Html position={[0, 0.82, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18] text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              HQ Depot
            </div>
          </Html>
        </group>

        {/* 20 Extruded City Demand Towers */}
        {customers.map((city) => {
          if (city.demand <= 0) return null;
          const [cx, cz] = mapTo3D(city.x, city.y);
          const height = Math.max(0.28, (city.demand / 300) * 1.15);
          const assigned = cityAssignment.get(city.id);
          const color = assigned ? assigned.color : '#8C857A';
          const isHovered = hoveredCityId === city.id;

          return (
            <group key={city.id} position={[cx, 0.05, cz]}>
              <mesh
                position={[0, height / 2, 0]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredCityId(city.id);
                }}
                onPointerOut={() => setHoveredCityId((cur) => (cur === city.id ? null : cur))}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCity(city.id);
                }}
              >
                <cylinderGeometry args={[0.16, 0.2, height, 14]} />
                <meshStandardMaterial
                  color={color}
                  roughness={0.45}
                  emissive={assigned || isHovered ? color : '#000000'}
                  emissiveIntensity={isHovered ? 0.35 : assigned ? 0.16 : 0}
                />
              </mesh>
              {(isHovered || assigned) && (
                <Html position={[0, height + 0.18, 0]} center style={{ pointerEvents: 'none' }}>
                  {isHovered ? (
                    <div className="px-2 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
                      {city.name} · {city.demand}u
                    </div>
                  ) : assigned?.stopNumber ? (
                    <div
                      className="w-4 h-4 rounded-full text-white text-[9px] font-mono font-bold flex items-center justify-center shadow"
                      style={{ backgroundColor: assigned.color }}
                    >
                      {assigned.stopNumber}
                    </div>
                  ) : (
                    <div className="px-1 py-0.5 rounded bg-[#64748B] text-white text-[8px] font-mono font-bold shadow">
                      3PL
                    </div>
                  )}
                </Html>
              )}
            </group>
          );
        })}

        {/* Simultaneous Multi-Truck Elevated Route Arcs & Live Animated Trucks */}
        {routes.map((route, rIdx) => {
          if (route.stops.length === 0) return null;
          const color = TRUCK_PALETTE[rIdx % TRUCK_PALETTE.length];
          const isEditing = route.truckId === activeTruckId;
          const pts: [number, number, number][] = [[depX, 0.16, depZ]];
          route.stops.forEach((cid) => {
            const c = custMap.get(cid);
            if (!c) return;
            const [cx, cz] = mapTo3D(c.x, c.y);
            pts.push([cx, 0.24, cz]);
          });
          pts.push([depX, 0.16, depZ]);

          return (
            <group key={route.truckId}>
              <Line
                points={pts}
                color={color}
                lineWidth={isEditing ? 3.5 : 2}
                transparent
                opacity={isEditing ? 1 : 0.72}
              />
              <AnimatedRouteTruck points={pts} color={color} speed={route.speed} paused={paused} />
            </group>
          );
        })}

        {/* 3PL Outsourced dashed rays from depot */}
        {outsourcedCityIds.map((cid) => {
          const c = custMap.get(cid);
          if (!c) return null;
          const [cx, cz] = mapTo3D(c.x, c.y);
          return (
            <Line
              key={`3pl-${cid}`}
              points={[
                [depX, 0.14, depZ],
                [(depX + cx) / 2, 0.65, (depZ + cz) / 2],
                [cx, 0.2, cz],
              ]}
              color="#64748B"
              dashed
              dashSize={0.2}
              gapSize={0.14}
              lineWidth={1.6}
            />
          );
        })}

        <OrbitControls
          enablePan={false}
          minDistance={4.8}
          maxDistance={10.5}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 6}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono">
          Click any 3D city tower to toggle stop on active truck · Drag to orbit · Toggle 2D for precision click
        </div>
      </div>
    </div>
  );
}
