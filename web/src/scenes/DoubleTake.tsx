import { useEffect, useRef } from "react";
import * as THREE from "three";
import { prefersStill, useFrame, type Colours, type Progress, prepare } from "./Scene";

interface Props { word: string; line?: string; colours: Colours; progress: Progress }

let FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';
/** Slices per word. A tower of several words uses fewer in each. */
const cuts = (floors: number) => (floors === 1 ? 168 : floors === 2 ? 112 : 72);
const GAP = 0.16; // between floors, as a share of a word's height

// The sculpture is cut into thin slices and every slice turns on its own, a little after the one above it.
const VERT = /* glsl */ `
  attribute vec4 aBox;   // x centre, z centre, x size, z size
  attribute float aRow;  // 0 at the top, 1 at the bottom
  uniform float uTurn, uLag, uTime, uStir, uTall, uSlab, uPointer, uPoke; uniform vec2 uWide;
  varying vec3 vN; varying float vOff, vDepth, vRow; varying vec3 vFace;
  void main() {
    float q = clamp(uTurn * (1.0 + uLag) - uLag * aRow, 0.0, 1.0);
    q = q * q * q * (q * (q * 6.0 - 15.0) + 10.0);
    float a = -1.5707963 * q;
    a += uStir * (sin(aRow * 5.0 - uTime * 1.5) * 0.012 + exp(-pow((aRow - uPointer) * 8.0, 2.0)) * 0.1 * uPoke * sin(uTime * 1.9) + exp(-pow((aRow - fract(uTime * 0.16) * 2.2 + 0.4) * 9.0, 2.0)) * 0.11);
    float s = sin(a), c = cos(a);
    float off = abs(sin(2.0 * a)); // 0 whenever a word faces you
    vec2 size = aBox.zw * uWide, mid = aBox.xy * uWide;
    vec3 p = vec3(mid.x + position.x * size.x, (0.5 - aRow) * uTall + position.y * uSlab * mix(1.06, 0.7, min(1.0, off * 1.6)), mid.y + position.z * size.y);
    p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);
    vec3 n = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalMatrix * n; vFace = abs(normal); vOff = off; vRow = aRow;
    vDepth = mv.z / max(uWide.x, uWide.y);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uBg, uInk, uAccent, uSecond;
  varying vec3 vN; varying float vOff, vDepth, vRow; varying vec3 vFace;
  void main() {
    vec3 c = vFace.y > 0.5 ? uSecond : vFace.z > 0.5 ? uInk : uAccent;
    float f = clamp(vN.z, 0.0, 1.0);
    c = mix(c, uBg, (1.0 - f) * 0.35);
    c = mix(c, uBg, clamp(-vDepth, 0.0, 1.0) * smoothstep(0.25, 1.0, vOff) * 0.85); // the far side sinks into the page
    gl_FragColor = vec4(c, 1.0);
  }`;

const raw = (c: string) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The word seen from the side: the longest one in the line that is not the first word again. */
export function otherWord(word: string, line?: string) {
  const all = (line ?? "").split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter((w) => w.length > 2 && w.length < 13 && w.toLowerCase() !== word.toLowerCase());
  return all.sort((a, b) => b.length - a.length)[0] ?? word;
}

type Run = [from: number, to: number];
type Letter = { rows: Run[][] };

/** Each letter as horizontal runs, measured on a canvas. x is a share of the whole word, from -0.5 to 0.5. */
function slice(word: string, count: number): { letters: Letter[]; ratio: number } {
  const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const font = `800 300px ${FONT}`;
  g.font = font;
  const chars = [...word], m = g.measureText(word);
  const left = m.actualBoundingBoxLeft, up = m.actualBoundingBoxAscent;
  const wide = left + m.actualBoundingBoxRight, tall = up + m.actualBoundingBoxDescent;
  const W = Math.min(4000, Math.ceil(wide)), H = count * 3;
  g.canvas.width = W;
  g.canvas.height = H;
  const letters = chars.map((ch, i) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = font;
    const at = left + g.measureText(chars.slice(0, i + 1).join("")).width - g.measureText(ch).width;
    g.clearRect(0, 0, W, H);
    g.setTransform(W / wide, 0, 0, H / tall, 0, 0);
    g.fillText(ch, at, up);
    const data = g.getImageData(0, 0, W, H).data;
    const rows: Run[][] = [];
    for (let r = 0; r < count; r++) {
      const base = (r * 3 + 1) * W, runs: Run[] = [];
      let from = -1;
      for (let k = 0; k <= W; k++) {
        const on = k < W && data[(base + k) * 4 + 3]! > 127;
        if (on && from < 0) from = k;
        if (!on && from >= 0) { runs.push([from / W - 0.5, k / W - 0.5]); from = -1; }
      }
      rows.push(runs);
    }
    return { rows };
  }).filter((l) => l.rows.some((r) => r.length));
  return { letters, ratio: wide / tall };
}

/** Every block is one letter of each word at once: seen from the front it is the first, from the side the second. */
function carve(front: Letter[], side: Letter[], count: number, floors: number) {
  const box: number[] = [], row: number[] = [];
  const n = Math.max(front.length, side.length);
  // A stride that shares no factor with the length scatters the blocks over the floor plan.
  let stride = Math.max(1, Math.round(n * 0.4));
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  while (gcd(stride, n) > 1) stride++;
  for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
    const a = front[k % front.length]!, b = side[((k * stride) % n) % side.length]!;
    for (let r = 0; r < count; r++) {
      const xs = a.rows[r]!, zs = b.rows[r]!;
      for (const [x0, x1] of xs) for (const [z0, z1] of zs) {
        // The side word is read from the right, so it runs away from the viewer.
        box.push((x0 + x1) / 2, -(z0 + z1) / 2, x1 - x0, z1 - z0);
        row.push((f * (1 + GAP) + (r + 0.5) / count) / (floors + (floors - 1) * GAP));
      }
    }
  }
  return { box, row };
}

