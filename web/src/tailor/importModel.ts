import * as THREE from "three";
import type { OwnFile } from "./ownFiles";

/**
 * Whatever 3D file someone has, turned into the one kind the page uses: a single GLB with its pieces named, sensible in
 * size, standing up. It all happens in the browser; the file is not sent anywhere.
 */
export interface Turn { spin: number; tip: number }
export interface ModelReport { parts: number; triangles: number; bytes: number; /** Things worth telling the person, in plain words. */ notes: string[] }
export interface MadeModel { glb: Blob; report: ModelReport }

export const MODEL_TYPES = /\.(?:glb|gltf|obj|fbx|usdz|stl)$/i;
/** Files a glTF or OBJ points at. */
const COMPANION = /\.(?:bin|mtl|png|jpe?g|webp|tga|ktx2)$/i;
const MAX_TRIANGLES = 180_000;
const MAX_PARTS = 12;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ext = (n: string) => n.slice(n.lastIndexOf(".") + 1).toLowerCase();

const PROBLEM = {
  blend: "A .blend file only opens in Blender. There, choose File, Export, glTF 2.0, and add the .glb it makes.",
  empty: "This file has no surfaces in it, so there is nothing to show.",
};

async function open(file: File, beside: File[], notes: string[], missing: Set<string>): Promise<THREE.Object3D> {
  const urls: string[] = [], manager = new THREE.LoadingManager();
  const link = (f: Blob) => { const u = URL.createObjectURL(f); urls.push(u); return u; };
  const byName = new Map(beside.map((f) => [f.name.toLowerCase(), f]));
  // Everything the file asks for comes from what was picked with it, never from the network.
  manager.setURLModifier((url) => {
    if (/^(?:data|blob):/.test(url) && !/^blob:.*\/[^/]*\.[a-z0-9]{2,5}$/i.test(url)) return url;
    const name = decodeURIComponent(url.split(/[\\/]/).pop() ?? "").toLowerCase(), own = byName.get(name);
    if (own) return link(own);
    // The decoders are part of this site.
    if (url.startsWith(location.origin) && /draco|basis/i.test(url)) return url;
    missing.add(name);
    return "data:,";
  });
  const settled = new Promise<void>((done) => { manager.onLoad = done; });
  let waiting = false;
  manager.onStart = () => { waiting = true; };
  try {
    const kind = ext(file.name);
    let out: THREE.Object3D;
    if (kind === "glb" || kind === "gltf") {
      const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }, { KTX2Loader }] = await Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("three/addons/loaders/DRACOLoader.js"), import("three/addons/libs/meshopt_decoder.module.js"), import("three/addons/loaders/KTX2Loader.js")]);
      const draco = new DRACOLoader(manager), renderer = new THREE.WebGLRenderer(), ktx = new KTX2Loader(manager).detectSupport(renderer);
      try {
        const gltf = await new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder).parseAsync(kind === "glb" ? await file.arrayBuffer() : await file.text(), "");
        if (gltf.animations.length) notes.push("Its own animation is left out: the page moves it with the scroll instead.");
        out = gltf.scene;
      } finally { draco.dispose(); ktx.dispose(); renderer.dispose(); renderer.forceContextLoss(); }
    } else if (kind === "obj") {
      const { OBJLoader } = await import("three/addons/loaders/OBJLoader.js"), loader = new OBJLoader(manager), text = await file.text();
      const mtl = beside.find((f) => ext(f.name) === "mtl");
      if (mtl) {
        const { MTLLoader } = await import("three/addons/loaders/MTLLoader.js"), set = new MTLLoader(manager).parse(await mtl.text(), "");
        set.preload();
        loader.setMaterials(set);
      } else if (/^mtllib\s/m.test(text)) notes.push("Its colours are in a separate .mtl file. Pick that and its pictures together with the .obj to keep them.");
      out = loader.parse(text);
    } else if (kind === "fbx") {
      const { FBXLoader } = await import("three/addons/loaders/FBXLoader.js");
      out = new FBXLoader(manager).parse(await file.arrayBuffer(), "");
    } else if (kind === "usdz") {
      const { USDLoader } = await import("three/addons/loaders/USDLoader.js");
      out = new USDLoader(manager).parse(await file.arrayBuffer()) as THREE.Object3D;
    } else if (kind === "stl") {
      const { STLLoader } = await import("three/addons/loaders/STLLoader.js"), g = new STLLoader(manager).parse(await file.arrayBuffer());
      out = new THREE.Mesh(g, unpainted());
      // Printing files stand on z.
      out.rotation.x = -Math.PI / 2;
    } else throw new Error(PROBLEM.blend);
    if (waiting) await Promise.race([settled, new Promise((r) => setTimeout(r, 8000))]);
    // Pictures decode a moment after they load.
    await new Promise((r) => setTimeout(r, 60));
    if (missing.size) notes.push(`${missing.size === 1 ? "A picture or data file it needs was" : `${missing.size} files it needs were`} not picked with it (${[...missing].slice(0, 3).join(", ")}), so some colours may be missing.`);
    return out;
  } finally { setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 20_000); }
}

