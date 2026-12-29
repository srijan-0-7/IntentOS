import type { Concept, ConceptRequest, ConceptResponse, EngineId } from "../../shared/contract";
import { CONCEPT_SCHEMA, CONCEPT_SYSTEM, cleanMaterial, conceptMessage, guardConcepts, readLimits } from "../../shared/tailor";
import { HttpError } from "./http";
import { readModelOutput, type ChatRun } from "./intent";
import { ENGINE_LABELS } from "./intent-backend";

export const CONCEPT_OUTPUT_TOKENS = 3600;
const MAX_ATTEMPTS = 2;

/**
 * Ask the model for three concepts written for this request. Drafts that fail the checks are thrown out and the
 * model gets one more try with the reasons. Survivors of both tries are kept; nothing is padded with stock ideas.
 */
export async function writeConcepts(run: ChatRun, req: ConceptRequest): Promise<ConceptResponse> {
  const brief = { transcript: req.transcript, material: cleanMaterial(req.material), reference: req.reference, limits: readLimits(req.transcript) };
  const kept: Concept[] = [];
  let answeredBy: EngineId = req.engine;
  let rejected = 0;
  let reasons: string[] = [];
  let reached = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && kept.length < 3; attempt++) {
    let call;
    try {
      const { out, source, engine } = await run({
        messages: [
          { role: "system", content: CONCEPT_SYSTEM },
          { role: "user", content: conceptMessage(brief, reasons) },
        ],
        response_format: { type: "json_schema", json_schema: { name: "concepts", schema: CONCEPT_SCHEMA, strict: true } },
        chat_template_kwargs: { enable_thinking: false },
        max_tokens: CONCEPT_OUTPUT_TOKENS,
        temperature: 0.9,
      });
      call = readModelOutput(out, source, engine);
    } catch (e) {
      if ((e as { status?: number }).status === 429) throw new HttpError(429, "The model's usage limit is reached for now. Wait a minute and try again, or skip this and the builder decides the idea itself.");
      continue;
    }
    reached = true;
    const guarded = guardConcepts(call.parsed, brief);
    rejected += guarded.rejected.length;
    reasons = guarded.rejected;
    for (const c of guarded.concepts) {
      if (kept.length === 3 || kept.some((k) => k.technique === c.technique || k.name === c.name)) continue;
      kept.push({ ...c, id: `c${kept.length + 1}` });
      answeredBy = call.engine;
    }
  }
  if (!kept.length) {
    throw new HttpError(502, reached
      ? "Every idea the model wrote was too generic or incomplete, so none are shown. Add more material and try again, or skip this and the builder decides the idea itself."
      : "The model did not answer. Try again, or skip this and the builder decides the idea itself.");
  }
  return { concepts: kept, rejected, engine: { id: answeredBy, label: ENGINE_LABELS[answeredBy], fellBack: answeredBy !== req.engine } };
}
