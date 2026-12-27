import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { CORRIDOR_META, type CorridorId } from '../../engine';

export interface DemandStage3DProps {
  expectedDemand: number;
  forecast: number;
  plantCapacity: number;
  variability: number;
  unitPrice: number;
  paused: boolean;
  onSelectCorridor?: (corridor: CorridorId) => void;
}

const CORRIDOR_WEIGHTS: { id: CorridorId; share: number; pos: [number, number] }[] = [
  { id: 'marmara', share: 0.30, pos: [-2.4, -0.5] },
  { id: 'aegean_med', share: 0.27, pos: [-1.1, 0.9] },
  { id: 'central', share: 0.24, pos: [0.6, -0.25] },
  { id: 'east', share: 0.19, pos: [2.4, 0.35] },
];

function DemandTower({
  corridor,
  demandUnits,
  capUnits,
  variability,
  pos,
  selected,
  onSelect,
  paused,
}: {
  corridor: CorridorId;
  demandUnits: number;
  capUnits: number;
  variability: number;
  pos: [number, number];
  selected: boolean;
  onSelect: () => void;
  paused: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const targetH = Math.max(0.35, (demandUnits / 750) * 2.1);
  const capH = Math.max(0.25, (capUnits / 750) * 2.1);
  const bandH = Math.max(0.12, targetH * variability * 1.4);
  const color = CORRIDOR_META[corridor].color;
  const overCapacity = demandUnits > capUnits;

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    const step = paused ? 1 : Math.min(1, delta * 8);
    meshRef.current.scale.y = THREE.MathUtils.lerp(meshRef.current.scale.y, targetH, step);
    meshRef.current.position.y = meshRef.current.scale.y / 2;
  });

  return (
    <group position={[pos[0], 0, pos[1]]}>
      <mesh
        ref={meshRef}
        scale={[1, targetH, 1]}
        position={[0, targetH / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <boxGeometry args={[0.92, 1, 0.92]} />
        <meshStandardMaterial
          color={overCapacity ? '#C84B24' : color}
          roughness={0.42}
          emissive={selected ? color : '#000000'}
          emissiveIntensity={selected ? 0.22 : 0}
        />
      </mesh>

      {/* Translucent ±Volatility Uncertainty Cap */}
      <mesh position={[0, targetH + bandH / 2, 0]}>
        <boxGeometry args={[0.96, bandH, 0.96]} />
        <meshStandardMaterial color={color} transparent opacity={0.18} wireframe />
      </mesh>

      {/* Capacity watermark ring */}
      <mesh position={[0, capH, 0]}>
        <boxGeometry args={[1.08, 0.035, 1.08]} />
        <meshStandardMaterial color="#B86B11" roughness={0.5} />
      </mesh>

      <Html position={[0, targetH + bandH + 0.28, 0]} center style={{ pointerEvents: 'none' }}>
        <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/88 text-[#FDFBF7] text-[10px] leading-tight font-mono whitespace-nowrap shadow-sm">
          <span className="font-semibold">{CORRIDOR_META[corridor].name}</span>{' '}
          <span className="text-[#D8D1C4]">{Math.round(demandUnits)}u</span>
        </div>
      </Html>
    </group>
  );
}

export default function DemandStage3D({
  expectedDemand,
  forecast,
  plantCapacity,
  variability,
  unitPrice,
  paused,
  onSelectCorridor,
}: DemandStage3DProps) {
  const [selected, setSelected] = useState<CorridorId>('marmara');

  const regionalStats = useMemo(
    () =>
      CORRIDOR_WEIGHTS.map((cw) => ({
        ...cw,
        demand: Math.round(expectedDemand * cw.share),
        capShare: Math.round(plantCapacity * cw.share),
      })),
    [expectedDemand, plantCapacity]
  );

  const selectedData = regionalStats.find((r) => r.id === selected) ?? regionalStats[0];

  return (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0.2, 4.7, 7.6], fov: 37 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.82} />
        <directionalLight position={[5, 8, 5]} intensity={1.05} />
        <directionalLight position={[-5, 4, -4]} intensity={0.35} color="#FFF3DC" />

        {/* Architectural drafting plinth */}
        <RoundedBox args={[7.4, 0.24, 3.6]} radius={0.08} position={[0, -0.12, 0.2]}>
          <meshStandardMaterial color="#E6DFD1" roughness={0.85} />
        </RoundedBox>
        <gridHelper args={[7, 14, '#BFB7A8', '#D8D1C4']} position={[0, 0.01, 0.2]} />

        {regionalStats.map((r) => (
          <DemandTower
            key={r.id}
            corridor={r.id}
            demandUnits={r.demand}
            capUnits={r.capShare}
            variability={variability}
            pos={r.pos}
            selected={selected === r.id}
            paused={paused}
            onSelect={() => {
              setSelected(r.id);
              onSelectCorridor?.(r.id);
            }}
          />
        ))}

        <OrbitControls
          enablePan={false}
          minDistance={4.5}
          maxDistance={9.5}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      {/* Interactive HUD bar */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono backdrop-blur-sm">
          {CORRIDOR_META[selected].name}: {selectedData.demand}u projected · Est. rev ₺
          {Math.round(selectedData.demand * unitPrice).toLocaleString()}
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-[#FDFBF7]/92 border border-[#1C1B18]/12 text-[#1C1B18] text-[11px] font-mono">
          Ochre ring = Plant cap ({plantCapacity}u) · Wireframe = ±{Math.round(variability * 100)}% noise · Your plan: {forecast}u
        </div>
      </div>
    </div>
  );
}
