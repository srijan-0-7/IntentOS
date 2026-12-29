import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Colours } from "./Scene";
import { finish } from "./surface";

/**
 * STAND-IN PRODUCTS, modelled in code: every edge is rounded, every inner part is a part the real thing has, and the user's own
 * name is printed on them. To show the real product, give the scene a `model`: model.ts loads the GLB instead.
 */
export type Form = "headphones" | "bottle" | "watch" | "device" | "can" | "speaker";
export interface Part {
  name: string; object: THREE.Object3D; home: THREE.Vector3; away: THREE.Vector3;
  /** Extra turn at full spread, so a part tumbles as it leaves and squares up as it lands. */
  spin: THREE.Vector3; rest: THREE.Euler;
  /** Where in the opening (0 to 1) this part starts to leave. */
  from: number;
}
export interface Product { root: THREE.Group; parts: Part[]; /** How it faces the camera shut, then open. */ shut: Turn; open: Turn }
type Turn = [number, number, number];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Ear cups are taller than they are deep. */
const OVAL = 0.86;

/** A profile turned round the local y axis, smoothed through its points. Profiles are listed from the outer face down, so they are read backwards to face outwards. */
function turned(points: [number, number][], steps = 48, around = 128, smooth = true) {
  const raw = points.map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  return new THREE.LatheGeometry(smooth ? new THREE.SplineCurve(raw).getPoints(steps).map((p) => p.set(Math.max(0, p.x), p.y)) : raw, around);
}

