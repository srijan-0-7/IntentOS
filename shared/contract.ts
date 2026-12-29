import type { TechId } from "./tailor/library";
import type { Profile } from "./tailor/profile";

export type Language = "en" | "hi" | "hinglish";

export type EngineId = "cloud" | "local" | "rules" | "gemini";

export interface EngineReport {
  id: EngineId;
  label: string;
  fellBack: boolean;
}

export interface Evidence {
  text: string;
  quote: string;
}

export interface XqcHit {
  id: string;
  phrase: string;
  count: number;
  meaning: string;
  meme: string;
}

export interface ClarifyQuestion {
  id: string;
  text: string;
  options: [string, string, string];
}

export interface ClarifyAnswer {
  questionId: string;
  question: string;
  answer: string;
}

export interface TokenReport {
  raw: number;
  refined: number;
  saved: number;
  savedPct: number;
  engineIn: number;
  engineOut: number;
  /** Tokens of the tailored website build plan, already included in `refined`. */
  plan?: number;
  method: "estimate";
}

export interface KitFile {
  path: string;
  content: string;
}

export interface IntentReport {
  runId: string;
  language: Language;
  transcript: string;
  goal: string;
  said: Evidence[];
  inferred: Evidence[];
  suggested: string[];
  unknowns: string[];
  question: ClarifyQuestion | null;
  prompt: string;
  xqc: { total: number; hits: XqcHit[] };
  tokens: TokenReport;
  kit: KitFile[];
  engine: EngineReport;
  /** Present when the request is to build a website: what the concept step needs, and the prompt before the build plan. */
  web?: WebBrief | null;
}

export interface WebBrief {
  basePrompt: string;
  subject: string;
  /** A site the user named as something to live up to, e.g. "like example.com". */
  referenceUrl: string | null;
}

/** What only this person or brand has. Empty strings mean the user has not said yet. */
export interface Material {
  thing: string;
  gesture: string;
  truth: string;
  files: string;
}

export type Technique = "scrubbed-video" | "realtime-3d" | "photo-shader" | "cutout-layers" | "kinetic-type" | "drawn-line" | "direct-manipulation";

export interface Concept {
  id: string;
  name: string;
  idea: string;
  /** The user's own words this idea grows from. */
  quote: string;
  technique: Technique;
  /** The one moment people would screen-record. */
  signature: string;
  storyboard: { see: string; scroll: string }[];
  type: string;
  colour: string;
  /** The single asset the concept cannot exist without. */
  hero: string;
  assets: string[];
  /** What reduced-motion visitors and slow phones see. */
  still: string;
}

export interface ConceptRequest {
  transcript: string;
  material: Material;
  reference?: { url?: string; title?: string; description?: string };
  /** A template id from shared/tailor/templates.ts. */
  template?: string;
  /** What the first read took the business to be. Checked again on arrival. */
  reading?: { kind?: string; noun?: string; template?: string };
  /** They brought a 3D model. Only how many pieces it has is sent, never the file. */
  modelParts?: number;
  engine: EngineId;
}

export interface ConceptResponse {
  /** Three when all passed the checks; fewer when some were thrown out. Never padded with stock ideas. */
  concepts: Concept[];
  rejected: number;
  engine: EngineReport;
}

export interface DirectionPick {
  /** A component id from shared/tailor/library.ts. */
  id: string;
  /** The sentence shown on that screen. Empty when nobody has written one yet. */
  line: string;
  why: string;
}

/** What a vague request turns into: techniques, real components in scroll order, words and colours. */
export interface Direction {
  by: "model" | "rules";
  /** The one idea that ties the scenes together. Empty when rules picked, because rules cannot have one. */
  thread: string;
  word: string;
  action: string;
  form: "headphones" | "bottle" | "watch" | "device" | "can" | "speaker";
  colours: { bg: string; ink: string; accent: string; second: string };
  /** quote is the user's own words, or empty when the technique was added for them. */
  techniques: { id: TechId; quote: string; use: string }[];
  picks: DirectionPick[];
  /** The user's own 3D model, cleaned up: where it is in the ZIP, and how many pieces it can come apart into. */
  model?: { path: string; parts: number };
  /** The class of site it follows: lettering, colours and which components may meet. */
  template?: string;
}

export interface DirectionResponse {
  direction: Direction;
  engine: EngineReport;
}

export interface ProfileResponse {
  profile: Profile;
  /** "rules" when no model answered, so the keyword read stands. */
  by: "model" | "rules";
}

export interface ReferenceRequest {
  url: string;
}

export interface ReferenceReport {
  kind: "url" | "figma";
  label: string;
  url: string;
  title?: string;
  description?: string;
  palette?: string[];
  luminance?: number;
  saturation?: number;
  hue?: number;
  warm?: boolean;
  tech?: string[];
  fonts?: string[];
  note?: string;
}

export interface RefineRequest {
  name: string;
  transcript: string;
  answers?: ClarifyAnswer[];
  engine?: EngineId;
}

export type VoiceProvider = "elevenlabs" | "workers-ai";

export interface TranscribeResponse {
  text: string;
  language: Language;
  provider?: VoiceProvider;
}

export interface SpeakRequest {
  text: string;
}

export interface EnginesResponse {
  cloud: { available: boolean; label: string };
  local: { available: boolean; label: string };
  gemini: { available: boolean; label: string; via: "ai-gateway" | "direct" | null };
  /** Speech-to-text and read-aloud: ElevenLabs when its key is set, else Workers AI when enabled. */
  voice?: { available: boolean; provider: "elevenlabs" | "workers-ai" | null };
}

export interface LeaderboardRow {
  name: string;
  runs: number;
  xqcTotal: number;
  tokensSaved: number;
}

export interface ApiError {
  error: string;
}
