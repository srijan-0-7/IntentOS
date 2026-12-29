import { useEffect, useRef } from "react";
import { prefersStill } from "./Scene";

type Vanta = (o: Record<string, unknown>) => { destroy: () => void };
// Vanta is written against an older Three.js, so it gets its own pinned copy (three-r134).
const EFFECTS: Record<string, () => Promise<unknown>> = {
  birds: () => import("vanta/dist/vanta.birds.min"),
  waves: () => import("vanta/dist/vanta.waves.min"),
};

export function VantaScene({ effect, options }: { effect: string; options: Record<string, unknown> }) {
  const host = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(options);
  useEffect(() => {
    let gone = false;
    let running: { destroy: () => void } | null = null;
    if (prefersStill()) return;
    void Promise.all([EFFECTS[effect]!(), import("three-r134")]).then(([m, THREE]) => {
      if (gone || !host.current) return;
      const mod = m as { default?: unknown };
      const create = (typeof mod.default === "function" ? mod.default : (mod.default as { default?: unknown } | undefined)?.default) as Vanta;
      running = create({ el: host.current, THREE, mouseControls: true, touchControls: true, gyroControls: false, ...(JSON.parse(key) as object) });
    });
    return () => { gone = true; running?.destroy(); };
  }, [effect, key]);
  return <div ref={host} className="sc-host" aria-hidden="true" />;
}