/** A flat bar bent along a curve that lies in one plane. `size` gives half width (across the plane) and half thickness. */
function swept(path: (t: number) => THREE.Vector3, across: THREE.Vector3, size: (t: number) => [number, number], steps = 96, sides = 28, power = 0.55) {
  const pos: number[] = [], idx: number[] = [];
  const at = (i: number) => {
    const t = i / steps, e = 1e-3;
    const tangent = path(Math.min(1, t + e)).sub(path(Math.max(0, t - e))).normalize();
    return { p: path(t), out: new THREE.Vector3().crossVectors(across, tangent).normalize(), s: size(t) };
  };
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), power);
  for (let i = 0; i <= steps; i++) {
    const { p, out, s } = at(i);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2, q = p.clone().addScaledVector(across, pw(Math.cos(a)) * s[0]).addScaledVector(out, pw(Math.sin(a)) * s[1]);
      pos.push(q.x, q.y, q.z);
      if (i < steps) { const a0 = i * sides + j, b0 = i * sides + ((j + 1) % sides); idx.push(a0, b0, a0 + sides, b0, b0 + sides, a0 + sides); }
    }
  }
  for (const i of [0, steps]) {
    const c = pos.length / 3, p = path(i / steps);
    pos.push(p.x, p.y, p.z);
    for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); if (i) idx.push(c, a, b); else idx.push(c, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function boardTexture(night: string, core: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = night; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = core; g.fillStyle = core; g.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, r0 = 70 + (i % 4) * 26, r1 = 168 + (i % 5) * 14, bend = a + (i % 2 ? 0.16 : -0.12);
    g.beginPath(); g.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
    g.lineTo(256 + Math.cos(a) * (r0 + 40), 256 + Math.sin(a) * (r0 + 40)); g.lineTo(256 + Math.cos(bend) * r1, 256 + Math.sin(bend) * r1); g.stroke();
    g.beginPath(); g.arc(256 + Math.cos(bend) * r1, 256 + Math.sin(bend) * r1, 6, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}


type Add = (name: string, side: number, o: THREE.Object3D, parent: THREE.Object3D, away: THREE.Vector3, from: number, spin?: THREE.Vector3) => THREE.Object3D;
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, oval = false) => { const x = new THREE.Mesh(g, m); if (oval) x.scale.z = OVAL; x.castShadow = x.receiveShadow = true; return x; };
const ring = (r: number, t: number, m: THREE.Material, oval = false) => { const g = new THREE.TorusGeometry(r, t, 20, 128); g.rotateX(Math.PI / 2); return mesh(g, m, oval); };
const disc = (r: number, h: number, m: THREE.Material, oval = false) => mesh(turned([[0, h / 2], [r - 0.02, h / 2], [r, h / 2 - 0.02], [r, -h / 2 + 0.02], [r - 0.02, -h / 2], [0, -h / 2]], 0, 96, false), m, oval);
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

function materials(c: Colours) {
  const lit = new THREE.Color(c.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
  return {
    // The body takes the opposite of the page, so it stands out; the accent stays inside, where opening it reveals it.
    shell: finish(new THREE.MeshPhysicalMaterial({ color: lit ? mix(c.ink, c.second, 0.12) : mix(c.ink, c.second, 0.06), roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.16 }), "satin"),
    core: finish(new THREE.MeshPhysicalMaterial({ color: c.accent, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.3, side: THREE.DoubleSide, emissive: c.accent, emissiveIntensity: 0.1 }), "satin"),
    seam: new THREE.MeshStandardMaterial({ color: c.accent, emissive: c.accent, emissiveIntensity: 0.55, roughness: 0.4 }),
    steel: finish(new THREE.MeshStandardMaterial({ color: "#c9cbd0", roughness: 0.24, metalness: 1 }), "metal"),
    tinted: finish(new THREE.MeshStandardMaterial({ color: mix(c.second, "#ffffff", 0.12), roughness: 0.3, metalness: 0.45 }), "metal"),
    copper: finish(new THREE.MeshStandardMaterial({ color: "#d98748", roughness: 0.3, metalness: 1 }), "metal"),
    dark: finish(new THREE.MeshPhysicalMaterial({ color: "#36373c", roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5 }), "satin"),
    pad: finish(new THREE.MeshPhysicalMaterial({ color: "#2b2b30", roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(c.second), clearcoat: 0.18, clearcoatRoughness: 0.6 }), "fabric"),
    chip: new THREE.MeshStandardMaterial({ color: "#101014", roughness: 0.45 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.03, transmission: 1, thickness: 0.5, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.02, attenuationColor: new THREE.Color(c.second), attenuationDistance: 6 }),
  };
}
type Mats = ReturnType<typeof materials>;

/** A picture drawn once and wrapped on a surface: labels, screens, dials. */
function picture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w; el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
let family = "system-ui, sans-serif";
/** The page's lettering, so the name on the product matches the headline. */
export const letterIn = (font: string) => { family = font || family; };
/** Sets type as large as the width allows. */
const setType = (g: CanvasRenderingContext2D, word: string, width: number, max: number, weight = 800) => {
  let size = max;
  do g.font = `${weight} ${size}px ${family}`; while (g.measureText(word).width > width && (size -= 4) > 12);
  return size;
};

function headphones(c: Colours, m: Mats, root: THREE.Group, add: Add) {
  const { shell, core, seam, steel, tinted, copper, dark, pad, chip } = m;
  const deep = `#${mix(c.second, "#000000", 0.72).getHexString()}`;
  const board = new THREE.MeshStandardMaterial({ map: boardTexture(deep, c.accent), roughness: 0.5 });

  // Headband: a flat strip of shell over a quilted pad.
  const arch = (rx: number, ry: number, y0: number, a0: number, a1: number) => (t: number) => {
    const a = a0 + (a1 - a0) * t, c = Math.cos(a), s = Math.max(0, Math.sin(a));
    return V(Math.sign(c) * Math.pow(Math.abs(c), 0.78) * rx, y0 + Math.pow(s, 0.86) * ry, 0);
  };
  const Z = V(0, 0, 1);
  const band = group(
    mesh(swept(arch(1.5, 1.3, 1.12, Math.PI, 0), Z, (t) => [0.15 + 0.09 * Math.sin(t * Math.PI), 0.042], 140), shell),
    mesh(swept(arch(1.455, 1.25, 1.12, Math.PI, 0), Z, (t) => [0.145 + 0.09 * Math.sin(t * Math.PI), 0.014], 140, 16), seam),
  );
  add("Headband", 0, band, root, V(0, 0.72, 0), 0.04);
  const quilt = mesh(swept(arch(1.36, 1.13, 1.12, Math.PI * 0.86, Math.PI * 0.14), Z, (t) => {
    const e = Math.pow(Math.sin(Math.min(1, Math.max(0, t)) * Math.PI), 0.3), q = 1 - 0.2 * Math.pow(Math.abs(Math.cos(t * Math.PI * 9)), 8);
    return [0.27 * e * (0.92 + 0.08 * q) + 0.001, 0.088 * e * q + 0.001];
  }, 220, 28, 0.8), pad);
  add("Pad", 0, quilt, root, V(0, 0.3, 0), 0.12);

  for (const s of [-1, 1] as const) {
    // Slider: a steel blade from the band down to the fork.
    const blade = mesh(new RoundedBoxGeometry(0.05, 0.62, 0.17, 4, 0.024), steel);
    const ticks = Array.from({ length: 5 }, (_, i) => { const m = mesh(new THREE.BoxGeometry(0.054, 0.008, 0.07), chip); m.position.y = 0.16 - i * 0.05; return m; });
    const slider = group(blade, ...ticks);
    slider.position.set(s * 1.5, 1.08, 0);
    add("Slider", s, slider, root, V(s * 0.42, 0.52, 0), 0.08);

    // Fork: half a hoop that carries the cup on two pivots.
    const fork = group(
      mesh(swept((t) => { const a = Math.PI * t; return V(0, Math.sin(a) * 1.02, Math.cos(a) * 0.86); }, V(1, 0, 0), (t) => [0.075 - 0.02 * Math.abs(t - 0.5), 0.036], 96, 24), tinted),
      ...[-1, 1].map((z) => { const g = new THREE.CylinderGeometry(0.075, 0.075, 0.13, 40); g.rotateX(Math.PI / 2); const m = mesh(g, steel); m.position.set(0, 0, z * 0.83); return m; }),
    );
    fork.position.set(s * 1.5, -0.18, 0);
    add("Fork", s, fork, root, V(s * 0.42, 0.88, 0), 0.1);

    const cup = new THREE.Group();
    cup.position.set(s * 1.5, -0.18, 0);
    cup.rotation.z = -s * Math.PI / 2; // local +y points away from the head
    root.add(cup);

    // Cap
    const capProfile: [number, number][] = [[0, 0.3], [0.16, 0.302], [0.4, 0.31], [0.55, 0.3], [0.66, 0.26], [0.75, 0.18], [0.8, 0.09], [0.805, 0.045]];
    const cap = new THREE.Group();
      cap.add(mesh(turned(capProfile), shell, true), ring(0.43, 0.011, tinted, true));
      cap.children[1]!.position.y = 0.31;
      const dot = disc(0.105, 0.03, seam); dot.position.y = 0.305; // the cut end of a bone: the brand mark
      const rim = ring(0.122, 0.012, steel); rim.position.y = 0.312;
      cap.add(dot, rim);
    cap.add(mesh(turned(capProfile.map(([x, y]) => [x * 0.965, y - 0.03])), core, true));
    add("Cap", s, cap, cup, V(0, 3.05, 0), 0, V(0, 0.9, 0.1));

    // The line of core you can see before anything opens.
    const line = ring(0.803, 0.014, seam, true); line.position.y = 0.035;
    add("Seam", s, line, cup, V(0, 2.72, 0), 0.06);

    // Chamber: shell outside, core inside.
    const bowl = group(
      mesh(turned([[0.8, 0.025], [0.8, -0.06], [0.775, -0.15], [0.72, -0.2]]), shell, true),
      mesh(turned([[0.77, 0.03], [0.765, -0.06], [0.74, -0.14], [0.5, -0.17], [0.3, -0.175]]), core, true),
      ring(0.785, 0.016, core, true),
    );
    bowl.children[2]!.position.y = 0.025;
    add("Chamber", s, bowl, cup, V(0, 2.3, 0), 0.14, V(0, -0.5, 0));

    // Board, with a battery on the wireless one.
    const boardParts: THREE.Object3D[] = [disc(0.56, 0.032, chip, true)];
    const face = mesh(new THREE.CircleGeometry(0.555, 96).rotateX(-Math.PI / 2), board, true); face.position.y = 0.0175; boardParts.push(face);
    const chips: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.2 + (i % 4) * 0.075, b = new RoundedBoxGeometry(0.07 + (i % 3) * 0.05, 0.045, 0.07 + (i % 2) * 0.04, 2, 0.008); b.rotateY(i % 2 ? 0 : Math.PI / 4); b.translate(Math.cos(a) * r, 0.04, Math.sin(a) * r * OVAL); chips.push(b); }
    boardParts.push(mesh(mergeGeometries(chips), chip));
    { const cell = mesh(new RoundedBoxGeometry(0.4, 0.09, 0.27, 4, 0.03), tinted); cell.position.set(0, 0.075, 0); boardParts.push(cell); }
    const pcb = group(...boardParts); pcb.position.y = 0.03;
    add("Board", s, pcb, cup, V(0, 1.88, 0), 0.24, V(0.12, 0.8, 0));

    // Magnet: steel cup, ring, and the slot the coil sits in.
    const magnet = group(
      mesh(turned([[0.06, 0.06], [0.36, 0.06], [0.385, 0.045], [0.385, -0.05], [0.37, -0.065], [0.245, -0.065], [0.245, 0.0], [0.205, 0.0], [0.205, -0.065], [0.06, -0.065], [0.06, 0.06]], 0, 96, false), steel),
      ring(0.31, 0.012, tinted),
    );
    magnet.children[1]!.position.y = 0.062; magnet.position.y = -0.03;
    add("Magnet", s, magnet, cup, V(0, 1.42, 0), 0.32, V(0, -0.6, 0));

    // Voice coil: wire on a former.
    const wire = Array.from({ length: 11 }, (_, i) => { const g = new THREE.TorusGeometry(0.222, 0.0085, 10, 96); g.rotateX(Math.PI / 2); g.translate(0, i * 0.0155 - 0.06, 0); return g; });
    const coil = group(mesh(mergeGeometries(wire), copper), mesh(new THREE.CylinderGeometry(0.214, 0.214, 0.21, 80, 1, true), new THREE.MeshStandardMaterial({ color: "#efe3c8", roughness: 0.7, side: THREE.DoubleSide })));
    coil.position.y = -0.08;
    add("Voice coil", s, coil, cup, V(0, 1.08, 0), 0.4);

    // Diaphragm: the core itself. A dome, a cone and a pleated surround.
    const skin = turned([[0, -0.02], [0.1, -0.03], [0.17, -0.055], [0.215, -0.095], [0.225, -0.1], [0.25, -0.078], [0.33, -0.045], [0.41, -0.028], [0.44, -0.035], [0.475, -0.062], [0.51, -0.066], [0.54, -0.04], [0.55, -0.028]], 120, 288);
    const p = skin.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
      const w = THREE.MathUtils.smoothstep(r, 0.24, 0.29) * (1 - THREE.MathUtils.smoothstep(r, 0.4, 0.43));
      const e = THREE.MathUtils.smoothstep(r, 0.44, 0.47) * (1 - THREE.MathUtils.smoothstep(r, 0.52, 0.548));
      p.setY(i, p.getY(i) + w * 0.007 * Math.sin(a * 24 + r * 34) + e * 0.0045 * Math.sin(a * 72));
    }
    skin.computeVertexNormals();
    const film = mesh(skin, new THREE.MeshPhysicalMaterial({ color: c.accent, roughness: 0.3, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.18, side: THREE.DoubleSide, emissive: c.accent, emissiveIntensity: 0.05 }));
    const moving = group(film);
    const driver = group(moving, ring(0.565, 0.024, steel));
    driver.children[1]!.position.y = -0.03; driver.position.y = -0.12;
    add("Diaphragm", s, driver, cup, V(0, 0.76, 0), 0.46);

    // Baffle: the drilled plate that holds the driver.
    const plate = new THREE.Shape().absellipse(0, 0, 0.74, 0.74 * OVAL, 0, Math.PI * 2, false, 0);
    plate.holes.push(new THREE.Path().absarc(0, 0, 0.5, 0, Math.PI * 2, true));
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = 0.6 - 0.035 * Math.pow(Math.sin(a), 2); plate.holes.push(new THREE.Path().absarc(Math.cos(a) * r, Math.sin(a) * r, 0.017, 0, Math.PI * 2, true)); }
    const plateG = new THREE.ExtrudeGeometry(plate, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 64 });
    plateG.rotateX(-Math.PI / 2);
    const baffle = mesh(plateG, dark); baffle.position.y = -0.21;
    add("Baffle", s, baffle, cup, V(0, 0.4, 0), 0.54);

    // Cushion, stitched in core.
    const roll: [number, number][] = Array.from({ length: 41 }, (_, i) => { const a = 0.6 - (i / 40) * Math.PI * 2, pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.72); return [0.605 + pw(Math.cos(a)) * 0.2, pw(Math.sin(a)) * 0.165]; });
    const soft = mesh(turned(roll, 0, 144, false), pad, true);
    const n = 84, stitches = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0065, 0.018, 4, 8), seam, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, -a, "YXZ")); q.setFromUnitVectors(V(0, 1, 0), V(-Math.sin(a), 0, Math.cos(a) * OVAL).normalize()); m4.compose(V(Math.cos(a) * 0.487, -0.146, Math.sin(a) * 0.487 * OVAL), q, V(1, 1, 1)); stitches.setMatrixAt(i, m4); }
    const cushion = group(soft, stitches); cushion.position.y = -0.38;
    add("Cushion", s, cushion, cup, V(0, -0.02, 0), 0.6);

    // Screws leave first and go furthest.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, head = new THREE.CylinderGeometry(0.036, 0.036, 0.022, 24), stem = new THREE.CylinderGeometry(0.015, 0.012, 0.13, 12);
      stem.translate(0, -0.07, 0);
      const slot = mesh(new THREE.BoxGeometry(0.046, 0.006, 0.009), chip); slot.position.y = 0.011;
      const screw = group(mesh(mergeGeometries([head, stem]), steel), slot);
      screw.position.set(Math.cos(a) * 0.665, 0.0, Math.sin(a) * 0.665 * OVAL);
      add("Screw", s, screw, cup, V(Math.cos(a) * (0.55 + (i % 3) * 0.22), 2.62 + (i % 2) * 0.55, Math.sin(a) * (0.6 + (i % 2) * 0.3)), 0.02 * i, V(3.4 + i, 2 * i, 2.6));
    }
  }
}

