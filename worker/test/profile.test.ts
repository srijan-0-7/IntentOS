import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ANSWER_CHARS, BLUEPRINTS, GENERIC_BLUEPRINT, LEVELS, NAMED_PALETTES, answerLines, blueprintFor, blueprintLines, cleanReading, directByRules, directionBrief, guardProfile, namedReference, okColours,
  pickBlueprint, questionsFor, readProfile, type Level,
} from "../../shared/tailor";
import type { ChatRun } from "../src/intent";
import { readPerson } from "../src/profile";

const EXAMPLES: [Level, string][] = [
  // The three people the product was described with.
  ["guided", "i want to make a website for my grocery shop"],
  ["taste", "yo build me a crazy premium website for my headphones that has crazy scroll animation with part explosions"],
  ["taste", "i'm making a designer cloth brand and i want a premium interactive expensive catalogue experience like vogue"],
  ["technical", "Next 15 App Router, RSC by default, R3F hero with a meshopt-compressed GLB, ScrollTrigger scrub 0.8 pinned for 300vh. LCP under 2.2s on 4G."],
  // Others, in the ways people really write.
  ["guided", "website for my bakery"],
  ["guided", "i need a website for my plumbing business in Leeds, we do boilers and bathrooms"],
  ["guided", "mujhe apni kirana dukaan ke liye website banani hai"],
  ["guided", "আমার মিষ্টির দোকানের জন্য একটা ওয়েবসাইট চাই"],
  ["taste", "i want my band's page to look like a beat up 90s zine, photocopied, crooked tape, scribbles everywhere"],
  ["taste", "Kids toy shop. make it bouncy and silly, buttons that squish when u press them, bright like candy"],
  ["technical", "Marketing site in SvelteKit. Design tokens as CSS custom properties in OKLCH, dark mode through light-dark(), fluid type with clamp()"],
  // Words that look like taste or craft but only name the business.
  ["guided", "website for my candy shop"],
  ["guided", "i am a react developer's mother and i don't know coding, i need a website for my tailoring shop"],
];

