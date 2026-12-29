import type { ProfileResponse } from "../../shared/contract";
import { PROFILE_SCHEMA, PROFILE_SYSTEM, guardProfile, readProfile } from "../../shared/tailor";
import { readModelOutput, type ChatRun } from "./intent";

/** Nobody waits for this: past eight seconds the keyword read is used. */
const PATIENCE_MS = 8000;

/** Who is asking? One short model read. If it fails for any reason the keyword read stands, and says so. */
export async function readPerson(run: ChatRun, transcript: string): Promise<ProfileResponse> {
  try {
    const answer = run({
      messages: [{ role: "system", content: PROFILE_SYSTEM }, { role: "user", content: JSON.stringify({ request: transcript }) }],
      response_format: { type: "json_schema", json_schema: { name: "profile", schema: PROFILE_SCHEMA, strict: true } },
      chat_template_kwargs: { enable_thinking: false },
      max_tokens: 300,
      temperature: 0,
    });
    answer.catch(() => {});
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Too slow")), PATIENCE_MS); });
    const { out, source, engine } = await Promise.race([answer, late]).finally(() => { if (timer) clearTimeout(timer); });
    const profile = guardProfile(readModelOutput(out, source, engine).parsed, transcript);
    if (profile) return { profile, by: "model" };
  } catch { /* the keyword read below */ }
  return { profile: readProfile(transcript), by: "rules" };
}
