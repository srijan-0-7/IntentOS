/**
 * Six site templates, each a class of real site measured in a browser on 26 Dec 2026 with our own study.mjs. A template fixes what makes that
 * class look expensive: how many colours, which lettering, how much stillness, and which components may appear together.
 * Numbers are measurements of public pages. Nothing of theirs is copied: no words, pictures, marks or fonts.
 */
import type { Question } from "./interview";
import type { Colours } from "./library";

export type TemplateId = "product-film" | "signature" | "edition" | "one-world" | "quiet-craft" | "campaign-shop";
export interface Lettering { family: string; css: string; pkg: string; weight: number; tracking: string; leading: number; caps?: boolean }
export interface Template {
  id: TemplateId; name: string; /** Shown to the user. */ feel: string; like: string[];
  suits: RegExp;
  /** Component ids that belong together, best first. */
  pool: string[];
  type: Lettering;
  palettes: { name: string; colours: Colours }[];
  /** What was measured on the sites it is named after, and what that means for the build. */
  rules: string[];
}

const BRICOLAGE: Lettering = { family: "Bricolage Grotesque Variable", css: "@fontsource-variable/bricolage-grotesque/wdth.css", pkg: "@fontsource-variable/bricolage-grotesque", weight: 700, tracking: "-0.045em", leading: 0.95 };
const TIGHT: Lettering = { family: "Inter Tight Variable", css: "@fontsource-variable/inter-tight/wght.css", pkg: "@fontsource-variable/inter-tight", weight: 600, tracking: "-0.035em", leading: 1 };
const ARCHIVO: Lettering = { family: "Archivo Variable", css: "@fontsource-variable/archivo/wdth.css", pkg: "@fontsource-variable/archivo", weight: 800, tracking: "-0.03em", leading: 0.86, caps: true };
const BODONI: Lettering = { family: "Bodoni Moda Variable", css: "@fontsource-variable/bodoni-moda/opsz.css", pkg: "@fontsource-variable/bodoni-moda", weight: 500, tracking: "-0.025em", leading: 1 };

