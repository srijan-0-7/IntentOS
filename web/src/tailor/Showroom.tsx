import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import type { Direction } from "../../../shared/contract";
import { PIECES, SOURCE_NAMES, TECHS, pieceById, MAX_PICKS, letteringVars, pieceContext, stillAt, type Piece } from "../../../shared/tailor";
import { Film, Live, Scene, prefersStill, useSmoothScroll, type Progress } from "../scenes/Scene";
import { PlayPiece } from "./pieces";
import "./showroom.css";

export type ShowroomView = "deck" | "page";

interface Props {
  direction: Direction;
  kept: string[];
  skipped: string[];
  view: ShowroomView;
  /** Pieces allowed by the user's limits, offered as extras after the picks. */
  allowed: string[];
  /** Where the user's own 3D model can be read from right now. */
  modelUrl?: string;
  onView: (v: ShowroomView) => void;
  onChange: (kept: string[], skipped: string[]) => void;
  onClose: () => void;
}

/** "FlyThrough" to "Fly through". The two Vanta pieces share a component, so they go by their effect. */
const label = (p: Piece) => (p.name === "VantaScene" ? `Vanta ${p.id.replace("vanta-", "")}` : p.name.replace(/(?<=[a-z])[A-Z]/g, (c) => ` ${c.toLowerCase()}`));


