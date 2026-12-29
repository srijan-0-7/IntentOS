import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { prepare, prefersStill, useFrame, type Colours, type Progress } from "./Scene";
import { loadModel } from "./model";
import { build, dispose, letterIn, pose, studioRoom, type Form, type Product } from "./products";

/** What every product scene takes. With `model` it shows that GLB; without one, a stand-in. If the GLB will not load the stage stays empty: another product in its place would be a lie. */
export interface ProductProps { form: Form; model?: string; word?: string; colours: Colours; progress: Progress }

export interface Stage {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; product: Product; colours: Colours;
  /** Holds the product. Scenes turn this one; the visitor's own dragging is already in `turn`. */
  spin: THREE.Group;
  turn: number; aspect: number; still: boolean;
  /** Half the size of the product, shut and fully open, and the middle of it. */
  shut: Reach; wide: Reach;
  key: THREE.DirectionalLight;
  /** 0 to 1: how strongly it stands on the ground. */
  ground: number;
  meshes: THREE.Mesh[];
  /** What a scene has cut away casts no shadow on the ground either. */
  cut?: THREE.Plane;
}
interface Reach { centre: THREE.Vector3; half: THREE.Vector3 }
export type Draw = (p: number, t: number) => void;

export const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const between = (p: number, a: number, b: number) => ease((p - a) / (b - a));

/** Far enough back that something this size fits any screen, with room for the headline below it. */
export function frame(s: Stage, half: THREE.Vector3, lift = 0.16) {
  const across = Math.hypot(half.x, half.z), tan = Math.tan(THREE.MathUtils.degToRad(s.camera.fov / 2));
  const d = Math.max(half.y / tan, across / (tan * s.aspect)) * 1.22 + across * 0.5;
  s.camera.position.set(0, d * lift, d);
  s.camera.lookAt(0, -half.y * 0.12, 0);
}

