"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  OrbitControls,
  RoundedBox,
  Text,
} from "@react-three/drei";
import { Suspense, useMemo, useRef } from "react";
import {
  DataTexture,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  type Group,
} from "three";
import type { OfficeEmployee } from "@/lib/domain";

const COLORS = ["#d9a878", "#8fb7a1", "#d18c83", "#a69ac8", "#d3c17f", "#86a9c9", "#c78eaf", "#9eae83"];

type SurfaceMaps = { color: DataTexture; normal: DataTexture; roughness: DataTexture };

// Deterministic multi-frequency noise, generated locally (no image assets or network calls).
function makeSurfaceMaps(seed: number, base: [number, number, number]): SurfaceMaps {
  const size = 128;
  const colorData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const heightAt = (x: number, y: number) => {
    const wave = Math.sin((x + seed * 13) * 0.19) * Math.cos((y - seed * 7) * 0.15);
    const fine = Math.sin((x * 1.73 + y * 2.11 + seed) * 0.42) * 0.22;
    const grain = Math.sin((x * 0.31 + y * 0.07 + seed * 4) * 1.8) * 0.12;
    return wave * 0.45 + fine + grain;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const h = heightAt(x, y);
      const n = Math.max(0, Math.min(255, 128 + h * 35));
      colorData[i] = Math.max(0, Math.min(255, base[0] + h * 22));
      colorData[i + 1] = Math.max(0, Math.min(255, base[1] + h * 22));
      colorData[i + 2] = Math.max(0, Math.min(255, base[2] + h * 22));
      colorData[i + 3] = 255;
      const dx = heightAt((x + 1) % size, y) - heightAt((x + size - 1) % size, y);
      const dy = heightAt(x, (y + 1) % size) - heightAt(x, (y + size - 1) % size);
      normalData[i] = Math.max(0, Math.min(255, 128 - dx * 105));
      normalData[i + 1] = Math.max(0, Math.min(255, 128 - dy * 105));
      normalData[i + 2] = n;
      normalData[i + 3] = 255;
      const rough = Math.max(0, Math.min(255, 190 + h * 24));
      roughData[i] = rough;
      roughData[i + 1] = rough;
      roughData[i + 2] = rough;
      roughData[i + 3] = 255;
    }
  }
  const texture = (data: Uint8Array, color = false) => {
    const t = new DataTexture(data, size, size, RGBAFormat);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(3, 3);
    t.colorSpace = color ? SRGBColorSpace : t.colorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { color: texture(colorData, true), normal: texture(normalData), roughness: texture(roughData) };
}

function Surface({ seed, base, color, roughness = 0.88 }: { seed: number; base: [number, number, number]; color?: string; roughness?: number }) {
  const maps = useMemo(() => makeSurfaceMaps(seed, base), [seed, base[0], base[1], base[2]]);
  return <meshStandardMaterial color={color ?? "white"} map={maps.color} normalMap={maps.normal} normalScale={[0.24, 0.24]} roughnessMap={maps.roughness} roughness={roughness} />;
}

