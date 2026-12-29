// The showroom: real, moving components the app can play live, and the rules for choosing among them.
// Everything here moves. The same `props` feed the live preview and the generated project, so what the user
// approves on screen is what their coding agent starts from.
//
// React Bits is MIT + Commons Clause: fine inside an app or a site, not to be handed out as source. So the kit
// installs those from React Bits' own registry. Vanta comes from npm. The "intentos" scenes are ours and ship as source.

export type PieceSource = "react-bits" | "vanta" | "intentos";
export type PieceRole = "stage" | "type" | "scroll" | "close";
/** How the scene uses the palette: as given, light and dark swapped, or flooded with the accent. */
/** "night" is for pieces made of light: they always get the darker side of the palette as their ground. */
export type Scheme = "base" | "night";

export type TechId =
  | "smooth-scroll" | "scroll-scrub" | "exploded-3d" | "product-3d" | "camera-flythrough" | "parallax-depth"
  | "shader-surface" | "kinetic-type" | "pointer-physics" | "line-drawing" | "scene-handoff";

export interface Tech { id: TechId; name: string; plain: string; build: string }

/** What a vague word like "crazy" or "smooth" turns into, technically. */
export const TECHS: Record<TechId, Tech> = {
  "smooth-scroll": { id: "smooth-scroll", name: "Smooth scroll", plain: "The page glides with weight instead of jumping per wheel notch.", build: "Lenis driving GSAP ScrollTrigger on one ticker" },
  "scroll-scrub": { id: "scroll-scrub", name: "Scroll-scrubbed motion", plain: "Scrolling plays the scene forwards and back, so the visitor causes it.", build: "ScrollTrigger progress feeding each scene, pinned with position: sticky" },
  "exploded-3d": { id: "exploded-3d", name: "Exploded 3D product", plain: "The object turns, comes apart into its layers and closes again.", build: "Three.js model, parts offset along their own axes by scroll progress" },
  "product-3d": { id: "product-3d", name: "3D product film", plain: "A studio camera works round the real product: into it, close over it, through it.", build: "One GLB in a shared Three.js studio, with clipping planes, a moving camera and instanced tiles driven by scroll progress" },
  "camera-flythrough": { id: "camera-flythrough", name: "Camera fly-through", plain: "You travel through the words instead of past them.", build: "CSS 3D perspective with translateZ tied to scroll progress" },
  "parallax-depth": { id: "parallax-depth", name: "Parallax depth", plain: "Near things move faster than far things.", build: "Layers translated at different rates from one scroll value" },
  "shader-surface": { id: "shader-surface", name: "Shader surfaces", plain: "Liquid, light or metal drawn live and pushed around by the pointer.", build: "WebGL fragment shaders, paused off-screen" },
  "kinetic-type": { id: "kinetic-type", name: "Kinetic type", plain: "The words bend, inflate or pour, and react to being touched.", build: "Variable fonts, WebGL text and SplitText" },
  "pointer-physics": { id: "pointer-physics", name: "Pointer physics", plain: "Things have springs and mass when you touch them.", build: "Spring simulation on pointer position and velocity" },
  "line-drawing": { id: "line-drawing", name: "Line drawing", plain: "One line draws itself across the page as you go.", build: "SVG stroke-dashoffset tied to scroll progress" },
  "scene-handoff": { id: "scene-handoff", name: "Scene hand-offs", plain: "Each screen holds still, then dissolves into the next.", build: "Overlapping sticky sections, the arriving one revealed in place by a soft mask on scroll" },
};
export const TECH_IDS = Object.keys(TECHS) as TechId[];

export interface Colours { bg: string; ink: string; accent: string; second: string }

export type ObjectForm = "headphones" | "bottle" | "watch" | "device" | "can" | "speaker";
export const OBJECT_FORMS: ObjectForm[] = ["headphones", "bottle", "watch", "device", "can", "speaker"];

export interface PieceContext { font: string; word: string; action: string; line: string; form: ObjectForm; colours: Colours; /** Where the user's own GLB is served from. */ model?: string }

