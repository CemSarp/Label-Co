import { useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import type * as THREE from 'three';
import type { CapacityExpansionId, MaintenanceTierId, QualityTierId } from '../../engine';

export interface FactoryTwin3DProps {
  regularCapacity: number;
  plannedMPS: number;
  overtimeUnits: number;
  rawBoxes: number;
  rawLabels: number;
  finishedGoods: number;
  scrapRate: number;
  maintenanceTier: MaintenanceTierId;
  qualityTier: QualityTierId;
  capacityExpansion: CapacityExpansionId;
  disabled?: boolean;
  paused: boolean;
  onCycleMaintenance: () => void;
  onToggleOvertime: () => void;
  onToggleQuality: () => void;
  onCycleExpansion: () => void;
}

type HoverZone = 'hoppers' | 'tpm' | 'overtime' | 'spc' | 'capex' | null;

function FactoryMotion({
  speedFactor,
  overtimeActive,
  scrapRate,
  paused,
}: {
  speedFactor: number;
  overtimeActive: boolean;
  scrapRate: number;
  paused: boolean;
}) {
  const mainBoxes = useRef<(THREE.Mesh | null)[]>([]);
  const otBoxes = useRef<(THREE.Mesh | null)[]>([]);
  const pressArmRef = useRef<THREE.Mesh>(null);
  const scrapRef = useRef<THREE.Mesh>(null);
  const spoolRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const rate = Math.max(0.18, speedFactor) * 0.55;

    mainBoxes.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const p = (t * rate + idx / 5) % 1;
      mesh.position.x = -2.25 + p * 4.5;
      // Box folds taller after passing the die-cutter press at x = -0.35
      mesh.scale.y = p > 0.42 ? 1 : 0.35;
      mesh.position.y = p > 0.42 ? 0.44 : 0.34;
    });

    otBoxes.current.forEach((mesh, idx) => {
      if (!mesh) return;
      mesh.visible = overtimeActive;
      if (!overtimeActive) return;
      const p = (t * 0.48 + idx / 3) % 1;
      mesh.position.x = -0.9 + p * 3.1;
    });

    if (pressArmRef.current) {
      pressArmRef.current.position.y = 0.88 + Math.sin(t * 5.2) * 0.12;
    }

    if (spoolRef.current) {
      spoolRef.current.rotation.y = t * 1.4;
    }

    if (scrapRef.current) {
      const sp = (t * Math.max(0.15, scrapRate * 22)) % 1;
      scrapRef.current.position.z = 0.42 + sp * 1.08;
      scrapRef.current.position.y = 0.4 - sp * 0.22;
      scrapRef.current.visible = scrapRate > 0.005;
    }
  });

  return (
    <>
      {/* Main line boxes (enter flat cardboard, exit folded cartons) */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={`m-${i}`}
          ref={(el) => {
            mainBoxes.current[i] = el;
          }}
          position={[-2.25 + (i / 5) * 4.5, 0.44, 0.1]}
        >
          <boxGeometry args={[0.3, 0.26, 0.26]} />
          <meshStandardMaterial color="#DFAC72" roughness={0.62} />
        </mesh>
      ))}

      {/* Overtime line boxes (appear live when Overtime shift is active) */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={`ot-${i}`}
          ref={(el) => {
            otBoxes.current[i] = el;
          }}
          position={[-0.9 + (i / 3) * 3.1, 0.42, -1.05]}
          visible={overtimeActive}
        >
          <boxGeometry args={[0.26, 0.24, 0.24]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.5} />
        </mesh>
      ))}

      {/* Moving die-cutter press arm */}
      <mesh ref={pressArmRef} position={[-0.45, 0.9, 0.1]}>
        <boxGeometry args={[0.52, 0.18, 0.56]} />
        <meshStandardMaterial color="#C84B24" roughness={0.45} />
      </mesh>

      {/* Rotating label adhesive spool */}
      <mesh ref={spoolRef} position={[-3.25, 0.75, 0.65]}>
        <cylinderGeometry args={[0.36, 0.36, 0.55, 20]} />
        <meshStandardMaterial color="#265C9B" roughness={0.45} />
      </mesh>

      {/* Rejected scrap carton sliding into red bin */}
      <mesh ref={scrapRef} position={[0.65, 0.36, 0.9]}>
        <boxGeometry args={[0.22, 0.18, 0.2]} />
        <meshStandardMaterial color="#C23B32" roughness={0.55} />
      </mesh>
    </>
  );
}