let webgl: boolean | undefined;
function hasWebGL() {
  if (webgl === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    webgl = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webgl;
}

const ModelUrl = createContext<string | undefined>(undefined);

/** A piece, or a plain reason why this device cannot show it. Every heavy piece draws with WebGL. */
function Play({ piece, direction, progress, order }: { piece: Piece; direction: Direction; progress: Progress; order?: string[] }) {
  const modelUrl = useContext(ModelUrl);
  if (piece.heavy && !hasWebGL()) return <p className="sr-fail">This one needs WebGL, and this browser has it turned off or does not support it.</p>;
  if (piece.source === "vanta" && prefersStill()) return <p className="sr-fail">This one only moves, and your device asks for less motion.</p>;
  return <PlayPiece piece={piece} direction={direction} progress={progress} order={order} modelUrl={modelUrl} />;
}

/** Full-screen: watch each component run, keep or skip it, then scroll the kept ones as one page. */
export default function Showroom(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    const from = document.activeElement as HTMLElement | null;
    d.showModal();
    // React has already taken the dialog out of the page by now, so the browser no longer hands focus back.
    return () => { d.close(); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);
  // The control that had focus goes away when the view changes, so each view says where focus starts.
  useEffect(() => {
    dialog.current!.querySelector<HTMLElement>("[data-start]")?.focus({ preventScroll: true });
  }, [props.view]);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  // React events bubble through portals, and the canvas behind this would pan and zoom on them.
  return createPortal(
    <dialog ref={dialog} className="sr" style={letteringVars(props.direction.template) as CSSProperties} aria-label="Component showroom" onCancel={(e) => { e.preventDefault(); props.onClose(); }} onClose={() => { if (dialog.current && !dialog.current.open) props.onClose(); }} onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onWheel={stop} onKeyDown={stop} onClick={stop} onFocus={stop}>
      <ModelUrl.Provider value={props.modelUrl}>{props.view === "deck" ? <Deck {...props} /> : <Page {...props} />}</ModelUrl.Provider>
    </dialog>,
    document.body,
  );
}

function Deck({ direction, kept, skipped, allowed, onChange, onView, onClose }: Props) {
  const queue = useMemo(() => {
    const picks = direction.picks.map((p) => p.id);
    return [...picks, ...PIECES.map((p) => p.id).filter((id) => allowed.includes(id) && !picks.includes(id))];
  }, [direction, allowed]);
  const suggested = direction.picks.length;
  const first = queue.findIndex((id) => !kept.includes(id) && !skipped.includes(id));
  // One past the end is the summary.
  const [at, setAt] = useState(first < 0 ? queue.length : first);
  const [said, setSaid] = useState("");
  const piece = pieceById(queue[at] ?? "");
  const ended = !piece;

  const answer = (keep: boolean) => {
    if (!piece) return;
    const k = kept.filter((id) => id !== piece.id), s = skipped.filter((id) => id !== piece.id);
    // Kept pieces stay in the director's scroll order, whatever order they were judged in.
    // One already on the page keeps the place the user gave it.
    if (keep && kept.includes(piece.id)) k.splice(kept.indexOf(piece.id), 0, piece.id);
    else if (keep) {
      const rank = (id: string) => (pieceById(id)!.role === "close" ? 1000 : 0) + queue.indexOf(id);
      const before = k.findIndex((id) => rank(id) > rank(piece.id));
      k.splice(before < 0 ? k.length : before, 0, piece.id);
    } else s.push(piece.id);
    onChange(k, s);
    setSaid(`${keep ? "Kept" : "Skipped"} ${label(piece)}.`);
    if (at === suggested - 1 && k.length >= 2) onView("page");
    else setAt(at + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowRight" && e.key !== "ArrowLeft") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      // Holding the key down must not run through the whole deck.
      if (!e.repeat) answer(e.key === "ArrowRight");
    };
    // Capture: the dialog stops key events from reaching the canvas behind it, and would stop them here too.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  // The buttons are swapped for others at the summary, and back.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { root.current!.querySelector<HTMLElement>("[data-start]")?.focus({ preventScroll: true }); }, [ended]);
  // "Back" goes away on the first one.
  useEffect(() => { if (!root.current!.contains(document.activeElement)) root.current!.querySelector<HTMLElement>("[data-start]")?.focus({ preventScroll: true }); }, [at]);

  const need = kept.length ? "One kept. Keep one more to make a page." : "Keep at least two to make a page.";
  const seePage = kept.length >= 2 && <button type="button" className={`sr-btn${ended ? " sr-keep" : ""}`} data-start={ended || undefined} onClick={() => onView("page")}>See the page ({kept.length})</button>;

  if (!piece) return (
    <div className="sr-end" ref={root}>
      <p className="sr-sr" role="status">{said} That was the last one.</p>
      <div className="sr-end-body">
        <h2>You have seen all {queue.length}.</h2>
        <p>{kept.length >= 2 ? `You kept ${kept.length}. See them as one page${kept.length < queue.length ? ", or look again at any you skipped" : ""}.` : `${kept.length ? "You kept one" : "You skipped them all"}. A page needs at least two. Pick any below to look again.`}</p>
        <ul className="sr-again">
          {queue.map((id, i) => {
            const p = pieceById(id)!;
            return <li key={id}><button type="button" className="sr-name" onClick={() => setAt(i)}><strong>{label(p)}</strong> <span>{kept.includes(id) ? "Kept" : "Skipped"}</span></button></li>;
          })}
        </ul>
      </div>
      <footer className="sr-bar sr-bar-end">
        <div className="sr-actions">
          <button type="button" className="sr-btn" onClick={onClose}>Close</button>
          <button type="button" className={`sr-btn${seePage ? "" : " sr-keep"}`} data-start={seePage ? undefined : true} onClick={() => { setSaid(""); setAt(0); }}>Watch from the start</button>
          {seePage}
        </div>
      </footer>
    </div>
  );

  const c = pieceContext(direction, piece.id);
  const { colours } = c;
  const pick = direction.picks.find((p) => p.id === piece.id);
  const extra = at >= suggested;
  const count = extra ? `Extra ${at - suggested + 1} of ${queue.length - suggested}` : `${at + 1} of ${suggested}`;
  const state = kept.includes(piece.id) ? "Kept" : skipped.includes(piece.id) ? "Skipped" : null;
  return (
    <div className="sr-deck" ref={root} style={{ "--sc-bg": colours.bg, "--sc-ink": colours.ink, "--sc-accent": colours.accent, "--sc-second": colours.second } as React.CSSProperties}>
      <p className="sr-sr" role="status">{said} {count}. {piece.does}{state && ` ${state}.`}</p>
      <Stage key={piece.id} piece={piece} direction={direction} line={piece.headline ? c.line : ""} />
      <header className="sr-top">
        <p className="sr-count">{count}{state && <span> {state}</span>}</p>
        <button type="button" className="sr-btn" onClick={onClose}>Close</button>
      </header>
      <footer className="sr-bar">
        <div className="sr-info">
          <h2>{piece.does}</h2>
          <p>{pick && pick.why !== piece.does ? `${pick.why} ` : ""}<span>{piece.name} from {SOURCE_NAMES[piece.source]}.<span className="sr-techs"> {piece.techs.map((t) => TECHS[t].name).join(", ")}.</span></span></p>
          {kept.length > MAX_PICKS && <p className="sr-need">You have kept {kept.length}. More than {MAX_PICKS} on one page can crash phones and older computers.</p>}
          {kept.length < 2 && <p className="sr-need">{at === suggested ? "Those were the picks for you. These are extras. " : ""}{need}</p>}
        </div>
        <div className="sr-actions">
          {at > 0 && <button type="button" className="sr-btn" onClick={() => { setSaid(""); setAt(at - 1); }}>Back</button>}
          <button type="button" className="sr-btn" onClick={() => answer(false)}>Skip</button>
          <button type="button" className="sr-btn sr-keep" data-start onClick={() => answer(true)}>Keep it</button>
          {seePage}
        </div>
      </footer>
    </div>
  );
}

/** One piece on the big screen. Scroll scenes play themselves here, forwards and back, so they can be judged without scrolling. */
function Stage({ piece, direction, line }: { piece: Piece; direction: Direction; line?: string }) {
  const progress = useRef(prefersStill() ? stillAt(piece) : 0);
  // Skipping quickly should not start, and throw away, a WebGL scene for every key press.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 110);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!settled || piece.role !== "scroll" || prefersStill()) return;
    const t = gsap.fromTo(progress, { current: 0 }, { current: 1, duration: 9, ease: "sine.inOut", yoyo: true, repeat: -1 });
    return () => { t.kill(); };
  }, [piece, settled]);
  return (
    <div className="sr-play sc-stage">
      <div className="sc-card">
        {settled && <Live><Play piece={piece} direction={direction} progress={progress} /></Live>}
        {line && <div className="sc-title"><p className="sc-line">{line}</p></div>}
      </div>
    </div>
  );
}

