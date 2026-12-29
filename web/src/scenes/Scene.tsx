import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Component, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./scenes.css";

gsap.registerPlugin(ScrollTrigger);

/** A number from 0 to 1 that scenes read every frame. A ref, so scrolling never re-renders React. */
export type Progress = RefObject<number>;

export interface Colours { bg: string; ink: string; accent: string; second: string }

export const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One clock for everything: Lenis moves the page, ScrollTrigger reads it, GSAP's ticker drives both. */
export function useSmoothScroll(scroller?: RefObject<HTMLElement | null>, enabled = true): RefObject<Lenis | null> {
  const instance = useRef<Lenis | null>(null);
  useEffect(() => {
    if (!enabled || prefersStill()) return;
    const wrapper = scroller?.current;
    const lenis = new Lenis(wrapper ? { wrapper, content: wrapper.firstElementChild as HTMLElement } : {});
    instance.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      instance.current = null;
    };
  }, [scroller, enabled]);
  return instance;
}

/** If a component throws (no WebGL, say), its scene keeps its colour and headline and the page carries on. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Holds one live component. Browsers allow about 16 WebGL contexts, so ones left behind are handed back at once. */
export function Live({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    return () => {
      const canvases = [...el.querySelectorAll("canvas")];
      // After the component's own clean-up has run.
      setTimeout(() => {
        for (const c of canvases) {
          if (c.isConnected) continue;
          const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
          if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
        }
      }, 120);
    };
  }, []);
  return <div ref={box} className="sc-piece"><Guard>{children}</Guard></div>;
}

/** A mask that fades in over `reach` of the screen from its top edge, eased so the fade itself has no visible start or end. */
const softEdge = (reach: number) => `linear-gradient(to bottom, ${[0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((t) => `rgb(0 0 0 / ${(t * t * (3 - 2 * t)).toFixed(3)}) ${(t * reach * 100).toFixed(2)}%`).join(", ")})`;

/** A breath of film grain over the whole page. It ties shaders, 3D and lettering into one picture and stops flat colours banding. */
export function Film() {
  return <div className="sc-film" aria-hidden="true" />;
}

interface SceneProps {
  /** Screens of scrolling this scene lasts. Above 1 it stays pinned while its progress runs. */
  length?: number;
  /** Extra screens it rests, finished, before the next scene starts to cover it. */
  hold?: number;
  /** The progress shown to people who ask for less motion. */
  still?: number;
  /** The last scene has nothing sliding over it. */
  last?: boolean;
  colours: Colours;
  scroller?: RefObject<HTMLElement | null>;
  /** A sentence set over the scene. */
  line?: string;
  heading?: "h1" | "h2";
  children: (progress: Progress) => ReactNode;
}

/**
 * Pins for `length` screens and rests for `hold`. Then the next scene appears in place over it, while this one
 * sinks back into shade. Its contents only exist near the viewport, so few WebGL contexts are alive at once.
 */
