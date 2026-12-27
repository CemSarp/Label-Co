import { useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import type * as THREE from 'three';
import { ROLE_META, type PublicGameState, type RoleDraftSignal, type RoleId } from '../../engine';

export interface CampusTwin3DProps {
  gameState: PublicGameState;
  submissions: Record<RoleId, boolean>;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
  allowedRole: RoleId | null; // null in solo (all clickable)
  paused: boolean;
  onSelectRole: (role: RoleId) => void;
}

function FlowParticles({ paused }: { paused: boolean }) {
  const rawRef = useRef<THREE.Mesh>(null);
  const fgRef = useRef<THREE.Mesh>(null);
  const truckRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    // Warehouse (-3.2) -> Factory (-1.0)
    if (rawRef.current) {
      const p = (t * 0.45) % 1;
      rawRef.current.position.x = -2.45 + p * 1.15;
    }
    // Factory (-1.0) -> Fleet Yard (1.25)
    if (fgRef.current) {
      const p = (t * 0.45 + 0.35) % 1;
      fgRef.current.position.x = -0.1 + p * 1.1;
    }
    // Fleet Yard (1.25) -> Market Hub (3.35)
    if (truckRef.current) {
      const p = (t * 0.32) % 1;
      truckRef.current.position.x = 1.85 + p * 1.15;
    }
  });

  return (
    <>
      {/* Raw carton sliding into factory */}
      <mesh ref={rawRef} position={[-1.9, 0.28, 0.25]}>
        <boxGeometry args={[0.22, 0.2, 0.22]} />
        <meshStandardMaterial color="#C68537" roughness={0.6} />
      </mesh>
      {/* Finished pallet sliding to fleet dock */}
      <mesh ref={fgRef} position={[0.45, 0.28, 0.25]}>
        <boxGeometry args={[0.24, 0.22, 0.24]} />
        <meshStandardMaterial color="#1E7E4E" roughness={0.55} />
      </mesh>
      {/* Miniature delivery van heading to market */}
      <group ref={truckRef} position={[2.3, 0.16, 0.45]}>
        <RoundedBox args={[0.42, 0.2, 0.2]} radius={0.03}>
          <meshStandardMaterial color="#C84B24" roughness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.15, 0.16, 0.19]} radius={0.02} position={[0.26, -0.02, 0]}>
          <meshStandardMaterial color="#FDFBF7" roughness={0.5} />
        </RoundedBox>
      </group>
    </>
  );
}

