import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Colours } from "./Scene";
import type { Part, Product } from "./products";
import { finish } from "./surface";

/** Any GLB, as a product the scenes can pose: centred, one size, its own pieces found and each given a way out. */
export const SPAN = 3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export async function loadModel(url: string, c: Colours): Promise<Product> {
  const { scene } = await new GLTFLoader().loadAsync(url);
  return fromScene(scene, c);
}

export function fromScene(scene: THREE.Object3D, c: Colours): Product {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(V()), centre = box.getCenter(V());
  const longest = Math.max(size.x, size.y, size.z);
  if (!(longest > 0) || !Number.isFinite(longest)) throw new Error("This model has nothing to show.");
  const scale = SPAN / longest;

  const lit = new THREE.Color(c.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5, seen = new Map<THREE.Material, THREE.Material>();
  const better = (m: THREE.Material, at: THREE.Mesh): THREE.Material => {
    const had = seen.get(m);
    if (had) return had;
    let out = m;
    if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      let s = m as THREE.MeshStandardMaterial;
      // Never painted. It takes the page's own colours instead of the default grey.
      if (s.name === "unpainted" || (!s.name && !s.map && !s.vertexColors && s.color.getHex() === 0xffffff && s.metalness === 1 && s.roughness === 1)) {
        s = new THREE.MeshPhysicalMaterial({ color: lit ? new THREE.Color(c.second).lerp(new THREE.Color("#ffffff"), 0.22) : new THREE.Color(c.ink).lerp(new THREE.Color(c.second), 0.12), roughness: 0.36, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2 });
      }
      for (const map of [s.map, s.normalMap, s.roughnessMap, s.metalnessMap, s.emissiveMap]) if (map) map.anisotropy = 8;
      const glass = (s as THREE.MeshPhysicalMaterial).transmission > 0;
      if (!s.normalMap && !glass) finish(s, s.metalness > 0.5 ? "metal" : s.roughness > 0.85 ? "fabric" : s.roughness < 0.15 ? "gloss" : "satin", scale * at.getWorldScale(V()).x);
      out = s;
    }
    seen.set(m, out);
    return out;
  };
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!m.geometry.getAttribute("normal")) m.geometry.computeVertexNormals();
    m.material = Array.isArray(m.material) ? m.material.map((x) => better(x, m)) : better(m.material, m);
    m.receiveShadow = true;
    // Clear glass and plastic let the light in, or everything behind them sits in the dark.
    m.castShadow = ![m.material].flat().some((x) => x.transparent || (x as THREE.MeshPhysicalMaterial).transmission > 0);
  });

  // The pieces: the first level of the file that holds more than one thing.
  let level: THREE.Object3D = scene;
  const solid = (o: THREE.Object3D) => { let n = false; o.traverse((x) => { n ||= (x as THREE.Mesh).isMesh; }); return n; };
  for (;;) { const kids = level.children.filter(solid); if (kids.length === 1 && !(level as THREE.Mesh).isMesh && kids[0]!.children.some(solid)) level = kids[0]!; else break; }
  const found = level.children.filter(solid);
  const root = new THREE.Group(), body = new THREE.Group(), parts: Part[] = [];
  root.add(body);
  body.scale.setScalar(scale);
  body.position.copy(centre).multiplyScalar(-scale);
  body.add(scene);
  root.updateMatrixWorld(true);

  let open: Product["open"] = [0.16, -0.75, 0];
  if (found.length > 1 && found.length <= 60) {
    const where = found.map((o) => { const b = new THREE.Box3().setFromObject(o); const dim = b.getSize(V()); return { o, at: b.getCenter(V()), dim, big: dim.length() }; });
    // They leave along the direction they are already stacked in; ones that share a centre leave in order of size.
    // Measured against how deep the product is that way: a flat thing is built up in layers from front to back. Big pieces decide: two shells and what lies between them outweigh a row of buttons.
    const spread = V();
    for (const w of where) spread.add(V(w.at.x ** 2, w.at.y ** 2, w.at.z ** 2).divide(V(size.x ** 2 || 1, size.y ** 2 || 1, size.z ** 2 || 1)).multiplyScalar(w.big ** 2 / scale ** 2 / SPAN ** 2));
    const main = spread.x >= spread.y && spread.x >= spread.z ? V(1) : spread.y >= spread.z ? V(0, 1) : V(0, 0, 1);
    const flat = spread.length() < 0.004 * where.length, axis = flat ? (size.x <= size.y && size.x <= size.z ? V(1) : size.y <= size.z ? V(0, 1) : V(0, 0, 1)) : main;
    const order = [...where].sort((a, b) => (flat ? a.big - b.big : a.at.dot(axis) - b.at.dot(axis)));
    // Pieces that sit inside one another need more room than ones already standing apart.
    const nested = Math.max(0, where.reduce((n, w) => n + w.dim.dot(axis), 0) - size.dot(axis) * scale) / SPAN, reach = Math.min(0.8, Math.min(0.5, 0.1 + order.length * 0.035) + nested * 0.3);
    if (axis.z) open = [0.2, -0.98, 0]; else if (axis.x) open = [0.16, -0.3, 0];
    const q = new THREE.Quaternion(), s = V();
    for (const [i, w] of order.entries()) {
      const rank = order.length > 1 ? (i / (order.length - 1)) * 2 - 1 : 0;
      const out = w.at.clone().multiplyScalar(0.3).addScaledVector(axis, rank * SPAN * reach);
      // Turned into the units and heading of whatever holds the piece in the file.
      w.o.parent!.matrixWorld.decompose(V(), q, s);
      parts.push({ name: w.o.name, object: w.o, home: w.o.position.clone(), away: out.applyQuaternion(q.invert()).divide(s), spin: V(), rest: w.o.rotation.clone(), from: (1 - Math.abs(rank)) * 0.45 });
    }
  }
  return { root, parts, shut: [0.1, -0.5, 0], open };
}
