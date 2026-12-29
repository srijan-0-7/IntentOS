import { useMemo, useRef } from "react";
import { useFrame, type Colours, type Progress } from "./Scene";

interface Props { word: string; line?: string; colours: Colours; progress: Progress }

const GAP = 1500;

/** The camera flies through words hanging in space. Scroll is the throttle. */
export function FlyThrough({ word, line, colours, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const items = useMemo(() => {
    const words = (line ?? "").replace(/[.,;:!?]/g, "").split(/\s+/).filter(Boolean);
    return [word, ...(words.length > 1 ? words : [word, word, word]), word];
  }, [word, line]);

  useFrame(host, progress, (p, time) => {
    const camera = p * (items.length - 1) * GAP;
    const spans = host.current!.children;
    for (let i = 0; i < items.length; i++) {
      const z = camera - i * GAP;
      const el = spans[i] as HTMLElement;
      // Fades in out of the distance and passes the lens rather than stopping at it.
      const opacity = z > 820 ? 0 : z > 420 ? 1 - (z - 420) / 400 : Math.max(0, Math.min(1, 1 + (z + 700) / 3200));
      el.style.opacity = String(opacity);
      el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
      const side = i === 0 || i === items.length - 1 ? 0 : i % 2 ? -1 : 1;
      const away = Math.min(1, Math.abs(z) / GAP);
      const x = side * 26 * away + Math.sin(time * 0.5 + i) * 0.6;
      const y = side * (i % 3 ? 14 : -16) * away + Math.cos(time * 0.4 + i) * 0.6;
      el.style.transform = `translate(-50%, -50%) translate3d(${x}vw, ${y}vh, ${z}px) rotateZ(${side * away * 5}deg)`;
    }
  });

  return (
    <div ref={host} className="sc-host sc-fly" role="img" aria-label={line || word}>
      {items.map((w, i) => <span key={i} aria-hidden="true" style={{ color: [colours.ink, colours.accent, colours.second][i % 3], opacity: i ? 0 : 1 }}>{w}</span>)}
    </div>
  );
}