function Page({ direction, kept, skipped, onChange, onView, onClose }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(0);
  const [said, setSaid] = useState("");
  const pieces = kept.map(pieceById).filter((p): p is Piece => !!p);
  const order = kept.join();
  // Scenes read their scroller on mount, so it has to exist first.
  useEffect(() => setReady(true), []);
  const lenis = useSmoothScroll(scroller, ready);

  /** The scene on screen and how many screens into it we are, so a change around it does not move the visitor. */
  const place = useRef({ id: kept[0]!, index: 0, into: 0 });
  const scenes = () => [...scroller.current!.querySelectorAll<HTMLElement>(".sc")];
  const top = (el: HTMLElement) => el.getBoundingClientRect().top - scroller.current!.getBoundingClientRect().top + scroller.current!.scrollTop;
  const scrollTo = useCallback((y: number) => {
    if (lenis.current) lenis.current.scrollTo(y, { immediate: true, force: true });
    else scroller.current!.scrollTop = y;
  }, [lenis]);
  const read = () => {
    const root = scroller.current!;
    const tops = scenes().map(top);
    // A scene counts as the current one from the moment it covers half the screen.
    let i = 0;
    while (i + 1 < tops.length && tops[i + 1]! <= root.scrollTop + root.clientHeight / 2) i++;
    place.current = { id: pieces[i]?.id ?? "", index: i, into: (root.scrollTop - (tops[i] ?? 0)) / root.clientHeight };
    setNow(i);
  };
  const restore = useCallback(() => {
    const root = scroller.current;
    if (!root) return;
    const { id, index, into } = place.current;
    const all = [...root.querySelectorAll<HTMLElement>(".sc")];
    const same = order.split(",").indexOf(id);
    const el = all[same < 0 ? Math.min(index, all.length - 1) : same];
    if (!el) return;
    lenis.current?.resize();
    scrollTo(el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop + (same < 0 ? 0 : into * root.clientHeight));
    ScrollTrigger.refresh();
  }, [order, lenis, scrollTo]);
  // The stage changes height with the window and with the strip below it. Only the window makes ScrollTrigger measure again.
  useEffect(() => {
    if (!ready) return;
    restore();
    const ro = new ResizeObserver(restore);
    ro.observe(scroller.current!);
    return () => ro.disconnect();
  }, [ready, restore]);

  // A button that just reached the end of the list, or left with its row, hands focus on.
  useLayoutEffect(() => {
    const a = document.activeElement as HTMLButtonElement | null;
    if (!editing || !list.current || (a && a !== document.body && a.tagName !== "DIALOG" && !a.disabled)) return;
    const row = a?.closest("li") ?? list.current.children[Math.min(gone.current, list.current.children.length - 1)];
    row?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [order, editing]);
  const gone = useRef(0);
  // A long list opens at the scene on screen.
  useEffect(() => { if (editing) list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" }); }, [editing]);

  const move = (i: number, by: number) => {
    const next = [...kept];
    const [x] = next.splice(i, 1);
    next.splice(i + by, 0, x!);
    setSaid(`${label(pieces[i]!)} is now ${i + by + 1} of ${kept.length}.`);
    onChange(next, skipped);
  };
  const remove = (i: number) => {
    gone.current = i;
    setSaid(`${label(pieces[i]!)} removed. ${kept.length - 1} left.`);
    onChange(kept.filter((k) => k !== pieces[i]!.id), [...skipped, pieces[i]!.id]);
  };

  return (
    <div className="sr-page">
      <div ref={scroller} className="sr-scroll" tabIndex={0} data-start role="region" aria-label="Your page. Scroll it." onScroll={read} style={{ background: direction.colours.bg }}>
        <div>
          {ready && pieces.map((p, i) => {
            const c = pieceContext(direction, p.id, pieces.map((x) => x.id));
            return (
              <Scene key={p.id} length={p.length} still={stillAt(p)} last={i === pieces.length - 1} colours={c.colours} scroller={scroller} line={p.headline ? c.line : undefined}>
                {(progress) => <Play piece={p} direction={direction} progress={progress} order={pieces.map((x) => x.id)} />}
              </Scene>
            );
          })}
        </div>
      </div>
      <Film />
      <div className="sr-dock">
        <p className="sr-sr" role="status">{said}</p>
        {editing && (
          <div className="sr-panel" id="sr-order">
            <ol className="sr-order" ref={list}>
              {pieces.map((p, i) => (
                <li key={p.id}>
                  <button type="button" className="sr-name" aria-current={i === now || undefined} onClick={() => scrollTo(top(scenes()[i]!))}>{i + 1}. {label(p)}</button>
                  <button type="button" className="sr-mini" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${label(p)} up`}>Up</button>
                  <button type="button" className="sr-mini" disabled={i === pieces.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${label(p)} down`}>Down</button>
                  <button type="button" className="sr-mini" disabled={pieces.length <= 2} onClick={() => remove(i)} aria-label={`Remove ${label(p)}`}>Remove</button>
                </li>
              ))}
            </ol>
            <p>{pieces.length <= 2 ? "A page needs at least two, so these stay. Add more to swap one out." : "Press a name to jump to it."}</p>
          </div>
        )}
        <div className="sr-actions">
          <p><strong>{Math.min(now + 1, pieces.length)} of {pieces.length}</strong> <span>Scroll the page. The ZIP has this same page.</span></p>
          <button type="button" className="sr-btn" onClick={() => onView("deck")}>More components</button>
          <button type="button" className="sr-btn" aria-expanded={editing} aria-controls="sr-order" onClick={() => setEditing(!editing)}>{editing ? "Done" : "Reorder"}</button>
          {/* A double click on the last "Keep it" lands here, and must not close the page it just opened. */}
          <button type="button" className="sr-btn sr-keep" onClick={(e) => { if (e.detail < 2) onClose(); }}>Use this page</button>
        </div>
      </div>
    </div>
  );
}
