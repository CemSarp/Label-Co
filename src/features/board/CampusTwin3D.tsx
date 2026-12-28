import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import type * as THREE from 'three';
import { ROLE_META, type PublicGameState, type RoleDraftSignal, type RoleId } from '../../engine';
import {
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
  getMetalPanelTextures,
} from '../../components/three/textures';

export interface CampusTwin3DProps {
  gameState: PublicGameState;
  submissions: Record<RoleId, boolean>;
  drafts: Partial<Record<RoleId, RoleDraftSignal>>;
  allowedRole: RoleId | null;
  paused: boolean;
  onSelectRole: (role: RoleId) => void;
}

function CampusLiveTraffic({ paused }: { paused: boolean }) {
  const rawCartonRef = useRef<THREE.Group>(null);
  const fgCartonRef = useRef<THREE.Group>(null);
  const truckRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    if (rawCartonRef.current) {
      const p = (t * 0.42) % 1;
      rawCartonRef.current.position.x = -2.42 + p * 1.15;
    }
    if (fgCartonRef.current) {
      const p = (t * 0.42 + 0.35) % 1;
      fgCartonRef.current.position.x = -0.15 + p * 1.15;
    }
    if (truckRef.current) {
      const p = (t * 0.28) % 1;
      truckRef.current.position.x = 1.68 + p * 1.38;
    }
  });

  return (
    <>
      <group ref={rawCartonRef} position={[-1.9, 0.26, 0.26]}>
        <TexturedCarton size={[0.24, 0.2, 0.22]} />
      </group>
      <group ref={fgCartonRef} position={[0.45, 0.26, 0.26]}>
        <TexturedCarton size={[0.25, 0.22, 0.24]} tint="#DCFCE7" />
      </group>
      <group ref={truckRef} position={[2.25, 0.02, 0.56]} rotation={[0, Math.PI / 2, 0]}>
        <RealisticVehicle type="big" color="#C84B24" scale={0.46} moving paused={paused} />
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

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const concrete = useMemo(() => getConcreteTextures(5, 2), []);
  const asphalt = useMemo(() => getAsphaltTextures(5, 1), []);
  const whMetal = useMemo(() => getMetalPanelTextures('#245994', 2, 1), []);
  const whAlertMetal = useMemo(() => getMetalPanelTextures('#B9322A', 2, 1), []);
  const plantMetal = useMemo(() => getMetalPanelTextures('#B56710', 2, 1), []);
  const fleetMetal = useMemo(() => getMetalPanelTextures('#C44821', 2, 1), []);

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
      <Canvas
        shadows
        camera={{ position: [0, 4.6, 7.6], fov: 35 }}
        dpr={[1, 2]}
        gl={STUDIO_GL_CONFIG}
      >
        <StudioRig bg="#ECE6DA" contactY={0.012} contactScale={13} />

        {/* Poured Concrete Industrial Campus Plate */}
        <RoundedBox args={[10.0, 0.26, 4.0]} radius={0.08} position={[0, -0.13, 0]} receiveShadow>
          <meshStandardMaterial
            map={concrete.map}
            bumpMap={concrete.bumpMap}
            bumpScale={0.015}
            roughness={0.86}
          />
        </RoundedBox>

        {/* Gritty Asphalt Freight Road Strip */}
        <mesh position={[0, 0.014, 0.56]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[9.0, 0.72]} />
          <meshStandardMaterial
            map={asphalt.map}
            bumpMap={asphalt.bumpMap}
            bumpScale={0.018}
            roughness={0.92}
          />
        </mesh>

        {/* Conveyor transfer track between Warehouse -> Factory -> Fleet */}
        <RoundedBox args={[4.4, 0.12, 0.34]} radius={0.02} position={[-0.75, 0.08, 0.26]} receiveShadow>
          <meshStandardMaterial color="#2C2A26" metalness={0.55} roughness={0.45} />
        </RoundedBox>

        {/* 1. PURCHASING — Corrugated Raw Material Warehouse (with spring lift physics!) */}
        <SpringLiftGroup
          position={[-3.35, 0, -0.45]}
          targetY={hovered === 'purchasing' ? 0.1 : 0}
          targetScale={hovered === 'purchasing' ? 1.03 : 1}
          paused={paused}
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
          <RoundedBox args={[1.68, 0.96, 1.42]} radius={0.04} position={[0, 0.48, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={whOverflow ? whAlertMetal.map : whMetal.map}
              bumpMap={whOverflow ? whAlertMetal.bumpMap : whMetal.bumpMap}
              bumpScale={0.018}
              metalness={0.32}
              roughness={0.46}
              emissive={hovered === 'purchasing' ? '#265C9B' : whOverflow ? '#C23B32' : '#000000'}
              emissiveIntensity={hovered === 'purchasing' ? 0.22 : whOverflow ? 0.15 : 0}
            />
          </RoundedBox>
          {/* Roof steel parapet & HVAC units */}
          <RoundedBox args={[1.74, 0.08, 1.48]} radius={0.02} position={[0, 0.98, 0]} castShadow>
            <meshStandardMaterial color="#252420" metalness={0.45} roughness={0.5} />
          </RoundedBox>
          {[-0.35, 0.35].map((vx) => (
            <RoundedBox key={vx} args={[0.32, 0.14, 0.32]} radius={0.02} position={[vx, 1.08, -0.15]} castShadow>
              <meshStandardMaterial color="#B5BCC2" metalness={0.6} roughness={0.35} />
            </RoundedBox>
          ))}
          {/* Metallic Roll-Up Bay Doors */}
          {[-0.4, 0.35].map((dx) => (
            <mesh key={dx} position={[dx, 0.32, 0.72]}>
              <boxGeometry args={[0.42, 0.5, 0.03]} />
              <meshStandardMaterial color="#DCD6CA" metalness={0.55} roughness={0.38} />
            </mesh>
          ))}
          <EuroPalletStack position={[-0.45, 0, 1.05]} accentBand="#265C9B" paused={paused} />

          <Html position={[0, 1.44, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.purchasing.accent }} />
              <span>Warehouse{submissions.purchasing ? ' ✓' : ''}</span>
            </div>
          </Html>
        </SpringLiftGroup>

        {/* 2. PRODUCTION — Corrugated Packaging Plant with Skylights & Rising Steam Plume */}
        <SpringLiftGroup
          position={[-1.08, 0, -0.45]}
          targetY={hovered === 'production' ? 0.1 : 0}
          targetScale={hovered === 'production' ? 1.03 : 1}
          paused={paused}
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
          <RoundedBox args={[1.78, 1.08, 1.46]} radius={0.04} position={[0, 0.54, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={plantMetal.map}
              bumpMap={plantMetal.bumpMap}
              bumpScale={0.02}
              metalness={0.28}
              roughness={0.48}
              emissive={hovered === 'production' ? '#B86B11' : '#000000'}
              emissiveIntensity={hovered === 'production' ? 0.22 : 0}
            />
          </RoundedBox>
          {/* Sawtooth glass skylights */}
          {[-0.42, 0.1, 0.58].map((sx, idx) => (
            <group key={idx} position={[sx, 1.2, 0]}>
              <mesh castShadow rotation={[0, 0, 0.24]}>
                <boxGeometry args={[0.42, 0.24, 1.28]} />
                <meshStandardMaterial color="#34322E" metalness={0.45} roughness={0.45} />
              </mesh>
              <mesh position={[0.16, 0.02, 0]}>
                <boxGeometry args={[0.04, 0.18, 1.22]} />
                <meshStandardMaterial
                  color="#FFF4D6"
                  emissive="#FFE1A3"
                  emissiveIntensity={0.45}
                  metalness={0.4}
                  roughness={0.12}
                />
              </mesh>
            </group>
          ))}
          {/* Factory vent chimney + rising steam plume */}
          <mesh position={[-0.65, 1.42, -0.45]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 0.72, 12]} />
            <meshStandardMaterial color="#46433D" metalness={0.68} roughness={0.35} />
          </mesh>
          <ParticlePlume
            origin={[-0.65, 1.82, -0.45]}
            color="#F7F4EC"
            count={12}
            speed={0.55}
            spread={0.26}
            rise={0.95}
            size={0.075}
            opacity={0.48}
            paused={paused}
          />
          <Html position={[0, 1.62, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.production.accent }} />
              <span>Factory{submissions.production ? ' ✓' : ''}</span>
            </div>
          </Html>
        </SpringLiftGroup>

        {/* 3. LOGISTICS — Open-Canopy Fleet Dispatch Yard + Parked Detailed Trucks */}
        <SpringLiftGroup
          position={[1.22, 0, -0.45]}
          targetY={hovered === 'logistics' ? 0.1 : 0}
          targetScale={hovered === 'logistics' ? 1.03 : 1}
          paused={paused}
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
          {/* Canopy steel roof */}
          <RoundedBox args={[1.65, 0.14, 1.38]} radius={0.03} position={[0, 0.78, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={fgShort ? whAlertMetal.map : fleetMetal.map}
              bumpMap={fgShort ? whAlertMetal.bumpMap : fleetMetal.bumpMap}
              bumpScale={0.015}
              metalness={0.35}
              roughness={0.42}
              emissive={hovered === 'logistics' ? '#C84B24' : '#000000'}
              emissiveIntensity={hovered === 'logistics' ? 0.25 : 0}
            />
          </RoundedBox>
          {/* Steel canopy pillars */}
          {[
            [-0.72, -0.58],
            [0.72, -0.58],
            [-0.72, 0.58],
            [0.72, 0.58],
          ].map(([px, pz], idx) => (
            <mesh key={idx} position={[px, 0.39, pz]} castShadow>
              <cylinderGeometry args={[0.045, 0.05, 0.78, 10]} />
              <meshStandardMaterial color="#2C2A26" metalness={0.65} roughness={0.38} />
            </mesh>
          ))}
          {/* Parked realistic trucks inside dispatch canopy */}
          {gameState.logistics.ownedFleet.slice(0, 3).map((t, idx) => (
            <group key={t.id} position={[-0.48 + idx * 0.48, 0.02, 0.1]}>
              <RealisticVehicle
                type={t.type}
                color={idx === 0 ? '#C84B24' : idx === 1 ? '#265C9B' : '#1F7A6B'}
                scale={0.42}
                paused={paused}
              />
            </group>
          ))}
          <Html position={[0, 1.18, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.logistics.accent }} />
              <span>Fleet Yard{submissions.logistics ? ' ✓' : ''}</span>
            </div>
          </Html>
        </SpringLiftGroup>

        {/* 4. SALES — Glass & Teal Anatolian Market Hub */}
        <SpringLiftGroup
          position={[3.45, 0, -0.45]}
          targetY={hovered === 'sales' ? 0.1 : 0}
          targetScale={hovered === 'sales' ? 1.03 : 1}
          paused={paused}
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
          {[
            { pos: [-0.36, 0.14], h: 0.86, w: 0.48, c: '#1E7E6C' },
            { pos: [0.16, -0.14], h: 1.32, w: 0.56, c: '#186658' },
            { pos: [0.4, 0.36], h: 0.68, w: 0.42, c: '#299683' },
          ].map((b, idx) => (
            <group key={idx} position={[b.pos[0], 0, b.pos[1]]}>
              <RoundedBox args={[b.w, b.h, b.w]} radius={0.03} position={[0, b.h / 2, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color={b.c}
                  metalness={0.45}
                  roughness={0.22}
                  emissive={hovered === 'sales' ? '#1F7A6B' : '#000000'}
                  emissiveIntensity={hovered === 'sales' ? 0.26 : 0}
                />
              </RoundedBox>
              {[0.3, 0.62, 0.96].map(
                (wy) =>
                  wy < b.h - 0.14 && (
                    <mesh key={wy} position={[0, wy, 0]}>
                      <boxGeometry args={[b.w + 0.015, 0.06, b.w + 0.015]} />
                      <meshStandardMaterial
                        color="#FFF5D6"
                        emissive="#FFE4A8"
                        emissiveIntensity={0.45}
                        metalness={0.6}
                        roughness={0.12}
                      />
                    </mesh>
                  )
              )}
            </group>
          ))}
          <Html position={[0.05, 1.62, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded-md bg-[#1C1B18]/92 text-[#FDFBF7] text-[10px] font-mono whitespace-nowrap shadow flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_META.sales.accent }} />
              <span>Market Hub{submissions.sales ? ' ✓' : ''}</span>
            </div>
          </Html>
        </SpringLiftGroup>

        <CampusLiveTraffic paused={paused} />

        <OrbitControls
          enablePan={false}
          minDistance={5.8}
          maxDistance={11}
          maxPolarAngle={Math.PI / 2.25}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#1C1B18]/88 text-[#FDFBF7] text-[11px] font-mono backdrop-blur-sm">
          {hovered
            ? buildingPrompt[hovered]
            : 'Click any facility in 3D (Warehouse, Factory, Fleet Yard, or Market Hub) to jump straight into its desk'}
        </div>
      </div>
    </div>
  );
}