export function Scene({ length = 1, hold = 0.35, still = 0.5, last = false, colours, scroller, line, heading: Heading = "h2", children }: SceneProps) {
  const outer = useRef<HTMLElement>(null);
  const span = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const [near, setNear] = useState(false);

  // `span` ends where the next scene has fully covered this one, so hidden scenes stop drawing.
  useEffect(() => {
    const io = new IntersectionObserver((seen) => setNear(seen[seen.length - 1]!.isIntersecting), { root: scroller?.current ?? null, rootMargin: "35% 0px" });
    io.observe(span.current!);
    return () => io.disconnect();
  }, [scroller]);

  useLayoutEffect(() => {
    if (prefersStill()) { progress.current = still; return; }
    const el = outer.current!;
    const root = scroller?.current ?? undefined;
    const screen = () => root?.clientHeight ?? window.innerHeight;
    const base = { trigger: el, scroller: root };
    // A context, so every inline style it sets is taken off again on clean-up.
    const ctx = gsap.context(() => {
      if (length > 1) {
        const read = (s: ScrollTrigger) => { progress.current = s.progress; };
        ScrollTrigger.create({ ...base, start: "top top", end: () => `+=${(length - 1) * screen()}`, onUpdate: read, onRefresh: read });
      }
      // Arriving: the camera does not move. The scene appears in place, through a soft edge that climbs the screen, so there is
      // never a line where one component stops and the next begins.
      const arrive = (p: number) => {
        const c = card.current, v = view.current;
        if (!c || !v) return;
        const mask = p <= 0 || p >= 1 ? "none" : softEdge(0.75 * (1 - p ** 3));
        c.style.maskImage = mask;
        c.style.setProperty("-webkit-mask-image", mask);
        v.style.transform = p >= 1 ? "none" : `translate3d(0, ${(p - 1) * 100}%, 0) scale(${1 + 0.06 * (1 - p)})`;
      };
      const read = (s: ScrollTrigger) => arrive(s.progress);
      ScrollTrigger.create({ ...base, start: "top bottom", end: "top top", onUpdate: read, onRefresh: read });
      if (title.current) gsap.timeline({ scrollTrigger: { ...base, start: "top 35%", end: "top top", scrub: true } }).fromTo(title.current, { y: 40, opacity: 0 }, { y: 0, opacity: 1, ease: "power2.out" });
      if (last) return;
      // Leaving: the camera drifts on through it while it dissolves. The headline goes first, so two are never on screen together.
      const leave = gsap.timeline({ defaults: { ease: "none", immediateRender: false }, scrollTrigger: { ...base, start: "bottom 200%", end: "bottom bottom", scrub: true } })
        .fromTo(card.current, { scale: 1 }, { scale: 1.07, duration: 1 }, 0);
      if (title.current) leave.fromTo(title.current, { y: 0, opacity: 1 }, { y: -60, opacity: 0, duration: 0.35 }, 0);
    });
    return () => ctx.revert();
  }, [length, hold, still, last, scroller, !line]);

  const style = { "--sc-bg": colours.bg, "--sc-ink": colours.ink, "--sc-accent": colours.accent, "--sc-second": colours.second, "--sc-len": last ? length : length + hold + 1 } as CSSProperties;
  return (
    <section ref={outer} className="sc" data-last={last || undefined} style={style}>
      <div ref={span} className="sc-span" />
      <div ref={stage} className="sc-stage">
        <div ref={card} className="sc-card">
          <div ref={view} className="sc-view">{near && <Live>{children(progress)}</Live>}</div>
          {line && <div ref={title} className="sc-title"><Heading className="sc-line">{line}</Heading></div>}
        </div>
      </div>
    </section>
  );
}

interface Compiles { compile(scene: unknown, camera: unknown): unknown; info: { programs: unknown[] | null } }
/** Starts building a Three.js scene's shaders in the background. Draw nothing until the returned check says yes, so the page never freezes. */
export function prepare(renderer: unknown, scene: unknown, camera: unknown): () => boolean {
  const r = renderer as Compiles;
  r.compile(scene, camera);
  let done = false;
  return () => (done ||= (r.info.programs as { isReady?: () => boolean }[] | null ?? []).every((p) => p.isReady?.() ?? true));
}

/** Runs `draw` every frame with smoothed progress, and stops while the element is off-screen or the tab is hidden. */
export function useFrame(host: RefObject<HTMLElement | null>, progress: Progress, draw: (p: number, time: number) => void) {
  const fn = useRef(draw);
  fn.current = draw;
  useEffect(() => {
    let visible = true;
    let p = progress.current;
    const still = prefersStill();
    const io = new IntersectionObserver((seen) => { visible = seen[seen.length - 1]!.isIntersecting; });
    io.observe(host.current!);
    const tick = (time: number, delta: number) => {
      if (!visible || document.hidden || !host.current) return;
      p += (progress.current - p) * (1 - Math.exp(-delta / 90));
      // With reduced motion the clock stands still, so nothing drifts on its own.
      fn.current(p, still ? 0 : time);
    };
    gsap.ticker.add(tick);
    return () => { gsap.ticker.remove(tick); io.disconnect(); };
  }, [host, progress]);
}
