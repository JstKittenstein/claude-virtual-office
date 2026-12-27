"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  OrbitControls,
  RoundedBox,
  Text,
} from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import type { OfficeEmployee } from "@/lib/domain";

const COLORS = ["#d9a878", "#8fb7a1", "#d18c83", "#a69ac8", "#d3c17f", "#86a9c9", "#c78eaf", "#9eae83"];

// Smooth, solid-color materials: no tiled procedural textures or high-contrast noise.
function Surface({ base, color, roughness = 0.88 }: { seed?: number; base: [number, number, number]; color?: string; roughness?: number }) {
  const solidColor = `rgb(${base[0]}, ${base[1]}, ${base[2]})`;
  return <meshStandardMaterial color={color ?? solidColor} roughness={roughness} metalness={0.02} />;
}

type IdleActivity = "walk" | "nap" | "coffee" | "water" | "phone" | "read";

function Person({ color, working, walking = false, activity }: { color: string; working: boolean; walking?: boolean; activity?: IdleActivity }) {
  const body = useRef<Group | null>(null);
  const leftArm = useRef<Group | null>(null);
  const rightArm = useRef<Group | null>(null);
  const leftLeg = useRef<Group | null>(null);
  const rightLeg = useRef<Group | null>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const phase = t + (activity === "nap" ? 0.7 : activity === "coffee" ? 1.4 : activity === "water" ? 2.1 : activity === "phone" ? 2.8 : 3.5);
    const gait = Math.sin(t * 8) * 0.48;
    const breathe = Math.sin(phase * (activity === "nap" ? 1.25 : 2.1)) * (activity === "nap" ? 0.018 : 0.012);
    if (body.current) {
      body.current.position.y = breathe + (walking ? Math.abs(Math.sin(t * 8)) * 0.035 : 0);
      body.current.rotation.y = working ? Math.PI : 0;
      body.current.rotation.z = activity === "phone" ? Math.sin(t * 1.1) * 0.035 :
        activity === "read" ? Math.sin(t * 0.8) * 0.025 :
        activity === "nap" ? Math.sin(t * 1.25) * 0.018 : 0;
    }

    let leftX = walking ? gait : Math.sin(phase * 2) * 0.025;
    let rightX = walking ? -gait : Math.sin(phase * 2 + 0.5) * 0.025;
    let leftZ = working ? -0.62 + gait : walking ? 0.12 : -0.12;
    let rightZ = working ? 0.62 - gait : walking ? -0.12 : 0.12;

    if (!working && activity === "coffee") {
      rightZ = -0.88 + Math.sin(t * 1.7) * 0.09;
      rightX = -0.25 + Math.sin(t * 1.7) * 0.045;
    } else if (!working && activity === "phone") {
      leftZ = -0.42 + Math.sin(t * 1.8) * 0.025;
      rightZ = 0.42 + Math.sin(t * 1.8 + 0.4) * 0.025;
      leftX = -0.52;
      rightX = -0.52;
    } else if (!working && activity === "water") {
      rightZ = -0.76 + Math.sin(t * 2.4) * 0.12;
      rightX = -0.3 + Math.sin(t * 2.4) * 0.06;
    } else if (!working && activity === "read") {
      leftZ = -0.34;
      rightZ = 0.34;
      leftX = -0.3;
      rightX = -0.3;
    } else if (!working && activity === "nap") {
      leftZ = -0.3;
      rightZ = 0.3;
    }

    if (leftArm.current) { leftArm.current.rotation.x = leftX; leftArm.current.rotation.z = leftZ; }
    if (rightArm.current) { rightArm.current.rotation.x = rightX; rightArm.current.rotation.z = rightZ; }
    if (leftLeg.current) leftLeg.current.rotation.x = walking ? -gait : 0;
    if (rightLeg.current) rightLeg.current.rotation.x = walking ? gait : 0;
  });

  return (
    <group ref={body} position={[0, 0, 0.55]}>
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
      <RoundedBox args={[1.3, 0.13, 0.76]} radius={0.055} smoothness={3} position={[0, 0.65, 0]} castShadow receiveShadow><meshStandardMaterial color={selected ? "#e7c99a" : "#c39769"} roughness={0.72} /></RoundedBox>
      {[-0.53, 0.53].flatMap((px) => [-0.27, 0.27].map((pz, i) => <mesh key={`${px}-${pz}`} position={[px, 0.31, pz]} castShadow><boxGeometry args={[0.075, 0.58, 0.075]} />{wood}</mesh>))}
      <mesh position={[0, 0.91, -0.16]} castShadow><RoundedBox args={[0.62, 0.42, 0.075]} radius={0.025} smoothness={2}><meshStandardMaterial color="#394541" roughness={0.42} /></RoundedBox></mesh>
      <mesh position={[0, 0.91, -0.115]}><boxGeometry args={[0.52, 0.31, 0.012]} /><meshStandardMaterial color={employee?.status === "working" ? "#a9d8b8" : "#7caaa0"} emissive={employee?.status === "working" ? "#426e57" : "#17231e"} emissiveIntensity={0.4} /></mesh>
      <mesh position={[0, 0.735, 0.19]} castShadow><boxGeometry args={[0.36, 0.025, 0.16]} /><meshStandardMaterial color="#4a4945" roughness={0.55} /></mesh>
      <group position={[0, 0, 0.68]}>
        <mesh position={[0, 0.48, 0]} castShadow><boxGeometry args={[0.48, 0.08, 0.44]} /><meshStandardMaterial color="#52615b" roughness={0.82} /></mesh>
        <mesh position={[0, 0.78, -0.18]} castShadow><boxGeometry args={[0.48, 0.52, 0.08]} /><meshStandardMaterial color="#52615b" roughness={0.82} /></mesh>
        <mesh position={[0, 0.23, 0]}><cylinderGeometry args={[0.045, 0.045, 0.42, 8]} /><meshStandardMaterial color="#555b57" metalness={0.25} /></mesh>
        <mesh position={[0, 0.035, 0]}><cylinderGeometry args={[0.24, 0.24, 0.045, 12]} /><meshStandardMaterial color="#555b57" metalness={0.25} /></mesh>
      </group>
      {employee?.status === "working" && <Person color={COLORS[(employee.desk_number - 1) % COLORS.length]} working />}
      <Text position={[0, 0.03, -0.58]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.11} color="#e2d3bb">{employee?.name ?? `Desk ${index}`}</Text>
    </group>
  );
}