export interface Piece {
  id: string;
  /** The component name in code. */
  name: string;
  source: PieceSource;
  role: PieceRole;
  techs: TechId[];
  /** What the visitor sees and does. Shown to the user and to the model. */
  does: string;
  /** Subjects and moods it suits, for the rules picker. */
  suits: RegExp;
  /** Heavy pieces are skipped when the user asked for fast or cheap phones. */
  heavy?: boolean;
  /** How many screens of scrolling the scene lasts. */
  length: number;
  /** The scene shows its line as a headline over the piece. False when the piece draws words itself. */
  headline: boolean;
  scheme: Scheme;
  /** How the piece sits in its screen. Default "sc-fill". */
  box?: "sc-centre" | "sc-inset";
  props: (c: PieceContext) => Record<string, unknown>;
}

/** A size that fills the width whatever the word is. `per` is the share of the screen all letters take together. */
const fill = (text: string, per: number) => `min(${(per / Math.max(3, [...text].length)).toFixed(1)}vw, 52vh)`;
const deep = (h: string) => [1, 3, 5].reduce((n, i) => n * 256 + Math.round(parseInt(h.slice(i, i + 2), 16) * 0.42), 0);
const hexNumber = (h: string) => parseInt(h.slice(1), 16);

/** Some shaders need telling when the ground is light. */
const isLight = (h: string) => [0.2126, 0.7152, 0.0722].reduce((n, k, i) => n + parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) * k, 0) > 128;

/** The product scenes all take the same things: the user's own model when there is one, a stand-in when not. */
const product = (c: PieceContext) => ({ form: c.form, word: c.word, colours: c.colours, ...(c.model ? { model: c.model } : {}) });

