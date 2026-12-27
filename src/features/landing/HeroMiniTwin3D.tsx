import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import type * as THREE from 'three';

function MiniSupplyChainScene({ paused }: { paused: boolean }) {
  const truck1Ref = useRef<THREE.Group>(null);
  const truck2Ref = useRef<THREE.Group>(null);
  const cartonRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    if (truck1Ref.current) {
      const p = (t * 0.25) % 1;
      truck1Ref.current.position.x = -3.6 + p * 2.2;
    }
    if (truck2Ref.current) {
      const p = (t * 0.22 + 0.4) % 1;
      truck2Ref.current.position.x = 1.4 + p * 2.4;
      truck2Ref.current.position.z = Math.sin(p * Math.PI) * 0.55;
    }
    if (cartonRef.current) {
      const p = (t * 0.55) % 1;
      cartonRef.current.position.x = -0.9 + p * 1.8;
    }
  });

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[5, 8, 5]} intensity={1.1} />
      <directionalLight position={[-4, 4, -3]} intensity={0.4} color="#FDE6C4" />

      {/* Warm tabletop slab */}
      <RoundedBox args={[9.2, 0.22, 3.8]} radius={0.08} position={[0, -0.11, 0]}>
        <meshStandardMaterial color="#2A2824" roughness={0.85} />
      </RoundedBox>

      {/* Road / conveyor guide strip */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8.2, 0.36]} />
        <meshStandardMaterial color="#3E3B35" roughness={0.9} />
      </mesh>

      {/* 1. Warehouse rack module (Cobalt) */}
      <group position={[-2.6, 0, -0.65]}>
        <RoundedBox args={[1.45, 0.85, 1.1]} radius={0.06} position={[0, 0.425, 0]}>
          <meshStandardMaterial color="#265C9B" roughness={0.55} />
        </RoundedBox>
        <RoundedBox args={[0.35, 0.32, 0.35]} radius={0.03} position={[-0.3, 1.02, 0.1]}>
          <meshStandardMaterial color="#D9A05B" roughness={0.7} />
        </RoundedBox>
        <RoundedBox args={[0.35, 0.32, 0.35]} radius={0.03} position={[0.18, 1.02, -0.08]}>
          <meshStandardMaterial color="#D9A05B" roughness={0.7} />
        </RoundedBox>
      </group>

      {/* 2. Packaging plant module (Ochre) */}
      <group position={[0, 0, -0.7]}>
        <RoundedBox args={[1.9, 1.05, 1.25]} radius={0.06} position={[0, 0.525, 0]}>
          <meshStandardMaterial color="#B86B11" roughness={0.5} />
        </RoundedBox>
        {/* Sawtooth roof skylights */}
        <RoundedBox args={[0.5, 0.28, 1.1]} radius={0.03} position={[-0.45, 1.16, 0]}>
          <meshStandardMaterial color="#E5D8C5" roughness={0.4} />
        </RoundedBox>
        <RoundedBox args={[0.5, 0.28, 1.1]} radius={0.03} position={[0.35, 1.16, 0]}>
          <meshStandardMaterial color="#E5D8C5" roughness={0.4} />
        </RoundedBox>
      </group>

      {/* Moving carton on factory conveyor */}
      <mesh ref={cartonRef} position={[0, 0.17, 0]}>
        <boxGeometry args={[0.28, 0.24, 0.24]} />
        <meshStandardMaterial color="#E0A96D" roughness={0.65} />
      </mesh>

      {/* 3. Anatolian regional demand towers (Teal & Vermilion) */}
      {[
        { x: 2.35, z: -0.75, h: 0.95, c: '#1F7A6B' },
        { x: 3.1, z: -0.45, h: 1.35, c: '#C84B24' },
        { x: 3.7, z: -0.85, h: 0.72, c: '#1F7A6B' },
        { x: 3.45, z: 0.55, h: 0.88, c: '#C84B24' },
      ].map((t, i) => (
        <RoundedBox key={i} args={[0.36, t.h, 0.36]} radius={0.04} position={[t.x, t.h / 2, t.z]}>
          <meshStandardMaterial color={t.c} roughness={0.45} />
        </RoundedBox>
      ))}

      {/* Inbound truck */}
      <group ref={truck1Ref} position={[-3.2, 0.16, 0.65]}>
        <RoundedBox args={[0.62, 0.28, 0.28]} radius={0.04}>
          <meshStandardMaterial color="#265C9B" roughness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.22, 0.22, 0.26]} radius={0.03} position={[0.38, -0.02, 0]}>
          <meshStandardMaterial color="#F4F1EA" roughness={0.5} />
        </RoundedBox>
      </group>

      {/* Outbound dispatch truck */}
      <group ref={truck2Ref} position={[2.2, 0.16, 0.55]}>
        <RoundedBox args={[0.68, 0.3, 0.3]} radius={0.04}>
          <meshStandardMaterial color="#C84B24" roughness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.22, 0.22, 0.28]} radius={0.03} position={[0.42, -0.02, 0]}>
          <meshStandardMaterial color="#F4F1EA" roughness={0.5} />
        </RoundedBox>
      </group>

      <OrbitControls
        enablePan={false}
        enableZoom={false}
        maxPolarAngle={Math.PI / 2.3}
        minPolarAngle={Math.PI / 4}
        autoRotate={!paused}
        autoRotateSpeed={0.6}
      />
    </>
  );
}

export default function HeroMiniTwin3D({ paused }: { paused: boolean }) {
  return (
    <Canvas camera={{ position: [0, 4.4, 6.8], fov: 36 }} dpr={[1, 1.75]}>
      <MiniSupplyChainScene paused={paused} />
    </Canvas>
  );
}