const unpainted = () => new THREE.MeshStandardMaterial({ name: "unpainted", color: "#c8c8c8", roughness: 0.4, metalness: 0 });

/** Older material kinds become the physical one. A picture that never arrived is dropped, or the surface would be black. */
function modern(m: THREE.Material): THREE.MeshStandardMaterial {
  const real = (t?: THREE.Texture | null) => { const i = t?.image as { width?: number; data?: unknown } | undefined; return t && ((t as THREE.CompressedTexture).isCompressedTexture || (i?.width ?? 0) > 0) ? t : null; };
  let s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial) {
    const o = m as THREE.MeshPhongMaterial;
    const rough = o.shininess === undefined ? 0.6 : Math.min(0.9, Math.max(0.12, Math.sqrt(2 / (o.shininess + 2)) * 1.6));
    s = new THREE.MeshStandardMaterial({ name: o.name, color: o.color ?? "#c8c8c8", map: o.map ?? null, normalMap: o.normalMap ?? null, alphaMap: o.alphaMap ?? null, emissive: o.emissive ?? "#000000", emissiveMap: o.emissiveMap ?? null, roughness: rough, metalness: 0, transparent: o.transparent, opacity: o.opacity, side: o.side, vertexColors: o.vertexColors });
    if (!o.name && !o.map && !o.vertexColors && (!o.color || o.color.getHex() === 0xffffff || o.color.getHex() === 0xcccccc)) return unpainted();
  }
  for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "alphaMap", "bumpMap"] as const) if (s[k] && !real(s[k])) s[k] = null;
  return s;
}

interface Piece { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial; name: string; box: THREE.Box3; owner: number }

/** The designer's own grouping, when the file has one: "Battery" stays one thing however many meshes it is made of. */
function named(scene: THREE.Object3D): THREE.Object3D[] {
  const solid = (o: THREE.Object3D): boolean => (o as THREE.Mesh).isMesh || o.children.some(solid), kids = (o: THREE.Object3D) => o.children.filter(solid);
  let level = [scene as THREE.Object3D];
  while (level.length === 1 && !(level[0] as THREE.Mesh).isMesh && kids(level[0]!).length) level = kids(level[0]!);
  // Two halves with more inside them: look one level further in.
  if (level.length === 2) { const deeper = level.flatMap((o) => ((o as THREE.Mesh).isMesh ? [o] : kids(o))); if (deeper.length <= 24) level = deeper; }
  return level.length > 2 && level.length <= 24 ? level : [];
}

/** Every visible surface as a plain mesh in one space: poses, copies, mirrored parts and mixed materials all worked in. */
function flatten(scene: THREE.Object3D): Piece[] {
  scene.updateMatrixWorld(true);
  const groups = new Map<THREE.Object3D, THREE.Object3D>();
  for (const g of named(scene)) g.traverse((o) => { groups.set(o, g); });
  const out: Piece[] = [], swap = new Map<THREE.Material, THREE.MeshStandardMaterial>(), owners = new Map<THREE.Object3D, number>();
  scene.traverseVisible((o) => {
    const mesh = o as THREE.SkinnedMesh & THREE.InstancedMesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute("position")?.count) return;
    const base = new THREE.BufferGeometry(), src = mesh.geometry as THREE.BufferGeometry;
    for (const k of ["position", "normal", "uv", "color", "uv1"]) {
      const a = src.getAttribute(k) as THREE.BufferAttribute | undefined;
      if (!a) continue;
      const flat = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) flat[i * a.itemSize + j] = a.getComponent(i, j);
      base.setAttribute(k, new THREE.BufferAttribute(flat, a.itemSize));
    }
    const pos = base.getAttribute("position") as THREE.BufferAttribute;
    if (mesh.isSkinnedMesh) { const p = V(); for (let i = 0; i < pos.count; i++) { mesh.getVertexPosition(i, p); pos.setXYZ(i, p.x, p.y, p.z); } base.deleteAttribute("normal"); }
    const index = src.index ? Array.from(src.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    const mats = [mesh.material].flat() as THREE.Material[], slices = Array.isArray(mesh.material) && src.groups.length ? src.groups : [{ start: 0, count: index.length, materialIndex: 0 }];
    const places = mesh.isInstancedMesh ? Array.from({ length: Math.min(mesh.count, 300) }, (_, i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return m.premultiply(mesh.matrixWorld); }) : [mesh.matrixWorld];
    const own = groups.get(o) ?? o;
    if (!owners.has(own)) owners.set(own, owners.size);
    for (const at of places) for (const gr of slices) {
      const list = index.slice(gr.start, Number.isFinite(gr.count) ? gr.start + gr.count : undefined);
      if (list.length < 3) continue;
      if (at.determinant() < 0) for (let i = 0; i + 2 < list.length; i += 3) [list[i], list[i + 1]] = [list[i + 1]!, list[i]!];
      const g = only(base, list).applyMatrix4(at);
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      g.computeBoundingBox();
      if (g.boundingBox!.isEmpty() || !Number.isFinite(g.boundingBox!.max.x)) continue;
      const raw = mats[gr.materialIndex ?? 0] ?? mats[0]!;
      if (!swap.has(raw)) swap.set(raw, modern(raw));
      out.push({ g, m: swap.get(raw)!, name: (own !== o && own.name) || mesh.name || mesh.parent?.name || "", box: g.boundingBox!, owner: owners.get(own)! });
    }
  });
  return out;
}