export default function FactoryTwin3D({
  regularCapacity,
  plannedMPS,
  overtimeUnits,
  rawBoxes,
  rawLabels,
  finishedGoods,
  scrapRate,
  maintenanceTier,
  qualityTier,
  capacityExpansion,
  disabled = false,
  paused,
  onCycleMaintenance,
  onToggleOvertime,
  onToggleQuality,
  onCycleExpansion,
}: FactoryTwin3DProps) {
  const [hovered, setHovered] = useState<HoverZone>(null);

  const beaconColor =
    maintenanceTier === 'predictive'
      ? '#1E7E4E'
      : maintenanceTier === 'scheduled'
      ? '#D68910'
      : '#C23B32';

  const expansionBays =
    capacityExpansion === 'large' ? 3 : capacityExpansion === 'medium' ? 2 : capacityExpansion === 'small' ? 1 : 0;

  const boxStackH = Math.max(0.24, Math.min(1.25, (rawBoxes / 2200) * 1.2));
  const fgStackH = Math.max(0.24, Math.min(1.4, (finishedGoods / 2500) * 1.35));
  const starved = Math.min(rawBoxes, rawLabels) < plannedMPS;
  const speedFactor = regularCapacity > 0 ? plannedMPS / regularCapacity : 0;

  const hoverPrompt: Record<Exclude<HoverZone, null>, string> = {
    hoppers: starved
      ? `Raw Hoppers SHORT (${rawBoxes}b / ${rawLabels}l < ${plannedMPS} MPS) — ask Purchasing to cover the gap!`
      : `Raw Hoppers OK (${rawBoxes.toLocaleString()} boxes · ${rawLabels.toLocaleString()} labels on hand)`,
    tpm: `CLICK to cycle Maintenance (Current: ${maintenanceTier} · ${maintenanceTier === 'predictive' ? '3%' : maintenanceTier === 'scheduled' ? '9%' : '22%'} failure risk)`,
    overtime: overtimeUnits > 0
      ? `CLICK to turn Overtime OFF (Currently +${overtimeUnits}u @ ₺18.50/u)`
      : `CLICK to activate +25% Overtime Shift (+${Math.round(regularCapacity * 0.25)}u @ ₺18.50/u)`,
    spc: `CLICK to toggle Six Sigma Vision Scanner (Current: ${qualityTier === 'spc' ? 'SPC 0.8% scrap' : 'Standard 2.8% scrap'})`,
    capex: `CLICK Expansion Pad to cycle permanent CapEx (Current: ${capacityExpansion === 'none' ? 'Hold' : capacityExpansion})`,
  };

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0.3, 4.5, 6.9], fov: 37 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.82} />
        <directionalLight position={[6, 9, 5]} intensity={1.1} />
        <directionalLight position={[-5, 5, -4]} intensity={0.35} color="#FFE9C7" />

        {/* Factory floor slab */}
        <RoundedBox args={[8.8, 0.24, 4.4]} radius={0.08} position={[0.1, -0.12, 0]}>
          <meshStandardMaterial color="#DFD8CA" roughness={0.9} />
        </RoundedBox>
        <gridHelper args={[8.4, 16, '#C2BAAB', '#D5CEC0']} position={[0.1, 0.01, 0]} />

        {/* 1. Left Raw Material Hoppers (glows red if starved) */}
        <group
          position={[-3.25, 0, 0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('hoppers');
          }}
          onPointerOut={() => setHovered((c) => (c === 'hoppers' ? null : c))}
        >
          <RoundedBox args={[0.9, boxStackH, 0.9]} radius={0.04} position={[0, boxStackH / 2, -0.58]}>
            <meshStandardMaterial
              color={starved ? '#C23B32' : '#B86B11'}
              emissive={starved ? '#C23B32' : '#000000'}
              emissiveIntensity={starved ? 0.25 : 0}
              roughness={0.62}
            />
          </RoundedBox>
          <RoundedBox args={[0.85, 0.22, 0.85]} radius={0.04} position={[0, 0.11, 0.65]}>
            <meshStandardMaterial color="#3B3832" roughness={0.7} />
          </RoundedBox>
        </group>

        {/* Main Steel Conveyor Belt */}
        <RoundedBox args={[4.8, 0.24, 0.68]} radius={0.04} position={[0, 0.13, 0.1]}>
          <meshStandardMaterial color="#2C2A26" roughness={0.85} />
        </RoundedBox>

        {/* 2. CLICKABLE Die-Cutter & TPM Maintenance Gantry */}
        <group
          position={[-0.45, 0, 0.1]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('tpm');
          }}
          onPointerOut={() => setHovered((c) => (c === 'tpm' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onCycleMaintenance();
          }}
        >
          {/* Straddling gantry legs */}
          <RoundedBox args={[0.85, 1.25, 0.24]} radius={0.04} position={[0, 0.62, -0.55]}>
            <meshStandardMaterial
              color="#3A3731"
              emissive={hovered === 'tpm' ? beaconColor : '#000000'}
              emissiveIntensity={hovered === 'tpm' ? 0.35 : 0}
              roughness={0.5}
            />
          </RoundedBox>
          <RoundedBox args={[0.85, 1.25, 0.24]} radius={0.04} position={[0, 0.62, 0.55]}>
            <meshStandardMaterial color="#3A3731" roughness={0.5} />
          </RoundedBox>
          <RoundedBox args={[0.92, 0.24, 1.4]} radius={0.04} position={[0, 1.22, 0]}>
            <meshStandardMaterial color="#262420" roughness={0.45} />
          </RoundedBox>
          {/* Glowing TPM status tower */}
          <mesh position={[0, 1.5, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.32, 18]} />
            <meshStandardMaterial color={beaconColor} emissive={beaconColor} emissiveIntensity={0.75} />
          </mesh>
          <Html position={[0, 1.82, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              TPM: {maintenanceTier} ↻
            </div>
          </Html>
        </group>

        {/* 3. CLICKABLE Overtime Shift Parallel Bay */}
        <group
          position={[0.6, 0, -1.05]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('overtime');
          }}
          onPointerOut={() => setHovered((c) => (c === 'overtime' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onToggleOvertime();
          }}
        >
          <RoundedBox args={[3.3, 0.2, 0.56]} radius={0.03} position={[0, 0.12, 0]}>
            <meshStandardMaterial
              color={overtimeUnits > 0 ? '#D97706' : '#7A746A'}
              emissive={overtimeUnits > 0 || hovered === 'overtime' ? '#D97706' : '#000000'}
              emissiveIntensity={overtimeUnits > 0 ? 0.32 : hovered === 'overtime' ? 0.22 : 0}
              roughness={0.55}
            />
          </RoundedBox>
          <RoundedBox args={[0.85, 0.85, 0.72]} radius={0.04} position={[-0.9, 0.44, 0]}>
            <meshStandardMaterial color={overtimeUnits > 0 ? '#B86B11' : '#57524A'} roughness={0.5} />
          </RoundedBox>
          <Html position={[0.75, 0.92, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              {overtimeUnits > 0 ? `Overtime ON (+${overtimeUnits}u)` : 'Overtime OFF · Click'}
            </div>
          </Html>
        </group>

        {/* 4. CLICKABLE Six Sigma Vision Gate & Scrap Bin */}
        <group
          position={[0.65, 0, 0.1]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('spc');
          }}
          onPointerOut={() => setHovered((c) => (c === 'spc' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onToggleQuality();
          }}
        >
          {/* Vision arch over conveyor */}
          <RoundedBox args={[0.24, 0.92, 0.96]} radius={0.03} position={[0, 0.46, 0]}>
            <meshStandardMaterial
              color={qualityTier === 'spc' ? '#1F7A6B' : '#7A746A'}
              emissive={qualityTier === 'spc' || hovered === 'spc' ? '#1F7A6B' : '#000000'}
              emissiveIntensity={qualityTier === 'spc' ? 0.35 : hovered === 'spc' ? 0.2 : 0}
              roughness={0.4}
            />
          </RoundedBox>
          {/* Side reject scrap bin */}
          <RoundedBox args={[0.76, 0.34, 0.72]} radius={0.04} position={[0, 0.17, 1.38]}>
            <meshStandardMaterial color={qualityTier === 'spc' ? '#1F7A6B' : '#A63329'} roughness={0.6} />
          </RoundedBox>
          <Html position={[0, 0.62, 1.38]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              {qualityTier === 'spc' ? 'SPC Vision ON (0.8%)' : 'SPC OFF (2.8%) · Click'}
            </div>
          </Html>
        </group>

        {/* 5. CLICKABLE Permanent CapEx Expansion Pad */}
        <group
          position={[3.45, 0, -0.75]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('capex');
          }}
          onPointerOut={() => setHovered((c) => (c === 'capex' ? null : c))}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onCycleExpansion();
          }}
        >
          <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.6, 2.2]} />
            <meshStandardMaterial
              color={expansionBays > 0 || hovered === 'capex' ? '#1F7A6B' : '#BDB5A6'}
              transparent
              opacity={0.45}
            />
          </mesh>
          {Array.from({ length: expansionBays }).map((_, idx) => (
            <RoundedBox
              key={idx}
              args={[1.2, 0.72, 0.56]}
              radius={0.04}
              position={[0, 0.38, -0.68 + idx * 0.68]}
            >
              <meshStandardMaterial color="#1F7A6B" transparent opacity={0.65} />
            </RoundedBox>
          ))}
          <Html position={[0, expansionBays > 0 ? 1.02 : 0.45, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              {expansionBays > 0 ? `CapEx +${capacityExpansion} ↻` : '+ Click CapEx Pad'}
            </div>
          </Html>
        </group>

        {/* Finished Goods Staging Yard */}
        <RoundedBox args={[0.92, fgStackH, 1.15]} radius={0.05} position={[3.1, fgStackH / 2, 1.05]}>
          <meshStandardMaterial color="#1E7E4E" roughness={0.55} />
        </RoundedBox>

        <FactoryMotion
          speedFactor={speedFactor}
          overtimeActive={overtimeUnits > 0}
          scrapRate={scrapRate}
          paused={paused}
        />

        <OrbitControls
          enablePan={false}
          minDistance={5}
          maxDistance={10.5}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/90 text-[#FDFBF7] text-[11px] font-mono">
          {hovered
            ? hoverPrompt[hovered]
            : 'Interactive Factory: click the TPM press, Overtime bay, Vision SPC scanner, or CapEx pad directly in 3D'}
        </div>
      </div>
    </div>
  );
}