export const PIECES: Piece[] = [
  {
    id: "exploded-object", name: "ExplodedObject", source: "intentos", role: "scroll", techs: ["exploded-3d", "scroll-scrub"], heavy: true, length: 3, headline: true, scheme: "base",
    does: "A real-time 3D product turns as you scroll, comes apart into its layers, then closes. Drag to spin it.",
    suits: /head ?phone|ear ?(?:phone|bud)|speaker|watch|bottle|perfume|drink|phone|gadget|device|product|shoe|sneaker|camera|3d|hardware|keyboard|car\b|bike/i,
    props: product,
  },
  {
    id: "cutaway", name: "Cutaway", source: "intentos", role: "scroll", techs: ["product-3d", "scroll-scrub"], heavy: true, length: 3, headline: true, scheme: "base",
    does: "A clean slice travels through the 3D product and shows what is inside, then it closes up. Drag to spin it.",
    suits: /inside|cut ?away|cross[- ]?section|layers?|engineer|how it works|mattress|shoes?\b|sneaker|speaker|battery|engine|machine|appliance|chocolate|filter|insulat/i,
    props: product,
  },
  {
    id: "close-up", name: "CloseUp", source: "intentos", role: "scroll", techs: ["product-3d", "scroll-scrub"], heavy: true, length: 3.4, headline: true, scheme: "base",
    does: "The camera glides close over the 3D product from one surface to the next while the light moves across it, then steps back.",
    suits: /material|texture|craft|handmade|leather|wood|jewel|watch|perfume|luxur|premium|furniture|chair|bag\b|skin ?care|detail|macro|close[- ]?up/i,
    props: product,
  },
  {
    id: "assemble", name: "Assemble", source: "intentos", role: "scroll", techs: ["product-3d", "scroll-scrub"], heavy: true, length: 3, headline: true, scheme: "base",
    does: "Thousands of small tiles drift in and settle into the shape of the 3D product, until it stands there whole.",
    suits: /assembl|build|3d print|launch|reveal|robot|ai\b|future|crazy|insane|mind ?(?:blow|bogg|bend)\w*|particles?|lego|toy|tech/i,
    props: product,
  },
  {
    id: "x-ray", name: "XRay", source: "intentos", role: "scroll", techs: ["product-3d", "scroll-scrub"], heavy: true, length: 3, headline: true, scheme: "base",
    does: "A line of light climbs the 3D product and turns it to glass, so the parts within show through, then sets it solid again.",
    suits: /x-?ray|scan|medical|health|sensor|smart|wearable|tech|device|gadget|headphone|ear ?bud|drone|camera|security|transparent/i,
    props: product,
  },
  {
    id: "shatter-reveal", name: "ShatterReveal", source: "intentos", role: "scroll", techs: ["kinetic-type", "scroll-scrub", "scene-handoff"], heavy: true, length: 3, headline: false, scheme: "base",
    does: "The screen is a sheet with the name on it. Scroll cracks it, and the pieces fall past you onto the next line.",
    suits: /explo|shatter|break|crack|smash|crazy|insane|launch|glass|ice\b|impact|sport|gym|action|bold/i,
    props: (c) => ({ word: c.word, line: c.line, colours: c.colours }),
  },
  {
    id: "double-take", name: "DoubleTake", source: "intentos", role: "scroll", techs: ["kinetic-type", "scroll-scrub"], heavy: true, length: 3, headline: false, scheme: "base",
    does: "A sculpture that reads as one word from the front and another from the side. Scroll wrings it from one to the other.",
    suits: /designer|fashion|art\b|architect|portfolio|studio|gallery|sculpt|sound|music|clever|twist|premium|editorial/i,
    props: (c) => ({ word: c.word, line: c.line, colours: c.colours }),
  },
  {
    id: "cylinder-type", name: "CylinderType", source: "intentos", role: "scroll", techs: ["camera-flythrough", "kinetic-type", "scroll-scrub"], heavy: true, length: 3, headline: false, scheme: "base",
    does: "A drum of solid lettering spins and tips over, and you fall through the middle of it to the line.",
    suits: /crazy|insane|music|festival|event|record|audio|film|spin\b|loud|bold|sneaker|street|launch/i,
    props: (c) => ({ word: c.word, line: c.line, colours: c.colours }),
  },
  {
    id: "liquid-lens", name: "LiquidLens", source: "intentos", role: "scroll", techs: ["shader-surface", "pointer-physics", "scroll-scrub"], heavy: true, length: 3, headline: false, scheme: "base",
    does: "A drop of liquid glass chases the pointer over the name and bends it, then floods the screen as you scroll.",
    suits: /perfume|skin|beauty|water|liquid|drink|glass|lens|optic|premium|luxur|sleek|apple|clean|minimal|interactive/i,
    props: (c) => ({ word: c.word, line: c.line, colours: c.colours }),
  },
  {
    id: "fly-through", name: "FlyThrough", source: "intentos", role: "scroll", techs: ["camera-flythrough", "scroll-scrub", "parallax-depth"], length: 3, headline: false, scheme: "base",
    does: "The camera flies through giant words hanging in space, one after another, as you scroll.",
    suits: /crazy|mind|insane|immersive|story|launch|film|music|game|event|festival|scroll|journey|space/i,
    props: (c) => ({ word: c.word, line: c.line, colours: c.colours }),
  },
  {
    id: "drawn-journey", name: "DrawnJourney", source: "intentos", role: "scroll", techs: ["line-drawing", "parallax-depth", "scroll-scrub"], length: 3, headline: false, scheme: "base",
    does: "The page travels sideways while one line draws itself across giant lettering, with layers moving at different depths.",
    suits: /craft|handmade|travel|route|tours?\b|maps?\b|architect|portfolio|studio|history|coffee|tea|restaurant|races?\b|run(?:ning|s)?\b|story|sound|waves?\b/i,
    props: (c) => ({ word: c.word, line: c.line, colours: c.colours }),
  },
  {
    id: "ferrofluid", name: "Ferrofluid", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics"], heavy: true, length: 1, headline: true, scheme: "night",
    does: "A glossy sea of magnetic fluid throws up spikes and chases the pointer like a magnet.",
    suits: /head ?phone|speaker|audio|sound|music|bass|tech\b|magnet|car\b|perfume|dark|luxury|crazy|insane/i,
    props: (c) => ({ colors: [c.colours.accent, c.colours.second, c.colours.ink], mouseInteraction: true, clickPulse: true, transparent: false, color: c.colours.bg }),
  },
  {
    id: "light-tunnel", name: "LightTunnel", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics"], heavy: true, length: 1, headline: true, scheme: "night",
    does: "Comets of light race down a fibre-optic tunnel you steer with the pointer.",
    suits: /speed|fast|races?\b|network|internet|ai\b|data|cloud|crypto|game|sound|music|future|cyber|neon/i,
    props: (c) => ({ cableColor: c.colours.second, pulseColor: c.colours.accent, tunnelColor: c.colours.bg, mouseInteraction: true, clickSurge: true }),
  },
  {
    id: "laser-flow", name: "LaserFlow", source: "react-bits", role: "stage", techs: ["shader-surface"], heavy: true, length: 1, headline: true, scheme: "night",
    does: "A beam of light falls down the screen and splashes where it lands.",
    suits: /launch|reveal|tech\b|product|device|phone|saas|startup|ai\b|laser|light|night/i,
    props: (c) => ({ color: c.colours.accent, surfaceLevel: 0.72, mouseInteraction: true }),
  },
  {
    id: "topography", name: "Topography", source: "react-bits", role: "stage", techs: ["shader-surface", "parallax-depth"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A landscape of glowing contour lines rises under the pointer.",
    suits: /mountain|trek|hike|travel|outdoor|maps?\b|land\b|farm|architect|bike|run(?:ning|s)?\b|sound|coffee|tea|nature|geo/i,
    props: (c) => ({ color: c.colours.accent, mouseInteraction: true, parallax: 0.6 }),
  },
  {
    id: "liquid-chrome", name: "LiquidChrome", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "Ribbons of molten metal swirl and ripple wherever you touch.",
    suits: /luxury|fashion|jewel|watch|car\b|metal|perfume|premium|expensive|barber|salon|head ?phone/i,
    props: (c) => ({ color: c.colours.second, interactive: true, rippleStrength: 1 }),
  },
  {
    id: "hyperspeed", name: "Hyperspeed", source: "react-bits", role: "stage", techs: ["shader-surface", "camera-flythrough"], heavy: true, length: 1, headline: true, scheme: "night",
    does: "A night highway of light trails that warps to hyperspeed when you press and hold.",
    suits: /races?\b|racing|car\b|driver|motor|bike|speed|delivery|logistics|game|night|f1/i,
    props: (c) => ({ background: c.colours.bg, roadColor: c.colours.bg, tailColors: [c.colours.accent, c.colours.second], headColors: [c.colours.ink, c.colours.second], poleColors: [c.colours.accent], interactive: true }),
  },
  {
    id: "vanta-birds", name: "VantaScene", source: "vanta", role: "stage", techs: ["pointer-physics", "parallax-depth"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A flock of hundreds wheels through 3D space and scatters from the pointer.",
    suits: /nature|bird|travel|kids|school|festival|community|ngo|charity|freedom|art\b/i,
    props: (c) => ({ effect: "birds", options: { backgroundColor: hexNumber(c.colours.bg), color1: hexNumber(c.colours.accent), color2: hexNumber(c.colours.second), quantity: 5, birdSize: 2 } }),
  },
  {
    id: "vanta-waves", name: "VantaScene", source: "vanta", role: "stage", techs: ["shader-surface", "parallax-depth"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A faceted 3D ocean rolls under a camera that follows the pointer.",
    suits: /sea\b|ocean|water|surf|boat|fish|swim|beach|calm|sound|waves?\b|hotel|resort/i,
    props: (c) => ({ effect: "waves", options: { color: deep(c.colours.second), waveHeight: 24, waveSpeed: 0.9, shininess: 60 } }),
  },
  {
    id: "metallic-paint", name: "MetallicPaint", source: "react-bits", role: "type", techs: ["kinetic-type", "shader-surface"], heavy: true, length: 1, headline: false, scheme: "base",
    does: "The name is poured in liquid chrome that keeps flowing and tilts with the pointer.",
    suits: /luxury|music|fashion|metal|car\b|watch|head ?phone|brand|agency|crazy|dark|premium/i,
    props: (c) => ({ text: c.word, fontFamily: c.font, fontWeight: 800, color: c.colours.ink, backgroundColor: c.colours.bg, scale: 0.8 }),
  },
  {
    id: "elastic-mesh", name: "ElasticMesh", source: "react-bits", role: "type", techs: ["kinetic-type", "pointer-physics"], heavy: true, length: 1, headline: false, scheme: "base",
    does: "The name is an inflated balloon you can press, poke and stretch.",
    suits: /kids|toy|candy|sweet|bakery|ice ?cream|fun\b|play(?:ful)?\b|game|ear ?bud|soft|sneaker|shoe|pop\b|crazy|snack|cake/i,
    props: (c) => ({ text: c.word, fontFamily: c.font, fontWeight: 800, color: c.colours.accent }),
  },
  {
    id: "warp-text", box: "sc-inset", name: "WarpText", source: "react-bits", role: "type", techs: ["kinetic-type", "pointer-physics"], heavy: true, length: 1, headline: false, scheme: "base",
    does: "The name bends and refracts around the pointer as if under water.",
    suits: /sound|audio|head ?phone|water|glass|music|studio|agency|portfolio|perfume|film|waves?\b/i,
    props: (c) => ({ text: c.word, color: c.colours.ink, fontFamily: c.font, fontWeight: 800, fontSize: fill(c.word, 150), ripple: true, clickRipple: true }),
  },
  {
    id: "text-pressure", box: "sc-inset", name: "TextPressure", source: "react-bits", role: "type", techs: ["kinetic-type", "pointer-physics"], length: 1, headline: false, scheme: "base",
    does: "Every letter swells and thins with how close the pointer is, like a pressure gauge.",
    suits: /./,
    props: (c) => ({ text: c.word, fontFamily: "Roboto Flex Variable", fontUrl: "", italic: false, textColor: c.colours.ink, pressureColor: c.colours.accent, idle: "wave" }),
  },
  {
    id: "split-flap", box: "sc-centre", name: "SplitFlapText", source: "react-bits", role: "type", techs: ["kinetic-type"], length: 1, headline: false, scheme: "base",
    does: "A mechanical departure board clacks through your words.",
    suits: /travel|train|flight|airport|event|festival|menu\b|cafe|restaurant|launch|time\b|schedule|tours?\b|delivery/i,
    props: (c) => ({ words: [c.word.toUpperCase(), c.action.toUpperCase()], tileColor: c.colours.ink, textColor: c.colours.bg, fontSize: fill(c.word.length > c.action.length ? c.word : c.action, 96), padTo: Math.max(c.word.length, c.action.length), loop: true }),
  },
  {
    id: "acid-squares", name: "AcidSquares", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics", "parallax-depth"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A floor of lit tiles heaves like cloth and sinks wherever the pointer presses.",
    suits: /tile|floor|architect|interior|keyboard|tech\b|game|club|dance|music|chocolate|city\b|studio|crazy|insane/i,
    props: (c) => ({ color: c.colours.bg, accentColor: c.colours.accent, secondaryColor: c.colours.second, waves: 1.4, speed: 0.9, lightMode: isLight(c.colours.bg) }),
  },
  {
    id: "ballpit", name: "Ballpit", source: "react-bits", role: "stage", techs: ["pointer-physics"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A hundred and sixty glossy balls fall upwards and pile on the ceiling. The pointer knocks them down.",
    suits: /kids|toy|candy|sweet|fun\b|play(?:ful)?\b|game|ball\b|sport|snack|fruit|juice|ice ?cream|party|crazy|pop\b/i,
    props: (c) => ({ colors: [c.colours.accent, c.colours.second, c.colours.ink], count: 160, minSize: 0.5, maxSize: 1.25, gravity: -0.5 }),
  },
  {
    id: "evil-eye", name: "EvilEye", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A burning eye fills the screen and its slit pupil follows the pointer.",
    suits: /horror|scary|halloween|game|film|movie|fire|flame|spicy|chilli|bbq|grill|tattoo|security|camera/i,
    props: (c) => ({ eyeColor: c.colours.accent, backgroundColor: c.colours.bg, pupilFollow: 1.6, scale: 0.9, lightMode: isLight(c.colours.bg) }),
  },
  {
    id: "paint-swirl", name: "Balatro", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "Thick glossy paint churns in a whirlpool and folds around the pointer.",
    suits: /paint|art\b|artist|ink\b|colou?r|design|studio|agency|casino|cards?\b|game|music|festival|nail|makeup|cosmetic|sauce|coffee|crazy|insane/i,
    props: (c) => ({ color1: c.colours.accent, color2: c.colours.second, color3: c.colours.bg, rotationSpeed: 0.6, lightMode: isLight(c.colours.bg) }),
  },
  {
    id: "heatwave", name: "Heatwave", source: "react-bits", role: "stage", techs: ["shader-surface"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "Grainy bands of heat pulse up the screen like a thermal camera and flare near the pointer.",
    suits: /sound|audio|speaker|head ?phone|music|radio|podcast|signal|heat|hot\b|summer|sun\b|sauna|coffee|bakery|oven|pizza|energy|waves?\b/i,
    props: (c) => ({ colors: [c.colours.second, c.colours.accent, c.colours.ink], backgroundColor: c.colours.bg, speed: 1.4 }),
  },
  {
    id: "mirror-tiles", name: "HoloMosaic", source: "react-bits", role: "stage", techs: ["shader-surface", "pointer-physics"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "A wall of small mirrors, each at its own angle, turns to face the pointer and throws the light about.",
    suits: /disco|club|dance|party|fashion|jewel|mirror|salon|glass|luxury|night|watch|car\b|metal|festival|event/i,
    props: (c) => ({ color: c.colours.bg, metalColor: c.colours.accent, saturation: 0, intensity: 1, tileSize: 1.3, speed: 1, intro: false, lightMode: isLight(c.colours.bg) }),
  },
  {
    id: "crt-warp", name: "CRTWarp", source: "react-bits", role: "stage", techs: ["shader-surface"], heavy: true, length: 1, headline: true, scheme: "base",
    does: "Huge pixel shapes crawl across an old tube screen and tear at the pointer.",
    suits: /retro|vintage|arcade|game|pixel|tv\b|video|film|8.?bit|synth|music|hack|code|computer|console|90s|80s/i,
    props: (c) => ({ color: c.colours.accent, backgroundColor: c.colours.bg, speed: 0.9, lightMode: isLight(c.colours.bg) }),
  },
  {
    id: "heat-type", name: "NeonLogo", source: "react-bits", role: "type", techs: ["kinetic-type", "pointer-physics", "shader-surface"], heavy: true, length: 1, headline: false, scheme: "base",
    does: "The name glows like a body on a thermal camera. Heat drifts through the letters and gathers under the pointer.",
    suits: /heat|hot\b|spicy|sport|gym|fitness|body|energy|music|club|street|sneaker|shoe|pizza|coffee|agency|pop\b|crazy/i,
    props: (c) => ({ text: c.word, fontFamily: c.font, fontWeight: 800, scale: 0.9, heat: 0.6, baseColor: c.colours.second, colors: [c.colours.second, c.colours.accent, c.colours.ink] }),
  },
  {
    id: "magnet", box: "sc-centre", name: "Magnet", source: "react-bits", role: "close", techs: ["pointer-physics"], length: 1, headline: true, scheme: "base",
    does: "The screen floods with colour and the one button that matters leans out to meet the pointer.",
    suits: /./,
    props: () => ({ padding: 160, magnetStrength: 2.4, tilt: 10 }),
  },
];

/** Our own scenes that draw with Three.js. Vanta brings its own copy. */
/** Scenes that show the product itself. They need one: the user's own model, or a stand-in that is the same kind of thing. */
export const PRODUCT_SCENES = ["exploded-object", "cutaway", "close-up", "assemble", "x-ray"];
const THREE_SCENES = new Set([...PRODUCT_SCENES, "shatter-reveal", "double-take", "cylinder-type", "liquid-lens"]);
/** Where a scene stands for people who ask for less motion: these three only read at their start. */
export const stillAt = (p: Piece) => (["fly-through", "shatter-reveal", "double-take"].includes(p.id) ? 0 : p.id === "assemble" ? 1 : 0.5);
export const usesThree = (p: Piece) => THREE_SCENES.has(p.id);
export const pieceById = (id: string): Piece | undefined => PIECES.find((p) => p.id === id);
export const SOURCE_NAMES: Record<PieceSource, string> = { "react-bits": "React Bits", vanta: "Vanta.js", intentos: "Intentos, on GSAP and Three.js" };
