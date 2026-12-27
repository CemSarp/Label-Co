import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { PromoTierId, SlaTierId } from '../../engine';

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

function PalletStack({
  position,
  color,
  ghost = false,
  paused = false,
}: {
  position: [number, number, number];
  color: string;
  ghost?: boolean;
  paused?: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !ghost || paused) return;
    ref.current.position.y = position[1] + Math.sin(clock.getElapsedTime() * 2.4 + position[0]) * 0.03;
  });

  return (
    <group ref={ref} position={position}>
      {/* Wooden Euro-pallet base */}
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[0.42, 0.06, 0.42]} />
        <meshStandardMaterial color="#9E7749" roughness={0.85} transparent={ghost} opacity={ghost ? 0.3 : 1} />
      </mesh>
      {/* 2x2 stacked shipping cartons */}
      {[
        [-0.09, 0.16, -0.09],
        [0.09, 0.16, -0.09],
        [-0.09, 0.16, 0.09],
        [0.09, 0.16, 0.09],
        [-0.08, 0.34, 0],
        [0.08, 0.34, 0],
      ].map(([cx, cy, cz], idx) => (
        <RoundedBox key={idx} args={[0.16, 0.16, 0.16]} radius={0.015} position={[cx, cy, cz]}>
          <meshStandardMaterial
            color={color}
            roughness={0.5}
            transparent={ghost}
            opacity={ghost ? 0.32 : 1}
            wireframe={ghost}
          />
        </RoundedBox>
      ))}
    </group>
  );
}

function PromoBillboard3D({
  promoTier,
  hovered,
  onHover,
  onClick,
  isLocked,
}: {
  promoTier: PromoTierId;
  hovered: boolean;
  onHover: (v: boolean) => void;
  onClick: () => void;
  isLocked: boolean;
}) {
  const bgColor =
    promoTier === 'campaign'
      ? '#C84B24'
      : promoTier === 'trade'
      ? '#B86B11'
      : '#57524A';
  const badgeText =
    promoTier === 'campaign'
      ? 'NATIONAL CAMPAIGN · +13%'
      : promoTier === 'trade'
      ? 'TRADE PROMO · +7%'
      : 'ORGANIC · ₺0';

  return (
    <group
      position={[-2.55, 0, -1.25]}
      rotation={[0, 0.28, 0]}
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
      {/* Steel gantry legs */}
      {[-0.65, 0.65].map((lx) => (
        <mesh key={lx} position={[lx, 0.65, 0]}>
          <cylinderGeometry args={[0.045, 0.055, 1.3, 10]} />
          <meshStandardMaterial color="#3A3832" metalness={0.45} roughness={0.5} />
        </mesh>
      ))}
      {/* Billboard cabinet */}
      <RoundedBox args={[1.68, 0.88, 0.14]} radius={0.04} position={[0, 1.25, 0]}>
        <meshStandardMaterial color="#1C1B18" roughness={0.45} />
      </RoundedBox>
      {/* Illuminated banner face */}
      <mesh position={[0, 1.25, 0.08]}>
        <planeGeometry args={[1.52, 0.72]} />
        <meshStandardMaterial
          color={bgColor}
          emissive={bgColor}
          emissiveIntensity={hovered ? 0.55 : promoTier === 'none' ? 0.1 : 0.35}
          roughness={0.35}
        />
      </mesh>
      {/* Overhead floodlights */}
      {[-0.45, 0.45].map((fx) => (
        <mesh key={fx} position={[fx, 1.72, 0.14]}>
          <boxGeometry args={[0.14, 0.05, 0.12]} />
          <meshStandardMaterial
            color="#FDFBF7"
            emissive={promoTier === 'none' ? '#000000' : '#FFE4A3'}
            emissiveIntensity={promoTier === 'none' ? 0 : 0.8}
          />
        </mesh>
      ))}

      <Html position={[0, 1.98, 0.08]} center style={{ pointerEvents: 'none' }}>
        <div className="px-2 py-1 rounded bg-[#1C1B18]/88 text-[#FDFBF7] text-[9px] font-mono text-center whitespace-nowrap shadow">
          <div className="font-bold">{badgeText}</div>
          {!isLocked && (
            <div className="text-[#D8D1C4] text-[8px]">
              {hovered ? 'Click to switch promo' : 'Click billboard'}
            </div>
          )}
        </div>
      </Html>
    </group>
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
  const sealRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!sealRef.current || paused) return;
    sealRef.current.rotation.y = clock.getElapsedTime() * 0.7;
  });

  const isPriority = slaTier === 'priority';
  const sealColor = isPriority ? (slaAtRisk ? '#C23B32' : '#1E7E4E') : '#64748B';

  return (
    <group
      position={[2.7, 0, 0.55]}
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
      {/* Concrete contract podium */}
      <RoundedBox args={[1.15, 0.62, 1.0]} radius={0.05} position={[0, 0.31, 0]}>
        <meshStandardMaterial color="#1C1B18" roughness={0.45} />
      </RoundedBox>
      {/* Rotating glowing SLA Contract Seal */}
      <mesh ref={sealRef} position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 0.08, 24]} />
        <meshStandardMaterial
          color={sealColor}
          emissive={sealColor}
          emissiveIntensity={hovered ? 0.6 : isPriority ? 0.35 : 0.12}
          roughness={0.3}
          metalness={0.25}
        />
      </mesh>
      <Html position={[0, 1.56, 0]} center style={{ pointerEvents: 'none' }}>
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
              {hovered ? 'Click to toggle SLA' : 'Click seal'}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