const NONE = V(0, 0, 0);
/** Teeth round a wheel. */
function gear(r: number, teeth: number, depth = 0.04) {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, k = i % 4 < 2 ? r : r * 0.86; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(k, 0); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.holes.push(new THREE.Path().absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.17, 0, Math.PI * 2, true)); }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 24 });
}
const slabShape = (w: number, h: number, r: number) => {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};
const slab = (w: number, h: number, r: number, d: number, bevel = 0.02) => { const g = new THREE.ExtrudeGeometry(slabShape(w, h, r), { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 28 }); g.translate(0, 0, -d / 2); return g; };
/** A flat picture with rounded corners, uv 0 to 1. */
const sheet = (w: number, h: number, r: number) => { const g = new THREE.ShapeGeometry(slabShape(w, h, r), 28), p = g.getAttribute("position"), uv = g.getAttribute("uv") as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };
const knurl = (r: number, h: number, n: number, m: THREE.Material) => {
  const g = new THREE.CylinderGeometry(r, r, h, n * 4, 1), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), q = Math.hypot(x, z); if (q > r * 0.9) { const k = 1 + 0.018 * Math.cos(Math.atan2(z, x) * n); p.setX(i, x * k); p.setZ(i, z * k); } }
  g.computeVertexNormals();
  return mesh(g, m);
};

