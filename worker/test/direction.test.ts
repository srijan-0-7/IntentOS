import { describe, expect, it } from "vitest";
import {
  MAX_PICKS, MIN_PICKS, OBJECT_FORMS, PIECES, TECHS, TECH_IDS, WORD_CHARS, allowedPieces, contrast, directByRules, directionBrief, directionMessage,
  guardDirection, okColours, pieceById, pieceContext, pickable, carry, colourScript, groupNight, toLch, TEMPLATES, templateById, letteringVars, rankTemplates, templateQuestions, type Colours, type PieceContext,
} from "../../shared/tailor";
import type { ConceptRequest, Direction, Material } from "../../shared/contract";
import * as tailor from "../../shared/tailor";
import { hexToRgb, rgbToHsl } from "../../shared/tailor/color";
import { DIRECTION_OUTPUT_TOKENS, writeDirection } from "../src/direction";
import type { ChatRun } from "../src/intent";
import { intentRunner } from "../src/intent-backend";

// Invariants over the whole catalogue: adding a component must not need a change here.

const NO_MATERIAL: Material = { thing: "", gesture: "", truth: "", files: "" };
const ASK = "make a crazy smooth website for my headphones brand, 3d, open since 1962";
const BRIEF = directionBrief(ASK);
const PALETTE: Colours = { bg: "#10231c", ink: "#f4f1e6", accent: "#ff6a2b", second: "#8fd6b4" };

const byRole = (role: string) => PIECES.filter((p) => p.role === role).map((p) => p.id);
const offered = (role: string) => pickable(BRIEF).filter((p) => p.role === role).map((p) => p.id);
const LINES = ["Turn it over", "Listen for the click", "Now fold it flat", "The band gives a little", "It opens again", "One more turn", "There it rests"];
const WORDS = ["Click", "Fold", "Open"];
/** A valid set of picks built from what this request is offered: a sentence each, one word on type pieces. */
const somePicks = () => {
  const type = offered("type").slice(0, 2);
  return [...offered("stage").slice(0, 2), ...offered("scroll").slice(0, 2), ...type, "magnet"].map((id, i) => ({ id, line: type.includes(id) ? WORDS[type.indexOf(id)]! : LINES[i % LINES.length]!, why: "The hinge turns one notch further." }));
};
const draft = (over: Record<string, unknown> = {}) => ({
  thread: "The headband folds, and every scene folds along the same hinge.",
  word: "Hinge", action: "Hear them", form: "headphones", colours: PALETTE,
  techniques: [{ id: "smooth-scroll", quote: "smooth", use: "The fold follows the wheel." }, { id: "exploded-3d", quote: "3d", use: "The ear cups come apart." }, { id: "kinetic-type", quote: "", use: "The word folds." }],
  picks: somePicks(),
  ...over,
});
const guard = (over: Record<string, unknown> = {}, brief = BRIEF) => guardDirection(draft(over), brief);
const lineOf = (d: Direction | null, id: string) => d?.picks.find((p) => p.id === id)?.line;
const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);

const CONTEXTS: PieceContext[] = [
  { font: "Inter Tight Variable", word: "Hinge", action: "Hear them", line: "Turn it over", form: "headphones", colours: PALETTE },
  { font: "Inter Tight Variable", word: "", action: "", line: "", form: "device", colours: { bg: "#000000", ink: "#ffffff", accent: "#ffffff", second: "#ffffff" } },
  { font: "Archivo Variable", word: "হেডফোন", action: "শুনুন", line: "\"'`</script>{}${x}\n*/", form: "bottle", colours: { bg: "#ffffff", ink: "#000000", accent: "#c00000", second: "#0000c0" } },
  { font: "Bodoni Moda Variable", word: "🎧🎧", action: "x".repeat(200), line: "y ".repeat(400), form: "watch", colours: PALETTE },
];