function Person({ color, working, walking = false }: { color: string; working: boolean; walking?: boolean }) {
  const leftArm = useRef<Group | null>(null);
  const rightArm = useRef<Group | null>(null);
  const leftLeg = useRef<Group | null>(null);
  const rightLeg = useRef<Group | null>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const swing = Math.sin(t * (walking ? 8 : 10)) * (walking ? 0.42 : 0.12);
    if (leftArm.current) leftArm.current.rotation.x = walking ? swing : 0;
    if (rightArm.current) rightArm.current.rotation.x = walking ? -swing : 0;
    if (leftArm.current) leftArm.current.rotation.z = working ? -0.62 + swing : walking ? 0.12 : -0.12;
    if (rightArm.current) rightArm.current.rotation.z = working ? 0.62 - swing : walking ? -0.12 : 0.12;
    if (leftLeg.current) leftLeg.current.rotation.x = walking ? -swing : 0;
    if (rightLeg.current) rightLeg.current.rotation.x = walking ? swing : 0;
  });
  return (
    <group position={[0, 0, 0.55]}>
      <mesh position={[0, 0.43, 0]} castShadow><capsuleGeometry args={[0.17, 0.25, 5, 10]} /><meshStandardMaterial color={color} roughness={0.72} /></mesh>
      <mesh position={[0, 0.78, 0.015]} castShadow><sphereGeometry args={[0.19, 18, 14]} /><meshStandardMaterial color="#e7c5a5" roughness={0.82} /></mesh>
      <mesh position={[0, 0.89, -0.025]} castShadow><sphereGeometry args={[0.196, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48]} /><meshStandardMaterial color="#51443e" roughness={0.95} /></mesh>
      <mesh position={[-0.072, 0.79, 0.18]}><sphereGeometry args={[0.018, 8, 8]} /><meshStandardMaterial color="#443a35" /></mesh>
      <mesh position={[0.072, 0.79, 0.18]}><sphereGeometry args={[0.018, 8, 8]} /><meshStandardMaterial color="#443a35" /></mesh>
      <group ref={leftArm} position={[-0.16, 0.53, 0.08]}><mesh position={[0, -0.12, 0]} castShadow><capsuleGeometry args={[0.052, 0.2, 4, 8]} /><meshStandardMaterial color={color} /></mesh></group>
      <group ref={rightArm} position={[0.16, 0.53, 0.08]}><mesh position={[0, -0.12, 0]} castShadow><capsuleGeometry args={[0.052, 0.2, 4, 8]} /><meshStandardMaterial color={color} /></mesh></group>
      <group ref={leftLeg} position={[-0.075, 0.22, 0]}><mesh position={[0, -0.09, 0]} castShadow><capsuleGeometry args={[0.055, 0.18, 4, 8]} /><meshStandardMaterial color="#554b48" /></mesh><mesh position={[0, -0.19, 0.055]} castShadow><boxGeometry args={[0.11, 0.07, 0.18]} /><meshStandardMaterial color="#e2d9cc" /></mesh></group>
      <group ref={rightLeg} position={[0.075, 0.22, 0]}><mesh position={[0, -0.09, 0]} castShadow><capsuleGeometry args={[0.055, 0.18, 4, 8]} /><meshStandardMaterial color="#554b48" /></mesh><mesh position={[0, -0.19, 0.055]} castShadow><boxGeometry args={[0.11, 0.07, 0.18]} /><meshStandardMaterial color="#e2d9cc" /></mesh></group>
    </group>
  );
}

function Desk({ x, z, employee, selected, onSelect, index }: { x: number; z: number; employee?: OfficeEmployee; selected: boolean; onSelect: () => void; index: number }) {
  const wood = <Surface seed={4} base={[151, 121, 91]} />;
  return (
    <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <RoundedBox args={[1.3, 0.13, 0.76]} radius={0.055} smoothness={3} position={[0, 0.65, 0]} castShadow receiveShadow><meshStandardMaterial color={selected ? "#d9c5a0" : "#a88a68"} roughness={0.72} /></RoundedBox>
      {[-0.53, 0.53].flatMap((px) => [-0.27, 0.27].map((pz, i) => <mesh key={`${px}-${pz}`} position={[px, 0.31, pz]} castShadow><boxGeometry args={[0.075, 0.58, 0.075]} />{wood}</mesh>))}
      <mesh position={[0, 0.91, -0.16]} castShadow><RoundedBox args={[0.62, 0.42, 0.075]} radius={0.025} smoothness={2}><meshStandardMaterial color="#394541" roughness={0.42} /></RoundedBox></mesh>
      <mesh position={[0, 0.91, -0.115]}><boxGeometry args={[0.52, 0.31, 0.012]} /><meshStandardMaterial color={employee?.status === "working" ? "#9ec8ad" : "#65746e"} emissive={employee?.status === "working" ? "#426e57" : "#17231e"} emissiveIntensity={0.4} /></mesh>
      <mesh position={[0, 0.735, 0.19]} castShadow><boxGeometry args={[0.36, 0.025, 0.16]} /><meshStandardMaterial color="#4a4945" roughness={0.55} /></mesh>
      {employee?.status === "working" && <Person color={COLORS[(employee.desk_number - 1) % COLORS.length]} working />}
      <Text position={[0, 0.03, -0.58]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.11} color="#e2d3bb">{employee?.name ?? `Desk ${index}`}</Text>
    </group>
  );
}

function IdleWanderer({ employee, startIndex }: { employee: OfficeEmployee; startIndex: number }) {
  const actor = useRef<Group | null>(null);
  const route = [[0, -3.75], [1.25, -2.45], [1.15, -0.65], [1.25, 1.35], [0.25, 3.55], [-1.2, 2.35], [-1.15, 0.25], [-1.25, -1.8]] as const;
  useFrame(({ clock }) => {
    if (!actor.current) return;
    const phase = (clock.elapsedTime * 0.13 + startIndex * 1.13) % route.length;
    const segment = Math.floor(phase);
    const raw = phase - segment;
    const moving = raw < 0.78;
    const t = moving ? raw / 0.78 : 1;
    const eased = t * t * (3 - 2 * t);
    const from = route[segment];
    const to = route[(segment + 1) % route.length];
    const dx = to[0] - from[0];
    const dz = to[1] - from[1];
    actor.current.position.set(from[0] + dx * eased, moving ? Math.abs(Math.sin(clock.elapsedTime * 7 + startIndex)) * 0.035 : 0, from[1] + dz * eased);
    if (moving) actor.current.rotation.y = Math.atan2(dx, dz);
  });
  return <group ref={actor}><Person color={COLORS[(employee.desk_number - 1) % COLORS.length]} working={false} walking /></group>;
}

