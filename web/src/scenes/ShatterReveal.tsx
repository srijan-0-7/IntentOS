import { useEffect, useRef } from "react";
import * as THREE from "three";
import { prefersStill, useFrame, type Colours, type Progress, prepare } from "./Scene";

interface Props { word: string; line?: string; colours: Colours; progress: Progress }

let FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';
const FOV = 38;
const EYE = 1 / Math.tan((FOV * Math.PI) / 360); // the sheet is two units tall and exactly fills the view

// Every shard's flight is a pure function of scroll, so scrolling back puts the sheet together again.
const FLIGHT = /* glsl */ `
  attribute vec3 aHome; // centre x, y, distance from the hit
  attribute vec4 aRand;
  uniform float uP, uTime, uEye; uniform vec2 uHit, uPointer;
  mat3 turn(vec3 a, float r) {
    float s = sin(r), c = cos(r), o = 1.0 - c;
    return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c);
  }
  float vCrackAt() { return smoothstep(0.0, 0.16, uP * 6.0 + 0.36 - aHome.z * 1.25 - aRand.w * 0.12); }
  vec3 fly(vec3 local, inout vec3 n) {
    float crack = vCrackAt();
    float go = clamp((uP - 0.14 - aHome.z * 0.15 - aRand.x * 0.22) / 0.5, 0.0, 1.0);
    float q = go * go;
    vec2 out2 = aHome.xy - uHit;
    // A few splinters never leave: they hang in front of the line, turning.
    float stay = step(0.86, aRand.w) * step(aHome.z, 0.75);
    float late = go;
    go = mix(go, min(go, 0.42 + aRand.y * 0.12), stay);
    float near = exp(-dot(aHome.xy - uPointer, aHome.xy - uPointer) * 5.0) * crack;
    vec3 axis = normalize(vec3(-out2.y, out2.x, 0.0) + (aRand.xyz - 0.5) * 1.3 + vec3(0.001));
    float r = crack * ((aRand.y - 0.5) * 0.1 + sin(uTime * 0.9 + aRand.z * 6.3) * 0.012) + near * 0.3 + go * (0.5 + go) * (1.6 + aRand.z * 3.4) + stay * late * uTime * (0.25 + aRand.x * 0.3);
    mat3 m = turn(axis, r);
    n = m * n;
    vec3 p = m * (local * mix(1.0015, 0.985, crack));
    p.xy += aHome.xy + out2 * (go * 0.5 + q * 0.5) - vec2(0.0, q * go * (1.0 + aRand.x * 1.1));
    p.xy += stay * late * (normalize(out2 + 0.001) * vec2(0.75, 0.7) * (0.5 + aRand.x * 0.6) * vec2(min(uEye * 0.45, 1.3), 1.0) + 0.03 * vec2(sin(uTime * 0.6 + aRand.x * 9.0), cos(uTime * 0.5 + aRand.y * 9.0)));
    p.z += crack * aRand.w * 0.035 + near * 0.09 + (go * 0.25 + q * 0.95) * uEye * (0.85 + aRand.y * 0.5);
    return p;
  }`;
const VERT = /* glsl */ `
  attribute float aKind;
  varying vec2 vUv; varying vec3 vN, vPos; varying float vKind, vCrack;
  uniform float uAspect;
  ${FLIGHT}
  void main() {
    vec3 n = normal;
    vec3 p = fly(position, n);
    vN = n; vPos = p; vKind = aKind; vCrack = vCrackAt();
    vUv = vec2((aHome.x + position.x) / uAspect, aHome.y + position.y) * 0.5 + 0.5;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uSheet; uniform vec3 uBack, uEdge, uBg; uniform float uEye, uTime;
  varying vec2 vUv; varying vec3 vN, vPos; varying float vKind, vCrack;
  void main() {
    vec3 n = normalize(vN), v = normalize(vec3(0.0, 0.0, uEye) - vPos);
    vec3 l = normalize(vec3(-0.45, 0.75, 1.0));
    vec3 c = vKind < 0.5 ? texture2D(uSheet, vUv).rgb : vKind < 1.5 ? uBack : uEdge;
    float lit = dot(n, l) / dot(vec3(0.0, 0.0, 1.0), l); // exactly 1 while the sheet is whole
    c *= mix(1.0, clamp(0.35 + 0.65 * lit, 0.25, 1.12), vCrack);
    float s = pow(max(dot(reflect(-l, n), v), 0.0), 28.0);
    float strip = smoothstep(0.93, 1.0, sin(vPos.x * 0.9 + vPos.y * 0.5 - uTime * 0.55 + n.x * 5.0));
    c += (s * 0.28 * vCrack + strip * 0.055) * vec3(1.0);
    gl_FragColor = vec4(c, 1.0);
  }`;
const SHADOW_VERT = /* glsl */ `
  uniform float uAspect; varying float vDark;
  ${FLIGHT}
  void main() {
    vec3 n = normal;
    vec3 p = fly(position, n);
    vDark = (1.0 - smoothstep(0.4 * uEye, 0.95 * uEye, p.z)) / (1.0 + p.z * 1.4);
    p.xy += p.z * vec2(0.13, -0.24) + vec2(0.012, -0.02);
    gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0);
  }`;
