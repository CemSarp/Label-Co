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
  paused: boolean;
}

type StationKey = 'hoppers' | 'mainline' | 'overtime' | 'qc';

function AnimatedConveyor({
  speedFactor,
  scrapRate,
  paused,
}: {
  speedFactor: number;
  scrapRate: number;
  paused: boolean;
}) {
  const cartonsRef = useRef<(THREE.Mesh | null)[]>([]);
  const scrapRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const rate = Math.max(0.15, speedFactor) * 0.55;
    cartonsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const p = (t * rate + idx / 5) % 1;
      mesh.position.x = -2.1 + p * 4.2;
      mesh.position.y = 0.44 + Math.sin(p * Math.PI * 4) * 0.01;
    });
    if (scrapRef.current) {
      const sp = (t * Math.max(0.2, scrapRate * 16)) % 1;
      scrapRef.current.position.z = 0.5 + sp * 1.15;
      scrapRef.current.position.y = 0.42 - sp * 0.22;
      scrapRef.current.visible = scrapRate > 0.005;
    }
  });

  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            cartonsRef.current[i] = el;
          }}
          position={[-2.1 + (i / 5) * 4.2, 0.44, 0]}
        >
          <boxGeometry args={[0.32, 0.28, 0.28]} />
          <meshStandardMaterial color="#DFAC72" roughness={0.65} />
        </mesh>
      ))}
      {/* Reject scrap carton sliding down side chute */}
      <mesh ref={scrapRef} position={[0.45, 0.36, 0.85]}>
        <boxGeometry args={[0.24, 0.2, 0.22]} />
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
  paused,
}: FactoryTwin3DProps) {
  const [station, setStation] = useState<StationKey>('mainline');

  const beaconColor =
    maintenanceTier === 'predictive'
      ? '#1E7E4E'
      : maintenanceTier === 'scheduled'
      ? '#D68910'
      : '#C23B32';

  const expansionBays =
    capacityExpansion === 'large' ? 3 : capacityExpansion === 'medium' ? 2 : capacityExpansion === 'small' ? 1 : 0;

  const boxStackH = Math.max(0.2, Math.min(1.4, (rawBoxes / 2200) * 1.3));
  const labelStackH = Math.max(0.2, Math.min(1.4, (rawLabels / 2200) * 1.3));
  const fgStackH = Math.max(0.2, Math.min(1.5, (finishedGoods / 2500) * 1.4));
  const speedFactor = regularCapacity > 0 ? plannedMPS / regularCapacity : 0;

  const stationNote: Record<StationKey, string> = {
    hoppers: `Raw feed hoppers: ${rawBoxes.toLocaleString()} boxes · ${rawLabels.toLocaleString()} labels on hand`,
    mainline: `Main line (${regularCapacity}u reg): ${Math.min(plannedMPS, regularCapacity)}u scheduled · TPM ${maintenanceTier}`,
    overtime: overtimeUnits > 0
      ? `Overtime bay ACTIVE: ${overtimeUnits}u @ ₺18.50/u${expansionBays > 0 ? ` · Previewing +${expansionBays} CapEx bay(s)` : ''}`
      : `Overtime bay standby (0u)${expansionBays > 0 ? ` · Previewing +${expansionBays} new CapEx bay(s)` : ''}`,
    qc: `Quality chute (${qualityTier === 'spc' ? 'Six Sigma SPC' : 'Standard'}): ${(scrapRate * 100).toFixed(1)}% expected defect rate`,
  };

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0.4, 4.4, 6.6], fov: 37 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[6, 9, 5]} intensity={1.1} />
        <directionalLight position={[-5, 5, -4]} intensity={0.4} color="#FFE9C7" />

        {/* Factory concrete floor slab */}
        <RoundedBox args={[8.4, 0.24, 4.2]} radius={0.08} position={[0, -0.12, 0]}>
          <meshStandardMaterial color="#DCD5C7" roughness={0.9} />
        </RoundedBox>
        <gridHelper args={[8, 16, '#BFB7A8', '#CFC8BA']} position={[0, 0.01, 0]} />

        {/* 1. Left Raw Material Hoppers */}
        <group
          position={[-3.1, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            setStation('hoppers');
          }}
        >
          <RoundedBox args={[0.85, boxStackH, 0.85]} radius={0.04} position={[0, boxStackH / 2, -0.58]}>
            <meshStandardMaterial color="#B86B11" roughness={0.65} />
          </RoundedBox>
          <mesh position={[0, labelStackH / 2, 0.58]}>
            <cylinderGeometry args={[0.42, 0.42, labelStackH, 18]} />
            <meshStandardMaterial color="#265C9B" roughness={0.5} />
          </mesh>
        </group>

        {/* Central Conveyor Belt */}
        <RoundedBox args={[4.6, 0.26, 0.66]} radius={0.04} position={[0, 0.14, 0]}>
          <meshStandardMaterial color="#2C2A26" roughness={0.85} />
        </RoundedBox>

        {/* 2. Main Packaging & Label Applicator Arch */}
        <group
          position={[-0.45, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            setStation('mainline');
          }}
        >
          <RoundedBox args={[1.55, 1.15, 1.25]} radius={0.06} position={[0, 0.58, -0.95]}>
            <meshStandardMaterial color="#3A3731" roughness={0.55} />
          </RoundedBox>
          {/* TPM Maintenance status beacon */}
          <mesh position={[0, 1.32, -0.95]}>
            <cylinderGeometry args={[0.12, 0.12, 0.24, 16]} />
            <meshStandardMaterial color={beaconColor} emissive={beaconColor} emissiveIntensity={0.65} />
          </mesh>
        </group>

        {/* 3. Overtime Shift Bay + Blueprint CapEx Expansion Bays */}
        <group
          position={[1.35, 0, -0.95]}
          onClick={(e) => {
            e.stopPropagation();
            setStation('overtime');
          }}
        >
          <RoundedBox args={[1.15, 0.92, 1.05]} radius={0.05} position={[0, 0.46, 0]}>
            <meshStandardMaterial
              color={overtimeUnits > 0 ? '#D97706' : '#7A746A'}
              emissive={overtimeUnits > 0 ? '#D97706' : '#000000'}
              emissiveIntensity={overtimeUnits > 0 ? 0.35 : 0}
              roughness={0.5}
            />
          </RoundedBox>
          {Array.from({ length: expansionBays }).map((_, idx) => (
            <RoundedBox
              key={idx}
              args={[0.72, 0.85, 0.85]}
              radius={0.04}
              position={[0.95 + idx * 0.8, 0.43, -0.15]}
            >
              <meshStandardMaterial color="#1F7A6B" transparent opacity={0.45} />
            </RoundedBox>
          ))}
        </group>

        {/* 4. Quality Inspection Gate & Scrap Diverter Chute */}
        <group
          position={[0.45, 0, 1.1]}
          onClick={(e) => {
            e.stopPropagation();
            setStation('qc');
          }}
        >
          <RoundedBox args={[0.9, 0.32, 0.95]} radius={0.04} position={[0, 0.16, 0.35]}>
            <meshStandardMaterial
              color={qualityTier === 'spc' ? '#1F7A6B' : '#9E342C'}
              roughness={0.6}
            />
          </RoundedBox>
          <Html position={[0, 0.58, 0.45]} center style={{ pointerEvents: 'none' }}>
            <div className="px-1.5 py-0.5 rounded bg-[#1C1B18]/85 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap">
              {qualityTier === 'spc' ? 'SPC 0.8%' : 'QC 2.8%'}
            </div>
          </Html>
        </group>

        {/* 5. Right Finished Goods Staging Pallets */}
        <RoundedBox args={[0.95, fgStackH, 1.45]} radius={0.05} position={[3.1, fgStackH / 2, 0]}>
          <meshStandardMaterial color="#1E7E4E" roughness={0.55} />
        </RoundedBox>

        <AnimatedConveyor speedFactor={speedFactor} scrapRate={scrapRate} paused={paused} />

        <OrbitControls
          enablePan={false}
          minDistance={4.8}
          maxDistance={10}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono">
          {stationNote[station]}
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-[#FDFBF7]/92 border border-[#1C1B18]/12 text-[#1C1B18] text-[11px] font-mono">
          Click any machine bay · Beacon = TPM health · Translucent bays = CapEx preview
        </div>
      </div>
    </div>
  );
}
