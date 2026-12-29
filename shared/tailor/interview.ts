// What to ask, by who is asking. Every option carries a "tell": the instruction the coding agent gets if it is
// picked. The person answers in their words; the builder reads it in its own. Pure, no network.

import { asData } from "./text";
import type { Colours } from "./library";
import type { Level } from "./profile";

export interface Option { label: string; tell: string }
export interface Question {
  id: string;
  group: string;
  ask: string;
  options: Option[];
  /** Skipped when the request already answers it. */
  settled?: RegExp;
  /** Only asked when the request is about this. */
  when?: RegExp;
}

/** Option label, or the person's own words. */
export type Answers = Record<string, string>;
export type Closeness = "match" | "level";
export const ANSWER_CHARS = 240;

const o = (label: string, tell: string): Option => ({ label, tell });

/* --------------------------------------------------------------- by feel */

const TASTE: Question[] = [
  { id: "browse", group: "Feel", ask: "How should people move through the collection?", when: /\b(?:cloth\w*|fashion|designer|couture|apparel|garments?|wear|collection|catalogue|catalog|lookbook|jewel\w*|saree|sari|lehenga|sneakers?|shoes|bags?)\b/i, options: [
    o("Like turning a magazine", "Editorial spreads: full-height pictures against quiet text, uneven column spans, a deliberate change of scale on every spread, product details one tap away."),
    o("One look at a time, full screen", "A full-screen lookbook: one look per screen, scroll or swipe moves to the next, the pieces worn are listed on demand without leaving the look."),
    o("A wall of big pictures", "A dense picture grid with few, large tiles and almost no text; a tile expands in place into its detail view and closes back to where it was."),
  ] },
  { id: "pace", group: "Feel", ask: "How should it move?", settled: /\bno (?:animations?|motion)\b/i, options: [
    o("Slow and heavy", "Weighty motion: long eases (0.9 to 1.4 s, expo.out), scroll scrub lag around 1.2, few things moving at once, held still moments between them."),
    o("Quick and sharp", "Fast, exact motion: 180 to 400 ms, power3.out, hard cuts between scenes, scrub lag 0.3 or less, no bounce."),
    o("One long unbroken shot", "A single continuous camera move: scenes never cut, each one's last frame is the next one's first, everything scrubbed to the scroll."),
  ] },
  { id: "remember", group: "Feel", ask: "What should people remember tomorrow?", options: [
    o("The thing itself", "The product is the largest object on most screens. Text gets out of its way. The signature moment happens to the product, not around it."),
    o("The name", "The name set as enormous lettering is the main image. The signature moment happens to the letters."),
    o("The world it belongs to", "Build the place, weather, material and sound the subject lives in. The product appears inside that world, not on a blank ground."),
  ] },
  { id: "have", group: "Material", ask: "What can you give the builder?", options: [
    o("Good photos", "The user has photos: use the ones in public/from-you/. Build the main scenes from cut-outs and full-bleed crops of those photos."),
    o("A 3D model", "The user has a 3D model: use the one in public/from-you/, converted to GLB and compressed under 2 MB, in place of the stand-in."),
    o("Video", "The user has video: take it from public/from-you/, re-encode with a keyframe on every frame and scrub it with the scroll."),
    o("Nothing yet", "There is no material yet. Build with labelled stand-ins, and write assets/LIST.md as a shot list the user can do on a phone: angle, light, background, how many."),
  ] },
  { id: "goal", group: "Outcome", ask: "What should a visitor do at the end?", settled: /\b(?:buy|order|book(?:ing)?|waitlist|sign ?up|contact|enquir\w*|inquir\w*)\b/i, options: [
    o("Buy it", "The page ends in one buy action that stays within reach through the whole scroll. Use a clearly marked test checkout until the user supplies a payment account."),
    o("Get in touch", "The page ends in one short contact form or message link. Three fields at most."),
    o("Leave their email", "The page ends in one email field with clear consent wording. Nothing is stored yet: say so on the page, and send it through one adapter file the user can connect to a mailing service."),
    o("Just be impressed", "No sales push. The page ends on its strongest still image and the name."),
  ] },
];

