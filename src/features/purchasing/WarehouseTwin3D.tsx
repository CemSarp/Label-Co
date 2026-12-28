import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { EffectiveSupplier, PendingPurchaseOrder, WarehouseUpgradeId } from '../../engine';
import {
  BallisticSparks,
  EuroPalletStack,
  ParticlePlume,
  RealisticVehicle,
  STUDIO_GL_CONFIG,
  SpringLiftGroup,
  StudioRig,
  TexturedCarton,
} from '../../components/three/SceneKit';
import {
  getAsphaltTextures,
  getConcreteTextures,
  getHazardStripeTexture,
  getLabelRollTexture,
} from '../../components/three/textures';

export interface WarehouseTwin3DProps {
  boxes: number;
  labels: number;
  plannedNewBoxes: number;
  plannedNewLabels: number;
  warehouseCapacity: number;
  projectedPeakStock: number;
  currentTurn: number;
  suppliers: EffectiveSupplier[];
  pendingOrders: PendingPurchaseOrder[];
  qaAudit: boolean;
  warehouseUpgrade: WarehouseUpgradeId;
  disabled?: boolean;
  paused: boolean;
  onQuickOrderSupplier: (supplierId: number) => void;
  onToggleQaAudit: () => void;
  onCycleUpgrade: () => void;
}

const SUPPLIER_DOCKS = [
  { id: 1, z: -1.2, color: '#C84B24', quickQty: 500 },
  { id: 2, z: 0.0, color: '#265C9B', quickQty: 1500 },
  { id: 3, z: 1.2, color: '#1F7A6B', quickQty: 2000 },
];

/** Detailed Counterbalance Forklift with acceleration pitch suspension, lifting forks & flashing roof beacon */
function RealisticForklift({ active, paused }: { active: boolean; paused: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const forksRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current || paused) return;
    const t = clock.getElapsedTime();
    const omega = active ? 1.7 : 0.75;
    const xPos = -1.78 + Math.sin(t * omega) * 0.56;
    const accel = -Math.sin(t * omega); // proportional to acceleration -> suspension pitch!
    groupRef.current.position.x = xPos;
    groupRef.current.rotation.z = accel * (active ? 0.045 : 0.02);

    if (forksRef.current) {
      // Smooth hydraulic lift when nearing racks
      const lift = Math.max(0, Math.sin(t * omega - 0.5)) * 0.24;
      forksRef.current.position.y = 0.08 + lift;
    }
    if (beaconRef.current) {
      beaconRef.current.emissiveIntensity = 0.6 + Math.abs(Math.sin(t * 7)) * 1.4;
    }
  });

  return (
    <group ref={groupRef} position={[-1.78, 0.02, 0.58]}>
      {/* Counterweight yellow chassis */}
      <RoundedBox args={[0.42, 0.22, 0.3]} radius={0.035} position={[0, 0.16, 0]} castShadow>
        <meshStandardMaterial color="#E2A020" metalness={0.35} roughness={0.38} />
      </RoundedBox>
      {/* Overhead steel ROPS safety cage */}
      {[
        [-0.14, -0.12],
        [0.14, -0.12],
        [-0.14, 0.12],
        [0.14, 0.12],
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, 0.36, pz]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.26, 6]} />
          <meshStandardMaterial color="#1C1B18" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <RoundedBox args={[0.34, 0.03, 0.28]} radius={0.01} position={[0, 0.49, 0]} castShadow>
        <meshStandardMaterial color="#252420" metalness={0.55} roughness={0.45} />
      </RoundedBox>
      {/* Flashing amber warning strobe */}
      <mesh position={[-0.08, 0.54, 0]}>
        <cylinderGeometry args={[0.032, 0.036, 0.06, 10]} />
        <meshStandardMaterial
          ref={beaconRef}
          color="#FFB703"
          emissive="#FF9500"
          emissiveIntensity={1.4}
        />
      </mesh>
      {/* Hydraulic Dual-Rail Mast */}
      {[-0.09, 0.09].map((mz) => (
        <mesh key={mz} position={[0.23, 0.32, mz]} castShadow>
          <boxGeometry args={[0.045, 0.54, 0.04]} />
          <meshStandardMaterial color="#1F1E1B" metalness={0.68} roughness={0.32} />
        </mesh>
      ))}
      {/* Lifting Forks + Corrugated Taped Carton */}
      <group ref={forksRef} position={[0.38, 0.08, 0]}>
        {[-0.07, 0.07].map((fz) => (
          <mesh key={fz} position={[0, 0, fz]}>
            <boxGeometry args={[0.28, 0.02, 0.035]} />
            <meshStandardMaterial color="#52504A" metalness={0.75} roughness={0.3} />
          </mesh>
        ))}
        <TexturedCarton size={[0.25, 0.21, 0.24]} position={[0.02, 0.12, 0]} />
      </group>
      {/* 4 Rubber Tires */}
      {[
        [-0.14, -0.16],
        [-0.14, 0.16],
        [0.14, -0.16],
        [0.14, 0.16],
      ].map(([wx, wz], i) => (
        <mesh key={i} position={[wx, 0.065, wz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.065, 0.05, 12]} />
          <meshStandardMaterial color="#181816" roughness={0.88} />
        </mesh>
      ))}
    </group>
  );
}

