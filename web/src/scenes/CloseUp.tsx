import { useRef } from "react";
import * as THREE from "three";
import { between, frame, useProduct, type Draw, type ProductProps, type Stage } from "./stage";

/** Three places worth standing close to: well apart, facing out, and in different materials where there are any. */
function places({ meshes, spin, shut }: Stage) {
  spin.updateMatrixWorld(true);
  const R = shut.half.length() * 2, ray = new THREE.Raycaster(), found: { at: THREE.Vector3; out: THREE.Vector3; mat: THREE.Material; score: number }[] = [];
  const solid = meshes.filter((m) => !((m.material as THREE.MeshPhysicalMaterial).transmission > 0));
  for (let i = 0; i < 16; i++) {
    const up = 0.75 - (i / 15) * 1.05, a = (((i * 0.618) % 1) - 0.5) * 2.6, side = Math.sqrt(1 - up * up), aim = new THREE.Vector3((Math.sin(a) * side * shut.half.x) / R, (up * shut.half.y) / R, (Math.cos(a) * side * shut.half.z) / R).multiplyScalar(0.75);
    const from = new THREE.Vector3(Math.sin(a) * side, up, Math.cos(a) * side).multiplyScalar(R);
    ray.set(from, aim.multiplyScalar(R).sub(from).normalize());
    const hit = ray.intersectObjects(solid, false)[0];
    if (!hit?.face) continue;
    const out = hit.face.normal.clone().transformDirection(hit.object.matrixWorld), back = ray.ray.direction.clone().negate();
    if (out.dot(back) < 0) out.negate();
    found.push({ at: hit.point.clone(), out: out.lerp(back, 0.6).normalize(), mat: [(hit.object as THREE.Mesh).material].flat()[hit.face.materialIndex ?? 0]!, score: out.dot(back) });
  }
  const picked: typeof found = [];
  while (picked.length < 3 && found.length) {
    const worth = (f: (typeof found)[number]) => f.score * 0.4 + (picked.some((k) => k.mat === f.mat) ? 0 : 0.9) + (picked.length ? Math.min(...picked.map((k) => k.at.distanceTo(f.at))) / R : 0) * 1.6;
    found.sort((a, b) => worth(b) - worth(a));
    picked.push(found.shift()!);
  }
  return picked;
}

function direct(s: Stage): Draw {
  const { spin, shut, camera, scene, key } = s;
  const near = shut.half.length() * 0.95, home = key.position.clone(), at = new THREE.Vector3(), to = new THREE.Vector3(), wholeAt = new THREE.Vector3();
  const shots = places(s).map((f) => ({ look: f.at, eye: f.at.clone().addScaledVector(f.out, near) }));
  if (!shots.length) shots.push({ look: new THREE.Vector3(), eye: new THREE.Vector3(0, 0, near * 3) });
  return (p, t) => {
    // Holds at each place, glides between them, then steps back to the whole thing.
    const walk = Math.min(p / 0.72, 1) * shots.length, i = Math.min(shots.length - 1, Math.floor(walk)), k = i < shots.length - 1 ? between(walk - i, 0.45, 1) : 0;
    const a = shots[i]!, b = shots[Math.min(shots.length - 1, i + 1)]!, drift = (walk - i - 0.5) * 0.12;
    at.lerpVectors(a.eye, b.eye, k);
    to.lerpVectors(a.look, b.look, k);
    // Swings round the outside instead of through the product.
    at.addScaledVector(at.clone().normalize(), Math.sin(k * Math.PI) * near * 0.35);
    at.x += drift; at.y += drift * 0.4;
    // On a tall screen the lens would crop too hard, so stand further back.
    if (s.aspect < 1) at.addScaledVector(at.clone().sub(to), 0.35);
    const away = between(p, 0.74, 0.96);
    frame(s, shut.half);
    wholeAt.copy(camera.position);
    camera.position.lerpVectors(at, wholeAt, away);
    camera.lookAt(to.multiplyScalar(1 - away).add(wholeAt.set(0, -shut.half.y * 0.12 * away, 0)));
    // The lamps travel while the camera rests: the highlight running over the surface is what shows what it is made of.
    const sweep = p * Math.PI * 2.4 + (s.still ? 0 : t * 0.12);
    scene.environmentRotation.set(0, sweep, 0);
    key.position.copy(home).applyAxisAngle(THREE.Object3D.DEFAULT_UP, Math.sin(sweep) * 0.9);
    spin.rotation.y = away * (s.turn - 0.45);
    s.ground = away;
  };
}

/** Travels close over the surface from one material to the next while the light moves across it, then steps back. */
export function CloseUp(props: ProductProps) {
  const host = useRef<HTMLDivElement>(null);
  useProduct(host, props, direct);
  return <div ref={host} className="sc-host sc-macro" />;
}