/** Just the vertices these triangles use. */
function only(g: THREE.BufferGeometry, list: ArrayLike<number>): THREE.BufferGeometry {
  const map = new Int32Array(g.getAttribute("position").count).fill(-1), ix = new Uint32Array(list.length), keep: number[] = [];
  for (let i = 0; i < list.length; i++) { const v = list[i]!; if (map[v]! < 0) { map[v] = keep.length; keep.push(v); } ix[i] = map[v]!; }
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const n = a.itemSize, arr = new Float32Array(keep.length * n);
    for (let i = 0; i < keep.length; i++) for (let j = 0; j < n; j++) arr[i * n + j] = a.array[keep[i]! * n + j]!;
    out.setAttribute(k, new THREE.BufferAttribute(arr, n));
  }
  return out.setIndex(new THREE.BufferAttribute(ix, 1));
}

/** One mesh is often several things that merely share a file entry. Pieces that touch nowhere are told apart here. */
function islands(p: Piece): Piece[] {
  const pos = p.g.getAttribute("position"), ix = p.g.index!, size = p.box.getSize(V()).length() || 1, cell = size * 1e-5, weld = new Map<string, number>(), id = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { const k = `${Math.round(pos.getX(i) / cell)},${Math.round(pos.getY(i) / cell)},${Math.round(pos.getZ(i) / cell)}`; const had = weld.get(k); if (had === undefined) weld.set(k, i); id[i] = had ?? i; }
  const up = Int32Array.from(id), root = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
  for (let i = 0; i < ix.count; i += 3) { const a = root(id[ix.getX(i)]!); up[root(id[ix.getX(i + 1)]!)] = a; up[root(id[ix.getX(i + 2)]!)] = a; }
  const sets = new Map<number, number[]>();
  for (let i = 0; i < ix.count; i += 3) { const r = root(id[ix.getX(i)]!), s = sets.get(r); const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (s) s.push(...t); else sets.set(r, t); }
  if (sets.size < 2 || sets.size > 4000) return [p];
  return [...sets.values()].map((list, i) => { const g = only(p.g, list); g.computeBoundingBox(); return { ...p, g, box: g.boundingBox!, name: p.name ? `${p.name} ${i + 1}` : "", owner: p.owner * 10_000 + i }; });
}

/** At most a dozen things that move: the biggest ones, each taking the small pieces nearest to it along. */
function bundle(pieces: Piece[]): Piece[][] {
  const own = new Map<number, Piece[]>();
  for (const p of pieces) own.set(p.owner, [...(own.get(p.owner) ?? []), p]);
  const sets = [...own.values()].map((list) => { const box = new THREE.Box3(); for (const p of list) box.union(p.box); return { list, at: box.getCenter(V()), big: box.getSize(V()).length() }; }).sort((a, b) => b.big - a.big);
  const lead = sets.slice(0, MAX_PARTS).filter((s) => s.big > sets[0]!.big * 0.06);
  for (const s of sets) if (!lead.includes(s)) {
    // Size counts too, so a screw goes with the lid it is in and not with the whole body around it.
    lead.reduce((best, l) => (l.at.distanceTo(s.at) + l.big * 0.25 < best.at.distanceTo(s.at) + best.big * 0.25 ? l : best)).list.push(...s.list);
  }
  return lead.map((s) => s.list);
}

