import { useEffect, useRef } from "react";
import * as THREE from "three";
import { prefersStill, useFrame, type Colours, type Progress, prepare } from "./Scene";

interface Props { word: string; line?: string; colours: Colours; progress: Progress }

let FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';
const RINGS = 12;
const LAYERS = 20;
const DISTANCE = 4;

// One formula covers a drum, a cone and a flat disc. Ring height always follows ring radius, so letters keep their shape.
const VERT = /* glsl */ `
  attribute vec2 aInst; // ring, layer (0 inside, 1 the face)
  uniform float uOpen, uH, uMid, uDepth, uRepeat;
  uniform float uAngle[${RINGS}];
  varying vec2 vUv; varying float vLayer, vRing; varying vec3 vN, vView;
  vec2 along(float v) { // radius, height
    float s = sin(uOpen), e = exp(uH * v * s);
    return vec2(e, s > 0.002 ? -cos(uOpen) * (e - 1.0) / s : -uH * v);
  }
  void main() {
    vec2 q = along(aInst.x + position.y);
    vec2 n = vec2(cos(uOpen), sin(uOpen));
    q += n * uDepth * q.x * aInst.y;
    q.y -= along(uMid).y;
    float a = position.x * 6.2831853 + uAngle[int(aInst.x + 0.5)];
    vec4 mv = modelViewMatrix * vec4(sin(a) * q.x, q.y, cos(a) * q.x, 1.0);
    vN = normalMatrix * vec3(sin(a) * n.x, n.y, cos(a) * n.x);
    vView = -mv.xyz;
    vUv = vec2(position.x * uRepeat, 1.0 - position.y);
    vLayer = aInst.y; vRing = aInst.x;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uMap; uniform vec3 uBg, uInk, uAccent, uSecond;
  varying vec2 vUv; varying float vLayer, vRing; varying vec3 vN, vView;
  void main() {
    float m = texture2D(uMap, vUv).r;
    float a = clamp((m - 0.5) / max(fwidth(m), 0.001) + 0.5, 0.0, 1.0);
    if (a < 0.05) discard;
    float k = mod(vRing + 0.5, 3.0);
    vec3 face = k < 1.0 ? uInk : k < 2.0 ? uAccent : uInk;
    vec3 side = k < 1.0 ? uAccent : k < 2.0 ? uSecond : uSecond;
    float f = dot(normalize(vN), normalize(vView));
    vec3 c = vLayer > 0.97 ? mix(mix(face, uBg, 0.5), face, smoothstep(0.02, 0.6, f)) : mix(side, uBg, 0.22 - 0.14 * vLayer);
    if (f < 0.0) c = mix(side, uBg, 0.62); // the far wall, seen from inside
    gl_FragColor = vec4(c, a);
  }`;

const raw = (c: string) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** One repeat of the word, cap height filling the tile. Returns its width over its height. */
function drawTile(canvas: HTMLCanvasElement, word: string) {
  const g = canvas.getContext("2d")!;
  g.font = `800 200px ${FONT}`;
  const m = g.measureText(word);
  const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const height = tall / 0.86, width = ink + 62;
  canvas.width = 2048;
  canvas.height = 512;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 2048, 512);
  g.setTransform(2048 / width, 0, 0, 512 / height, 0, 0);
  g.font = `800 200px ${FONT}`;
  g.fillStyle = "#fff";
  g.fillText(word, 31 + m.actualBoundingBoxLeft, height * 0.07 + m.actualBoundingBoxAscent);
  return width / height;
}

