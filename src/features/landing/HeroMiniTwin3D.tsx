import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  EuroPalletStack,
  ParticlePlume,
  RealisticVehicle,
  STUDIO_GL_CONFIG,
  StudioRig,
  TexturedCarton,
} from '../../components/three/SceneKit';
import {
  getAsphaltTextures,
  getConcreteTextures,
  getMetalPanelTextures,
} from '../../components/three/textures';

function MiniSupplyChainScene({ paused }: { paused: boolean }) {
  const truck1Ref = useRef<THREE.Group>(null);
  const truck2Ref = useRef<THREE.Group>(null);
  const cartonsRef = useRef<(THREE.Group | null)[]>([]);
  const rollersRef = useRef<(THREE.Mesh | null)[]>([]);

  const concrete = useMemo(() => getConcreteTextures(4, 2), []);
  const asphalt = useMemo(() => getAsphaltTextures(5, 1), []);
  const whMetal = useMemo(() => getMetalPanelTextures('#245994', 2, 1), []);
  const plantMetal = useMemo(() => getMetalPanelTextures('#B56710', 2, 1), []);

  useFrame(({ clock }, rawDelta) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const dt = Math.min(rawDelta, 0.05);

    if (truck1Ref.current) {
      const p = (t * 0.22) % 1;
      truck1Ref.current.position.x = -3.9 + p * 2.5;
    }
    if (truck2Ref.current) {
      const p = (t * 0.2 + 0.35) % 1;
      truck2Ref.current.position.x = 1.25 + p * 2.75;
      const swayZ = Math.sin(p * Math.PI) * 0.28;
      truck2Ref.current.position.z = 0.78 + swayZ;
      truck2Ref.current.rotation.y = Math.PI / 2 - Math.cos(p * Math.PI) * 0.16;
    }
    cartonsRef.current.forEach((c, idx) => {
      if (!c) return;
      const p = (t * 0.42 + idx / 3) % 1;
      c.position.x = -1.1 + p * 2.2;
    });
    rollersRef.current.forEach((r) => {
      if (r) r.rotation.z -= dt * 4.5;
    });
  });

  return (
    <>
      <StudioRig bg="#1A1916" dark contactY={0.015} contactScale={12} fogNear={11} fogFar={24} />

      {/* Industrial Concrete Plinth */}
      <RoundedBox args={[9.6, 0.28, 4.2]} radius={0.08} position={[0, -0.14, 0]} receiveShadow>
        <meshStandardMaterial
          map={concrete.map}
          bumpMap={concrete.bumpMap}
          bumpScale={0.012}
          color="#46423B"
          roughness={0.88}
        />
      </RoundedBox>

      {/* Gritty Asphalt Freight Highway */}
      <mesh position={[0, 0.012, 0.78]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[8.8, 0.92]} />
        <meshStandardMaterial
          map={asphalt.map}
          bumpMap={asphalt.bumpMap}
          bumpScale={0.018}
          roughness={0.92}
        />
      </mesh>

      {/* 1. Corrugated Cobalt Warehouse + Roll-Up Bays + Euro-Pallets */}
      <group position={[-2.85, 0, -0.68]}>
        <RoundedBox args={[1.65, 0.92, 1.28]} radius={0.04} position={[0, 0.46, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            map={whMetal.map}
            bumpMap={whMetal.bumpMap}
            bumpScale={0.018}
            metalness={0.32}
            roughness={0.48}
          />
        </RoundedBox>
        {/* Roof parapet trim */}
        <RoundedBox args={[1.72, 0.08, 1.34]} radius={0.02} position={[0, 0.94, 0]} castShadow>
          <meshStandardMaterial color="#181715" metalness={0.4} roughness={0.5} />
        </RoundedBox>
        {/* Roll-up steel dock doors */}
        {[-0.38, 0.38].map((dx) => (
          <mesh key={dx} position={[dx, 0.3, 0.65]}>
            <boxGeometry args={[0.42, 0.48, 0.03]} />
            <meshStandardMaterial color="#D8D2C6" metalness={0.55} roughness={0.38} />
          </mesh>
        ))}
        {/* Outdoor raw material pallets */}
        <EuroPalletStack position={[-0.45, 0, 0.98]} accentBand="#265C9B" paused={paused} />
      </group>

      {/* 2. Corrugated Packaging Plant + Glass Sawtooth Skylights + Steam Chimney */}
      <group position={[0, 0, -0.74]}>
        <RoundedBox args={[2.05, 1.05, 1.35]} radius={0.04} position={[0, 0.525, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            map={plantMetal.map}
            bumpMap={plantMetal.bumpMap}
            bumpScale={0.02}
            metalness={0.28}
            roughness={0.5}
          />
        </RoundedBox>
        {/* Sawtooth skylights with glowing industrial glass */}
        {[-0.5, 0.05, 0.6].map((sx, idx) => (
          <group key={idx} position={[sx, 1.18, 0]}>
            <mesh castShadow rotation={[0, 0, 0.25]}>
              <boxGeometry args={[0.46, 0.26, 1.2]} />
              <meshStandardMaterial color="#302E2A" metalness={0.4} roughness={0.45} />
            </mesh>
            <mesh position={[0.18, 0.02, 0]} rotation={[0, 0, -0.1]}>
              <boxGeometry args={[0.04, 0.22, 1.12]} />
              <meshStandardMaterial
                color="#FFF5D6"
                emissive="#FFE1A8"
                emissiveIntensity={0.65}
                roughness={0.12}
                metalness={0.4}
              />
            </mesh>
          </group>
        ))}
        {/* Cylindrical steel exhaust chimney + buoyant steam plume */}
        <mesh position={[-0.78, 1.48, -0.4]} castShadow>
          <cylinderGeometry args={[0.09, 0.12, 0.9, 14]} />
          <meshStandardMaterial color="#42403B" metalness={0.65} roughness={0.38} />
        </mesh>
        <ParticlePlume
          origin={[-0.78, 1.98, -0.4]}
          color="#F2ECE1"
          count={14}
          speed={0.52}
          spread={0.32}
          rise={1.15}
          size={0.085}
          opacity={0.42}
          paused={paused}
        />
      </group>

      {/* Exterior Steel Roller Conveyor carrying textured corrugated cartons */}
      <group position={[0, 0.14, 0.12]}>
        <RoundedBox args={[2.45, 0.08, 0.36]} radius={0.015} position={[0, 0, 0]} castShadow>
          <meshStandardMaterial color="#252420" metalness={0.6} roughness={0.45} />
        </RoundedBox>
        {Array.from({ length: 10 }).map((_, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              rollersRef.current[idx] = el;
            }}
            position={[-1.08 + idx * 0.24, 0.055, 0]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.025, 0.025, 0.3, 10]} />
            <meshStandardMaterial color="#B5BCC4" metalness={0.85} roughness={0.22} />
          </mesh>
        ))}
      </group>
      {[0, 1, 2].map((i) => (
        <group
          key={i}
          ref={(el) => {
            cartonsRef.current[i] = el;
          }}
          position={[-0.9 + i * 0.8, 0.31, 0.12]}
        >
          <TexturedCarton size={[0.24, 0.22, 0.22]} />
        </group>
      ))}

      {/* 3. Illuminated Glass-and-Teal Anatolian Market Skyline */}
      {[
        { x: 2.45, z: -0.78, h: 1.05, c: '#1D7465' },
        { x: 3.18, z: -0.46, h: 1.48, c: '#C84B24' },
        { x: 3.82, z: -0.84, h: 0.82, c: '#238A78' },
        { x: 3.55, z: 0.02, h: 0.92, c: '#B86B11' },
      ].map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <RoundedBox args={[0.42, t.h, 0.42]} radius={0.03} position={[0, t.h / 2, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={t.c} metalness={0.42} roughness={0.28} />
          </RoundedBox>
          {/* Glowing glass window floors */}
          {[0.28, 0.56, 0.82].map(
            (fy) =>
              fy < t.h - 0.12 && (
                <mesh key={fy} position={[0, fy, 0]}>
                  <boxGeometry args={[0.435, 0.07, 0.435]} />
                  <meshStandardMaterial
                    color="#FFF4D4"
                    emissive="#FFDFA0"
                    emissiveIntensity={0.65}
                    roughness={0.15}
                  />
                </mesh>
              )
          )}
        </group>
      ))}

      {/* Detailed Inbound Supplier Semi-Truck */}
      <group ref={truck1Ref} position={[-3.2, 0.01, 0.78]} rotation={[0, Math.PI / 2, 0]}>
        <RealisticVehicle type="semi" color="#265C9B" scale={0.55} moving paused={paused} />
      </group>

      {/* Detailed Outbound Fleet Semi-Truck */}
      <group ref={truck2Ref} position={[2.2, 0.01, 0.78]} rotation={[0, Math.PI / 2, 0]}>
        <RealisticVehicle type="semi" color="#C84B24" scale={0.55} moving paused={paused} />
      </group>

      <OrbitControls
        enablePan={false}
        enableZoom={false}
        maxPolarAngle={Math.PI / 2.28}
        minPolarAngle={Math.PI / 4.2}
        autoRotate={!paused}
        autoRotateSpeed={0.55}
      />
    </>
  );
}

export default function HeroMiniTwin3D({ paused }: { paused: boolean }) {
  return (
    <Canvas
      shadows
      camera={{ position: [0, 4.3, 6.9], fov: 35 }}
      dpr={[1, 2]}
      gl={STUDIO_GL_CONFIG}
    >
      <MiniSupplyChainScene paused={paused} />
    </Canvas>
  );
}