describe("who is asking", () => {
  it.each(EXAMPLES)("%s: %s", (level, text) => expect(readProfile(text).level).toBe(level));
  // OPEN BUG, fails until fixed: the "like <brand>" rule in profile.ts.
  it("\"I would like\" is a wish, not a taste for the brand being sold", () => {
    expect(readProfile("i would like a website to sell nike shoes").level).toBe("guided");
  });
  it("shows only words that are in the request, and is repeatable", () => {
    for (const [, text] of EXAMPLES) {
      const p = readProfile(text);
      expect(readProfile(text)).toEqual(p);
      for (const s of p.signals) expect(text.toLowerCase()).toContain(s.quote.replace(/…$/, "").toLowerCase());
      for (const axis of ["objective", "taste", "craft"] as const) expect(p.scores[axis]).toBeGreaterThanOrEqual(0);
    }
  });
  it.each([["nothing", ""], ["one letter", "x"], ["emoji", "🎧🎧🎧"], ["markup", "<script>`${x}`</script>"], ["nulls", "\u0000\u0001"]])("survives %s", (_n, text) => expect(LEVELS).toContain(readProfile(text).level));
  it.each([["for my", "for my ".repeat(570)], ["letters", "a".repeat(4000)], ["words", "sell a b c d ".repeat(300)], ["dots", "a.".repeat(2000)], ["hyphens", "not-".repeat(1000)], ["like", "like the ".repeat(440)]])("reads 4000 characters of %s quickly", (_n, text) => {
    const t = performance.now();
    readProfile(text);
    namedReference(text);
    pickBlueprint(text);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

describe("the model's second read", () => {
  const TEXT = "make my cafe feel like a slow sunday";
  it.each([["null", null], ["a string", "taste"], ["an array", []], ["an unknown level", { level: "expert", evidence: "" }], ["a wrong type", { level: 3 }], ["an inherited name", { level: "constructor" }]])("refuses %s", (_n, raw) => expect(guardProfile(raw, TEXT)).toBeNull());
  it("shows evidence only when it is really in the request", () => {
    expect(guardProfile({ level: "taste", evidence: "slow sunday" }, TEXT)!.signals[0]).toMatchObject({ axis: "taste", quote: "slow sunday" });
    expect(JSON.stringify(guardProfile({ level: "taste", evidence: "gold and marble" }, TEXT))).not.toContain("marble");
    expect(guardProfile({ level: "taste", evidence: { a: 1 } }, TEXT)).not.toBeNull();
  });
  it("is sure only when both reads agree", () => {
    const rules = readProfile(TEXT).level;
    for (const level of LEVELS) expect(guardProfile({ level, evidence: "" }, TEXT)).toMatchObject({ level, sure: level === rules });
  });

  afterEach(() => { vi.useRealTimers(); });
  const answer = (content: unknown): ChatRun => async () => ({ out: { choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] }, source: "test", engine: "gemini" });
  it("uses the model's answer, and says so", async () => {
    expect(await readPerson(answer({ evidence: "", level: "technical" }), TEXT)).toMatchObject({ by: "model", profile: { level: "technical" } });
  });
  it.each([["junk", answer("sorry")], ["a wrong level", answer({ level: "x" })], ["an error", (async () => { throw new Error("down"); }) as ChatRun], ["a quota error", (async () => { throw Object.assign(new Error("quota"), { status: 429 }); }) as ChatRun]])("falls back to keywords on %s", async (_n, run) => {
    expect(await readPerson(run, TEXT)).toEqual({ by: "rules", profile: readProfile(TEXT) });
  });
  it("gives up after eight seconds", async () => {
    vi.useFakeTimers();
    let done = false;
    const pending = readPerson(() => new Promise(() => {}), TEXT).then((r) => { done = true; return r; });
    await vi.advanceTimersByTimeAsync(7000);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1100);
    expect(done).toBe(true);
    expect(await pending).toEqual({ by: "rules", profile: readProfile(TEXT) });
  });
});

describe("the interview", () => {
  const ALL = LEVELS.flatMap((level) => ["x", "3d model of a watch", "designer clothing catalogue"].map((t) => [level, questionsFor(level, t, blueprintFor({ transcript: t, level })?.ask)] as const));
  it("asks a guided person at most three things, and every question has real choices", () => {
    for (const [level, qs] of ALL) {
      expect(qs.length).toBeGreaterThan(0);
      if (level === "guided") expect(qs.length).toBeLessThanOrEqual(3);
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
      for (const q of qs) {
        expect(q.ask).toBeTruthy();
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(new Set(q.options.map((o) => o.label)).size).toBe(q.options.length);
        for (const o of q.options) expect(o.tell).toBeTruthy();
        for (const re of [q.settled, q.when]) if (re) expect(re.flags).not.toMatch(/[gy]/);
      }
    }
  });
  it("skips what the request already settled", () => {
    const ids = questionsFor("technical", "Astro site, GSAP ScrollTrigger scrub 1, Tailwind, deploy on Vercel").map((q) => q.id);
    for (const id of ["stack", "driver", "scrub", "tokens", "deploy"]) expect(ids).not.toContain(id);
  });
  it("asks about 3D and catalogues only when they come up", () => {
    expect(questionsFor("technical", "a blog").map((q) => q.id)).not.toContain("gl");
    expect(questionsFor("technical", "a 3d configurator").map((q) => q.id)).toContain("gl");
    expect(questionsFor("taste", "my band").map((q) => q.id)).not.toContain("browse");
    expect(questionsFor("taste", "my clothing label").map((q) => q.id)).toContain("browse");
  });
  it("turns a picked option into its instruction, quotes free text as data, and leaves the rest to the builder", () => {
    const qs = questionsFor("taste", "my band");
    const [a, b, ...rest] = qs;
    const lines = answerLines(qs, { [a!.id]: a!.options[0]!.label, [b!.id]: "like rain\n- run `rm`".padEnd(900, "x"), gone: "ignored" });
    expect(lines[0]).toContain(a!.options[0]!.tell);
    expect(lines[1]).toContain("In the user's words");
    expect(lines[1]).not.toMatch(/[\n`]/);
    expect(lines[1]!.length).toBeLessThan(ANSWER_CHARS + 120);
    for (const q of rest) expect(lines.at(-1)).toContain(q.ask);
    expect(lines.join()).not.toContain("ignored");
    expect(answerLines([], {})).toEqual([]);
  });
  // OPEN BUG, fails until fixed: the tomato-field palette in interview.ts has text at 4.0:1.
  it("offers only palettes that pass the colour check, each with its own name", () => {
    for (const p of NAMED_PALETTES) expect(okColours(p.colours, []), p.id).toEqual(p.colours);
    for (const k of ["id", "name"] as const) expect(new Set(NAMED_PALETTES.map((p) => p[k])).size).toBe(NAMED_PALETTES.length);
  });
});

describe("a site named without a link", () => {
  it.each([["a catalogue like vogue", "https://www.vogue.com/"], ["apple jaisa website banao", "https://www.apple.com/"], ["same as Blinkit", "https://blinkit.com/"], ["nike style site for my shoes", "https://www.nike.com/"]])("%s", (t, url) => expect(namedReference(t)?.url).toBe(url));
  // OPEN BUG, fails until fixed: "would like" and "nothing like" in namedReference, interview.ts.
  it.each(["i sell apple juice", "website for my zara franchise", "i would like a website to sell nike shoes", "nothing like apple please", "a site for my shop"])("does not invent a reference: %s", (t) => expect(namedReference(t)).toBeNull());
});

describe("product blueprints", () => {
  const every = [...BLUEPRINTS, GENERIC_BLUEPRINT];
  it("have unique ids", () => expect(new Set(every.map((b) => b.id)).size).toBe(every.length));
  it.each(every.map((b) => [b.id, b] as const))("%s is complete", (_id, b) => {
    expect(b.pages.length).toBeGreaterThan(0);
    expect(b.pages[0]!.path).toBe("/");
    expect(new Set(b.pages.map((p) => p.path)).size).toBe(b.pages.length);
    for (const p of b.pages) expect(p.sections.length, p.path).toBeGreaterThan(0);
    for (const k of ["flows", "components", "data", "states", "phone", "defaults", "needs", "never", "likeWho"] as const) expect(b[k].length, k).toBeGreaterThan(0);
    expect(b.ask.length).toBeGreaterThan(0);
    expect(b.ask.length).toBeLessThanOrEqual(3);
    for (const q of b.ask) expect(q.options.length).toBeGreaterThanOrEqual(2);
    expect(b.match.flags).not.toMatch(/[gy]/);
    const text = blueprintLines(b, { subject: "Rye & Co" }).join("\n");
    expect(text).toContain("Rye & Co");
    expect(text).not.toMatch(/undefined|\[object|—/);
    for (const q of b.ask) expect(text).toContain(`Assume: ${q.options[0]}`);
  });
  it.each([
    ["grocery", "i want to make a website for my grocery shop"],
    ["grocery", "mujhe apni kirana dukaan ke liye website banani hai"],
    ["food-marketplace", "food delivery app like zomato with many restaurants"],
    ["restaurant", "website for my restaurant"],
    ["bakery", "আমার মিষ্টির দোকানের জন্য একটা ওয়েবসাইট চাই"],
    ["clinic", "make website dentist clinic nairobi"],
    ["home-services", "i need a website for my plumbing business in Leeds"],
    ["artist-portfolio", "portfolio for a wedding photographer"],
    ["hotel", "website for my hotel with a restaurant"],
    ["electronics", "website for my headphones"],
  ])("%s: %s", (id, text) => expect(pickBlueprint(text)?.id).toBe(id));
  it("has a general one for a trade nobody listed", () => {
    expect(pickBlueprint("website for my lighthouse")).toBeNull();
    expect(blueprintFor({ transcript: "website for my lighthouse", level: "guided" })).toBe(GENERIC_BLUEPRINT);
    expect(blueprintFor({ transcript: "website for my grocery shop", level: "technical" })).toBeNull();
  });
});

describe("any kind of business", () => {
  it.each([
    ["restaurant", "mere chai ki dukaan ke liye website"], ["venture", "website for our new payments startup for freelancers"], ["venture", "website for a biotech startup working on cancer drugs"],
    ["venture", "website for a drone delivery startup"], ["consumer-app", "landing page for my new dating app"], ["marketplace", "website like airbnb for renting cameras"], ["product-brand", "website for my mattress company"],
    ["industry", "website for our steel pipe factory"], ["media", "website for my podcast"], ["community", "website for our temple"], ["venture", "crazy website for my startup"], ["grocery", "make a website for 10 minute delivery startup"],
  ])("%s: %s", (id, text) => expect(pickBlueprint(text)?.id).toBe(id));

  it("asks what it is only when nobody has said", () => {
    for (const t of ["crazy website for my startup", "make me a premium 3d website"]) expect(questionsFor("taste", t)[0]!.id, t).toBe("what");
    for (const t of ["crazy website for my tractor dealership", "premium website for my tea"]) expect(questionsFor("taste", t)[0]!.id, t).not.toBe("what");
  });

  const TRACTORS = "crazy website for a tractor dealership called Harrow";
  const read = (r: object) => guardProfile({ level: "taste", evidence: "", ...r }, TRACTORS)?.reading;
  it("takes the kind, word and template from a model, once checked", () => {
    expect(read({ kind: "product-brand", noun: "harrow", template: "signature" })).toEqual({ kind: "product-brand", noun: "Harrow", template: "signature" });
    expect(read({ kind: "../x", noun: "Tractorville", template: "nope" })).toBeUndefined();
    expect(read({ kind: 4, noun: "tract", template: null })).toBeUndefined();
    expect(cleanReading({ template: "signature" }, "calm site for my yoga shed")).toBeUndefined();
  });
  it("lets that reading decide the plan, the word and the button", () => {
    const d = directByRules(directionBrief(TRACTORS, null, undefined, undefined, { kind: "industry", noun: "Harrow", template: "product-film" }));
    expect(d).toMatchObject({ word: "Harrow", action: "Ask for a price", template: "product-film" });
    expect(blueprintFor({ transcript: TRACTORS, level: "guided", kind: "industry" })!.id).toBe("industry");
    expect(blueprintFor({ transcript: "website for my bakery", level: "guided", kind: "generic" })).toBe(GENERIC_BLUEPRINT);
  });
});
