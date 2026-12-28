import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { TruckTypeId } from '../../engine';
import {
  getCardboardTextures,
  getMetalPanelTextures,
  getWoodPalletTextures,
} from './textures';

/** Shared Canvas GL & Shadow config for consistent ACES Filmic studio look */
export const STUDIO_GL_CONFIG = {
  antialias: true,
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 1.04,
} as const;

/**
 * Local GPU Studio Lighting + PMREM Reflection Rig (0 external CDN fetches -> 100% CSP-safe).
 * Produces crisp soft sun shadows, warm/cool hemisphere fill, and glossy metallic/glass reflections.
 */
export function StudioRig({
  bg = '#EFEAE0',
  dark = false,
  contactY = 0.01,
  contactScale = 14,
  fogNear = 13,
  fogFar = 28,
}: {
  bg?: string;
  dark?: boolean;
  contactY?: number;
  contactScale?: number;
  fogNear?: number;
  fogFar?: number;
}) {
  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, fogNear, fogFar]} />

      <hemisphereLight
        args={[dark ? '#C6D9EC' : '#EBF3FC', dark ? '#3D3831' : '#C8BDAE', dark ? 0.55 : 0.7]}
      />

      {/* Sun Key Light with Real Soft PCF Shadow Map */}
      <directionalLight
        position={[7.5, 11.5, 6.5]}
        intensity={dark ? 1.85 : 1.55}
        color="#FFF5E4"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />

      {/* Cool Sky Fill Light */}
      <directionalLight position={[-7, 6, -5]} intensity={0.45} color="#CEE3F8" />
      {/* Warm Back Rim Highlight */}
      <directionalLight position={[0, 4.5, -8]} intensity={0.35} color="#FFE5BE" />

      {/* 100% Local Procedural PMREM Reflection Cubemap */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={dark ? 2.2 : 1.8}
          color="#FFF7E8"
          scale={[10, 4, 1]}
          position={[0, 7, 2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#D5E8FA"
          scale={[8, 4, 1]}
          position={[-8, 3, 0]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#FFE3C2"
          scale={[8, 4, 1]}
          position={[8, 3, -2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="ring"
          intensity={0.7}
          color="#FDFBF7"
          scale={6}
          position={[0, 2, 8]}
          rotation={[0, Math.PI, 0]}
        />
      </Environment>

      {/* Baked ambient-occlusion contact shadows for crisp grounding */}
      <ContactShadows
        position={[0, contactY, 0]}
        opacity={dark ? 0.55 : 0.34}
        scale={contactScale}
        blur={2.1}
        far={3.8}
        frames={1}
      />
    </>
  );
}

/**
 * Real damped harmonic spring wrapper (smooth overshoot + settle physics on hover or spawn)
 */
export function SpringLiftGroup({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  targetY = 0,
  targetScale = 1,
  stiffness = 190,
  damping = 14,
  paused = false,
  children,
  ...rest
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  targetY?: number;
  targetScale?: number;
  stiffness?: number;
  damping?: number;
  paused?: boolean;
  children: React.ReactNode;
} & Omit<JSX.IntrinsicElements['group'], 'position' | 'rotation'>) {
  const ref = useRef<THREE.Group>(null);
  const phys = useRef({ y: targetY, vy: 0, s: targetScale, vs: 0 });

  useFrame((_, rawDelta) => {
    if (!ref.current) return;
    if (paused) {
      ref.current.position.y = position[1] + targetY;
      ref.current.scale.setScalar(targetScale);
      return;
    }
    const dt = Math.min(rawDelta, 0.04);
    const p = phys.current;

    const ay = (targetY - p.y) * stiffness - p.vy * damping;
    p.vy += ay * dt;
    p.y += p.vy * dt;

    const as = (targetScale - p.s) * stiffness - p.vs * damping;
    p.vs += as * dt;
    p.s += p.vs * dt;

    ref.current.position.y = position[1] + p.y;
    ref.current.scale.setScalar(Math.max(0.05, p.s));
  });

  return (
    <group ref={ref} position={position} rotation={rotation} {...rest}>
      {children}
    </group>
  );
}

/**
 * GPU-Instanced Rising Particle Plume (steam vents, truck exhaust puffs, dust motes)
 * Real buoyancy, turbulence swirl, air drag, and smooth size fade-out.
 */
export function ParticlePlume({
  origin,
  color = '#F4F1EA',
  count = 14,
  speed = 0.65,
  spread = 0.22,
  rise = 1.15,
  size = 0.08,
  opacity = 0.55,
  active = true,
  paused = false,
}: {
  origin: [number, number, number];
  color?: string;
  count?: number;
  speed?: number;
  spread?: number;
  rise?: number;
  size?: number;
  opacity?: number;
  active?: boolean;
  paused?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        phase: i / count,
        driftX: (Math.sin(i * 12.9898) * 0.5) * spread,
        driftZ: (Math.cos(i * 78.233) * 0.5) * spread,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.6 + (i % 5) * 0.2),
        sizeVar: 0.72 + (i % 4) * 0.18,
      })),
    [count, spread]
  );

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = paused ? 1.4 : clock.getElapsedTime();

    for (let i = 0; i < count; i++) {
      if (!active) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const s = seeds[i];
      const life = (t * speed + s.phase) % 1; // 0 -> 1
      const easeRise = Math.pow(life, 0.85) * rise;
      const sway = Math.sin(t * 2.1 + i) * 0.04 * life;
      dummy.position.set(
        origin[0] + s.driftX * life + sway,
        origin[1] + easeRise,
        origin[2] + s.driftZ * life
      );
      // Grow softly on birth, expand slightly then dissolve cleanly
      const scaleCurve = Math.sin(life * Math.PI) * (0.65 + life * 0.75);
      dummy.scale.setScalar(Math.max(0.001, size * s.sizeVar * scaleCurve));
      dummy.rotation.set(life * s.rotSpeed, life * s.rotSpeed * 1.3, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={color}
        transparent
        opacity={opacity}
        roughness={0.9}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

/**
 * Ballistic Gravity + Floor-Bounce Spark / Confetti Emitter
 * Used for die-cutter sparks, delivery completion bursts, and physical drop impacts!
 */
export function BallisticSparks({
  origin,
  color = '#FFB703',
  count = 16,
  cycleSeconds = 1.2,
  spreadVel = 1.4,
  upVel = 2.4,
  floorY = 0.04,
  size = 0.04,
  active = true,
  paused = false,
}: {
  origin: [number, number, number];
  color?: string;
  count?: number;
  cycleSeconds?: number;
  spreadVel?: number;
  upVel?: number;
  floorY?: number;
  size?: number;
  active?: boolean;
  paused?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.35;
        const speed = (0.45 + ((i * 37) % 10) / 14) * spreadVel;
        return {
          vx: Math.cos(angle) * speed,
          vz: Math.sin(angle) * speed,
          vy: (0.55 + ((i * 53) % 10) / 16) * upVel,
          delay: ((i * 19) % 10) * 0.025,
        };
      }),
    [count, spreadVel, upVel]
  );

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const rawT = paused ? cycleSeconds * 0.25 : clock.getElapsedTime();
    const g = 9.2;

    for (let i = 0; i < count; i++) {
      if (!active) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const p = particles[i];
      const t = (rawT + p.delay) % cycleSeconds;
      const life = t / cycleSeconds;

      // Parabolic trajectory with real floor bounce restitution
      let y = origin[1] + p.vy * t - 0.5 * g * t * t;
      if (y < floorY) {
        const pen = floorY - y;
        y = floorY + Math.max(0, pen * 0.35 * (1 - life));
      }
      const drag = 1 - life * 0.35;
      dummy.position.set(
        origin[0] + p.vx * t * drag,
        y,
        origin[2] + p.vz * t * drag
      );
      const sc = Math.max(0.001, (1 - life) * size);
      dummy.scale.set(sc, sc * 1.4, sc);
      dummy.rotation.set(t * 7, t * 5, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={1.2}
        roughness={0.25}
      />
    </instancedMesh>
  );
}

/** Realistic corrugated taped shipping carton */
export function TexturedCarton({
  size = [0.28, 0.24, 0.28],
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  tint = '#FFFFFF',
  ghost = false,
  castShadow = true,
}: {
  size?: [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
  tint?: string;
  ghost?: boolean;
  castShadow?: boolean;
}) {
  const { map, bumpMap } = useMemo(() => getCardboardTextures(), []);
  return (
    <RoundedBox
      args={size}
      radius={0.014}
      position={position}
      rotation={rotation}
      castShadow={castShadow && !ghost}
      receiveShadow={!ghost}
    >
      <meshStandardMaterial
        map={map}
        bumpMap={bumpMap}
        bumpScale={0.015}
        color={tint}
        roughness={0.78}
        transparent={ghost}
        opacity={ghost ? 0.36 : 1}
      />
    </RoundedBox>
  );
}

/** Wooden plank Euro-pallet stacked with realistic corrugated taped shipping cartons */
export function EuroPalletStack({
  position = [0, 0, 0],
  tint = '#FFFFFF',
  accentBand,
  ghost = false,
  tilted = false,
  paused = false,
}: {
  position?: [number, number, number];
  tint?: string;
  accentBand?: string;
  ghost?: boolean;
  tilted?: boolean;
  paused?: boolean;
}) {
  const wood = useMemo(() => getWoodPalletTextures(), []);
  const card = useMemo(() => getCardboardTextures(), []);
  const groupRef = useRef<THREE.Group>(null);
  const phys = useRef({ y: ghost ? 0 : 0.35, vy: 0 });

  useEffect(() => {
    if (!ghost) {
      phys.current = { y: 0.28, vy: 0 };
    }
  }, [ghost]);

  useFrame(({ clock }, rawDelta) => {
    if (!groupRef.current) return;
    if (ghost) {
      const bob = paused ? 0 : Math.sin(clock.getElapsedTime() * 2.4 + position[0] * 3) * 0.03;
      groupRef.current.position.y = position[1] + bob;
      return;
    }
    if (paused) {
      groupRef.current.position.y = position[1];
      return;
    }
    const dt = Math.min(rawDelta, 0.04);
    const p = phys.current;
    const ay = -p.y * 210 - p.vy * 14;
    p.vy += ay * dt;
    p.y += p.vy * dt;
    groupRef.current.position.y = position[1] + Math.max(0, p.y);
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={tilted ? [0.06, 0.18, -0.05] : [0, 0, 0]}
    >
      {/* Wooden Euro-pallet base + runner blocks */}
      <mesh position={[0, 0.045, 0]} castShadow={!ghost} receiveShadow>
        <boxGeometry args={[0.44, 0.045, 0.44]} />
        <meshStandardMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.012}
          roughness={0.85}
          transparent={ghost}
          opacity={ghost ? 0.35 : 1}
        />
      </mesh>
      {[-0.17, 0, 0.17].map((bx) => (
        <mesh key={bx} position={[bx, 0.015, 0]} receiveShadow>
          <boxGeometry args={[0.07, 0.03, 0.42]} />
          <meshStandardMaterial color="#8A6234" roughness={0.9} transparent={ghost} opacity={ghost ? 0.35 : 1} />
        </mesh>
      ))}

      {/* 2x2 lower + 2 upper textured shipping cartons */}
      {[
        [-0.095, 0.155, -0.095, 0.03],
        [0.095, 0.155, -0.095, -0.02],
        [-0.095, 0.155, 0.095, -0.04],
        [0.095, 0.155, 0.095, 0.02],
        [-0.085, 0.325, 0, 0.05],
        [0.09, 0.325, 0.02, -0.06],
      ].map(([cx, cy, cz, ry], idx) => (
        <RoundedBox
          key={idx}
          args={[0.175, 0.165, 0.175]}
          radius={0.012}
          position={[cx, cy, cz]}
          rotation={[0, ry, 0]}
          castShadow={!ghost}
          receiveShadow={!ghost}
        >
          <meshStandardMaterial
            map={card.map}
            bumpMap={card.bumpMap}
            bumpScale={0.014}
            color={tint}
            roughness={0.76}
            transparent={ghost}
            opacity={ghost ? 0.34 : 1}
          />
        </RoundedBox>
      ))}

      {/* Color-coded shrink-wrap/status strap */}
      {accentBand && !ghost && (
        <mesh position={[0, 0.21, 0]}>
          <boxGeometry args={[0.39, 0.045, 0.39]} />
          <meshStandardMaterial
            color={accentBand}
            emissive={accentBand}
            emissiveIntensity={0.22}
            roughness={0.35}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Detailed Multi-Part Articulated Semi / Box Truck / Regional Van
 * Includes ribbed metallic trailer, reflective glass cab, chrome bumper & exhausts,
 * glowing LED headlights + red tail lights, and spinning rubber wheels!
 * Oriented facing +Z (use group rotation to point along any heading).
 */
export function RealisticVehicle({
  type = 'big',
  color = '#C84B24',
  scale = 1,
  moving = false,
  stranded = false,
  paused = false,
}: {
  type?: TruckTypeId;
  color?: string;
  scale?: number;
  moving?: boolean;
  stranded?: boolean;
  paused?: boolean;
}) {
  const wheelsRef = useRef<(THREE.Group | null)[]>([]);
  const bodyRef = useRef<THREE.Group>(null);
  const bodyHex = stranded ? '#C23B32' : color;
  const trailerTex = useMemo(() => getMetalPanelTextures(bodyHex, 2, 1), [bodyHex]);

  const dims =
    type === 'semi'
      ? { len: 1.25, h: 0.52, w: 0.48, cabLen: 0.38 }
      : type === 'big'
      ? { len: 0.86, h: 0.44, w: 0.44, cabLen: 0.34 }
      : { len: 0.56, h: 0.34, w: 0.38, cabLen: 0.28 };

  useFrame(({ clock }, rawDelta) => {
    if (paused) return;
    const dt = Math.min(rawDelta, 0.05);
    if (moving && !stranded) {
      wheelsRef.current.forEach((w) => {
        if (w) w.rotation.x += dt * 9.5;
      });
      // Subtle realistic highway suspension bounce
      if (bodyRef.current) {
        bodyRef.current.position.y = Math.sin(clock.getElapsedTime() * 14) * 0.006;
      }
    }
  });

  const cabZ = dims.len / 2 + dims.cabLen / 2 - 0.02;
  const wheelZPositions =
    type === 'semi'
      ? [-dims.len / 2 + 0.16, -dims.len / 2 + 0.36, cabZ - 0.02]
      : [-dims.len / 2 + 0.18, cabZ - 0.02];

  return (
    <group scale={scale}>
      <group ref={bodyRef}>
        {/* Chassis dark steel frame rail */}
        <mesh position={[0, 0.11, 0.06]} castShadow>
          <boxGeometry args={[dims.w * 0.78, 0.07, dims.len + dims.cabLen * 0.85]} />
          <meshStandardMaterial color="#1F1E1B" metalness={0.55} roughness={0.55} />
        </mesh>

        {/* Ribbed painted metallic cargo trailer */}
        <RoundedBox
          args={[dims.w, dims.h, dims.len]}
          radius={0.03}
          position={[0, dims.h / 2 + 0.14, -0.02]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={trailerTex.map}
            bumpMap={trailerTex.bumpMap}
            bumpScale={0.015}
            metalness={0.28}
            roughness={0.42}
            emissive={stranded ? '#C23B32' : '#000000'}
            emissiveIntensity={stranded ? 0.35 : 0}
          />
        </RoundedBox>

        {/* Roof aerodynamic wind deflector */}
        <RoundedBox
          args={[dims.w * 0.84, 0.05, dims.len * 0.92]}
          radius={0.015}
          position={[0, dims.h + 0.15, -0.02]}
        >
          <meshStandardMaterial color="#F4F1EA" roughness={0.35} metalness={0.2} />
        </RoundedBox>

        {/* Sculpted White Tractor Cab */}
        <RoundedBox
          args={[dims.w * 0.88, dims.h * 0.78, dims.cabLen]}
          radius={0.04}
          position={[0, dims.h * 0.39 + 0.13, cabZ]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#F7F4EC" metalness={0.22} roughness={0.32} />
        </RoundedBox>

        {/* Dark reflective wraparound windshield */}
        <RoundedBox
          args={[dims.w * 0.78, dims.h * 0.32, 0.04]}
          radius={0.01}
          position={[0, dims.h * 0.56 + 0.13, cabZ + dims.cabLen / 2 - 0.005]}
        >
          <meshStandardMaterial color="#151D26" metalness={0.85} roughness={0.12} />
        </RoundedBox>

        {/* Chrome radiator grille + front bumper */}
        <mesh position={[0, 0.24, cabZ + dims.cabLen / 2 + 0.006]}>
          <boxGeometry args={[dims.w * 0.52, 0.11, 0.02]} />
          <meshStandardMaterial color="#C8CED4" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.13, cabZ + dims.cabLen / 2 + 0.018]}>
          <boxGeometry args={[dims.w * 0.92, 0.055, 0.04]} />
          <meshStandardMaterial color="#D6DCE2" metalness={0.85} roughness={0.22} />
        </mesh>

        {/* Twin Chrome Exhaust Stacks (for big & semi) */}
        {type !== 'small' &&
          [-dims.w * 0.42, dims.w * 0.42].map((ex) => (
            <mesh key={ex} position={[ex, dims.h * 0.75 + 0.15, dims.len / 2 + 0.01]}>
              <cylinderGeometry args={[0.018, 0.018, dims.h * 0.75, 8]} />
              <meshStandardMaterial color="#D6DCE2" metalness={0.92} roughness={0.16} />
            </mesh>
          ))}

        {/* Glowing Warm LED Headlights */}
        {[-dims.w * 0.32, dims.w * 0.32].map((hx) => (
          <mesh key={hx} position={[hx, 0.21, cabZ + dims.cabLen / 2 + 0.012]}>
            <boxGeometry args={[0.075, 0.045, 0.015]} />
            <meshStandardMaterial
              color="#FFF9E2"
              emissive="#FFE49E"
              emissiveIntensity={1.6}
            />
          </mesh>
        ))}

        {/* Glowing Red Rear Tail Lights */}
        {[-dims.w * 0.34, dims.w * 0.34].map((rx) => (
          <mesh key={rx} position={[rx, 0.21, -dims.len / 2 - 0.025]}>
            <boxGeometry args={[0.075, 0.04, 0.015]} />
            <meshStandardMaterial
              color="#FF4033"
              emissive="#E5261A"
              emissiveIntensity={1.4}
            />
          </mesh>
        ))}
      </group>

      {/* Spinning Rubber Wheels with Metallic Rims */}
      {wheelZPositions.map((wz, wi) => (
        <group
          key={wi}
          ref={(el) => {
            wheelsRef.current[wi] = el;
          }}
          position={[0, 0.085, wz]}
        >
          {[-dims.w * 0.46, dims.w * 0.46].map((wx) => (
            <group key={wx} position={[wx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.085, 0.085, 0.065, 14]} />
                <meshStandardMaterial color="#181816" roughness={0.88} />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.046, 0.046, 0.07, 10]} />
                <meshStandardMaterial color="#C8CED4" metalness={0.85} roughness={0.25} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