/** A soft pool of light behind the product. It fades to the page's own ground before the edge, so scenes still meet without a line. */
function glow(c: Colours) {
  const el = document.createElement("canvas");
  el.width = el.height = 256;
  const g = el.getContext("2d")!, r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(255,255,255,${(0.5 + 0.5 * Math.cos((i / 10) * Math.PI)).toFixed(3)})`);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const lit = new THREE.Color(c.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(el), color: lit ? "#ffffff" : new THREE.Color(c.bg).lerp(new THREE.Color(c.second), 0.42), opacity: lit ? 0.5 : 0.28, depthWrite: false, depthTest: false, toneMapped: false,
    // Blended, but not marked transparent: those are drawn last, and this would then wash over the product.
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  m.renderOrder = -10;
  return m;
}

/** The shadow where a thing meets the table: seen from below, blurred twice, darker the closer it is. */
function contact(c: Colours, floor: number, half: THREE.Vector3) {
  const W = Math.hypot(half.x, half.z) * 2.9, H = Math.max(0.5, half.y * 0.9), group = new THREE.Group();
  const target = () => { const t = new THREE.WebGLRenderTarget(256, 256); t.texture.generateMipmaps = false; return t; };
  const a = target(), b = target(), cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0, H);
  cam.rotation.x = Math.PI / 2;
  const tint = new THREE.Color(c.bg).multiplyScalar(0.12);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W, W).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: a.texture, color: tint, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
  plane.scale.y = -1; plane.renderOrder = -5;
  group.add(plane, cam); group.position.y = floor;
  const depth = new THREE.MeshDepthMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );", "gl_FragColor = vec4( vec3( 1.0 ), ( 1.0 - fragCoordZ ) * 0.9 );"); };
  const blur = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D t; uniform vec2 d; varying vec2 v; void main() { float s = 0.0, w = 0.0; for (float i = -6.0; i <= 6.0; i++) { float k = exp(-i * i / 16.0); s += texture2D(t, v + d * i).a * k; w += k; } gl_FragColor = vec4(1.0, 1.0, 1.0, s / w); }",
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur), flat = new THREE.Camera(), clear = new THREE.Color();
  quad.frustumCulled = false;
  return {
    group,
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hide: THREE.Object3D[], strength: number, cut?: THREE.Plane) {
      group.visible = strength > 0.02;
      if (!group.visible) return;
      (plane.material as THREE.MeshBasicMaterial).opacity = 0.62 * strength;
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.autoUpdate, seen = hide.map((o) => o.visible);
      depth.clippingPlanes = cut ? [cut] : null;
      for (const o of [plane, ...hide]) o.visible = false;
      renderer.setClearColor("#ffffff", 0); renderer.shadowMap.autoUpdate = false;
      scene.overrideMaterial = depth;
      renderer.setRenderTarget(a); renderer.render(scene, cam);
      scene.overrideMaterial = null;
      for (const step of [1.6, 0.7]) for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]] as const) {
        blur.uniforms.t!.value = from.texture; (blur.uniforms.d!.value as THREE.Vector2).set((x * step) / 256, (y * step) / 256);
        renderer.setRenderTarget(to); renderer.render(quad, flat);
      }
      renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha); renderer.shadowMap.autoUpdate = shadows;
      plane.visible = true; hide.forEach((o, i) => { o.visible = seen[i]!; });
    },
    dispose() { a.dispose(); b.dispose(); depth.dispose(); blur.dispose(); quad.geometry.dispose(); },
  };
}

/**
 * Lamps, screens and LEDs shine past their own edges. Only the lit surfaces are drawn, small, with everything solid in front
 * of them black; that picture is blurred twice, close and wide, and added on top. Nothing happens for a product with no lights.
 */
function shine(meshes: THREE.Mesh[], c: Colours) {
  // On a pale page a strong halo would burn a hole in the background.
  const power = new THREE.Color(c.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? 0.3 : 1;
  type M = THREE.MeshPhysicalMaterial;
  const lit = (m: M) => !!m.emissive && m.emissiveIntensity > 0.2 && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0.3;
  if (!meshes.some((m) => ([m.material].flat() as M[]).some(lit))) return null;
  const type = THREE.HalfFloatType, a = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 }), b = new THREE.WebGLRenderTarget(4, 4, { type }), near = new THREE.WebGLRenderTarget(4, 4, { type }), wide = new THREE.WebGLRenderTarget(4, 4, { type });
  const swap = new Map<THREE.Material, THREE.Material>();
  const plain = (m: M) => {
    let s = swap.get(m);
    if (!s) swap.set(m, (s = new THREE.MeshBasicMaterial({ color: lit(m) ? m.emissive.clone().multiplyScalar(Math.min(2.5, m.emissiveIntensity)) : "#000000", map: lit(m) ? m.emissiveMap : null, side: m.side, clippingPlanes: m.clippingPlanes, visible: lit(m) || !(m.transparent || m.transmission > 0), toneMapped: false })));
    return s;
  };
  const vertexShader = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader,
    fragmentShader: "uniform sampler2D t; uniform vec2 d; varying vec2 v; void main() { vec3 s = vec3(0.0); float w = 0.0; for (float i = -8.0; i <= 8.0; i++) { float k = exp(-i * i / 24.0); s += texture2D(t, v + d * i).rgb * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }" });
  const add = new THREE.ShaderMaterial({ uniforms: { n: { value: near.texture }, w: { value: wide.texture }, k: { value: power } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader,
    fragmentShader: "uniform sampler2D n, w; uniform float k; varying vec2 v; void main() { vec3 g = texture2D(n, v).rgb * 0.5 + texture2D(w, v).rgb * 0.9; gl_FragColor = vec4(1.0 - exp(-g * k), 1.0); }" });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur), flat = new THREE.Camera(), old = new THREE.Color();
  quad.frustumCulled = false;
  return {
    size(w: number, h: number) { a.setSize(w >> 1, h >> 1); for (const t of [b, near, wide]) t.setSize(w >> 2, h >> 2); },
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
      const had = meshes.map((m) => m.material), alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(old);
      for (const m of meshes) { m.material = Array.isArray(m.material) ? (m.material as M[]).map(plain) : plain(m.material as M); m.layers.enable(1); }
      camera.layers.set(1); renderer.shadowMap.autoUpdate = false; renderer.setClearColor("#000000", 1);
      renderer.setRenderTarget(a); renderer.render(scene, camera);
      camera.layers.set(0); meshes.forEach((m, i) => { m.material = had[i]!; });
      const pass = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => { blur.uniforms.t!.value = from.texture; (blur.uniforms.d!.value as THREE.Vector2).set(x / b.width, y / b.height); renderer.setRenderTarget(to); renderer.render(quad, flat); };
      quad.material = blur;
      pass(a, b, 0.6, 0); pass(b, near, 0, 0.6); pass(near, b, 3, 0); pass(b, wide, 0, 3);
      renderer.setRenderTarget(null); renderer.setClearColor(old, alpha); renderer.shadowMap.autoUpdate = shadows;
      quad.material = add; renderer.autoClear = false; renderer.render(quad, flat); renderer.autoClear = true;
    },
    dispose() { for (const t of [a, b, near, wide]) t.dispose(); blur.dispose(); add.dispose(); quad.geometry.dispose(); swap.forEach((m) => m.dispose()); },
  };
}

/**
 * One photographer's studio for every product scene: the same room, lights, ground and lens. `direct` is called once, when
 * the product is in place, and returns what to do on each frame. It must be declared outside the component.
 */
export function useProduct(host: RefObject<HTMLDivElement | null>, { form, model, word = "", colours, progress }: ProductProps, direct: (s: Stage) => Draw, clips = false) {
  const world = useRef<Draw | null>(null), key = JSON.stringify(colours);

  useEffect(() => {
    const el = host.current!, c = JSON.parse(key) as Colours;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setClearColor(c.bg, 1);
    // Asking each shader for its errors makes the page wait for it to finish. Turn this on while changing shaders.
    renderer.debug.checkShaderErrors = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.localClippingEnabled = clips;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.className = "sc-canvas";
    el.append(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.05, 80), spin = new THREE.Group(), back = glow(c);
    scene.add(spin, back);
    letterIn(getComputedStyle(el).fontFamily);

    // A warm key from the upper right, a rim in the page's second colour from behind, and the room for everything else.
    const key1 = new THREE.DirectionalLight("#fffcf6", 2.3);
    key1.position.set(3.2, 5.6, 4.4);
    key1.castShadow = true;
    key1.shadow.mapSize.set(2048, 2048);
    Object.assign(key1.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 0.5, far: 20 });
    key1.shadow.normalBias = 0.02; key1.shadow.radius = 6;
    const rim = new THREE.DirectionalLight(new THREE.Color(c.second).lerp(new THREE.Color("#ffffff"), 0.4), 2.2);
    rim.position.set(-5, 2.4, -4);
    scene.add(key1, rim);
    scene.environmentIntensity = 0.95;

    // The reflections come from a small lit room. Its shaders are built in the background first, with the settings
    // the generator will use, or the page freezes.
    const pmrem = new THREE.PMREMGenerator(renderer), room = studioRoom(c);
    const probe = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
    renderer.setRenderTarget(probe);
    const roomReady = prepare(renderer, room, new THREE.PerspectiveCamera(90, 1, 0.1, 100));
    renderer.setRenderTarget(null);
    renderer.toneMapping = THREE.NeutralToneMapping;

    let env: THREE.WebGLRenderTarget | null = null, product: Product | null = null, stage: Stage | null = null, draw: Draw | null = null, shade: ReturnType<typeof contact> | null = null, halo: ReturnType<typeof shine> = null, pictures: THREE.Texture[] = [], gone = false, frames = 0;
    let ready = () => false;
    if (model) {
      loadModel(model, c).then((made) => { if (gone) dispose(made.root); else product = made; }, (e: unknown) => { if (!gone) console.error(`The 3D model at ${model} did not load.`, e); });
    } else product = build(form, c, word);

    let aspect = 1;
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = aspect = w / h;
      camera.updateProjectionMatrix();
      halo?.size(renderer.domElement.width, renderer.domElement.height);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    let vel = 0, turn = 0, lastX: number | null = null;
    const down = (e: PointerEvent) => { lastX = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (lastX !== null) { vel = (e.clientX - lastX) * 0.008; turn += vel; lastX = e.clientX; } };
    const up = () => { lastX = null; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    const start = (made: Product) => {
      const { root, parts } = made;
      spin.add(root);
      // How much room it needs shut and open, so any product fits any screen.
      const reach = (open: number): Reach => { pose(parts, open); root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(root); return { centre: b.getCenter(new THREE.Vector3()), half: b.getSize(new THREE.Vector3()).multiplyScalar(0.5) }; };
      const wide = reach(1), shut = reach(0), meshes: THREE.Mesh[] = [];
      root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      root.position.copy(shut.centre).negate();
      shade = contact(c, -shut.half.y * 1.08, shut.half);
      scene.add(shade.group);
      stage = { scene, camera, renderer, product: made, colours: c, spin, turn: 0, aspect, still: prefersStill(), shut, wide, key: key1, ground: 1, meshes };
      draw = direct(stage);
      halo = shine(meshes, c);
      size();
      const first = prepare(renderer, scene, camera);
      // Anything seen through glass is drawn a second time, for the glass to bend, and that needs its own shaders.
      const all = meshes.flatMap((m) => m.material) as THREE.MeshPhysicalMaterial[];
      let second: (() => boolean) | null = all.some((m) => m.transmission > 0) ? null : () => true;
      const glass = () => {
        renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(probe);
        const done = prepare(renderer, scene, camera);
        renderer.setRenderTarget(null); renderer.toneMapping = THREE.NeutralToneMapping;
        return done;
      };
      // Pictures go to the graphics card one per frame, not all in the first.
      pictures = [...new Set(all.flatMap((m) => Object.values(m).filter((v): v is THREE.Texture => (v as THREE.Texture | null)?.isTexture === true)))];
      ready = () => { const t = pictures.pop(); if (t) { renderer.initTexture(t); return false; } return first() && (second ??= glass())(); };
    };

    world.current = (p, t) => {
      if (!env) {
        if (!roomReady()) return;
        env = pmrem.fromScene(room, 0.02);
        scene.environment = env.texture;
        return;
      }
      if (!stage) { if (product) start(product); return; }
      if (!ready()) return;
      if (lastX === null) { turn += vel; vel *= 0.95; }
      stage.turn = turn; stage.aspect = aspect;
      draw!(p, t);
      const far = camera.position.length();
      back.quaternion.copy(camera.quaternion);
      back.position.set(0, 0, -6).applyQuaternion(camera.quaternion);
      back.scale.setScalar((far + 6) * 0.62 * Math.max(0.8, Math.min(1.5, aspect)));
      if (frames++ % 2 === 0 || !shade!.group.visible) shade!.draw(renderer, scene, [back], stage.ground, stage.cut);
      renderer.render(scene, camera);
      halo?.draw(renderer, scene, camera);
    };
    return () => {
      gone = true;
      world.current = null;
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (product && !stage) dispose(product.root);
      dispose(scene);
      dispose(room);
      shade?.dispose(); halo?.dispose();
      env?.dispose(); probe.dispose();
      pmrem.dispose();
      key1.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [host, form, model, key, word, direct, clips]);

  useFrame(host, progress, (p, t) => world.current?.(p, t));
}