function Plant({ x, z }: { x: number; z: number }) {
  return <group position={[x, 0, z]}><mesh position={[0, 0.16, 0]} castShadow><cylinderGeometry args={[0.17, 0.13, 0.3, 12]} /><meshStandardMaterial color="#a8795d" roughness={0.9} /></mesh>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[Math.sin(i * 1.2) * 0.11, 0.49 + (i % 2) * 0.04, Math.cos(i * 1.2) * 0.11]} rotation={[0.12, i * 0.8, Math.sin(i) * 0.22]} castShadow><coneGeometry args={[0.105, 0.42, 7]} /><meshStandardMaterial color={i % 2 ? "#658b6d" : "#789b76"} roughness={0.88} /></mesh>)}</group>;
}

function Room({ employees, selectedId, onSelect }: { employees: OfficeEmployee[]; selectedId: string | null; onSelect: (e: OfficeEmployee) => void }) {
  const map = useMemo(() => new Map(employees.map((e) => [e.desk_number, e])), [employees]);
  const idleEmployees = useMemo(() => [...new Map(employees.filter((e) => e.status === "idle").map((e) => [e.id, e])).values()], [employees]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow><planeGeometry args={[13, 10]} /><Surface seed={9} base={[188, 178, 161]} /></mesh>
      <mesh position={[0, 1.2, -4.95]} receiveShadow><boxGeometry args={[13, 2.5, 0.14]} /><Surface seed={12} base={[87, 103, 94]} /></mesh>
      <mesh position={[-6.4, 1.2, 0]} receiveShadow><boxGeometry args={[0.14, 2.5, 10]} /><Surface seed={12} base={[87, 103, 94]} /></mesh>
      <mesh position={[6.4, 1.2, 0]} receiveShadow><boxGeometry args={[0.14, 2.5, 10]} /><Surface seed={12} base={[87, 103, 94]} /></mesh>
      {Array.from({ length: 4 }, (_, i) => { const e = map.get(i + 1); return <Desk key={i} x={-2.35} z={-3.3 + i * 2.05} index={i + 1} employee={e} selected={e?.id === selectedId} onSelect={() => e && onSelect(e)} />; })}
      {Array.from({ length: 4 }, (_, i) => { const e = map.get(i + 5); return <Desk key={i + 4} x={2.35} z={-3.3 + i * 2.05} index={i + 5} employee={e} selected={e?.id === selectedId} onSelect={() => e && onSelect(e)} />; })}
      <Plant x={-5.5} z={-4.1} /><Plant x={5.5} z={-4.1} /><Plant x={-5.5} z={4.1} /><Plant x={5.5} z={4.1} />
      <Text position={[0, 0.02, 4.45]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.18} color="#71634f">THE COMMON ROOM</Text>
      {/* Each employee is rendered exactly once: Working at their desk, Idle as a wanderer, Offline not in the scene. */}
      {idleEmployees.map((e, i) => <IdleWanderer key={e.id} employee={e} startIndex={i + e.desk_number} />)}
    </group>
  );
}

export default function OfficeScene({ employees, selectedId, onSelect, resetKey }: { employees: OfficeEmployee[]; selectedId: string | null; onSelect: (e: OfficeEmployee) => void; resetKey: number }) {
  return (
    <Canvas key={resetKey} shadows dpr={[1, 1.35]} camera={{ position: [9, 10, 11], fov: 38 }}>
      <color attach="background" args={["#202724"]} />
      <ambientLight intensity={0.78} />
      <hemisphereLight args={["#dce8e1", "#62594f", 0.8]} />
      <directionalLight position={[5, 9, 4]} intensity={1.9} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-far={30} shadow-bias={-0.00015} />
      <Suspense fallback={null}>
        <Room employees={employees} selectedId={selectedId} onSelect={onSelect} />
        <Environment preset="city" />
        <ContactShadows position={[0, -0.105, 0]} opacity={0.3} scale={14} blur={2.6} far={4} resolution={512} />
      </Suspense>
      <OrbitControls makeDefault target={[0, 0.2, 0]} minDistance={8} maxDistance={19} minPolarAngle={0.3} maxPolarAngle={1.25} enablePan enableZoom enableRotate={false} />
    </Canvas>
  );
}
