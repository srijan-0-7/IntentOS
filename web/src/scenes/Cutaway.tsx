import { useRef } from "react";
import * as THREE from "three";
import { between, frame, useProduct, type Draw, type ProductProps, type Stage } from "./stage";

const FACING = new THREE.Vector3(0.34, 0, -1).normalize();

/** Closed and right way out: its outward areas cancel, and no edge is left without a neighbour, as at the end of a tube. */
function solid(g: THREE.BufferGeometry): boolean {
  const pos = g.getAttribute("position"), ix = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), o = new THREE.Vector3().fromBufferAttribute(pos, 0), n = new THREE.Vector3(), sum = new THREE.Vector3();
  let area = 0, volume = 0;
  for (let i = 0, end = ix ? ix.count : pos.count; i < end; i += 3) {
    a.fromBufferAttribute(pos, ix ? ix.getX(i) : i).sub(o); b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1).sub(o); c.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2).sub(o);
    n.crossVectors(b, c); volume += a.dot(n);
    n.subVectors(b, a).cross(c.sub(a)); sum.add(n); area += n.length();
  }
  if (volume <= 0 || sum.length() > area * 0.004) return false;
  g.computeBoundingSphere();
  const cell = 2e4 / (g.boundingSphere!.radius || 1), at = new Map<string, number>(), id = new Int32Array(pos.count), edges = new Map<number, number>();
  for (let i = 0; i < pos.count; i++) { const k = `${Math.round(pos.getX(i) * cell)},${Math.round(pos.getY(i) * cell)},${Math.round(pos.getZ(i) * cell)}`; let n = at.get(k); if (n === undefined) at.set(k, (n = at.size)); id[i] = n; }
  let total = 0, loose = 0;
  for (let i = 0, end = ix ? ix.count : pos.count; i < end; i += 3) for (let j = 0; j < 3; j++) {
    const u = id[ix ? ix.getX(i + j) : i + j]!, v = id[ix ? ix.getX(i + ((j + 1) % 3)) : i + ((j + 1) % 3)]!;
    if (u === v) continue;
    const k = Math.min(u, v) * pos.count + Math.max(u, v);
    edges.set(k, (edges.get(k) ?? 0) + 1); total++;
  }
  for (const n of edges.values()) if (n === 1) loose++;
  return loose < total * 0.004;
}

function direct(s: Stage): Draw {
  const { meshes, spin, shut, colours: c } = s, r = Math.abs(FACING.x) * shut.half.x + Math.abs(FACING.z) * shut.half.z;
  const blade = new THREE.Plane(FACING.clone(), r);
  // Looking into the cut, only the far walls of each part are seen from inside. Painted flat, they read as solid material.
  const cores = [c.accent, c.second, `#${new THREE.Color(c.accent).lerp(new THREE.Color(c.ink), 0.45).getHexString()}`, `#${new THREE.Color(c.second).lerp(new THREE.Color(c.bg), 0.4).getHexString()}`]
    .map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, clippingPlanes: [blade], alphaToCoverage: true, toneMapped: false }));
  const holder = new Map<THREE.Object3D, number>();
  s.product.parts.forEach((p, i) => p.object.traverse((o) => { holder.set(o, i); }));
  s.cut = blade;
  // Open shells keep both of their faces. Only solid things get a filled cut.
  const full = new Set(meshes.filter((m) => solid(m.geometry))), open = new Set(meshes.filter((m) => !full.has(m)).flatMap((m) => m.material));
  meshes.forEach((m, i) => {
    for (const x of [m.material].flat()) { x.clippingPlanes = [blade]; x.clipShadows = true; const clear = (x as THREE.MeshPhysicalMaterial).transmission > 0; x.alphaToCoverage = !x.transparent && !clear; if (clear) continue; if (open.has(x)) x.side = THREE.DoubleSide; else if (!x.transparent) x.side = THREE.FrontSide; }
    if (!full.has(m) || [m.material].flat().some((x) => x.transparent || (x as THREE.MeshPhysicalMaterial).transmission > 0)) return;
    const inside = new THREE.Mesh(m.geometry, cores[(holder.get(m) ?? i) % cores.length]);
    m.add(inside);
  });
  return (p, t) => {
    const cut = p < 0.6 ? between(p, 0.12, 0.5) : 1 - between(p, 0.76, 0.97);
    // From just in front of it to a little past the middle.
    blade.constant = r * 1.05 - cut * r * 1.02;
    spin.rotation.set(0.06, -0.55 + p * 0.5 + s.turn + (s.still ? 0 : Math.sin(t * 0.25) * 0.04), 0);
    frame(s, shut.half, 0.16 + 0.1 * cut);
  };
}

/** A clean slice travels through the product and shows what is inside, then heals. Works on a model that is all one piece. */
export function Cutaway(props: ProductProps) {
  const host = useRef<HTMLDivElement>(null);
  useProduct(host, props, direct, true);
  return <div ref={host} className="sc-host" />;
}