/** A drum of solid lettering. Scroll spins it, tips it over and opens it out flat into rings around the line. */
export function CylinderType({ word, line, colours, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const world = useRef<((p: number, t: number) => void) | null>(null);
  const key = JSON.stringify(colours);

  useEffect(() => {
    const el = host.current!, label = text.current!;
    FONT = getComputedStyle(el).fontFamily || FONT;
    const c = JSON.parse(key) as Colours;
    const still = prefersStill();
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { label.style.opacity = "1"; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.domElement.className = "sc-canvas";
    el.prepend(renderer.domElement);

    const canvas = document.createElement("canvas");
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const angles = new Array<number>(RINGS).fill(0);
    const u = {
      uOpen: { value: 0 }, uH: { value: 0.45 }, uMid: { value: 0 }, uDepth: { value: 0.075 }, uRepeat: { value: 3 }, uAngle: { value: angles }, uMap: { value: map },
      uBg: { value: raw(c.bg) }, uInk: { value: raw(c.ink) }, uAccent: { value: raw(c.accent) }, uSecond: { value: raw(c.second) },
    };
    const set = () => {
      const aspect = drawTile(canvas, word.toUpperCase());
      map.dispose(); // the tile may have changed size
      map.needsUpdate = true;
      u.uRepeat.value = Math.max(2, Math.round((Math.PI * 2) / (aspect * 0.37)));
      u.uH.value = (Math.PI * 2) / (u.uRepeat.value * aspect);
    };
    set();
    let dead = false;
    void document.fonts.load(`800 100px ${FONT}`, word).then(() => { if (!dead) set(); }, () => {});

    const plane = new THREE.PlaneGeometry(1, 1, 220, 3).translate(0.5, 0.5, 0);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute("position", plane.getAttribute("position"));
    const inst: number[] = [];
    // Faces first, so the layers under them are rejected by depth.
    for (let l = LAYERS - 1; l >= 0; l--) for (let r = 0; r < RINGS; r++) inst.push(r, l / (LAYERS - 1));
    geometry.setAttribute("aInst", new THREE.InstancedBufferAttribute(new Float32Array(inst), 2));
    geometry.instanceCount = inst.length / 2;
    const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.DoubleSide, alphaToCoverage: true });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    camera.position.z = DISTANCE;

    let drum = 0.2, disc = 0.5;
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      drum = 1 / (1.14 * camera.aspect * (DISTANCE - 1)); // the drum is a little wider than the screen
      const hole = Math.min(h * 0.29, w * 0.4);
      disc = h / 2 / hole / DISTANCE;
      const words = (label.textContent ?? "").split(/\s+/);
      const longest = Math.max(...words.map((x) => x.length), 4), all = words.join(" ").length;
      label.style.width = `${hole * 1.62}px`;
      label.style.fontSize = `${Math.min((hole * 1.6) / (longest * 0.56), hole * 1.62 / Math.sqrt(all * 0.62))}px`;
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    let aimX = 0, aimY = 0, x = 0, y = 0, since = -1;
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      aimX = (e.clientX - b.left) / b.width - 0.5;
      aimY = (e.clientY - b.top) / b.height - 0.5;
    };
    if (!still) el.addEventListener("pointermove", move);

    const ready = prepare(renderer, scene, camera);
    world.current = (p, time) => {
      if (!ready()) return;
      if (since < 0) since = time;
      const t = still ? 0 : time - since; // the word starts square to the viewer
      x += (aimX - x) * 0.06;
      y += (aimY - y) * 0.06;
      const tip = ease((p - 0.06) / 0.76), open = ease((p - 0.26) / 0.56);
      u.uOpen.value = open * Math.PI * 0.5;
      u.uMid.value = (RINGS / 2) * (1 - ease((p - 0.1) / 0.6));
      for (let i = 0; i < RINGS; i++) {
        const way = i % 2 ? -1 : 1;
        angles[i] = -Math.PI / u.uRepeat.value + way * (t * 0.07 + p * (2.4 + (i % 3) * 0.7)) + (i - (RINGS - 1) / 2) * 0.12;
      }
      mesh.rotation.set(tip * Math.PI * 0.5 + y * 0.22 * (1 - tip * 0.4), 0, Math.sin(p * Math.PI) * -0.22 + x * 0.1);
      mesh.rotation.y = x * 0.3 * (1 - tip);
      const pull = Math.sin(Math.min(1, p / 0.8) * Math.PI) * 0.2;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.exp(Math.log(drum) * (1 - tip) + Math.log(disc) * tip + pull)));
      camera.updateProjectionMatrix();
      const show = still ? 0 : ease((p - 0.76) / 0.14);
      label.style.opacity = String(show);
      label.style.transform = `translate(-50%, -50%) scale(${0.7 + show * 0.3})`;
      renderer.render(scene, camera);
    };
    return () => {
      dead = true;
      world.current = null;
      ro.disconnect();
      el.removeEventListener("pointermove", move);
      plane.dispose();
      geometry.dispose();
      material.dispose();
      map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [word, line, key]);

  useFrame(host, progress, (p, t) => world.current?.(p, t));
  return (
    <div ref={host} className="sc-host" role="img" aria-label={line ? `${word}. ${line}` : word} style={{ overflow: "hidden" }}>
      <p ref={text} aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", margin: 0, opacity: 0, transform: "translate(-50%, -50%)", textAlign: "center", textWrap: "balance", fontWeight: 750, lineHeight: 0.96, letterSpacing: "-0.04em", color: colours.ink, pointerEvents: "none" }}>{line || word}</p>
    </div>
  );
}
