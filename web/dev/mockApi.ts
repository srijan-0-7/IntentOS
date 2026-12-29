import type { Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  ConceptRequest,
  ConceptResponse,
  EngineId,
  EnginesResponse,
  IntentReport,
  LeaderboardRow,
  ProfileResponse,
  RefineRequest,
  TranscribeResponse,
  XqcHit,
} from "../../shared/contract";

import { applyTailor, directByRules, directionBrief, detectWebIntent, guardConcepts, cleanMaterial, readProfile, readReferenceUrl, readSubject, tailorKit } from "../../shared/tailor";
import { readReference } from "../../worker/src/reference";

// Dev-only stand-in for the Worker. Loaded by vite.config.ts only when MOCK=1, never bundled.

const LEXICON: { id: string; phrase: string; pattern: RegExp; meaning: string; meme: string }[] = [
  { id: "swarm", phrase: "swarm", pattern: /\bswarm\w*/gi, meaning: "Split the work across parallel subagents", meme: "Until there's no more water in the local pond." },
  { id: "git_thing", phrase: "the git thing", pattern: /\bgit thing\b/gi, meaning: "Initialise a git repository and commit work in small steps", meme: "Whatever git is. Apparently it's better for the load." },
  { id: "not_sam_altman", phrase: "I'm not Sam Altman", pattern: /\bnot sam altman\b/gi, meaning: "The user is not technical. Make the changes yourself, do not ask the user to edit code", meme: "Like I'm not him." },
  { id: "optimus_prime", phrase: "we want Optimus Prime", pattern: /\boptimus prime\b/gi, meaning: "Aim for the highest quality bar, not a minimal version", meme: "Roll out." },
  { id: "gauntlet_loop", phrase: "gauntlet loop", pattern: /\bgauntlet loop\b/gi, meaning: "Iterate against the reference and verify each pass until it matches", meme: "One to one. Can't tell the difference." },
  { id: "maximum_tokens", phrase: "maximum tokens", pattern: /\bmaximum tokens\b/gi, meaning: "No effort cap. Keep going until the acceptance check passes", meme: "Is it your work or the reference? Nobody knows." },
  { id: "zerg", phrase: "zerg everything", pattern: /\bzerg\b/gi, meaning: "Parallelise every independent task", meme: "Hyper super realism, but make it parallel." },
];

const ENGINE_LABELS: Record<EngineId, string> = {
  rules: "Mock rules",
  cloud: "Cloud: Qwen 3.8 27B on Workers AI",
  local: "Local: fine-tuned Qwen3-4B (via Cloudflare Tunnel)",
  gemini: "Gemini on Google AI Studio",
};

const tokens = (s: string) => Math.max(1, Math.round(s.trim().split(/\s+/).length * 1.3));

function detectLanguage(t: string): IntentReport["language"] {
  if (/[\u0900-\u097F]/.test(t)) return "hi";
  if (/\b(bhai|hai|karenge|chahiye|nahi|toh|woh|matlab)\b/i.test(t)) return "hinglish";
  return "en";
}

function pickQuote(transcript: string, len = 48): string {
  const sentence = transcript.split(/(?<=[.?!])\s+/)[0] ?? transcript;
  return sentence.slice(0, len).trim();
}

function quoteAt(transcript: string, n: number): string {
  const parts = transcript.split(/(?<=[.?!,])\s+/).filter((p) => p.length > 8);
  const p = parts[Math.min(n, parts.length - 1)] ?? transcript;
  return p.replace(/[.,!?]$/, "").slice(0, 70);
}