function ParkedDeliveryBayTruck({ fillRatio }: { fillRatio: number }) {
  return (
    <group position={[2.6, 0, -1.05]} rotation={[0, -Math.PI / 2, 0]}>
      {/* Semi Trailer */}
      <RoundedBox args={[0.78, 0.68, 1.55]} radius={0.05} position={[0, 0.44, 0]}>
        <meshStandardMaterial color="#FDFBF7" roughness={0.4} />
      </RoundedBox>
      {/* Side capacity gauge stripe */}
      <mesh position={[0.4, 0.44, 0]}>
        <boxGeometry args={[0.02, 0.16, Math.max(0.1, 1.35 * Math.min(1, fillRatio))]} />
        <meshStandardMaterial
          color={fillRatio > 1 ? '#C23B32' : fillRatio > 0.85 ? '#B86B11' : '#1F7A6B'}
          emissive={fillRatio > 1 ? '#C23B32' : '#1F7A6B'}
          emissiveIntensity={0.2}
        />
      </mesh>
      {/* Cab */}
      <RoundedBox args={[0.72, 0.56, 0.48]} radius={0.05} position={[0, 0.38, 1.05]}>
        <meshStandardMaterial color="#1F7A6B" roughness={0.38} />
      </RoundedBox>
      {/* Wheels */}
      {[-0.36, 0.36].map((wx) =>
        [-0.5, 0.2, 1.05].map((wz) => (
          <mesh key={`${wx}-${wz}`} position={[wx, 0.12, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.08, 12]} />
            <meshStandardMaterial color="#1C1B18" roughness={0.8} />
          </mesh>
        ))
      )}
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

  useEffect(() => {
    document.body.style.cursor = hoveredObj && !isLocked ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredObj, isLocked]);

  // 1 physical pallet = 150 boxes (capped cleanly at 18 floor pallets so yard stays crisp)
  const unitsPerPallet = 150;
  const regPallets = Math.min(10, Math.round(Math.min(expectedDemand, regularCapacity) / unitsPerPallet));
  const otDemand = Math.max(0, Math.min(expectedDemand, plantCapacity) - regularCapacity);
  const otPallets = Math.min(4, Math.ceil(otDemand / unitsPerPallet));
  const spilloverUnits = Math.max(0, expectedDemand - plantCapacity);
  const spilloverPallets = Math.min(6, Math.ceil(spilloverUnits / unitsPerPallet));
  const noisePallets = Math.min(2, Math.max(1, Math.round((expectedDemand * variability) / unitsPerPallet)));

  const fulfilledPallets = useMemo(() => {
    const list: { pos: [number, number, number]; color: string }[] = [];
    const total = regPallets + otPallets;
    for (let i = 0; i < total; i++) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      list.push({
        pos: [-1.45 + col * 0.56, 0.02, -0.35 + row * 0.58],
        color: i < regPallets ? '#1F7A6B' : '#B86B11',
      });
    }
    return list;
  }, [regPallets, otPallets]);

  const unfulfilledPallets = useMemo(() => {
    const list: [number, number, number][] = [];
    for (let i = 0; i < spilloverPallets; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      list.push([-1.25 + col * 0.56, 0.02, 1.32 + row * 0.52]);
    }
    return list;
  }, [spilloverPallets]);

  const slaAtRisk = slaTier === 'priority' && expectedDemand > plantCapacity * 0.99;

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0.3, 4.4, 6.8], fov: 37 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.85} />
        <directionalLight position={[5, 8, 5]} intensity={1.08} />
        <directionalLight position={[-5, 4, -4]} intensity={0.35} color="#FFF3DC" />

        {/* Concrete shipping dock apron */}
        <RoundedBox args={[8.0, 0.22, 4.4]} radius={0.08} position={[0.1, -0.11, 0.2]}>
          <meshStandardMaterial color="#E6DFD1" roughness={0.88} />
        </RoundedBox>
        {/* Main Fulfillable Loading Floor */}
        <mesh position={[-0.35, 0.01, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.4, 1.9]} />
          <meshStandardMaterial color="#DDD6C7" roughness={0.92} />
        </mesh>

        {/* Capacity Hazard Line (separates fulfillable bay from red stockout spillover zone) */}
        <mesh position={[-0.35, 0.02, 1.02]}>
          <boxGeometry args={[3.4, 0.02, 0.07]} />
          <meshStandardMaterial
            color={spilloverUnits > 0 ? '#C23B32' : '#B86B11'}
            emissive={spilloverUnits > 0 ? '#C23B32' : '#000000'}
            emissiveIntensity={spilloverUnits > 0 ? 0.4 : 0}
          />
        </mesh>

        {/* Spillover Stockout Zone Pad */}
        <mesh position={[-0.35, 0.01, 1.56]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.4, 0.96]} />
          <meshStandardMaterial
            color={spilloverUnits > 0 ? '#F4D4D0' : '#EBE5D9'}
            roughness={0.95}
          />
        </mesh>

        {/* Fulfillable Regular (Green) & Overtime (Amber) Pallets */}
        {fulfilledPallets.map((p, idx) => (
          <PalletStack key={`ok-${idx}`} position={p.pos} color={p.color} />
        ))}

        {/* ±Volatility Ghost Uncertainty Pallets */}
        {Array.from({ length: noisePallets }).map((_, i) => (
          <PalletStack
            key={`ghost-${i}`}
            position={[1.32, 0.02, -0.25 + i * 0.58]}
            color="#265C9B"
            ghost
            paused={paused}
          />
        ))}

        {/* Red Spillover Unfulfillable Pallets (Stockout Warning!) */}
        {unfulfilledPallets.map((pos, idx) => (
          <PalletStack key={`spill-${idx}`} position={pos} color="#C23B32" />
        ))}

        {spilloverUnits > 0 && (
          <Html position={[-0.35, 0.65, 1.58]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-[#C23B32] text-white text-[9px] font-mono font-bold whitespace-nowrap shadow">
              +{spilloverUnits.toLocaleString()}u OVER PLANT CAP (STOCKOUT RISK)
            </div>
          </Html>
        )}

        {/* Clickable 3D Marketing Billboard */}
        <PromoBillboard3D
          promoTier={promoTier}
          hovered={hoveredObj === 'promo'}
          onHover={(v) => setHoveredObj(v ? 'promo' : null)}
          onClick={onCyclePromo}
          isLocked={isLocked}
        />

        {/* Parked Customer Semi at Loading Gate */}
        <ParkedDeliveryBayTruck fillRatio={plantCapacity > 0 ? expectedDemand / plantCapacity : 1} />

        {/* Clickable 3D B2B SLA Contract Seal Kiosk */}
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
