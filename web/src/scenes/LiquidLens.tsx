import { useEffect, useRef } from "react";
import * as THREE from "three";
import { prefersStill, useFrame, type Colours, type Progress, prepare } from "./Scene";

interface Props { word: string; line?: string; colours: Colours; progress: Progress }

let FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';
const DROPS = 5;

const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Units: the screen is one tall, with the origin in the middle.
const FRAG = /* glsl */ `
  uniform vec2 uRes; uniform vec3 uDrop[${DROPS}]; uniform float uTime, uEdge, uSway, uFlat; uniform vec3 uTouch;
  uniform sampler2D uMap; uniform vec3 uBg, uInk, uAccent, uSecond;
  float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * h * k / 6.0; }
  float drop(vec2 q, float r) { return 0.5 * (dot(q, q) / r - r); } // smooth in the middle, unlike a true distance
  float shape(vec2 p) {
    p += uSway * vec2(sin(p.y * 8.0 + uTime * 1.7) + 0.5 * sin(p.y * 15.0 - uTime * 2.3), cos(p.x * 7.0 - uTime * 1.4) + 0.5 * sin(p.x * 13.0 + uTime * 2.0));
    float d = drop(p - uDrop[0].xy, uDrop[0].z);
    for (int i = 1; i < ${DROPS}; i++) d = blend(d, drop(p - uDrop[i].xy, uDrop[i].z), 0.24);
    return d;
  }
  float height(vec2 p) { float t = 1.0 - clamp(-shape(p) / uEdge, 0.0, 1.0); return uEdge * sqrt(max(0.0, 1.0 - t * t)); }
  vec2 ink(vec2 p) { return texture2D(uMap, vec2(p.x * uRes.y / uRes.x, p.y) + 0.5).rg; }
  vec3 inside(vec2 m) { return mix(mix(uInk, uBg, m.r), uAccent, m.g); }
  float box(vec2 r, vec2 c, vec2 s, float soft) { vec2 q = abs(r - c) - s; return 1.0 - smoothstep(-soft, soft, max(q.x, q.y)); }
  void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    float px = 1.0 / uRes.y, d = shape(p);
    // Outside: the page, with the drop's shadow and the light it bends onto the paper.
    vec3 page = mix(uBg, uInk, ink(p).r);
    float ds = shape(p - vec2(0.018, -0.035));
    page *= 1.0 - 0.42 * exp(-max(ds, 0.0) * 26.0) * (1.0 - uFlat);
    vec3 c = page;
    if (d < px * 1.5) {
      float e = 0.0025, h = height(p);
      vec2 g = vec2(height(p + vec2(e, 0.0)) - height(p - vec2(e, 0.0)), height(p + vec2(0.0, e)) - height(p - vec2(0.0, e))) / (2.0 * e);
      g *= min(1.0, 5.0 / (length(g) + 0.001));
      vec3 n = normalize(vec3(-g, 1.0));
      // Once it covers the screen the surface is flat, so slow swells and the pointer's ripple keep it liquid.
      float far = length(p - uTouch.xy);
      vec2 swell = uFlat * (0.0045 * vec2(sin(p.y * 11.0 + uTime * 1.5) + sin(p.x * 5.0 - uTime), cos(p.x * 9.0 - uTime * 1.3) + cos(p.y * 6.0 + uTime * 0.8))
        + uTouch.z * 0.022 * sin(far * 48.0 - uTime * 9.0) * exp(-far * 6.0) * (p - uTouch.xy) / (far + 0.02));
      vec3 bend; // red, green and blue leave the glass at slightly different angles
      vec3 cr, cg, cb;
      bend = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / 1.39); cr = inside(ink(p + swell * 0.8 + bend.xy / -bend.z * (h + 0.09)));
      bend = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / 1.43); cg = inside(ink(p + swell + bend.xy / -bend.z * (h + 0.09)));
      bend = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / 1.47); cb = inside(ink(p + swell + bend.xy / -bend.z * (h + 0.09)));
      vec3 lens = vec3(cr.r, cg.g, cb.b);
      vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
      float rim = pow(1.0 - n.z, 1.7);
      float turn = 0.5 + 0.5 * sin(atan(n.y, n.x) * 2.0 + uTime * 0.6);
      lens = mix(lens, mix(uAccent, uSecond, turn), clamp(rim * 1.25, 0.0, 0.92));
      float shine = box(r.xy, vec2(-0.5, 0.62), vec2(0.17, 0.12), 0.03) + 0.7 * box(r.xy, vec2(-0.1, 0.72), vec2(0.07, 0.09), 0.03) + 0.35 * box(r.xy, vec2(0.55, -0.6), vec2(0.3, 0.05), 0.08);
      lens += shine * 0.85;
      c = mix(lens, page, smoothstep(-px, px, d));
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

const raw = (c: string) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** Fills a box with the word, as big as it goes, repeated in rows when the word is long. */
function wall(g: CanvasRenderingContext2D, word: string, x: number, y: number, w: number, h: number) {
  g.font = `800 200px ${FONT}`;
  const m = g.measureText(word);
  const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const sx = w / ink, gap = Math.min(w, h) * 0.03;
  const rows = Math.max(1, Math.round((h + gap) / (tall * sx * (w < h ? 2.3 : 1.45) + gap))); // narrow screens get taller letters, not more rows
  const sy = Math.min((h - gap * (rows - 1)) / rows / tall, sx * 3);
  const top = y + (h - rows * tall * sy - (rows - 1) * gap) / 2;
  for (let i = 0; i < rows; i++) {
    g.setTransform(sx, 0, 0, sy, x + m.actualBoundingBoxLeft * sx, top + i * (tall * sy + gap) + m.actualBoundingBoxAscent * sy);
    g.fillText(word, 0, 0);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** Sets a sentence as large as the box allows. */
function setLine(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number) {
  const words = text.split(/\s+/).filter(Boolean);
  for (let s = h; s > 8; s *= 0.96) {
    g.font = `800 ${s}px ${FONT}`;
    g.letterSpacing = `${-0.04 * s}px`;
    const rows: string[] = [];
    for (const word of words) {
      const next = rows.length ? `${rows[rows.length - 1]} ${word}` : word;
      if (rows.length && g.measureText(next).width <= w) rows[rows.length - 1] = next; else rows.push(word);
    }
    if (rows.length * s * 0.95 > h || rows.some((r) => g.measureText(r).width > w)) continue;
    const top = y + (h - rows.length * s * 0.95) / 2;
    rows.forEach((r, i) => g.fillText(r, x, top + (i + 0.76) * s * 0.95));
    break;
  }
  g.letterSpacing = "0px";
}

/** A drop of liquid glass chases the pointer over the word and shows what is written underneath. Scroll floods the screen with it. */
export function LiquidLens({ word, line, colours, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<((p: number, t: number) => void) | null>(null);
  const key = JSON.stringify(colours);

  useEffect(() => {
    const el = host.current!;
    FONT = getComputedStyle(el).fontFamily || FONT;
    const c = JSON.parse(key) as Colours;
    const still = prefersStill();
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ powerPreference: "high-performance" }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.domElement.className = "sc-canvas";
    el.append(renderer.domElement);

    // Red holds the word. Green holds the line, which only shows through the liquid.
    const canvas = document.createElement("canvas");
    const map = new THREE.CanvasTexture(canvas);
    const drops = Array.from({ length: DROPS }, () => new THREE.Vector3());
    const u = {
      uRes: { value: new THREE.Vector2(1, 1) }, uDrop: { value: drops }, uTime: { value: 0 }, uEdge: { value: 0.1 }, uSway: { value: 0.01 }, uFlat: { value: 0 }, uTouch: { value: new THREE.Vector3() }, uMap: { value: map },
      uBg: { value: raw(c.bg) }, uInk: { value: raw(c.ink) }, uAccent: { value: raw(c.accent) }, uSecond: { value: raw(c.second) },
    };
    const quad = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, depthTest: false, depthWrite: false });
    const mesh = new THREE.Mesh(quad, material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const camera = new THREE.Camera();

    let aspect = 1;
    const paint = () => {
      const k = Math.min(2, 2400 / Math.max(el.clientWidth, el.clientHeight, 1));
      const w = (canvas.width = Math.max(2, Math.round(el.clientWidth * k))), h = (canvas.height = Math.max(2, Math.round(el.clientHeight * k)));
      const g = canvas.getContext("2d")!, pad = Math.min(w, h) * 0.055;
      const foot = line ? h * (aspect < 0.8 ? 0.2 : 0.17) : 0;
      g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#f00";
      wall(g, word.toUpperCase(), pad, pad, w - pad * 2, h - pad * 2 - foot);
      g.fillStyle = "#0f0";
      if (line) setLine(g, line, pad, h - pad * 0.8 - foot + pad * 0.6, w - pad * 2, foot - pad * 0.2);
      map.dispose();
      map.needsUpdate = true;
    };
    let was = "";
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h || was === `${w}x${h}`) return;
      was = `${w}x${h}`;
      renderer.setSize(w, h, false);
      renderer.getDrawingBufferSize(u.uRes.value);
      aspect = w / h;
      paint();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    let dead = false;
    void document.fonts.load(`800 100px ${FONT}`, word + (line ?? "")).then(() => { if (!dead) paint(); }, () => {});

    // Each drop is a mass on its own spring. The small ones are looser, so they trail, overshoot and rejoin.
    const at = drops.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
    let px = 0, py = 0, seen = -99, clock = 0, last = 0;
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      px = ((e.clientX - b.left) / b.width - 0.5) * aspect;
      py = 0.5 - (e.clientY - b.top) / b.height;
      seen = clock;
    };
    const gone = () => { seen = -99; };
    if (!still) { el.addEventListener("pointermove", move); el.addEventListener("pointerdown", move); el.addEventListener("pointerleave", gone); }

    const ready = prepare(renderer, scene, camera);
    world.current = (p, time) => {
      if (!ready()) return;
      const t = still ? 2.2 : time;
      clock = time;
      const dt = Math.min(0.033, Math.max(0.001, time - last));
      last = time;
      const small = Math.min(1, aspect * 1.15), grow = ease((p - 0.04) / 0.92);
      const wide = Math.hypot(aspect, 1) / 2;
      const main = 0.17 * small + Math.pow(grow, 2.1) * (wide + 0.3);
      const home = 1 - ease((p - 0.35) / 0.5); // it settles in the middle as it takes over
      const own = { x: Math.sin(t * 0.61) * aspect * 0.33, y: Math.sin(t * 0.83 + 1) * 0.27 };
      const idle = ease((clock - seen - 1.2) / 1.4);
      const tx = (px + (own.x - px) * idle) * home, ty = (py + (own.y - py) * idle) * home;
      const steps = 2;
      for (let s = 0; s < steps; s++) at.forEach((d, i) => {
        const k = i ? 62 - i * 9 : 90, drag = i ? 6.5 - i * 0.6 : 11, h = dt / steps;
        const reach = i ? (main * 0.55 + 0.085 * small) * (0.8 + 0.35 * Math.sin(t * 0.7 + i * 2.1)) : 0, a = t * (0.5 + i * 0.13) + i * 1.7;
        const gx = (i ? at[0]!.x : tx) + Math.cos(a) * reach, gy = (i ? at[0]!.y : ty) + Math.sin(a) * reach;
        if (still) { d.x = i ? gx : tx; d.y = i ? gy : ty; return; }
        d.vx += ((gx - d.x) * k - d.vx * drag) * h;
        d.vy += ((gy - d.y) * k - d.vy * drag) * h;
        d.x += d.vx * h;
        d.y += d.vy * h;
      });
      const speed = Math.min(1, Math.hypot(at[0]!.vx, at[0]!.vy));
      drops.forEach((d, i) => d.set(at[i]!.x, at[i]!.y, i ? (0.075 - i * 0.009) * small + main * 0.22 : main));
      u.uTime.value = t;
      u.uEdge.value = Math.min(main * 0.6, 0.24);
      u.uSway.value = (0.004 + speed * 0.008) * small + grow * 0.006;
      u.uFlat.value = ease((p - 0.55) / 0.35);
      u.uTouch.value.x += (px + (own.x - px) * idle - u.uTouch.value.x) * 0.12;
      u.uTouch.value.y += (py + (own.y - py) * idle - u.uTouch.value.y) * 0.12;
      u.uTouch.value.z = still ? 0 : 1;
      renderer.render(scene, camera);
    };
    return () => {
      dead = true;
      world.current = null;
      ro.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
      el.removeEventListener("pointerleave", gone);
      quad.dispose();
      material.dispose();
      map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [word, line, key]);

  useFrame(host, progress, (p, t) => world.current?.(p, t));
  return <div ref={host} className="sc-host" role="img" aria-label={line ? `${word}. ${line}` : word} style={{ overflow: "hidden" }} />;
}
