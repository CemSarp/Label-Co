import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { PromoTierId, SlaTierId } from '../../engine';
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
  getBillboardTexture,
  getConcreteTextures,
  getHazardStripeTexture,
} from '../../components/three/textures';

export interface DemandStage3DProps {
  expectedDemand: number;
  forecast: number;
  regularCapacity: number;
  plantCapacity: number;
  variability: number;
  unitPrice: number;
  promoTier: PromoTierId;
  slaTier: SlaTierId;
  isLocked: boolean;
  paused: boolean;
  onCyclePromo: () => void;
  onToggleSla: () => void;
}

function PromoBillboard3D({
  promoTier,
  hovered,
  paused,
  onHover,
  onClick,
  isLocked,
}: {
  promoTier: PromoTierId;
  hovered: boolean;
  paused: boolean;
  onHover: (v: boolean) => void;
  onClick: () => void;
  isLocked: boolean;
}) {
  const bannerTex = useMemo(() => getBillboardTexture(promoTier), [promoTier]);
  const lit = promoTier !== 'none';

  return (
    <SpringLiftGroup
      position={[-2.55, 0, -1.25]}
      rotation={[0, 0.28, 0]}
      targetY={hovered ? 0.08 : 0}
      targetScale={hovered ? 1.03 : 1}
      paused={paused}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!isLocked) onHover(true);
      }}
      onPointerOut={() => onHover(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (!isLocked) onClick();
      }}
    >
      {/* Brushed Steel Truss Gantry Legs + Cross Brace */}
      {[-0.68, 0.68].map((lx) => (
        <mesh key={lx} position={[lx, 0.68, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.06, 1.36, 12]} />
          <meshStandardMaterial color="#3A3832" metalness={0.72} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, 0.65, 0]} castShadow>
        <boxGeometry args={[1.4, 0.06, 0.06]} />
        <meshStandardMaterial color="#2C2A26" metalness={0.7} roughness={0.35} />
      </mesh>
      {/* Maintenance Catwalk */}
      <mesh position={[0, 0.78, 0.16]} castShadow>
        <boxGeometry args={[1.65, 0.04, 0.24]} />
        <meshStandardMaterial color="#4A4741" metalness={0.6} roughness={0.45} />
      </mesh>

      {/* Billboard Steel Frame Cabinet */}
      <RoundedBox args={[1.82, 0.96, 0.16]} radius={0.04} position={[0, 1.3, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1C1B18" metalness={0.55} roughness={0.38} />
      </RoundedBox>

      {/* High-Res Printed Graphic Billboard Face */}
      <mesh position={[0, 1.3, 0.088]}>
        <planeGeometry args={[1.68, 0.84]} />
        <meshStandardMaterial
          map={bannerTex}
          emissiveMap={bannerTex}
          emissive="#FFFFFF"
          emissiveIntensity={hovered ? 0.65 : lit ? 0.42 : 0.14}
          roughness={0.32}
        />
      </mesh>

      {/* Overhead Floodlight Fixtures + Soft Volumetric Light Cones */}
      {[-0.48, 0.48].map((fx) => (
        <group key={fx} position={[fx, 1.82, 0.26]}>
          <mesh rotation={[0.4, 0, 0]}>
            <boxGeometry args={[0.16, 0.06, 0.14]} />
            <meshStandardMaterial
              color="#FFF9E6"
              emissive={lit ? '#FFE196' : '#000000'}
              emissiveIntensity={lit ? 1.8 : 0}
            />
          </mesh>
          {lit && (
            <mesh position={[0, -0.45, -0.05]} rotation={[-0.18, 0, 0]}>
              <coneGeometry args={[0.42, 0.85, 16, 1, true]} />
              <meshBasicMaterial
                color="#FFE7A6"
                transparent
                opacity={promoTier === 'campaign' ? 0.16 : 0.1}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      ))}

      <Html position={[0, 2.06, 0.08]} center style={{ pointerEvents: 'none' }}>
        <div className="px-2 py-0.5 rounded bg-[#1C1B18]/90 text-[#FDFBF7] text-[9px] font-mono text-center whitespace-nowrap shadow">
          {hovered ? 'Click to switch promo tier ↻' : 'Click billboard to cycle promo'}
        </div>
      </Html>
    </SpringLiftGroup>
  );
}

function SlaContractKiosk3D({
  slaTier,
  slaAtRisk,
  hovered,
  paused,
  onHover,
  onClick,
  isLocked,
}: {
  slaTier: SlaTierId;
  slaAtRisk: boolean;
  hovered: boolean;
  paused: boolean;
  onHover: (v: boolean) => void;
  onClick: () => void;
  isLocked: boolean;
}) {
  const sealRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!sealRef.current || paused) return;
    sealRef.current.rotation.y = clock.getElapsedTime() * 0.9;
    sealRef.current.position.y = 1.08 + Math.sin(clock.getElapsedTime() * 2.4) * 0.035;
  });

  const isPriority = slaTier === 'priority';
  const sealColor = isPriority ? (slaAtRisk ? '#C23B32' : '#1E7E4E') : '#64748B';

  return (
    <SpringLiftGroup
      position={[2.75, 0, 0.62]}
      targetY={hovered ? 0.08 : 0}
      targetScale={hovered ? 1.04 : 1}
      paused={paused}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!isLocked) onHover(true);
      }}
      onPointerOut={() => onHover(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (!isLocked) onClick();
      }}
    >
      {/* Brushed Charcoal & Brass Pedestal */}
      <RoundedBox args={[1.18, 0.58, 1.02]} radius={0.05} position={[0, 0.29, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1F1E1B" metalness={0.45} roughness={0.38} />
      </RoundedBox>
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.46, 0.06, 24]} />
        <meshStandardMaterial color="#C89D54" metalness={0.85} roughness={0.22} />
      </mesh>

      {/* Levitating Rotating Metallic B2B Contract Medallion */}
      <group ref={sealRef} position={[0, 1.08, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.36, 0.36, 0.09, 28]} />
          <meshStandardMaterial
            color={sealColor}
            emissive={sealColor}
            emissiveIntensity={hovered ? 0.6 : isPriority ? 0.38 : 0.25}
            metalness={0.32}
            roughness={0.28}
          />
        </mesh>
        {/* Outer brushed brass rim ring */}
        <mesh>
          <torusGeometry args={[0.37, 0.035, 12, 32]} />
          <meshStandardMaterial color="#DFBA73" metalness={0.9} roughness={0.18} />
        </mesh>
      </group>

      {/* Live Particles: Emerald Celebration Sparks when Priority SLA healthy, Red Warning Sparks when at risk */}
      {isPriority && !slaAtRisk && (
        <ParticlePlume
          origin={[0, 0.72, 0]}
          color="#4CC38A"
          count={10}
          speed={0.65}
          spread={0.45}
          rise={0.85}
          size={0.04}
          opacity={0.75}
          paused={paused}
        />
      )}
      {isPriority && slaAtRisk && (
        <BallisticSparks
          origin={[0, 1.05, 0]}
          color="#F05247"
          count={14}
          cycleSeconds={1.1}
          spreadVel={1.1}
          upVel={1.7}
          floorY={0.62}
          size={0.038}
          paused={paused}
        />
      )}

      <Html position={[0, 1.66, 0]} center style={{ pointerEvents: 'none' }}>
        <div
          className="px-2 py-0.5 rounded text-white text-[9px] font-mono text-center whitespace-nowrap shadow"
          style={{ backgroundColor: sealColor }}
        >
          <div className="font-bold">
            {isPriority
              ? slaAtRisk
                ? 'SLA 97% · STOCKOUT RISK!'
                : 'PRIORITY SLA 97% (+₺3.50)'
              : 'STANDARD SLA 92%'}
          </div>
          {!isLocked && (
            <div className="text-white/85 text-[8px]">
              {hovered ? 'Click to toggle SLA ↻' : 'Click seal'}
            </div>
          )}
        </div>
      </Html>
    </SpringLiftGroup>
  );
}

