import { useEffect, useRef } from "react";
import { useFrame, type Colours, type Progress } from "./Scene";

interface Props { word: string; line?: string; colours: Colours; progress: Progress }

// x and y as fractions of the drawing, which is three screens wide.
const POINTS = [[-0.02, 0.62], [0.06, 0.62], [0.07, 0.18], [0.14, 0.18], [0.21, 0.18], [0.19, 0.86], [0.25, 0.86], [0.31, 0.86], [0.3, 0.09], [0.35, 0.09], [0.4, 0.09], [0.38, 0.93], [0.43, 0.93], [0.48, 0.93], [0.47, 0.33], [0.52, 0.33], [0.57, 0.33], [0.55, 0.7], [0.61, 0.7], [0.67, 0.7], [0.65, 0.25], [0.71, 0.25], [0.77, 0.25], [0.78, 0.64], [0.84, 0.56], [0.9, 0.48], [0.94, 0.48], [1.02, 0.48]] as const;

/** Travels sideways through three depths while one line draws itself. Replace the path with a line from your subject. */
export function DrawnJourney({ word, line, colours, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLDivElement>(null);
  const near = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);

  const length = useRef(0);

  // Drawn in real pixels, so the stroke, the dash and the dot always agree.
  useEffect(() => {
    const draw = () => {
      if (!host.current) return;
      const w = host.current!.clientWidth * 3, h = host.current!.clientHeight;
      svg.current!.setAttribute("viewBox", `0 0 ${w} ${h}`);
      path.current!.setAttribute("d", POINTS.map(([x, y], i) => `${i === 0 ? "M" : i === 1 ? "C" : ""}${(x * w).toFixed(1)} ${(y * h).toFixed(1)}`).join(" "));
      length.current = path.current!.getTotalLength();
      path.current!.style.strokeDasharray = String(length.current);
    };
    const ro = new ResizeObserver(draw);
    ro.observe(host.current!);
    draw();
    return () => ro.disconnect();
  }, []);

  useFrame(host, progress, (p, time) => {
    const w = host.current!.clientWidth;
    const travel = (el: HTMLElement, from: number) => -p * Math.max(0, el.scrollWidth - w * 0.8) + from * (1 - p);
    far.current!.style.transform = `translate3d(${travel(far.current!, w * 0.05)}px, 0, 0)`;
    near.current!.style.transform = `translate3d(${w * 0.9 - p * (near.current!.scrollWidth + w * 0.25)}px, 0, 0)`;
    svg.current!.style.transform = `translate3d(${-p * w * 2}px, 0, 0)`;
    const drawn = Math.min(1, 0.16 + p * 0.86);
    path.current!.style.strokeDashoffset = String(length.current * (1 - drawn));
    const at = path.current!.getPointAtLength(length.current * drawn);
    dot.current!.setAttribute("cx", String(at.x));
    dot.current!.setAttribute("cy", String(at.y + Math.sin(time * 6) * 1.5));
  });

  return (
    <div ref={host} className="sc-host sc-journey" role="img" aria-label={line || word}>
      <div ref={far} className="sc-journey-far" aria-hidden="true">{word}&nbsp;{word}</div>
      <svg ref={svg} aria-hidden="true">
        <path ref={path} fill="none" stroke={colours.accent} strokeWidth={9} strokeLinecap="round" />
        <circle ref={dot} r={17} fill={colours.second} />
      </svg>
      <div ref={near} className="sc-journey-near" aria-hidden="true">{line || word}</div>
    </div>
  );
}