/* ------------------------------------------------------------ by the craft */

const CRAFT: Question[] = [
  { id: "stack", group: "Stack", ask: "Framework and rendering?", settled: /\b(?:next(?:\.?js)?|astro|nuxt|vue|svelte\w*|remix|solid\w*|vite|vanilla|webflow|framer|wordpress|shopify)\b/i, options: [
    o("Vite + React SPA", "Vite, React and TypeScript, client-rendered, static hosting."),
    o("Next.js App Router", "Next.js App Router. Server components by default, client boundaries only round scenes, static rendering unless data requires otherwise."),
    o("Astro with islands", "Astro. Scenes are client:visible islands, everything else ships no JavaScript."),
  ] },
  { id: "driver", group: "Motion", ask: "What drives scroll animation?", settled: /\b(?:gsap|scrolltrigger|framer motion|motion\/react|scroll-?timeline|animation-timeline|theatre\.?js)\b/i, options: [
    o("GSAP ScrollTrigger + Lenis", "GSAP ScrollTrigger on Lenis, one ticker."),
    o("CSS scroll-driven, JS fallback", "CSS animation-timeline where supported, with a ScrollTrigger fallback behind @supports. No smooth-scroll library."),
    o("Motion for React", "Motion's useScroll and useTransform with native scrolling."),
  ] },
  { id: "scrub", group: "Motion", ask: "Pinning and scrub?", settled: /\bscrub\b|\bpin(?:ned|ning)?\b/i, options: [
    o("Sticky pins, scrub 0.6", "position: sticky for pins (no pin spacers), scrub 0.6."),
    o("Hard-linked, scrub true", "scrub: true, no smoothing. Motion maps 1:1 to scroll position."),
    o("Triggered, not scrubbed", "Timelines play once on enter. Nothing is tied to scroll position and nothing pins for longer than 100vh."),
  ] },
  { id: "easing", group: "Motion", ask: "Easing and duration scale?", settled: /\bcubic-?bezier|\bexpo|\bpower[1-4]|\bstiffness|\bdamping|\bease(?:-|\.)?(?:in|out)/i, options: [
    o("expo.out, 200/500/1100 ms", "Three durations (200, 500, 1100 ms) with cubic-bezier(0.16, 1, 0.3, 1), kept as tokens. No other values."),
    o("Springs", "Springs for anything the user touches (stiffness 260, damping 30), expo.out for the rest. Tokens for both."),
    o("Linear scrub, sharp UI", "Linear for scrubbed motion, 160 ms ease-out for interface. No springs."),
  ] },
  { id: "gl", group: "3D", ask: "3D approach?", when: /\b(?:3-?d|three|webgl|webgpu|r3f|shader\w*|glb|gltf|model|explo\w*)\b/i, settled: /\b(?:r3f|react three fiber|ogl|webgpu|tsl|image sequence|spline)\b/i, options: [
    o("React Three Fiber", "React Three Fiber with drei, one shared canvas using View for each scene, frameloop on demand."),
    o("Plain Three.js", "Plain Three.js behind small React hosts, manual disposal, one renderer where possible."),
    o("Pre-rendered frames", "An offline-rendered image sequence drawn to a 2D canvas: AVIF, two sizes, preloaded in order, under 6 MB on phones."),
  ] },
  { id: "assets3d", group: "3D", ask: "Model and lighting pipeline?", when: /\b(?:3-?d|three|webgl|webgpu|r3f|glb|gltf|model|explo\w*)\b/i, settled: /\b(?:draco|meshopt|ktx2|baked|hdri)\b/i, options: [
    o("Meshopt + KTX2, HDRI", "GLB through gltf-transform with meshopt and KTX2, one 1K HDRI, PBR materials, contact shadow only."),
    o("Baked lighting", "Lighting and AO baked to one 2K texture, unlit materials at run time, no real-time shadows."),
    o("Procedural geometry", "Geometry and materials in code. No model files."),
  ] },
  { id: "budget", group: "Performance", ask: "Performance budget?", settled: /\b(?:lcp|inp|cls|core web vitals|lighthouse|\d+ ?kb|\d+ ?fps)\b/i, options: [
    o("LCP 2.0 s, 170 KB first load", "LCP under 2.0 s and INP under 200 ms on a mid-range phone over 4G. 170 KB compressed JavaScript before the first scene; scenes load as they approach."),
    o("60 fps first, weight second", "Steady 60 fps on integrated graphics matters most. Up to 500 KB compressed JavaScript, first scene poster within 1.5 s."),
    o("Desktop showpiece", "Tuned for desktop GPUs. Phones get composed stills or video instead of live scenes."),
  ] },
  { id: "type", group: "Design system", ask: "Type system?", settled: /\b(?:clamp|type scale|modular scale|variable fonts?|fluid type)\b/i, options: [
    o("Fluid scale, one variable font", "One variable family, a fluid clamp() scale at ratio 1.333, optical size and weight axes used for hierarchy."),
    o("Display + text pair", "One display face at three sizes only, one text face at two. Self-hosted, subset, preloaded."),
    o("I have brand fonts", "The user has licensed fonts. Use the ones in public/from-you/ and match fallback metrics with size-adjust."),
  ] },
  { id: "tokens", group: "Design system", ask: "Styling and tokens?", settled: /\b(?:tailwind|css modules|vanilla.?extract|styled.?components|design tokens?|css (?:variables|custom properties)|oklch)\b/i, options: [
    o("Tailwind v4, @theme tokens", "Tailwind v4 with every colour, size, radius, duration and easing declared in @theme. No arbitrary values in markup."),
    o("CSS modules + custom properties", "CSS modules with one tokens file of custom properties in OKLCH. No utility framework."),
  ] },
  { id: "content", group: "Data", ask: "Where does content live?", settled: /\b(?:sanity|contentful|payload|strapi|mdx|cms|headless|shopify|supabase|postgres\w*)\b/i, options: [
    o("Typed file in the repo", "One typed content file. No CMS."),
    o("Headless CMS", "A headless CMS behind a typed adapter with local fixtures, so the site builds without credentials. Leave the vendor behind one interface."),
    o("Commerce backend", "Product data through a typed commerce adapter with local fixtures. No live checkout until the user supplies keys."),
  ] },
  { id: "fallback", group: "Quality", ask: "What do reduced-motion and weak devices get?", settled: /\bprefers-reduced-motion\b/i, options: [
    o("Composed stills", "A designed still per scene, natural scrolling, all content present."),
    o("Same scenes, cross-faded", "Scenes stay, transforms become 200 ms fades, WebGL renders one frame."),
  ] },
  { id: "tests", group: "Quality", ask: "What has to pass before it is done?", settled: /\b(?:playwright|vitest|e2e|visual regression|ci\/?cd)\b/i, options: [
    o("Playwright, axe, budgets", "Playwright journeys at 390 and 1440, axe with no serious issues, screenshot comparison at fixed scroll positions, and the performance budget, all in one command."),
    o("Smoke test only", "One Playwright run: no console errors, no failed requests, every link and form works, no horizontal scroll."),
  ] },
  { id: "deploy", group: "Delivery", ask: "Where does it ship?", settled: /\b(?:vercel|netlify|cloudflare|aws|docker|github pages|self-?host\w*)\b/i, options: [
    o("Cloudflare", "Cloudflare. Static assets with immutable caching."),
    o("Vercel", "Vercel. Static where possible, edge only where data requires it."),
    o("Portable static build", "A plain static folder that any host can serve."),
  ] },
];

