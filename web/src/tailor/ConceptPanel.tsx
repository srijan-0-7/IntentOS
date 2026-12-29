import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Concept, Direction, EngineId, KitFile, Material, ProfileResponse, WebBrief } from "../../../shared/contract";
import {
  LEVEL_TEXT, PRODUCT_SCENES, withModel, MATERIAL_CHARS, MATERIAL_QUESTIONS, ONE_PROMPT, TECHNIQUES, TECHS, allowedPieces, blueprintFor, classifyLink, directByRules, directionBrief, rankTemplates, templateQuestions, namedReference, openQuestions, pieceById,
  readNeeds, readProfile, readReferenceUrl, type Answers, type Closeness, type FigmaChoice, type Level, type Piece, type Profile, type Reference, type TemplateId,
} from "../../../shared/tailor";
import { readReference, writeConcepts, writeDirection } from "../api";
import type { EngineStatus } from "../components/EngineSwitch";
import { Thinking } from "../components/Thinking";
import { Palettes, Templates, Questions, Reading, type PickedPalette } from "./Fitting";
import { ACCEPT, addFiles, type OwnFile } from "./ownFiles";
import { ModelCard, readModel, useModelUrl, type LeadModel } from "./ModelCard";
import type { Turn } from "./importModel";
import { readImage } from "./readImage";
import type { ShowroomView } from "./Showroom";
import "./tailor.css";

const Showroom = lazy(() => import("./Showroom"));

export type StepId = "answers" | "look" | "motion" | "yours" | "handover";

export interface TailorState {
  /** What the request said about the person, and what they chose to be. */
  profile: Profile;
  level: Level;
  answers: Answers;
  palette: PickedPalette | null;
  /** The palette the model or the rules cut, kept so a pick can be undone. */
  cut: Direction["colours"] | null;
  closeness: Closeness;
  files: OwnFile[];
  /** The 3D model the scenes show. Its clean GLB is also in files. */
  lead: LeadModel | null;
  step: StepId;
  /** Techniques and components for this request. Keyword picks until a model writes one. No picks when motion was refused. */
  direction: Direction;
  directionBy: string;
  /** Component ids the user kept, in scroll order, and the ones they passed on. */
  kept: string[];
  skipped: string[];
  material: Material;
  concepts: Concept[];
  /** Where the ideas came from, and how many drafts were thrown out. */
  source: { label: string; rejected: number } | null;
  /** The picked concept, or null to let the coding agent pitch. */
  conceptId: string | null;
  reference: Reference | null;
  figma: FigmaChoice;
  figmaUrl: string;
}

export const initialTailor = (transcript: string, person?: ProfileResponse | null): TailorState => {
  const profile = person?.profile ?? readProfile(transcript);
  const named = namedReference(transcript);
  const url = readReferenceUrl(transcript) ?? named?.url ?? null;
  const rules = directByRules(directionBrief(transcript, null, undefined, undefined, profile.reading));
  return {
    profile, level: profile.level, answers: {}, palette: null, cut: null, files: [], lead: null, step: "answers",
    // Someone with taste who names a site wants that site. For a working shop, the blueprint leads and the site sets the bar.
    closeness: profile.level === "guided" && !readReferenceUrl(transcript) ? "level" : "match",
    direction: readNeeds(transcript).noMotion ? { ...rules, picks: [], techniques: [] } : rules, directionBy: "", kept: [], skipped: [],
    material: { thing: "", gesture: "", truth: "", files: "" },
    concepts: [], source: null, conceptId: null, reference: url ? { kind: "url", label: new URL(url).hostname.replace(/^www\./, ""), url } : null, figma: "unasked", figmaUrl: "",
  };
};

interface Props {
  web: WebBrief;
  transcript: string;
  state: TailorState;
  onChange: (update: (prev: TailorState) => TailorState) => void;
  /** The engine that answered the request. "rules" has no model, so ideas need another one. */
  engine: EngineId;
  engineStatus: EngineStatus;
  /** The report is being re-run (an answer to the clarifying question is in flight). */
  rerunning?: boolean;
  /** The finished prompt and kit files, for the ZIP. */
  prompt: string;
  kit: KitFile[];
}

const STEPS: { id: StepId; name: string; title: string }[] = [
  { id: "answers", name: "You", title: "First, a few questions." },
  { id: "look", name: "Look", title: "Choose how it looks." },
  { id: "motion", name: "Motion", title: "Now see it move." },
  { id: "yours", name: "Your things", title: "Add what only you have." },
  { id: "handover", name: "Handover", title: "One ZIP, one prompt." },
];

const MODEL_NAMES: Record<EngineId, string> = { gemini: "Gemini", cloud: "Cloud Qwen", local: "the operator model", rules: "" };

