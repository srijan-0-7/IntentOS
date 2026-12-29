import type { ClarifyAnswer, ConceptRequest, EngineId, RefineRequest, SpeakRequest } from "../../shared/contract";
import { cleanMaterial, cleanReading, templateById } from "../../shared/tailor";
import { HttpError } from "./http";

export const LIMITS = {
  refineBodyBytes: 32 * 1024,
  speakBodyBytes: 4 * 1024,
  audioBytes: 10 * 1024 * 1024,
  nameChars: 40,
  transcriptChars: 4000,
  answers: 3,
  answerChars: 300,
  speakChars: 300,
} as const;

const ENGINES: readonly EngineId[] = ["cloud", "local", "rules", "gemini"];

const CONTROL = /[\u0000-\u001F\u007F]/g;

function obj(v: unknown): Record<string, unknown> {
  if (v == null || typeof v !== "object" || Array.isArray(v)) throw new HttpError(400, "Body must be a JSON object");
  return v as Record<string, unknown>;
}

function boundedString(v: unknown, field: string, max: number): string {
  if (typeof v !== "string") throw new HttpError(400, `${field} must be a string`);
  if (!v.trim()) throw new HttpError(400, `${field} must not be empty`);
  if ([...v].length > max) throw new HttpError(400, `${field} is too long (max ${max} characters)`);
  return v;
}

export function parseRefineRequest(body: unknown): RefineRequest {
  const b = obj(body);
  const name = boundedString(b.name, "name", LIMITS.nameChars).replace(CONTROL, "").trim();
  if (!name) throw new HttpError(400, "name must not be empty");
  const transcript = boundedString(b.transcript, "transcript", LIMITS.transcriptChars);
  const req: RefineRequest = { name, transcript };
  if (b.answers !== undefined) {
    if (!Array.isArray(b.answers)) throw new HttpError(400, "answers must be an array");
    if (b.answers.length > LIMITS.answers) throw new HttpError(400, `answers has too many items (max ${LIMITS.answers})`);
    req.answers = b.answers.map((a, i): ClarifyAnswer => {
      const o = obj(a);
      return {
        questionId: boundedString(o.questionId, `answers[${i}].questionId`, 40).trim(),
        question: boundedString(o.question, `answers[${i}].question`, LIMITS.answerChars).trim(),
        answer: boundedString(o.answer, `answers[${i}].answer`, LIMITS.answerChars).trim(),
      };
    });
  }
  if (b.engine !== undefined) {
    if (!ENGINES.includes(b.engine as EngineId)) throw new HttpError(400, 'engine must be "cloud", "local", "rules" or "gemini"');
    req.engine = b.engine as EngineId;
  }
  return req;
}

export function parseConceptRequest(body: unknown): ConceptRequest {
  const b = obj(body);
  const transcript = boundedString(b.transcript, "transcript", LIMITS.transcriptChars);
  if (b.engine === "rules" || !ENGINES.includes(b.engine as EngineId)) throw new HttpError(400, 'engine must be "cloud", "local" or "gemini"; rules cannot write ideas');
  const req: ConceptRequest = { transcript, material: cleanMaterial(b.material == null ? null : obj(b.material)), engine: b.engine as EngineId };
  if (typeof b.template === "string" && templateById(b.template)) req.template = b.template;
  const reading = cleanReading(b.reading, transcript);
  if (reading) req.reading = reading;
  if (Number.isInteger(b.modelParts) && (b.modelParts as number) > 0) req.modelParts = Math.min(60, b.modelParts as number);
  if (b.reference != null) {
    const r = obj(b.reference);
    const pick = (k: string, max: number) => (typeof r[k] === "string" && r[k].trim() ? (r[k] as string).replace(CONTROL, " ").trim().slice(0, max) : undefined);
    req.reference = { url: pick("url", 500), title: pick("title", 200), description: pick("description", 300) };
  }
  return req;
}

export function parseSpeakRequest(body: unknown): SpeakRequest {
  const b = obj(body);
  return { text: boundedString(b.text, "text", LIMITS.speakChars).trim() };
}

export function audioContentType(req: Request): "audio/webm" | "audio/wav" {
  const type = (req.headers.get("content-type") ?? "").toLowerCase().split(";")[0]!.trim();
  if (type === "audio/webm") return "audio/webm";
  if (type === "audio/wav" || type === "audio/wave" || type === "audio/x-wav") return "audio/wav";
  throw new HttpError(415, "Content-Type must be audio/webm or audio/wav");
}