/** "Crazy website for my startup" says how it should feel and nothing about what it is. */
const SAYS_NOTHING = /\b(?:pls|please|yo|bro|bhai|hey|chat|i|we|me|us|want|need|make|build|create|design|give|get|a|an|the|my|our|for|of|with|and|in|on|to|that|is|it|like|very|really|super|so|some|new|own|web ?sites?|sites?|web|landing|home|pages?|start-?ups?|company|business|brand|product|project|stealth|crazy|insane|wild|mind|blowing|boggling|bending|cool|awesome|amazing|best|premium|luxury|expensive|high|end|budget|modern|clean|minimal|dark|light|bold|beautiful|stunning|viral|3-?d|smooth|scroll\w*|parallax|motion|graphics?|animat\w+|effects?|transitions?|interactive|immersive|cinematic|gsap|three\.?js|lenis|webgl|react|next\.?js|vite|apple|style|feel|vibes?)\b|[^\p{L}]/giu;
export const isUnsaid = (text: string) => text.replace(SAYS_NOTHING, "") === "";
const WHAT: Question = { id: "what", group: "First", ask: "What is it? One line in your own words is best.", options: [
  o("Software or an app", "The subject is software. Its main screen, built for real and labelled Preview, is the largest thing on the page. The words are drafts until the real ones arrive."),
  o("Something you can hold", "The subject is a physical product. One plain, well-lit stand-in object leads the page until the real one replaces it. Its name and facts are marked as drafts."),
  o("A service or a place", "The subject is a service or a place. The page leads with the moment a customer gets what they came for. Its facts are marked as drafts."),
  o("Not public yet", "The company is not public. A teaser: the name, one unexplained moving image and an email field that says honestly when it is not connected. Nothing is invented."),
] };