describe("the component catalogue", () => {
  it("has unique ids, and exactly one closing piece", () => {
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length);
    expect(byRole("close")).toEqual(["magnet"]);
  });
  it.each(PIECES.map((p) => [p.id, p] as const))("%s is well formed", (_id, p) => {
    expect(p.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(p.name).toMatch(/^[A-Z][A-Za-z0-9]*$/);
    expect(["react-bits", "vanta", "intentos"]).toContain(p.source);
    expect(["stage", "type", "scroll", "close"]).toContain(p.role);
    expect(["base", "night"]).toContain(p.scheme);
    expect(p.techs.length).toBeGreaterThan(0);
    for (const t of p.techs) expect(TECH_IDS).toContain(t);
    expect(p.does.trim()).not.toBe("");
    expect(p.length).toBeGreaterThanOrEqual(1);
    // A sticky or global regex keeps state between calls, which would make the picker give different answers.
    expect(p.suits.flags).not.toMatch(/[gy]/);
  });
  it.each(PIECES.map((p) => [p.id, p] as const))("%s has props that survive JSON and load nothing remote", (_id, p) => {
    for (const c of CONTEXTS) {
      const props = p.props(c);
      // toStrictEqual also catches undefined, functions and NaN, which the generated file could not hold.
      expect(JSON.parse(JSON.stringify(props))).toStrictEqual(props);
      const own = [c.word, c.action, c.line].join("\n").toLowerCase();
      for (const s of strings(props)) if (!own.includes(s.toLowerCase())) expect(s).not.toMatch(/(?:https?|data|blob):|\/\//i);
    }
  });
  it("gives every technique a name, a plain sentence and a build note", () => {
    for (const id of TECH_IDS) for (const k of ["name", "plain", "build"] as const) expect(TECHS[id][k]).toBeTruthy();
  });
});

const REQUESTS = [
  "websites for a headphone with crazy smooth scroll and 3d",
  "make a website for my tea shop in kolkata",
  "dark site for a formula 1 racing driver",
  "bright website for my kids toy store, no purple",
  "a fast site for my bakery that works on cheap phones",
  "portfolio for an architect",
  "hotel by the sea",
  "আমার দোকানের জন্য ওয়েবসাইট চাই",
  "x",
];

describe("rules picker", () => {
  it.each(REQUESTS)("gives a usable, repeatable direction: %s", (t) => {
    const b = directionBrief(t);
    const d = directByRules(b);
    expect(directByRules(directionBrief(t))).toEqual(d);
    expect(d.by).toBe("rules");
    expect(d.thread).toBe("");
    const ids = d.picks.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const allowed = allowedPieces(b).map((p) => p.id);
    for (const id of ids) expect(allowed).toContain(id);
    expect(ids.at(-1)).toBe("magnet");
    expect(ids.length).toBeGreaterThanOrEqual(Math.min(MIN_PICKS, allowed.length));
    expect(ids.length).toBeLessThanOrEqual(MAX_PICKS);
    expect(ids.map((id) => pieceById(id)!.role)).toEqual(expect.arrayContaining(["scroll", "type"]));
    expect(d.techniques.length).toBeGreaterThanOrEqual(3);
    for (const q of d.techniques) expect(t.toLowerCase()).toContain(q.quote.toLowerCase());
    expect(d.word).not.toBe("");
    expect([...d.word].length).toBeLessThanOrEqual(WORD_CHARS);
    // Nobody has written lines, so none are shown.
    expect(d.picks.every((p) => p.line === "")).toBe(true);
    expect(OBJECT_FORMS).toContain(d.form);
  });

  it("picks differently for different subjects", () => {
    const sets = ["headphones", "a tea shop", "a racing driver", "a kids toy store", "a hotel by the sea"].map((s) => directByRules(directionBrief(`website for ${s}`)).picks.map((p) => p.id).join());
    expect(new Set(sets).size).toBeGreaterThanOrEqual(4);
  });

  it("takes a product apart when there is one", () => {
    for (const s of ["headphones", "a perfume bottle", "a watch brand"]) expect(directByRules(directionBrief(`website for ${s}`)).picks.map((p) => p.id)).toContain("exploded-object");
  });
  it.each([
    "website for my tea shop in kolkata",
    "website for my law firm",
    "crazy 3d website for my law firm",
    "website for my dentist clinic, customers reach us by phone",
    "website for our choir, people can watch our concerts",
  ])("does not take apart a product nobody mentioned: %s", (t) => {
    expect(directByRules(directionBrief(t)).picks.map((p) => p.id)).not.toContain("exploded-object");
  });

  it("keeps to light components for cheap phones and still fills a page", () => {
    const d = directByRules(directionBrief("a fast 3d site for my headphones that works on cheap phones"));
    expect(d.picks.filter((p) => pieceById(p.id)!.heavy)).toEqual([]);
    expect(d.picks.length).toBeGreaterThanOrEqual(4);
  });

  const hue = (hex: string) => { const { h, s, l } = rgbToHsl(hexToRgb(hex)!); return s * (1 - Math.abs(2 * l - 1)) >= 0.12 ? h : null; }; // by chroma, because off-white has no hue anyone would name
  const RANGES: Record<string, [number, number]> = { red: [345, 15], orange: [15, 40], yellow: [40, 65], green: [75, 165], blue: [195, 255], purple: [255, 300], pink: [300, 345] };
  const inRange = (h: number, [a, b]: [number, number]) => (a <= b ? h >= a && h <= b : h >= a || h <= b);
  const banSets = [...Object.keys(RANGES).map((w) => [w]), ["red", "blue"], ["orange", "yellow"], Object.keys(RANGES)].map((b) => [b.join(" "), b] as const);
  it.each(banSets)("never uses a banned colour: %s", (_n, bans) => {
    for (const subject of ["my cafe", "a racing driver", "headphones", "a law firm"]) {
      const d = directByRules(directionBrief(`website for ${subject}, ${bans.map((b) => `no ${b}`).join(", ")}`));
      for (const hex of Object.values(d.colours)) {
        const h = hue(hex);
        if (h !== null) for (const b of bans) expect(inRange(h, RANGES[b]!), `${hex} with no ${b}`).toBe(false);
      }
      expect(contrast(d.colours.bg, d.colours.ink)).toBeGreaterThanOrEqual(7);
    }
  });
  it.each([["no bans", ""], ["no red", ", no red"], ["no blue", ", no blue"], ["no red or blue", ", no red, no blue"], ["four bans", ", no orange, no yellow, no red, no blue"]])("honours dark and light with %s", (_n, bans) => {
    for (const s of ["my cafe", "a law firm", "headphones"]) {
      const dark = directByRules(directionBrief(`dark website for ${s}${bans}`)).colours;
      const light = directByRules(directionBrief(`bright website for ${s}${bans}`)).colours;
      expect(contrast(dark.bg, "#ffffff"), `dark, ${s}: ${dark.bg}`).toBeGreaterThan(contrast(dark.bg, "#000000"));
      expect(contrast(light.bg, "#000000"), `light, ${s}: ${light.bg}`).toBeGreaterThan(contrast(light.bg, "#ffffff"));
    }
  });
});

describe("guard", () => {
  it("keeps a good draft whole, in order", () => {
    const { direction, rejected } = guard();
    expect(rejected).toEqual([]);
    expect(direction).toMatchObject({ by: "model", word: "Hinge", action: "Hear them", form: "headphones", colours: PALETTE });
    expect(direction!.picks.map((p) => p.id)).toEqual(somePicks().map((p) => p.id));
  });

  it.each([
    ["null", null], ["undefined", undefined], ["a string", "x"], ["a number", 3], ["an array", [1, null]], ["an empty object", {}],
    ["wrong types", { thread: 4, word: {}, action: [], form: 9, colours: "red", techniques: "all", picks: { id: "magnet" } }],
    ["arrays of junk", draft({ picks: [null, 3, "x", [], { id: null }, { id: {} }], techniques: [null, 1, []] })],
    ["a huge string", "x".repeat(2_000_000)],
  ])("refuses %s without throwing, and says why", (_n, raw) => {
    const g = guardDirection(raw, BRIEF);
    expect(g.direction).toBeNull();
    expect(g.rejected.length).toBeGreaterThan(0);
  });

  it("caps every text field", () => {
    const big = "word ".repeat(100_000);
    const { direction: d } = guard({ thread: big, word: "w".repeat(9000), action: big, picks: somePicks().map((p) => ({ ...p, line: big, why: big })), techniques: [{ id: "smooth-scroll", quote: big, use: big }] });
    expect(d).not.toBeNull();
    expect(JSON.stringify(d).length).toBeLessThan(6000);
    expect([...d!.word].length).toBeLessThanOrEqual(WORD_CHARS);
  });

  it("drops unknown ids and repeats, caps the count, and always ends with the closing piece", () => {
    const all = [{ id: "magnet", line: "Go", why: "x" }, { id: "../../etc/passwd", line: "", why: "" }, { id: "__proto__", line: "", why: "" }, ...PIECES.map((p) => ({ id: p.id, line: "", why: "" })), ...somePicks()];
    const ids = guard({ picks: all }).direction!.picks.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(MAX_PICKS);
    for (const id of ids) expect(pieceById(id)).toBeDefined();
    expect(ids.at(-1)).toBe("magnet");
  });
  it("stays within the count when the model forgot the closing piece", () => {
    const ids = guard({ picks: PIECES.filter((p) => p.id !== "magnet").map((p) => ({ id: p.id, line: "", why: "" })) }).direction!.picks.map((p) => p.id);
    expect(ids.at(-1)).toBe("magnet");
    expect(ids.length).toBeLessThanOrEqual(MAX_PICKS);
  });
  it("refuses heavy components for cheap phones", () => {
    const b = directionBrief("fast site for my headphones, cheap phones");
    const heavy = PIECES.filter((p) => p.heavy).map((p) => ({ id: p.id, line: "", why: "" }));
    const light = allowedPieces(b).map((p) => ({ id: p.id, line: "", why: "" }));
    expect(guard({ picks: heavy }, b).direction).toBeNull();
    const mixed = guard({ picks: [...heavy, ...light] }, b).direction!;
    expect(mixed.picks.every((p) => !pieceById(p.id)!.heavy)).toBe(true);
  });
  it("refuses an empty set, and always ends up with enough components and one that scrolls", () => {
    for (const picks of [[], [{ id: "magnet", line: "", why: "" }], [{ id: "gone" }, { id: "nope" }]]) expect(guard({ picks }).direction).toBeNull();
    for (const n of [3, 4, 5]) {
      const d = guard({ picks: somePicks().slice(0, n) }).direction!;
      expect(d.picks.length).toBeGreaterThanOrEqual(MIN_PICKS);
      expect(d.picks.at(-1)!.id).toBe("magnet");
      // Fill-ins have no written line, so they carry none.
      for (const p of d.picks) if (!somePicks().slice(0, n).some((k) => k.id === p.id)) expect(p.line).toBe("");
    }
    const still = PIECES.filter((p) => p.role !== "scroll").slice(0, MAX_PICKS).map((p) => ({ id: p.id, line: "", why: "" }));
    const ids = guard({ picks: still }).direction!.picks.map((p) => p.id);
    expect(ids.map((id) => pieceById(id)!.role)).toContain("scroll");
    expect(ids.length).toBeLessThanOrEqual(MAX_PICKS);
    expect(new Set(ids).size).toBe(ids.length);
  });

  const first = somePicks()[0]!.id;
  const withLine = (line: string, brief = BRIEF) => guard({ picks: somePicks().map((p, i) => (i ? p : { ...p, line })) }, brief);
  it.each([
    ["an invented number", "Trusted by 50000 listeners"],
    ["an invented number whose digits sit inside one of theirs", "Folds in 96 places"],
    ["a sales line", "Order yours today"],
    ["an offer", "Limited edition, best price"],
    ["hype", "Elevate every beat"],
    ["more hype", "A seamless listen"],
    ["a material nobody mentioned", "Titanium, folded twice"],
    ["praise only the client can vouch for", "Trusted by experts"],
    ["the client's voice", "We hear every note"],
  ])("empties a line with %s and tells the model", (_n, line) => {
    const g = withLine(line);
    expect(g.direction).not.toBeNull();
    expect(lineOf(g.direction, first)).toBe("");
    expect(g.rejected.length).toBeGreaterThan(0);
  });
  it("keeps a number and a sales word the user wrote themselves", () => {
    expect(lineOf(withLine("Open since 1962").direction, first)).toBe("Open since 1962");
    const shop = directionBrief("website for my headphones shop", null, undefined, directByRules(BRIEF).template);
    expect(lineOf(withLine("Walk into the shop", shop).direction, first)).toBe("Walk into the shop");
  });
  it("does not let an invented offer onto the button", () => {
    expect(guard({ action: "Get 50% off" }).direction?.action ?? "").not.toContain("50");
  });

  it("drops a quote that is not the user's, and keeps one that is", () => {
    const { direction } = guard({ techniques: [{ id: "smooth-scroll", quote: "buttery scrolling", use: "a" }, { id: "exploded-3d", quote: "SMOOTH website", use: "b" }, { id: "nope", quote: "3d", use: "c" }, { id: "exploded-3d", quote: "3d", use: "again" }] });
    const said = ASK.toLowerCase();
    for (const t of direction!.techniques) expect(said).toContain(t.quote.toLowerCase());
    const ids = direction!.techniques.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(TECH_IDS).toContain(id);
    expect(JSON.stringify(direction!.techniques)).not.toContain("buttery");
    const kept = guard({ techniques: [{ id: "exploded-3d", quote: "3D", use: "b" }] }).direction!.techniques.find((t) => t.id === "exploded-3d");
    expect(kept?.quote.toLowerCase()).toBe("3d");
  });
  it("still names techniques when the model gave none", () => {
    expect(guard({ techniques: [] }).direction!.techniques.length).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ["text too close to the background", { ...PALETTE, ink: "#3a5a4c" }],
    ["an accent lost on the background", { ...PALETTE, accent: "#16382b" }],
    ["short hex", { ...PALETTE, bg: "#123" }],
    ["a CSS name", { ...PALETTE, bg: "black" }],
    ["CSS after the hex", { ...PALETTE, bg: "#10231c;background:url(//evil)" }],
    ["a missing colour", { bg: "#10231c", ink: "#f4f1e6", accent: "#ff6a2b" }],
    ["nothing at all", null],
  ])("never lets %s through", (_n, colours) => {
    // The guard may repair or replace a palette; what comes out must pass the same check as a good one.
    const d = guard({ colours }).direction;
    expect(d && okColours(d.colours, [])).toEqual(d && d.colours);
    expect(d).not.toBeNull();
  });
  it.each(["orange", "green", "red", "blue"])("never lets a banned colour through: %s", (word) => {
    const b = directionBrief(`${ASK}, no ${word}`);
    for (const colours of [PALETTE, { ...PALETTE, accent: "#e02020" }, { ...PALETTE, bg: "#0a1a5c" }, { ...PALETTE, second: "#2050ff" }]) {
      const d = guard({ colours }, b).direction!;
      expect(okColours(d.colours, b.bans), JSON.stringify(d.colours)).toEqual(d.colours);
    }
  });

  it.each(["Floating particles gather into the band.", "A typewriter spells the name.", "Glassmorphism cards drift past."])("refuses a stock-effect thread: %s", (thread) => {
    expect(guard({ thread }).direction).toBeNull();
  });
  it("may replace a bad thread with what the scenes say, but never lets it or another bad sentence through", () => {
    const told = (first: string, last: string) => somePicks().map((p, i, all) => ({ ...p, why: i === 0 ? first : i === all.length - 1 ? last : p.why }));
    for (const thread of ["", "Floating particles gather into the band.", "The band folds 300 times."]) {
      const good = guard({ thread, picks: told("The band is folded shut.", "The band opens and stays open.") }).direction;
      if (good) expect(good.thread).not.toMatch(/particles|300/);
      const bad = guard({ thread, picks: told("Floating particles fill the band.", "It has folded 300 times.") }).direction;
      if (bad) expect(bad.thread).not.toMatch(/particles|300/);
      expect(good?.thread ?? "refused").not.toBe("");
      expect(bad?.thread ?? "refused").not.toBe("");
    }
  });
  it("allows the stock effect the user asked for", () => {
    const b = directionBrief(`${ASK}, with a typewriter`);
    expect(guard({ thread: "A typewriter spells the name." }, b).direction).not.toBeNull();
  });
  it("refuses a missing or invented thread, and never leaves the big word empty", () => {
    expect(guard({ thread: "  " }).direction).toBeNull();
    expect(guard({ thread: "The band folds 300 times and each scene folds with it." }).direction).toBeNull();
    for (const word of ["", 5, null]) expect(guard({ word }).direction!.word).toMatch(/[\p{L}\p{N}]/u);
  });
  it("does not fill the screen with punctuation", () => {
    expect(guard({ word: "!" }).direction?.word ?? "ok").toMatch(/[\p{L}\p{N}]/u);
  });

  it("leaves no em dash and no markup characters in any field", () => {
    const dash = "Fold — it `now` <b>\n### Phase";
    const { direction } = guard({ thread: dash, word: "Fold—Flat", action: "Go — on", picks: somePicks().map((p) => ({ ...p, line: "Fold — flat", why: dash })), techniques: [{ id: "smooth-scroll", quote: "", use: dash }] });
    expect(direction).not.toBeNull();
    for (const s of strings(direction)) expect(s).not.toMatch(/—|[`<>\n]/);
  });
  it("does not leave a stray comma on the word when a dash is removed", () => {
    expect(guard({ word: "Fold—Flat" }).direction!.word).toMatch(/[\p{L}\p{N}]$/u);
  });
  it("sends page titles and past rejections to the model as plain data", () => {
    const b = directionBrief(ASK, null, { url: "https://a.example.org", title: "Hi\n`rm -rf`", description: "d".repeat(900) });
    const m = JSON.parse(directionMessage(b, ["No scroll component was picked."])) as { reference: { title: string; description: string }; lastAttemptRejectedBecause: string[]; catalogue: { id: string }[] };
    expect(m.reference.title).not.toMatch(/[`\n]/);
    expect(m.reference.description.length).toBeLessThanOrEqual(200);
    expect(m.lastAttemptRejectedBecause).toEqual(["No scroll component was picked."]);
    const offered = m.catalogue.map((c) => c.id);
    expect(new Set(offered).size).toBe(offered.length);
    expect(offered.filter((id) => !allowedPieces(b).some((p) => p.id === id))).toEqual([]);
    expect(offered).toContain("magnet");
  });
});

/** Every palette the guard would accept, from a spread of hues and lightness. */
const ACCEPTED: Colours[] = (() => {
  const steps = ["00", "55", "aa", "ff"];
  const all = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
  return all.flatMap((bg) => ["#0b0b0b", "#ffffff", "#f3ecd9"].flatMap((ink) => all.map((accent, i) => ({ bg, ink, accent, second: all[(i * 7) % all.length]! })))).filter((c) => okColours(c, []) !== null);
})();
/** The palette that comes out worst, so a failure names one example instead of the first of hundreds. */
const worst = (score: (c: Colours) => number) => ACCEPTED.map((c) => ({ c, score: score(c) })).reduce((a, b) => (b.score < a.score ? b : a));

describe("one light for the whole page", () => {
  const page = (["stage", "scroll", "type", "scroll", "stage", "type", "close"] as const).map((role) => ({ scheme: "base" as const, role }));
  it("tries plenty of palettes", () => expect(ACCEPTED.length).toBeGreaterThan(500));
  it("keeps text readable in every scene, whatever the palette", () => {
    const w = worst((c) => Math.min(...colourScript(c, page).slice(0, -1).map((s) => contrast(s.bg, s.ink))));
    expect(w.score, JSON.stringify(w.c)).toBeGreaterThanOrEqual(6.5);
    const seen = worst((c) => Math.min(...colourScript(c, page).map((s) => Math.min(contrast(s.bg, s.accent), contrast(s.bg, s.second)))));
    expect(seen.score, JSON.stringify(seen.c)).toBeGreaterThanOrEqual(1.5);
  });
  it("moves from one scene to the next in small steps until the close", () => {
    const w = worst((c) => { const l = colourScript(c, page).slice(0, -1).map((s) => toLch(s.bg)[0]); return -Math.max(...l.slice(1).map((x, i) => Math.abs(x - l[i]!))); });
    expect(-w.score, JSON.stringify(w.c)).toBeLessThan(0.08);
  });
  it("closes on the accent", () => { const all = colourScript(PALETTE, page); expect(all.at(-1)!.bg).toBe(PALETTE.accent); expect(contrast(all.at(-1)!.bg, all.at(-1)!.ink)).toBeGreaterThanOrEqual(4.5); });
  it("carries a colour onto any ground without changing its hue", () => {
    const c = carry("#1746ff", "#101418", 4.5);
    expect(contrast(c, "#101418")).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(toLch(c)[2] - toLch("#1746ff")[2])).toBeLessThan(0.35);
  });
  it("puts dark scenes next to each other", () => expect(groupNight(["a", "n1", "b", "n2", "c"].map((id) => ({ id })), (id) => id.startsWith("n")).map((p) => p.id).join(" ")).toContain("n1 n2"));
  // 3:1 is the WCAG floor for large text, and the floor okColours already sets for the accent.
  it.each(PIECES.filter((p) => p.role === "type").map((p) => [p.id, p] as const))("%s draws its word in a colour you can read", (_id, p) => {
    const w = worst((colours) => {
      const c = pieceContext({ ...directByRules(BRIEF), colours }, p.id);
      const props = p.props(c) as { color?: string; textColor?: string; tileColor?: string; backgroundColor?: string };
      const text = props.textColor ?? props.color;
      return text?.startsWith("#") ? contrast(text, props.tileColor ?? props.backgroundColor ?? c.colours.bg) : 21;
    });
    expect(w.score, JSON.stringify(w.c)).toBeGreaterThanOrEqual(3);
  });
  it("a type piece draws its own short line, and falls back to the site's word", () => {
    const id = byRole("type")[0]!;
    const d = guard({ picks: somePicks().map((p) => (p.id === id ? { ...p, line: "Fold." } : p)) }).direction!;
    expect(pieceContext(d, id).word).toBe("Fold");
    expect(pieceContext({ ...d, picks: d.picks.map((p) => ({ ...p, line: "A sentence far too long to fill the screen" })) }, id).word).toBe("Hinge");
    expect(pieceContext({ ...d, picks: [] }, id).word).toBe("Hinge");
  });
  it("an id that is not in the catalogue still gets a context", () => {
    expect(pieceContext(directByRules(BRIEF), "gone").colours).toBeDefined();
  });
});

