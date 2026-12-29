/**
 * One page, one light. Every scene's colours come from the user's palette, worked out in OKLCH (a space where equal steps look
 * equal), so neighbours are shades of the same room and a hard-to-see colour gets lighter or darker, never a different colour.
 */
import type { Colours, Piece } from "./library";

type Lch = [number, number, number];
const cut = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const coded = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLch(hex: string): Lch {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Lch;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, k = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, k), Math.atan2(k, a)];
}
const rgb = ([L, C, h]: Lch): Lch => {
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
/** Colours a screen cannot show lose strength, not hue. */
export function fromLch([L, C, h]: Lch): string {
  L = cut(L);
  let c = C;
  for (let i = 0; i < 24 && rgb([L, c, h]).some((v) => v < -0.0005 || v > 1.0005); i++) c *= 0.92;
  return `#${rgb([L, c, h]).map((v) => Math.round(coded(cut(v)) * 255).toString(16).padStart(2, "0")).join("")}`;
}
const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Lch; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** The same colour, moved away from the ground until it reads. */
export function carry(hex: string, ground: string, floor: number): string {
  if (ratio(hex, ground) >= floor) return hex;
  const [L, C, h] = toLch(hex);
  const up = light(ground) < 0.18;
  for (let d = 0.02; d <= 1; d += 0.02) {
    const out = fromLch([cut(L + (up ? d : -d)), C, h]);
    if (ratio(out, ground) >= floor) return out;
  }
  return up ? "#ffffff" : "#000000";
}

/** `amount` of `b` in `a`, mixed the way the eye mixes. */
export function blend(a: string, b: string, amount: number): string {
  const [L1, C1, h1] = toLch(a), [L2, C2, h2] = toLch(b);
  const x = C1 * Math.cos(h1) * (1 - amount) + C2 * Math.cos(h2) * amount, y = C1 * Math.sin(h1) * (1 - amount) + C2 * Math.sin(h2) * amount;
  return fromLch([L1 * (1 - amount) + L2 * amount, Math.hypot(x, y), Math.atan2(y, x)]);
}

/** The palette after dark: the same room with the lights off, tinted by the strongest colour in it. */
function dusk(c: Colours): string {
  if (light(c.bg) < 0.05) return c.bg;
  if (light(c.ink) < 0.03 && toLch(c.ink)[1] > 0.025) return c.ink;
  const [, , h] = toLch(toLch(c.accent)[1] >= toLch(c.second)[1] ? c.accent : c.second);
  return fromLch([0.17, 0.035, h]);
}

const on = (ground: string, c: Colours): Colours => {
  const ink = [c.ink, c.bg].find((x) => ratio(x, ground) >= 7) ?? (light(ground) > 0.18 ? "#0b0b0c" : "#f7f7f5");
  return { bg: ground, ink, accent: carry(c.accent, ground, 3), second: carry(c.second, ground, 2) };
};

/**
 * The colours of each scene on a page, in order. The ground drifts from a breath of the second colour to a breath of the accent, goes
 * dark only for pieces made of light, and floods with the accent once, at the end.
 */
export function colourScript(c: Colours, pieces: Pick<Piece, "scheme" | "role">[]): Colours[] {
  const n = pieces.length;
  return pieces.map((p, i) => {
    if (p.role === "close") { const ink = ratio(c.accent, c.bg) >= ratio(c.accent, c.ink) ? c.bg : c.ink; return { bg: c.accent, ink, accent: carry(c.second, c.accent, 2), second: carry(c.bg, c.accent, 2) }; }
    const t = n > 1 ? i / (n - 1) : 0;
    const tint = (ground: string) => (i === 0 ? ground : blend(ground, blend(c.second, c.accent, t), light(ground) > 0.18 ? 0.05 + 0.07 * t : 0.04 + 0.06 * t));
    const ground = tint(p.scheme === "night" ? dusk(c) : c.bg);
    // A tint must never cost readability.
    const base = p.scheme === "night" ? dusk(c) : c.bg;
    return on([c.ink, c.bg].some((x) => ratio(x, ground) >= 7) ? ground : base, c);
  });
}

/** Keeps the dark scenes together, so the light goes down once and comes back once. The first, last and relative order stay. */
export function groupNight<T extends { id: string }>(picks: T[], isNight: (id: string) => boolean): T[] {
  const first = picks.findIndex((p) => isNight(p.id));
  if (first < 0) return picks;
  const night = picks.filter((p) => isNight(p.id)), rest = picks.filter((p) => !isNight(p.id));
  const at = picks.slice(0, first).length;
  return [...rest.slice(0, at), ...night, ...rest.slice(at)];
}
