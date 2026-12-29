// A see-through game controller, sculpted in code. Units are centimetres; the front faces +z.
// An unofficial "what if" in the spirit of transparent hardware. It carries no company's logo.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

type F = (x: number, y: number, z: number) => number;
const { hypot, abs, max, min, sqrt, PI, cos, sin } = Math;
const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const box2 = (x: number, y: number, w: number, h: number, r: number) => { const qx = abs(x) - w + r, qy = abs(y) - h + r; return hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r; };
const box3 = (x: number, y: number, z: number, w: number, h: number, d: number, r: number) => { const a = abs(x) - w + r, b = abs(y) - h + r, c = abs(z) - d + r; return sqrt(max(a, 0) ** 2 + max(b, 0) ** 2 + max(c, 0) ** 2) + min(max(a, b, c), 0) - r; };

/** The body: a soft slab and two tapering grips that lean back, melted together. */
const raw: F = (x, y, z) => {
  const ax = abs(x), body = box3(ax, y - 0.55, z, 5.2, 2.95, 1.42, 1.25);
  const vx = 1.65, vy = -5.5, px = ax - 5.05, py = y - 1.0, h = min(1, max(0, (px * vx + py * vy) / (vx * vx + vy * vy)));
  const s = 0.6 + 0.36 * h, r = 2.5 - 1.1 * h;
  const grip = (hypot(px - vx * h, py - vy * h, (z + 0.95 * h * h) / s) - r) * (0.72 + 0.2 * h);
  return smin(body, grip, 1.35);
};
/** True distance near the surface, so walls come out one thickness. */
const D: F = (x, y, z) => {
  const d = raw(x, y, z);
  if (abs(d) > 1) return d;
  const e = 0.02, gx = raw(x + e, y, z) - d, gy = raw(x, y + e, z) - d, gz = raw(x, y, z + e) - d;
  return d / max(0.35, hypot(gx, gy, gz) / e);
};