export const TEMPLATES: Template[] = [
  {
    id: "product-film", name: "Product film", feel: "One object, studio light, long still moments. It comes apart when you scroll.", like: ["Apple"],
    suits: /head ?phones?|ear ?buds?|speaker|watch|(?:smart ?)?phone|tablet|gadget|device|camera|laptop|drone|keyboard|electronics|bottle|perfume|drink|cans?\b|soda|cold ?brew|serum|product\b|apple|explo|3d|wearable|smart ring|head ?set|vr\b|scooter|e-?bike|motor ?(?:cycle|bike)|electric (?:car|vehicle)|monitor|mattress|chair|appliance/i,
    pool: ["exploded-object", "close-up", "cutaway", "x-ray", "assemble", "metallic-paint", "liquid-chrome", "topography", "warp-text", "drawn-journey", "laser-flow", "magnet"],
    type: TIGHT,
    palettes: [
      { name: "Studio white", colours: { bg: "#f2f2f4", ink: "#17181b", accent: "#0a62d6", second: "#7d8794" } },
      { name: "Dark room", colours: { bg: "#101114", ink: "#f3f3f1", accent: "#ff5a36", second: "#9aa6b8" } },
      { name: "Bone and signal", colours: { bg: "#ebe7de", ink: "#16171a", accent: "#c93a1e", second: "#5b6a70" } },
    ],
    rules: [
      "Apple's AirPods Max page measured: headline 110px at 1.09 line height, tracking -0.0165em, body 21px, two near-white grounds (#f5f5f7 and #ffffff) covering 68% of the scroll, exactly one accent colour, about 160px of space inside sections, 20 screens long.",
      "So: one accent, used only for what can be pressed. Two grounds of the same hue. One idea per screen, then stillness. The product is lit the same way in every picture.",
    ],
  },
  {
    id: "signature", name: "Signature", feel: "Loud, personal, fast. Huge capitals, one electric colour, scenes that chase the scroll.", like: ["Lando Norris"],
    suits: /crazy|insane|wild\b|bold|athlete|racing|driver|sports?\b|gym|fitness|sneaker|street ?(?:wear|style|art|food|culture)|music|artist|bands?\b|dj\b|rapper|creator|portfolio|personal|esports|gaming|energy drink|mind ?blow/i,
    pool: ["paint-swirl", "exploded-object", "assemble", "x-ray", "shatter-reveal", "ferrofluid", "heat-type", "double-take", "liquid-lens", "text-pressure", "drawn-journey", "magnet"],
    type: ARCHIVO,
    palettes: [
      { name: "Olive and volt", colours: { bg: "#21251a", ink: "#f3f3ea", accent: "#d6f23a", second: "#8f9a78" } },
      { name: "Paper and volt", colours: { bg: "#efefe6", ink: "#1a1d14", accent: "#4c7a00", second: "#7b836b" } },
      { name: "Midnight and flare", colours: { bg: "#12142a", ink: "#f2f1ec", accent: "#ff5b2e", second: "#8a93d6" } },
    ],
    rules: [
      "landonorris.com measured: headline 110px at 0.83 line height, weight 700; darks, greys and creams (#111112, #282c20, #72746a, #f4f4ed) nearly all share one olive hue; a single accent (#b2c73a); 3 pinned scenes and about 60 moves over 15 screens; 17px side margins.",
      "So: every neutral carries the same hint of hue. One electric accent and nothing else bright. Capitals set tighter than feels safe. Motion everywhere, but one thing at a time.",
    ],
  },
  {
    id: "edition", name: "Edition", feel: "A fashion magazine. Black, white, a fine serif, and pictures that do the talking.", like: ["Vogue"],
    suits: /fashion|cloth|couture|designer|jewel|luxur|vogue|editorial|magazine|bridal|wedding|boutique|model\b|beauty|galler|art\b|catalogue|lookbook|skin ?care|cosmetic|hotel|resort|villa|interior|photograph|novel|book\b|author/i,
    pool: ["liquid-lens", "close-up", "topography", "warp-text", "drawn-journey", "metallic-paint", "liquid-chrome", "magnet"],
    type: BODONI,
    palettes: [
      { name: "Newsstand", colours: { bg: "#f7f6f3", ink: "#111111", accent: "#8c1c22", second: "#8b857b" } },
      { name: "After hours", colours: { bg: "#131211", ink: "#f4f1ea", accent: "#d9b98a", second: "#8f8a82" } },
      { name: "Powder", colours: { bg: "#eadfd9", ink: "#1b1412", accent: "#7a2432", second: "#8d7468" } },
    ],
    rules: [
      "vogue.com/fashion measured: white covers 79% of the scroll, no accent colour at all, headline 64px in a fine high-contrast serif at weight 300, a plain sans at 18px beneath it, 64px margins, no scroll effects, 20 sections.",
      "So: colour comes from the pictures, not the interface. Pictures are large, uncropped by rounded corners, in uneven columns with generous white. The serif is for titles only. Motion is a slow reveal, never a trick.",
    ],
  },
  {
    id: "one-world", name: "One world", feel: "The whole screen is one living scene, and scrolling moves you through it.", like: ["Igloo", "Lusion"],
    suits: /immersive|world|space\b|galaxy|ocean|underwater|web3|crypto|ai\b|studio|agency|futur|metaverse|festival|events?\b|conference|night|sci.?fi|experience|robot|humanoid|rocket|satellite|aerospace|quantum|climate|carbon|semiconductor|chips?\b|fusion|film|movie|games?\b|vr\b|virtual reality|travel|adventure/i,
    pool: ["light-tunnel", "assemble", "x-ray", "ferrofluid", "hyperspeed", "fly-through", "laser-flow", "liquid-lens", "cylinder-type", "metallic-paint", "vanta-birds", "magnet"],
    type: TIGHT,
    palettes: [
      { name: "Cold light", colours: { bg: "#0d1218", ink: "#eef3f7", accent: "#7fd0ff", second: "#6f8296" } },
      { name: "Ember", colours: { bg: "#140f0e", ink: "#f6efe9", accent: "#ff7a3c", second: "#9a7f74" } },
      { name: "Deep green", colours: { bg: "#0a1512", ink: "#edf5f0", accent: "#5ce6a8", second: "#6d8f82" } },
    ],
    rules: [
      "igloo.inc and lusion.co measured: one page exactly one screen tall with the scroll driving a scene inside it, pictures or 3D covering 99% of the screen on Lusion, a neutral palette with colour coming from the scene, and small quiet type (14px beside one large line).",
      "So: one camera, one light, one place. Words are small and few and sit at the edges. Never cut to a new background; travel to it.",
    ],
  },
  {
    id: "quiet-craft", name: "Quiet craft", feel: "Calm and exact. Dark or paper, small moves, everything aligned.", like: ["Linear", "Stripe"],
    suits: /calm|minimal|quiet|serious|law\b|lawyer|legal|financ|fintech|bank|payment|payroll|invest|tax\b|consult|architect|clinic|hospital|dental|dentist|doctor|medical|health|pharma|bio-?tech|drugs?\b|therap|meditat|saas|software|developer|api\b|app\b|platform|b2b|startup|insur|account|security|cyber|elegant|clean|spas?\b|wellness|school|universit|course|logistics|trucking|freight|manufactur|factory|industrial|steel|engineer|plumb|electrician|repair|newsletter|podcast|temple|church|mosque|candidate|mayor|charit|ngo|funeral|memorial|museum/i,
    pool: ["topography", "cutaway", "close-up", "drawn-journey", "warp-text", "text-pressure", "split-flap", "magnet"],
    type: TIGHT,
    palettes: [
      { name: "Graphite", colours: { bg: "#0f1114", ink: "#f2f3f3", accent: "#8fb4ff", second: "#7c8694" } },
      { name: "Paper and pine", colours: { bg: "#ebe7dc", ink: "#18201b", accent: "#23573f", second: "#94714a" } },
      { name: "Fog and ink", colours: { bg: "#e6eaec", ink: "#121a20", accent: "#0d5c75", second: "#74808a" } },
    ],
    rules: [
      "linear.app measured: one near-black ground (#08090a) for 93% of the scroll, no accent colour in the interface, headline 72px at 1.0 line height, weight 510, tracking -0.02em, body 18px, 48px margins. stripe.com: headline 48px at weight 300, content 1232 to 1266px wide, 4 and 6px corners.",
      "So: one ground, one medium weight, alignment you could rule a line through. Small corners. Movement answers the visitor and stops.",
    ],
  },
  {
    id: "campaign-shop", name: "Campaign shop", feel: "A brand film up front, a real shop right behind it.", like: ["Allbirds"],
    suits: /shop|stores?\b|brand|sell|buy|coffee|tea\b|chai\b|food|snack|protein|restaurant|cafe|bakery|candle|plants?\b|furniture|home\b|pets?\b|dog|kids|toy|sustain|organic|handmade|farm|beer|wine|skin ?care|back ?pack|bags?\b|cases?\b|cloth|dukaa?n|salon/i,
    pool: ["liquid-chrome", "exploded-object", "close-up", "cutaway", "warp-text", "drawn-journey", "heatwave", "ballpit", "split-flap", "magnet"],
    type: BRICOLAGE,
    palettes: [
      { name: "Oat and brick", colours: { bg: "#ece6da", ink: "#211a15", accent: "#a63a1f", second: "#6f7a5c" } },
      { name: "Roast", colours: { bg: "#1c1512", ink: "#f5ede2", accent: "#f0883e", second: "#a08c7a" } },
      { name: "Garden", colours: { bg: "#e3ead9", ink: "#17201a", accent: "#256b3a", second: "#a8683a" } },
    ],
    rules: [
      "allbirds.com measured: four screens long, headline 40px at weight 400, body 14px, grounds of white, oat (#ece9e2) and charcoal (#212121), one accent, products on flat tinted tiles, no scroll effects below the campaign picture.",
      "So: the film lasts two or three scenes, then products appear with names and prices. Every product stands on a tint of the same oat. Buying is never more than one press away.",
    ],
  },
];