function IdleWanderer({ employee, startIndex }: { employee: OfficeEmployee; startIndex: number }) {
  const actor = useRef<Group | null>(null);
  const [activity, setActivity] = useState<IdleActivity>("walk");
  const [destination, setDestination] = useState<[number, number, number, number]>([-3.8, 0, 0.8, Math.PI / 2]);
  const color = COLORS[(employee.desk_number - 1) % COLORS.length];

  const destinations: Record<Exclude<IdleActivity, "walk">, [number, number, number, number]> = {
    coffee: [4.55 + (startIndex % 3) * 0.16, 0, -0.85 + (startIndex % 2) * 0.24, Math.PI / 2],
    water: [4.55 + (startIndex % 2) * 0.22, 0, 3.35 - (startIndex % 3) * 0.18, Math.PI / 4],
    phone: [-4.35 + (startIndex % 2) * 0.2, 0, -2.35 + (startIndex % 3) * 0.16, -Math.PI / 4],
    read: [-4.65 + (startIndex % 2) * 0.2, 0, 2.8 - (startIndex % 3) * 0.15, Math.PI / 2],
    nap: [-5.12, 0.49, 1.45, Math.PI / 2],
  };
  const walkPoints: [number, number, number, number][] = [
    [-4.35, 0, -3.1, 0], [-3.8, 0, 0.8, Math.PI / 2], [-2.9, 0, 3.55, Math.PI / 2],
    [0, 0, 3.8, Math.PI / 2], [3.8, 0, 2.9, Math.PI], [4.2, 0, -2.8, -Math.PI / 2],
    [1.4, 0, -3.85, -Math.PI / 2], [-1.8, 0, -3.8, Math.PI],
  ];

  // Each employee has an independent activity cycle. They walk to a destination
  // first; only after the transition delay does the matching prop/pose appear.
  useEffect(() => {
    let activityTimer: ReturnType<typeof setTimeout>;
    let arrivalTimer: ReturnType<typeof setTimeout>;
    let alive = true;
    let previous: IdleActivity = "walk";
    const chooseNext = () => {
      if (!alive) return;
      const options: IdleActivity[] = ["walk", "coffee", "water", "phone", "read", "nap"];
      const available = options.filter((item) => item !== previous);
      const next = available[Math.floor(Math.random() * available.length)];
      previous = next;
      setActivity("walk");
      if (next === "walk") {
        setDestination(walkPoints[Math.floor(Math.random() * walkPoints.length)]);
        activityTimer = setTimeout(chooseNext, 5000 + Math.random() * 4000);
      } else {
        setDestination(destinations[next]);
        arrivalTimer = setTimeout(() => {
          if (!alive) return;
          setActivity(next);
          activityTimer = setTimeout(chooseNext, 6500 + Math.random() * 6500);
        }, 4200);
      }
    };
    setDestination(walkPoints[(startIndex * 3) % walkPoints.length]);
    activityTimer = setTimeout(chooseNext, 1800 + (startIndex % 4) * 700);
    return () => {
      alive = false;
      clearTimeout(activityTimer);
      clearTimeout(arrivalTimer);
    };
  // startIndex and employee identity are stable for the lifetime of this employee scene.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee.id]);

  useFrame((state, delta) => {
    if (!actor.current) return;
    const target = destination;
    const current = actor.current.position;
    const dx = target[0] - current.x;
    const dz = target[2] - current.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.045) {
      const step = Math.min(1, delta * 1.25);
      current.x += dx * step;
      current.z += dz * step;
      current.y += (target[1] - current.y) * step;
      actor.current.rotation.y = Math.atan2(dx, dz);
    } else {
      current.set(target[0], target[1], target[2]);
      const angleDelta = Math.atan2(Math.sin(target[3] - actor.current.rotation.y), Math.cos(target[3] - actor.current.rotation.y));
      actor.current.rotation.y += angleDelta * Math.min(1, delta * 3);
    }
  });

  const moving = activity === "walk" || (actor.current
    ? Math.hypot(destination[0] - actor.current.position.x, destination[2] - actor.current.position.z) > 0.08
    : true);

  return (
    <group ref={actor}>
      {activity === "nap" ? (
        <group position={[0, 0, 0]} rotation={[0, Math.PI / 2, Math.PI / 2]}>
          <Person color={color} working={false} activity="nap" />
          <mesh position={[0.12, 0.28, 0.12]} rotation={[0, 0, Math.PI / 2]}><boxGeometry args={[0.34, 0.18, 0.12]} /><meshStandardMaterial color="#f0d9b5" roughness={0.95} /></mesh>
          <Text position={[0.28, 0.48, 0.25]} fontSize={0.13} color="#d6c6a8">Zzz</Text>
        </group>
      ) : (
        <>
          <Person color={color} working={false} walking={moving} activity={activity} />
          {activity === "coffee" && (
            <group position={[0.27, 0.66, 0.72]}>
              <mesh castShadow><cylinderGeometry args={[0.075, 0.06, 0.14, 12]} /><meshStandardMaterial color="#f4e8d4" roughness={0.5} /></mesh>
              <mesh position={[0, 0.075, 0]}><cylinderGeometry args={[0.057, 0.057, 0.012, 12]} /><meshStandardMaterial color="#684832" /></mesh>
              <mesh position={[0.085, 0, 0]}><torusGeometry args={[0.035, 0.012, 6, 10]} /><meshStandardMaterial color="#f4e8d4" roughness={0.5} /></mesh>
            </group>
          )}
          {activity === "water" && (
            <group position={[0.28, 0.48, 0.62]} rotation={[0, 0, -0.35]}>
              <mesh castShadow><cylinderGeometry args={[0.09, 0.12, 0.2, 10]} /><meshStandardMaterial color="#79a9c2" roughness={0.55} /></mesh>
              <mesh position={[0.12, 0.05, 0]} rotation={[0, 0, -0.8]}><cylinderGeometry args={[0.025, 0.025, 0.22, 8]} /><meshStandardMaterial color="#79a9c2" /></mesh>
              <mesh position={[-0.12, 0.02, 0]}><torusGeometry args={[0.07, 0.018, 6, 10]} /><meshStandardMaterial color="#79a9c2" /></mesh>
            </group>
          )}
          {activity === "phone" && <mesh position={[0.2, 0.77, 0.78]} rotation={[0.18, 0, -0.18]}><boxGeometry args={[0.12, 0.2, 0.025]} /><meshStandardMaterial color="#344c59" metalness={0.25} roughness={0.35} /></mesh>}
          {activity === "read" && (
            <group position={[0, 0.62, 0.78]} rotation={[0.12, 0, 0]}>
              <mesh castShadow><boxGeometry args={[0.3, 0.22, 0.035]} /><meshStandardMaterial color="#e5b66f" roughness={0.9} /></mesh>
              <mesh position={[0, 0, 0.022]}><boxGeometry args={[0.012, 0.2, 0.006]} /><meshStandardMaterial color="#8f6345" /></mesh>
            </group>
          )}
        </>
      )}
    </group>
  );
}

function Plant({ x, z }: { x: number; z: number }) {
  return <group position={[x, 0, z]}><mesh position={[0, 0.16, 0]} castShadow><cylinderGeometry args={[0.17, 0.13, 0.3, 12]} /><meshStandardMaterial color="#a8795d" roughness={0.9} /></mesh>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[Math.sin(i * 1.2) * 0.11, 0.49 + (i % 2) * 0.04, Math.cos(i * 1.2) * 0.11]} rotation={[0.12, i * 0.8, Math.sin(i) * 0.22]} castShadow><coneGeometry args={[0.105, 0.42, 7]} /><meshStandardMaterial color={i % 2 ? "#658b6d" : "#789b76"} roughness={0.88} /></mesh>)}</group>;
}