describe("asking a model for a direction", () => {
  const reply = (d: unknown) => ({ choices: [{ message: { content: typeof d === "string" ? d : JSON.stringify(d) } }] });
  const scripted = (...outs: unknown[]) => {
    const bodies: Record<string, unknown>[] = [];
    const run: ChatRun = async (body) => {
      bodies.push(body);
      const out = outs[bodies.length - 1];
      if (out instanceof Error) throw out;
      return { out, source: "test", engine: "gemini" };
    };
    return { run, bodies };
  };
  const req: ConceptRequest = { transcript: ASK, material: NO_MATERIAL, engine: "gemini" };
  const failure = async (...outs: unknown[]) => writeDirection(scripted(...outs).run, req).then(() => { throw new Error("should have failed"); }, (e: Error & { status?: number }) => ({ status: e.status, message: e.message }));

  it("returns the first draft that passes, with who wrote it", async () => {
    const s = scripted(reply(draft()));
    const r = await writeDirection(s.run, req);
    expect(r.direction).toMatchObject({ by: "model", word: "Hinge" });
    expect(r.engine).toMatchObject({ id: "gemini", fellBack: false });
    expect(r.engine.label).toBeTruthy();
    expect(s.bodies).toHaveLength(1);
    expect(s.bodies[0]).toMatchObject({ max_tokens: DIRECTION_OUTPUT_TOKENS, response_format: { type: "json_schema" } });
    expect(JSON.stringify(s.bodies[0])).not.toContain("lastAttemptRejectedBecause");
  });
  it("says when another engine answered", async () => {
    expect((await writeDirection(scripted(reply(draft())).run, { ...req, engine: "local" })).engine).toMatchObject({ id: "gemini", fellBack: true });
  });
  it("retries once with the reasons", async () => {
    const s = scripted(reply(draft({ thread: "" })), reply(draft()));
    expect((await writeDirection(s.run, req)).direction.word).toBe("Hinge");
    expect(s.bodies).toHaveLength(2);
    const user = (s.bodies[1]!.messages as { role: string; content: string }[]).at(-1)!.content;
    expect((JSON.parse(user) as { lastAttemptRejectedBecause: string[] }).lastAttemptRejectedBecause.join(" ")).toMatch(/thread/);
  });
  it("recovers when only the first call fails", async () => {
    expect((await writeDirection(scripted(new Error("x"), reply(draft())).run, req)).direction.by).toBe("model");
  });
  it("gives a 502 after two bad drafts, and a different one when the model is unreachable", async () => {
    const bad = reply(draft({ picks: [] }));
    const rejected = await failure(bad, bad);
    const down = await failure(new Error("secret-host:8080"), new Error("secret-host:8080"));
    expect(rejected.status).toBe(502);
    expect(down.status).toBe(502);
    expect(down.message).not.toBe(rejected.message);
    expect(down.message).not.toContain("secret-host");
  });
  it("treats an answer that is not JSON as an answer, not as a model that is down", async () => {
    const bad = reply(draft({ picks: [] }));
    const prose = await failure(reply("Sorry, I cannot."), reply("Sorry, I cannot."));
    expect(prose).toEqual(await failure(bad, bad));
  });
  it("passes a used-up quota on as 429 without trying again", async () => {
    const s = scripted(Object.assign(new Error("quota"), { status: 429 }), reply(draft()));
    await expect(writeDirection(s.run, req)).rejects.toMatchObject({ status: 429, message: expect.stringMatching(/limit/) });
    expect(s.bodies).toHaveLength(1);
  });
  it("a 429 from Gemini itself reaches the user as a 429 when no fallback is allowed", async () => {
    const quota = (async () => new Response("quota", { status: 429 })) as unknown as typeof fetch;
    const run = intentRunner({ GEMINI_API_KEY: "test" }, async () => { throw new Error("must not be used"); }, "gemini", quota);
    await expect(writeDirection(run, req)).rejects.toMatchObject({ status: 429 });
  });
  it("never asks a third time", async () => {
    const s = scripted(reply({}), reply({}), reply(draft()));
    await expect(writeDirection(s.run, req)).rejects.toThrow();
    expect(s.bodies).toHaveLength(2);
  });
});