export const templateById = (id?: string | null): Template | undefined => TEMPLATES.find((t) => t.id === id);

/** The best template for a sentence. Quiet requests are never answered with a loud one. */
/** How often a word list occurs, from the start of a word: "chai" is not AI and "space" is not a spa. */
export const hits = (re: RegExp, text: string): number => (text.match(new RegExp(`\\b(?:${re.source})`, "gi")) ?? []).length;

export function rankTemplates(text: string, opts: { calm?: boolean; loud?: boolean } = {}): Template[] {
  const score = (t: Template) => hits(t.suits, text) * 2
    + (t.like.some((n) => new RegExp(`\\b${n}\\b`, "i").test(text)) ? 8 : 0)
    + (opts.calm ? (t.id === "quiet-craft" ? 6 : ["signature", "one-world"].includes(t.id) ? -9 : 0) : 0)
    + (opts.loud ? (t.id === "signature" ? 1 : t.id === "quiet-craft" ? -4 : 0) : 0);
  return TEMPLATES.map((t, i) => ({ t, s: score(t), i })).sort((a, b) => b.s - a.s || Number(b.t.id === "campaign-shop") - Number(a.t.id === "campaign-shop") || a.i - b.i).map((x) => x.t);
}

/** Working shops and apps are a class of their own: measured on amazon.in and instacart.com. */
export const UTILITY_RULES = [
  "Sites of this class, measured: amazon.in and instacart.com keep headings at 28 to 32px and body at 14px, white covers 74 to 91% of the scroll, side margins are 16px on a full-width page or 144px on a centred one, space between shelves is about 32 to 38px, and nothing moves on scroll.",
  "So: density and speed are the luxury here. One accent, kept for Add and Buy. Every picture on the same plain ground, cropped the same way. No hero, no scroll effects, no decorative type.",
];