function QaLaserCurtain({ active, paused }: { active: boolean; paused: boolean }) {
  const beamRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!beamRef.current || !active || paused) return;
    beamRef.current.position.y = 0.54 + Math.sin(clock.getElapsedTime() * 5.2) * 0.34;
  });
  if (!active) return null;
  return (
    <mesh ref={beamRef} position={[0, 0.54, 0]}>
      <planeGeometry args={[0.05, 1.38]} />
      <meshBasicMaterial
        color="#38BDF8"
        transparent
        opacity={0.55}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function RackPalletItem({
  position,
  kind,
  paused,
}: {
  position: [number, number, number];
  kind: 'box' | 'label' | 'ghost';
  paused: boolean;
}) {
  const labelTex = useMemo(() => getLabelRollTexture(), []);
  const ref = useRef<THREE.Group>(null);
  const phys = useRef({ y: 0.26, vy: 0 });

  useFrame(({ clock }, rawDelta) => {
    if (!ref.current) return;
    if (kind === 'ghost') {
      ref.current.position.y =
        position[1] + (paused ? 0 : Math.sin(clock.getElapsedTime() * 2.5 + position[0] * 2) * 0.025);
      return;
    }
    if (paused) {
      ref.current.position.y = position[1];
      return;
    }
    const dt = Math.min(rawDelta, 0.04);
    const p = phys.current;
    const ay = -p.y * 190 - p.vy * 14;
    p.vy += ay * dt;
    p.y += p.vy * dt;
    ref.current.position.y = position[1] + Math.max(0, p.y);
  });

  if (kind === 'label') {
    return (
      <group ref={ref} position={position}>
        {/* Dual upright glossy adhesive label spools */}
        {[-0.14, 0.14].map((lx) => (
          <mesh key={lx} position={[lx, 0.02, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.13, 0.13, 0.36, 18]} />
            <meshStandardMaterial map={labelTex} roughness={0.28} metalness={0.08} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group ref={ref} position={position}>
      <TexturedCarton
        size={[0.56, 0.36, 0.48]}
        tint={kind === 'ghost' ? '#6EE7B7' : '#FFFFFF'}
        ghost={kind === 'ghost'}
      />
    </group>
  );
}

export default function WarehouseTwin3D({
  boxes,
  labels,
  plannedNewBoxes,
  plannedNewLabels,
  warehouseCapacity,
  projectedPeakStock,
  currentTurn,
  suppliers,
  qaAudit,
  warehouseUpgrade,
  disabled = false,
  paused,
  onQuickOrderSupplier,
  onToggleQaAudit,
  onCycleUpgrade,
}: WarehouseTwin3DProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.cursor = hovered && !disabled ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, disabled]);

  const concrete = useMemo(() => getConcreteTextures(5, 3), []);
  const asphalt = useMemo(() => getAsphaltTextures(2, 3), []);
  const hazardTex = useMemo(() => getHazardStripeTexture(8), []);

  const totalSlots = 24;
  const boxSlots = Math.min(totalSlots, Math.round((boxes / Math.max(1, warehouseCapacity)) * totalSlots));
  const labelSlots = Math.min(
    totalSlots - boxSlots,
    Math.round((labels / Math.max(1, warehouseCapacity)) * totalSlots)
  );
  const ghostSlots = Math.min(
    totalSlots - boxSlots - labelSlots,
    Math.round(((plannedNewBoxes + plannedNewLabels) / Math.max(1, warehouseCapacity)) * totalSlots)
  );

  const overflowUnits = Math.max(0, projectedPeakStock - warehouseCapacity);
  const overflowStacks = overflowUnits > 0 ? Math.min(6, Math.max(1, Math.ceil(overflowUnits / 400))) : 0;

  const palletPositions = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        for (let tier = 0; tier < 2; tier++) {
          out.push([-0.65 + col * 0.85, 0.24 + tier * 0.54, -1.12 + row * 1.12]);
        }
      }
    }
    return out;
  }, []);

  const previewExpansionBays = warehouseUpgrade === 'large' ? 2 : warehouseUpgrade === 'normal' ? 1 : 0;

  const getHoverText = () => {
    if (hovered === 'qa') {
      return `CLICK QA Arch to toggle Incoming QA Audit (Currently ${qaAudit ? 'ON · ₺1,500' : 'OFF'})`;
    }
    if (hovered === 'expand') {
      return `CLICK Expansion Yard to cycle Rack Upgrade (Currently: ${warehouseUpgrade})`;
    }
    if (hovered?.startsWith('dock-')) {
      const id = Number(hovered.split('-')[1]);
      const sup = suppliers.find((s) => s.id === id);
      const dock = SUPPLIER_DOCKS.find((d) => d.id === id);
      if (sup && dock) {
        return `CLICK ${sup.name} Truck to quick-order +${dock.quickQty} boxes & labels (₺${sup.prices.boxes}/b, Arrives R${currentTurn + sup.leadTime})`;
      }
    }
    return 'Click Alpha / Beta / Delta semi-trucks at dock to order directly · Click QA Arch or Expansion Yard to configure';
  };

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows
        camera={{ position: [0.35, 4.7, 7.2], fov: 36 }}
        dpr={[1, 2]}
        gl={STUDIO_GL_CONFIG}
      >
        <StudioRig bg="#ECE6DA" contactY={0.012} contactScale={14} />

        {/* Poured Industrial Concrete Warehouse Floor */}
        <RoundedBox args={[9.6, 0.26, 4.6]} radius={0.08} position={[0, -0.13, 0]} receiveShadow>
          <meshStandardMaterial
            map={concrete.map}
            bumpMap={concrete.bumpMap}
            bumpScale={0.016}
            roughness={0.86}
          />
        </RoundedBox>

        {/* Gritty Asphalt Loading Dock Apron on Left */}
        <mesh position={[-3.45, 0.013, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.5, 4.1]} />
          <meshStandardMaterial
            map={asphalt.map}
            bumpMap={asphalt.bumpMap}
            bumpScale={0.02}
            roughness={0.92}
          />
        </mesh>

        {/* Diagonal Yellow/Black Dock Safety Bumper Strip */}
        <mesh position={[-2.18, 0.016, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
          <planeGeometry args={[4.1, 0.14]} />
          <meshStandardMaterial map={hazardTex} roughness={0.68} />
        </mesh>

        {/* 3 CLICKABLE Branded Detailed Supplier Semi-Trucks at Loading Bays */}
        {SUPPLIER_DOCKS.map((dock) => {
          const sup = suppliers.find((s) => s.id === dock.id);
          if (!sup) return null;
          const isHov = hovered === `dock-${dock.id}`;
          return (
            <SpringLiftGroup
              key={dock.id}
              position={[-3.42, 0.015, dock.z]}
              rotation={[0, -Math.PI / 2, 0]}
              targetY={isHov ? 0.08 : 0}
              targetScale={isHov ? 1.04 : 1}
              paused={paused}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHovered(`dock-${dock.id}`);
              }}
              onPointerOut={() => setHovered((c) => (c === `dock-${dock.id}` ? null : c))}
              onClick={(e) => {
                e.stopPropagation();
                if (!disabled) onQuickOrderSupplier(dock.id);
              }}
            >
              <RealisticVehicle type="semi" color={dock.color} scale={0.96} paused={paused} />
              <ParticlePlume
                origin={[0.18, 0.78, 0.56]}
                color="#E5E0D6"
                count={7}
                speed={0.45}
                spread={0.14}
                rise={0.5}
                size={0.045}
                opacity={0.32}
                paused={paused}
              />
              <Html position={[0, 0.92, 0.32]} center style={{ pointerEvents: 'none' }}>
                <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
                  +{dock.quickQty} {sup.shortName} (R+{sup.leadTime})
                </div>
              </Html>
            </SpringLiftGroup>
          );
        })}

        {/* CLICKABLE Receiving QA Laser Inspection Arch */}
        <SpringLiftGroup
          position={[-2.02, 0, -0.58]}
          targetY={hovered === 'qa' ? 0.05 : 0}
          targetScale={hovered === 'qa' ? 1.03 : 1}
          paused={paused}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('qa');
          }}
          onPointerOut={() => setHovered((c) => (c === 'qa' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onToggleQaAudit();
          }}
        >
          {[-0.68, 0.68].map((pz) => (
            <RoundedBox key={pz} args={[0.2, 1.06, 0.14]} radius={0.025} position={[0, 0.53, pz]} castShadow>
              <meshStandardMaterial
                color={qaAudit ? '#265C9B' : '#6A655C'}
                metalness={0.58}
                roughness={0.34}
              />
            </RoundedBox>
          ))}
          <RoundedBox args={[0.24, 0.16, 1.54]} radius={0.03} position={[0, 1.06, 0]} castShadow>
            <meshStandardMaterial
              color={qaAudit ? '#1D4B82' : '#57524A'}
              emissive={qaAudit ? '#265C9B' : '#000000'}
              emissiveIntensity={qaAudit ? 0.45 : 0}
              metalness={0.6}
              roughness={0.28}
            />
          </RoundedBox>
          <QaLaserCurtain active={qaAudit} paused={paused} />
          <Html position={[0.24, 1.38, 0.25]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
              QA Audit: {qaAudit ? 'ON' : 'OFF'}
            </div>
          </Html>
        </SpringLiftGroup>

        {/* Realistic Industrial Steel Pallet Racking (Blue Uprights + Orange Safety Beams) */}
        {[-1.12, 0, 1.12].map((z, rIdx) => (
          <group key={rIdx} position={[0.62, 0, z]}>
            {/* Vertical steel rack uprights */}
            {[-1.65, -0.55, 0.55, 1.65].map((ux) =>
              [-0.31, 0.31].map((uz) => (
                <mesh key={`${ux}-${uz}`} position={[ux, 0.62, uz]} castShadow>
                  <boxGeometry args={[0.055, 1.24, 0.055]} />
                  <meshStandardMaterial color="#244B7A" metalness={0.62} roughness={0.38} />
                </mesh>
              ))
            )}
            {/* High-visibility orange horizontal steel load beams */}
            {[0.48, 1.02].map((by) => (
              <group key={by}>
                <RoundedBox args={[3.42, 0.065, 0.66]} radius={0.012} position={[0, by, 0]} castShadow receiveShadow>
                  <meshStandardMaterial color="#3A3832" metalness={0.5} roughness={0.5} />
                </RoundedBox>
                <mesh position={[0, by, 0.34]}>
                  <boxGeometry args={[3.42, 0.05, 0.025]} />
                  <meshStandardMaterial color="#D97706" metalness={0.35} roughness={0.42} />
                </mesh>
              </group>
            ))}
          </group>
        ))}

        {/* Stacked Textured Cartons, Glossy Label Spools, & Translucent Ghost Preview Pallets */}
        {palletPositions.map((pos, idx) => {
          const isBox = idx < boxSlots;
          const isLabel = !isBox && idx < boxSlots + labelSlots;
          const isGhost = !isBox && !isLabel && idx < boxSlots + labelSlots + ghostSlots;
          if (!isBox && !isLabel && !isGhost) return null;
          return (
            <RackPalletItem
              key={`${idx}-${isBox ? 'b' : isLabel ? 'l' : 'g'}`}
              position={pos}
              kind={isBox ? 'box' : isLabel ? 'label' : 'ghost'}
              paused={paused}
            />
          );
        })}

        {/* Red Tilted Floor Overflow Euro-Pallets + Warning Sparks */}
        {Array.from({ length: overflowStacks }).map((_, idx) => (
          <EuroPalletStack
            key={`ov-${idx}`}
            position={[-0.95 + idx * 0.66, 0.015, 1.78]}
            tint="#FCA5A5"
            accentBand="#C23B32"
            tilted
            paused={paused}
          />
        ))}
        {overflowUnits > 0 && (
          <BallisticSparks
            origin={[0.45, 0.42, 1.78]}
            color="#EF4444"
            count={10}
            cycleSeconds={1.5}
            spreadVel={1.0}
            upVel={1.3}
            floorY={0.03}
            size={0.032}
            paused={paused}
          />
        )}

        {/* CLICKABLE Structural Expansion Yard on Right */}
        <SpringLiftGroup
          position={[3.5, 0, 0]}
          targetY={hovered === 'expand' ? 0.05 : 0}
          paused={paused}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('expand');
          }}
          onPointerOut={() => setHovered((c) => (c === 'expand' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onCycleUpgrade();
          }}
        >
          <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1.8, 3.45]} />
            <meshStandardMaterial
              color={previewExpansionBays > 0 || hovered === 'expand' ? '#1F7A6B' : '#B8B0A1'}
              transparent
              opacity={0.42}
            />
          </mesh>
          {Array.from({ length: previewExpansionBays }).map((_, idx) => (
            <RoundedBox
              key={idx}
              args={[0.72, 1.26, 3.12]}
              radius={0.04}
              position={[-0.38 + idx * 0.82, 0.64, 0]}
              castShadow
            >
              <meshStandardMaterial
                color="#1F7A6B"
                emissive="#1F7A6B"
                emissiveIntensity={0.22}
                transparent
                opacity={0.5}
                metalness={0.4}
                roughness={0.25}
              />
            </RoundedBox>
          ))}
          <Html position={[0, previewExpansionBays > 0 ? 1.48 : 0.45, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
              {previewExpansionBays > 0 ? `Expand: ${warehouseUpgrade} ↻` : '+ Click Expand Racks'}
            </div>
          </Html>
        </SpringLiftGroup>

        <RealisticForklift active={plannedNewBoxes + plannedNewLabels > 0} paused={paused} />

        <OrbitControls
          enablePan={false}
          minDistance={5.4}
          maxDistance={11}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/90 text-[#FDFBF7] text-[11px] font-mono backdrop-blur-sm">
          {getHoverText()}
        </div>
        {overflowUnits > 0 && (
          <div className="px-3 py-1.5 rounded-lg bg-[#C23B32] text-white text-[11px] font-mono shadow">
            Overflow +{overflowUnits.toLocaleString()}u (₺5/u penalty)
          </div>
        )}
      </div>
    </div>
  );
}