function bottle(c: Colours, m: Mats, root: THREE.Group, add: Add, word: string) {
  const glass = mesh(new RoundedBoxGeometry(1.7, 2.1, 0.86, 12, 0.16), m.glass);
  glass.position.y = -0.35; glass.castShadow = false;
  add("Glass", 0, glass, root, V(0, 0, 0), 0.3);
  const juice = new THREE.MeshPhysicalMaterial({ color: c.accent, roughness: 0.08, clearcoat: 1, emissive: c.accent, emissiveIntensity: 0.14 });
  const fill = mesh(new RoundedBoxGeometry(1.34, 1.42, 0.5, 10, 0.12), juice);
  fill.position.y = -0.5;
  add("Perfume", 0, fill, root, V(0, -1.95, 0), 0.34, V(0, 0.5, 0));
  // A metal plaque with the name cut into it reads on any page and in front of any liquid.
  const engraved = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.85, map: picture(1024, 512, (g) => {
    g.fillStyle = "#d3d5da"; g.fillRect(0, 0, 1024, 512); g.fillStyle = "#17171a"; g.textAlign = "center"; g.textBaseline = "middle"; setType(g, word, 860, 230, 700); g.fillText(word, 512, 262);
  }) });
  const front = mesh(sheet(0.8, 0.4, 0.024), engraved); front.position.z = 0.0165;
  const plate = group(mesh(slab(0.79, 0.39, 0.024, 0.012, 0.01), m.steel), front); plate.position.set(0, -0.35, 0.442);
  add("Name", 0, plate, root, V(0, 0, 0.75), 0.2);
  const neck = group(mesh(turned([[0.27, 0.16], [0.29, 0.14], [0.29, -0.12], [0.33, -0.16], [0.36, -0.2], [0, -0.2]], 0, 96, false), m.steel), ring(0.3, 0.022, m.seam));
  neck.position.y = 0.88;
  add("Collar", 0, neck, root, V(0, 0.42, 0), 0.22);
  const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.6, 0), V(0.01, 0, 0.01), V(0.06, -0.6, 0.03), V(0.16, -0.95, 0.05)]), 48, 0.03, 16), m.steel);
  tube.position.y = 0.1;
  add("Tube", 0, tube, root, V(0, 1.3, 0), 0.26);
  const nozzle = group(mesh(turned([[0, 0.13], [0.15, 0.13], [0.17, 0.11], [0.17, -0.1], [0.13, -0.14], [0, -0.14]], 0, 80, false), m.tinted), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 24).rotateX(Math.PI / 2), m.chip));
  nozzle.children[1]!.position.set(0, 0.03, 0.165); nozzle.position.y = 1.12;
  add("Spray", 0, nozzle, root, V(0, 1.1, 0), 0.14, V(0, 1.4, 0));
  const cap = group(mesh(new RoundedBoxGeometry(0.82, 0.86, 0.82, 10, 0.09), m.shell), mesh(new RoundedBoxGeometry(0.835, 0.045, 0.835, 6, 0.02), m.steel));
  cap.children[1]!.position.y = -0.36; cap.position.y = 1.42;
  add("Cap", 0, cap, root, V(0, 1.5, 0), 0, V(0, 0.8, 0.12));
}