export default function CampusTwin3D({
  gameState,
  submissions,
  drafts,
  allowedRole,
  paused,
  onSelectRole,
}: CampusTwin3DProps) {
  const [hovered, setHovered] = useState<RoleId | null>(null);

  const rawTotal = gameState.inventory.boxes + gameState.inventory.labels;
  const whOverflow = rawTotal > gameState.purchasing.warehouseCapacity;
  const activeDemand = Object.values(gameState.activeDemands).reduce((s, v) => s + v, 0);
  const fgShort = gameState.inventory.finishedProducts < activeDemand;

  const canClick = (role: RoleId) => allowedRole === null || allowedRole === role;

  const buildingPrompt: Record<RoleId, string> = {
    purchasing: `Warehouse (${Math.round((rawTotal / Math.max(1, gameState.purchasing.warehouseCapacity)) * 100)}% full · ${gameState.inventory.boxes} boxes / ${gameState.inventory.labels} labels) — Click to open Purchasing`,
    production: `Packaging Factory (${gameState.capacity.base}u regular cap${drafts.production?.mpsQuantity !== undefined ? ` · Draft MPS ${drafts.production.mpsQuantity}u` : ''}) — Click to open Production`,
    logistics: `Fleet Dispatch Yard (${gameState.logistics.ownedFleet.length} trucks · ${gameState.inventory.finishedProducts} finished goods ready) — Click to open Logistics`,
    sales: `Anatolian Market Hub (${activeDemand} active orders${drafts.sales?.unitPrice ? ` · Draft price ₺${drafts.sales.unitPrice}` : ''}) — Click to open Sales`,
  };

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0, 4.7, 7.6], fov: 35 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.84} />
        <directionalLight position={[6, 9, 5]} intensity={1.1} />
        <directionalLight position={[-5, 4, -4]} intensity={0.35} color="#FFF2D6" />

        {/* Campus industrial ground plate */}
        <RoundedBox args={[9.8, 0.24, 3.8]} radius={0.1} position={[0, -0.12, 0]}>
          <meshStandardMaterial color="#E6DFD1" roughness={0.9} />
        </RoundedBox>
        <gridHelper args={[9.4, 18, '#C8C0B0', '#DDD7CA']} position={[0, 0.01, 0]} />

        {/* Connecting conveyor & highway road strip */}
        <mesh position={[0, 0.02, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[8.4, 0.52]} />
          <meshStandardMaterial color="#3B3832" roughness={0.95} />
        </mesh>

        {/* 1. PURCHASING — Raw Material Warehouse */}
        <group
          position={[-3.3, hovered === 'purchasing' ? 0.08 : 0, -0.35]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('purchasing');
          }}
          onPointerOut={() => setHovered((c) => (c === 'purchasing' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (canClick('purchasing')) onSelectRole('purchasing');
          }}
        >
          <RoundedBox args={[1.65, 0.95, 1.45]} radius={0.06} position={[0, 0.475, 0]}>
            <meshStandardMaterial
              color={whOverflow ? '#C23B32' : '#265C9B'}
              emissive={hovered === 'purchasing' ? '#265C9B' : '#000000'}
              emissiveIntensity={hovered === 'purchasing' ? 0.28 : 0}
              roughness={0.5}
            />
          </RoundedBox>
          {/* Roof vents & stacked stock preview */}
          <RoundedBox args={[1.35, 0.14, 1.15]} radius={0.03} position={[0, 1.0, 0]}>
            <meshStandardMaterial color="#1C1B18" roughness={0.6} />
          </RoundedBox>
          <RoundedBox args={[0.32, 0.28, 0.32]} radius={0.03} position={[-0.45, 0.16, 0.95]}>
            <meshStandardMaterial color="#C68537" roughness={0.65} />
          </RoundedBox>
          <Html position={[0, 1.38, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.purchasing.accent }} />
              <span>Warehouse{submissions.purchasing ? ' ✓' : ''}</span>
            </div>
          </Html>
        </group>

        {/* 2. PRODUCTION — Packaging Plant */}
        <group
          position={[-1.05, hovered === 'production' ? 0.08 : 0, -0.35]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('production');
          }}
          onPointerOut={() => setHovered((c) => (c === 'production' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (canClick('production')) onSelectRole('production');
          }}
        >
          <RoundedBox args={[1.75, 1.1, 1.5]} radius={0.06} position={[0, 0.55, 0]}>
            <meshStandardMaterial
              color="#B86B11"
              emissive={hovered === 'production' ? '#B86B11' : '#000000'}
              emissiveIntensity={hovered === 'production' ? 0.28 : 0}
              roughness={0.5}
            />
          </RoundedBox>
          {/* Sawtooth skylights */}
          {[-0.42, 0.42].map((x, idx) => (
            <RoundedBox key={idx} args={[0.55, 0.26, 1.25]} radius={0.03} position={[x, 1.2, 0]}>
              <meshStandardMaterial color="#F4F1EA" roughness={0.4} />
            </RoundedBox>
          ))}
          <Html position={[0, 1.56, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.production.accent }} />
              <span>Factory{submissions.production ? ' ✓' : ''}</span>
            </div>
          </Html>
        </group>

        {/* 3. LOGISTICS — Fleet Dispatch Yard */}
        <group
          position={[1.25, hovered === 'logistics' ? 0.08 : 0, -0.35]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('logistics');
          }}
          onPointerOut={() => setHovered((c) => (c === 'logistics' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (canClick('logistics')) onSelectRole('logistics');
          }}
        >
          <RoundedBox args={[1.55, 0.72, 1.4]} radius={0.06} position={[0, 0.36, 0]}>
            <meshStandardMaterial
              color={fgShort ? '#C23B32' : '#C84B24'}
              emissive={hovered === 'logistics' ? '#C84B24' : '#000000'}
              emissiveIntensity={hovered === 'logistics' ? 0.28 : 0}
              roughness={0.5}
            />
          </RoundedBox>
          {/* Parked fleet vehicles */}
          {gameState.logistics.ownedFleet.slice(0, 3).map((t, idx) => (
            <RoundedBox
              key={t.id}
              args={[0.45, 0.24, 0.24]}
              radius={0.03}
              position={[-0.45 + idx * 0.45, 0.14, 0.96]}
            >
              <meshStandardMaterial color="#FDFBF7" roughness={0.5} />
            </RoundedBox>
          ))}
          <Html position={[0, 1.15, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.logistics.accent }} />
              <span>Fleet Yard{submissions.logistics ? ' ✓' : ''}</span>
            </div>
          </Html>
        </group>

        {/* 4. SALES — Anatolian Market Hub */}
        <group
          position={[3.45, hovered === 'sales' ? 0.08 : 0, -0.35]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('sales');
          }}
          onPointerOut={() => setHovered((c) => (c === 'sales' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (canClick('sales')) onSelectRole('sales');
          }}
        >
          <RoundedBox args={[0.5, 0.78, 0.5]} radius={0.04} position={[-0.36, 0.39, 0.1]}>
            <meshStandardMaterial color="#1F7A6B" roughness={0.45} />
          </RoundedBox>
          <RoundedBox args={[0.55, 1.22, 0.55]} radius={0.04} position={[0.16, 0.61, -0.15]}>
            <meshStandardMaterial
              color="#1F7A6B"
              emissive={hovered === 'sales' ? '#1F7A6B' : '#000000'}
              emissiveIntensity={hovered === 'sales' ? 0.32 : 0}
              roughness={0.45}
            />
          </RoundedBox>
          <RoundedBox args={[0.42, 0.62, 0.42]} radius={0.04} position={[0.38, 0.31, 0.42]}>
            <meshStandardMaterial color="#2C9C89" roughness={0.45} />
          </RoundedBox>
          <Html position={[0.05, 1.5, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.sales.accent }} />
              <span>Market Hub{submissions.sales ? ' ✓' : ''}</span>
            </div>
          </Html>
        </group>

        <FlowParticles paused={paused} />

        <OrbitControls
          enablePan={false}
          minDistance={5.8}
          maxDistance={11}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono">
          {hovered
            ? buildingPrompt[hovered]
            : 'Click any facility in 3D (Warehouse, Factory, Fleet Yard, or Market Hub) to jump straight into its desk'}
        </div>
      </div>
    </div>
  );
}