function DockLoaderConveyor({ paused }: { paused: boolean }) {
  const cartonsRef = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    cartonsRef.current.forEach((c, idx) => {
      if (!c) return;
      const p = (t * 0.45 + idx / 2) % 1;
      c.position.x = 0.72 + p * 1.05;
    });
  });

  return (
    <group position={[0, 0, -1.05]}>
      <RoundedBox args={[1.35, 0.14, 0.36]} radius={0.02} position={[1.25, 0.16, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#2C2A26" metalness={0.58} roughness={0.44} />
      </RoundedBox>
      {[0, 1].map((i) => (
        <group
          key={i}
          ref={(el) => {
            cartonsRef.current[i] = el;
          }}
          position={[0.9 + i * 0.5, 0.34, 0]}
        >
          <TexturedCarton size={[0.24, 0.22, 0.22]} />
        </group>
      ))}
    </group>
  );
}

export default function DemandStage3D({
  expectedDemand,
  forecast,
  regularCapacity,
  plantCapacity,
  variability,
  unitPrice,
  promoTier,
  slaTier,
  isLocked,
  paused,
  onCyclePromo,
  onToggleSla,
}: DemandStage3DProps) {
  const [hoveredObj, setHoveredObj] = useState<'promo' | 'sla' | null>(null);

  const concrete = useMemo(() => getConcreteTextures(4, 3), []);
  const asphalt = useMemo(() => getAsphaltTextures(3, 1), []);
  const hazardTex = useMemo(() => getHazardStripeTexture(8), []);

  useEffect(() => {
    document.body.style.cursor = hoveredObj && !isLocked ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredObj, isLocked]);

  const unitsPerPallet = 150;
  const regPallets = Math.min(10, Math.round(Math.min(expectedDemand, regularCapacity) / unitsPerPallet));
  const otDemand = Math.max(0, Math.min(expectedDemand, plantCapacity) - regularCapacity);
  const otPallets = Math.min(4, Math.ceil(otDemand / unitsPerPallet));
  const spilloverUnits = Math.max(0, expectedDemand - plantCapacity);
  const spilloverPallets = Math.min(6, Math.ceil(spilloverUnits / unitsPerPallet));
  const noisePallets = Math.min(2, Math.max(1, Math.round((expectedDemand * variability) / unitsPerPallet)));

  const fulfilledPallets = useMemo(() => {
    const list: { pos: [number, number, number]; band: string; tint: string }[] = [];
    const total = regPallets + otPallets;
    for (let i = 0; i < total; i++) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const isReg = i < regPallets;
      list.push({
        pos: [-1.48 + col * 0.56, 0.015, -0.35 + row * 0.58],
        band: isReg ? '#1F7A6B' : '#D97706',
        tint: isReg ? '#FFFFFF' : '#FFE8C4',
      });
    }
    return list;
  }, [regPallets, otPallets]);

  const unfulfilledPallets = useMemo(() => {
    const list: [number, number, number][] = [];
    for (let i = 0; i < spilloverPallets; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      list.push([-1.25 + col * 0.56, 0.015, 1.32 + row * 0.52]);
    }
    return list;
  }, [spilloverPallets]);

  const slaAtRisk = slaTier === 'priority' && expectedDemand > plantCapacity * 0.99;

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows
        camera={{ position: [0.35, 4.4, 6.8], fov: 37 }}
        dpr={[1, 2]}
        gl={STUDIO_GL_CONFIG}
      >
        <StudioRig bg="#ECE6DA" contactY={0.012} contactScale={12} />

        {/* Poured Industrial Concrete Dock Apron */}
        <RoundedBox args={[8.4, 0.24, 4.6]} radius={0.08} position={[0.1, -0.12, 0.2]} receiveShadow>
          <meshStandardMaterial
            map={concrete.map}
            bumpMap={concrete.bumpMap}
            bumpScale={0.016}
            roughness={0.86}
          />
        </RoundedBox>

        {/* Asphalt Truck Delivery Lane on Back-Right */}
        <mesh position={[2.65, 0.012, -1.05]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.8, 1.35]} />
          <meshStandardMaterial
            map={asphalt.map}
            bumpMap={asphalt.bumpMap}
            bumpScale={0.018}
            roughness={0.92}
          />
        </mesh>

        {/* Painted Diagonal Industrial Safety Hazard Tape separating Capacity vs Stockout */}
        <mesh position={[-0.35, 0.018, 1.02]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3.45, 0.16]} />
          <meshStandardMaterial map={hazardTex} roughness={0.65} />
        </mesh>

        {/* Spillover Stockout Zone Concrete Pad */}
        <mesh position={[-0.35, 0.012, 1.58]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3.45, 0.96]} />
          <meshStandardMaterial
            color={spilloverUnits > 0 ? '#E8B8B3' : '#DCD5C8'}
            roughness={0.92}
          />
        </mesh>

        {/* Textured Euro-Pallets with Drop-In Spring Physics (Regular Green / Overtime Amber) */}
        {fulfilledPallets.map((p, idx) => (
          <EuroPalletStack
            key={`ok-${idx}`}
            position={p.pos}
            tint={p.tint}
            accentBand={p.band}
            paused={paused}
          />
        ))}

        {/* Translucent Floating ±Noise Ghost Uncertainty Pallets */}
        {Array.from({ length: noisePallets }).map((_, i) => (
          <EuroPalletStack
            key={`ghost-${i}`}
            position={[1.34, 0.015, -0.25 + i * 0.58]}
            tint="#93C5FD"
            ghost
            paused={paused}
          />
        ))}

        {/* Red Tilted Spillover Stockout Pallets + Warning Sparks! */}
        {unfulfilledPallets.map((pos, idx) => (
          <EuroPalletStack
            key={`spill-${idx}`}
            position={pos}
            tint="#FCA5A5"
            accentBand="#C23B32"
            tilted
            paused={paused}
          />
        ))}

        {spilloverUnits > 0 && (
          <>
            <BallisticSparks
              origin={[-0.35, 0.35, 1.38]}
              color="#EF4444"
              count={10}
              cycleSeconds={1.5}
              spreadVel={0.9}
              upVel={1.4}
              floorY={0.03}
              size={0.032}
              paused={paused}
            />
            <Html position={[-0.35, 0.72, 1.58]} center style={{ pointerEvents: 'none' }}>
              <div className="px-2 py-0.5 rounded bg-[#C23B32] text-white text-[9px] font-mono font-bold whitespace-nowrap shadow">
                +{spilloverUnits.toLocaleString()}u OVER PLANT CAP (STOCKOUT RISK)
              </div>
            </Html>
          </>
        )}

        {/* Clickable Illuminated 3D Highway Billboard with Volumetric Light Cones */}
        <PromoBillboard3D
          promoTier={promoTier}
          hovered={hoveredObj === 'promo'}
          paused={paused}
          onHover={(v) => setHoveredObj(v ? 'promo' : null)}
          onClick={onCyclePromo}
          isLocked={isLocked}
        />

        {/* Animated Dock Loader Conveyor feeding Parked Semi-Truck */}
        <DockLoaderConveyor paused={paused} />

        {/* Parked Detailed Customer Semi-Truck + Exhaust Plume */}
        <group position={[2.68, 0.015, -1.05]} rotation={[0, Math.PI / 2, 0]}>
          <RealisticVehicle type="semi" color="#1F7A6B" scale={1.08} paused={paused} />
          <ParticlePlume
            origin={[0.2, 0.85, 0.65]}
            color="#E5E0D6"
            count={8}
            speed={0.5}
            spread={0.18}
            rise={0.65}
            size={0.055}
            opacity={0.35}
            paused={paused}
          />
        </group>

        {/* Clickable Rotating Metallic SLA Contract Seal Kiosk */}
        <SlaContractKiosk3D
          slaTier={slaTier}
          slaAtRisk={slaAtRisk}
          hovered={hoveredObj === 'sla'}
          paused={paused}
          onHover={(v) => setHoveredObj(v ? 'sla' : null)}
          onClick={onToggleSla}
          isLocked={isLocked}
        />

        <OrbitControls
          enablePan={false}
          minDistance={4.8}
          maxDistance={9.6}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      {/* Bottom Legend HUD */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono backdrop-blur-sm">
          Dock: <span className="text-[#4CC38A]">Green = Regular</span> ·{' '}
          <span className="text-[#F5B041]">Amber = Overtime</span> ·{' '}
          <span className="text-[#F07167]">Red = Unfulfillable</span>
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-[#FDFBF7]/92 border border-[#1C1B18]/12 text-[#1C1B18] text-[11px] font-mono">
          ₺{unitPrice.toFixed(2)}/u · Expected {expectedDemand.toLocaleString()}u vs Cap {plantCapacity.toLocaleString()}u · Your forecast: {forecast.toLocaleString()}u
        </div>
      </div>
    </div>
  );
}