/** CSS variables the scenes read, so one choice sets every headline, canvas and product label. */
export function letteringVars(id?: string | null): Record<string, string> {
  const t = (templateById(id) ?? templateById("campaign-shop"))!.type;
  return { "--sc-font": `"${t.family}"`, "--sc-weight": String(t.weight), "--sc-tracking": t.tracking, "--sc-leading": String(t.leading), "--sc-case": t.caps ? "uppercase" : "none" };
}

/** Businesses where people come to find something and leave. Everyone else gets the template their words point at. */
const UTILITY = new Set(["food-marketplace", "grocery", "electronics", "local-shop", "marketplace"]);
export const classRules = (blueprint: string, text: string, calm = false): string[] => (UTILITY.has(blueprint) ? UTILITY_RULES : [
  ...rankTemplates(text, { calm })[0]!.rules.slice(0, 1),
  "Take the restraint from that, not the effects: a visitor here wants an answer, a price or a booking. Few colours, one accent for the next step, pictures lit and cropped the same way, generous even space.",
]);

/** One question per template, asked once it is picked: the decision that class of site stands or falls on. */
export const TEMPLATE_QUESTIONS: Record<TemplateId, Question> = {
  "product-film": { id: "t-film", group: "Look", ask: "What should the camera do with your product?", options: [
    { label: "Take it apart", tell: "The centre of the page is the product opening into its parts on scroll, held open long enough to read, then closing again." },
    { label: "Get close to the material", tell: "The centre of the page is three slow close-ups of surface and edge, with the light moving across them. It never comes apart." },
    { label: "Turn it slowly, whole", tell: "The product stays whole and turns once over the page. Each quarter turn carries one fact the user supplied." },
  ] },
  signature: { id: "t-signature", group: "Look", ask: "What is loudest?", options: [
    { label: "The person or the product", tell: "One cut-out subject fills the screen height in the first scene and returns in the last. Lettering passes behind and in front of it. The page in this ZIP does not have that subject yet: add it, from the user's photo or model if there is one, otherwise as a labelled stand-in." },
    { label: "The lettering", tell: "Capitals the width of the screen carry the page. Pictures are small and sit between the letters." },
    { label: "The colour", tell: "The accent floods the whole screen at two moments only, the middle and the end. Everywhere else it is small." },
  ] },
  edition: { id: "t-edition", group: "Look", ask: "How should the pictures sit?", options: [
    { label: "Edge to edge", tell: "Full-bleed pictures alternate with near-empty text screens. No picture has a frame, a shadow or a rounded corner." },
    { label: "In wide white margins", tell: "Pictures sit off centre in wide margins at two sizes only, with small captions set beside them." },
    { label: "Overlapping, like cut paper", tell: "Pictures overlap in pairs at clearly different sizes, and drift at slightly different speeds on scroll." },
  ] },
  "one-world": { id: "t-world", group: "Look", ask: "How do people move through it?", options: [
    { label: "Forward, deeper in", tell: "Scroll moves the camera forward along one path through one continuous scene. No cuts." },
    { label: "Around one thing", tell: "One object stays in the middle and scroll orbits it while the light changes from first to last." },
    { label: "They touch it and it answers", tell: "The scene reacts to the pointer and to touch everywhere. Scroll only changes what it reacts with." },
  ] },
  "quiet-craft": { id: "t-quiet", group: "Look", ask: "What should do the convincing?", options: [
    { label: "Plain words", tell: "Large, short statements in the user's own facts, one per screen, with almost nothing else on it." },
    { label: "Seeing the work", tell: "Real screens, drawings or photographs of the work at full width, each with one line of explanation." },
    { label: "How it is done, step by step", tell: "One line drawing that extends down the page and becomes each step in turn." },
  ] },
  "campaign-shop": { id: "t-shop", group: "Look", ask: "How soon should products appear?", options: [
    { label: "Straight away", tell: "Products with names and prices are visible at the bottom of the first screen." },
    { label: "After one big moment", tell: "One full-screen scene, then the products." },
    { label: "After the story", tell: "Two or three scenes tell where it comes from, then the products. A Shop link stays in reach from the start." },
  ] },
};
/** What to ask once a template is picked. */
export const templateQuestions = (id?: string | null): Question[] => (templateById(id) ? [TEMPLATE_QUESTIONS[id as TemplateId]] : []);