function watch(c: Colours, m: Mats, root: THREE.Group, add: Add, word: string) {
  const flat = (o: THREE.Object3D) => { const g = new THREE.Group(); o.rotation.x += Math.PI / 2; g.add(o); return g; };
  const brushed = new THREE.MeshStandardMaterial({ color: "#c4c6cb", roughness: 0.34, metalness: 1 });
  add("Case", 0, group(flat(mesh(turned([[0.96, 0.16], [1.06, 0.13], [1.1, 0.05], [1.1, -0.07], [1.04, -0.15], [0.94, -0.17], [0.94, 0.16]], 0, 144, false), brushed)),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => { const l = mesh(new RoundedBoxGeometry(0.2, 0.52, 0.2, 6, 0.07), brushed); l.position.set(x! * 0.52, y! * 1.05, -0.03); l.rotation.set(y! * 0.22, 0, 0); return l; })), root, V(0, 0, -0.35), 0.3);
  const crown = knurl(0.13, 0.17, 26, m.steel); crown.rotation.z = Math.PI / 2; const cg = group(crown); cg.position.set(1.19, 0, 0);
  add("Crown", 0, cg, root, V(0.6, 0, -0.35), 0.1, V(2, 0, 0));
  for (const s of [-1, 1]) {
    const path = (t: number) => V(0, s * (1.06 + 1.55 * Math.sin(t * 1.25) / Math.sin(1.25)), -0.04 - 0.75 * t * t);
    const strap = mesh(swept(path, V(1, 0, 0), (t) => [0.43 - 0.09 * t, 0.062 - 0.016 * t], 80, 32, 0.4), m.pad);
    const dots = Array.from({ length: 22 }, (_, i) => [-1, 1].map((x) => { const p = path(0.05 + i * 0.043), g = new THREE.CapsuleGeometry(0.007, 0.03, 4, 8); g.rotateX(-s * (0.2 + i * 0.03)); g.translate(x * (0.37 - 0.004 * i), p.y, p.z + 0.058); return g; })).flat();
    add("Strap", s, group(strap, mesh(mergeGeometries(dots), m.seam)), root, V(0, s * 0.55, -0.5), 0.08);
  }
  const back = flat(disc(0.93, 0.04, m.steel)); back.position.z = -0.17;
  add("Back", 0, back, root, V(0, 0, -1.7), 0.02, V(0, 0, 1.2));
  const works = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: "#d9b36a", roughness: 0.28, metalness: 1 });
  works.add(flat(disc(0.86, 0.05, brushed)));
  for (const [r, n, x, y, k] of [[0.34, 36, -0.3, 0.32, 0], [0.24, 26, 0.24, 0.42, 1], [0.3, 32, 0.38, -0.12, 0], [0.18, 20, -0.08, -0.12, 1], [0.27, 30, -0.36, -0.36, 1], [0.14, 16, 0.12, -0.5, 0]] as const) { const w = mesh(gear(r, n), k ? brass : m.steel); w.position.set(x, y, 0.03 + k * 0.035); works.add(w); }
  for (const [x, y] of [[-0.3, 0.32], [0.24, 0.42], [0.38, -0.12], [-0.36, -0.36]] as const) { const j = mesh(new THREE.SphereGeometry(0.035, 20, 12), m.seam); j.position.set(x, y, 0.1); works.add(j); }
  works.position.z = -0.12;
  add("Movement", 0, works, root, V(0, 0, -0.95), 0.16, V(0, 0, -0.9));
  const dial = new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.35, clearcoat: 0.4, map: picture(1024, 1024, (g) => {
    const deep = `#${mix(c.accent, "#000000", 0.62).getHexString()}`, r = g.createRadialGradient(512, 420, 40, 512, 512, 560); r.addColorStop(0, `#${mix(c.accent, "#000000", 0.2).getHexString()}`); r.addColorStop(1, deep);
    g.fillStyle = r; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512);
    for (let i = 0; i < 180; i++) { g.rotate(Math.PI / 90); g.fillStyle = "rgb(255 255 255 / 0.035)"; g.fillRect(-1.5, 0, 3, 512); }
    for (let i = 0; i < 60; i++) { g.fillStyle = "rgb(255 255 255 / 0.85)"; g.fillRect(-2, -478, 4, i % 5 ? 14 : 26); g.rotate(Math.PI / 30); }
    g.fillStyle = "#ffffff"; g.textAlign = "center"; setType(g, word, 330, 64, 700); g.fillText(word, 0, -190);
  }) });
  const face = group(mesh(new THREE.CircleGeometry(0.92, 128), dial), ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, b = mesh(new RoundedBoxGeometry(i % 3 ? 0.035 : 0.055, i % 3 ? 0.17 : 0.23, 0.035, 3, 0.01), m.steel); b.position.set(Math.sin(a) * 0.68, Math.cos(a) * 0.68, 0.02); b.rotation.z = -a; return b; }));
  face.position.z = 0.03;
  add("Dial", 0, face, root, V(0, 0, 0.42), 0.24);
  const hands = new THREE.Group();
  for (const [len, w, a, z, k] of [[0.42, 0.06, -0.95, 0.075, 0], [0.64, 0.045, 0.95, 0.095, 0], [0.74, 0.012, 2.5, 0.112, 1]] as const) { const h = mesh(new RoundedBoxGeometry(w, len + 0.12, 0.014, 3, 0.006), k ? m.seam : m.steel); h.position.set(Math.sin(a) * (len / 2 - 0.05), Math.cos(a) * (len / 2 - 0.05), z); h.rotation.z = -a; hands.add(h); }
  hands.add(flat(disc(0.045, 0.06, m.steel))); hands.children[3]!.position.z = 0.1;
  add("Hands", 0, hands, root, V(0, 0, 0.92), 0.16);
  const bezel = flat(mesh(turned([[0.92, 0.03], [0.96, 0.075], [1.02, 0.06], [1.07, 0], [1.05, -0.03], [0.92, -0.03], [0.92, 0.03]], 0, 144, false), m.steel)); bezel.position.z = 0.17;
  add("Bezel", 0, bezel, root, V(0, 0, 1.3), 0.06);
  const crystal = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transparent: true, opacity: 0.13, clearcoat: 1, clearcoatRoughness: 0 });
  const lens = flat(mesh(turned([[0, 0.05], [0.5, 0.045], [0.86, 0.02], [0.92, -0.01]]), crystal)); lens.position.z = 0.18; lens.children[0]!.castShadow = false;
  add("Crystal", 0, lens, root, V(0, 0, 1.85), 0);
}