const SHADOW_FRAG = /* glsl */ `varying float vDark; void main() { gl_FragColor = vec4(vDark); }`;
const BACK_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
const BACK_FRAG = /* glsl */ `
  uniform sampler2D uNext, uShadow; uniform float uAspect, uP; uniform vec3 uInk;
  varying vec2 vUv;
  void main() {
    float k = 1.0 + 0.16 * (1.0 - smoothstep(0.1, 1.0, uP));
    vec3 c = texture2D(uNext, (vUv - 0.5) / k + 0.5).rgb;
    float s = 0.0;
    for (int i = 0; i < 20; i++) {
      float f = float(i) + 0.5, a = f * 2.39996;
      s += texture2D(uShadow, vUv + vec2(cos(a) / uAspect, sin(a)) * sqrt(f / 20.0) * 0.022).r;
    }
    gl_FragColor = vec4(c * (1.0 - 0.62 * s / 20.0), 1.0);
  }`;

const raw = (c: string) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
const light = (c: string) => { const { r, g, b } = new THREE.Color(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mulberry = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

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
    g.letterSpacing = `${-0.045 * s}px`;
    const rows: string[] = [];
    for (const word of words) {
      const next = rows.length ? `${rows[rows.length - 1]} ${word}` : word;
      if (rows.length && g.measureText(next).width <= w) rows[rows.length - 1] = next; else rows.push(word);
    }
    if (rows.length * s * 0.98 > h || rows.some((r) => g.measureText(r).width > w)) continue;
    const top = y + (h - rows.length * s * 0.98) / 2;
    rows.forEach((r, i) => g.fillText(r, x, top + (i + 0.77) * s * 0.98));
    break;
  }
  g.letterSpacing = "0px";
}

/** Voronoi cells, small round the hit and large far from it, each cut out as a solid slab. */
function shards(aspect: number, hit: [number, number]) {
  const rnd = mulberry(7);
  const W = aspect * 1.04, H = 1.04;
  const sites: [number, number][] = [];
  for (let ring = 0, r = 0.05; r < aspect + 1.4; ring++, r *= 1.44) {
    const n = 7 + Math.min(ring, 5) * 2;
    for (let i = 0; i < n; i++) {
      const a = ((i + (ring % 2) * 0.5 + (rnd() - 0.5) * 0.7) / n) * Math.PI * 2, d = r * (0.8 + rnd() * 0.42);
      const x = hit[0] + Math.cos(a) * d, y = hit[1] + Math.sin(a) * d;
      if (Math.abs(x) < W && Math.abs(y) < H) sites.push([x, y]);
    }
  }
  const pos: number[] = [], nor: number[] = [], home: number[] = [], rand: number[] = [], kind: number[] = [];
  const T = 0.032;
  for (const [sx, sy] of sites) {
    let poly: [number, number][] = [[-W, -H], [W, -H], [W, H], [-W, H]];
    for (const [ox, oy] of sites) {
      if (ox === sx && oy === sy) continue;
      const nx = ox - sx, ny = oy - sy, lim = (nx * (ox + sx) + ny * (oy + sy)) / 2;
      const cut: [number, number][] = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length]!, da = a[0] * nx + a[1] * ny - lim, db = b[0] * nx + b[1] * ny - lim;
        if (da <= 0) cut.push(a);
        if (da < 0 !== db < 0 && da !== db) { const t = da / (da - db); cut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      });
      poly = cut;
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length, cy = poly.reduce((s, q) => s + q[1], 0) / poly.length;
    const rr = [rnd(), rnd(), rnd(), rnd()], far = Math.hypot(cx - hit[0], cy - hit[1]);
    const put = (x: number, y: number, z: number, n: [number, number, number], k: number) => { pos.push(x - cx, y - cy, z); nor.push(...n); home.push(cx, cy, far); rand.push(...rr); kind.push(k); };
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      put(cx, cy, 0, [0, 0, 1], 0); put(a[0], a[1], 0, [0, 0, 1], 0); put(b[0], b[1], 0, [0, 0, 1], 0);
      put(cx, cy, -T, [0, 0, -1], 1); put(b[0], b[1], -T, [0, 0, -1], 1); put(a[0], a[1], -T, [0, 0, -1], 1);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: [number, number, number] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
      put(a[0], a[1], 0, n, 2); put(a[0], a[1], -T, n, 2); put(b[0], b[1], -T, n, 2);
      put(a[0], a[1], 0, n, 2); put(b[0], b[1], -T, n, 2); put(b[0], b[1], 0, n, 2);
    }
  }
  const g = new THREE.BufferGeometry();
  const add = (name: string, data: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  add("position", pos, 3); add("normal", nor, 3); add("aHome", home, 3); add("aRand", rand, 4); add("aKind", kind, 1);
  return g;
}