/** A sculpture that reads as one word from the front and another from the side. Scroll wrings it from one to the other. */
export function DoubleTake({ word, line, colours, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const world = useRef<((p: number, t: number) => void) | null>(null);
  const key = JSON.stringify(colours);
  const other = otherWord(word, line);

  useEffect(() => {
    const el = host.current!, label = text.current!;
    FONT = getComputedStyle(el).fontFamily || FONT;
    const c = JSON.parse(key) as Colours;
    const still = prefersStill();
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.domElement.className = "sc-canvas";
    el.prepend(renderer.domElement);

    const u = {
      uTurn: { value: 0 }, uLag: { value: 1.1 }, uTime: { value: 0 }, uStir: { value: 1 }, uTall: { value: 1 }, uSlab: { value: 1 }, uPoke: { value: 0 }, uPointer: { value: 0.5 }, uWide: { value: new THREE.Vector2(1, 1) },
      uBg: { value: raw(c.bg) }, uInk: { value: raw(c.ink) }, uAccent: { value: raw(c.accent) }, uSecond: { value: raw(c.second) },
    };
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = cube.index;
    geometry.setAttribute("position", cube.getAttribute("position"));
    geometry.setAttribute("normal", cube.getAttribute("normal"));
    const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, -20, 20); // no perspective, or the letters would not line up

    let ratios: [number, number] = [3, 3];
    let aspect = 1, floors = 1;
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      aspect = w / h;
      camera.left = -aspect / 2;
      camera.right = aspect / 2;
      camera.updateProjectionMatrix();
      // Both words share one height. Letters may stretch, up to a point, to fill the screen.
      const room = aspect * 0.9;
      // Where that still leaves a gap, the word is stacked into a tower.
      const natural = room / Math.max(...ratios);
      const want = Math.max(1, Math.min(7, Math.round(0.8 / (natural * (aspect < 0.8 ? 2.5 : 2.1)))));
      if (want !== floors) { floors = want; carveAll(); }
      const stack = floors + (floors - 1) * GAP;
      const tall = Math.min((floors > 1 ? 0.8 : 0.74) / stack, natural * 2.8);
      u.uTall.value = tall * stack;
      u.uSlab.value = tall / cuts(floors);
      u.uWide.value.set(Math.min(room, tall * ratios[0] * 1.15), Math.min(room, tall * ratios[1] * 1.15));
    };
    function carveAll() {
      const count = cuts(floors), a = slice(word.toUpperCase(), count), b = slice(other.toUpperCase(), count);
      if (!a.letters.length || !b.letters.length) return;
      const { box, row } = carve(a.letters, b.letters, count, floors);
      geometry.dispose();
      geometry.setAttribute("aBox", new THREE.InstancedBufferAttribute(new Float32Array(box), 4));
      geometry.setAttribute("aRow", new THREE.InstancedBufferAttribute(new Float32Array(row), 1));
      geometry.instanceCount = row.length;
      ratios = [a.ratio, b.ratio];
    }
    carveAll();
    size();
    let dead = false;
    void document.fonts.load(`800 100px ${FONT}`, word + other).then(() => { if (!dead) { carveAll(); size(); } }, () => {});
    const ro = new ResizeObserver(size);
    ro.observe(el);

    let aim = 0.5;
    const move = (e: PointerEvent) => {
      u.uPoke.value = 1;
      const b = el.getBoundingClientRect();
      aim = 0.5 + ((e.clientY - b.top) / b.height - 0.5) / u.uTall.value;
    };
    if (!still) el.addEventListener("pointermove", move);

    const ready = prepare(renderer, scene, camera);
    world.current = (p, time) => {
      if (!ready()) return;
      const turn = Math.min(1, Math.max(0, (p - 0.1) / 0.72));
      u.uTurn.value = turn;
      u.uTime.value = still ? 0 : time;
      u.uStir.value = still ? 0 : 1;
      u.uPointer.value += (aim - u.uPointer.value) * 0.08;
      const mid = Math.sin(turn * Math.PI);
      mesh.rotation.x = mid * 0.5;
      mesh.position.y = 0.025 * ease((p - 0.75) / 0.2) * (line ? 1 : 0);
      camera.zoom = 1 - mid * 0.16;
      camera.updateProjectionMatrix();
      const show = ease((p - 0.8) / 0.12);
      label.style.opacity = String(show);
      label.style.transform = `translate3d(0, ${(1 - show) * 40}px, 0)`;
      renderer.render(scene, camera);
    };
    return () => {
      dead = true;
      world.current = null;
      ro.disconnect();
      el.removeEventListener("pointermove", move);
      cube.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [word, other, line, key]);

  useFrame(host, progress, (p, t) => world.current?.(p, t));
  return (
    <div ref={host} className="sc-host" role="img" aria-label={line ? `${word}. ${line}` : word} style={{ overflow: "hidden" }}>
      <p ref={text} aria-hidden="true" style={{ position: "absolute", left: "5vw", right: "5vw", bottom: "5vh", margin: 0, opacity: 0, fontWeight: 700, fontSize: "clamp(1.5rem, 3.4vw, 3.6rem)", lineHeight: 1, letterSpacing: "-0.035em", color: colours.ink, pointerEvents: "none" }}>{line}</p>
    </div>
  );
}