export async function importModel(file: File, beside: File[] = [], turn: Turn = { spin: 0, tip: 0 }): Promise<MadeModel> {
  if (ext(file.name) === "blend") throw new Error(PROBLEM.blend);
  const notes: string[] = [], missing = new Set<string>();
  let scene: THREE.Object3D;
  try { scene = await open(file, beside, notes, missing); } catch (e) {
    console.warn("Could not read the 3D file.", e);
    const data = [...missing].filter((n) => /\.bin$/.test(n));
    if (data.length) throw new Error(`${file.name} keeps its shape in another file, ${data.join(", ")}. Pick both together.`);
    throw new Error(`${file.name} could not be read. It may be damaged or an unusual version. Exporting it again as .glb usually helps.`);
  }
  let pieces = flatten(scene);
  if (!pieces.length) throw new Error(PROBLEM.empty);

  const count = () => pieces.reduce((n, p) => n + p.g.index!.count / 3, 0), before = count();
  if (before > MAX_TRIANGLES) {
    const { MeshoptSimplifier } = await import("three/addons/libs/meshopt_simplifier.module.js");
    await MeshoptSimplifier.ready;
    pieces = pieces.map((p) => {
      const ix = new Uint32Array(p.g.index!.array), want = Math.max(300, Math.floor((ix.length * MAX_TRIANGLES) / before / 3) * 3);
      if (ix.length <= want) return p;
      const [less] = MeshoptSimplifier.simplify(ix, p.g.getAttribute("position").array as Float32Array, 3, want, 0.02);
      const g = only(p.g, less); g.computeBoundingBox();
      return less.length ? { ...p, g, box: g.boundingBox! } : p;
    });
    if (count() < before * 0.9) notes.push(`Made lighter for phones: ${thousands(before)} triangles down to ${thousands(count())}.`);
    if (count() > MAX_TRIANGLES * 2.5) notes.push("It is still heavy and may be slow on phones.");
  }

  if (new Set(pieces.map((p) => p.owner)).size < 3) pieces = pieces.flatMap(islands);
  const sets = bundle(pieces);

  // Centred, one size, facing the way it was turned.
  const box = new THREE.Box3();
  for (const p of pieces) box.union(p.box);
  const size = box.getSize(V()), longest = Math.max(size.x, size.y, size.z);
  if (!(longest > 0)) throw new Error(PROBLEM.empty);
  const fit = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((turn.tip * Math.PI) / 2, (turn.spin * Math.PI) / 2, 0, "YXZ")).scale(V(1, 1, 1).multiplyScalar(2 / longest)).multiply(new THREE.Matrix4().makeTranslation(box.getCenter(V()).negate()));
  const root = new THREE.Group();
  root.name = "model";
  sets.forEach((list, i) => {
    const part = new THREE.Group(), name = list[0]!.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 40);
    part.name = `part-${String(i + 1).padStart(2, "0")}${name ? ` ${name}` : ""}`;
    for (const p of list) part.add(new THREE.Mesh(p.g.applyMatrix4(fit), p.m));
    root.add(part);
  });
  if (sets.length === 1) notes.push("It is one solid piece, so it cannot come apart. The slice, X-ray, close-up and build-up all work with it.");

  const [{ GLTFExporter }, textures] = await Promise.all([import("three/addons/exporters/GLTFExporter.js"), import("three/addons/utils/WebGLTextureUtils.js")]);
  const glb = new Blob([await new GLTFExporter().setTextureUtils(textures).parseAsync(root, { binary: true, maxTextureSize: 2048 }) as ArrayBuffer], { type: "model/gltf-binary" });
  if (glb.size > 12 * 1024 * 1024) notes.push(`It is ${Math.round(glb.size / 1024 / 1024)} MB. The builder will compress it before the site goes live.`);
  for (const p of pieces) p.g.dispose();
  return { glb, report: { parts: sets.length, triangles: count(), bytes: glb.size, notes } };
}
const thousands = (n: number) => `${Math.round(n / 1000)},000`;

/** Splits what was picked into models and the files that belong to them. */
export function sortModels(files: File[]): { models: { file: File; beside: File[] }[]; rest: File[] } {
  const main = files.filter((f) => MODEL_TYPES.test(f.name)), needsMore = main.some((f) => /\.(?:gltf|obj)$/i.test(f.name));
  const beside = needsMore ? files.filter((f) => COMPANION.test(f.name)) : [];
  return { models: main.map((file) => ({ file, beside })), rest: files.filter((f) => !main.includes(f) && !(needsMore && /\.(?:bin|mtl)$/i.test(f.name))) };
}

/** Where the finished GLB goes in the ZIP. One model leads the page. */
export const asOwnFile = (made: MadeModel, source: File, note?: string): OwnFile => {
  const base = source.name.replace(/\.[^.]+$/, "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "model";
  return { path: `public/from-you/${base}.glb`, kind: "3D model", note, file: new File([made.glb], source.name, { type: "model/gltf-binary" }) };
};
