import { useRef } from "react";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { between, frame, useProduct, type Draw, type ProductProps, type Stage } from "./stage";

/** The colour at a point of a textured surface, read from a small copy of the picture. */
function reader(map: THREE.Texture | null) {
  if (!map?.image) return null;
  try {
    const el = document.createElement("canvas");
    el.width = el.height = 128;
    const g = el.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(map.image as CanvasImageSource, 0, 0, 128, 128);
    const d = g.getImageData(0, 0, 128, 128).data, wrap = (n: number) => Math.floor((n - Math.floor(n)) * 127.99);
    return (uv: THREE.Vector2, out: THREE.Color) => { const i = (wrap(map.flipY ? 1 - uv.y : uv.y) * 128 + wrap(uv.x)) * 4; return out.setRGB(d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255, THREE.SRGBColorSpace); };
  } catch { return null; }
}

function direct(s: Stage): Draw {
  const { meshes, spin, shut, scene, product: { root } } = s, total = window.innerWidth < 720 ? 5000 : 11000;
  spin.updateMatrixWorld(true);
  const area = (m: THREE.Mesh) => { const g = m.geometry, pos = g.getAttribute("position"), ix = g.index, n = ix ? ix.count : pos.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0; for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(pos, ix ? ix.getX(i) : i); b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1); c.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2); sum += b.sub(a).cross(c.sub(a)).length() / 2; } return sum * m.getWorldScale(a).x ** 2; };
  // Glass has no colour to make tiles of. It appears at the end, over what it covers.
  const clear = (m: THREE.Mesh) => [m.material].flat().some((x) => (x as THREE.MeshPhysicalMaterial).transmission > 0), some = meshes.some((m) => !clear(m));
  const sizes = meshes.map((m) => (some && clear(m) ? 0 : area(m))), all = sizes.reduce((a, b) => a + b, 0) || 1;
  // Small tiles, each lying flat on the surface at its place, in the colour that surface has there.
  const side = Math.sqrt(all / total) * 1.5, tile = new THREE.CircleGeometry(side * 0.62, 6);
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide });
  const time = { value: 0 }, shrink = { value: 1 };
  const count = sizes.reduce((n, a) => n + Math.round((a / all) * total), 0), tiles = new THREE.InstancedMesh(tile, paint, count), from = new Float32Array(count * 3), lag = new Float32Array(count);
  const P = new THREE.Vector3(), N = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), uv = new THREE.Vector2(), col = new THREE.Color(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), home = spin.matrixWorld.clone().invert(), H = shut.half.y;
  let at = 0, seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  meshes.forEach((m, i) => {
    const n = Math.round((sizes[i]! / all) * total);
    if (!n) return;
    const mat = [m.material].flat()[0] as THREE.MeshStandardMaterial, read = m.geometry.getAttribute("uv") ? reader(mat.map ?? null) : null;
    const plain = new THREE.Mesh(m.geometry, mat), pick = new MeshSurfaceSampler(plain).build(), toSpin = home.clone().multiply(m.matrixWorld);
    for (let k = 0; k < n; k++, at++) {
      pick.sample(P, N, undefined, uv);
      P.applyMatrix4(toSpin); N.transformDirection(toSpin);
      P.addScaledVector(N, side * 0.08);
      tiles.setMatrixAt(at, M.compose(P, Q.setFromUnitVectors(Z, N), ONE));
      read ? read(uv, col).multiply(mat.color) : col.copy(mat.color ?? col.set("#888888"));
      tiles.setColorAt(at, col);
      // They wait on a wide, loose ring round the place the product will stand.
      const a = rnd() * Math.PI * 2, r = shut.half.length() * (1.15 + rnd() ** 2 * 2.1);
      from.set([Math.cos(a) * r - P.x, (rnd() - 0.5) * H * 2.6 - P.y, Math.sin(a) * r * 0.75 - P.z], at * 3);
      lag[at] = (P.y / H) * 0.25 + 0.25 + rnd() * 0.5;
    }
  });
  tile.setAttribute("aFrom", new THREE.InstancedBufferAttribute(from, 3));
  tile.setAttribute("aLag", new THREE.InstancedBufferAttribute(lag, 1));
  paint.onBeforeCompile = (x) => {
    Object.assign(x.uniforms, { uK: time, uShrink: shrink });
    x.vertexShader = x.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aFrom;\nattribute float aLag;\nuniform float uK;\nuniform float uShrink;")
      .replace("#include <project_vertex>", `float k = clamp((uK - aLag * 0.45) / 0.55, 0.0, 1.0); k = 1.0 - pow(1.0 - k, 3.0);
        float far = 1.0 - k, w = far * 2.6, tw = far * (6.0 + aLag * 9.0);
        vec3 q = transformed * uShrink * mix(0.55, 1.0, k);
        q.yz = mat2(cos(tw), sin(tw), -sin(tw), cos(tw)) * q.yz;
        vec4 mvPosition = instanceMatrix * vec4(q, 1.0);
        vec3 off = aFrom * far; mvPosition.xyz += off;
        mvPosition.xz = mat2(cos(w), sin(w), -sin(w), cos(w)) * mvPosition.xz;
        mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
  };
  tiles.frustumCulled = false;
  spin.add(tiles);
  scene.environmentRotation.set(0, 0.6, 0);
  return (p, t) => {
    const k = between(p, 0.02, 0.62), done = between(p, 0.6, 0.74);
    time.value = k;
    shrink.value = 1 - done;
    tiles.visible = done < 1;
    root.visible = k > 0.985;
    spin.rotation.set(0.06, -1.5 + p * 1.6 + s.turn + (s.still ? 0 : Math.sin(t * 0.25) * 0.04), 0);
    frame(s, shut.half, 0.14);
    s.ground = done;
  };
}

/** Thousands of small tiles drift in, find their place on the surface and become the product. */
export function Assemble(props: ProductProps) {
  const host = useRef<HTMLDivElement>(null);
  useProduct(host, props, direct);
  return <div ref={host} className="sc-host" />;
}