function phone(c: Colours, m: Mats, root: THREE.Group, add: Add, word: string) {
  const W = 1.5, H = 3.1, R = 0.27;
  const at = (z: number, ...o: THREE.Object3D[]) => { const g = group(...o); g.position.z = z; return g; };
  const frame = slabShape(W, H, R); frame.holes.push(new THREE.Path(slabShape(W - 0.09, H - 0.09, R - 0.04).getPoints(28).reverse()));
  const fg = new THREE.ExtrudeGeometry(frame, { depth: 0.11, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 5, curveSegments: 28 }); fg.translate(0, 0, -0.055);
  const side = [[0.52, 0.34], [0.05, 0.22], [-0.24, 0.22]].map(([y, h]) => { const b = mesh(new RoundedBoxGeometry(0.03, h!, 0.055, 4, 0.012), m.steel); b.position.set(y! > 0.3 ? W / 2 + 0.02 : -W / 2 - 0.02, y! + 0.3, 0); return b; });
  add("Frame", 0, at(0, mesh(fg, m.steel), ...side), root, V(0, 0, 0), 0.4);
  const camera = new THREE.Group();
  camera.add(mesh(slab(0.72, 0.72, 0.2, 0.05), m.shell));
  for (const [x, y] of [[-0.17, 0.17], [-0.17, -0.17], [0.17, 0]] as const) {
    const lens = group(mesh(new THREE.TorusGeometry(0.135, 0.018, 16, 64), m.steel), mesh(new THREE.CircleGeometry(0.128, 48), m.chip), mesh(new THREE.TorusGeometry(0.075, 0.012, 12, 48), m.tinted), mesh(new THREE.SphereGeometry(0.06, 32, 16), new THREE.MeshPhysicalMaterial({ color: mix(c.second, "#000000", 0.75), roughness: 0.02, metalness: 0.4, clearcoat: 1 })));
    lens.children[0]!.position.z = lens.children[1]!.position.z = lens.children[2]!.position.z = 0.05; lens.children[3]!.scale.z = 0.35; lens.children[3]!.position.z = 0.05;
    lens.position.set(x, y, 0); camera.add(lens);
  }
  camera.rotation.y = Math.PI; camera.position.set(0.3, 1.09, -0.11);
  const mark = mesh(sheet(0.9, 0.3, 0.01), new THREE.MeshStandardMaterial({ transparent: true, metalness: 0.9, roughness: 0.25, map: picture(768, 256, (g) => { g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; setType(g, word, 720, 170, 700); g.fillText(word, 384, 128); }) }));
  mark.rotation.y = Math.PI; mark.position.set(0, -0.1, -0.092); mark.castShadow = false;
  add("Back", 0, at(0, mesh(slab(W - 0.03, H - 0.03, R, 0.03, 0.012), m.shell), mark), root, V(0, 0, -1.7), 0);
  const plate = root.children[1]!; plate.children[0]!.position.z = -0.075;
  add("Camera", 0, at(0, camera), root, V(0, 0, -2.15), 0.02);
  const coil = Array.from({ length: 9 }, (_, i) => new THREE.TorusGeometry(0.28 + i * 0.022, 0.008, 8, 90));
  add("Charging coil", 0, at(-0.05, mesh(mergeGeometries(coil), m.copper)), root, V(0, -0.2, -1.2), 0.12);
  const cell = mesh(slab(0.86, 1.5, 0.08, 0.05), m.dark), tag = mesh(sheet(0.6, 0.3, 0.02), m.core); tag.position.set(0, 0.35, -0.052); tag.rotation.y = Math.PI;
  const cg = at(-0.01, cell, tag); cg.position.x = -0.18; cg.position.y = -0.55;
  add("Battery", 0, cg, root, V(0, 0, -0.72), 0.2);
  const deep = `#${mix(c.second, "#000000", 0.7).getHexString()}`, chips: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) { const b = new RoundedBoxGeometry(0.1 + (i % 3) * 0.09, 0.09 + (i % 2) * 0.12, 0.04, 2, 0.008); b.translate(-0.48 + (i % 5) * 0.24, 0.62 + Math.floor(i / 5) * 0.27, -0.03); chips.push(b); }
  add("Board", 0, at(0.01, mesh(slab(1.26, 0.95, 0.08, 0.02, 0.006).translate(0, 0.88, 0), new THREE.MeshStandardMaterial({ color: deep, roughness: 0.5 })), mesh(mergeGeometries(chips), m.chip), mesh(new RoundedBoxGeometry(0.3, 0.3, 0.045, 3, 0.01).translate(0.38, 1.0, -0.035), m.steel)), root, V(0, 0, -0.62), 0.24);
  const screen = new THREE.MeshBasicMaterial({ toneMapped: false, map: picture(768, 1600, (g) => {
    const b = g.createLinearGradient(0, 0, 768, 1600); b.addColorStop(0, `#${mix(c.second, "#000000", 0.35).getHexString()}`); b.addColorStop(0.55, c.accent); b.addColorStop(1, `#${mix(c.accent, "#000000", 0.55).getHexString()}`);
    g.fillStyle = b; g.fillRect(0, 0, 768, 1600);
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(384 + Math.sin(i) * 90, 980 + i * 60, 620 - i * 60, 420 - i * 46, 0.5, 0, 7); g.fillStyle = `rgb(255 255 255 / ${0.05 + i * 0.012})`; g.fill(); }
    g.fillStyle = "#fff"; g.textAlign = "center"; setType(g, word, 620, 200); g.fillText(word, 384, 520);
  }) });
  add("Display", 0, at(0.056, mesh(slab(W - 0.1, H - 0.1, R - 0.04, 0.012, 0.004), m.chip), (() => { const s = mesh(sheet(W - 0.15, H - 0.15, R - 0.06), screen); s.position.z = 0.012; s.castShadow = false; return s; })()), root, V(0, 0, 0.75), 0.2);
  const cover = mesh(slab(W - 0.04, H - 0.04, R - 0.01, 0.01, 0.01), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transparent: true, opacity: 0.1, clearcoat: 1, clearcoatRoughness: 0 })); cover.castShadow = false;
  add("Glass", 0, at(0.082, cover), root, V(0, 0, 1.55), 0.04);
}