/** The questions left to ask, in order. A guided person gets the ones from their kind of business. */
export function questionsFor(level: Level, text: string, business: { id: string; question: string; options: string[] }[] = []): Question[] {
  if (level === "guided") return business.slice(0, 3).map((b) => ({ id: b.id, group: "Your business", ask: b.question, options: b.options.map((x) => o(x, x)) }));
  return [...(isUnsaid(text) ? [WHAT] : []), ...(level === "taste" ? TASTE : CRAFT)].filter((q) => (!q.when || q.when.test(text)) && !q.settled?.test(text));
}

/** Answers as instructions for the builder. Unanswered questions become decisions it makes and states. */
export function answerLines(questions: Question[], answers: Answers): string[] {
  const L: string[] = [];
  const open: string[] = [];
  for (const q of questions) {
    const a = answers[q.id]?.trim();
    if (!a) { open.push(q.ask); continue; }
    const hit = q.options.find((x) => x.label === a);
    L.push(hit ? `- ${q.ask} **${hit.label}.**${hit.tell === hit.label ? "" : ` ${hit.tell}`}` : `- ${q.ask} In the user's words: "${asData(a, ANSWER_CHARS)}"`);
  }
  if (open.length) L.push(`- Not answered, so decide these and list what you chose in the final message: ${open.join(" ")}`);
  return L;
}

/* --------------------------------------------------------------- colours */

export interface Palette { id: string; name: string; colours: Colours; suits: RegExp }

