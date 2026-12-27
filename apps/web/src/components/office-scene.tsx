"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls, RoundedBox, Text } from "@react-three/drei";
import { Suspense, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import type { OfficeEmployee } from "@/lib/domain";

const COLORS = ["#d9a878", "#8fb7a1", "#d18c83", "#a69ac8", "#d3c17f", "#86a9c9", "#c78eaf", "#9eae83"];
function Surface({ base, color, roughness = 0.88 }: { seed?: number; base: [number, number, number]; color?: string; roughness?: number }) {
  const solidColor = `rgb(${base[0]}, ${base[1]}, ${base[2]})`;
  return <meshStandardMaterial color={color ?? solidColor} roughness={roughness} metalness={0.02} />;
}
type IdleActivity = "walk" | "nap" | "coffee" | "water" | "phone" | "read";
type Pose = [number, number, number, number];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const angle = (a: number, b: number) => Math.atan2(Math.sin(b-a), Math.cos(b-a));
function seedFor(id: string) {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  return n >>> 0;
}
function rng(seed: number) {
  let n = seed;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}
function Person({ color, working, walking = false, activity, seed = 1 }: { color: string; working: boolean; walking?: boolean; activity?: IdleActivity; seed?: number }) {
  const body = useRef<Group | null>(null);
  const leftArm = useRef<Group | null>(null);
  const rightArm = useRef<Group | null>(null);
  const leftLeg = useRef<Group | null>(null);
  const rightLeg = useRef<Group | null>(null);
  const time = useRef(0);
  const props = useRef<Group | null>(null);
  const random = useMemo(() => rng(seed), [seed]);
  const variation = useMemo(() => ({ phase: random()*Math.PI*2, rate: 0.88+random()*0.24, arm: random()*Math.PI*2, head: random()*Math.PI*2 }), [random]);
  const head = useRef<Group | null>(null);
  useFrame((_, delta) => {
    time.current += delta;
    const t = time.current * variation.rate + variation.phase;
    const gait = Math.sin(t * 6.5) * 0.38;
    const wave = Math.sin(t * 1.7 + variation.arm);
    const breathe = Math.sin(t * (activity === "nap" ? 1.25 : 2.1)) * 0.012;
    if (body.current) {
      body.current.position.y = (working ? 0.28 : 0) + breathe + (walking ? Math.abs(Math.sin(t*6.5))*0.025 : 0);
      body.current.rotation.y = working ? Math.PI : 0;
      body.current.rotation.z = Math.sin(t*0.9)* (activity === "nap" ? 0.01 : 0.018);
    }
    if (head.current) {
      head.current.rotation.x = (activity === "read" || activity === "phone" ? 0.2 : 0) + Math.sin(t*0.8+variation.head)*0.035;
      head.current.rotation.y = Math.sin(t*0.65+variation.head)*0.045;
    }
    let lx = working ? -0.9 + wave*0.06 : walking ? gait : Math.sin(t*1.8)*0.025;
    let rx = working ? -0.9 - wave*0.06 : walking ? -gait : Math.sin(t*1.8+0.5)*0.025;
    let lz = working ? -0.62 + wave*0.035 : walking ? -0.1 : -0.12;
    let rz = working ? 0.62 - wave*0.035 : walking ? 0.1 : 0.12;
    if (!working && activity === "coffee") { rz = 0.48 + wave*0.07; rx = -0.85 + wave*0.1; }
    if (!working && activity === "water") { rz = 0.38 + wave*0.07; rx = -0.8 + wave*0.12; }
    if (!working && (activity === "phone" || activity === "read")) { lz = 0.24; rz = -0.24; lx = -0.85; rx = -0.85; }
    if (!working && activity === "nap") { lz = -0.2; rz = 0.2; }
    if (leftArm.current) { leftArm.current.rotation.x = lx; leftArm.current.rotation.z = lz; }
    if (rightArm.current) { rightArm.current.rotation.x = rx; rightArm.current.rotation.z = rz; }
    if (leftLeg.current) leftLeg.current.rotation.x = walking ? -gait : working ? -0.9 : 0;
    if (rightLeg.current) rightLeg.current.rotation.x = walking ? gait : working ? -0.9 : 0;
    if (props.current && leftArm.current && rightArm.current) {
      const a = leftArm.current.rotation;
      const b = rightArm.current.rotation;
      // Endpoints in body-local space; props follow the hands rather than world coordinates.
      const hand = (side: number, x: number, z: number) => [side*0.16 + 0.24*Math.sin(z), 0.53-0.24*Math.cos(x)*Math.cos(z), 0.08-0.24*Math.sin(x)*Math.cos(z)];
      const l = hand(-1,a.x,a.z), r = hand(1,b.x,b.z);
      if (activity === "coffee" || activity === "water") props.current.position.set(r[0],r[1],r[2]);
      else props.current.position.set((l[0]+r[0])/2,(l[1]+r[1])/2,(l[2]+r[2])/2);
    }
  });
  return <group ref={body} position={[0, working ? 0.28 : 0, 0]}>
    <mesh position={[0,0.43,0]} castShadow><capsuleGeometry args={[0.17,0.25,5,10]} /><meshStandardMaterial color={color} roughness={0.72} /></mesh>
    <group ref={head} position={[0,0.78,0.015]}>
      <mesh castShadow><sphereGeometry args={[0.19,18,14]} /><meshStandardMaterial color="#e7c5a5" roughness={0.82} /></mesh>
      <mesh position={[0,0.11,-0.04]} castShadow><sphereGeometry args={[0.196,18,10,0,Math.PI*2,0,Math.PI*0.48]} /><meshStandardMaterial color="#51443e" roughness={0.95} /></mesh>
      {[-0.072,0.072].map(x => <mesh key={x} position={[x,0.01,0.165]}><sphereGeometry args={[0.018,8,8]} /><meshStandardMaterial color="#443a35" /></mesh>)}
    </group>
    {([-1,1] as const).map(side => <group key={side} ref={side < 0 ? leftArm : rightArm} position={[side*0.16,0.53,0.08]}><mesh position={[0,-0.12,0]} castShadow><capsuleGeometry args={[0.052,0.2,4,8]} /><meshStandardMaterial color={color} /></mesh></group>)}
    {([-1,1] as const).map(side => <group key={side} ref={side < 0 ? leftLeg : rightLeg} position={[side*0.075,0.22,0]}><mesh position={[0,-0.09,0]} castShadow><capsuleGeometry args={[0.055,0.18,4,8]} /><meshStandardMaterial color="#554b48" /></mesh><mesh position={[0,-0.19,0.055]} castShadow><boxGeometry args={[0.11,0.07,0.18]} /><meshStandardMaterial color="#e2d9cc" /></mesh></group>)}
    {!working && activity && activity !== "walk" && activity !== "nap" && <group ref={props}>
      {activity === "coffee" && <><mesh><cylinderGeometry args={[0.075,0.06,0.14,12]} /><meshStandardMaterial color="#f4e8d4" /></mesh><mesh position={[0,0.075,0]}><cylinderGeometry args={[0.057,0.057,0.012,12]} /><meshStandardMaterial color="#684832" /></mesh><mesh position={[0.085,0,0]}><torusGeometry args={[0.035,0.012,6,10]} /><meshStandardMaterial color="#f4e8d4" /></mesh></>}
      {activity === "water" && <><mesh rotation={[0,0,-0.35]}><cylinderGeometry args={[0.09,0.12,0.2,10]} /><meshStandardMaterial color="#79a9c2" /></mesh><mesh position={[0.12,0.05,0]} rotation={[0,0,-0.8]}><cylinderGeometry args={[0.025,0.025,0.22,8]} /><meshStandardMaterial color="#79a9c2" /></mesh></>}
      {activity === "phone" && <mesh rotation={[0.18,0,0]}><boxGeometry args={[0.12,0.2,0.025]} /><meshStandardMaterial color="#344c59" /></mesh>}
      {activity === "read" && <><mesh rotation={[0.12,0,0]}><boxGeometry args={[0.3,0.22,0.035]} /><meshStandardMaterial color="#e5b66f" /></mesh><mesh position={[0,0,0.022]}><boxGeometry args={[0.012,0.2,0.006]} /><meshStandardMaterial color="#8f6345" /></mesh></>}
    </group>}
  </group>;
}
function Desk({ x, z, employee, selected, onSelect, index }: { x: number; z: number; employee?: OfficeEmployee; selected: boolean; onSelect: () => void; index: number }) {
  const wood = <Surface seed={4} base={[151, 121, 91]} />;
  return <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
    <RoundedBox args={[1.3, 0.13, 0.76]} radius={0.055} smoothness={3} position={[0, 0.65, 0]} castShadow receiveShadow><meshStandardMaterial color={selected ? "#e7c99a" : "#c39769"} roughness={0.72} /></RoundedBox>
    {[-0.53, 0.53].flatMap(px => [-0.27, 0.27].map(pz => <mesh key={`${px}-${pz}`} position={[px, 0.31, pz]} castShadow><boxGeometry args={[0.075, 0.58, 0.075]} />{wood}</mesh>))}
    <mesh position={[0, 0.91, -0.16]} castShadow><RoundedBox args={[0.62, 0.42, 0.075]} radius={0.025} smoothness={2}><meshStandardMaterial color="#394541" roughness={0.42} /></RoundedBox></mesh>
    <mesh position={[0, 0.91, -0.115]}><boxGeometry args={[0.52, 0.31, 0.012]} /><meshStandardMaterial color={employee?.status === "working" ? "#a9d8b8" : "#7caaa0"} emissive={employee?.status === "working" ? "#426e57" : "#17231e"} emissiveIntensity={0.4} /></mesh>
    <mesh position={[0, 0.735, 0.19]} castShadow><boxGeometry args={[0.36, 0.025, 0.16]} /><meshStandardMaterial color="#4a4945" roughness={0.55} /></mesh>
    <group position={[0, 0, 0.68]}>
      <mesh position={[0, 0.48, 0]} castShadow><boxGeometry args={[0.48, 0.08, 0.44]} /><meshStandardMaterial color="#52615b" roughness={0.82} /></mesh>
      <mesh position={[0, 0.78, 0.18]} castShadow><boxGeometry args={[0.48, 0.52, 0.08]} /><meshStandardMaterial color="#52615b" roughness={0.82} /></mesh>
      <mesh position={[0, 0.23, 0]}><cylinderGeometry args={[0.045, 0.045, 0.42, 8]} /><meshStandardMaterial color="#555b57" metalness={0.25} /></mesh>
      <mesh position={[0, 0.035, 0]}><cylinderGeometry args={[0.24, 0.24, 0.045, 12]} /><meshStandardMaterial color="#555b57" metalness={0.25} /></mesh>
    </group>
    {employee?.status === "working" && <group position={[0, 0, 0.63]}><Person color={COLORS[(employee.desk_number - 1) % COLORS.length]} working seed={seedFor(employee.id)} /></group>}
    <Text position={[0, 0.03, -0.58]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.11} color="#e2d3bb">{employee?.name ?? `Desk ${index}`}</Text>
  </group>;
}
function IdleWanderer({ employee }: { employee: OfficeEmployee }) {
  const actor = useRef<Group | null>(null);
  const [activity, setActivity] = useState<IdleActivity>("walk");
  const [walking, setWalking] = useState(false);
  const seed = useMemo(() => seedFor(employee.id), [employee.id]);
  const random = useMemo(() => rng(seed), [seed]);
  const state = useMemo(() => ({ target: [-4.1,0,-2.8,0] as Pose, next: "walk" as IdleActivity, mode: "wait" as "wait" | "move" | "active", remaining: 0.8 + random()*10, speed: 0.6+random()*0.2, initialized: false, route: [] as Pose[], previous: "walk" as IdleActivity }), [random]);
  const destinations: Record<Exclude<IdleActivity, "walk">, Pose> = {
    coffee: [4.65,0,-0.75,Math.PI/2], water: [5.03,0,3.85,1.08],
    phone: [-4.3,0,-2.35,-Math.PI/4], read: [-4.3,0,2.8,-Math.PI/2],
    nap: [-5.15,0,1.45,Math.PI/2],
  };
  const points: Pose[] = [[-4.2,0,-3.2,0],[-4.1,0,0,0],[0,0,4.1,0],[4.3,0,2.7,0],[4.3,0,-3.2,0],[0,0,-4.1,0]];
  useFrame((_, delta) => {
    const g = actor.current;
    if (!g) return;
    const s = state;
    if (!s.initialized) { const p = points[Math.floor(random()*points.length)]; g.position.set(p[0],0,p[2]); g.rotation.y = p[3]; s.initialized = true; }
    const dt = Math.min(delta, 0.25);
    if (s.mode === "move") {
      const dx = s.target[0]-g.position.x, dz = s.target[2]-g.position.z;
      const d = Math.hypot(dx,dz);
      if (d > 0.001) {
        const desired = Math.atan2(dx,dz);
        const turn = angle(g.rotation.y,desired);
        g.rotation.y += Math.max(-dt*2.8,Math.min(dt*2.8,turn));
        if (Math.abs(turn) > 0.35) return;
        const step = Math.min(d,s.speed*dt);
        g.position.x += dx/d*step; g.position.z += dz/d*step;
        if (step < d) return;
      }
      if (s.route.length) { s.target = s.route.shift()!; return; }
      const turn = angle(g.rotation.y,s.target[3]);
      g.rotation.y += Math.max(-dt*2.8,Math.min(dt*2.8,turn));
      if (Math.abs(turn) > dt*2.8) return;
      s.mode = "active"; s.remaining = 5 + random()*12; setWalking(false); setActivity(s.next); return;
    }
    s.remaining -= dt;
    if (s.remaining > 0) return;
    if (s.mode === "active") { s.mode = "wait"; s.remaining = 1.5+random()*7; setActivity("walk"); return; }
    const options: IdleActivity[] = ["walk","coffee","water","phone","read","nap"];
    const available = options.filter(a => a !== s.previous && (a !== "nap" || employee.desk_number % 2 === 0));
    const next = available[Math.floor(random()*available.length)];
    s.previous = next; s.next = next;
    const goal = next === "walk" ? points[Math.floor(random()*points.length)] : destinations[next];
    // Cross the desk rows through the open front aisle, not through furniture.
    const zone = (x: number) => x < -3.2 ? -1 : x > 3.2 ? 1 : 0;
    const from = zone(g.position.x), to = zone(goal[0]);
    s.route = from !== to ? [[g.position.x,0,4.15,0],[goal[0],0,4.15,0],goal] : [goal];
    s.target = s.route.shift()!;
    s.mode = "move"; setWalking(true); setActivity("walk");
  });
  const color = COLORS[(employee.desk_number - 1) % COLORS.length];
  return <group ref={actor}>
    {activity === "nap" ? <group position={[-0.4,0.67,0.04]} rotation={[0,0,-Math.PI/2]}><Person color={color} working={false} activity="nap" seed={seed} /></group> : <Person color={color} working={false} walking={walking} activity={activity} seed={seed} />}
  </group>;
}
function Plant({ x, z }: { x: number; z: number }) {
  return <group position={[x, 0, z]}><mesh position={[0, 0.16, 0]} castShadow><cylinderGeometry args={[0.17, 0.13, 0.3, 12]} /><meshStandardMaterial color="#a8795d" roughness={0.9} /></mesh>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[Math.sin(i * 1.2) * 0.11, 0.49 + (i % 2) * 0.04, Math.cos(i * 1.2) * 0.11]} rotation={[0.12, i * 0.8, Math.sin(i) * 0.22]} castShadow><coneGeometry args={[0.105, 0.42, 7]} /><meshStandardMaterial color={i % 2 ? "#658b6d" : "#789b76"} roughness={0.88} /></mesh>)}</group>;
}
function LoungeSofa() {
  return <group position={[-5.15, 0, 1.45]} rotation={[0, Math.PI / 2, 0]}>
    <RoundedBox args={[1.65, 0.28, 0.72]} radius={0.12} smoothness={4} position={[0, 0.34, 0]} castShadow receiveShadow><meshStandardMaterial color="#3f8b83" roughness={0.9} /></RoundedBox>
    <RoundedBox args={[1.65, 0.78, 0.2]} radius={0.1} smoothness={4} position={[0, 0.72, -0.28]} castShadow><meshStandardMaterial color="#34766f" roughness={0.92} /></RoundedBox>
    {[-0.68, 0.68].map(x => <RoundedBox key={x} args={[0.22, 0.58, 0.72]} radius={0.09} smoothness={4} position={[x, 0.57, 0]} castShadow><meshStandardMaterial color="#34766f" roughness={0.92} /></RoundedBox>)}
    {[-0.42, 0.42].map((x, i) => <RoundedBox key={x} args={[0.42, 0.12, 0.34]} radius={0.06} smoothness={3} position={[x, 0.57, 0.04]} rotation={[0, 0, i ? -0.08 : 0.08]}><meshStandardMaterial color={i ? "#e6ad75" : "#e9c58f"} roughness={0.95} /></RoundedBox>)}
    {[-0.58, 0.58].map(x => <mesh key={x} position={[x, 0.14, 0]} castShadow><cylinderGeometry args={[0.045, 0.045, 0.25, 8]} /><meshStandardMaterial color="#795b43" /></mesh>)}
  </group>;
}
function Sideboard() {
  return <group position={[5.55, 0, -0.75]} rotation={[0, -Math.PI / 2, 0]}>
    <RoundedBox args={[1.35, 0.72, 0.48]} radius={0.055} smoothness={3} position={[0, 0.4, 0]} castShadow receiveShadow><meshStandardMaterial color="#c58b58" roughness={0.82} /></RoundedBox>
    {[-0.42, 0, 0.42].map((x, i) => <mesh key={x} position={[x, 0.42, 0.247]}><boxGeometry args={[0.34, 0.48, 0.018]} /><meshStandardMaterial color={i === 1 ? "#4f8278" : "#e4c69b"} roughness={0.78} /></mesh>)}
    <mesh position={[0, 0.82, 0]}><boxGeometry args={[0.5, 0.08, 0.34]} /><meshStandardMaterial color="#5d8e78" roughness={0.9} /></mesh>
    <mesh position={[0, 0.98, 0]}><sphereGeometry args={[0.12, 12, 10]} /><meshStandardMaterial color="#e7a36f" roughness={0.75} /></mesh>
  </group>;
}
function Room({ employees, selectedId, onSelect }: { employees: OfficeEmployee[]; selectedId: string | null; onSelect: (e: OfficeEmployee) => void }) {
  const map = useMemo(() => new Map(employees.map(e => [e.desk_number, e])), [employees]);
  const idleEmployees = useMemo(() => [...new Map(employees.filter(e => e.status === "idle").map(e => [e.id, e])).values()], [employees]);
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow><planeGeometry args={[13, 10]} /><Surface seed={9} base={[188, 178, 161]} /></mesh>
    <mesh position={[0, 1.2, -4.95]} receiveShadow><boxGeometry args={[13, 2.5, 0.14]} /><Surface seed={12} base={[87, 103, 94]} /></mesh>
    <mesh position={[-6.4, 1.2, 0]} receiveShadow><boxGeometry args={[0.14, 2.5, 10]} /><Surface seed={12} base={[87, 103, 94]} /></mesh>
    <mesh position={[6.4, 1.2, 0]} receiveShadow><boxGeometry args={[0.14, 2.5, 10]} /><Surface seed={12} base={[87, 103, 94]} /></mesh>
    {Array.from({ length: 4 }, (_, i) => { const e = map.get(i + 1); return <Desk key={i} x={-2.35} z={-3.3 + i * 2.05} index={i + 1} employee={e} selected={e?.id === selectedId} onSelect={() => e && onSelect(e)} />; })}
    {Array.from({ length: 4 }, (_, i) => { const e = map.get(i + 5); return <Desk key={i + 4} x={2.35} z={-3.3 + i * 2.05} index={i + 5} employee={e} selected={e?.id === selectedId} onSelect={() => e && onSelect(e)} />; })}
    <Plant x={-5.5} z={-4.1} /><Plant x={5.5} z={-4.1} /><Plant x={-5.5} z={4.1} /><Plant x={5.5} z={4.1} />
    <LoungeSofa /><Sideboard />
    <Text position={[0, 0.02, 4.45]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.18} color="#71634f">THE COMMON ROOM</Text>
    {idleEmployees.map(e => <IdleWanderer key={e.id} employee={e} />)}
  </group>;
}
export default function OfficeScene({ employees, selectedId, onSelect, resetKey }: { employees: OfficeEmployee[]; selectedId: string | null; onSelect: (e: OfficeEmployee) => void; resetKey: number }) {
  return <Canvas key={resetKey} shadows dpr={[1, 1.35]} camera={{ position: [9, 10, 11], fov: 38 }}>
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
  </Canvas>;
}