function can(c: Colours, m: Mats, root: THREE.Group, add: Add, word: string) {
  const ink = new THREE.Color(c.accent).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? "#101012" : "#ffffff";
  const art = picture(2048, 1024, (g) => {
    g.fillStyle = c.accent; g.fillRect(0, 0, 2048, 1024);
    g.fillStyle = c.second; for (let i = 0; i < 4; i++) { g.globalAlpha = 0.35 + i * 0.2; g.beginPath(); g.moveTo(0, 1024); for (let x = 0; x <= 2048; x += 16) g.lineTo(x, 720 + i * 72 + Math.sin((x / 2048) * Math.PI * 4 + i * 0.9) * 58); g.lineTo(2048, 1024); g.fill(); } g.globalAlpha = 1;
    g.fillStyle = ink; g.textBaseline = "middle";
    for (const x of [0, 1024]) { g.save(); g.translate(x + 512, 512); g.rotate(-Math.PI / 2); g.textAlign = "center"; const s = setType(g, word, 860, 420); g.fillText(word, 0, 0); g.font = `600 ${Math.round(s * 0.12) + 10}px system-ui`; g.restore(); }
  });
  art.wrapS = THREE.RepeatWrapping;
  const alu = new THREE.MeshStandardMaterial({ color: "#d2d4d8", roughness: 0.22, metalness: 1 });
  const wall: [number, number][] = [[0.7, 1.22], [0.74, 1.16], [0.86, 0.98], [0.88, 0.9], [0.88, -1.12], [0.86, -1.2], [0.72, -1.36], [0.66, -1.38]];
  add("Can", 0, mesh(turned(wall, 0, 160, false), alu), root, V(0, 0, 0), 0.4);
  const sleeve = mesh(new THREE.CylinderGeometry(0.888, 0.888, 2.0, 160, 1, true), new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.34, metalness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide })); sleeve.position.y = -0.11; sleeve.rotation.y = Math.PI / 2;
  add("Print", 0, sleeve, root, V(0, -1.6, 0), 0.24, V(0, 1.6, 0));
  add("Drink", 0, mesh(turned([[0, 0.86], [0.8, 0.86], [0.83, 0.82], [0.83, -1.05], [0.78, -1.14], [0, -1.16]], 0, 128, false), new THREE.MeshPhysicalMaterial({ color: c.accent, roughness: 0.06, clearcoat: 1, emissive: c.accent, emissiveIntensity: 0.12 })), root, V(0, 1.75, 0), 0.2, V(0, 0.8, 0));
  const lid = mesh(turned([[0, 0.0], [0.5, 0.0], [0.56, -0.02], [0.6, -0.05], [0.64, 0.03], [0.69, 0.06], [0.72, 0.03], [0.71, -0.02]], 0, 128, false), alu); lid.position.y = 1.23;
  add("Lid", 0, lid, root, V(0, 2.35, 0), 0.08, V(0.25, 0, 0));
  const t = new THREE.Shape().absellipse(0, 0, 0.17, 0.27, 0, Math.PI * 2, false, 0); t.holes.push(new THREE.Path().absellipse(0, -0.12, 0.09, 0.08, 0, Math.PI * 2, true, 0));
  const tab = mesh(new THREE.ExtrudeGeometry(t, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 40 }).rotateX(-Math.PI / 2), m.seam), tg = group(tab); tg.position.set(0, 1.25, 0.08);
  add("Tab", 0, tg, root, V(0, 2.75, 0), 0, V(0.9, 1.6, 0));
}