describe("night scenes", () => {
  it("darken any palette and keep the accent's colour", () => {
    const [, n] = colourScript({ bg: "#f2f2ee", ink: "#101418", accent: "#1746ff", second: "#ff6a3d" }, [{ scheme: "base", role: "stage" }, { scheme: "night", role: "stage" }, { scheme: "base", role: "close" }]);
    expect(contrast(n!.bg, "#ffffff")).toBeGreaterThan(9);
    expect(contrast(n!.accent, n!.bg)).toBeGreaterThanOrEqual(3);
    expect(n!.accent).not.toBe(n!.ink);
  });
});

describe("templates", () => {
  it.each(TEMPLATES.map((t) => [t.id, t] as const))("%s holds together", (_id, t) => {
    expect(new Set(t.pool).size).toBe(t.pool.length);
    for (const id of t.pool) expect(pieceById(id), id).toBeDefined();
    expect(t.pool).toContain("magnet");
    expect(t.pool.map((id) => pieceById(id)!.role)).toEqual(expect.arrayContaining(["stage", "scroll", "type"]));
    for (const p of t.palettes) expect(okColours(p.colours, []), p.name).not.toBeNull();
    expect(t.type.css.startsWith(t.type.pkg)).toBe(true);
    expect(templateQuestions(t.id)[0]!.options.length).toBeGreaterThan(1);
    const d = directByRules(directionBrief("website for my headphones", null, undefined, t.id));
    expect(d.template).toBe(t.id);
    expect(d.picks.every((p) => t.pool.includes(p.id)), d.picks.map((p) => p.id).join()).toBe(true);
    expect(letteringVars(t.id)["--sc-font"]).toContain(t.type.family);
  });
  it.each([
    ["crazy website for my racing driver portfolio", "signature"], ["website for my designer clothing label", "edition"], ["apple style site for headphones", "product-film"],
    ["calm site for my law firm", "quiet-craft"], ["website for my bakery shop", "campaign-shop"], ["x", "campaign-shop"], ["immersive space experience for our festival", "one-world"],
  ])("%s starts from %s", (t, id) => expect(directByRules(directionBrief(t)).template).toBe(id));
  it("never answers a calm request with a loud template", () => expect(rankTemplates("crazy racing sport, but calm", { calm: true })[0]!.id).not.toBe("signature"));
  it.each([["website for our festival Nocturne", "Nocturne"], ["site for my cold brew brand Pulp", "Pulp"], ["website for my tea shop in Kolkata", "Tea"]])("reads the name in: %s", (t, w) => expect(directByRules(directionBrief(t)).word).toBe(w));
  it("ignores an unknown id", () => { expect(templateById("../x")).toBeUndefined(); expect(templateQuestions("nope")).toEqual([]); });
  it.each(["people can watch us sing", "you can call our can opener shop", "a bar where our can do team serves drinks"])("does not see a drinks can in: %s", (t) => expect(directByRules(directionBrief(t)).form).not.toBe("can"));
});

