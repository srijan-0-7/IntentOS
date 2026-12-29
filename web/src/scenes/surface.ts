import * as THREE from "three";

/**
 * What stops a surface looking like computer graphics: grain, brushing, weave and faint smudges, too small to notice and
 * plain to feel. Worked out in code and laid on from three sides, so it needs no UV map and suits any model.
 */
export type Finish = "satin" | "metal" | "fabric" | "gloss";
const SIZE = 256;
const FINISH: Record<Finish, { tiles: number; bump: number; rough: number; smudge: number }> = {
  satin: { tiles: 2.6, bump: 0.05, rough: 0.12, smudge: 0.1 },
  metal: { tiles: 1.5, bump: 0.022, rough: 0.08, smudge: 0.06 },
  fabric: { tiles: 4.5, bump: 0.42, rough: 0.12, smudge: 0.02 },
  gloss: { tiles: 1.2, bump: 0, rough: 0.02, smudge: 0.1 },
};

/** Smooth noise that repeats without a seam. */
function noise(cellsX: number, cellsY: number, seed: number) {
  let s = seed;
  const grid = Float32Array.from({ length: cellsX * cellsY }, () => { s = (s * 16807) % 2147483647; return s / 2147483647; });
  const at = (x: number, y: number) => grid[(y % cellsY) * cellsX + (x % cellsX)]!, k = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = u * cellsX, y = v * cellsY, i = Math.floor(x), j = Math.floor(y), a = k(x - i), b = k(y - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/** Red and green: slope. Blue: roughness. Alpha: smudges. */
function grain(finish: Finish) {
  const fine = finish === "metal" ? noise(4, 128, 11) : noise(96, 96, 11), mid = finish === "metal" ? noise(2, 64, 23) : noise(40, 40, 23), slow = noise(5, 5, 5), slower = noise(11, 9, 71);
  const height = new Float32Array(SIZE * SIZE), data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE, v = y / SIZE;
    if (finish === "fabric") {
      const a = u * 32 * Math.PI, b = v * 32 * Math.PI, over = (Math.floor(u * 32) + Math.floor(v * 32)) % 2;
      height[y * SIZE + x] = (over ? Math.abs(Math.sin(a)) : Math.abs(Math.sin(b))) * 0.85 + fine(u, v) * 0.3;
    } else height[y * SIZE + x] = fine(u, v) * 0.65 + mid(u, v) * 0.35;
  }
  const h = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!, byte = (n: number) => Math.max(0, Math.min(255, Math.round(127.5 + n * 127.5)));
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, u = x / SIZE, v = y / SIZE;
    data[i] = byte((h(x + 1, y) - h(x - 1, y)) * 1.6); data[i + 1] = byte((h(x, y + 1) - h(x, y - 1)) * 1.6);
    data[i + 2] = byte((h(x, y) - 0.5) * 1.6); data[i + 3] = byte((slow(u, v) * 0.6 + slower(u, v) * 0.4 - 0.5) * 2.4);
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const made = new Map<Finish, THREE.DataTexture>();
const grainOf = (f: Finish) => { let t = made.get(f); if (!t) made.set(f, (t = grain(f))); return t; };

/** `scale` is how many scene units one unit of the geometry is, so the grain keeps its size on any model. */
export function finish<M extends THREE.MeshStandardMaterial>(m: M, kind: Finish, scale = 1): M {
  if (m.userData.finish) return m;
  m.userData.finish = kind;
  const f = FINISH[kind], uniforms = { uGrain: { value: grainOf(kind) }, uGrainTiles: { value: f.tiles * scale }, uGrainK: { value: new THREE.Vector3(f.bump, f.rough, f.smudge) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrainP;\nvarying vec3 vGrainN;\nvarying mat3 vGrainM;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrainP = position;\nvGrainN = normal;\nvGrainM = normalMatrix;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrainP;\nvarying vec3 vGrainN;\nvarying mat3 vGrainM;\nuniform sampler2D uGrain;\nuniform float uGrainTiles;\nuniform vec3 uGrainK;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        vec3 gW = pow(abs(normalize(vGrainN)), vec3(4.0)); gW /= gW.x + gW.y + gW.z;
        vec3 gP = vGrainP * uGrainTiles;
        vec4 gX = texture2D(uGrain, gP.zy) * 2.0 - 1.0, gY = texture2D(uGrain, gP.xz) * 2.0 - 1.0, gZ = texture2D(uGrain, gP.xy) * 2.0 - 1.0;
        float gSmudge = texture2D(uGrain, gP.zy * 0.23).a * gW.x + texture2D(uGrain, gP.xz * 0.23).a * gW.y + texture2D(uGrain, gP.xy * 0.23).a * gW.z;
        roughnessFactor = clamp(roughnessFactor + (gX.b * gW.x + gY.b * gW.y + gZ.b * gW.z) * uGrainK.y + max(0.0, gSmudge * 2.0 - 1.0) * uGrainK.z, 0.03, 1.0);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 gSlope = gW.x * vec3(0.0, gX.g, gX.r) + gW.y * vec3(gY.r, 0.0, gY.g) + gW.z * vec3(gZ.r, gZ.g, 0.0);
        normal = normalize(normal - vGrainM * gSlope * uGrainK.x);`);
  };
  m.customProgramCacheKey = () => "grain";
  return m;
}