const label = (p: Piece) => (p.name === "VantaScene" ? `Vanta ${p.id.replace("vanta-", "")}` : p.name.replace(/(?<=[a-z])[A-Z]/g, (c) => ` ${c.toLowerCase()}`));

/** The showroom is loaded on demand. If that fails, the panel stays and says so. */
class RoomGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className="tl-error" role="alert">The components did not load. Check your connection, then reload this page. Copy your request first.</p> : this.props.children; }
}

/** Stand-in while /api/refine is in flight for a website request, or after it failed. The timer is real elapsed time. */
export function TailorPending({ status, onRetry }: { status: "generating" | "error"; onRetry?: () => void }) {
  const failed = status === "error";
  return (
    <section className="tl-panel tl-pending" aria-labelledby="tailor-pending-h" aria-busy={!failed}>
      <p className="tl-kicker">Build the page</p>
      <h3 id="tailor-pending-h" className="tl-h">{failed ? "That request failed." : "Reading your request."}</h3>
      <p className="tl-sub">{failed ? "Nothing came back, and nothing was changed." : "Next: real, moving components to keep or skip."}</p>
      <div className="tl-wait">
        <Thinking label={failed ? "Request failed" : "Waiting for your prompt"} status={failed ? "error" : "working"} timer={!failed} />
        {failed && onRetry && <button type="button" className="tl-btn primary" onClick={onRetry}>Try again</button>}
      </div>
    </section>
  );
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="tl-btn mini" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* user can select */ } }}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function ConceptPanel({ web, transcript, state, onChange, engine, engineStatus, rerunning = false, prompt, kit }: Props) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"reference" | "concepts" | "direction" | "zip" | null>(null);
  const [room, setRoom] = useState<ShowroomView | null>(null);
  const [directionError, setDirectionError] = useState<string | null>(null);
  const [zipNote, setZipNote] = useState<string | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const solid = state.lead?.report.parts === 1;
  const allowed = useMemo(() => allowedPieces(directionBrief(transcript)).map((p) => p.id).filter((id) => !solid || id !== "exploded-object"), [transcript, solid]);
  const [modelBusy, setModelBusy] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const modelUrl = useModelUrl(state.lead);
  const [note, setNote] = useState<string | null>(null);
  const [conceptError, setConceptError] = useState<string | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const alive = useRef(true);
  const actions = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // Replies that land after this request was replaced must not touch the next one.
  const update: Props["onChange"] = (u) => { if (alive.current) onChange(u); };
  const set = (patch: Partial<TailorState>) => update((prev) => ({ ...prev, ...patch }));

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (thumb) URL.revokeObjectURL(thumb); }, [thumb]);

  const open = (view: ShowroomView) => { opener.current = document.activeElement as HTMLElement; setRoom(view); };
  // Back to the button that opened the showroom, or to the next step if that button has changed.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !room) {
      const from = opener.current as HTMLButtonElement | null;
      const back = from?.isConnected && !from.disabled && actions.current?.contains(from) ? from : actions.current?.querySelector<HTMLElement>(".tl-btn.primary");
      back?.focus({ preventScroll: true });
    }
    wasOpen.current = room !== null;
  }, [room]);

  const writer = ([engine, "gemini", "cloud", "local"] as EngineId[]).find((e) => e !== "rules" && engineStatus[e] === "up") ?? null;
  const checking = !writer && Object.values(engineStatus).includes("checking");
  const answered = MATERIAL_QUESTIONS.filter((q) => state.material[q.key].trim()).length;
  const picked = state.concepts.find((c) => c.id === state.conceptId) ?? null;
  const keptList = state.kept.map(pieceById).filter((p): p is Piece => !!p);
  const direction = state.direction;
  const locked = busy !== null || rerunning;
  const still = readNeeds(transcript).noMotion;
  const kind = state.profile.reading?.kind;
  const questions = useMemo(() => openQuestions({ transcript, level: state.level, kind }), [transcript, state.level, kind]);
  const blueprint = useMemo(() => blueprintFor({ transcript, level: state.level, kind }), [transcript, state.level, kind]);
  const steps = STEPS.filter((x) => x.id !== "motion" || (!still && state.level !== "guided"));
  const step = steps.some((x) => x.id === state.step) ? state.step : "handover";
  const at = steps.findIndex((x) => x.id === step);
  const top = useRef<HTMLHeadingElement>(null);
  const goTo = (id: StepId) => { set({ step: id }); requestAnimationFrame(() => top.current?.focus({ preventScroll: true })); };
  const next = steps[at + 1];
  const setPalette = (p: PickedPalette | null) => update((prev) => {
    const cutColours = prev.cut ?? prev.direction.colours;
    return { ...prev, palette: p, cut: cutColours, direction: { ...prev.direction, colours: p?.colours ?? cutColours } };
  });

  const best = state.profile.reading?.template;
  const templates = useMemo(() => {
    const list = rankTemplates(transcript, { calm: readNeeds(transcript).calm, loud: readNeeds(transcript).loud });
    return [...list.filter((t) => t.id === best), ...list.filter((t) => t.id !== best)];
  }, [transcript, best]);
  const setTemplate = (id: TemplateId) => update((prev) => {
    if (prev.direction.template === id) return prev;
    // A new template means new components; what the user kept from the old one no longer belongs.
    const rules = directByRules({ ...directionBrief(transcript, prev.material, undefined, id, prev.profile.reading), modelParts: prev.lead?.report.parts });
    const next = still ? { ...rules, picks: [], techniques: [] } : rules;
    return { ...prev, direction: { ...next, ...(prev.direction.model ? { model: prev.direction.model } : {}), colours: prev.palette?.colours ?? next.colours }, directionBy: "", cut: null, kept: [], skipped: [] };
  });

  async function onFile(file: File | undefined) {
    if (!file || busy) return;
    setBusy("reference");
    setNote(null);
    try {
      const reference = await readImage(file);
      setThumb(URL.createObjectURL(file));
      update((prev) => ({ ...prev, reference, files: [...prev.files.filter((f) => f.kind !== "reference"), { path: `study/from-you/reference.${file.name.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "") || "png"}`, kind: "reference", file }] }));
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function onLink() {
    const c = classifyLink(link);
    if (!c) return setNote("That does not look like a link.");
    setNote(null);
    if (c.kind === "figma") {
      update((prev) => ({ ...prev, figmaUrl: c.url, figma: prev.figma === "manual" ? "manual" : "agent" }));
      setNote("That is a Figma design. It is saved under Your things.");
      return;
    }
    setBusy("reference");
    try {
      const r = await readReference(c.url);
      set({ reference: { ...r, kind: "url" } });
      setThumb(null);
      setLink("");
    } catch (e) {
      if ((e as Error).message === "Cancelled.") return;
      setNote(`${(e as Error).message} The builder will still study it in a real browser.`);
      set({ reference: { kind: "url", label: new URL(c.url).hostname, url: c.url } });
    } finally {
      setBusy(null);
    }
  }

  const setLead = (lead: LeadModel | null) => update((prev) => {
    const files = prev.files.filter((f) => f.path !== prev.lead?.own.path), brief = directionBrief(transcript, prev.material, undefined, prev.direction.template, prev.profile.reading);
    const direction = readNeeds(transcript).noMotion ? prev.direction : withModel(prev.direction, brief, lead ? { path: lead.own.path, parts: lead.report.parts } : null);
    const here = new Set([...allowedPieces(brief).map((p) => p.id), ...direction.picks.map((p) => p.id)].filter((id) => lead?.report.parts !== 1 || id !== "exploded-object"));
    return { ...prev, lead, files: lead ? [...files, lead.own] : files, direction, kept: prev.kept.filter((id) => here.has(id)), skipped: prev.skipped.filter((id) => !PRODUCT_SCENES.includes(id)) };
  });
  async function onModel(source: File, beside: File[], turn?: Turn) {
    setModelBusy(true);
    setModelError(null);
    try { const lead = await readModel(source, beside, turn, state.lead?.own.note); setLead(lead); } catch (e) { setModelError((e as Error).message); } finally { if (alive.current) setModelBusy(false); }
  }
  /** Takes everything someone picks: the first 3D model leads the page, the rest goes in the ZIP as it is. */
  async function onFiles(incoming: File[]) {
    const { sortModels } = await import("./importModel");
    const { models, rest } = sortModels(incoming), blend = rest.find((f) => /\.blend$/i.test(f.name)), first = models[0];
    const others = [...rest, ...models.slice(1).map((m) => m.file)];
    if (others.length) update((prev) => { const r = addFiles(prev.files, others); setFileNote(r.note); return { ...prev, files: r.files }; });
    if (first) await onModel(first.file, first.beside);
    else if (blend) setModelError("A .blend file only opens in Blender, so it is in your files for the builder but cannot play here. To see it live, open it in Blender, choose File, Export, glTF 2.0, and add the .glb it makes.");
  }
  const modelCard = <ModelCard lead={state.lead} url={modelUrl} direction={state.direction} busy={modelBusy} error={modelError} live={!room} onPick={(f) => void onFiles(f)} onTurn={(t) => { if (state.lead) void onModel(state.lead.source, state.lead.beside, t); }} onRemove={() => { setModelError(null); setLead(null); }} />;

  const siteReference = () => (state.reference?.kind === "url" ? { url: state.reference.url, title: state.reference.title, description: state.reference.description } : undefined);

  async function onDirect() {
    if (!writer || locked) return;
    if (state.kept.length && !window.confirm("Get new picks? This clears the components you kept.")) return;
    setBusy("direction");
    setDirectionError(null);
    try {
      const r = await writeDirection({ transcript, material: state.material, reference: siteReference(), template: direction.template, reading: state.profile.reading, modelParts: state.lead?.report.parts, engine: writer });
      update((prev) => ({ ...prev, cut: r.direction.colours, direction: { ...r.direction, ...(prev.direction.model ? { model: prev.direction.model } : {}), ...(prev.palette ? { colours: prev.palette.colours } : {}) }, directionBy: r.engine.label, kept: [], skipped: [] }));
      if (alive.current) open("deck");
    } catch (e) {
      if ((e as Error).message !== "Cancelled.") setDirectionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function onZip() {
    if (locked) return;
    setBusy("zip");
    setZipNote(null);
    try {
      const { buildZip, save } = await import("./zip");
      const { blob, files } = await buildZip({ direction: state.direction, pieces: state.level === "guided" ? [] : keptList, prompt, kit, files: state.files });
      const name = `${state.direction.word.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "site"}-website.zip`;
      save(blob, name);
      setZipNote(`Saved ${name}: ${files} files, ${Math.round(blob.size / 1024)} KB. Now copy the prompt below.`);
    } catch (e) {
      setZipNote((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function onWrite() {
    if (!writer || locked) return;
    setBusy("concepts");
    setConceptError(null);
    try {
      const r = await writeConcepts({ transcript, material: state.material, reference: siteReference(), engine: writer });
      set({ concepts: r.concepts, conceptId: null, source: { label: r.engine.label, rejected: r.rejected } });
    } catch (e) {
      if ((e as Error).message !== "Cancelled.") setConceptError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const figmaOn = state.figma === "manual" || state.figma === "agent";
  const figmaBad = state.figmaUrl.trim() !== "" && classifyLink(state.figmaUrl)?.kind !== "figma";

  const answeredQs = questions.filter((q) => state.answers[q.id]);
  const own = state.files.filter((f) => f.kind !== "reference");
  const sheet: { name: string; value: string; step: StepId }[] = [
    { name: "Made for", value: `${web.subject || direction.word}. ${LEVEL_TEXT[state.level].name}.${blueprint ? ` ${blueprint.name}.` : ""}`, step: "answers" },
    { name: "Your answers", value: `${answeredQs.map((q) => state.answers[q.id]).join("; ") || "None yet"}.${questions.length > answeredQs.length ? ` ${questions.length - answeredQs.length} left for the builder to decide.` : ""}`, step: "answers" },
    { name: "Colours", value: state.palette ? state.palette.name : "Left to the builder", step: "look" },
    { name: "Reference", value: state.reference ? `${state.reference.label}, ${state.reference.kind === "url" && state.closeness === "match" ? "as close as possible" : "as the bar to reach"}` : "None", step: "look" },
    ...(steps.some((x) => x.id === "motion") ? [{ name: "Motion", value: keptList.length ? keptList.map(label).join(", ") : "Nothing picked, so the builder decides", step: "motion" as StepId }] : []),
    { name: "Your things", value: `${own.length ? `${own.length} ${own.length === 1 ? "file" : "files"}` : "No files, so pictures are stand-ins"}${answered ? `, ${answered} ${answered === 1 ? "note" : "notes"}` : ""}${picked ? `. Idea: ${picked.name}` : ""}`, step: "yours" },
  ];

  return (
    <section className="tl-panel" aria-labelledby="tailor-h">
      <p className="tl-kicker">Build the page</p>
      <ol className="tl-rail">
        {steps.map((x, i) => (
          <li key={x.id}><button type="button" aria-current={x.id === step ? "step" : undefined} data-done={i < at ? "" : undefined} onClick={() => goTo(x.id)}><span>{i + 1}</span>{x.name}</button></li>
        ))}
      </ol>
      <h3 id="tailor-h" ref={top} tabIndex={-1} className="tl-h">{steps[at]!.title}</h3>

      {step === "answers" && (
        <>
          <Reading profile={state.profile} level={state.level} onLevel={(level) => set({ level })} />
          {blueprint && state.level === "guided" && <p className="tl-body">I am building this as a <strong>{blueprint.name.toLowerCase()}</strong>: {blueprint.pages.map((p) => p.name.toLowerCase()).join(", ")}. {blueprint.likeWho.length > 0 && `Made to work as well as ${blueprint.likeWho.slice(0, 2).join(" and ")}, under your own name.`}</p>}
          <Questions key={state.level} questions={questions} answers={state.answers} onAnswer={(id, v) => update((prev) => ({ ...prev, answers: { ...prev.answers, [id]: v } }))} onDone={() => goTo("look")} />
        </>
      )}

      {step === "look" && (
        <>
          {state.level !== "guided" && <Templates list={templates} direction={direction} onPick={setTemplate} />}
          {state.level !== "guided" && templateQuestions(direction.template).map((q) => (
            <fieldset key={q.id} className="tl-seg">
              <legend className="tl-ref-h">{q.ask}</legend>
              {q.options.map((o) => (
                <label key={o.label} className="tl-seg-opt" data-on={state.answers[q.id] === o.label ? "" : undefined}>
                  <input type="radio" name={q.id} checked={state.answers[q.id] === o.label} onChange={() => update((prev) => ({ ...prev, answers: { ...prev.answers, [q.id]: o.label } }))} />{o.label}
                </label>
              ))}
            </fieldset>
          ))}
          <Palettes transcript={transcript} direction={direction} cut={state.cut ?? (direction.by === "model" ? direction.colours : null)} picked={state.palette} moves={steps.some((x) => x.id === "motion")} onPick={setPalette} />
      <div className="tl-block">
        <p className="tl-ref-h">A site you want yours to be like</p>
        <p className="tl-note">Paste a link, or a screenshot. The builder measures it in a real browser before it starts: grid, type sizes, spacing, what scrolls and when.</p>
        <div className="tl-ref-row">
          <form className="tl-ref-link" onSubmit={(e) => { e.preventDefault(); void onLink(); }}>
            <label className="tl-sr" htmlFor="ref-url">Reference link</label>
            <input id="ref-url" className="tl-input" inputMode="url" placeholder="landonorris.com" value={link} onChange={(e) => setLink(e.target.value)} />
            <button className="tl-btn" disabled={busy !== null || !link.trim()}>Use link</button>
          </form>
          <input type="file" accept="image/*" className="tl-sr" disabled={busy !== null} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} id="ref-file" />
          <label htmlFor="ref-file" className="tl-btn" aria-disabled={busy !== null}>Choose image</label>
        </div>
        {busy === "reference" && <div className="tl-note"><Thinking compact label="Reading your reference" /></div>}
        {note && <p className="tl-note" role="status">{note}</p>}
        {state.reference ? (
          <div className="tl-chip">
            {thumb && <img src={thumb} alt="" width={48} height={48} />}
            <div>
              <strong>{state.reference.label}</strong>
              {state.reference.note && <span className="tl-note"> {state.reference.note}</span>}
              {state.reference.palette?.length ? (
                <span className="tl-swatches" role="img" aria-label={`Colours found: ${state.reference.palette.join(", ")}`}>
                  {state.reference.palette.map((c) => <span key={c} style={{ background: c }} title={c} />)}
                </span>
              ) : null}
            </div>
            <button type="button" className="tl-link" onClick={() => { update((prev) => ({ ...prev, reference: null, files: prev.files.filter((f) => f.kind !== "reference") })); setThumb(null); }}>Remove</button>
          </div>
        ) : null}
        {state.reference?.kind === "url" && (
          <fieldset className="tl-seg">
            <legend className="tl-sr">How close should it be?</legend>
            {([["match", "As close as possible"], ["level", "Only as good as this"]] as [Closeness, string][]).map(([id, name]) => (
              <label key={id} className="tl-seg-opt" data-on={state.closeness === id ? "" : undefined}>
                <input type="radio" name="closeness" checked={state.closeness === id} onChange={() => set({ closeness: id })} />{name}
              </label>
            ))}
          </fieldset>
        )}
        {state.reference?.kind === "url" && state.closeness === "match" && <p className="tl-note">Layout, sizes, spacing and motion are matched. The words, pictures and logo are yours.</p>}
      </div>
        </>
      )}

      {step === "motion" && (
        <>
          <ul className="tl-techs">
            {direction.techniques.map((t) => (
              <li key={t.id}>
                <strong>{TECHS[t.id].name}</strong>
                <span>{t.use}</span>
                <span className="tl-dim">{t.quote ? <>From &ldquo;{t.quote}&rdquo;</> : "Added for you"}</span>
              </li>
            ))}
          </ul>
          {direction.thread && <p className="tl-thread">{direction.thread}</p>}
          <p className="tl-note">
            {direction.by === "model"
              ? `Read by ${state.directionBy}. ${direction.picks.length} components picked to fit, all of them live.`
              : `Matched by keywords only, so there is no idea tying them together yet.${writer ? ` ${MODEL_NAMES[writer]} can read the request properly.` : checking ? " Checking which models are available." : ""}`}
          </p>
          {keptList.length > 0 && (
            <ol className="tl-kept">{keptList.map((p) => <li key={p.id}><strong>{label(p)}</strong> <span className="tl-dim">{p.does}</span></li>)}</ol>
          )}
          {keptList.length === 1 && <p className="tl-note">A page needs at least two. Keep one more.</p>}
          {directionError && (
            <div className="tl-failed" role="alert">
              <p><strong>{MODEL_NAMES[writer ?? "gemini"]} did not send any picks.</strong> {directionError}</p>
              <p>{direction.by === "rules" ? "You can try again, or go on now with the keyword picks. They are just as live." : "Your current components are still here. You can try again, or carry on with them."}</p>
            </div>
          )}
          {modelCard}
          <div className="tl-actions" ref={actions}>
            {keptList.length >= 2 ? (
              <>
                <button type="button" className="tl-btn" disabled={locked} onClick={() => open("page")}>Watch the page</button>
                <button type="button" className="tl-btn" disabled={locked} onClick={() => open("deck")}>Change components</button>
                {writer && <button type="button" className="tl-btn ghost" disabled={locked} onClick={onDirect}>New picks from {MODEL_NAMES[writer]}</button>}
              </>
            ) : direction.by === "rules" && writer ? (
              <>
                <button type="button" className="tl-btn primary" disabled={locked} onClick={onDirect}>{directionError ? `Try ${MODEL_NAMES[writer]} again` : `Find components with ${MODEL_NAMES[writer]}`}</button>
                <button type="button" className="tl-btn" disabled={locked} onClick={() => open("deck")}>Use the keyword picks</button>
              </>
            ) : (
              <>
                <button type="button" className="tl-btn primary" disabled={locked} onClick={() => open("deck")}>Watch the components</button>
                {writer && <button type="button" className="tl-btn ghost" disabled={locked} onClick={onDirect}>New picks from {MODEL_NAMES[writer]}</button>}
              </>
            )}
          </div>
          {busy === "direction" && <Thinking label="Choosing techniques and components" />}
          {room && (
            <RoomGuard><Suspense fallback={<p className="tl-note" role="status">Loading the components.</p>}>
              <Showroom direction={direction} kept={state.kept} skipped={state.skipped} allowed={allowed} modelUrl={modelUrl} view={room} onView={setRoom} onChange={(kept, skipped) => set({ kept, skipped })} onClose={() => setRoom(null)} />
            </Suspense></RoomGuard>
          )}
        </>
      )}

      {step === "yours" && (
        <>
          <p className="tl-sub">Photos, a logo, a 3D model, video, fonts, a price list. They go in the ZIP and nowhere else. Anything missing gets a stand-in you can swap later.</p>
          <div className="tl-actions">
            <input type="file" multiple accept={ACCEPT} className="tl-sr" id="own-files" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void onFiles(f); }} />
            <label htmlFor="own-files" className="tl-btn primary">Add files</label>
          </div>
          {!own.length && /photo|video|3D model|brand fonts/i.test(`${state.answers.have ?? ""} ${state.answers.type ?? ""}`) && <p className="tl-body">You said you have {state.answers.have && !/nothing/i.test(state.answers.have) ? state.answers.have.replace(/^[AG]/, (c) => c.toLowerCase()) : "brand fonts"}. Add them here, or the builder has to work without them.</p>}
          {(state.lead || modelBusy || modelError) && modelCard}
          {state.lead && !modelBusy && state.level !== "guided" && keptList.length > 0 && !keptList.some((p) => PRODUCT_SCENES.includes(p.id)) && (
            <div className="tl-actions">
              <p className="tl-body">Your model is in the ZIP, but none of the components you kept shows it.</p>
              <button type="button" className="tl-btn" onClick={() => { set({ step: "motion" }); open("deck"); }}>See it in motion</button>
            </div>
          )}
          {fileNote && <p className="tl-error" role="alert">{fileNote}</p>}
          {state.files.some((f) => f.kind !== "reference") && (
            <ul className="tl-files">
              {state.files.filter((f) => f.kind !== "reference").map((f) => (
                <li key={f.path}>
                  <span><strong>{f.file.name}</strong> <span className="tl-dim">{f.kind}</span></span>
                  <input className="tl-input" aria-label={`What ${f.file.name} shows`} placeholder="What is this?" maxLength={160} value={f.note ?? ""} onChange={(e) => { const v = e.target.value; update((prev) => ({ ...prev, files: prev.files.map((x) => (x.path === f.path ? { ...x, note: v } : x)) })); }} />
                  <button type="button" className="tl-link" aria-label={`Remove ${f.file.name}`} onClick={() => (f.path === state.lead?.own.path ? setLead(null) : update((prev) => ({ ...prev, files: prev.files.filter((x) => x.path !== f.path) })))}>Remove</button>
                </li>
              ))}
            </ul>
          )}
      {state.level !== "guided" && <div className="tl-material">
        {MATERIAL_QUESTIONS.map((q) => (
          <div key={q.key} className="tl-field">
            <label className="tl-label" htmlFor={`mat-${q.key}`}>{q.label}</label>
            <textarea id={`mat-${q.key}`} className="tl-input" rows={2} maxLength={MATERIAL_CHARS} placeholder={q.hint} value={state.material[q.key]} onChange={(e) => { const v = e.target.value; update((prev) => ({ ...prev, material: { ...prev.material, [q.key]: v } })); }} />
          </div>
        ))}
      </div>}

          {state.level === "guided" ? (
            <div className="tl-field">
              <label className="tl-label" htmlFor="mat-more">Anything else worth knowing?</label>
              <textarea id="mat-more" className="tl-input" rows={3} maxLength={MATERIAL_CHARS} placeholder="Open since 1994. Closed on Mondays. Famous for our own pickles." value={state.material.truth} onChange={(e) => { const v = e.target.value; update((prev) => ({ ...prev, material: { ...prev.material, truth: v } })); }} />
            </div>
          ) : (
            <details className="tl-more">
              <summary>An idea to build it around, and Figma</summary>
      <div className="tl-block" aria-busy={busy === "concepts"}>
        <p className="tl-ref-h">Three ideas to build the components around</p>
        {!state.concepts.length && (
          <p className="tl-note">
            {writer
              ? `${MODEL_NAMES[writer]} can write them here${answered ? "." : ", but they will be thin until you answer at least one question above."} Or skip this, and the builder decides the idea itself.`
              : checking ? "Checking which models are available." : "No model is available here, so the builder decides the idea itself."}
          </p>
        )}
        {writer && (
          <div className="tl-actions">
            <button type="button" className={`tl-btn ${state.concepts.length ? "" : "primary"}`} disabled={locked} onClick={onWrite}>
              {state.concepts.length ? "Write three new ones" : `Write ideas with ${MODEL_NAMES[writer]}`}
            </button>
          </div>
        )}
        {busy === "concepts" && <Thinking label="Writing ideas" />}
        {conceptError && <p className="tl-error" role="alert">{conceptError}</p>}

        {state.concepts.length > 0 && (
          <fieldset className="tl-concepts" disabled={busy === "concepts"}>
            <legend className="tl-sr">Pick an idea</legend>
            {state.concepts.map((c) => {
              const on = c.id === state.conceptId;
              return (
                <article key={c.id} className="tl-concept" data-on={on ? "" : undefined}>
                  <label className="tl-concept-pick">
                    <input type="radio" name="concept" checked={on} onChange={() => set({ conceptId: c.id })} />
                    <span className="tl-concept-name">{c.name}</span>
                    <span className="tl-concept-idea">{c.idea}</span>
                  </label>
                  <p className="tl-concept-sig">{c.signature}</p>
                  <dl className="tl-facts">
                    <div><dt>From your words</dt><dd>&ldquo;{c.quote}&rdquo;</dd></div>
                    <div><dt>Made with</dt><dd>{TECHNIQUES[c.technique]}</dd></div>
                    <div><dt>Cannot exist without</dt><dd>{c.hero}</dd></div>
                  </dl>
                  <details>
                    <summary>Scroll storyboard, lettering and assets</summary>
                    <ol className="tl-steps">
                      {c.storyboard.map((s, i) => <li key={i}>{s.see} <span className="tl-dim">{s.scroll}</span></li>)}
                    </ol>
                    <dl className="tl-facts">
                      <div><dt>Lettering</dt><dd>{c.type}</dd></div>
                      <div><dt>Colour</dt><dd>{c.colour}</dd></div>
                      <div><dt>Also needed</dt><dd>{c.assets.join(" ") || "Nothing else"}</dd></div>
                      <div><dt>Without motion</dt><dd>{c.still}</dd></div>
                    </dl>
                  </details>
                </article>
              );
            })}
          </fieldset>
        )}
        {state.source && (
          <p className="tl-note">
            Written by {state.source.label}.{state.source.rejected > 0 ? ` ${state.source.rejected} generic or incomplete ${state.source.rejected === 1 ? "draft was" : "drafts were"} thrown out.` : ""}
            {picked && <> <button type="button" className="tl-link" onClick={() => set({ conceptId: null })}>Unpick, let the builder decide</button></>}
          </p>
        )}
      </div>

      <div className="tl-figma">
        {state.figma === "unasked" && (
          <>
            <p className="tl-ref-h">Got a design in Figma?</p>
            <p className="tl-note">Connect Figma and the builder reads your actual frames, colours and spacing instead of guessing from words.</p>
            <div className="tl-actions">
              <button type="button" className="tl-btn primary" onClick={() => set({ figma: "agent" })}>Connect Figma</button>
              <button type="button" className="tl-btn ghost" onClick={() => set({ figma: "declined" })}>No thanks</button>
            </div>
          </>
        )}
        {figmaOn && (
          <>
            <p className="tl-ref-h">Figma: how should we set it up?</p>
            <div className="tl-seg" role="radiogroup" aria-label="Figma setup">
              <label className="tl-seg-opt" data-on={state.figma === "agent" ? "" : undefined}>
                <input type="radio" name="figma" checked={state.figma === "agent"} onChange={() => set({ figma: "agent" })} />Let the builder do it
              </label>
              <label className="tl-seg-opt" data-on={state.figma === "manual" ? "" : undefined}>
                <input type="radio" name="figma" checked={state.figma === "manual"} onChange={() => set({ figma: "manual" })} />I&rsquo;ll do it myself
              </label>
            </div>
            {state.figma === "agent" ? (
              <p className="tl-body">The builder installs the Figma connector and opens a browser tab. Figma only lets the account owner approve, so click <strong>Allow access</strong> before you paste the prompt. To avoid that step, export your frames and add them to your files above.</p>
            ) : (
              <ol className="tl-steps">
                <li>In your project terminal: <code>claude mcp add --transport http figma https://mcp.figma.com/mcp</code> <Copy text="claude mcp add --transport http figma https://mcp.figma.com/mcp" /></li>
                <li>In Claude Code type <code>/mcp</code>, pick <strong>figma</strong>, press <strong>Authenticate</strong>, then <strong>Allow access</strong> in the browser.</li>
                <li>Paste your frame link below (right-click the frame &gt; Copy link to selection).</li>
              </ol>
            )}
            <label className="tl-label" htmlFor="figma-url">Frame link (optional)</label>
            <input id="figma-url" type="url" className="tl-input tl-figma-url" placeholder="https://www.figma.com/design/…" value={state.figmaUrl} onChange={(e) => set({ figmaUrl: e.target.value })} aria-describedby="figma-url-note" aria-invalid={figmaBad} />
            {figmaBad && <p id="figma-url-note" className="tl-error">That is not a Figma link, so it will be ignored.</p>}
            <p className="tl-note">Free Figma accounts get about 20 design reads a month, so the builder reads each frame once and keeps a copy.</p>
            <button type="button" className="tl-link" onClick={() => set({ figma: "declined" })}>Turn Figma off</button>
          </>
        )}
        {state.figma === "declined" && (
          <p className="tl-note">Figma skipped. <button type="button" className="tl-link" onClick={() => set({ figma: "unasked" })}>Changed your mind?</button></p>
        )}
      </div>

            </details>
          )}
        </>
      )}

      {step === "handover" && (
        <>
          <dl className="tl-sheet">
            {sheet.map((x) => (
              <div key={x.name}><dt>{x.name}</dt><dd>{x.value}</dd><button type="button" className="tl-link" aria-label={`Change ${x.name.toLowerCase()}`} onClick={() => goTo(x.step)}>Change</button></div>
            ))}
          </dl>
          <ol className="tl-hand">
            <li>
              <strong>Download the ZIP and unzip it.</strong>
              <button type="button" className="tl-btn primary" disabled={locked} onClick={onZip}>Download the ZIP</button>
              {busy === "zip" && <Thinking label="Packing the ZIP" />}
              {zipNote && <p className="tl-note" role="status">{zipNote}</p>}
            </li>
            <li>
              <strong>Open that folder in Claude Code, Codex or Antigravity and paste this.</strong>
              <pre className="tl-one">{ONE_PROMPT}</pre>
              <Copy text={ONE_PROMPT} />
            </li>
          </ol>
          <p className="tl-note">That is all. Your answers are inside, so it builds from start to finish without asking you anything. Your agent may still ask for permission to run commands.</p>
        </>
      )}

      {step !== "handover" && step !== "answers" && next && (
        <div className="tl-actions tl-next">
          <button type="button" className={`tl-btn ${step === "motion" && keptList.length < 2 ? "" : "primary"}`} onClick={() => goTo(next.id)}>{step === "motion" && keptList.length < 2 ? "Skip motion for now" : `Next: ${next.name.toLowerCase()}`}</button>
        </div>
      )}
    </section>
  );
}