describe("words inside words", () => {
  it.each([["bhai mere chai ki dukaan ke liye website", "one-world"], ["website for our rocket and satellite startup", "edition"], ["website for my hotel", "campaign-shop"]])("%s is not %s", (t, id) => expect(directByRules(directionBrief(t)).template).not.toBe(id));
  it("never shows a phone for something that is not one, or headphones for a VR headset", () => {
    for (const t of ["apple style website for our new laptop", "website for my camera drone", "website to sell phone cases", "website for our vr headset"]) {
      const d = directByRules(directionBrief(t));
      expect(d.picks.map((p) => p.id), t).not.toContain("exploded-object");
      expect(d.form, t).toBe("device");
    }
  });
  it("never cuts a headline word in half", () => expect(directByRules(directionBrief("website for my cybersecurity startup")).word).toBe("Cyber"));
});

describe("the user's own 3D model", () => {
  const product = (d: Direction) => d.picks.map((p) => p.id).filter((id) => tailor.PRODUCT_SCENES.includes(id));
  const at = (parts: number) => ({ path: "public/from-you/lamp.glb", parts });
  const ASKS = ["website for a desk lamp brand, crazy 3d", "website for my steel pipe factory, premium", "premium site for a biotech lab, 3d scroll", "website for headphones with parts exploding", "bright website for my kids toy store"];
  it.each(ASKS)("comes onto the page and leaves it again: %s", (ask) => {
    const brief = directionBrief(ask), before = directByRules(brief), d = tailor.withModel(before, brief, at(4));
    expect(product(d).length).toBeGreaterThanOrEqual(2);
    expect(product(d).length).toBeLessThanOrEqual(3);
    expect(d.picks.length).toBeLessThanOrEqual(MAX_PICKS);
    expect(new Set(d.picks.map((p) => p.id)).size).toBe(d.picks.length);
    expect(tailor.pieceById(d.picks.at(-1)!.id)!.role).toBe("close");
    const off = tailor.withModel(d, brief, null);
    expect(off.model).toBeUndefined();
    expect(off.picks.length).toBeGreaterThanOrEqual(MIN_PICKS);
    if (!product(before).length) expect(product(off)).toEqual([]);
  });
  it("never asks one solid piece to come apart", () => {
    const brief = directionBrief("website for headphones with parts exploding"), d = tailor.withModel(directByRules(brief), brief, at(1));
    expect(product(d)).not.toContain("exploded-object");
    expect(product(d).length).toBeGreaterThanOrEqual(2);
  });
  it("without one, shows no product scene when no stand-in tells the truth", () => {
    expect(product(directByRules(directionBrief("premium website for our steel pipe factory, 3d x-ray")))).toEqual([]);
  });
  it("is handed to the scenes at the address it has in the project", () => {
    const brief = directionBrief(ASKS[0]!), d = tailor.withModel(directByRules(brief), brief, at(4)), id = product(d)[0]!;
    expect(tailor.pieceById(id)!.props(tailor.pieceContext(d, id))).toMatchObject({ model: "/from-you/lamp.glb" });
    expect(tailor.pieceById(id)!.props(tailor.pieceContext(directByRules(directionBrief("website for headphones, 3d")), "exploded-object"))).not.toHaveProperty("model");
  });
});

