import { useRef } from "react";
import * as THREE from "three";
import { pose } from "./products";
import { ease, useProduct, type Draw, type ProductProps, type Stage } from "./stage";

export type { Form } from "./products";

function direct(s: Stage): Draw {
  const { product: { root, parts, shut: atRest, open: atOpen }, shut, wide, spin, camera } = s;
  const inner = new THREE.Group(), eye = new THREE.Vector3(), h = new THREE.Vector3();
  spin.add(inner);
  inner.add(root);
  return (p, t) => {
    // Shut, open across the middle third, shut.
    const open = p < 0.5 ? ease((p - 0.1) / 0.32) : ease((0.95 - p) / 0.27);
    pose(parts, open);
    const lean = s.aspect > 1 ? atOpen[2] : atOpen[2] * 0.12, z = atRest[2] + (lean - atRest[2]) * open;
    spin.rotation.set(0, 0, z);
    inner.rotation.set(atRest[0] + (atOpen[0] - atRest[0]) * open, atRest[1] + (atOpen[1] - atRest[1]) * open + (p - 0.5) * 0.7 + s.turn + (s.still ? 0 : Math.sin(t * 0.25) * 0.05), 0);
    // The camera pulls back ahead of the parts, which leave fast, so none of them slips out of frame.
    const back = 1 - (1 - open) ** 5;
    eye.copy(shut.centre).lerp(wide.centre, back);
    root.position.copy(eye).negate();
    h.copy(shut.half).lerp(wide.half, back);
    const across = Math.hypot(h.x, h.z), sin = Math.abs(Math.sin(z)), cos = Math.abs(Math.cos(z));
    const w = cos * across + sin * h.y, r = cos * h.y + sin * across, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fit = Math.max((r / tan) * 1.2, (w / (tan * s.aspect)) * 1.04) + across * 0.5;
    camera.position.set(0, fit * (0.12 - 0.09 * open), fit);
    camera.lookAt(0, -r * 0.12, 0); // leaves the lower edge to the headline
    s.ground = 1 - Math.min(1, open * 4);
  };
}

/** Turns with the scroll, comes apart in the middle, closes again. Drag to spin; it keeps its momentum. */
export function ExplodedObject(props: ProductProps) {
  const host = useRef<HTMLDivElement>(null);
  useProduct(host, props, direct);
  return <div ref={host} className="sc-host" />;
}