function buildReport(req: RefineRequest, localUp: boolean, geminiUp: boolean): IntentReport {
  const answeredBy: EngineId = req.engine === "rules" ? "rules" : req.engine === "local" && localUp ? "local" : req.engine === "gemini" && geminiUp ? "gemini" : "cloud";
  const t = req.transcript;
  const hits: XqcHit[] = [];
  for (const l of LEXICON) {
    const count = (t.match(l.pattern) ?? []).length;
    if (count > 0) hits.push({ id: l.id, phrase: l.phrase, count, meaning: l.meaning, meme: l.meme });
  }
  const answered = (req.answers?.length ?? 0) > 0;
  const prompt = [
    "## Task",
    "Build the feature described below in the existing project.",
    "",
    "## Requirements",
    "- Handle the case the user described as a past failure without crashing.",
    "- Use the authentication provider the user named.",
    ...hits.map((h) => `- ${h.meaning}.`),
    ...(answered ? [`- Clarified: ${req.answers!.map((a) => a.answer).join("; ")}.`] : []),
    "",
    "## Do not",
    "- Do not ask the user to edit code.",
    "- Do not invent missing facts; list them as open questions.",
    "",
    "## Done when",
    "- The app runs locally and the main flow works end to end.",
  ].join("\n");
  const isWeb = detectWebIntent(t);
  const basePrompt = isWeb
    ? ["## Task", "Build the website the user describes below. Restate the goal before writing code.", "", "User's request, verbatim:", t.trim()].join("\n")
    : prompt;
  const web = isWeb ? { basePrompt, subject: readSubject(t), referenceUrl: readReferenceUrl(t) } : null;
  const finalPrompt = web ? applyTailor(basePrompt, { transcript: t }) : prompt;
  const raw = tokens(t);
  const refined = tokens(finalPrompt);
  return {
    runId: crypto.randomUUID(),
    language: detectLanguage(t),
    transcript: t,
    goal: "Ship a working version of the requested project with the stated constraints.",
    said: [
      { text: "The user wants the agent to do the work, not explain it.", quote: pickQuote(t) },
      { text: "A specific constraint was stated about how the work is done.", quote: quoteAt(t, 2) },
    ],
    inferred: [{ text: "The user expects a runnable result, not a plan.", quote: quoteAt(t, 4) }],
    suggested: [
      "Add a load test before release, since a past crash was mentioned.",
      "Commit after each working step so changes can be rolled back.",
    ],
    unknowns: ["Hosting target is not stated.", "No deadline or scope limit given."],
    question: answered || isWeb
      ? null
      : {
          id: "q1",
          text: "Which part matters most for the first version?",
          options: ["Sign-up flow that survives a traffic spike", "Google login working end to end", "The overall look and polish"],
        },
    prompt: finalPrompt,
    web,
    xqc: { total: hits.reduce((n, h) => n + h.count, 0), hits },
    tokens: {
      raw,
      refined,
      saved: raw - refined,
      savedPct: Math.round(((raw - refined) / raw) * 100),
      engineIn: raw + 610,
      engineOut: refined + 240,
      ...(web ? { plan: refined - tokens(basePrompt) } : {}),
      method: "estimate",
    },
    kit: web ? [{ path: "AGENTS.md", content: `# Agent rules\n\n${basePrompt}\n` }, ...tailorKit({ transcript: t })] : [
      { path: "AGENTS.md", content: `# Agent rules\n\n${prompt}\n` },
      { path: "skills.md", content: "# Suggested skills\n\n- verification-loop\n- parallel-subagents\n" },
      { path: "mcp.example.json", content: JSON.stringify({ mcpServers: { github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"], env: { GITHUB_TOKEN: "${GITHUB_TOKEN}" } } } }, null, 2) },
    ],
    engine: { id: answeredBy, label: ENGINE_LABELS[answeredBy], fellBack: (req.engine === "local" || req.engine === "gemini") && answeredBy !== req.engine },
  };
}

/** Layout stand-ins, labelled as such. They quote the request so they pass the same checks as real ones. */
function mockConcepts(req: ConceptRequest): ConceptResponse {
  const material = cleanMaterial(req.material);
  const quote = (material.thing || req.transcript).split(/\s+/).slice(-6).join(" ");
  const raw = (["realtime-3d", "drawn-line", "scrubbed-video"] as const).map((technique, i) => ({
    name: `Mock idea ${i + 1}`,
    idea: "Placeholder from the dev mock, sized like a real idea so the layout can be checked. Run the Worker with a model for real ones.",
    quote,
    technique,
    signature: "The main object fills the screen and turns with the scroll until its worn side faces the visitor. It stops there, and the name appears cut into it.",
    storyboard: [
      { see: "The object alone, close enough to see the scratches.", scroll: "It turns a quarter." },
      { see: "Its worn side, with the name cut in.", scroll: "It holds still for one screen." },
      { see: "The place it lives.", scroll: "The object settles onto its shelf." },
      { see: "How to visit, set beside the object.", scroll: "Nothing moves." },
    ],
    type: "Letters traced from the marks already on the object.",
    colour: "The metal, the soot and the paper label.",
    hero: "A 3D scan or a 24-frame turntable of the object.",
    assets: ["Photos of the shelf in daylight, shot on a phone."],
    still: "One large photograph of the worn side with the name beside it.",
  }));
  const { concepts, rejected } = guardConcepts({ concepts: raw }, { transcript: req.transcript, material });
  return { concepts, rejected: rejected.length, engine: { id: req.engine, label: `Mock ${ENGINE_LABELS[req.engine]}`, fellBack: false } };
}

function silentWav(seconds: number): Buffer {
  const rate = 8000;
  const samples = rate * seconds;
  const buf = Buffer.alloc(44 + samples);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples, 40);
  buf.fill(128, 44);
  return buf;
}

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(body));
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const board: LeaderboardRow[] = [
  { name: "Asha", runs: 7, xqcTotal: 12, tokensSaved: 1840 },
  { name: "Rohan", runs: 4, xqcTotal: 3, tokensSaved: 620 },
];

export function mockApi(): Plugin {
  return {
    name: "intentos-mock-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://x");
        if (!url.pathname.startsWith("/api/")) return next();
        const fail = url.searchParams.get("fail") ?? req.headers["x-mock-fail"];
        const localUp = process.env.MOCK_LOCAL !== "down";
        const geminiUp = process.env.MOCK_GEMINI !== "down";
        if (fail) return json(res, 500, { error: "Mock failure for testing" });
        const body = await readBody(req);
        await sleep(500);
        switch (`${req.method} ${url.pathname}`) {
          case "POST /api/refine": {
            const r = JSON.parse(body.toString() || "{}") as RefineRequest;
            if (!r.transcript?.trim()) return json(res, 400, { error: "Transcript is empty" });
            if (r.engine !== undefined && !["cloud", "local", "rules", "gemini"].includes(r.engine)) return json(res, 400, { error: 'engine must be "cloud", "local", "rules" or "gemini"' });
            const report = buildReport(r, localUp, geminiUp);
            const row = board.find((b) => b.name === r.name);
            if (row) {
              row.runs++;
              row.xqcTotal += report.xqc.total;
              row.tokensSaved += Math.max(0, report.tokens.saved);
            } else board.push({ name: r.name, runs: 1, xqcTotal: report.xqc.total, tokensSaved: Math.max(0, report.tokens.saved) });
            return json(res, 200, report);
          }
          case "POST /api/concepts": {
            const r = JSON.parse(body.toString() || "{}") as ConceptRequest;
            if (r.engine === "rules") return json(res, 400, { error: "rules cannot write ideas" });
            const out = mockConcepts(r);
            return out.concepts.length ? json(res, 200, out) : json(res, 502, { error: "Every idea was too generic, so none are shown. Add more material and try again." });
          }
          case "POST /api/profile": {
            const r = JSON.parse(body.toString() || "{}") as ConceptRequest;
            if (!r.transcript?.trim()) return json(res, 400, { error: "transcript must not be empty" });
            if (r.engine === "rules") return json(res, 400, { error: "rules cannot read a profile" });
            const out: ProfileResponse = { profile: readProfile(r.transcript), by: "model" };
            return json(res, 200, out);
          }
          case "POST /api/direction": {
            const r = JSON.parse(body.toString() || "{}") as ConceptRequest;
            if (r.engine === "rules") return json(res, 400, { error: "rules cannot write a direction" });
            const d = directByRules(directionBrief(r.transcript, r.material));
            return json(res, 200, { direction: { ...d, by: "model", thread: "Placeholder thread from the dev mock.", picks: d.picks.map((p) => ({ ...p, line: "Placeholder line from the mock" })) }, engine: { id: r.engine, label: `Mock ${ENGINE_LABELS[r.engine]}`, fellBack: false } });
          }
          case "POST /api/reference": {
            if (req.headers["x-intentos-reference"] !== "consented") return json(res, 403, { error: "Confirm reading the link first." });
            const { url: link } = JSON.parse(body.toString() || "{}") as { url?: string };
            if (typeof link !== "string" || !link.trim()) return json(res, 400, { error: "url must be a non-empty string" });
            try {
              return json(res, 200, await readReference(link));
            } catch (e) {
              return json(res, 400, { error: (e as Error).message });
            }
          }
          case "POST /api/transcribe": {
            if (body.length === 0) return json(res, 400, { error: "No audio received" });
            const out: TranscribeResponse = { text: "Option A, the sign-up flow. It has to survive the rush.", language: "en" };
            return json(res, 200, out);
          }
          case "POST /api/speak": {
            res.setHeader("content-type", "audio/wav");
            return res.end(silentWav(1));
          }
          case "GET /api/engines": {
            const out: EnginesResponse = {
              cloud: { available: true, label: ENGINE_LABELS.cloud },
              local: { available: localUp, label: ENGINE_LABELS.local },
              gemini: { available: geminiUp, label: ENGINE_LABELS.gemini, via: geminiUp ? "ai-gateway" : null },
              voice: { available: true, provider: "workers-ai" },
            };
            return json(res, 200, out);
          }
          case "GET /api/leaderboard":
            return json(res, 200, url.searchParams.has("empty") ? [] : [...board].sort((a, b) => b.xqcTotal - a.xqcTotal));
          default:
            return json(res, 404, { error: "Not found" });
        }
      });
    },
  };
}