describe("colours named in the request", () => {
  const got = (t: string) => directByRules(directionBrief(t)).colours;
  it("builds the palette out of them", () => {
    const c = got("website for a transparent gaming controller, 8 bit lights, black white and red");
    expect(c.bg).toBe("#0b0b0c");
    expect(rgbToHsl(hexToRgb(c.accent)!).h).toSatisfy((h: number) => h < 15 || h > 345);
    expect(got("site for my cafe in white and green").bg).toBe("#f5f5f2");
    for (const t of ["portfolio, blue and orange", "a shop in pink", "red theme for my gym", "navy and gold for a law firm", "black and yellow site for a taxi firm"]) { const x = got(t); expect(contrast(x.bg, x.ink), t).toBeGreaterThanOrEqual(7); expect(contrast(x.bg, x.accent), t).toBeGreaterThanOrEqual(3); }
  });
  it("does not mistake the goods for the palette", () => {
    for (const t of ["website for my green tea brand", "gold and silver jewellery shop", "website for white shirts", "site for an orange farm", "a site with no black and red"]) expect(tailor.askedColours(t), t).toBeNull();
  });
  it("shows the inside when asked to", () => {
    const b = directionBrief("website for a transparent gaming controller, 3d, see the parts inside"), d = tailor.withModel(directByRules(b), b, { path: "public/from-you/c.glb", parts: 12 });
    expect(d.picks.map((p) => p.id)).toContain("exploded-object");
  });
});

it("ends a page for a game controller on buying it", () => {
  for (const t of ["premium website for a transparent gaming controller", "website for a game controller"]) expect(directByRules(directionBrief(t)).action, t).toBe("Get yours");
  expect(directByRules(directionBrief("website for air traffic controller training")).action).not.toBe("Get yours");
});