/** The screen is a sheet with the word on it. Scroll cracks it and drops the pieces past you, onto the line behind. */
export function ShatterReveal({ word, line, colours, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<((p: number, t: number) => void) | null>(null);
  const key = JSON.stringify(colours);

  useEffect(() => {
    const el = host.current!;
    FONT = getComputedStyle(el).fontFamily || FONT;
    const c = JSON.parse(key) as Colours;
    const still = prefersStill();
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.domElement.className = "sc-canvas";
    el.append(renderer.domElement);

    const sheet = document.createElement("canvas"), next = document.createElement("canvas");
    const sheetMap = new THREE.CanvasTexture(sheet), nextMap = new THREE.CanvasTexture(next);
    sheetMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const shadow = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false });
    const hit: [number, number] = [0, 0];
    const u = {
      uP: { value: 0 }, uTime: { value: 0 }, uEye: { value: EYE }, uAspect: { value: 1 }, uHit: { value: new THREE.Vector2() }, uPointer: { value: new THREE.Vector2(9, 9) },
      uSheet: { value: sheetMap }, uNext: { value: nextMap }, uShadow: { value: shadow.texture },
      uBack: { value: raw(c.second) }, uEdge: { value: raw(c.ink) }, uBg: { value: raw(c.bg) }, uInk: { value: raw(c.ink) },
    };
    const solid = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.DoubleSide });
    const dark = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: u, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    const behind = new THREE.ShaderMaterial({ vertexShader: BACK_VERT, fragmentShader: BACK_FRAG, uniforms: u, depthWrite: false });
    const quad = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(new THREE.BufferGeometry(), solid);
    const back = new THREE.Mesh(quad, behind);
    mesh.frustumCulled = back.frustumCulled = false;
    back.renderOrder = -1;
    const scene = new THREE.Scene();
    scene.add(back, mesh);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
    camera.position.z = EYE;

    const on = contrast(c.accent, c.bg) > contrast(c.accent, c.ink) ? c.bg : c.ink;
    const paint = () => {
      const k = Math.min(2, 2200 / Math.max(el.clientWidth, el.clientHeight, 1));
      const w = Math.max(2, Math.round(el.clientWidth * k)), h = Math.max(2, Math.round(el.clientHeight * k));
      sheet.width = next.width = w;
      sheet.height = next.height = h;
      const pad = Math.min(w, h) * 0.055;
      const a = sheet.getContext("2d")!, b = next.getContext("2d")!;
      a.fillStyle = c.bg; a.fillRect(0, 0, w, h); a.fillStyle = c.ink;
      wall(a, word.toUpperCase(), pad, pad, w - pad * 2, h - pad * 2);
      b.fillStyle = c.accent; b.fillRect(0, 0, w, h); b.fillStyle = on;
      setLine(b, line || word, pad * 1.3, pad * 1.3, w - pad * 2.6, h - pad * 2.6);
      sheetMap.dispose(); nextMap.dispose();
      sheetMap.needsUpdate = nextMap.needsUpdate = true;
    };
    let was = "";
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h || was === `${w}x${h}`) return;
      was = `${w}x${h}`;
      renderer.setSize(w, h, false);
      const aspect = w / h;
      camera.aspect = u.uAspect.value = aspect;
      camera.updateProjectionMatrix();
      hit[0] = aspect * 0.16; hit[1] = 0.1;
      u.uHit.value.set(...hit);
      mesh.geometry.dispose();
      mesh.geometry = shards(aspect, hit);
      paint();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    let dead = false;
    void document.fonts.load(`800 100px ${FONT}`, word + (line ?? "")).then(() => { if (!dead) paint(); }, () => {});

    const aim = new THREE.Vector2(9, 9);
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      aim.set((((e.clientX - b.left) / b.width) * 2 - 1) * u.uAspect.value, 1 - ((e.clientY - b.top) / b.height) * 2);
      if (u.uPointer.value.x > 8) u.uPointer.value.copy(aim);
    };
    if (!still) el.addEventListener("pointermove", move);

    mesh.material = dark;
    const darkReady = prepare(renderer, scene, camera);
    mesh.material = solid;
    const solidReady = prepare(renderer, scene, camera);
    world.current = (p, time) => {
      if (!darkReady() || !solidReady()) return;
      u.uP.value = p;
      u.uTime.value = still ? 0 : time;
      u.uPointer.value.lerp(aim, 0.09);
      mesh.material = dark;
      back.visible = false;
      renderer.setRenderTarget(shadow);
      renderer.setClearColor(0x000000, 0);
      renderer.render(scene, camera);
      mesh.material = solid;
      back.visible = true;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    };
    return () => {
      dead = true;
      world.current = null;
      ro.disconnect();
      el.removeEventListener("pointermove", move);
      for (const x of [mesh.geometry, quad, solid, dark, behind, sheetMap, nextMap, shadow]) x.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [word, line, key]);

  useFrame(host, progress, (p, t) => world.current?.(p, t));
  return <div ref={host} className="sc-host" role="img" aria-label={line ? `${word}. ${line}` : word} style={{ overflow: "hidden" }} />;
}
