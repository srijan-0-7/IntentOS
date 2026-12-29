import type { ConceptRequest, DirectionResponse } from "../../shared/contract";
import { DIRECTION_SCHEMA, DIRECTION_SYSTEM, cleanReading, directionBrief, directionMessage, guardDirection } from "../../shared/tailor";
import { HttpError } from "./http";
import { readModelOutput, type ChatRun } from "./intent";
import { ENGINE_LABELS } from "./intent-backend";

export const DIRECTION_OUTPUT_TOKENS = 2400;
const MAX_ATTEMPTS = 2;

/** Ask the model to turn a vague request into techniques and real components. One retry, with the reasons. */
export async function writeDirection(run: ChatRun, req: ConceptRequest): Promise<DirectionResponse> {
  const brief = directionBrief(req.transcript, req.material, req.reference, req.template, cleanReading(req.reading, req.transcript));
  if (req.modelParts) brief.modelParts = req.modelParts;
  let reasons: string[] = [];
  let reached = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let call;
    try {
      const { out, source, engine } = await run({
        messages: [
          { role: "system", content: DIRECTION_SYSTEM },
          { role: "user", content: directionMessage(brief, reasons) },
        ],
        response_format: { type: "json_schema", json_schema: { name: "direction", schema: DIRECTION_SCHEMA, strict: true } },
        chat_template_kwargs: { enable_thinking: false },
        max_tokens: DIRECTION_OUTPUT_TOKENS,
        temperature: 0.9,
      });
      call = readModelOutput(out, source, engine);
    } catch (e) {
      if ((e as { status?: number }).status === 429) throw new HttpError(429, "The model's usage limit is reached for now. Wait a minute and try again, or use the keyword picks.");
      continue;
    }
    reached = true;
    const { direction, rejected } = guardDirection(call.parsed, brief);
    if (direction) return { direction, engine: { id: call.engine, label: ENGINE_LABELS[call.engine], fellBack: call.engine !== req.engine } };
    reasons = rejected;
    console.warn("Direction refused", JSON.stringify(rejected).slice(0, 600), call.parsed === null ? "(not JSON, probably cut off)" : "");
  }
  throw new HttpError(502, reached
    ? "The model's picks did not pass the checks. Try again, or use the keyword picks."
    : "The model did not answer. Try again, or use the keyword picks.");
}