function LoungeSofa() {
  return (
    <group position={[-5.15, 0, 1.45]} rotation={[0, Math.PI / 2, 0]}>
      <RoundedBox args={[1.65, 0.28, 0.72]} radius={0.12} smoothness={4} position={[0, 0.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#3f8b83" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[1.65, 0.78, 0.2]} radius={0.1} smoothness={4} position={[0, 0.72, -0.28]} castShadow>
        <meshStandardMaterial color="#34766f" roughness={0.92} />
      </RoundedBox>
      {[-0.68, 0.68].map((x) => (
        <RoundedBox key={x} args={[0.22, 0.58, 0.72]} radius={0.09} smoothness={4} position={[x, 0.57, 0]} castShadow>
          <meshStandardMaterial color="#34766f" roughness={0.92} />
        </RoundedBox>
      ))}
      {[-0.42, 0.42].map((x, i) => (
        <RoundedBox key={x} args={[0.42, 0.12, 0.34]} radius={0.06} smoothness={3} position={[x, 0.57, 0.04]} rotation={[0, 0, i ? -0.08 : 0.08]}>
          <meshStandardMaterial color={i ? "#e6ad75" : "#e9c58f"} roughness={0.95} />
        </RoundedBox>
      ))}
      {[-0.58, 0.58].map((x) => <mesh key={x} position={[x, 0.14, 0]} castShadow><cylinderGeometry args={[0.045, 0.045, 0.25, 8]} /><meshStandardMaterial color="#795b43" /></mesh>)}
    </group>
  );
}

function Sideboard() {
  return (
    <group position={[5.55, 0, -0.75]} rotation={[0, -Math.PI / 2, 0]}>
      <RoundedBox args={[1.35, 0.72, 0.48]} radius={0.055} smoothness={3} position={[0, 0.4, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#c58b58" roughness={0.82} />
      </RoundedBox>
      {[-0.42, 0, 0.42].map((x, i) => (
        <mesh key={x} position={[x, 0.42, 0.247]}>
          <boxGeometry args={[0.34, 0.48, 0.018]} />
          <meshStandardMaterial color={i === 1 ? "#4f8278" : "#e4c69b"} roughness={0.78} />
        </mesh>
      ))}
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[0.5, 0.08, 0.34]} />
        <meshStandardMaterial color="#5d8e78" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.12, 12, 10]} />
        <meshStandardMaterial color="#e7a36f" roughness={0.75} />
      </mesh>
    </group>
  );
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
      <LoungeSofa />
      <Sideboard />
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
      <ambientLight intensity={0.86} color="#f8eddf" />
      <hemisphereLight args={["#f4e7d1", "#718b78", 0.9]} />
      <directionalLight position={[5, 9, 4]} intensity={1.65} color="#fff0d8" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-far={30} shadow-bias={-0.00015} />
      <Suspense fallback={null}>
        <Room employees={employees} selectedId={selectedId} onSelect={onSelect} />
        <Environment preset="city" />
        <ContactShadows position={[0, -0.105, 0]} opacity={0.3} scale={14} blur={2.6} far={4} resolution={512} />
      </Suspense>
      <OrbitControls makeDefault target={[0, 0.2, 0]} minDistance={8} maxDistance={19} minPolarAngle={0.3} maxPolarAngle={1.25} enablePan enableZoom enableRotate={false} />
    </Canvas>
  );
}
