import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { CapacityExpansionId, MaintenanceTierId, QualityTierId } from '../../engine';
import {
  BallisticSparks,
  EuroPalletStack,
  ParticlePlume,
  STUDIO_GL_CONFIG,
  SpringLiftGroup,
  StudioRig,
  TexturedCarton,
} from '../../components/three/SceneKit';
import {
  getConcreteTextures,
  getHazardStripeTexture,
  getLabelRollTexture,
  getMetalPanelTextures,
} from '../../components/three/textures';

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

function FactoryPhysicsAndMotion({
  speedFactor,
  overtimeActive,
  scrapRate,
  spcActive,
  paused,
}: {
  speedFactor: number;
  overtimeActive: boolean;
  scrapRate: number;
  spcActive: boolean;
  paused: boolean;
}) {
  const mainBoxes = useRef<(THREE.Group | null)[]>([]);
  const otBoxes = useRef<(THREE.Group | null)[]>([]);
  const rollers = useRef<(THREE.Mesh | null)[]>([]);
  const pressArmRef = useRef<THREE.Group>(null);
  const scrapRef = useRef<THREE.Group>(null);
  const spoolRef = useRef<THREE.Mesh>(null);
  const scanBeamRef = useRef<THREE.Mesh>(null);
  const labelTex = useMemo(() => getLabelRollTexture(), []);

  useFrame(({ clock }, rawDelta) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const dt = Math.min(rawDelta, 0.05);
    const rate = Math.max(0.18, speedFactor) * 0.5;

    // Spin all 14 metallic conveyor rollers at real belt velocity
    rollers.current.forEach((r) => {
      if (r) r.rotation.z -= dt * rate * 14;
    });

    // Flat cardboard sheets enter left, fold smoothly into full taped cartons after die-cutter press
    mainBoxes.current.forEach((group, idx) => {
      if (!group) return;
      const p = (t * rate + idx / 5) % 1;
      group.position.x = -2.25 + p * 4.55;
      const foldProgress = THREE.MathUtils.smoothstep(p, 0.37, 0.44);
      group.scale.y = 0.25 + foldProgress * 0.75;
      group.position.y = 0.31 + foldProgress * 0.11;
    });

    // Overtime parallel belt cartons
    otBoxes.current.forEach((group, idx) => {
      if (!group) return;
      group.visible = overtimeActive;
      if (!overtimeActive) return;
      const p = (t * 0.46 + idx / 3) % 1;
      group.position.x = -0.9 + p * 3.1;
    });

    // Hydraulic die-cutter stamp cycle (sharp downward press + spring recoil)
    if (pressArmRef.current) {
      const cycle = (t * 2.1) % 1;
      const stamp = cycle < 0.18 ? Math.sin((cycle / 0.18) * Math.PI) : 0;
      pressArmRef.current.position.y = 0.94 - stamp * 0.34;
    }

    // Rotating printed adhesive label roll
    if (spoolRef.current) {
      spoolRef.current.rotation.y = t * 1.5;
    }

    // Six Sigma optical laser sweep curtain
    if (scanBeamRef.current) {
      scanBeamRef.current.visible = spcActive;
      if (spcActive) {
        scanBeamRef.current.position.z = 0.1 + Math.sin(t * 7.5) * 0.22;
      }
    }

    // TRUE BALLISTIC PARABOLIC SCRAP EJECTOR PHYSICS (pneumatic kick + gravity + tumble + bounce!)
    if (scrapRef.current) {
      const showScrap = scrapRate > 0.005;
      scrapRef.current.visible = showScrap;
      if (showScrap) {
        const freq = Math.max(0.22, Math.min(1.1, scrapRate * 24));
        const u = (t * freq) % 1; // 0..1 ejection flight
        const flightTime = u * 0.95;
        const vz = 1.48;
        const vy0 = 2.05;
        const g = 9.2;
        const zPos = 0.26 + vz * flightTime;
        let yPos = 0.42 + vy0 * flightTime - 0.5 * g * flightTime * flightTime;
        if (yPos < 0.24) {
          // Bounce softly inside scrap bin
          yPos = 0.24 + Math.abs(0.24 - yPos) * 0.28;
        }
        scrapRef.current.position.set(0.65, yPos, Math.min(1.42, zPos));
        scrapRef.current.rotation.set(u * Math.PI * 2.4, u * Math.PI * 1.2, u * 1.8);
      }
    }
  });

  return (
    <>
      {/* 14 Spinning Brushed-Steel Conveyor Rollers */}
      {Array.from({ length: 14 }).map((_, i) => (
        <mesh
          key={`rol-${i}`}
          ref={(el) => {
            rollers.current[i] = el;
          }}
          position={[-2.25 + i * 0.35, 0.27, 0.1]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.032, 0.032, 0.62, 10]} />
          <meshStandardMaterial color="#B8BFC6" metalness={0.85} roughness={0.22} />
        </mesh>
      ))}

      {/* Main Belt Corrugated Taped Cartons */}
      {[0, 1, 2, 3, 4].map((i) => (
        <group
          key={`m-${i}`}
          ref={(el) => {
            mainBoxes.current[i] = el;
          }}
          position={[-2.25 + (i / 5) * 4.5, 0.42, 0.1]}
        >
          <TexturedCarton size={[0.3, 0.26, 0.26]} />
        </group>
      ))}

      {/* Overtime Parallel Belt Cartons */}
      {[0, 1, 2].map((i) => (
        <group
          key={`ot-${i}`}
          ref={(el) => {
            otBoxes.current[i] = el;
          }}
          position={[-0.9 + (i / 3) * 3.1, 0.39, -1.05]}
          visible={overtimeActive}
        >
          <TexturedCarton size={[0.26, 0.24, 0.24]} tint="#FFE4B5" />
        </group>
      ))}

      {/* Hydraulic Die-Cutter Press Head + Chrome Piston Rod */}
      <group ref={pressArmRef} position={[-0.45, 0.94, 0.1]}>
        <mesh position={[0, 0.28, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.5, 14]} />
          <meshStandardMaterial color="#D8DFE5" metalness={0.92} roughness={0.14} />
        </mesh>
        <RoundedBox args={[0.56, 0.18, 0.58]} radius={0.025} castShadow>
          <meshStandardMaterial color="#C84B24" metalness={0.38} roughness={0.35} />
        </RoundedBox>
      </group>

      {/* Die-Cutter Impact Sparks / Paper-Dust Burst */}
      <BallisticSparks
        origin={[-0.45, 0.46, 0.1]}
        color="#FFBE42"
        count={12}
        cycleSeconds={0.48}
        spreadVel={1.05}
        upVel={1.55}
        floorY={0.28}
        size={0.028}
        active={speedFactor > 0.05}
        paused={paused}
      />

      {/* Rotating Glossy Printed Adhesive Label Spool */}
      <group position={[-3.25, 0.72, 0.65]}>
        <mesh ref={spoolRef} castShadow>
          <cylinderGeometry args={[0.38, 0.38, 0.52, 24]} />
          <meshStandardMaterial map={labelTex} roughness={0.28} metalness={0.08} />
        </mesh>
        {/* Metallic steel inner spindle */}
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.11, 0.11, 0.62, 14]} />
          <meshStandardMaterial color="#C5CCD2" metalness={0.88} roughness={0.18} />
        </mesh>
      </group>

      {/* Six Sigma Sweeping Optical Laser Curtain */}
      <mesh ref={scanBeamRef} position={[0.65, 0.48, 0.1]} visible={spcActive}>
        <planeGeometry args={[0.04, 0.65]} />
        <meshBasicMaterial
          color="#2DD4BF"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Ballistic Tumbling Rejected Scrap Carton */}
      <group ref={scrapRef} position={[0.65, 0.36, 0.9]}>
        <TexturedCarton size={[0.2, 0.17, 0.19]} tint="#FCA5A5" />
      </group>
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

  useEffect(() => {
    const interactive = hovered && hovered !== 'hoppers' && !disabled;
    document.body.style.cursor = interactive ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, disabled]);

  const concrete = useMemo(() => getConcreteTextures(5, 3), []);
  const hazardTex = useMemo(() => getHazardStripeTexture(6), []);
  const gantryMetal = useMemo(() => getMetalPanelTextures('#34322D', 1, 2), []);

  const beaconColor =
    maintenanceTier === 'predictive'
      ? '#1E7E4E'
      : maintenanceTier === 'scheduled'
      ? '#E09F24'
      : '#C23B32';

  const expansionBays =
    capacityExpansion === 'large' ? 3 : capacityExpansion === 'medium' ? 2 : capacityExpansion === 'small' ? 1 : 0;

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
      <Canvas
        shadows
        camera={{ position: [0.3, 4.5, 6.9], fov: 37 }}
        dpr={[1, 2]}
        gl={STUDIO_GL_CONFIG}
      >
        <StudioRig bg="#ECE6DA" contactY={0.012} contactScale={13} />

        {/* Poured Industrial Concrete Factory Floor */}
        <RoundedBox args={[9.0, 0.26, 4.6]} radius={0.08} position={[0.1, -0.13, 0]} receiveShadow>
          <meshStandardMaterial
            map={concrete.map}
            bumpMap={concrete.bumpMap}
            bumpScale={0.016}
            roughness={0.86}
          />
        </RoundedBox>

        {/* Hazard Stripe Safety Zone around Hydraulic Press */}
        <mesh position={[-0.45, 0.015, 0.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[1.38, 1.85]} />
          <meshStandardMaterial map={hazardTex} roughness={0.7} />
        </mesh>

        {/* 1. Left Raw Material Pallet Hoppers (glows red if starved) */}
        <group
          position={[-3.25, 0, 0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered('hoppers');
          }}
          onPointerOut={() => setHovered((c) => (c === 'hoppers' ? null : c))}
        >
          <EuroPalletStack
            position={[0, 0.015, -0.58]}
            tint={starved ? '#FCA5A5' : '#FFFFFF'}
            accentBand={starved ? '#C23B32' : '#B86B11'}
            paused={paused}
          />
          {rawBoxes > 1000 && (
            <EuroPalletStack
              position={[0, 0.44, -0.58]}
              tint={starved ? '#FCA5A5' : '#FFFFFF'}
              paused={paused}
            />
          )}
          <RoundedBox args={[0.92, 0.24, 0.92]} radius={0.04} position={[0, 0.12, 0.65]} castShadow receiveShadow>
            <meshStandardMaterial color="#2D2B27" metalness={0.58} roughness={0.44} />
          </RoundedBox>
        </group>

        {/* Main Industrial Steel Conveyor Frame */}
        <RoundedBox args={[4.9, 0.22, 0.72]} radius={0.03} position={[0, 0.12, 0.1]} castShadow receiveShadow>
          <meshStandardMaterial color="#252420" metalness={0.62} roughness={0.42} />
        </RoundedBox>

        {/* 2. CLICKABLE Die-Cutter & TPM Maintenance Gantry */}
        <SpringLiftGroup
          position={[-0.45, 0, 0.1]}
          targetY={hovered === 'tpm' ? 0.06 : 0}
          targetScale={hovered === 'tpm' ? 1.03 : 1}
          paused={paused}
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
          {[-0.55, 0.55].map((gz) => (
            <RoundedBox key={gz} args={[0.85, 1.28, 0.24]} radius={0.04} position={[0, 0.64, gz]} castShadow receiveShadow>
              <meshStandardMaterial
                map={gantryMetal.map}
                bumpMap={gantryMetal.bumpMap}
                bumpScale={0.015}
                metalness={0.55}
                roughness={0.38}
                emissive={hovered === 'tpm' ? beaconColor : '#000000'}
                emissiveIntensity={hovered === 'tpm' ? 0.22 : 0}
              />
            </RoundedBox>
          ))}
          <RoundedBox args={[0.94, 0.24, 1.44]} radius={0.04} position={[0, 1.24, 0]} castShadow>
            <meshStandardMaterial color="#1F1E1B" metalness={0.65} roughness={0.32} />
          </RoundedBox>
          {/* Glowing Glass Industrial Beacon Stack */}
          <mesh position={[0, 1.52, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.34, 20]} />
            <meshStandardMaterial
              color={beaconColor}
              emissive={beaconColor}
              emissiveIntensity={1.1}
              roughness={0.18}
              metalness={0.2}
            />
          </mesh>
          <Html position={[0, 1.88, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              TPM: {maintenanceTier} ↻
            </div>
          </Html>
        </SpringLiftGroup>

        {/* 3. CLICKABLE Overtime Shift Parallel Bay + Rising Steam Exhaust */}
        <SpringLiftGroup
          position={[0.6, 0, -1.05]}
          targetY={hovered === 'overtime' ? 0.06 : 0}
          targetScale={hovered === 'overtime' ? 1.025 : 1}
          paused={paused}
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
          <RoundedBox args={[3.35, 0.2, 0.56]} radius={0.03} position={[0, 0.11, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color={overtimeUnits > 0 ? '#D97706' : '#6A655C'}
              metalness={0.42}
              roughness={0.44}
              emissive={overtimeUnits > 0 || hovered === 'overtime' ? '#D97706' : '#000000'}
              emissiveIntensity={overtimeUnits > 0 ? 0.24 : hovered === 'overtime' ? 0.18 : 0}
            />
          </RoundedBox>
          {/* Overtime Auxiliary Furnace Drive Housing */}
          <RoundedBox args={[0.88, 0.86, 0.74]} radius={0.04} position={[-0.9, 0.44, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color={overtimeUnits > 0 ? '#B86B11' : '#57524A'}
              metalness={0.45}
              roughness={0.42}
            />
          </RoundedBox>
          {/* Vertical Steam Vent Stack */}
          <mesh position={[-0.9, 1.08, -0.15]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.48, 12]} />
            <meshStandardMaterial color="#3A3832" metalness={0.75} roughness={0.3} />
          </mesh>
          <ParticlePlume
            origin={[-0.9, 1.36, -0.15]}
            color="#FFF4DF"
            count={14}
            speed={0.68}
            spread={0.28}
            rise={0.92}
            size={0.08}
            opacity={0.5}
            active={overtimeUnits > 0}
            paused={paused}
          />
          <Html position={[0.78, 0.92, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              {overtimeUnits > 0 ? `Overtime ON (+${overtimeUnits}u)` : 'Overtime OFF · Click'}
            </div>
          </Html>
        </SpringLiftGroup>

        {/* 4. CLICKABLE Six Sigma Optical Vision Scanner & Open-Top Scrap Bin */}
        <SpringLiftGroup
          position={[0.65, 0, 0.1]}
          targetY={hovered === 'spc' ? 0.06 : 0}
          targetScale={hovered === 'spc' ? 1.03 : 1}
          paused={paused}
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
          {/* Twin scanner arch pillars + overhead sensor bar */}
          {[-0.44, 0.44].map((sz) => (
            <RoundedBox key={sz} args={[0.2, 0.92, 0.14]} radius={0.025} position={[0, 0.46, sz]} castShadow>
              <meshStandardMaterial
                color={qualityTier === 'spc' ? '#1F7A6B' : '#6A655C'}
                metalness={0.5}
                roughness={0.35}
              />
            </RoundedBox>
          ))}
          <RoundedBox args={[0.24, 0.18, 1.02]} radius={0.03} position={[0, 0.92, 0]} castShadow>
            <meshStandardMaterial
              color={qualityTier === 'spc' ? '#165E52' : '#57524A'}
              emissive={qualityTier === 'spc' ? '#1F7A6B' : '#000000'}
              emissiveIntensity={qualityTier === 'spc' ? 0.5 : 0}
              metalness={0.55}
              roughness={0.3}
            />
          </RoundedBox>

          {/* Open-top metallic reject bin */}
          <group position={[0, 0, 1.38]}>
            <RoundedBox args={[0.8, 0.36, 0.74]} radius={0.03} position={[0, 0.18, 0]} castShadow receiveShadow>
              <meshStandardMaterial
                color={qualityTier === 'spc' ? '#1F7A6B' : '#A63329'}
                metalness={0.35}
                roughness={0.5}
              />
            </RoundedBox>
            <mesh position={[0, 0.365, 0]}>
              <boxGeometry args={[0.7, 0.02, 0.64]} />
              <meshStandardMaterial color="#1C1B18" roughness={0.9} />
            </mesh>
          </group>

          <Html position={[0, 0.66, 1.38]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              {qualityTier === 'spc' ? 'SPC Vision ON (0.8%)' : 'SPC OFF (2.8%) · Click'}
            </div>
          </Html>
        </SpringLiftGroup>

        {/* 5. CLICKABLE Permanent CapEx Expansion Pad */}
        <SpringLiftGroup
          position={[3.45, 0, -0.75]}
          targetY={hovered === 'capex' ? 0.05 : 0}
          paused={paused}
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
          <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1.65, 2.25]} />
            <meshStandardMaterial
              color={expansionBays > 0 || hovered === 'capex' ? '#1F7A6B' : '#B8B0A1'}
              transparent
              opacity={0.42}
            />
          </mesh>
          {Array.from({ length: expansionBays }).map((_, idx) => (
            <RoundedBox
              key={idx}
              args={[1.22, 0.72, 0.56]}
              radius={0.04}
              position={[0, 0.38, -0.68 + idx * 0.68]}
              castShadow
            >
              <meshStandardMaterial
                color="#1F7A6B"
                emissive="#1F7A6B"
                emissiveIntensity={0.22}
                transparent
                opacity={0.58}
                metalness={0.4}
                roughness={0.25}
              />
            </RoundedBox>
          ))}
          <Html position={[0, expansionBays > 0 ? 1.02 : 0.45, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow">
              {expansionBays > 0 ? `CapEx +${capacityExpansion} ↻` : '+ Click CapEx Pad'}
            </div>
          </Html>
        </SpringLiftGroup>

        {/* Finished Goods Staging Yard (Real Stacked Euro-Pallets!) */}
        <group position={[3.05, 0, 0.95]}>
          <EuroPalletStack position={[-0.26, 0.015, -0.22]} accentBand="#1E7E4E" paused={paused} />
          <EuroPalletStack position={[0.26, 0.015, -0.22]} accentBand="#1E7E4E" paused={paused} />
          {finishedGoods > 800 && (
            <EuroPalletStack position={[-0.26, 0.015, 0.32]} accentBand="#1E7E4E" paused={paused} />
          )}
          {finishedGoods > 1400 && (
            <EuroPalletStack position={[0.26, 0.44, -0.22]} accentBand="#1E7E4E" paused={paused} />
          )}
        </group>

        <FactoryPhysicsAndMotion
          speedFactor={speedFactor}
          overtimeActive={overtimeUnits > 0}
          scrapRate={scrapRate}
          spcActive={qualityTier === 'spc'}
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
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/90 text-[#FDFBF7] text-[11px] font-mono backdrop-blur-sm">
          {hovered
            ? hoverPrompt[hovered]
            : 'Interactive Factory: click the TPM press, Overtime bay, Vision SPC scanner, or CapEx pad directly in 3D'}
        </div>
      </div>
    </div>
  );
}