export const NAMED_PALETTES: Palette[] = [
  { id: "market", name: "Market green", suits: /\b(?:grocer\w*|kirana|supermarket|vegetables?|fruits?|farm|organic|food|deliver\w*|dukaan|dukan)\b|किराना|মুদি/iu, colours: { bg: "#f8f8f3", ink: "#141a10", accent: "#1c7a37", second: "#e8a100" } },
  { id: "counter", name: "Counter blue", suits: /\b(?:shop|store|clinic|doctor|dentist|repair|cleaning|services?|school|tutor\w*|pharmacy|bank|law\w*|account\w*)\b/i, colours: { bg: "#ffffff", ink: "#0f1a24", accent: "#0b5cad", second: "#c8472b" } },
  { id: "ink-ember", name: "Ink and ember", suits: /\b(?:dark|night|moody|cinematic|crazy|music|audio|head ?phones?|gaming)\b/i, colours: { bg: "#0f1110", ink: "#f3efe4", accent: "#ff5a26", second: "#9fb0a8" } },
  { id: "bone-oxblood", name: "Bone and oxblood", suits: /\b(?:fashion|designer|couture|cloth\w*|luxur\w*|vogue|editorial|wine|leather)\b/i, colours: { bg: "#eee8dc", ink: "#1b1412", accent: "#8c1c22", second: "#6f6a4c" } },
  { id: "graphite-ice", name: "Graphite and ice", suits: /\b(?:tech|apple|head ?phones?|watch\w*|phones?|electronics|sleek|minimal\w*)\b/i, colours: { bg: "#e4e7ea", ink: "#14171a", accent: "#1f4fd8", second: "#5d6872" } },
  { id: "forest-saffron", name: "Forest and saffron", suits: /\b(?:tea|chai|food|spice\w*|organic|farm|earthy|warm|indian)\b/i, colours: { bg: "#0d2f29", ink: "#f5eedb", accent: "#ffb42e", second: "#86cdb0" } },
  { id: "acid-night", name: "Acid night", suits: /\b(?:crazy|insane|wild|bold|street\w*|sneakers?|energy|sport\w*|futuristic|neon)\b/i, colours: { bg: "#13152a", ink: "#f2f1ec", accent: "#dfff3d", second: "#8c97ff" } },
  { id: "plum-rose", name: "Plum and rose", suits: /\b(?:perfume|beauty|skin\w*|cosmetics?|jewel\w*|wedding|romantic|floral)\b/i, colours: { bg: "#2a1326", ink: "#f8ecee", accent: "#ff8fa8", second: "#c9a66b" } },
  { id: "cobalt-paper", name: "Paper and cobalt", suits: /\b(?:studio|architect\w*|portfolio|agency|clean|light|bright)\b/i, colours: { bg: "#f1f0ea", ink: "#101317", accent: "#1a43f0", second: "#d9552b" } },
  { id: "tomato-field", name: "Tomato field", suits: /\b(?:playful|kids?|toys?|snacks?|loud|fun|pop)\b/i, colours: { bg: "#ff7a5c", ink: "#1d0d08", accent: "#7a1020", second: "#fff6e6" } },
  { id: "sand-teal", name: "Sand and deep teal", suits: /\b(?:travel|hotel|resort|beach|spa|calm|wellness|serene)\b/i, colours: { bg: "#ead9bf", ink: "#0f2a2e", accent: "#0c6470", second: "#a94f2a" } },
];

/* --------------------------------------------------------------- references */

// Brands people name instead of pasting a link. Only used after "like", "jaisa" and similar.
const BRAND_SITES: Record<string, string> = {
  apple: "https://www.apple.com/", vogue: "https://www.vogue.com/", nike: "https://www.nike.com/", tesla: "https://www.tesla.com/", gucci: "https://www.gucci.com/",
  prada: "https://www.prada.com/", chanel: "https://www.chanel.com/", zara: "https://www.zara.com/", airbnb: "https://www.airbnb.com/", stripe: "https://stripe.com/",
  linear: "https://linear.app/", aesop: "https://www.aesop.com/", ssense: "https://www.ssense.com/", balenciaga: "https://www.balenciaga.com/", rolex: "https://www.rolex.com/",
  porsche: "https://www.porsche.com/", ferrari: "https://www.ferrari.com/", blinkit: "https://blinkit.com/", zepto: "https://www.zeptonow.com/", zomato: "https://www.zomato.com/", swiggy: "https://www.swiggy.com/",
};
const NAMES = Object.keys(BRAND_SITES).join("|");
const NAMED = [
  new RegExp(String.raw`\b(?:(?<!\b(?:would|i'd|we'd|not|nothing|isn't|don't) )like(?! to\b)|similar to|inspired by|same as|vibes? of|copy(?: of)?|level of)\b[^.?!\n]{0,30}?\b(${NAMES})\b`, "i"),
  new RegExp(String.raw`\b(${NAMES})(?:\.com)?[ -]+(?:jais[aei]|ki tarah|style|level|type|vibes?|feel|ish)\b`, "i"),
];

/** "Catalogue like Vogue" names a site without linking it. */
export function namedReference(text: string): { name: string; url: string } | null {
  for (const re of NAMED) {
    const hit = text.match(re)?.[1];
    if (hit) return { name: hit[0]!.toUpperCase() + hit.slice(1).toLowerCase(), url: BRAND_SITES[hit.toLowerCase()]! };
  }
  return null;
}
