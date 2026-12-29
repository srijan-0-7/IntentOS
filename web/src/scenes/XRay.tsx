import { useRef } from "react";
import * as THREE from "three";
import { between, frame, useProduct, type Draw, type ProductProps, type Stage } from "./stage";

function direct(s: Stage): Draw {
  const { meshes, spin, shut, colours: c } = s, lit = new THREE.Color(c.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
  // Everything the line has passed turns to glass edges; everything ahead of it is still solid.
  const ahead = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), level = { value: 0 };
  const rays = new THREE.ShaderMaterial({
    uniforms: { level, edge: { value: new THREE.Color(lit ? c.ink : c.second).lerp(new THREE.Color("#ffffff"), lit ? 0 : 0.35) }, line: { value: new THREE.Color(c.accent) }, soft: { value: lit ? 0.62 : 0.5 }, thin: { value: (lit ? 0.028 : 0.022) * Math.min(1, 24 / meshes.length) }, glow: { value: lit ? 0 : 1 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, 
    // On dark, each layer adds less the brighter it already is, so a hundred small parts do not add up to a white patch.
    ...(lit ? {} : { blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }),
    vertexShader: "varying vec3 n; varying vec3 e; varying float y; void main() { vec4 w = modelMatrix * vec4(position, 1.0); y = w.y; vec4 m = viewMatrix * w; e = normalize(-m.xyz); n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * m; }",
    fragmentShader: `uniform float level, soft, thin, glow; uniform vec3 edge, line; varying vec3 n; varying vec3 e; varying float y;
      void main() {
        if (y > level + 0.004) discard;
        float rim = pow(1.0 - abs(dot(normalize(n), normalize(e))), 2.4), hot = smoothstep(0.09, 0.0, level - y);
        gl_FragColor = vec4(mix(edge, line, hot), clamp(rim * soft + thin + hot * 0.55, 0.0, 1.0));
        #include <colorspace_fragment>
        if (glow > 0.5) gl_FragColor.rgb *= gl_FragColor.a;
      }`,
  });
  for (const m of meshes) {
    for (const x of [m.material].flat()) { x.clippingPlanes = [ahead]; x.clipShadows = true; x.alphaToCoverage = !x.transparent && !((x as THREE.MeshPhysicalMaterial).transmission > 0); }
    const ghost = new THREE.Mesh(m.geometry, rays);
    ghost.renderOrder = 5;
    m.add(ghost);
  }
  return (p, t) => {
    const k = p < 0.6 ? between(p, 0.1, 0.48) : 1 - between(p, 0.72, 0.96), top = shut.half.y * 1.12;
    level.value = -top + k * top * 2;
    ahead.constant = -level.value;
    spin.rotation.set(0.05, -0.7 + p * 1.5 + s.turn + (s.still ? 0 : Math.sin(t * 0.25) * 0.04), 0);
    frame(s, shut.half);
    s.ground = 1 - k * 0.75;
  };
}

/** A line of light climbs the product and leaves only its edges behind, so the parts within show through. */
export function XRay(props: ProductProps) {
  const host = useRef<HTMLDivElement>(null);
  useProduct(host, props, direct, true);
  return <div ref={host} className="sc-host" />;
}