function speaker(c: Colours, m: Mats, root: THREE.Group, add: Add, word: string) {
  const weave = picture(512, 512, (g) => { g.fillStyle = `#${mix(c.accent, "#000000", 0.12).getHexString()}`; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { g.fillStyle = (x + y) % 2 ? "rgb(255 255 255 / 0.13)" : "rgb(0 0 0 / 0.22)"; g.beginPath(); g.ellipse(x * 8 + 4, y * 8 + 4, 4.2, 2.6, (x + y) % 2 ? 0.7 : -0.7, 0, 7); g.fill(); } });
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(7, 3);
  const cloth = new THREE.MeshPhysicalMaterial({ map: weave, bumpMap: weave, bumpScale: 1.6, roughness: 0.92, sheen: 0.6, sheenColor: new THREE.Color(c.accent), sheenRoughness: 0.5, side: THREE.DoubleSide });
  add("Cloth", 0, mesh(turned([[1.0, 1.05], [1.02, 0.95], [1.02, -0.95], [1.0, -1.05]], 0, 160, false), cloth), root, V(0, -2.35, 0), 0.12, V(0, 1.2, 0));
  add("Body", 0, group(mesh(turned([[0.55, 1.0], [0.94, 1.0], [0.97, 0.96], [0.97, -0.96], [0.94, -1.0], [0.55, -1.0]], 0, 128, false), m.dark), ...[0.45, -0.45].map((y) => { const r = ring(0.975, 0.018, m.steel); r.position.y = y; return r; })), root, V(0, 0, 0), 0.3);
  const driver = (r: number) => group(mesh(turned([[0, 0.02], [r * 0.25, 0.0], [r * 0.3, -0.05], [r * 0.74, 0.07], [r * 0.8, 0.075], [r * 0.88, 0.11], [r * 0.96, 0.075], [r, 0.06]], 90, 160), m.core), ring(r, 0.035, m.steel), (() => { const b = mesh(turned([[0, -0.1], [r * 0.8, 0.0], [r * 0.84, -0.03], [r * 0.5, -0.24], [r * 0.5, -0.42], [0, -0.43]], 0, 96, false), m.steel); return b; })());
  const woofer = driver(0.7); woofer.position.y = 0.92;
  add("Woofer", 0, woofer, root, V(0, 1.05, 0), 0.18, V(0, 0.6, 0));
  const top = group(mesh(turned([[0, 0.09], [0.86, 0.09], [0.98, 0.06], [1.03, 0.0], [1.03, -0.05], [0.98, -0.08]]), m.shell), ring(0.62, 0.012, m.seam)); top.children[1]!.position.y = 0.092; top.position.y = 1.12;
  const name = mesh(new THREE.CircleGeometry(0.55, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.3, metalness: 0.6, map: picture(1024, 1024, (g) => { g.fillStyle = new THREE.Color(c.ink).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? "#17171a" : "#f4f4f2"; g.textAlign = "center"; g.textBaseline = "middle"; setType(g, word, 860, 260, 700); g.fillText(word, 512, 512); }) })); name.position.y = 0.0935; name.castShadow = false; top.add(name);
  add("Top", 0, top, root, V(0, 2.05, 0), 0, V(0.12, 0.7, 0));
  const foot = group(mesh(turned([[0, 0.07], [0.98, 0.07], [1.03, 0.03], [1.03, -0.03], [0.96, -0.09], [0, -0.09]], 0, 128, false), m.shell), ring(0.8, 0.03, m.pad)); foot.children[1]!.position.y = -0.09; foot.position.y = -1.12;
  add("Foot", 0, foot, root, V(0, -0.75, 0), 0.06);
}

// Tall stacks lean over as they open, so a long row of parts uses the width of the screen.
const MAKE: Record<Form, { build: (c: Colours, m: Mats, root: THREE.Group, add: Add, word: string) => void; shut: Turn; open: Turn }> = {
  headphones: { build: headphones, shut: [0.1, 0.75, 0], open: [0.12, 0.6, 0] }, bottle: { build: bottle, shut: [0.1, -0.35, 0], open: [0.25, -0.55, -1.0] }, watch: { build: watch, shut: [-0.15, -0.3, 0.06], open: [0.12, -1.0, 0] },
  device: { build: phone, shut: [0.05, -0.42, 0.08], open: [0.1, -0.95, 0.06] }, can: { build: can, shut: [0.2, 0.25, 0.12], open: [0.3, 0.2, -1.05] }, speaker: { build: speaker, shut: [0.42, 0.3, 0], open: [0.5, 0.3, -1.05] },
};

export function build(form: Form, c: Colours, word: string): Product {
  const root = new THREE.Group(), parts: Part[] = [];
  const add: Add = (name, _side, o, parent, away, from, spin = NONE) => { parent.add(o); parts.push({ name, object: o, home: o.position.clone(), away, spin, rest: o.rotation.clone(), from }); return o; };
  MAKE[form].build(c, materials(c), root, add, word);
  return { root, parts, shut: MAKE[form].shut, open: MAKE[form].open };
}

const heavy = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 4)); // leaves hard, arrives slowly

/** Spreads the parts. `open` runs 0 to 1; each part has its own window inside it. */
export function pose(parts: Part[], open: number) {
  for (const p of parts) {
    const k = heavy((open - p.from * 0.62) / 0.6);
    p.object.position.copy(p.home).addScaledVector(p.away, k);
    p.object.rotation.set(p.rest.x + p.spin.x * k, p.rest.y + p.spin.y * k, p.rest.z + p.spin.z * k);
  }
}

export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const x of [m.material].flat() as THREE.MeshStandardMaterial[]) { for (const v of Object.values(x)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose(); x.dispose(); }
  });
}

/** A photographer's dark room: a big soft box above, strips at the sides, and one low panel in the accent. */
export function studioRoom(c: Colours) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: "#4c4d53", side: THREE.BackSide })));
  // A real soft box is brightest in the middle and falls away to its edges. That falloff is what makes a highlight look photographed.
  const cloth = picture(128, 128, (g) => {
    const d = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const u = Math.abs(x / 63.5 - 1), v = Math.abs(y / 63.5 - 1), edge = (n: number) => { const t = Math.min(1, (1 - n) / 0.22); return t * t * (3 - 2 * t); }, i = (y * 128 + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 255 * (1 - 0.42 * Math.min(1, u * u + v * v)); d.data[i + 3] = 255 * edge(u) * edge(v);
    }
    g.putImageData(d, 0, 0);
  });
  const panel = (w: number, h: number, colour: THREE.ColorRepresentation, power: number, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: cloth, transparent: true, color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); room.add(p);
  };
  const soft = mix(c.second, "#ffffff", 0.55);
  panel(10, 6, "#fffdf9", 10, 1, 9, 4); panel(2.2, 9, "#ffffff", 6, 8, 2, 6); panel(3, 8, "#ffffff", 3.2, -8, 3, 5);
  panel(1.4, 10, soft, 5, -9, 0, -3); panel(8, 1.4, c.accent, 3, -2, -7, 5); panel(3, 7, "#ffffff", 2.5, 0, 2, -10);
  return room;
}
