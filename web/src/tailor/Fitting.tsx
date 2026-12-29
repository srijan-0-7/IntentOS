import "@fontsource-variable/inter-tight/wght.css";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import { useEffect, useRef, useState } from "react";
import type { Direction } from "../../../shared/contract";
import { ANSWER_CHARS, LEVELS, LEVEL_TEXT, NAMED_PALETTES, okColours, templateById, type Template, type TemplateId, readNeeds, readableOn, type Answers, type Colours, type Level, type Profile, type Question } from "../../../shared/tailor";

/* ------------------------------------------------------------- who you are */

export function Reading({ profile, level, onLevel }: { profile: Profile; level: Level; onLevel: (l: Level) => void }) {
  const axis = profile.level === "technical" ? "craft" : profile.level === "taste" ? "taste" : "objective";
  const quotes = [...new Set(profile.signals.filter((s) => s.axis === axis).sort((a, b) => b.weight - a.weight).map((s) => s.quote))].slice(0, 3);
  return (
    <div className="tl-reading">
      <p className="tl-body">
        {LEVEL_TEXT[profile.level].read}
        {quotes.length > 0 && <span className="tl-dim"> I went by {quotes.map((q, i) => <span key={q}>{i > 0 && (i === quotes.length - 1 ? " and " : ", ")}&ldquo;{q}&rdquo;</span>)}.</span>}
      </p>
      <fieldset className="tl-seg tl-levels">
        <legend className="tl-sr">How much do you want to decide?</legend>
        {LEVELS.map((l) => (
          <label key={l} className="tl-seg-opt" data-on={l === level ? "" : undefined}>
            <input type="radio" name="level" checked={l === level} onChange={() => onLevel(l)} />{LEVEL_TEXT[l].name}
          </label>
        ))}
      </fieldset>
      <p className="tl-note">{LEVEL_TEXT[level].does}</p>
    </div>
  );
}

/* --------------------------------------------------------------- questions */

