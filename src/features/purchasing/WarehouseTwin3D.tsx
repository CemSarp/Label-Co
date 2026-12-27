import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import type * as THREE from 'three';
import type { PendingPurchaseOrder, WarehouseUpgradeId } from '../../engine';

export interface WarehouseTwin3DProps {
  boxes: number;
  labels: number;
  warehouseCapacity: number;
  projectedPeakStock: number;
  currentTurn: number;
  pendingOrders: PendingPurchaseOrder[];
  selectedExpediteId: string | null;
  warehouseUpgrade: WarehouseUpgradeId;
  paused: boolean;
  onSelectExpedite?: (orderId: string) => void;
}

const SUPPLIER_COLORS: Record<number, string> = {
  1: '#C84B24',
  2: '#265C9B',
  3: '#1F7A6B',
};

function DockTruck({
  order,
  laneIndex,
  turnsAway,
  expeditedSelected,
  paused,
  onClick,
}: {
  order: PendingPurchaseOrder;
  laneIndex: number;
  turnsAway: number;
  expeditedSelected: boolean;
  paused: boolean;
  onClick?: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const baseZ = -1.2 + laneIndex * 0.9;
  const baseX = -3.85 - Math.min(2, Math.max(0, turnsAway - 1)) * 0.55;
  const color = SUPPLIER_COLORS[order.supplierId] || '#57524A';

  useFrame(({ clock }) => {
    if (!groupRef.current || paused) return;
    groupRef.current.position.x = baseX + Math.sin(clock.getElapsedTime() * 1.8 + laneIndex) * 0.08;
  });

  return (
    <group
      ref={groupRef}
      position={[baseX, 0.22, baseZ]}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      <RoundedBox args={[0.82, 0.36, 0.36]} radius={0.04}>
        <meshStandardMaterial
          color={color}
          emissive={expeditedSelected ? '#F59E0B' : '#000000'}
          emissiveIntensity={expeditedSelected ? 0.45 : 0}
          roughness={0.45}
        />
      </RoundedBox>
      <RoundedBox args={[0.24, 0.28, 0.34]} radius={0.03} position={[0.48, -0.04, 0]}>
        <meshStandardMaterial color="#FDFBF7" roughness={0.5} />
      </RoundedBox>
      <Html position={[0, 0.45, 0]} center style={{ pointerEvents: 'none' }}>
        <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/88 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap">
          R{expeditedSelected ? Math.max(1, order.arrivalTurn - 1) : order.arrivalTurn} ·{' '}
          {order.boxes + order.labels}u
        </div>
      </Html>
    </group>
  );
}

export default function WarehouseTwin3D({
  boxes,
  labels,
  warehouseCapacity,
  projectedPeakStock,
  currentTurn,
  pendingOrders,
  selectedExpediteId,
  warehouseUpgrade,
  paused,
  onSelectExpedite,
}: WarehouseTwin3DProps) {
  const totalSlots = 24;
  const boxSlots = Math.min(totalSlots, Math.round((boxes / Math.max(1, warehouseCapacity)) * totalSlots));
  const labelSlots = Math.min(
    totalSlots - boxSlots,
    Math.round((labels / Math.max(1, warehouseCapacity)) * totalSlots)
  );
  const overflowUnits = Math.max(0, projectedPeakStock - warehouseCapacity);
  const overflowStacks = overflowUnits > 0 ? Math.min(6, Math.max(1, Math.ceil(overflowUnits / 400))) : 0;

  const palletPositions = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        for (let tier = 0; tier < 2; tier++) {
          out.push([-1.2 + col * 0.95, 0.25 + tier * 0.56, -1.15 + row * 1.15]);
        }
      }
    }
    return out;
  }, []);

  const visibleOrders = pendingOrders.slice(0, 4);
  const previewExpansionBays = warehouseUpgrade === 'large' ? 2 : warehouseUpgrade === 'normal' ? 1 : 0;

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0.5, 4.7, 6.8], fov: 37 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.82} />
        <directionalLight position={[6, 9, 5]} intensity={1.08} />
        <directionalLight position={[-5, 4, -3]} intensity={0.35} color="#FFE9C7" />

        {/* Warehouse concrete floor */}
        <RoundedBox args={[8.8, 0.24, 4.4]} radius={0.08} position={[-0.2, -0.12, 0]}>
          <meshStandardMaterial color="#DFD8CA" roughness={0.9} />
        </RoundedBox>
        <gridHelper args={[8.4, 16, '#C2BAAB', '#D5CEC0']} position={[-0.2, 0.01, 0]} />

        {/* Loading dock apron on left */}
        <mesh position={[-3.2, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.1, 3.8]} />
          <meshStandardMaterial color="#46423B" roughness={0.95} />
        </mesh>

        {/* Rack steel uprights */}
        {[-1.15, 0, 1.15].map((z, rIdx) => (
          <group key={rIdx} position={[0.25, 0, z]}>
            <RoundedBox args={[3.9, 0.06, 0.72]} radius={0.02} position={[0, 0.52, 0]}>
              <meshStandardMaterial color="#4B4842" roughness={0.7} />
            </RoundedBox>
            <RoundedBox args={[3.9, 0.06, 0.72]} radius={0.02} position={[0, 1.08, 0]}>
              <meshStandardMaterial color="#4B4842" roughness={0.7} />
            </RoundedBox>
          </group>
        ))}

        {/* Stacked Box & Label Pallets */}
        {palletPositions.map((pos, idx) => {
          const isBox = idx < boxSlots;
          const isLabel = !isBox && idx < boxSlots + labelSlots;
          if (!isBox && !isLabel) return null;
          return (
            <RoundedBox key={idx} args={[0.66, 0.42, 0.56]} radius={0.03} position={pos}>
              <meshStandardMaterial
                color={isBox ? '#C68537' : '#265C9B'}
                roughness={0.62}
              />
            </RoundedBox>
          );
        })}

        {/* Aisle overflow danger pallets when projected peak > warehouse capacity */}
        {Array.from({ length: overflowStacks }).map((_, idx) => (
          <RoundedBox
            key={`ov-${idx}`}
            args={[0.56, 0.46, 0.5]}
            radius={0.03}
            position={[-1.4 + idx * 0.72, 0.23, 1.75]}
          >
            <meshStandardMaterial color="#C23B32" roughness={0.5} />
          </RoundedBox>
        ))}

        {/* Translucent expansion bay preview */}
        {Array.from({ length: previewExpansionBays }).map((_, idx) => (
          <RoundedBox
            key={`exp-${idx}`}
            args={[1.1, 1.25, 3.3]}
            radius={0.05}
            position={[2.95 + idx * 1.22, 0.62, 0]}
          >
            <meshStandardMaterial color="#1F7A6B" transparent opacity={0.35} />
          </RoundedBox>
        ))}

        {/* Approaching Supplier Trucks at Loading Dock */}
        {visibleOrders.map((order, idx) => (
          <DockTruck
            key={order.id}
            order={order}
            laneIndex={idx}
            turnsAway={Math.max(1, order.arrivalTurn - currentTurn)}
            expeditedSelected={selectedExpediteId === order.id}
            paused={paused}
            onClick={() => {
              if (!order.expedited && order.arrivalTurn > currentTurn + 1) {
                onSelectExpedite?.(order.id);
              }
            }}
          />
        ))}

        <OrbitControls
          enablePan={false}
          minDistance={5}
          maxDistance={10.5}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono">
          Ochre = Boxes ({boxes.toLocaleString()}) · Cobalt = Labels ({labels.toLocaleString()}) · Peak {projectedPeakStock.toLocaleString()} / {warehouseCapacity.toLocaleString()} cap
        </div>
        {overflowUnits > 0 ? (
          <div className="px-3 py-1.5 rounded-lg bg-[#C23B32] text-white text-[11px] font-mono">
            Aisle overflow: +{overflowUnits.toLocaleString()}u (₺5/u penalty risk)
          </div>
        ) : (
          <div className="px-3 py-1.5 rounded-lg bg-[#FDFBF7]/92 border border-[#1C1B18]/12 text-[#1C1B18] text-[11px] font-mono">
            Click R+2/R+3 dock trucks to toggle Air-Freight Expedite
          </div>
        )}
      </div>
    </div>
  );
}
