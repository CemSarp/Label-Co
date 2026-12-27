import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import type * as THREE from 'three';
import type { EffectiveSupplier, PendingPurchaseOrder, WarehouseUpgradeId } from '../../engine';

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
  { id: 1, z: -1.15, color: '#C84B24', quickQty: 500 },
  { id: 2, z: 0.0, color: '#265C9B', quickQty: 1500 },
  { id: 3, z: 1.15, color: '#1F7A6B', quickQty: 2000 },
];

function ForkliftShuttle({ active, paused }: { active: boolean; paused: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || paused) return;
    const t = clock.getElapsedTime();
    ref.current.position.x = -1.9 + Math.sin(t * (active ? 1.8 : 0.7)) * 0.55;
  });

  return (
    <group ref={ref} position={[-1.9, 0.14, 0.55]}>
      {/* Yellow miniature forklift body */}
      <RoundedBox args={[0.38, 0.24, 0.28]} radius={0.04}>
        <meshStandardMaterial color="#E09F24" roughness={0.45} />
      </RoundedBox>
      {/* Lift mast */}
      <RoundedBox args={[0.05, 0.44, 0.24]} radius={0.01} position={[0.22, 0.1, 0]}>
        <meshStandardMaterial color="#1C1B18" roughness={0.6} />
      </RoundedBox>
      {/* Pallet on forks */}
      <RoundedBox args={[0.24, 0.18, 0.24]} radius={0.02} position={[0.36, 0.02, 0]}>
        <meshStandardMaterial color="#C68537" roughness={0.65} />
      </RoundedBox>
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
      <Canvas camera={{ position: [0.3, 4.7, 7.2], fov: 36 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.82} />
        <directionalLight position={[6, 9, 5]} intensity={1.08} />
        <directionalLight position={[-5, 4, -3]} intensity={0.35} color="#FFE9C7" />

        {/* Concrete slab */}
        <RoundedBox args={[9.4, 0.24, 4.4]} radius={0.08} position={[0, -0.12, 0]}>
          <meshStandardMaterial color="#DFD8CA" roughness={0.9} />
        </RoundedBox>
        <gridHelper args={[9.0, 18, '#C2BAAB', '#D5CEC0']} position={[0, 0.01, 0]} />

        {/* Asphalt loading dock yard on left */}
        <mesh position={[-3.35, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.3, 3.9]} />
          <meshStandardMaterial color="#3B3832" roughness={0.95} />
        </mesh>

        {/* 3 CLICKABLE Branded Supplier Semi-Trucks at Loading Bays */}
        {SUPPLIER_DOCKS.map((dock) => {
          const sup = suppliers.find((s) => s.id === dock.id);
          if (!sup) return null;
          const isHov = hovered === `dock-${dock.id}`;
          return (
            <group
              key={dock.id}
              position={[-3.35, isHov ? 0.06 : 0, dock.z]}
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
              {/* Trailer */}
              <RoundedBox args={[1.15, 0.44, 0.44]} radius={0.04} position={[0.1, 0.28, 0]}>
                <meshStandardMaterial
                  color={dock.color}
                  emissive={isHov ? dock.color : '#000000'}
                  emissiveIntensity={isHov ? 0.32 : 0}
                  roughness={0.45}
                />
              </RoundedBox>
              {/* Cab */}
              <RoundedBox args={[0.36, 0.34, 0.4]} radius={0.04} position={[-0.68, 0.23, 0]}>
                <meshStandardMaterial color="#FDFBF7" roughness={0.45} />
              </RoundedBox>
              <Html position={[-0.3, 0.72, 0]} center style={{ pointerEvents: 'none' }}>
                <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
                  +{dock.quickQty} {sup.shortName} (R+{sup.leadTime})
                </div>
              </Html>
            </group>
          );
        })}

        {/* CLICKABLE Receiving QA Laser Inspection Arch */}
        <group
          position={[-2.05, 0, -0.55]}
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
          <RoundedBox args={[0.22, 1.05, 1.45]} radius={0.03} position={[0, 0.52, 0]}>
            <meshStandardMaterial
              color={qaAudit ? '#265C9B' : '#7A746A'}
              emissive={qaAudit || hovered === 'qa' ? '#265C9B' : '#000000'}
              emissiveIntensity={qaAudit ? 0.4 : hovered === 'qa' ? 0.2 : 0}
              roughness={0.45}
            />
          </RoundedBox>
          <Html position={[0.25, 1.32, 0.25]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
              QA Audit: {qaAudit ? 'ON' : 'OFF'}
            </div>
          </Html>
        </group>

        {/* Industrial Pallet Racks */}
        {[-1.12, 0, 1.12].map((z, rIdx) => (
          <group key={rIdx} position={[0.62, 0, z]}>
            <RoundedBox args={[3.4, 0.06, 0.68]} radius={0.02} position={[0, 0.5, 0]}>
              <meshStandardMaterial color="#4B4842" roughness={0.7} />
            </RoundedBox>
            <RoundedBox args={[3.4, 0.06, 0.68]} radius={0.02} position={[0, 1.04, 0]}>
              <meshStandardMaterial color="#4B4842" roughness={0.7} />
            </RoundedBox>
          </group>
        ))}

        {/* Stacked Stock + Translucent Ghost Preview for Incoming Orders */}
        {palletPositions.map((pos, idx) => {
          const isBox = idx < boxSlots;
          const isLabel = !isBox && idx < boxSlots + labelSlots;
          const isGhost = !isBox && !isLabel && idx < boxSlots + labelSlots + ghostSlots;
          if (!isBox && !isLabel && !isGhost) return null;
          return (
            <RoundedBox key={idx} args={[0.6, 0.4, 0.52]} radius={0.03} position={pos}>
              <meshStandardMaterial
                color={isBox ? '#C68537' : isLabel ? '#265C9B' : '#1F7A6B'}
                transparent={isGhost}
                opacity={isGhost ? 0.42 : 1}
                roughness={0.6}
              />
            </RoundedBox>
          );
        })}

        {/* Aisle overflow stacks */}
        {Array.from({ length: overflowStacks }).map((_, idx) => (
          <RoundedBox
            key={`ov-${idx}`}
            args={[0.52, 0.42, 0.48]}
            radius={0.03}
            position={[-0.95 + idx * 0.68, 0.22, 1.78]}
          >
            <meshStandardMaterial color="#C23B32" roughness={0.5} />
          </RoundedBox>
        ))}

        {/* CLICKABLE Structural Expansion Yard on Right */}
        <group
          position={[3.45, 0, 0]}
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
          <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.8, 3.4]} />
            <meshStandardMaterial
              color={previewExpansionBays > 0 || hovered === 'expand' ? '#1F7A6B' : '#BDB5A6'}
              transparent
              opacity={0.42}
            />
          </mesh>
          {Array.from({ length: previewExpansionBays }).map((_, idx) => (
            <RoundedBox
              key={idx}
              args={[0.72, 1.25, 3.1]}
              radius={0.04}
              position={[-0.38 + idx * 0.82, 0.64, 0]}
            >
              <meshStandardMaterial color="#1F7A6B" transparent opacity={0.48} />
            </RoundedBox>
          ))}
          <Html position={[0, previewExpansionBays > 0 ? 1.48 : 0.45, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[9px] font-mono whitespace-nowrap shadow">
              {previewExpansionBays > 0 ? `Expand: ${warehouseUpgrade} ↻` : '+ Click Expand Racks'}
            </div>
          </Html>
        </group>

        <ForkliftShuttle active={plannedNewBoxes + plannedNewLabels > 0} paused={paused} />

        <OrbitControls
          enablePan={false}
          minDistance={5.4}
          maxDistance={11}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/90 text-[#FDFBF7] text-[11px] font-mono">
          {getHoverText()}
        </div>
        {overflowUnits > 0 && (
          <div className="px-3 py-1.5 rounded-lg bg-[#C23B32] text-white text-[11px] font-mono">
            Overflow +{overflowUnits.toLocaleString()}u (₺5/u penalty)
          </div>
        )}
      </div>
    </div>
  );
}