export function Questions({ questions, answers, onAnswer, onDone }: { questions: Question[]; answers: Answers; onAnswer: (id: string, value: string) => void; onDone: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, questions.findIndex((q) => !answers[q.id])));
  const [own, setOwn] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const i = Math.min(at, questions.length - 1);
  const q = questions[i];
  useEffect(() => {
    const a = q ? answers[q.id] ?? "" : "";
    setOwn(q && a && !q.options.some((o) => o.label === a) ? a : "");
    if (moved.current) heading.current?.focus({ preventScroll: true });
    // Only when the question changes: typing must not move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id]);
  if (!q) return <p className="tl-note">You already answered everything I would ask.</p>;

  const go = (to: number) => { moved.current = true; if (to >= questions.length) onDone(); else setAt(Math.max(0, to)); };
  const answer = (v: string) => { onAnswer(q.id, v); go(i + 1); };
  return (
    <div className="tl-q">
      <p className="tl-note">{q.group}, question {i + 1} of {questions.length}</p>
      <h4 ref={heading} tabIndex={-1} className="tl-q-h">{q.ask}</h4>
      <div className="tl-opts">
        {q.options.map((o) => (
          <button key={o.label} type="button" className="tl-opt" aria-pressed={answers[q.id] === o.label} onClick={() => answer(o.label)}>
            <strong>{o.label}</strong>{o.tell !== o.label && q.group !== "Feel" && q.group !== "Material" && q.group !== "Outcome" && <span>{o.tell}</span>}
          </button>
        ))}
      </div>
      <form className="tl-ref-link" onSubmit={(e) => { e.preventDefault(); if (own.trim()) answer(own.trim()); }}>
        <label className="tl-sr" htmlFor="own-answer">Your own answer</label>
        <input id="own-answer" className="tl-input" maxLength={ANSWER_CHARS} placeholder="Or say it your way" value={own} onChange={(e) => setOwn(e.target.value)} />
        <button className="tl-btn" disabled={!own.trim()}>Use this</button>
      </form>
      <div className="tl-actions">
        {i > 0 && <button type="button" className="tl-btn ghost" onClick={() => go(i - 1)}>Back</button>}
        <button type="button" className="tl-btn ghost" onClick={() => answer("")}>You decide this one</button>
        {questions.length - i > 2 && <button type="button" className="tl-btn ghost" onClick={onDone}>You decide the rest</button>}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- colours */

export interface PickedPalette { name: string; colours: Colours }
const KEYS: { key: keyof Colours; label: string }[] = [{ key: "bg", label: "Background" }, { key: "ink", label: "Text" }, { key: "accent", label: "Accent" }, { key: "second", label: "Second" }];
const same = (a: Colours, b: Colours) => KEYS.every(({ key }) => a[key].toLowerCase() === b[key].toLowerCase());

/** Which class of site it should feel like. Each card is set in that template's own lettering and colours. */
export function Templates({ list, direction, onPick }: { list: Template[]; direction: Direction; onPick: (id: TemplateId) => void }) {
  return (
    <fieldset className="tl-palettes tl-templates">
      <legend className="tl-ref-h">Which of these feels like you?</legend>
      {list.map((t) => {
        const on = direction.template === t.id, c = on ? direction.colours : t.palettes[0]!.colours, f = t.type;
        return (
          <label key={t.id} className="tl-palette" data-on={on ? "" : undefined}>
            <input type="radio" name="template" checked={on} onChange={() => onPick(t.id)} />
            <span className="tl-cloth" style={{ background: c.bg, color: c.ink }} aria-hidden="true">
              <span style={{ fontFamily: `"${f.family}", system-ui`, fontWeight: f.weight, letterSpacing: f.tracking, lineHeight: f.leading, textTransform: f.caps ? "uppercase" : "none", fontSize: `${Math.min(3, 16 / Math.max(5, [...direction.word].length))}rem` }}>{direction.word}</span>
              <span className="tl-cloth-row"><span style={{ background: c.accent, color: readableOn(c.accent) }}>{direction.action}</span><span style={{ background: c.second }} /></span>
            </span>
            <span><strong>{t.name}</strong>, like {t.like.join(" and ")}. {t.feel}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function Palettes({ transcript, direction, cut, picked, moves, onPick }: { moves: boolean; transcript: string; direction: Direction; cut: Colours | null; picked: PickedPalette | null; onPick: (p: PickedPalette | null) => void }) {
  const needs = readNeeds(transcript);
  const [mix, setMix] = useState<Colours>(picked?.colours ?? direction.colours);
  const light = (hex: string) => readableOn(hex) === "#0b0b0b";
  const ranked = NAMED_PALETTES
    .filter((p) => okColours(p.colours, needs.bans))
    .map((p, i) => ({ p, score: (transcript.match(new RegExp(p.suits.source, "gi")) ?? []).length * 3 + (needs.dark && !needs.light ? (light(p.colours.bg) ? -4 : 2) : needs.light && !needs.dark ? (light(p.colours.bg) ? 2 : -4) : 0) - i * 0.01 }))
    .sort((a, b) => b.score - a.score).slice(0, cut ? 5 : 6).map(({ p }) => ({ name: p.name, colours: p.colours }));
  const tiles: PickedPalette[] = [...(cut ? [{ name: direction.by === "model" ? "Cut for your words" : "The starting colours", colours: cut }] : []), ...(templateById(direction.template)?.palettes ?? []).filter((p) => okColours(p.colours, needs.bans)), ...ranked].filter((t, i, all) => all.findIndex((x) => same(x.colours, t.colours)) === i).slice(0, 6);
  const mixOk = okColours(mix, []) !== null;
  return (
    <>
      <fieldset className="tl-palettes">
        <legend className="tl-ref-h">Colours</legend>
        {tiles.map((t) => {
          const on = !!picked && same(picked.colours, t.colours);
          const c = t.colours;
          return (
            <label key={t.name} className="tl-palette" data-on={on ? "" : undefined}>
              <input type="radio" name="palette" checked={on} onChange={() => { onPick(t); setMix(c); }} />
              <span className="tl-cloth" style={{ background: c.bg, color: c.ink }} aria-hidden="true">
                <span className="tl-cloth-word" style={{ fontFamily: `"${(templateById(direction.template)?.type.family ?? "Bricolage Grotesque Variable")}", system-ui`, textTransform: templateById(direction.template)?.type.caps ? "uppercase" : "none", fontSize: `${Math.min(2.6, 15 / Math.max(5, [...direction.word].length))}rem` }}>{direction.word}</span>
                <span className="tl-cloth-row"><span style={{ background: c.accent, color: readableOn(c.accent) }}>{direction.action}</span><span style={{ background: c.second }} /></span>
              </span>
              <span>{t.name}</span>
            </label>
          );
        })}
      </fieldset>
      <details className="tl-mix">
        <summary>Mix your own</summary>
        <div className="tl-mix-row">
          {KEYS.map(({ key, label }) => (
            <label key={key} className="tl-note">{label}<input type="color" value={mix[key]} onChange={(e) => setMix({ ...mix, [key]: e.target.value })} /></label>
          ))}
          <button type="button" className="tl-btn" disabled={!mixOk} onClick={() => onPick({ name: "Mixed by you", colours: mix })}>Use this mix</button>
        </div>
        {!mixOk && <p className="tl-error" role="status">Text or accent is too hard to read on that background. Move them further apart.</p>}
      </details>
      {picked && <p className="tl-note" role="status">Using {picked.name}.{moves ? " Motion now plays in these colours." : ""} <button type="button" className="tl-link" onClick={() => onPick(null)}>Undo</button></p>}
    </>
  );
}