/** Surface nets, pulled onto the true surface afterwards. */
async function sculpt(f: F, lo: number[], hi: number[], step: number, target: number): Promise<THREE.BufferGeometry> {
  const n = lo.map((l, i) => Math.ceil((hi[i]! - l) / step) + 1), [nx, ny, nz] = n as [number, number, number], v = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(lo[0]! + i * step, lo[1]! + j * step, lo[2]! + k * step);
  const id = new Int32Array(v.length).fill(-1), pos: number[] = [], ix: number[] = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = C.map(([a, b, d]) => v[at(i + a!, j + b!, k + d!)]!); let neg = 0; for (const x of c) if (x < 0) neg++;
    if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of E) { const p = c[a!]!, q = c[b!]!; if (p < 0 === q < 0) continue; const t = p / (p - q), A = C[a!]!, B = C[b!]!; x += A[0]! + (B[0]! - A[0]!) * t; y += A[1]! + (B[1]! - A[1]!) * t; z += A[2]! + (B[2]! - A[2]!) * t; m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0]! + (i + x / m) * step, lo[1]! + (j + y / m) * step, lo[2]! + (k + z / m) * step);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (min(a, b, c, d) < 0) return; flip ? ix.push(a, c, b, a, d, c) : ix.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)]! < 0;
    if (s !== v[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, id[at(i, j - 1, k)]!, !s);
    if (s !== v[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, id[at(i, j, k - 1)]!, !s);
    if (s !== v[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, id[at(i - 1, j, k)]!, !s);
  }
  const P = new Float32Array(pos), N = new Float32Array(pos.length), UV = new Float32Array((pos.length / 3) * 2), e = step * 0.3;
  for (let i = 0; i < P.length; i += 3) {
    let gx = 0, gy = 0, gz = 0;
    for (let r = 0; r < 4; r++) {
      const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!;
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const l = hypot(gx, gy, gz) || 1, d = r < 3 ? max(-step * 0.4, min(step * 0.4, f(x, y, z))) : 0;
      gx /= l; gy /= l; gz /= l;
      P[i] = x - gx * d; P[i + 1] = y - gy * d; P[i + 2] = z - gz * d;
    }
    N[i] = gx; N[i + 1] = gy; N[i + 2] = gz; UV[(i / 3) * 2] = (P[i]! + 8.5) / 17; UV[(i / 3) * 2 + 1] = (P[i + 1]! + 6.5) / 11;
  }
  let index = new Uint32Array(ix);
  await MeshoptSimplifier.ready;
  if (index.length / 3 > target) index = MeshoptSimplifier.simplify(index, P, 3, target * 3, 0.0025)[0] as Uint32Array<ArrayBuffer>;
  const map = new Int32Array(P.length / 3).fill(-1), keep: number[] = [], out = new Uint32Array(index.length);
  index.forEach((a, i) => { if (map[a]! < 0) { map[a] = keep.length; keep.push(a); } out[i] = map[a]!; });
  const g = new THREE.BufferGeometry(), take = (s: Float32Array, w: number) => { const o = new Float32Array(keep.length * w); keep.forEach((a, i) => { for (let j = 0; j < w; j++) o[i * w + j] = s[a * w + j]!; }); return new THREE.BufferAttribute(o, w); };
  return g.setAttribute("position", take(P, 3)).setAttribute("normal", take(N, 3)).setAttribute("uv", take(UV, 2)).setIndex(new THREE.BufferAttribute(out, 1));
}

const STICKS = [[-4.55, 1.75], [2.4, -0.42]] as const, PAD = [-2.4, -0.42] as const, FACE = [4.55, 1.75] as const, MATRIX = [0, 1.55] as const;
const FACES = [[0, 0.84], [0.84, 0], [0, -0.84], [-0.84, 0]].map(([x, y]) => [FACE[0] + x!, FACE[1] + y!] as const);
const HOME = [0, -0.72] as const, PILLS = [[-1.72, 2.85], [1.72, 2.85]] as const;

/** An 8-bit wink for the lights. My own, not from any game. */
const SPRITE = [".............", ".###.....###.", ".###.....#...", ".###.....###.", ".............", "#...........#", ".#.........#.", "..#########.."];
const ICONS = [["#.#", ".#.", "#.#"], ["###", "#.#", "###"], [".#.", "###", ".#."], ["#..", "##.", "###"]];

/** Dot lettering: ordinary text drawn small, then every pixel becomes a dot. */
function dots(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, colour: string) {
  const c = document.createElement("canvas"); c.width = 400; c.height = 14; const t = c.getContext("2d", { willReadFrequently: true })!;
  t.font = "bold 11px monospace"; t.textBaseline = "top"; t.fillText(text, 0, 1); const d = t.getImageData(0, 0, 400, 14).data;
  g.fillStyle = colour;
  for (let j = 0; j < 14; j++) for (let i = 0; i < 400; i++) if (d[(j * 400 + i) * 4 + 3]! > 110) { g.beginPath(); g.arc(x + i * px, y + j * px, px * 0.42, 0, 7); g.fill(); }
}
/** Artwork laid flat over the whole front, at 120 pixels to the centimetre. */
function art(base: string, draw: (g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number) => void) {
  const c = document.createElement("canvas"); c.width = 2040; c.height = 1320; const g = c.getContext("2d")!;
  g.fillStyle = base; g.fillRect(0, 0, 2040, 1320); draw(g, (x) => (x + 8.5) * 120, (y) => 1320 - (y + 6.5) * 120);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function controller(): Promise<THREE.Group> {
  const M = (o: THREE.MeshPhysicalMaterialParameters & { name: string }) => new THREE.MeshPhysicalMaterial(o);
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = {
    clear: M({ name: "clear shell", color: "#ffffff", roughness: 0.04, transmission: 1, thickness: 0.12, ior: 1.46 }),
    cap: M({ name: "clear caps", color: "#f4f6f8", roughness: 0.08, transmission: 1, thickness: 0.3, ior: 1.46 }),
    white: M({ name: "white frame", roughness: 0.52, map: art("#e9e9e6", (g, X, Y) => {
      g.strokeStyle = "#c4c4c0"; g.lineWidth = 3;
      for (const [x, y, r] of [[...STICKS[0], 1.62], [...STICKS[1], 1.62], [...PAD, 1.62], [...FACE, 1.86], [...MATRIX, 1.46]] as const) { g.beginPath(); g.arc(X(x), Y(y), r * 120, 0, 7); g.stroke(); }
      dots(g, "CONTROLLER (1)", X(-0.97), Y(-1.36), 2.55, "#1b1b1c"); dots(g, "L", X(-6.55), Y(0.5), 6, "#1b1b1c"); dots(g, "R", X(6.2), Y(0.5), 6, "#1b1b1c");
      g.fillStyle = "#8b8b88"; g.font = "15px monospace"; g.fillText("CONCEPT 001", X(3.65), Y(-0.3)); g.fillText("HALL SENSOR", X(-4.7), Y(-0.02)); g.fillText("3.7V 1200MAH", X(4.1), Y(-0.55));
    }) }),
    grey: M({ name: "grey frame", color: "#a9abad", roughness: 0.5 }),
    back: M({ name: "back shell", color: "#dcdcd9", roughness: 0.62 }),
    rubber: M({ name: "black rubber", color: "#141416", roughness: 0.92 }),
    black: M({ name: "black plastic", color: "#1a1a1c", roughness: 0.4 }),
    steel: M({ name: "steel", color: "#c9ccd1", metalness: 1, roughness: 0.28 }),
    copper: M({ name: "copper", color: "#c47a4a", metalness: 1, roughness: 0.32 }),
    red: M({ name: "red", color: "#d71921", roughness: 0.35 }),
    light: M({ name: "lights on", color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.6, roughness: 0.5 }),
    off: M({ name: "lights off", color: "#3a3a3d", roughness: 0.6 }),
    board: M({ name: "circuit board", roughness: 0.5, map: art("#17191b", (g, X, Y) => {
      g.strokeStyle = "#2f3438"; g.lineWidth = 3; g.lineCap = "round";
      for (let i = 0; i < 420; i++) { let x = rnd() * 2040, y = rnd() * 1320; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { const a = Math.round(rnd() * 8) * PI / 4, l = 20 + rnd() * 90; x += cos(a) * l; y += sin(a) * l; g.lineTo(x, y); } g.stroke(); g.fillStyle = "#b08d57"; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
      void X; void Y;
    }) }),
  };
  const root = new THREE.Group(); root.name = "controller";
  const group = (name: string) => { const g = new THREE.Group(); g.name = name; root.add(g); return g; };
  const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, name = "") => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.name = name; g.add(o); return o; };
  const disc = (r: number, h: number, seg = 48, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg).rotateX(PI / 2);
  const lathe = (p: number[][], seg = 72) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg).rotateX(PI / 2);
  const holes = (d: number, x: number, y: number, list: readonly (readonly [number, number, number])[], k = 0.07) => { for (const [cx, cy, r] of list) d = smax(d, r - hypot(x - cx, y - cy), k); return d; };
  const lo = [-8.4, -6.4, -2.4], hi = [8.4, 4.0, 2.0];

  // Clear front, with rolled lips round every opening.
  const front: F = (x, y, z) => {
    const d = D(x, y, z); if (abs(d) > 0.7) return abs(d);
    let s = smax(smax(d, -(d + 0.17), 0.05), 0.03 - z, 0.05);
    s = holes(s, x, y, [[...STICKS[0], 1.2], [...STICKS[1], 1.2], [...PAD, 1.24], [...HOME, 0.36], ...FACES.map(([a, b]) => [a, b, 0.47] as const)], 0.09);
    for (const [a, b] of PILLS) s = smax(s, -box2(x - a, y - b, 0.36, 0.15, 0.15), 0.06);
    return s;
  };
  // Back: same wall, ribs inside, bars of grip on the handles.
  const back: F = (x, y, z) => {
    const d = D(x, y, z); if (d > 0.7) return d;
    const fade = min(1, max(0, (-1.2 - y) * 2)) * min(1, max(0, (-0.45 - z) * 3)), grip = fade * 0.035 * (0.5 + 0.5 * cos((y + abs(x) * 0.35) * 13));
    let s = smax(smax(d + grip, -(d + 0.2), 0.05), z + 0.03, 0.05);
    const rib = max(min(abs(abs(x) - 3.3), abs(y - 0.4)) - 0.05, d + 0.1, z + 0.75); s = min(s, rib);
    return s;
  };
  const inside = (x: number, y: number, z: number, inset: number, z0: number, half: number, r = 0.05) => smax(D(x, y, z0) + inset, abs(z - z0) - half, r);
  const gap = (x: number, y: number) => min(abs(abs(x) - 3.35 + (y > 0.55 ? 0 : 0.0)) + (y < 0.35 ? 9 : 0), abs(y - 0.42) + (abs(x) < 3.35 ? 9 : 0), abs(abs(x) - 1.55) + (y > 0.4 ? 9 : 0));
  const frame: F = (x, y, z) => {
    if (abs(z - 0.62) > 0.4) return abs(z - 0.62);
    let s = inside(x, y, z, 0.62, 0.62, 0.1, 0.06);
    s = holes(s, x, y, [[...STICKS[0], 1.46], [...STICKS[1], 1.46], [...PAD, 1.46], [...FACE, 1.7], [...MATRIX, 1.34], [...HOME, 0.42]]);
    s = smax(s, 0.075 - gap(x, y), 0.05);
    s = smax(s, -2.5 - y, 0.1);
    // Slots, a finned block and shallow pockets, so the plates look made for something.
    if (abs(x) > 5.0 && y < -0.3 && y > -1.9) s = smax(s, 0.06 - abs((((y + 9) % 0.3) + 0.3) % 0.3 - 0.15) - max(0, abs(abs(x) - 5.95) - 0.55) * 3, 0.03);
    s = smax(s, -max(box2(abs(x) - 2.45, y - 2.55, 0.62, 0.42, 0.12), 0.66 - z), 0.03);
    return s;
  };
  const board: F = (x, y, z) => { if (abs(z - 0.28) > 0.3) return abs(z - 0.28); return smax(smax(inside(x, y, z, 0.42, 0.28, 0.06), -2.9 - y, 0.1), 1.0 - hypot(x - STICKS[0][0], y - STICKS[0][1]), 0.04); };
  const pad: F = (x, y, z) => { const c = smin(box2(x, y, 0.98, 0.33, 0.1), box2(x, y, 0.33, 0.98, 0.1), 0.12), r = hypot(x, y), top = 0.34 + r * r * 0.1 - 0.12 * max(0, 0.3 - r); return smax(smax(c, z - top, 0.09), -z - 0.5, 0.04); };
  const bumper: F = (x, y, z) => { const d = D(x, y, z); return smax(smax(smax(d - 0.07, -(d + 0.24), 0.05), 2.6 - y - 0.02 * abs(x), 0.08), smax(smax(2.35 - x, abs(z - 0.02) - 0.62, 0.1), x - 6.75, 0.15), 0.08); };
  const trigger: F = (x, y, z) => { const u = y - 3.05, w = z + 1.5, bow = 0.16 * (x - 4.7) ** 2 * 0.35; return smax(box3(x - 4.7, u + bow, w, 1.12, 0.95, 0.95, 0.42), 1.55 - hypot(w + 1.55, u - 1.0), 0.25); };

  const [fg, bg, wg, pg, dg, ug, tg] = await Promise.all([
    sculpt(front, lo, hi, 0.062, 42000), sculpt(back, lo, hi, 0.066, 30000), sculpt(frame, [-7.6, -3.1, 0.38], [7.6, 3.6, 0.88], 0.045, 26000), sculpt(board, [-7.8, -3.3, 0.1], [7.8, 3.7, 0.46], 0.06, 4000),
    sculpt(pad, [-1.2, -1.2, -0.62], [1.2, 1.2, 0.7], 0.035, 5000), sculpt(bumper, [2.0, 1.2, -0.9], [7.4, 4.0, 0.9], 0.05, 5000), sculpt(trigger, [3.2, 1.6, -3.1], [6.2, 4.4, -0.2], 0.055, 4000),
  ]);
  const flip = (g: THREE.BufferGeometry) => { const o = g.clone().scale(-1, 1, 1), i = o.index!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } return o; };

  put(group("Front shell"), fg, m.clear);
  put(group("Back shell"), bg, m.back);
  const skeleton = group("Skeleton"), electronics = group("Circuit board"), power = group("Battery"), sticks = group("Sticks"), face = group("Face buttons"), dpad = group("Direction pad"), lights = group("Lights"), motors = group("Motors"), shoulder = group("Shoulder buttons"), menu = group("Menu buttons");

  put(skeleton, wg, m.white);
  const slot = mergeGeometries([new THREE.BoxGeometry(0.17, 0.035, 0.02), new THREE.BoxGeometry(0.035, 0.17, 0.02)])!, head = lathe([[0, 0.05], [0.09, 0.05], [0.13, 0.025], [0.13, -0.05]], 28);
  for (const [x, y] of [[-6.7, 2.2], [6.7, 2.2], [-3.0, 3.0], [3.0, 3.0], [-6.2, 0.0], [6.2, 0.0], [-4.3, -1.4], [4.3, -1.4], [-0.72, 0.0], [0.72, 0.0]] as const) { put(skeleton, head, m.steel, x, y, 0.75); put(skeleton, slot, m.black, x, y, 0.8).rotation.z = x * 3 + y; }
  // Two flat ribbons run from the board down into the grips.
  for (const s of [-1, 1]) {
    const path = new THREE.CatmullRomCurve3([[4.9, -1.9, 0.5], [5.35, -2.5, 0.72], [5.9, -3.1, 0.42], [6.25, -3.6, 0.1]].map(([x, y, z]) => new THREE.Vector3(x! * s, y, z))), g = new THREE.PlaneGeometry(1, 1, 7, 40), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, c = path.getPointAt(t); p.setXYZ(i, c.x + p.getX(i) * 0.62, c.y + p.getX(i) * 0.25 * s, c.z); } g.computeVertexNormals();
    const o = put(skeleton, g, m.black); o.material = (m.black.clone() as THREE.MeshPhysicalMaterial); o.material.side = THREE.DoubleSide; o.material.name = "ribbon";
  }

  put(electronics, pg, m.board);
  const chips: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], tins: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) tins.push(new RoundedBoxGeometry(1.1, 0.72, 0.16, 3, 0.04).translate(2.45 * s, 2.55, 0.66));
  chips.push(new RoundedBoxGeometry(0.62, 0.36, 0.06, 2, 0.02).translate(-2.45, 2.55, 0.76), new RoundedBoxGeometry(0.36, 0.36, 0.06, 2, 0.02).translate(2.3, 2.55, 0.76));
  for (let i = 0; i < 90; i++) { const a = rnd() * PI * 2, w = [[...FACE, 1.52], [...PAD, 1.36], [...STICKS[1], 1.36]][i % 3]!; caps.push(new THREE.BoxGeometry(0.11, 0.055, 0.06).rotateZ(a).translate(w[0]! + cos(a) * w[2]!, w[1]! + sin(a) * w[2]!, 0.37)); }
  put(electronics, mergeGeometries(chips)!, m.black); put(electronics, mergeGeometries(caps)!, m.copper); put(electronics, mergeGeometries(tins)!, m.steel);
  const usb = new THREE.Shape(); usb.absarc(-0.32, 0, 0.17, PI / 2, PI * 1.5); usb.absarc(0.32, 0, 0.17, -PI / 2, PI / 2); const bore = new THREE.Path(); bore.absarc(-0.32, 0, 0.125, PI / 2, PI * 1.5); bore.absarc(0.32, 0, 0.125, -PI / 2, PI / 2); usb.holes.push(bore);
  put(electronics, new THREE.ExtrudeGeometry(usb, { depth: 0.8, bevelEnabled: false, curveSegments: 16 }).rotateX(-PI / 2), m.steel, 0, 2.76, 0.02);

  put(power, new RoundedBoxGeometry(4.4, 2.5, 0.66, 5, 0.14), m.grey, 0, 0.5, -0.42); put(power, new RoundedBoxGeometry(4.42, 0.4, 0.68, 4, 0.12), m.black, 0, 1.45, -0.42); put(power, new THREE.BoxGeometry(0.34, 0.34, 0.02), m.red, -1.75, 0.0, -0.08);

  // A stick: gimbal box, white stem, and a dished rubber cap with a knurled edge.
  const dish = lathe([[0, 0.62], [0.35, 0.63], [0.62, 0.69], [0.76, 0.755], [0.84, 0.755], [0.89, 0.69], [0.9, 0.5], [0.84, 0.42], [0.4, 0.36], [0, 0.36]], 96), knurl: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * PI * 2; knurl.push(new THREE.BoxGeometry(0.035, 0.045, 0.2).rotateZ(a).translate(cos(a) * 0.9, sin(a) * 0.9, 0.59)); }
  const nubs = mergeGeometries(knurl)!, stem = lathe([[0, 0.4], [0.34, 0.4], [0.32, 0.1], [0.5, -0.12], [0.82, -0.3], [1.0, -0.52], [0.96, -0.54], [0, -0.54]], 72);
  for (const [x, y] of STICKS) {
    const o = new THREE.Group(); o.position.set(x, y, 1.18); sticks.add(o);
    put(o, dish, m.rubber); put(o, nubs, m.rubber); put(o, stem, m.white.clone()).material = m.back; put(o, new THREE.TorusGeometry(0.66, 0.02, 10, 72), m.red, 0, 0, 0.71).visible = x < 0;
    put(o, new RoundedBoxGeometry(1.72, 1.72, 0.42, 4, 0.08), m.steel, 0, 0, -0.76); for (const [a, b] of [[1.02, 0], [0, 1.02]] as const) put(o, new RoundedBoxGeometry(a ? 0.4 : 0.8, a ? 0.8 : 0.4, 0.36, 3, 0.05), m.copper, a, b, -0.72);
  }

  // Clear caps with an 8-bit sign lit up inside each.
  const cap = lathe([[0, 0.36], [0.3, 0.35], [0.39, 0.31], [0.425, 0.22], [0.425, -0.18], [0, -0.18]], 56), px = new RoundedBoxGeometry(0.115, 0.115, 0.05, 2, 0.015);
  put(face, disc(1.62, 0.1, 80), m.black, ...FACE, 0.6);
  FACES.forEach(([x, y], i) => {
    put(face, cap, m.cap, x, y, 1.27); put(face, lathe([[0.44, 0.1], [0.5, 0.1], [0.5, -0.24], [0.44, -0.24]], 56), m.back, x, y, 0.94);
    put(face, disc(0.4, 0.06, 40), m.black, x, y, 1.0); const on: THREE.BufferGeometry[] = []; ICONS[i]!.forEach((row, r) => [...row].forEach((c, q) => { if (c === "#") on.push(px.clone().translate((q - 1) * 0.14, (1 - r) * 0.14, 0)); })); put(face, mergeGeometries(on)!, i === 1 ? new THREE.MeshPhysicalMaterial({ name: "red light", color: "#ff2a30", emissive: "#ff1c24", emissiveIntensity: 1.5 }) : m.light, x, y, 1.05);
  });

  put(dpad, dg, m.back, ...PAD, 1.24); put(dpad, disc(1.32, 0.12, 72), m.black, ...PAD, 0.66); put(dpad, disc(0.09, 0.03, 24), m.red, PAD[0], PAD[1], 1.55);

  // The lights: a round screen of square pixels, broken rings round the sticks, a bar on each side.
  const N = 23, pitch = 0.105, sq = new THREE.BoxGeometry(0.082, 0.082, 0.04), lit: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i - 11) * pitch, y = (11 - j) * pitch; if (hypot(x, y) > 1.19) continue; const on = SPRITE[j - 7]?.[i - 5] === "#"; (on ? lit : dark).push(sq.clone().translate(x, y, 0)); }
  put(lights, disc(1.28, 0.16, 96), m.black, ...MATRIX, 0.62); put(lights, lathe([[1.27, 0.12], [1.33, 0.12], [1.33, -0.1], [1.27, -0.1]], 96), m.steel, ...MATRIX, 0.64);
  put(lights, mergeGeometries(lit)!, m.light, ...MATRIX, 0.72); put(lights, mergeGeometries(dark)!, m.off, ...MATRIX, 0.71);
  const arc = (r: number, w: number, a: number, b: number) => { const s = new THREE.Shape(), c = (a + b) / 2; void c; s.absarc(0, 0, r + w, a, b, false); s.absarc(cos(b) * r, sin(b) * r, w, b, b + PI, false); s.absarc(0, 0, r - w, b, a, true); s.absarc(cos(a) * r, sin(a) * r, w, a + PI, a + PI * 2, false); return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 48 }); };
  put(lights, arc(1.52, 0.045, 0.7, 4.3), m.light, ...STICKS[0], 0.71); put(lights, arc(1.52, 0.045, -2.2, 0.75), m.light, ...STICKS[1], 0.71); put(lights, arc(1.77, 0.045, -0.95, 1.0), m.light, ...FACE, 0.71);
  put(lights, new RoundedBoxGeometry(0.72, 0.09, 0.07, 3, 0.035), m.light, -5.95, -2.12, 0.74); put(lights, new RoundedBoxGeometry(0.72, 0.09, 0.07, 3, 0.035), m.light, 5.95, -2.12, 0.74);

  const can = disc(0.62, 0.8, 56), coil = new THREE.TorusGeometry(0.47, 0.05, 12, 56), weight = new THREE.CylinderGeometry(0.52, 0.52, 0.2, 40, 1, false, 0, PI).rotateX(PI / 2);
  for (const s of [-1, 1]) { const o = new THREE.Group(); o.position.set(6.3 * s, -3.75, -0.5); motors.add(o); put(o, can, m.steel); for (const z of [0.42, 0.46]) put(o, coil, m.copper, 0, 0, z); put(o, weight, m.steel, 0, 0, 0.56).rotation.z = 0.6 * s; put(o, disc(0.1, 0.4, 24), m.steel, 0, 0, 0.55); put(o, new RoundedBoxGeometry(1.5, 0.3, 0.9, 3, 0.06), m.black, 0, -0.1, -0.12); }

  put(shoulder, ug, m.black); put(shoulder, flip(ug), m.black); put(shoulder, tg, m.back); put(shoulder, flip(tg), m.back);

  put(menu, lathe([[0, 0.12], [0.26, 0.11], [0.31, 0.07], [0.32, -0.5], [0, -0.5]], 48), m.red, ...HOME, 1.36);
  for (const [x, y] of PILLS) put(menu, new RoundedBoxGeometry(0.62, 0.22, 0.5, 4, 0.1), m.rubber, x, y, 1.1);
  return root;
}
