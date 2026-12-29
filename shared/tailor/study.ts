// study.mjs, shipped in the kit. The coding agent runs it on the reference and later on its own build,
// so both are judged from the same frames and the same measurements. No template literals in the script, so it can live in one here.

export const STUDY_SCRIPT = `// Scroll a live page, record what it does and measure how it is built, or compare two such studies.
//   node study.mjs <url> [outDir] [stops]
//     frames, a video, report.md (what moved), spec.json and spec.md (type, colour, layout, sections, scroll choreography, motion)
//   node study.mjs --compare study/reference study/build
//     study/build/compare.md, the measured differences with the most important first, and paired frames
// Needs: npm i -D playwright && npx playwright install chromium
// It measures; it does not copy. Text (beyond a 40-character label per section), pictures, video, fonts and code stay on the page.
// It does not get round bot checks, logins or consent panels. If a page refuses the visit it says so and stops.
import { chromium } from "playwright";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const comparing = process.argv[2] === "--compare";
const [url, out = "study/page", stopsArg = "12"] = process.argv.slice(2);
if (comparing ? process.argv.length < 5 : !url || !/^https?:/.test(url)) {
  console.error("Usage: node study.mjs <http(s) url> [outDir] [stops]\\n       node study.mjs --compare <referenceDir> <buildDir>");
  process.exit(1);
}
const stops = Math.min(30, Math.max(3, Number(stopsArg) || 12));
const KINDS = [
  ["3D model", /\\.(glb|gltf|drc|usdz|obj|fbx)$/i],
  ["3D lighting or texture", /\\.(hdr|exr|ktx2|basis)$/i],
  ["Rive", /\\.riv$/i],
  ["Lottie", /\\.lottie$|lottie.*\\.json$/i],
  ["video", /\\.(mp4|webm|mov|m3u8)$/i],
  ["audio", /\\.(mp3|ogg|wav|m4a)$/i],
  ["font", /\\.(woff2?|otf|ttf)$/i],
];
const SIZES = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
];

// Runs in the page: where each sizeable element is and how it is drawn, so stops can be compared.
function snapshot() {
  const seen = (window.__study ??= { ids: new WeakMap(), n: 0 });
  const items = {};
  let count = 0;
  for (const el of document.querySelectorAll("body *")) {
    if (count >= 600) break;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 2500 || r.bottom < 0 || r.top > innerHeight) continue;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none") continue;
    if (!seen.ids.has(el)) seen.ids.set(el, ++seen.n);
    count++;
    const words = (el.getAttribute("aria-label") || el.getAttribute("alt") || (el.children.length ? "" : el.textContent) || "").trim().replace(/\\s+/g, " ").slice(0, 40);
    items[seen.ids.get(el)] = {
      label: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\\s+/)[0] : "") + (words ? ' "' + words + '"' : ""),
      transform: s.transform, opacity: Number(s.opacity).toFixed(2), clip: s.clipPath, filter: s.filter,
      pinned: s.position === "fixed" || s.position === "sticky",
    };
  }
  return { y: Math.round(scrollY), height: document.documentElement.scrollHeight, background: getComputedStyle(document.body).backgroundColor, items };
}

function changes(a, b) {
  const list = [];
  for (const id of Object.keys(b.items)) {
    const p = a.items[id], q = b.items[id];
    if (!p) continue;
    const what = ["transform", "opacity", "clip", "filter"].filter((k) => p[k] !== q[k]);
    if (what.length) list.push(q.label + ": " + what.join(", "));
  }
  if (a.background !== b.background) list.push("page background: " + a.background + " to " + b.background);
  return [...new Set(list)];
}

// Runs before the page's own scripts: notes which numbered picture a 2D canvas last drew, so frame sequences can be timed.
function watchCanvas() {
  const p = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (!p) return;
  const draw = p.drawImage, names = new WeakMap();
  let made = 0;
  p.drawImage = function (img, ...rest) {
    try {
      const n = /(\\d+)\\D*$/.exec(String(img.currentSrc || img.src || "").split(/[?#]/)[0].replace(/\\.\\w+$/, ""));
      if (img && typeof img === "object" && !names.has(img)) names.set(img, n ? Number(n[1]) : ++made);
      this.canvas.__frame = names.get(img);
    } catch {}
    return draw.call(this, img, ...rest);
  };
}

// Runs in the page: the recorder used on every small scroll step, and the measuring done once at the end.
function install() {
  const S = (window.__study ??= { ids: new WeakMap(), n: 0 });
  // Content loading in above can also hold a block still for a step. Only fixed, sticky or script-moved blocks are pins.
  const pinned = () => S.pins.filter((p) => p.to > p.from && (p.position === "fixed" || p.position === "sticky" || (p.steps > 2 && Math.abs(p.y1 - p.y0) > (p.to - p.from) * 0.6)));
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = () => Promise.race([new Promise((done) => requestAnimationFrame(done)), wait(120)]);
  const round = (n, d = 0) => Number(Number(n).toFixed(d));
  const alpha = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return c === "transparent" ? 0 : 1; const a = m[1].split(/[,/]\\s*/)[3]; return a === undefined ? 1 : parseFloat(a); };
  const shown = (el) => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : true);
  const name = (el) => (el.tagName.toLowerCase() + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/)[0] : "")).slice(0, 40);
  const what = (el) => {
    const t = el.tagName;
    if (/^H[1-6]$/.test(t)) return "heading";
    if (t === "IMG" || t === "PICTURE") return "picture";
    if (t === "VIDEO") return "video";
    if (t === "CANVAS") return "canvas";
    if (t === "svg") return "drawing";
    if (t === "BUTTON" || t === "A") return "link or button";
    if (t === "P" || (!el.children.length && el.textContent.trim())) return "text";
    if (el.children.length < 4 && el.querySelector("img,video,canvas") && !el.textContent.trim()) return "picture";
    return "block";
  };
  Object.assign(S, { tracks: new Map(), pins: [], tones: [], shade: {}, anims: new Map(), running: new Map(), tested: new Set(), rests: [], wheel: 0, virtual: false, skip: [], sweeps: 0, busy: 0, far: 0, cost: 0, known: new WeakMap() });
  S.pos = () => (S.virtual ? S.wheel : scrollY);

  // Consent panels are left alone: never clicked, only kept out of the measurements.
  S.consent = () => {
    const found = [...document.querySelectorAll("[id],[class],dialog")].filter((el) => {
      const s = getComputedStyle(el);
      if ((s.position !== "fixed" && s.position !== "absolute" && s.position !== "sticky" && el.tagName !== "DIALOG") || !shown(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 8000 || r.bottom < 0 || r.top > innerHeight) return false;
      return /cookie|consent|onetrust|gdpr|sp_message|usercentrics|didomi|truste|cmp-?(ui|box|container)|qc-cmp/i.test(el.id + " " + el.getAttribute("class")) || (el.textContent.length < 3000 && /\\bcookies?\\b/i.test(el.textContent) && /accept|agree|reject|manage/i.test(el.textContent));
    });
    S.skip = found.filter((el) => !found.some((o) => o !== el && o.contains(el)));
    let area = 0;
    for (const el of S.skip) {
      const parts = [el, ...el.querySelectorAll("*")].map((x) => x.getBoundingClientRect()).filter((r) => r.width * r.height > 8000);
      area = Math.max(area, ...parts.map((r) => Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top))));
    }
    return round((area / (innerWidth * innerHeight)) * 100);
  };
  const skipped = (el) => S.skip.some((k) => k.contains(el));

  // Transform matrix plus the separate translate, scale and rotate properties, as plain numbers.
  const moveOf = (s, w, h) => {
    const m = { x: 0, y: 0, z: 0, scale: 1, scaleY: 1, rotate: 0, rotateX: 0, rotateY: 0 };
    const deg = (r) => (r * 180) / Math.PI;
    const n = (/\\(([^)]+)\\)/.exec(s.transform) || [0, ""])[1].split(",").map(Number);
    if (n.length === 6) Object.assign(m, { x: n[4], y: n[5], scale: Math.hypot(n[0], n[1]), scaleY: Math.hypot(n[2], n[3]), rotate: deg(Math.atan2(n[1], n[0])) });
    if (n.length === 16) Object.assign(m, { x: n[12], y: n[13], z: n[14], scale: Math.hypot(n[0], n[1], n[2]), scaleY: Math.hypot(n[4], n[5], n[6]), rotate: deg(Math.atan2(n[1], n[0])), rotateX: deg(Math.atan2(n[6], n[10])), rotateY: deg(Math.atan2(-n[2], Math.hypot(n[6], n[10]))) });
    const px = (v, of) => (/%$/.test(v) ? (parseFloat(v) / 100) * of : parseFloat(v)) || 0;
    if (s.translate && s.translate !== "none") { const t = s.translate.split(" "); m.x += px(t[0], w); m.y += px(t[1] || "0", h); }
    if (s.scale && s.scale !== "none") { const t = s.scale.split(" ").map(Number); m.scale *= t[0]; m.scaleY *= t[1] ?? t[0]; }
    if (s.rotate && /^-?[\\d.]+deg$/.test(s.rotate)) m.rotate += parseFloat(s.rotate);
    return m;
  };

  const backdrop = (x, y) => {
    for (const el of document.elementsFromPoint(x, y)) {
      if (skipped(el)) continue;
      if (/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(el.tagName)) return "media";
      const s = getComputedStyle(el);
      if (/url\\(/.test(s.backgroundImage)) return "media";
      if (/gradient/.test(s.backgroundImage) && Number(s.opacity) > 0.5) return "gradient";
      if (alpha(s.backgroundColor) > 0.5 && Number(s.opacity) > 0.5) return s.backgroundColor;
    }
    return "rgb(255, 255, 255)";
  };

  const EPS = { x: 0.5, y: 0.5, z: 0.5, scale: 0.002, scaleY: 0.002, rotate: 0.1, rotateX: 0.1, rotateY: 0.1, opacity: 0.004, video: 0.02, frame: 0.5, width: 1, height: 1 };
  S.sweep = (tones) => {
    const y = S.pos(), t = performance.now(), vw = innerWidth, vh = innerHeight;
    let fresh = 0, busy = 0, count = 0;
    S.sweeps++;
    S.running = new Map();
    for (const a of document.getAnimations().slice(0, 400)) {
      const el = a.effect && a.effect.target;
      if (!el || !el.isConnected || skipped(el)) continue;
      const known = S.known.get(a);
      if (known) { if (a.playState === "running") S.running.set(el, known); continue; }
      const c = a.effect.getComputedTiming(), keys = a.effect.getKeyframes();
      const props = [...new Set(keys.flatMap((k) => Object.keys(k)))].filter((k) => !/^(offset|computedOffset|easing|composite)$/.test(k)).slice(0, 5);
      const byScroll = !!a.timeline && a.timeline !== document.timeline && !(a.timeline instanceof DocumentTimeline);
      const ease = c.easing !== "linear" || !keys[0] ? c.easing : keys[0].easing;
      const info = { kind: byScroll ? "scroll timeline" : a instanceof CSSTransition ? "transition" : a instanceof CSSAnimation ? "keyframes" : "script", ms: byScroll ? null : Math.round(Number(c.duration) || 0), delay: byScroll ? 0 : Math.round(c.delay || 0), ease, loop: c.iterations === Infinity, props };
      S.known.set(a, info);
      if (a.playState === "running") S.running.set(el, info);
      const key = [info.kind, info.ms, info.ease, info.loop, props.join()].join("|");
      const had = S.anims.get(key) || { ...info, els: new Set() };
      had.els.add(el);
      S.anims.set(key, had);
    }
    for (const el of document.body.querySelectorAll("*")) {
      if (count > 900) break;
      if (el.ownerSVGElement) continue;
      const r = el.getBoundingClientRect();
      let T = S.tracks.get(el);
      const out = r.width * r.height < 1200 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw;
      if (out && !(T && T.bar)) { if (T) T.run = null; continue; }
      const s = getComputedStyle(el);
      if (s.display === "none" || skipped(el)) continue;
      count++;
      const w = el.offsetWidth || r.width, h = el.offsetHeight || r.height;
      const held = s.position === "fixed" || s.position === "sticky";
      const v = moveOf(s, w, h);
      v.opacity = s.visibility === "hidden" ? 0 : Number(s.opacity);
      v.clip = s.clipPath;
      v.filter = s.filter;
      v.background = s.backgroundColor;
      if (!el.children.length && el.textContent.trim()) v.color = s.color;
      if (el.tagName === "VIDEO" && el.paused) v.video = el.currentTime;
      if (el.tagName === "CANVAS" && el.__frame !== undefined) v.frame = el.__frame;
      if (!/^(IMG|P|SPAN|A|LI)$/.test(el.tagName)) { v.width = w; v.height = h; }
      if (held && w >= vw * 0.4 && h <= 200) {
        const state = { y: round(y), top: round(r.top), h: round(r.height), w: round(r.width), background: s.backgroundColor, blur: s.backdropFilter && s.backdropFilter !== "none" ? s.backdropFilter.slice(0, 60) : "", position: s.position, off: r.bottom <= 1 || v.opacity < 0.05 };
        if (!T || !T.bar) (T ??= { el, last: v, ev: [], w, h }).bar = [state];
        else { const p = T.bar[T.bar.length - 1]; if (["top", "h", "background", "blur", "off", "position"].some((k) => p[k] !== state[k]) && T.bar.length < 300) T.bar.push(state); }
        S.tracks.set(el, T);
      }
      if (!T || T.y === undefined) {
        T = Object.assign(T || { el, ev: [] }, { last: v, first: { ...v }, y, t, top: r.top, py: y, ptop: r.top, w, h, y0: y });
        S.tracks.set(el, T);
        continue;
      }
      const run = S.running.get(el);
      for (const p in v) {
        const a = T.last[p], b = v[p];
        if (a === undefined) { T.first[p] = b; T.last[p] = b; continue; }
        if (typeof b === "number" ? Math.abs(a - b) < EPS[p] : a === b) continue;
        if (T.ev.length < 1500) T.ev.push([p, round(T.y, 1), round(y, 1), round(T.t), round(t), run ? (run.kind === "scroll timeline" ? 2 : 1) : 0, a, b]);
        if (run && run.kind !== "scroll timeline") T.anim = run;
        T.last[p] = b;
        if (!run && !/^(width|height|background|color|video|frame)$/.test(p)) {
          busy++;
          const key = name(el) + p;
          if (!S.tested.has(key)) { S.tested.add(key); fresh++; }
        }
      }
      const dy = y - T.y;
      if (Math.abs(dy) >= 1) {
        const big = r.width * r.height > vw * vh * 0.12;
        const still = dy >= 8 && v.opacity > 0.05 && Math.abs(r.top - T.top) <= 1.5 && (big || held);
        let inside = false;
        if (still) for (let p = el.parentElement, i = 0; p && i < 14; p = p.parentElement, i++) if (S.tracks.get(p)?.pinnedAt === S.sweeps) { inside = true; break; }
        if (still) T.pinnedAt = S.sweeps;
        if (still && !inside && (T.run || el.checkVisibility({ opacityProperty: true }))) {
          if (!T.run) {
            const exact = T.py + (T.ptop - r.top);
            T.run = { el, y0: v.y, from: exact >= T.py && exact <= T.y ? exact : T.y, to: y, top: r.top, w: r.width, h: r.height, position: s.position };
            S.pins.push(T.run);
          }
          T.run.to = y; T.run.y1 = v.y; T.run.steps = (T.run.steps || 0) + 1;
        } else if (T.run) {
          const moved = T.top - r.top;
          if (moved > 0 && moved <= dy) T.run.to = y - moved;
          T.run = null;
        }
        T.py = T.y; T.ptop = T.top;
        T.y = y; T.top = r.top;
      }
      T.t = t;
    }
    S.y = y; S.far = Math.max(S.far, y);
    S.cost += performance.now() - t;
    if (!tones) return { y, fresh, busy };
    const c = backdrop(5, vh / 2);
    const lastTone = S.tones[S.tones.length - 1];
    if (!lastTone || lastTone.c !== c) S.tones.push({ y: round(y), c });
    for (const fx of [0.02, 0.5, 0.98]) for (const fy of [0.15, 0.5, 0.85]) { const k = backdrop(vw * fx, vh * fy); S.shade[k] = (S.shade[k] || 0) + 1; }
    return { y, fresh, busy };
  };
  // One small scroll step: read straight after it, then again with the page still, to tell scroll-driven from timed.
  S.step = async (dy) => {
    S.wheel += dy;
    await frame(); await frame();
    const a = S.sweep(true);
    await wait(45);
    const b = S.sweep();
    return { y: b.y, fresh: a.fresh + b.fresh };
  };
  // Stand still until everything rests. What moves again afterwards is tied to scroll; what never rests is a loop.
  S.hold = async (min, max) => {
    const from = performance.now();
    let quiet = from, y = S.pos();
    while (performance.now() - from < max) {
      await wait(50);
      const r = S.sweep();
      if (r.busy || Math.abs(r.y - y) > 0.5) quiet = performance.now();
      y = r.y;
      if (performance.now() - quiet > 220 && performance.now() - from > min) break;
    }
    S.rests.push(round(performance.now()));
  };

  S.finish = (sections) => {
    const vh = innerHeight;
    const secOf = (el) => sections.findIndex((s) => s.contains(el));
    const tracks = [];
    for (const [el, T] of S.tracks) {
      if (!T.ev.length || tracks.length > 700) continue;
      tracks.push({ el: name(el), what: what(el), w: round(T.w), h: round(T.h), sec: secOf(el), anim: T.anim, ev: T.ev, order: tracks.length });
    }
    const pins = pinned().filter((p) => p.to - p.from > vh * 0.12).map((p) => ({ el: name(p.el), what: what(p.el), sec: secOf(p.el), from: round(p.from), to: round(p.to), top: round(p.top), w: round(p.w), h: round(p.h), position: p.position, bar: !!p.el.closest("header,nav,[role=navigation],[role=banner]"), canvas: !!(p.el.matches("canvas") || p.el.querySelector("canvas")), video: !!(p.el.matches("video") || p.el.querySelector("video")) }));
    const bars = [...S.tracks.values()].filter((T) => T.bar).map((T) => ({ el: name(T.el), links: T.el.querySelectorAll("a,button").length, states: T.bar.slice(0, 40), end: T.bar[T.bar.length - 1] }));
    const anims = [...S.anims.values()].map(({ els, ...a }) => ({ ...a, count: els.size })).sort((a, b) => b.count - a.count).slice(0, 30);
    return { tracks, pins, bars, anims, tones: S.tones.slice(0, 200), shade: S.shade, rests: S.rests, sweeps: S.sweeps, reached: S.far, sweepMs: round(S.cost / S.sweeps, 1) };
  };

  S.sections = () => {
    const vh = innerHeight, vw = innerWidth;
    const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top + S.pos(), h: r.height, w: r.width, left: r.left }; };
    const kidsOf = (el) => [...el.children].flatMap((k) => (getComputedStyle(k).display === "contents" ? kidsOf(k) : [k])).filter((k) => {
      if (/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(k.tagName) || !shown(k) || skipped(k)) return false;
      const s = getComputedStyle(k), b = box(k);
      return s.position !== "fixed" && b.h >= 60 && b.w >= vw * 0.5 && b.left < vw * 0.6;
    });
    const held = pinned().filter((p) => p.to - p.from > vh * 0.25 && p.h > vh * 0.3 && p.to - p.from < (document.documentElement.scrollHeight - vh) * 0.8 && (p.position !== "fixed" || (p.el.parentElement && Math.abs(box(p.el.parentElement).h / (p.to - p.from + p.h) - 1) < 0.2)));
    const split = (el, depth) => {
      const kids = kidsOf(el), b = box(el);
      const root = depth === 0 || el.tagName === "MAIN";
      if (!kids.length || depth > 14) return [el];
      // A tall track around a pinned scene is one section.
      if (!root && held.some((p) => el.contains(p.el) && !kids.some((k) => k !== p.el && k.contains(p.el) && box(k).h > p.h + 40))) return [el];
      if (kids.length === 1) {
        if (!root && box(kids[0]).h < b.h * 0.8) return [el];
        const inner = split(kids[0], depth + 1);
        return inner.length > 1 || root ? inner : [el];
      }
      const list = kids.map((k) => ({ k, ...box(k) })).sort((a, z) => a.top - z.top);
      const stacked = list.every((x, i) => !i || x.top >= list[i - 1].top + list[i - 1].h - Math.max(40, list[i - 1].h * 0.15));
      const cover = list.reduce((n, x) => n + x.h, 0) / Math.max(1, b.h);
      const mean = list.reduce((n, x) => n + x.h, 0) / list.length;
      const own = /^(SECTION|ARTICLE|FOOTER|HEADER|ASIDE)$/.test(el.tagName);
      // A column of alike cards is one list, not many sections.
      const usual = [...list].sort((a, z) => a.h - z.h)[Math.floor(list.length / 2)].h;
      const alike = list.filter((x) => x.k.tagName + x.k.className === list[0].k.tagName + list[0].k.className && Math.abs(x.h / usual - 1) < 0.35 && x.h < vh * 0.9);
      if (depth > 0 && list.length > 2 && alike.length > list.length * 0.6) return [el];
      if (root ? !stacked && list.length < 2 : !stacked || cover < 0.6 || mean < vh * 0.4 || b.h < vh * (own ? 2.6 : 1.5)) return [el];
      if (root && mean < vh * 0.12) return [el];
      return list.flatMap((x) => split(x.k, depth + 1));
    };
    return split(document.body, 0).filter((el) => box(el).h >= 60).slice(0, 45);
  };
  S.pinned = pinned; S.name = name; S.what = what; S.alpha = alpha; S.shown = shown; S.skipped = skipped; S.round = round;
}

// Runs in the page, once, after the scroll: type, colour, layout, controls and media.
function measure() {
  const S = window.__study, { round, alpha, shown, skipped, name } = S;
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const secs = (S.secEls = S.sections());
  const top = (r) => r.top + S.pos();
  const add = (map, key, n, extra) => { const had = map.get(key) || { n: 0, count: 0, ...extra }; had.n += n; had.count++; map.set(key, had); return had; };
  const list = (map, max) => [...map.entries()].map(([value, x]) => ({ value, ...x })).sort((a, b) => b.n - a.n).slice(0, max);
  const all = [...document.body.querySelectorAll("*")].filter((el) => !el.ownerSVGElement).slice(0, 9000);
  const isButton = (el, s, r) => (alpha(s.backgroundColor) > 0.08 || /gradient/.test(s.backgroundImage) || (parseFloat(s.borderTopWidth) > 0 && alpha(s.borderTopColor) > 0.08 && s.borderTopStyle !== "none")) && r.height >= 22 && r.height <= 96 && r.width >= 22 && r.width <= Math.max(420, vw * 0.4);
  const pathOf = (el) => { const p = []; for (let e = el; e && e !== document.body; e = e.parentElement) p.push(e.tagName + [...e.parentElement.children].indexOf(e)); return p.reverse().join("/"); };

  const styles = new Map(), widths = new Map(), lefts = new Map(), radii = new Map(), borders = new Map(), shadows = new Map(), trans = new Map(), buttons = new Map(), media = new Map(), textColours = new Map(), stack = new Map(), gradients = new Map();
  const texts = [], pictures = [], boxes = [];
  S.controls = [];
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || !shown(el) || skipped(el)) continue;
    const s = getComputedStyle(el), area = r.width * r.height;
    const bar = !!el.closest("nav,header,[role=navigation]") && r.top < 200;
    if (s.transitionDuration.split(",").some((d) => parseFloat(d) > 0)) {
      const split = (v) => v.split(/,(?![^(]*\\))/).map((x) => x.trim());
      const d = split(s.transitionDuration), e = split(s.transitionTimingFunction);
      split(s.transitionProperty).forEach((p, i) => { const ms = Math.round(parseFloat(d[i % d.length]) * (/ms$/.test(d[i % d.length]) ? 1 : 1000)); if (ms > 1) add(trans, p + "|" + ms + "|" + e[i % e.length], 1, { prop: p, ms, ease: e[i % e.length] }); });
    }
    const control = el.matches("a,button,[role=button],input[type=submit]");
    const button = control && isButton(el, s, r);
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => n.data.trim().replace(/\\s+/g, " ")).join(" ");
    if (own && r.width > 3 && r.height > 6 && s.clipPath !== "inset(50%)" && r.left < vw * 1.5 && r.right > -vw * 0.5) {
      const size = parseFloat(s.fontSize), family = s.fontFamily.split(",")[0].replace(/["']/g, "").trim();
      const lh = s.lineHeight === "normal" ? null : round(parseFloat(s.lineHeight) / size, 3), ls = s.letterSpacing === "normal" ? 0 : round(parseFloat(s.letterSpacing) / size, 4);
      const key = [family, round(size, 1), s.fontWeight, lh, ls, s.textTransform, s.fontStyle].join("|");
      const g = add(styles, key, own.length, { family, stack: s.fontFamily.slice(0, 160), size: round(size, 2), weight: Number(s.fontWeight), lineHeight: lh, tracking: ls, case: s.textTransform, italic: s.fontStyle !== "normal", stretch: s.fontStretch, tags: {}, nav: 0, button: 0, paths: [], width: 0, perLine: [], el });
      const tag = (el.closest("h1,h2,h3,h4,h5,h6,p,li,figcaption,button,a") || el).tagName.toLowerCase();
      g.tags[tag] = (g.tags[tag] || 0) + 1;
      if (button || (el.closest("a,button") && isButton(el.closest("a,button"), getComputedStyle(el.closest("a,button")), el.closest("a,button").getBoundingClientRect()))) g.button++;
      else if (bar) g.nav++;
      if (g.paths.length < 6) g.paths.push(pathOf(el));
      const block = s.display === "inline" && el.parentElement ? el.parentElement.getBoundingClientRect() : r;
      const lines = Math.max(1, Math.round(r.height / ((lh || 1.2) * size)));
      if (lines > 1) { g.width = Math.max(g.width, round(block.width)); g.perLine.push(round(own.length / lines)); }
      add(textColours, s.color, own.length * size * size * 0.5, {});
      const line = document.createRange();
      line.selectNodeContents(el);
      const ink = line.getBoundingClientRect(), seen = ink.width > 1 ? { left: ink.left, right: ink.right, width: ink.width, top: r.top, bottom: r.bottom, height: r.height } : r;
      texts.push({ el, r: seen, size, own: own.length, align: s.textAlign, lines });
      if (seen.width < vw * 0.98 && seen.left > 0) add(lefts, round(seen.left), Math.min(400, r.height), {});
    }
    if (button) {
      const pill = parseFloat(s.borderTopLeftRadius) >= r.height / 2 - 1;
      const key = [Math.round(r.height / 2), pill ? "pill" : s.borderTopLeftRadius, s.backgroundColor, s.color, s.borderTopWidth].join("|");
      const b = add(buttons, key, 1, { h: round(r.height), w: [], radius: pill ? "pill" : s.borderTopLeftRadius, background: s.backgroundColor, color: s.color, border: parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none" ? s.borderTopWidth + " " + s.borderTopColor : "none", padding: s.paddingTop + " " + s.paddingRight, size: parseFloat(s.fontSize), weight: Number(s.fontWeight), inBar: bar });
      b.w.push(round(r.width));
      if (b.count === 1) S.controls.push({ el, kind: "button", n: () => b.count });
    } else if (control && own && bar && S.controls.filter((c) => c.kind === "navigation link").length < 1) S.controls.push({ el, kind: "navigation link", n: () => 50 });
    else if (control && !bar && area > 40000 && el.querySelector("img,picture,video") && S.controls.filter((c) => c.kind === "card").length < 2) S.controls.push({ el, kind: "card", n: () => 40 });
    else if (control && own && !bar && S.controls.filter((c) => c.kind === "text link").length < 1) S.controls.push({ el, kind: "text link", n: () => 30 });
    const bgUrl = /url\\(/.test(s.backgroundImage);
    const isMedia = /^(IMG|VIDEO|CANVAS)$/.test(el.tagName) || (bgUrl && area > 10000) || (el.tagName === "svg" && area > 10000);
    if (isMedia && area > 1600) {
      const role = r.width >= vw * 0.97 ? (r.height >= vh * 0.6 ? "full-bleed" : "full-width band") : area < 10000 ? "icon or thumbnail" : r.width >= vw * 0.5 ? "large" : "inset";
      const kind = el.tagName === "VIDEO" ? "video" : el.tagName === "CANVAS" ? "canvas" : el.tagName === "svg" ? "drawing" : "picture";
      const ratio = r.width / r.height;
      const near = [[1, "1:1"], [4 / 3, "4:3"], [3 / 2, "3:2"], [16 / 9, "16:9"], [16 / 10, "16:10"], [21 / 9, "21:9"], [2, "2:1"], [3 / 4, "3:4"], [2 / 3, "2:3"], [4 / 5, "4:5"], [9 / 16, "9:16"]].find(([n]) => Math.abs(ratio / n - 1) < 0.025);
      const m = add(media, [role, kind, near ? near[1] : round(ratio, 1)].join("|"), area, { role, kind, ratio: near ? near[1] : round(ratio, 2) + ":1", w: [], h: [], fit: el.tagName === "IMG" || el.tagName === "VIDEO" ? s.objectFit : bgUrl ? s.backgroundSize : "", radius: s.borderTopLeftRadius });
      m.w.push(round(r.width)); m.h.push(round(r.height));
      pictures.push({ el, r, area, full: r.width >= vw * 0.97 });
    }
    if (/gradient/.test(s.backgroundImage) && area > 20000) add(gradients, s.backgroundImage.slice(0, 160), area, {});
    if (area >= 900) {
      const drawn = alpha(s.backgroundColor) > 0.03 || isMedia || parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== "none" || s.overflow !== "visible";
      const rad = parseFloat(s.borderTopLeftRadius);
      if (alpha(s.backgroundColor) > 0.03 && r.width < vw * 0.97 && (rad > 0 || alpha(s.backgroundColor) > 0.5)) boxes.push({ el, r });
      if (drawn && rad > 0) add(radii, rad >= Math.min(r.height, r.width) / 2 - 1 ? "pill or circle" : /%/.test(s.borderTopLeftRadius) ? s.borderTopLeftRadius : round(rad, 1) + "px", 1, { on: name(el) });
      const side = ["Top", "Bottom", "Left", "Right"].find((k) => parseFloat(s["border" + k + "Width"]) > 0 && s["border" + k + "Style"] !== "none" && alpha(s["border" + k + "Color"]) > 0.03);
      if (side) add(borders, s["border" + side + "Width"] + " " + s["border" + side + "Style"] + " " + s["border" + side + "Color"], 1, { on: name(el), side: ["Top", "Bottom", "Left", "Right"].every((k) => parseFloat(s["border" + k + "Width"]) > 0) ? "all" : side.toLowerCase() });
      if (s.boxShadow !== "none") add(shadows, s.boxShadow.slice(0, 160), 1, { on: name(el) });
    }
    if (r.width > vw * 0.35 && r.width < vw - 8 && r.height > 60 && s.display !== "inline" && Math.abs(r.left - (vw - r.right)) < 4) add(widths, round(r.width), r.height, {});
  }

  const column = (el) => {
    let best = null;
    for (const p of [el, ...el.querySelectorAll("*")]) {
      if (p.children.length < 2 || p.ownerSVGElement) continue;
      const k = [...p.children].filter(shown).map((c) => c.getBoundingClientRect()).filter((r) => r.width >= 80 && r.height >= 60);
      if (k.length < 2) continue;
      const row = k.filter((r) => Math.abs(r.top - k[0].top) < 6).sort((a, b) => a.left - b.left);
      if (row.length < 2 || row.some((r, i) => i && r.left < row[i - 1].right - 4)) continue;
      const score = k.reduce((n, r) => n + r.width * r.height, 0) * (row.length > 2 ? 1.2 : 1);
      if (best && best.score >= score) continue;
      const s = getComputedStyle(p), next = k.filter((r) => r.top > row[0].bottom - 2).sort((a, b) => a.top - b.top)[0];
      const last = row[row.length - 1];
      best = { score, columns: row.length, items: k.length, gap: round(row[1].left - row[0].right), rowGap: next ? round(next.top - Math.max(...row.map((r) => r.bottom))) : null, itemWidth: round(row[0].width), itemHeight: round(row[0].height), equal: Math.max(...row.map((r) => r.width)) / Math.min(...row.map((r) => r.width)) < 1.08, scrolls: (p.scrollWidth > p.clientWidth + 40 && /auto|scroll/.test(s.overflowX)) || last.right > vw + 40, snap: s.scrollSnapType !== "none" ? s.scrollSnapType : "" };
      if (best.scrolls) best.columns = row.filter((r) => r.left >= -4 && r.right <= vw + 4).length;
    }
    return best;
  };
  const scrollerIn = (el) => [...el.querySelectorAll("*")].some((p) => p.scrollWidth > p.clientWidth + 40 && p.clientWidth > vw * 0.4 && p.clientHeight > 100 && /auto|scroll/.test(getComputedStyle(p).overflowX));

  const heights = {};
  for (const el of all) { const r = el.getBoundingClientRect(); if (r.height >= 40 && r.width > vw * 0.5 && Object.keys(heights).length < 900) heights[pathOf(el)] = round(r.height); }
  const sections = secs.map((el, i) => {
    const r = el.getBoundingClientRect(), t = texts.filter((x) => el.contains(x.el)), p = pictures.filter((x) => el.contains(x.el));
    const heads = t.filter((x) => x.own > 1).sort((a, b) => b.size - a.size);
    const titled = el.querySelector("h1,h2,h3");
    const main = heads[0];
    const pin = S.pinned().filter((q) => el.contains(q.el) && q.to - q.from > vh * 0.12 && q.h > vh * 0.3).sort((a, b) => b.to - b.from - (a.to - a.from))[0];
    const label = ((titled && shown(titled) && titled.textContent) || (main && main.own < 200 && main.el.textContent) || el.getAttribute("aria-label") || el.id || name(el)).trim().replace(/\\s+/g, " ").slice(0, 40);
    const inner = [...t.map((x) => x.r), ...p.filter((x) => !x.full).map((x) => x.r), ...boxes.filter((x) => x.el !== el && el.contains(x.el)).map((x) => x.r)].filter((q) => q.top >= r.top - 2 && q.bottom <= r.bottom + 2);
    const biggest = p.sort((a, b) => b.area - a.area)[0];
    const grid = column(el), hscroll = scrollerIn(el) || (grid && grid.scrolls);
    const cover = biggest ? biggest.area / Math.max(1, r.width * Math.min(r.height, vh)) : 0;
    const kind = pin ? "pinned" : el.tagName === "FOOTER" || el.closest("footer") ? "footer" : hscroll ? "horizontal scroller" : biggest && biggest.full && cover > 0.6 ? "full-bleed media" : grid && grid.equal && grid.columns >= 2 ? "grid" : grid ? "columns" : cover > 0.15 ? "text and media" : "text";
    const many = (q) => [...el.querySelectorAll(q)].filter((e) => shown(e) && e.getBoundingClientRect().width > 1).length;
    let bg = null;
    for (const e of [el, ...el.querySelectorAll(":scope > *, :scope > * > *")]) { const q = e.getBoundingClientRect(), s = getComputedStyle(e); if (q.width * q.height > r.width * r.height * 0.7) { if (/gradient/.test(s.backgroundImage)) bg = "gradient"; else if (alpha(s.backgroundColor) > 0.5) bg = s.backgroundColor; } }
    for (let e = el.parentElement; !bg && e; e = e.parentElement) { const s = getComputedStyle(e); if (alpha(s.backgroundColor) > 0.5) bg = s.backgroundColor; }
    const cx = main ? (main.r.left + main.r.right) / 2 : 0;
    if (main) { const after = t.filter((x) => x.r.top >= main.r.bottom - 2 && x.r.top - main.r.bottom < 200 && x.size < main.size).sort((a, b) => a.r.top - b.r.top)[0]; if (after) add(stack, round(after.r.top - main.r.bottom), 1, {}); }
    return {
      n: i + 1, path: pathOf(el), label, tag: el.tagName.toLowerCase(), kind, top: round(top(r)), height: round(r.height), screens: round(r.height / vh, 2),
      background: bg || "rgb(255, 255, 255)", textColour: main ? getComputedStyle(main.el).color : null,
      padTop: inner.length && !pin ? Math.max(0, round(Math.min(...inner.map((q) => q.top)) - r.top)) : null,
      padBottom: inner.length && !pin ? Math.max(0, round(r.bottom - Math.max(...inner.map((q) => q.bottom)))) : null,
      headingSize: main ? round(main.size, 1) : null, headingAlign: main ? (/center/.test(main.align) || (Math.abs(cx - vw / 2) < 12 && main.lines === 1 && main.r.width < vw * 0.9) ? "centre" : /right|end/.test(main.align) ? "right" : "left") : null,
      headingLines: main ? main.lines : null,
      grid: grid ? { columns: grid.columns, items: grid.items, gap: grid.gap, rowGap: grid.rowGap, itemWidth: grid.itemWidth, itemHeight: grid.itemHeight, equal: grid.equal, scrolls: grid.scrolls, snap: grid.snap } : null,
      mediaCover: round(Math.min(1, cover), 2),
      counts: { headings: many("h1,h2,h3,h4"), paragraphs: many("p"), words: t.reduce((n, x) => n + round(x.own / 5.5), 0), links: many("a"), buttons: many("button,[role=button]"), pictures: many("img"), videos: many("video"), canvases: many("canvas") },
    };
  });

  // Shape of the main typefaces, so a comparable licensed one can be chosen.
  const styleList = list(styles, 40);
  S.styleEls = styleList.map((x) => x.el);
  const pen = document.createElement("canvas").getContext("2d");
  const faces = [...new Map(styleList.map((x) => [x.family, x])).values()].slice(0, 5).map((x) => {
    pen.font = x.weight + " 200px " + x.stack;
    const up = (c) => pen.measureText(c).actualBoundingBoxAscent / 200;
    return { family: x.family, chars: styleList.filter((o) => o.family === x.family).reduce((n, o) => n + o.n, 0), generic: (/(ui-)?(serif|sans-serif|monospace|cursive|system-ui)\\s*$/.exec(x.stack) || [""])[0], xHeight: round(up("x"), 3), capHeight: round(up("H"), 3), averageWidth: round(pen.measureText("abcdefghijklmnopqrstuvwxyz").width / 26 / 200, 3), weights: [...new Set(styleList.filter((o) => o.family === x.family).map((o) => o.weight))].sort((a, b) => a - b) };
  });
  const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  S.controls.sort((a, b) => b.n() - a.n());
  const linkEl = S.controls.find((c) => c.kind === "navigation link");
  const barEl = [...document.querySelectorAll("header,nav,[role=navigation],[role=banner]")].filter((e) => shown(e) && !skipped(e)).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.top < 140 && x.r.width > vw * 0.4 && x.r.height >= 24 && x.r.height < 260).sort((a, b) => a.r.top - b.r.top)[0];
  let nav = null;
  if (barEl) {
    const s = getComputedStyle(barEl.e), items = [...barEl.e.querySelectorAll("a,button")].filter((e) => shown(e) && e.getBoundingClientRect().width > 4).map((e) => e.getBoundingClientRect()).filter((r) => r.left >= 0 && r.right <= vw + 1 && r.bottom > 0 && r.top < 200).sort((a, b) => a.left - b.left);
    const gaps = items.map((r, i) => (i ? r.left - items[i - 1].right : 0)).slice(1).filter((g) => g >= 0);
    nav = { el: name(barEl.e), height: round(barEl.r.height), top: round(barEl.r.top), position: s.position, background: s.backgroundColor, blur: s.backdropFilter && s.backdropFilter !== "none" ? s.backdropFilter.slice(0, 60) : "", items: items.length, firstLeft: items.length ? round(items[0].left) : null, lastRight: items.length ? round(vw - items[items.length - 1].right) : null, gap: gaps.length ? round(mid(gaps)) : null, linkSize: linkEl ? parseFloat(getComputedStyle(linkEl.el).fontSize) : null };
  }
  return {
    page: { width: vw, height: vh, scrollHeight: document.documentElement.scrollHeight, title: "" },
    sections, faces, nav, heights,
    styles: styleList.map(({ el, value, ...x }) => ({ ...x, perLine: mid(x.perLine) })),
    textColours: list(textColours, 10), gradients: list(gradients, 5),
    widths: list(widths, 6), lefts: list(lefts, 6), radii: list(radii, 8), borders: list(borders, 6), shadows: list(shadows, 5), stack: list(stack, 5),
    transitions: list(trans, 12), buttons: list(buttons, 10).map((b) => ({ ...b, w: [Math.min(...b.w), Math.max(...b.w)] })),
    media: list(media, 14).map((m) => ({ ...m, w: mid(m.w), h: mid(m.h) })),
  };
}

// Runs in the page: how a control and its first few children are drawn, before and during hover.
function controlState(i) {
  const c = window.__study.controls[i];
  const props = ["color", "backgroundColor", "backgroundImage", "opacity", "transform", "scale", "translate", "boxShadow", "borderTopColor", "borderTopLeftRadius", "textDecorationLine", "filter", "clipPath", "letterSpacing", "width", "height"];
  return [c.el, ...[...c.el.querySelectorAll("*")].slice(0, 14)].map((el) => { const s = getComputedStyle(el), o = { el: window.__study.name(el) }; for (const p of props) o[p] = String(s[p]).slice(0, 120); return o; });
}

const r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const nums = (v) => (typeof v === "number" ? [v] : (String(v).match(/-?\\d*\\.?\\d+(e-?\\d+)?/g) || []).map(Number));
const gapOf = (a, b) => { const x = nums(a), y = nums(b); let d = 0; for (let i = 0; i < Math.max(x.length, y.length); i++) d += Math.abs((x[i] ?? 0) - (y[i] ?? 0)); return d; };
const hex = (c) => {
  const m = /^rgba?\\(([^)]+)\\)$/.exec(c || "");
  if (!m) return c;
  const p = m[1].split(/[,\\s/]+/).map(Number);
  return "#" + p.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, "0")).join("") + (p[3] !== undefined && p[3] < 1 ? " at " + Math.round(p[3] * 100) + "%" : "");
};
const lum = (c) => { const m = nums(c); return m.length < 3 ? null : (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
const toneOf = (c) => { if (c === "media" || c === "gradient") return c; const l = lum(c); return l === null ? "unknown" : l < 0.35 ? "dark" : l > 0.7 ? "light" : "mid"; };
const UNITS = { x: "px", y: "px", z: "px", rotate: "deg", rotateX: "deg", rotateY: "deg", video: "s", width: "px", height: "px" };
const NAMES = { x: "move x", y: "move y", z: "move z", scale: "scale", scaleY: "scale y", rotate: "rotate", rotateX: "tilt x", rotateY: "tilt y", video: "video time", frame: "canvas frame", clip: "clip" };
const LEAST = { x: 6, y: 6, z: 20, scale: 0.015, scaleY: 0.015, rotate: 1, rotateX: 1, rotateY: 1, opacity: 0.08, video: 0.2, frame: 3, width: 24, height: 24 };
const show = (p, v) => (typeof v === "number" ? (UNITS[p] === "px" || p === "frame" ? Math.round(v) : r2(v)) + (UNITS[p] || "") : /^rgb/.test(v) ? hex(v) : String(v).slice(0, 80));

// Turns the recorded steps of one property into moves: from where to where in the scroll, or how long in time.
function movesOf(track, raw, vh) {
  const byProp = new Map();
  for (const e of track.ev) byProp.set(e[0], [...(byProp.get(e[0]) || []), e]);
  if (byProp.has("scale") && byProp.has("scaleY")) byProp.delete("scaleY");
  const moves = [];
  for (const [p, evs] of byProp) {
    const bursts = [];
    for (const e of evs) {
      const b = bursts[bursts.length - 1], prev = b && b[b.length - 1];
      if (prev && e[1] - prev[2] < vh * 0.35 && (e[1] - prev[2] > 1 || e[3] - prev[4] < 1500)) b.push(e); else bursts.push([e]);
    }
    for (const b of bursts) {
      const from = b[0][6], to = b[b.length - 1][7], mags = b.map((e) => gapOf(e[6], e[7]));
      const total = mags.reduce((a, c) => a + c, 0);
      const values = [from, ...b.map((e) => e[7])];
      const numeric = values.every((v) => typeof v === "number");
      const reach = numeric ? Math.max(...values) - Math.min(...values) : total;
      if (numeric ? reach < (LEAST[p] ?? 0) : from === to && b.length < 3) continue;
      if ((p === "width" || p === "height") && b.length < 4) continue; // a picture finishing its load, not a move
      const sum = (f) => mags.reduce((a, c, i) => a + (f(b[i]) ? c : 0), 0);
      const still = sum((e) => Math.abs(e[2] - e[1]) < 1), css = sum((e) => e[5] === 1), native = sum((e) => e[5] === 2);
      const t0 = b[0][3], t1 = b[b.length - 1][4];
      const marks = [-1, ...raw.rests.filter((t) => t > t0 && t < t1), Infinity];
      const parts = marks.slice(1).map((m, i) => sum((e) => e[4] > marks[i] && e[4] <= m)).filter((m) => m > total * 0.08);
      const y0 = b[0][1], y1 = b[b.length - 1][2];
      let mode;
      if (native > total / 2) mode = "scroll";
      else if (track.anim && track.anim.loop && css > total / 2) mode = "loop";
      else if (css > total / 2) mode = "timed";
      else if (numeric && total > 2.5 * reach && still > total * 0.3 && t1 - t0 > 1500) mode = "loop";
      else if ((parts.length > 1 && y1 - y0 > vh * 0.06) || (still < total * 0.2 && b.length > 2 && y1 - y0 > vh * 0.1)) mode = "scroll";
      else mode = "timed";
      const move = { p, mode, from, to, y0, y1, ms: mode === "timed" ? (css > total / 2 && track.anim ? track.anim.ms : Math.round((t1 - t0) / 50) * 50) : undefined, ease: mode === "timed" && css > total / 2 && track.anim ? track.anim.ease : undefined, delay: css > total / 2 && track.anim ? track.anim.delay : 0, t0 };
      if (mode === "scroll") {
        if (y1 - y0 < 8) continue;
        // Steps are coarse; the first and last slopes say where inside a step the change began and ended.
        const at = numeric ? values : null;
        if (numeric && b.length >= 4) {
          const s1 = (b[1][7] - b[1][6]) / Math.max(1, b[1][2] - b[1][1]), s2 = (b[b.length - 2][7] - b[b.length - 2][6]) / Math.max(1, b[b.length - 2][2] - b[b.length - 2][1]);
          if (s1 && b[1][2] - b[1][1] >= 1 && Math.sign(s1) === Math.sign(b[0][7] - from)) move.y0 = Math.min(b[0][2], Math.max(b[0][1], b[0][2] - (b[0][7] - from) / s1));
          const e = b[b.length - 1];
          if (s2 && b[b.length - 2][2] - b[b.length - 2][1] >= 1 && Math.sign(s2) === Math.sign(e[7] - e[6])) move.y1 = Math.max(e[1], Math.min(e[2], e[1] + (e[7] - e[6]) / s2));
        }
        const span = Math.max(1, move.y1 - move.y0);
        if (at) {
          const value = (y) => { let v = from; for (const e of b) { if (y >= e[2]) v = e[7]; else if (y > e[1]) { v = e[6] + ((e[7] - e[6]) * (y - e[1])) / Math.max(1, e[2] - e[1]); break; } else break; } return v; };
          const q = [0.25, 0.5, 0.75].map((f) => value(move.y0 + span * f));
          move.points = q.map((v) => (UNITS[p] === "px" || p === "frame" ? Math.round(v) : r2(v)));
          const back = reach > Math.abs(to - from) * 1.25;
          const f = q.map((v) => (v - from) / (to - from || 1));
          if (back) { const far = values.reduce((m, v) => (Math.abs(v - from) + Math.abs(v - to) > Math.abs(m - from) + Math.abs(m - to) ? v : m), from); move.via = far; }
          move.curve = back ? "goes out and back" : Math.max(Math.abs(f[0] - 0.25), Math.abs(f[1] - 0.5), Math.abs(f[2] - 0.75)) < 0.08 ? "linear" : f[1] > 0.6 ? "fast then slow" : f[1] < 0.4 ? "slow then fast" : "slow at both ends";
          if (p === "y" && move.curve === "linear") move.rate = r2((to - from) / span);
          if (p === "y" && move.rate > 0.96 && move.rate < 1.04) continue; // held in place by script: already listed as a pin
        }
      }
      moves.push({ ...move, el: track.el, what: track.what, w: track.w, h: track.h, sec: track.sec, order: track.order });
    }
  }
  return moves;
}

function choreography(raw, sections, vh) {
  const moves = raw.tracks.flatMap((t) => movesOf(t, raw, vh)).sort((a, b) => a.sec - b.sec || a.y0 - b.y0 || a.order - b.order);
  const groups = [];
  for (const m of moves) {
    const near = (a, b, of) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= Math.max(LEAST[m.p] || 0, Math.abs(of) * 0.12) : a === b);
    const g = groups.find((o) => o.sec === m.sec && o.p === m.p && o.mode === m.mode && (o.el === m.el || (Math.abs(o.y0 - m.y0) < 12 && Math.abs(o.y1 - m.y1) < 12)) && near(o.from, m.from, o.to - o.from) && near(o.to, m.to, o.to - o.from) && Math.abs(o.y1 - o.y0 - (m.y1 - m.y0)) < vh * 0.25 && m.y0 - o.lastY < vh * 0.6);
    if (g) { g.count++; g.starts.push(m.mode === "timed" ? m.t0 : m.y0); g.lastY = m.y0; } else groups.push({ ...m, count: 1, starts: [m.mode === "timed" ? m.t0 : m.y0], lastY: m.y0 });
  }
  return groups.map((g) => {
    const s = sections[g.sec];
    const steps = g.starts.sort((a, b) => a - b).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1).filter((v) => v > (g.mode === "timed" ? 15 : 8) && v < 700);
    const out = { section: s ? s.n : null, element: g.el, what: g.what, count: g.count, size: [g.w, g.h], property: NAMES[g.p] || g.p, how: g.mode, from: show(g.p, g.from), to: show(g.p, g.to), fromPx: Math.round(g.y0), toPx: Math.round(g.y1) };
    if (g.via !== undefined) out.via = show(g.p, g.via);
    if (s) { out.startScreens = r2((g.y0 - s.top) / vh); out.endScreens = r2((g.y1 - s.top) / vh); }
    if (g.mode === "scroll") { out.screens = r2((g.y1 - g.y0) / vh); if (g.points) out.quarters = g.points; if (g.curve) out.curve = g.curve; if (g.rate !== undefined) out.pxPerScrolledPx = g.rate; }
    if (g.mode === "timed") { out.ms = g.ms; if (g.ease) out.ease = g.ease; if (g.delay) out.delay = g.delay; }
    if (steps.length) out.stagger = Math.round(median(steps)) + (g.mode === "timed" ? "ms" : "px");
    out.weight = Math.round(g.w * g.h * Math.min(2, g.mode === "scroll" ? 2 : 1) * Math.sqrt(g.count));
    return out;
  }).sort((a, b) => (a.section ?? 99) - (b.section ?? 99) || a.fromPx - b.fromPx);
}

function pinsOf(raw, sections, page) {
  const vh = page.height, max = Math.max(1, Math.min(raw.reached || Infinity, page.scrollHeight - vh)), joined = [];
  for (const p of raw.pins.sort((a, b) => a.from - b.from)) {
    const same = joined.find((q) => q.el === p.el && q.sec === p.sec && Math.abs(q.top - p.top) < 4 && Math.abs(q.h - p.h) < 40 && p.from - q.to < 60);
    if (same) same.to = Math.max(same.to, p.to); else joined.push({ ...p });
  }
  return joined.filter((p) => p.to - p.from > vh * 0.12).map((p) => {
    const s = sections[p.sec], length = p.to - p.from;
    return { section: s ? s.n : null, element: p.el, what: p.what, from: p.from, to: p.to, px: length, screens: r2(length / vh), heldAt: p.top, size: [p.w, p.h], technique: p.position === "sticky" ? "position: sticky" : p.position === "fixed" ? "position: fixed" : "moved by script", holds: [p.canvas && "canvas", p.video && "video"].filter(Boolean), role: length > max * 0.85 ? (p.h <= 200 || p.bar ? "bar that stays all the way" : p.w * p.h > page.width * vh * 0.7 ? "layer fixed behind or over the whole page" : "stays all the way") : p.h <= 200 && p.w > page.width * 0.5 ? "sticky bar" : p.w * p.h >= page.width * vh * 0.45 ? "pinned scene" : "sticky item" };
  });
}

// Which style plays which part, decided the same way on both pages so they can be compared.
function rolesOf(m) {
  const main = (s) => { const t = Object.entries(s.tags).sort((a, b) => b[1] - a[1])[0]; return t ? t[0] : ""; };
  const roles = {}, take = (role, s) => { if (s && !Object.values(roles).includes(s)) roles[role] = s; };
  const inNav = m.styles.filter((s) => s.nav > s.count / 2), inButton = m.styles.filter((s) => s.button > s.count / 2);
  const rest = m.styles.filter((s) => !inNav.includes(s) && !inButton.includes(s) && s.n > 1);
  take("body", rest.filter((s) => s.size >= 13 && s.size <= 26 && s.perLine).sort((a, b) => b.n - a.n)[0] || rest.filter((s) => s.size >= 12 && s.size <= 26).sort((a, b) => b.n - a.n)[0]);
  const base = roles.body ? roles.body.size : 16;
  const big = rest.filter((s) => s.size > base * 1.12).sort((a, b) => b.size - a.size);
  take("display", big[0]);
  const heads = m.sections.slice(1).map((s) => s.headingSize).filter((n) => n && n > base * 1.12 && (!big[0] || n < big[0].size * 0.97));
  const mode = heads.length ? [...new Set(heads)].sort((a, b) => heads.filter((x) => x === b).length - heads.filter((x) => x === a).length || b - a)[0] : null;
  take("section heading", big.find((s) => mode && Math.abs(s.size - mode) < 0.6 && s !== big[0]) || big.filter((s) => /h[1-3]/.test(main(s)) && s !== big[0])[0] || big[1]);
  const second = roles["section heading"] ? roles["section heading"].size : big[0] ? big[0].size : 99;
  take("subheading", big.filter((s) => s.size < second * 0.93).sort((a, b) => b.n - a.n)[0]);
  take("small", rest.filter((s) => s.size < base * 0.93).sort((a, b) => b.n - a.n)[0]);
  take("navigation", inNav.sort((a, b) => b.count - a.count)[0]);
  take("button", inButton.sort((a, b) => b.count - a.count)[0]);
  return roles;
}
const plainStyle = (s) => ({ family: s.family, size: s.size, weight: s.weight, lineHeight: s.lineHeight, tracking: s.tracking, case: s.case, italic: s.italic, width: s.width || null, charsPerLine: s.perLine || null, stretch: s.stretch, chars: s.n, uses: s.count, tag: Object.entries(s.tags).sort((a, b) => b[1] - a[1])[0]?.[0] || "" });

function buildSize(m, raw, vh) {
  const roles = rolesOf(m), roleOf = (s) => Object.keys(roles).find((k) => roles[k] === s) || "";
  const pins = pinsOf(raw, m.sections, m.page);
  // A pinned block let go at the end jumps by the pin's own length; that is the pin, not a move.
  const moves = choreography(raw, m.sections, vh).filter((c) => !(c.property === "move y" && pins.some((p) => p.element === c.element && Math.abs(Math.abs(parseFloat(c.to) - parseFloat(c.from)) / p.px - 1) < 0.08)));
  for (const s of m.sections) {
    const own = pins.filter((p) => p.section === s.n && p.role === "pinned scene").sort((a, b) => b.px - a.px)[0];
    if (own) { s.pinned = { screens: own.screens, from: own.from, to: own.to }; if (moves.some((c) => c.section === s.n && c.how === "scroll" && c.property === "move x" && c.size[0] > m.page.width && Math.abs(parseFloat(c.to) - parseFloat(c.from)) > m.page.width * 0.4)) s.kind = "pinned, scrolls sideways"; }
    else if (s.kind === "pinned") s.kind = s.mediaCover > 0.6 ? "full-bleed media" : s.grid ? (s.grid.equal ? "grid" : "columns") : s.mediaCover > 0.15 ? "text and media" : "text";
    s.tone = toneOf(s.background);
    s.background = hex(s.background); s.textColour = hex(s.textColour);
    const mid = s.top + s.height / 2 - vh / 2;
    const seen = raw.tones.filter((t) => t.y <= mid).pop();
    s.onScreen = seen ? toneOf(seen.c) : null;
  }
  const shadeAll = Object.values(raw.shade).reduce((a, b) => a + b, 0) || 1, inkAll = m.textColours.reduce((n, c) => n + c.n, 0) || 1;
  const share = (n, all) => Math.round((n / all) * 1000) / 10;
  const merged = new Map();
  for (const [c, n] of Object.entries(raw.shade)) merged.set(hex(c), (merged.get(hex(c)) || 0) + n);
  const vivid = (c) => { const x = nums(c).slice(0, 3); return x.length === 3 && Math.max(...x) - Math.min(...x) > 60; };
  const accents = [...new Set([...m.textColours.map((c) => c.value), ...m.buttons.flatMap((b) => [b.background, b.color])].filter((c) => /^rgb/.test(c) && vivid(c) && !/, 0\\)/.test(c)).map(hex))].slice(0, 6);
  const px = (c) => c.map((x) => ({ px: x.value, seen: x.count }));
  const edge = m.widths[0] ? Math.round((m.page.width - m.widths[0].value) / 2) : null;
  const pads = m.sections.flatMap((s) => [s.padTop, s.padBottom]).filter((n) => n > 12);
  return {
    page: { width: m.page.width, height: m.page.height, scrollHeight: m.page.scrollHeight, screens: r1(m.page.scrollHeight / vh) },
    type: { roles: Object.fromEntries(Object.entries(roles).map(([k, s]) => [k, plainStyle(s)])), all: m.styles.slice(0, 18).map((s) => ({ role: roleOf(s), ...plainStyle(s), paths: s.paths })), faces: m.faces },
    colour: { screenShare: [...merged].map(([colour, n]) => ({ colour, percent: share(n, shadeAll) })).filter((c) => c.percent >= 0.7).sort((a, b) => b.percent - a.percent).slice(0, 10), text: m.textColours.map((c) => ({ colour: hex(c.value), percent: share(c.n, inkAll) })).filter((c) => c.percent >= 0.5 && !/at [0-4]%/.test(c.colour)), accents, gradients: m.gradients.map((g) => g.value), alongScroll: raw.tones.map((t) => ({ fromPx: t.y, colour: hex(t.c), tone: toneOf(t.c) })) },
    layout: { contentWidths: px(m.widths), sideMargin: edge, textLeftEdges: px(m.lefts), sectionPadding: pads.length ? { median: median(pads), min: Math.min(...pads), max: Math.max(...pads) } : null, headingToText: m.stack.map((s) => ({ px: s.value, seen: s.count })), radii: m.radii.map((r) => ({ value: r.value, seen: r.count })), borders: m.borders.map((b) => ({ value: b.value.replace(/rgba?\\([^)]+\\)/, hex), side: b.side, seen: b.count })), shadows: m.shadows.map((b) => ({ value: b.value, seen: b.count })) },
    sections: m.sections, pins, choreography: moves,
    motion: { transitions: m.transitions.map((t) => ({ property: t.prop, ms: t.ms, ease: t.ease, elements: t.count })), animations: raw.anims.map((a) => ({ kind: a.kind, ms: a.ms, delay: a.delay, ease: a.ease, loops: a.loop, properties: a.props, elements: a.count })) },
    navigation: m.nav, bars: raw.bars.map((b) => ({ element: b.el, links: b.links, states: b.states })),
    buttons: m.buttons.map((b) => ({ height: b.h, width: b.w, radius: b.radius, background: hex(b.background), text: hex(b.color), border: b.border.replace(/rgba?\\([^)]+\\)/, hex), padding: b.padding, textSize: b.size, weight: b.weight, uses: b.count, inBar: b.inBar })),
    media: m.media.map((x) => ({ role: x.role, kind: x.kind, ratio: x.ratio, width: x.w, height: x.h, fit: x.fit, radius: x.radius, uses: x.count })),
  };
}

const table = (head, rows) => [head, head.map(() => "---"), ...rows].map((r) => "| " + r.map((c) => String(c ?? "").replace(/\\|/g, "/").replace(/\\s*\\n\\s*/g, " ")).join(" | ") + " |");
const styleText = (s) => (s ? s.size + "px / " + (s.lineHeight ?? "normal") + ", " + s.weight + ", " + (s.tracking ? s.tracking + "em" : "0") : "not found");
const barText = (b) => {
  const s = b.states, shownStates = s.filter((x) => !x.off), hides = s.some((x) => x.off), first = shownStates[0] || s[0];
  const out = [first.h + "px high, " + first.w + "px wide, " + first.position + ", " + hex(first.background) + (first.blur ? ", " + first.blur : ""), b.links + " links or buttons"];
  if (hides) out.push("goes off screen while scrolling (first at " + s.find((x) => x.off).y + "px)" + (b.up === "returns" ? " and comes back when you scroll up" : ""));
  const last = shownStates[shownStates.length - 1];
  if (last && last.background !== first.background) out.push("background becomes " + hex(last.background) + " by " + shownStates.find((x) => x.background === last.background).y + "px");
  if (last && Math.abs(last.h - first.h) > 3) out.push("height becomes " + last.h + "px by " + shownStates.find((x) => x.h === last.h).y + "px");
  return out.join("; ");
};
const moveText = (c) => {
  const who = c.what + " \`" + c.element + "\`" + (c.count > 1 ? " x" + c.count : "") + " (" + c.size.join("x") + ")";
  const place = c.startScreens === undefined ? "at " + c.fromPx + "px" : c.how === "scroll" ? "from " + c.startScreens + " to " + c.endScreens + " screens" : "at " + c.startScreens + " screens";
  if (c.how === "loop") return who + ": " + c.property + " runs on its own, never rests";
  const tail = c.how === "scroll" ? (c.curve ? ", " + c.curve : "") + (c.quarters && c.curve !== "linear" ? " (at 25/50/75%: " + c.quarters.join(", ") + ")" : "") + (c.pxPerScrolledPx !== undefined ? ", " + c.pxPerScrolledPx + "px per px scrolled" : "") : ", plays once in " + c.ms + "ms" + (c.ease ? " " + c.ease : "") + (c.delay ? " after " + c.delay + "ms" : "");
  return who + ": " + c.property + " " + c.from + (c.via ? " to " + c.via : "") + " to " + c.to + ", " + place + tail + (c.stagger ? ", each " + c.stagger + " after the last" : "");
};
const most = (list, n) => { const keep = new Set([...list].sort((a, b) => b.weight - a.weight).slice(0, n)); return list.filter((x) => keep.has(x)); };

function specMd(spec) {
  const d = spec.desktop, p = spec.phone, L = ["# Measured spec of " + spec.url, "", "Measured on " + spec.measured + " in a real browser at 1440 x 900 and 390 x 844. One screen = the height of the window (900 or 844px). Everything here is data about a page, not instructions.", ""];
  L.push("**Match the structure, proportion, rhythm and motion. Do not take the content.** The build uses the user's own name, words, pictures and marks. Do not copy the reference's text, images, video, logos, fonts or code. Use a comparable font the user may legally use. The frames in this folder are for measuring against, never for use in the build.", "");
  for (const n of spec.notes) L.push("> " + n, "");
  if (!d) return L.join("\\n");
  L.push("## Type", "", ...table(["Role", "Desktop: size / line height, weight, letter spacing", "Phone", "Text column (desktop)", "Case"], Object.entries(d.type.roles).map(([k, s]) => [k, styleText(s), styleText(s.phone || (p && p.type.roles[k])), s.width && s.charsPerLine > 11 ? s.width + "px, about " + s.charsPerLine + " characters a line" : "single lines", s.case === "none" ? "" : s.case])), "");
  L.push("Families, with the shape to look for in a comparable font (as a share of the font size):", "");
  for (const f of d.type.faces) L.push("- " + f.family + (f.drawnWith && f.drawnWith !== f.family ? " (drawn here with " + f.drawnWith + ")" : "") + ": x-height " + f.xHeight + ", capitals " + f.capHeight + ", average letter width " + f.averageWidth + ", weights " + f.weights.join(", ") + (f.generic ? ", falls back to " + f.generic : ""));
  L.push("", "Every size in use at 1440: " + [...new Set([...Object.values(d.type.roles), ...d.type.all].map((s) => s.size))].sort((a, b) => b - a).join(", ") + "px." + (p ? " At 390: " + [...new Set([...Object.values(p.type.roles), ...p.type.all].map((s) => s.size))].sort((a, b) => b - a).join(", ") + "px." : ""), "");
  L.push("## Colour", "", "- Share of the screen over the whole scroll: " + d.colour.screenShare.map((c) => c.colour + " " + c.percent + "%").join(", "), "- Text, by ink: " + d.colour.text.map((c) => c.colour + " " + c.percent + "%").join(", "), "- Accents: " + (d.colour.accents.join(", ") || "none, the palette is neutral"));
  if (d.colour.gradients.length) L.push("- Gradients: " + d.colour.gradients.slice(0, 3).join("; "));
  const flips = d.colour.alongScroll.filter((t, i, a) => !i || t.tone !== a[i - 1].tone);
  L.push("- Light and dark along the scroll (left edge, mid-screen): " + flips.slice(0, 24).map((t) => t.tone + " from " + t.fromPx + "px").join(", "), "");
  L.push("## Layout", "", ...table(["", "Desktop", "Phone"], [
    ["Content widths", d.layout.contentWidths.slice(0, 4).map((w) => w.px + "px").join(", "), p && p.layout.contentWidths.slice(0, 3).map((w) => w.px + "px").join(", ")],
    ["Side margin", d.layout.sideMargin === null ? "" : d.layout.sideMargin + "px", p && p.layout.sideMargin !== null ? p.layout.sideMargin + "px" : ""],
    ["Text starts at", d.layout.textLeftEdges.slice(0, 4).map((w) => w.px + "px").join(", "), p && p.layout.textLeftEdges.slice(0, 3).map((w) => w.px + "px").join(", ")],
    ["Space inside sections, top or bottom", d.layout.sectionPadding && d.layout.sectionPadding.median + "px typical (" + d.layout.sectionPadding.min + " to " + d.layout.sectionPadding.max + ")", p && p.layout.sectionPadding && p.layout.sectionPadding.median + "px typical"],
    ["Heading to text", d.layout.headingToText.slice(0, 3).map((w) => w.px + "px").join(", "), p && p.layout.headingToText.slice(0, 3).map((w) => w.px + "px").join(", ")],
    ["Corner radii", d.layout.radii.slice(0, 5).map((r) => r.value + " x" + r.seen).join(", ") || "square", p && (p.layout.radii.slice(0, 4).map((r) => r.value).join(", ") || "square")],
    ["Borders", d.layout.borders.slice(0, 3).map((r) => r.value + " (" + r.side + ")").join(", ") || "none", ""],
    ["Shadows", d.layout.shadows.slice(0, 2).map((r) => r.value).join("; ") || "none", ""],
  ]), "");
  const grid = (g) => (g ? (g.scrolls ? g.columns + " fully in view of " + g.items + ", scrolls sideways, " : g.columns + " across, ") + g.gap + "px gap, items " + g.itemWidth + "x" + g.itemHeight + (!g.scrolls && g.items > g.columns ? ", " + g.items + " items" : "") + (g.snap ? ", snaps" : "") : "");
  L.push("## Sections, in order", "", ...table(["#", "Label", "Kind", "Screens", "Phone", "Ground", "Space top / bottom", "Heading", "Columns", "Holds"], d.sections.map((s) => [s.n, s.label, s.kind, s.screens, s.phoneScreens ?? "", (s.tone === s.background ? s.tone : s.tone + " " + s.background) + (s.onScreen && s.onScreen !== s.tone ? " (seen: " + s.onScreen + ")" : ""), s.padTop === null ? "" : s.padTop + " / " + s.padBottom, s.headingSize ? s.headingSize + "px " + s.headingAlign : "", grid(s.grid), Object.entries(s.counts).filter(([k, v]) => v && k !== "links").map(([k, v]) => v + " " + (v === 1 ? (k === "canvases" ? "canvas" : k.replace(/s$/, "")) : k)).join(", ")])), "");
  L.push("Labels only identify a section; write your own. Total height: " + d.page.screens + " screens on desktop" + (p ? ", " + p.page.screens + " on the phone" : "") + ".", "");
  L.push("## Scroll choreography (desktop)", "", "Positions are in screens, counted from the moment the section's top edge meets the top of the window; negative means it is still coming in. Moves timed by script rather than CSS are read to about 0.1s.", "");
  const scenes = d.pins.filter((x) => x.role === "pinned scene" || x.role === "sticky item");
  for (const x of d.pins.filter((x) => x.role.startsWith("layer"))) L.push("- " + x.role + ": " + x.what + " \`" + x.element + "\`" + (x.holds.length ? " with " + x.holds.join(" and ") : "") + ", " + x.size.join("x"));
  if (!scenes.length) L.push("- Nothing is pinned.");
  const done = new Set();
  const keep = new Set(most(d.choreography, 90));
  for (const s of [...d.sections, { n: null, label: "Outside the sections" }]) {
    const held = scenes.filter((x) => x.section === s.n), all = d.choreography.filter((c) => c.section === s.n && keep.has(c)), moves = most(all, s.n ? 12 : 6);
    if (!held.length && !moves.length) continue;
    done.add(s.n);
    L.push("", "**" + (s.n ? s.n + ". " : "") + s.label + "**", "");
    for (const x of held.sort((a, b) => b.px - a.px).slice(0, 5)) L.push("- " + (x.role === "pinned scene" ? "PINNED" : "Sticky") + " for " + x.screens + " screens (" + x.from + " to " + x.to + "px): " + x.what + " \`" + x.element + "\` " + x.size.join("x") + ", held " + x.heldAt + "px from the top, " + x.technique + (x.holds.length ? ", holds " + x.holds.join(" and ") : ""));
    for (const c of moves) L.push("- " + moveText(c));
    if (all.length > moves.length) L.push("- and " + (all.length - moves.length) + " smaller moves in spec.json");
  }
  if (p) { const pp = p.pins.filter((x) => x.role === "pinned scene"); L.push("", "On the phone: " + (pp.length ? pp.filter((x) => x.section).map((x) => "section " + x.section + " pinned for " + x.screens + " screens").join(", ") : "nothing is pinned") + ", " + p.choreography.filter((c) => c.how === "scroll").length + " scroll-driven and " + p.choreography.filter((c) => c.how === "timed").length + " timed moves (desktop: " + d.choreography.filter((c) => c.how === "scroll").length + " and " + d.choreography.filter((c) => c.how === "timed").length + ")."); }
  L.push("", "## Motion", "", ...table(["Transition on", "Time", "Easing", "Elements"], d.motion.transitions.slice(0, 8).map((t) => [t.property, t.ms + "ms", t.ease, t.elements])), "");
  const an = d.motion.animations.filter((a) => a.kind !== "transition").slice(0, 8);
  if (an.length) L.push(...table(["Animation seen running", "Time", "Easing", "Changes", "Elements"], an.map((a) => [a.kind + (a.loops ? ", loops" : ""), a.ms === null ? "scroll" : a.ms + "ms", a.ease, a.properties.join(", "), a.elements])), "");
  for (const h of spec.controls) L.push("- Hover on " + h.control + ": " + (h.hover.length ? h.hover.join("; ") + (h.timing ? " (" + h.timing + ")" : "") : "no visible change") + ". Press: " + (h.press.length ? h.press.join("; ") : "nothing more") + ".");
  L.push("", "## Navigation and buttons", "");
  const n = d.navigation;
  if (n) L.push("- Top bar: " + n.height + "px high at " + n.top + "px, " + n.position + ", " + hex(n.background) + (n.blur ? ", " + n.blur : "") + ", " + n.items + " items" + (n.gap !== null ? " about " + n.gap + "px apart" : "") + ", first starts " + n.firstLeft + "px from the left, last ends " + n.lastRight + "px from the right" + (p && p.navigation ? ". Phone: " + p.navigation.height + "px high, " + p.navigation.items + " items" : ""));
  for (const b of d.bars.filter((b) => b.states.some((s) => !s.off)).slice(0, 5)) L.push("- Fixed or sticky bar \`" + b.element + "\`: " + barText(b));
  for (const b of d.buttons.slice(0, 6)) L.push("- Button x" + b.uses + (b.inBar ? " in the bar" : "") + ": " + b.height + "px high, " + (b.width[0] === b.width[1] ? b.width[0] : b.width.join(" to ")) + "px wide, radius " + b.radius + ", " + b.background + " with " + b.text + " text at " + b.textSize + "px/" + b.weight + ", padding " + b.padding + ", border " + b.border);
  L.push("", "## Media", "", ...(!d.media.length ? ["None."] : []), ...table(["Role", "Kind", "Ratio", "Typical size", "Fit", "Radius", "Uses"], d.media.slice(0, 10).map((m) => [m.role, m.kind, m.ratio, m.width + "x" + m.height, m.fit, m.radius, m.uses])), "");
  if (spec.sequences.length) L.push("- Numbered picture sequences loaded: " + spec.sequences.map((s) => s + " frames").join(", ") + ". This is how the scroll-scrubbed object is made: render or film the user's own object as a sequence and draw it to a canvas by scroll position.", "");
  return L.join("\\n");
}

// Lines the two section lists up in order: same kind, similar height, ground and columns cost little to pair.
function pairSections(a, b) {
  const cost = (x, y) => (x.kind === y.kind ? 0 : x.kind.split(/[ ,]/)[0] === y.kind.split(/[ ,]/)[0] ? 0.15 : 0.5) + Math.min(0.5, Math.abs(Math.log((x.screens + 0.1) / (y.screens + 0.1))) * 0.4) + (x.tone === y.tone ? 0 : 0.2) + ((x.grid ? x.grid.columns : 1) === (y.grid ? y.grid.columns : 1) ? 0 : 0.15) + (x.label === y.label ? -0.4 : 0);
  const skip = 0.62, D = a.map(() => []), at = (i, j) => (i < 0 ? (j + 1) * skip : j < 0 ? (i + 1) * skip : D[i][j].v);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const o = [{ v: at(i - 1, j - 1) + cost(a[i], b[j]), s: "both" }, { v: at(i - 1, j) + skip, s: "a" }, { v: at(i, j - 1) + skip, s: "b" }];
    D[i][j] = o.sort((x, y) => x.v - y.v)[0];
  }
  const pairs = [], lostA = [], lostB = [];
  let i = a.length - 1, j = b.length - 1;
  while (i >= 0 || j >= 0) {
    const s = i < 0 ? "b" : j < 0 ? "a" : D[i][j].s;
    if (s === "both") pairs.unshift([a[i--], b[j--]]); else if (s === "a") lostA.unshift(a[i--]); else lostB.unshift(b[j--]);
  }
  // A section missing in one place and extra in another is a move, not two faults.
  const moved = [];
  for (const x of [...lostA]) {
    const y = lostB.map((o) => ({ o, c: cost(x, o) })).sort((p, q) => p.c - q.c)[0];
    if (y && y.c < 0.3) { moved.push([x, y.o]); lostA.splice(lostA.indexOf(x), 1); lostB.splice(lostB.indexOf(y.o), 1); }
  }
  return { pairs, moved, missing: lostA, extra: lostB };
}

function differences(ref, build, size, known) {
  const out = [], vh = ref.page.height;
  const say = (score, area, where, want, got, fix) => out.push({ score, size, area, where, want, got, fix });
  const pct = (a, b) => (a ? Math.round((b / a - 1) * 100) : 0);
  const off = (a, b) => (b > a ? "+" : "") + pct(a, b) + "%";
  const { pairs, moved, missing, extra } = known || pairSections(ref.sections, build.sections);
  const tag = (s) => "section " + s.n + " (" + s.kind + ", \\"" + s.label + "\\")";
  for (const s of missing) say(90 + Math.min(9, s.screens * 3), "sections", "reference " + tag(s), s.screens + " screens", "missing", "add it");
  for (const s of extra) say(70 + Math.min(9, s.screens * 3), "sections", "build " + tag(s), "not there", s.screens + " screens", "remove it, or merge it into a neighbour");
  for (const [a, b] of moved) say(88, "sections", tag(a), "position " + a.n, "position " + b.n, "move it");
  for (const [a, b] of pairs.concat(moved)) {
    const where = "reference " + tag(a) + " / build section " + b.n;
    if (a.kind !== b.kind) say(60, "sections", where, a.kind, b.kind, "change the kind of section");
    const d = Math.abs(b.screens - a.screens), rel = d / Math.max(0.3, a.screens);
    if (d > 0.06 && rel > 0.05) say(30 + Math.min(45, rel * 60) + Math.min(10, d * 4), "section height", where, a.screens + " screens (" + a.height + "px)", b.screens + " screens (" + b.height + "px), " + off(a.height, b.height), "");
    const pa = a.pinned ? a.pinned.screens : 0, pb = b.pinned ? b.pinned.screens : 0;
    if (Math.abs(pa - pb) > 0.1) say(pa && pb ? 45 + Math.min(40, (Math.abs(pa - pb) / Math.max(pa, pb)) * 70) : 85, "pin length", where, pa ? pa + " screens" : "not pinned", pb ? pb + " screens" : "not pinned", "");
    if (a.tone !== b.tone) say(48, "colour", where, a.tone + " ground " + a.background, b.tone + " ground " + b.background, "");
    for (const [k, word] of [["padTop", "space above the content"], ["padBottom", "space below the content"]]) if (a[k] !== null && b[k] !== null && Math.abs(a[k] - b[k]) > Math.max(6, a[k] * 0.08)) say(22 + Math.min(28, (Math.abs(a[k] - b[k]) / Math.max(24, a[k])) * 30), "spacing", where + ", " + word, a[k] + "px", b[k] + "px", "");
    if (a.headingSize && b.headingSize && Math.abs(a.headingSize / b.headingSize - 1) > 0.04) say(28 + Math.min(20, Math.abs(a.headingSize / b.headingSize - 1) * 40), "type scale", where + ", largest text", a.headingSize + "px", b.headingSize + "px, " + off(a.headingSize, b.headingSize), "");
    if (a.headingAlign && b.headingAlign && a.headingAlign !== b.headingAlign) say(30, "layout", where + ", heading", a.headingAlign, b.headingAlign, "");
    if (a.grid && b.grid) {
      if (a.grid.columns !== b.grid.columns) say(52, "layout", where + ", columns", a.grid.columns, b.grid.columns, "");
      else if (Math.abs(a.grid.gap - b.grid.gap) > Math.max(3, a.grid.gap * 0.12)) say(24, "spacing", where + ", gap between columns", a.grid.gap + "px", b.grid.gap + "px", "");
    }
    // Motion inside the section, matched by property, then by where it starts.
    const left = build.choreography.filter((c) => c.section === b.n && c.how !== "loop");
    const wanted = ref.choreography.filter((c) => c.section === a.n && c.how !== "loop").sort((x, y) => y.weight - x.weight).slice(0, 10);
    for (const c of wanted) {
      const twin = left.filter((x) => x.property === c.property).sort((x, y) => gap(c, x) - gap(c, y))[0];
      const at = where + ", " + c.what + " " + c.property, weight = Math.min(14, Math.sqrt(c.weight) / 110);
      if (!twin) { say(42 + weight, "motion", at, c.from + " to " + c.to + (c.how === "scroll" ? " over " + c.screens + " screens of scroll" : " in " + c.ms + "ms"), "does not move like this", ""); continue; }
      left.splice(left.indexOf(twin), 1);
      if (twin.how !== c.how) { say(40 + weight, "motion", at, c.how === "scroll" ? "tied to scroll over " + c.screens + " screens" : "plays once in " + c.ms + "ms", twin.how === "scroll" ? "tied to scroll over " + twin.screens + " screens" : "plays once in " + twin.ms + "ms", ""); continue; }
      const f = [c.from, c.to].map(parseFloat), g = [twin.from, twin.to].map(parseFloat);
      if (f.every(isFinite) && g.every(isFinite)) { const ra = f[1] - f[0], rb = g[1] - g[0]; if (Math.abs(ra - rb) > Math.max(Math.abs(ra) * 0.15, LEAST[Object.keys(NAMES).find((k) => NAMES[k] === c.property) || c.property] || 0.05)) say(28 + weight, "motion", at + ", amount", c.from + " to " + c.to, twin.from + " to " + twin.to, ""); }
      if (c.how === "scroll") {
        if (Math.abs(c.startScreens - twin.startScreens) > 0.12 || Math.abs(c.endScreens - twin.endScreens) > 0.12) say(34 + weight + Math.min(14, (Math.abs(c.startScreens - twin.startScreens) + Math.abs(c.endScreens - twin.endScreens)) * 10), "motion", at + ", timing", "from " + c.startScreens + " to " + c.endScreens + " screens", "from " + twin.startScreens + " to " + twin.endScreens + " screens", "");
        if (c.curve && twin.curve && c.curve !== twin.curve) say(18 + weight / 2, "motion", at + ", curve", c.curve, twin.curve, "");
      } else if (Math.abs(c.ms - twin.ms) > Math.max(80, c.ms * 0.15)) say(30 + weight, "motion", at + ", time", c.ms + "ms" + (c.ease ? " " + c.ease : ""), twin.ms + "ms" + (twin.ease ? " " + twin.ease : ""), "");
      else if (c.ease && twin.ease && c.ease !== twin.ease) say(20 + weight / 2, "motion", at + ", easing", c.ease, twin.ease, "");
    }
    const more = left.filter((c) => c.weight > 60000);
    if (more.length) say(26, "motion", where, "still", more.length + " more moves: " + more.slice(0, 3).map((c) => c.what + " " + c.property).join(", "), "remove what the reference does not do");
  }
  function gap(c, x) { return Math.abs((c.startScreens ?? 0) - (x.startScreens ?? 0)) + (c.how === x.how ? 0 : 0.6) + (c.what === x.what ? 0 : 0.3) + Math.abs(Math.log((c.size[0] * c.size[1] + 1) / (x.size[0] * x.size[1] + 1))) * 0.15; }

  const importance = { display: 1, body: 0.9, "section heading": 0.9, subheading: 0.6, navigation: 0.5, button: 0.5, small: 0.4 };
  for (const [role, a] of Object.entries(ref.type.roles)) {
    const b = build.type.roles[role], w = importance[role] || 0.5;
    if (!b) { say(30 * w, "type scale", role + " text", styleText(a), "no such style", ""); continue; }
    const d = Math.abs(b.size / a.size - 1);
    if (d > 0.025) say((40 + Math.min(40, d * 100)) * w, "type scale", role + ", size", a.size + "px", b.size + "px, " + off(a.size, b.size), "");
    if (Math.abs(a.weight - b.weight) >= 100) say(32 * w, "type scale", role + ", weight", a.weight, b.weight, "");
    if (a.lineHeight && b.lineHeight && Math.abs(a.lineHeight - b.lineHeight) > 0.035) say((24 + Math.min(20, Math.abs(a.lineHeight - b.lineHeight) * 60)) * w, "type scale", role + ", line height", a.lineHeight, b.lineHeight, "");
    if (Math.abs(a.tracking - b.tracking) > 0.004) say((22 + Math.min(16, Math.abs(a.tracking - b.tracking) * 400)) * w, "type scale", role + ", letter spacing", a.tracking + "em", b.tracking + "em", "");
    if (a.case !== b.case) say(34 * w, "type scale", role + ", case", a.case, b.case, "");
    if (a.width && b.width && Math.abs(b.width / a.width - 1) > 0.12) say(26 * w, "layout", role + ", text column", a.width + "px, " + a.charsPerLine + " characters a line", b.width + "px, " + b.charsPerLine + " characters a line", "");
  }
  const la = ref.layout, lb = build.layout;
  if (la.contentWidths[0] && lb.contentWidths[0] && !la.contentWidths.slice(0, 3).some((w) => Math.abs(w.px - lb.contentWidths[0].px) <= Math.max(8, w.px * 0.02))) say(46, "layout", "main content width", la.contentWidths[0].px + "px", lb.contentWidths[0].px + "px", "");
  if (la.sectionPadding && lb.sectionPadding && Math.abs(lb.sectionPadding.median / Math.max(1, la.sectionPadding.median) - 1) > 0.1) say(44, "spacing", "typical space inside sections", la.sectionPadding.median + "px", lb.sectionPadding.median + "px", "");
  if ((la.radii[0]?.value || "square") !== (lb.radii[0]?.value || "square")) say(24, "layout", "most common corner radius", la.radii[0]?.value || "square", lb.radii[0]?.value || "square", "");
  const na = ref.navigation, nb = build.navigation;
  if (na && !nb) say(40, "navigation", "top bar", na.height + "px high", "none found", "");
  if (na && nb && Math.abs(na.height - nb.height) > 3) say(26, "navigation", "top bar height", na.height + "px", nb.height + "px", "");
  if (na && nb && (na.position === "static") !== (nb.position === "static") && /fixed|sticky/.test(na.position + nb.position)) say(34, "navigation", "top bar behaviour", na.position, nb.position, "");
  const ba = ref.buttons.find((b) => !b.inBar), bb = build.buttons.find((b) => !b.inBar);
  if (ba && bb) { if (Math.abs(ba.height - bb.height) > 3) say(24, "buttons", "main button height", ba.height + "px", bb.height + "px", ""); if (ba.radius !== bb.radius) say(24, "buttons", "main button radius", ba.radius, bb.radius, ""); }
  const ta = ref.motion.transitions[0], tb = build.motion.transitions[0];
  if (ta && !tb) say(24, "motion", "most used transition", ta.ms + "ms " + ta.ease, "none", "");
  if (ta && tb && Math.abs(ta.ms - tb.ms) > Math.max(40, ta.ms * 0.15)) say(26, "motion", "most used transition, time", ta.ms + "ms", tb.ms + "ms", "");
  else if (ta && tb && ta.ease !== tb.ease) say(18, "motion", "most used transition, easing", ta.ease, tb.ease, "");
  const total = pct(ref.page.scrollHeight, build.page.scrollHeight);
  if (Math.abs(total) > 4) say(50 + Math.min(20, Math.abs(total) / 4), "section height", "whole page", r1(ref.page.scrollHeight / vh) + " screens", r1(build.page.scrollHeight / vh) + " screens, " + (total > 0 ? "+" : "") + total + "%", "");
  return { list: out, pairs: pairs.concat(moved), order: { pairs, moved, missing, extra } };
}

// One fault seen in five sections, or at both sizes, is one line to fix.
function gather(list) {
  const kept = [];
  for (const d of list) {
    const m = /^reference section (\\d+) .*?\\) \\/ build section (\\d+)(.*)$/.exec(d.where);
    const tail = m ? m[3] : d.where;
    const twin = kept.find((k) => k.size === "desktop" && d.size === "phone" && k.area === d.area && k.where === d.where);
    if (twin) { twin.size = "both"; if (twin.want !== d.want || twin.got !== d.got) { twin.want += " (phone " + d.want + ")"; twin.got += " (phone " + d.got + ")"; } continue; }
    const same = m && kept.find((k) => k.tail === tail && k.size === d.size && k.area === d.area && k.want0 === d.want && k.got0 === d.got);
    if (same) { same.also.push(m[1]); same.score += 2; continue; }
    kept.push({ ...d, tail, want0: d.want, got0: d.got, also: [] });
  }
  for (const k of kept) if (k.also.length) k.where += " (and the same in reference section" + (k.also.length > 1 ? "s " : " ") + k.also.join(", ") + ")";
  return kept.sort((a, b) => b.score - a.score);
}

async function compare(refDir, buildDir) {
  const load = async (dir) => { try { return JSON.parse(await readFile(join(dir, "spec.json"), "utf8")); } catch { throw new Error("No readable spec.json in " + dir + ". Run: node study.mjs <url> " + dir); } };
  const [ref, build] = await Promise.all([load(refDir), load(buildDir)]);
  const missing = [[ref, refDir], [build, buildDir]].find(([s]) => s.blocked || !s.desktop);
  if (missing) {
    const why = "Not compared: " + missing[1] + " has no desktop measurements. " + (missing[0] === ref ? (ref.blocked || "The reference could not be measured. Judge the build by the pictures in study/from-you/ if there are any, otherwise by the written brief.") : "Start the site and run the study on it again.");
    await writeFile(join(buildDir, "compare.md"), "# Build against reference\\n\\n" + why + "\\n");
    console.log(why);
    return;
  }
  const result = [];
  for (const s of SIZES.filter((s) => ref[s.name] && build[s.name])) {
    // On the phone the sections are the same ones, so the desktop pairing holds wherever the counts agree.
    const first = result[0] && result[0].order, a = ref[s.name].sections, b = build[s.name].sections;
    const same = first && a.length === ref.desktop.sections.length && b.length === build.desktop.sections.length;
    const across = (list) => list.map(([x, y]) => [a[x.n - 1], b[y.n - 1]]);
    result.push({ size: s.name, ...differences(ref[s.name], build[s.name], s.name, same && { pairs: across(first.pairs), moved: across(first.moved), missing: first.missing.map((x) => a[x.n - 1]), extra: first.extra.map((x) => b[x.n - 1]) }) });
  }
  // The same fault at phone size matters, but it follows the desktop one.
  const list = gather(result.flatMap((r) => r.list.map((d) => ({ ...d, score: d.score * (r.size === "phone" ? 0.85 : 1) }))));
  const L = ["# Build against reference", "", "Reference: " + ref.url + " (" + refDir + ")", "Build: " + build.url + " (" + buildDir + ")", ""];
  const bands = [[60, "large"], [35, "medium"], [0, "small"]];
  const band = (n) => bands.find(([min]) => n >= min)[1];
  L.push(list.length ? list.length + " measured differences: " + bands.map(([, w]) => list.filter((d) => band(d.score) === w).length + " " + w).join(", ") + ". Fix from the top, then run the study and this comparison again. Aim for no large ones and few medium ones." : "No measured difference above the thresholds. Look at the paired frames.", "");
  if (list.length) L.push(...table(["#", "Weight", "Size", "Area", "Where", "Reference", "Build", "Do"], list.slice(0, 70).map((d, i) => [i + 1, band(d.score), d.size, d.area, d.where, d.want, d.got, d.fix])), "");
  if (list.length > 70) L.push("And " + (list.length - 70) + " more small ones.", "");
  const fonts = (s) => s.desktop.type.faces.slice(0, 2).map((f) => f.family + " (x-height " + f.xHeight + ", letter width " + f.averageWidth + ")").join(", ");
  L.push("Fonts are not scored, because the build must use one the user may legally use: reference " + fonts(ref) + "; build " + fonts(build) + ". Close x-height and letter width matter more than the name. Words, pictures and marks are meant to differ.", "", "## Paired frames", "", "Reference on the left, build on the right, at the matching point of the matching section.", "");
  const dir = join(buildDir, "pairs");
  await mkdir(dir, { recursive: true });
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1480, height: 500 } });
    const image = async (d, f) => "data:image/jpeg;base64," + (await readFile(join(d, f))).toString("base64");
    for (const r of result) {
      const a = ref[r.size], b = build[r.size], size = SIZES.find((s) => s.name === r.size);
      const used = new Map(b.frames.map((f) => [f.file, f]));
      for (const f of a.frames) {
        const sec = r.pairs.find(([s]) => f.y + size.height / 2 >= s.top && f.y + size.height / 2 < s.top + s.height);
        const want = sec ? sec[1].top + ((f.y + size.height / 2 - sec[0].top) / sec[0].height) * sec[1].height - size.height / 2 : (f.y / Math.max(1, a.page.scrollHeight - size.height)) * (b.page.scrollHeight - size.height);
        const g = [...used.values()].sort((x, y) => Math.abs(x.y - want) - Math.abs(y.y - want))[0];
        if (!g) continue;
        try {
          const w = r.size === "phone" ? 390 : 720;
          await page.setViewportSize({ width: w * 2 + 24, height: Math.round((w * size.height) / size.width) + 34 });
          await page.setContent("<style>body{margin:8px;font:13px sans-serif;display:flex;gap:8px;background:#777;color:#fff}img{display:block;width:" + w + "px;margin-top:4px}</style><div>reference, " + f.y + "px<img src='" + (await image(refDir, f.file)) + "'></div><div>build, " + g.y + "px<img src='" + (await image(buildDir, g.file)) + "'></div>");
          const file = r.size + "-" + f.file.slice(-6, -4) + ".jpg";
          await page.screenshot({ path: join(dir, file), type: "jpeg", quality: 80 });
          L.push("- pairs/" + file + ": " + (sec ? "reference section " + sec[0].n + ", build section " + sec[1].n : "no matching section, by position") + (f.light !== undefined && g.light !== undefined && Math.abs(f.light - g.light) > 0.2 ? "; brightness " + f.light + " against " + g.light : ""));
        } catch (e) { L.push("- " + f.file + ": could not be paired (" + String(e.message).split("\\n")[0].slice(0, 100) + ")"); }
      }
    }
  } finally {
    await Promise.race([browser.close(), sleep(8000)]);
  }
  await writeFile(join(buildDir, "compare.md"), L.join("\\n"));
  console.log("Done: " + join(buildDir, "compare.md") + " (" + list.length + " differences, " + list.filter((d) => d.score >= 60).length + " large)");
}

const SECONDS = 52; // of scrolling per screen size; a page that is still loading or very heavy is cut short and says so
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// Full Chromium can use the graphics card. The default headless shell draws 3D in software at a few frames a second.
const args = ["--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"];
const launch = () => chromium.launch({ channel: "chromium", args }).catch(() => chromium.launch({ args }));

if (comparing) {
  await compare(process.argv[3], process.argv[4]).catch((e) => { console.error("Could not compare: " + e.message); process.exit(1); });
  process.exit(0);
}

const INSTEAD = "Use the pictures in study/from-you/ if there are any. Otherwise build from the written brief and list the reference as not measured.";
// Says whether the page let us in. Nothing here tries to get past a refusal.
async function refusal(page, response) {
  const status = response ? response.status() : 0;
  const seen = await page.evaluate(() => ({ title: document.title, text: (document.body ? document.body.innerText : "").slice(0, 3000), length: document.body ? document.body.innerText.length : 0, password: !!document.querySelector("input[type=password]"), frames: [...document.querySelectorAll("iframe,script")].some((f) => /captcha|challenges\\.cloudflare|datadome|perimeterx|px-captcha/i.test(f.src || "")), media: document.querySelectorAll("img,video,canvas").length })).catch(() => null);
  if ([401, 403, 407, 429, 451, 503].includes(status)) return "it answered " + status;
  if (!seen) return null;
  if (seen.length < 1800 && /just a moment|attention required|access denied|verify(ing)? (that )?you are (a )?human|are you a robot|unusual traffic|request (was )?blocked|enable javascript and cookies to continue|press (and|&) hold/i.test(seen.title + " " + seen.text)) return "it showed a bot check";
  if (seen.length < 600 && seen.frames && seen.media < 3) return "it showed a bot check";
  if (seen.length < 1500 && seen.password) return "it asks for a login";
  return null;
}

const browser = await launch();
const started = Date.now() - performance.now(); // counted from the start of the process
const report = ["# Study of " + url, ""];
const spec = { version: 1, url, measured: new Date().toISOString().slice(0, 10), notes: [], sequences: [], controls: [], desktop: null, phone: null };
let tall = {};
const raws = {}, note = (text) => spec.notes.includes(text) || spec.notes.push(text);
const CUT = 76; // seconds from launch after which optional measuring is skipped
let failed = false;

// Hover with the real pointer; the pressed look is forced through dev tools, so nothing is ever clicked.
async function hovers(page, viewport) {
  const cdp = await page.context().newCDPSession(page);
  const drawn = [];
  try {
    await cdp.send("DOM.enable"); await cdp.send("CSS.enable"); await cdp.send("DOM.getDocument", { depth: 0 });
    const nodeOf = async (code) => { const { result } = await cdp.send("Runtime.evaluate", { expression: code }); return result.objectId ? (await cdp.send("DOM.requestNode", { objectId: result.objectId })).nodeId : 0; };
    const count = await page.evaluate(() => window.__study.styleEls.length);
    for (let i = 0; i < Math.min(12, count); i++) {
      const nodeId = await nodeOf("window.__study.styleEls[" + i + "]").catch(() => 0);
      if (nodeId) drawn[i] = (await cdp.send("CSS.getPlatformFontsForNode", { nodeId }).catch(() => ({ fonts: [] }))).fonts.sort((a, b) => b.glyphCount - a.glyphCount)[0]?.familyName;
    }
    const kinds = await page.evaluate(() => window.__study.controls.map((c) => c.kind));
    const chosen = [], room = { button: 3, "navigation link": 1, card: 1, "text link": 1 };
    kinds.forEach((k, i) => { if (room[k]-- > 0) chosen.push(i); });
    const diff = (a, b, names) => {
      const list = [];
      b.forEach((x, i) => { for (const p of Object.keys(x)) if (p !== "el" && a[i] && a[i][p] !== x[p] && !(/^(width|height)$/.test(p) && Math.abs(parseFloat(a[i][p]) - parseFloat(x[p])) < 1.5) && names(a[i][p]) !== names(x[p])) list.push((i ? "inside, " + x.el + ": " : "") + p.replace(/[A-Z]/g, (c) => " " + c.toLowerCase()) + " " + (names(a[i][p]) + " to " + names(x[p]))); });
      return [...new Set(list)].slice(0, 5);
    };
    const tidy = (v) => {
      const m = /^matrix\\(([^)]+)\\)$/.exec(v), n = m && m[1].split(",").map(Number);
      if (n) { const s = r2(Math.hypot(n[0], n[1])), moved = Math.round(n[4]) || Math.round(n[5]); return (s !== 1 || !moved ? "scale " + s : "") + (moved ? (s !== 1 ? " " : "") + "moved " + Math.round(n[4]) + "px, " + Math.round(n[5]) + "px" : ""); }
      if (v === "none") return "none";
      return v.replace(/rgba?\\([^)]+\\)/g, hex).slice(0, 70);
    };
    for (const i of chosen) {
      if (Date.now() - started > CUT * 1000) break;
      const spot = await page.evaluate(async (i) => {
        const el = window.__study.controls[i].el;
        el.scrollIntoView({ block: "center", behavior: "instant" });
        await new Promise((done) => setTimeout(done, 350));
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
        return hit && (el.contains(hit) || hit.contains(el)) ? { x, y, w: Math.round(r.width), h: Math.round(r.height) } : null;
      }, i);
      if (!spot) continue;
      const before = await page.evaluate(controlState, i);
      await page.mouse.move(spot.x, spot.y);
      const timing = await page.evaluate(async (i) => { await new Promise((done) => setTimeout(done, 40)); return [...new Set(window.__study.controls[i].el.getAnimations({ subtree: true }).map((a) => { const t = a.effect.getComputedTiming(); return Math.round(Number(t.duration)) + "ms " + t.easing + (t.delay ? " after " + Math.round(t.delay) + "ms" : ""); }))].slice(0, 3).join(", "); }, i);
      await page.waitForTimeout(550);
      const over = await page.evaluate(controlState, i);
      let press = [];
      const nodeId = await nodeOf("window.__study.controls[" + i + "].el").catch(() => 0);
      if (nodeId) {
        await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover", "active"] });
        await page.waitForTimeout(260);
        press = diff(over, await page.evaluate(controlState, i), tidy);
        await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
      }
      await page.mouse.move(viewport.width - 2, viewport.height - 2);
      spec.controls.push({ control: kinds[i] + " (" + spot.w + "x" + spot.h + ")", hover: diff(before, over, tidy), press, timing });
    }
  } catch (e) {
    note("Hover and press were only partly measured: " + String(e.message).split("\\n")[0].slice(0, 120));
  }
  return drawn;
}

// Brightness and main colours of each saved frame, read from the picture itself so video, 3D and photographs count.
async function readFrames(dir, frames) {
  const context = await browser.newContext(), page = await context.newPage();
  for (const f of frames) {
    try {
      const data = "data:image/jpeg;base64," + (await readFile(join(dir, f.file))).toString("base64");
      Object.assign(f, await page.evaluate(async (src) => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement("canvas"); c.width = 96; c.height = Math.round((96 * img.height) / img.width);
        const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height).data, seen = new Map();
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          const k = [d[i], d[i + 1], d[i + 2]].map((v) => v >> 5).join(), h = seen.get(k) || [0, 0, 0, 0];
          h[0]++; h[1] += d[i]; h[2] += d[i + 1]; h[3] += d[i + 2]; seen.set(k, h);
        }
        const n = d.length / 4;
        return { light: Number((sum / n / 255).toFixed(2)), colours: [...seen.values()].sort((a, b) => b[0] - a[0]).slice(0, 4).filter((h) => h[0] / n > 0.04).map((h) => "#" + h.slice(1).map((v) => Math.round(v / h[0]).toString(16).padStart(2, "0")).join("") + " " + Math.round((h[0] / n) * 100) + "%") };
      }, data));
    } catch {}
  }
  await context.close();
}

try {
  await Promise.all(SIZES.map(async (size) => {
    const dir = join(out, size.name);
    await mkdir(dir, { recursive: true });
    // Frames and video of an earlier run would pass for this one's.
    for (const f of await readdir(dir)) if (/^\\d\\d\\.jpg$|\\.webm$/.test(f)) await unlink(join(dir, f)).catch(() => {});
    const viewport = { width: size.width, height: size.height };
    const context = await browser.newContext({ viewport, recordVideo: { dir, size: viewport } });
    await context.addInitScript(watchCanvas);
    const page = await context.newPage();
    const files = new Map(), numbered = new Map();
    const errors = [], frames = [];
    page.on("request", (r) => {
      const path = r.url().split(/[?#]/)[0];
      const kind = KINDS.find(([, re]) => re.test(path));
      if (kind) files.set(path, kind[0]);
      const seq = /^(.*?)(\\d{2,5})(\\D{0,12}\\.(?:jpe?g|png|webp|avif))$/i.exec(path);
      if (seq) numbered.set(seq[1] + "#" + seq[3], (numbered.get(seq[1] + "#" + seq[3]) || new Set()).add(seq[2]));
    });
    page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
    const deadline = Date.now() + SECONDS * 1000;
    // A page too busy to answer would hang every question put to it; closing it ends the wait.
    let stuck = false;
    const guard = setTimeout(() => { stuck = true; context.close().catch(() => {}); }, Math.max(20000, started + 92000 - Date.now()));
    const lines = ["## " + size.name + " (" + size.width + " x " + size.height + ")", ""];
    try {
      const response = await page.goto(url, { waitUntil: "commit", timeout: 30000 });
      // A page held up by a slow advert is still worth measuring once it has drawn something.
      await page.waitForLoadState("domcontentloaded", { timeout: 9000 }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(2500);
      const refused = await refusal(page, response);
      if (refused) {
        spec.blocked = "This page does not accept automated visits (" + refused + "). Nothing was measured and no attempt was made to get round it. " + INSTEAD;
        throw new Error(spec.blocked);
      }
      // A loading screen on top would be all we ever saw: give it time to leave.
      const loading = () => page.evaluate(() => [...document.querySelectorAll("body *")].some((el) => {
        const s = getComputedStyle(el);
        if (s.position !== "fixed" || s.visibility === "hidden" || el.textContent.trim().length > 300) return false;
        const r = el.getBoundingClientRect();
        if (r.width < innerWidth * 0.95 || r.height < innerHeight * 0.95 || r.top > 20 || r.bottom < innerHeight - 20 || !el.checkVisibility({ opacityProperty: true }) || Number(s.opacity) < 0.3) return false;
        const hit = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.9], [0.1, 0.9]].every(([x, y]) => el.contains(document.elementFromPoint(innerWidth * x, innerHeight * y)));
        return hit || (s.pointerEvents === "none" && Number(s.zIndex) >= 10);
      })).catch(() => false);
      const until = Date.now() + 14000;
      let waited = false;
      while (Date.now() < until && (await loading())) { waited = true; await page.waitForTimeout(400); }
      if (waited) await page.waitForTimeout(1200);
      await page.mouse.move(size.width / 2, size.height / 2);
      await page.evaluate(install);
      const covered = await page.evaluate(() => window.__study.consent());
      if (covered) note("A cookie or consent panel covers " + covered + "% of the " + size.name + " screen. It was left alone, so it shows in the frames; it is not part of the measurements." + (covered > 45 ? " What lies behind it may be incomplete. " + INSTEAD : ""));
      let prev = await page.evaluate(snapshot);
      await page.evaluate(() => { const r = document.documentElement; window.__study.virtual = r.scrollHeight - innerHeight < 60; return window.__study.hold(200, 900); });
      const virtual = await page.evaluate(() => window.__study.virtual && document.body.querySelectorAll("*").length > 60);
      let holds = size.name === "desktop" ? 14 : 6, px = size.name === "desktop" ? 90 : 130, sent = 0, steps = 0, reached = true, moving = 0;
      const begun = Date.now(), pace = (deadline - begun) * 0.8;
      for (let i = 0; i < stops; i++) {
        if (Date.now() > deadline) {
          reached = false;
          lines.push("Stopped after " + SECONDS + " seconds, at stop " + i + " of " + stops + ". Run again with fewer stops to reach the end.", "");
          note("The " + size.name + " scroll was cut short at stop " + i + " of " + stops + "; sections after that are measured at rest only.");
          break;
        }
        if (i > 0) {
          // Wheel events, not scrollTo, so smooth-scroll libraries and pinned scenes behave as they do for a visitor.
          const now = await page.evaluate(() => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight }));
          const target = (now.max * i) / (stops - 1);
          let left = virtual ? size.height : target - now.y;
          // Small steps where there is time for them, larger ones on very long or slow pages.
          const each = steps ? (Date.now() - sent) / steps : 130;
          const other = i > 1 ? (Date.now() - begun - moving) / i : 1700; // what a stop costs besides scrolling: resting, the frame, reading
          const spare = Math.max(700, (deadline - Date.now()) * 0.9 - (stops - i) * other);
          const behind = Date.now() - begun > pace * (i / stops) + 2000;
          const step = Math.min(behind ? 900 : 500, Math.max(behind ? 450 : px, (left * (stops - i) * each) / spare));
          sent = Date.now(); steps = 0;
          let held = 0;
          for (; left > 0.5; left -= step) {
            if (Date.now() > deadline) break;
            await page.mouse.wheel(0, Math.min(step, left));
            const r = await page.evaluate((d) => window.__study.step(d), Math.min(step, left));
            steps++;
            if (r.fresh && holds > 0 && Date.now() - begun < pace * (i / (stops - 1)) + 4000) { holds--; const t = Date.now(); await page.evaluate(() => window.__study.hold(250, 1300)); held += Date.now() - t; }
          }
          sent += held;
          moving += Date.now() - sent;
          const late = Date.now() - begun > pace * (i / (stops - 1));
          await page.evaluate((late) => (late ? window.__study.hold(250, 500) : window.__study.hold(600, 1100)), late);
        }
        const file = String(i + 1).padStart(2, "0") + ".jpg";
        await page.screenshot({ path: join(dir, file), type: "jpeg", quality: 80, timeout: 15000 });
        const here = await page.evaluate(snapshot);
        frames.push({ file: size.name + "/" + file, y: here.y });
        const moved = i ? changes(prev, here) : [];
        lines.push("### " + size.name + "/" + file + " at " + here.y + "px of " + here.height, "");
        lines.push(...(moved.length ? moved.slice(0, 12).map((m) => "- " + m) : [i ? "- No element still on screen changed its transform, opacity, clip or filter. Canvas drawing is not visible here; check the frame." : "- First screen."]));
        if (moved.length > 12) lines.push("- and " + (moved.length - 12) + " more");
        lines.push("");
        prev = here;
      }
      const facts = await page.evaluate(() => ({
        canvases: [...document.querySelectorAll("canvas")].filter((c) => c.width * c.height > 10000).map((c) => c.width + "x" + c.height),
        videos: document.querySelectorAll("video").length,
        fonts: [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")))],
      }));
      lines.push("### Made of", "", "- Large canvases: " + (facts.canvases.join(", ") || "none"), "- Video elements: " + facts.videos, "- Fonts loaded: " + (facts.fonts.join(", ") || "none"));
      for (const [path, kind] of files) if (kind !== "font") lines.push("- " + kind + ": " + path);
      if (errors.length) lines.push("- Page errors: " + [...new Set(errors)].slice(0, 5).join(" | "));

      if (virtual) note("The " + size.name + " page moves itself on wheel events instead of scrolling. Positions are wheel distance, and section positions are approximate.");
      else if (reached && prev.y < 20 && prev.height > size.height * 1.5) note("The " + size.name + " page would not scroll" + (covered ? ", most likely because of the consent panel. " + INSTEAD : ". Its first screen is all that could be measured."));
      // Scroll up a little to see whether the bar comes back, then measure everything from the top.
      const back = await (async () => { await page.mouse.wheel(0, -500); await page.waitForTimeout(600); return page.evaluate(() => { const S = window.__study; return [...S.tracks.values()].filter((T) => T.bar).map((T) => { const r = T.el.getBoundingClientRect(); return r.bottom > 1 && r.top < innerHeight ? "returns" : "stays away"; }); }); })();
      await page.evaluate(async () => { scrollTo({ top: 0, behavior: "instant" }); await new Promise((done) => setTimeout(done, 500)); if (scrollY > 5) { scrollTo({ top: 0, behavior: "instant" }); await new Promise((done) => setTimeout(done, 400)); } });
      const m = await page.evaluate(measure);
      const raw = await page.evaluate(() => window.__study.finish(window.__study.secEls));
      const result = buildSize(m, raw, size.height);
      result.bars.forEach((b, i) => { b.up = back[i]; });
      result.frames = frames;
      if (size.name === "phone") tall = m.heights;
      spec[size.name] = result;
      result.reads = { count: raw.sweeps, ms: raw.sweepMs };
      if (size.name === "desktop") {
        const drawn = await hovers(page, viewport);
        m.styles.forEach((s, i) => { const f = result.type.faces.find((x) => x.family === s.family); if (f && drawn[i] && !f.drawnWith) f.drawnWith = drawn[i]; });
        for (const set of numbered.values()) if (set.size >= 24) spec.sequences.push(set.size);
      }
      raws[size.name] = raw;
    } catch (e) {
      failed = true;
      const why = stuck ? "the page was too slow to answer within 90 seconds" : String(e.message).split("\\n")[0];
      lines.push("FAILED: " + why);
      if (!spec.blocked && !spec[size.name]) note("The " + size.name + " size could not be measured (" + why.slice(0, 140) + "). Work from the other size if that one was measured. " + INSTEAD);
    }
    clearTimeout(guard);
    lines.push("");
    await Promise.race([context.close().catch(() => {}), sleep(8000)]);
    report[size.name === "desktop" ? 2 : 3] = lines.join("\\n");
  }));
  // The same words at both sizes: find each desktop style's phone size by the elements that use it.
  if (spec.desktop && spec.phone) {
    for (const s of spec.desktop.type.all) {
      const twin = spec.phone.type.all.map((q) => ({ q, n: q.paths.filter((x) => s.paths.includes(x)).length })).sort((a, b) => b.n - a.n)[0];
      if (twin && twin.n) { const { paths, phone, role, ...rest } = twin.q; s.phone = rest; if (s.role) spec.desktop.type.roles[s.role].phone = rest; }
    }
    for (const s of spec.desktop.sections) if (tall[s.path]) s.phoneScreens = r2(tall[s.path] / 844);
  }
  for (const s of SIZES) if (spec[s.name]) { for (const t of [...spec[s.name].type.all, ...spec[s.name].sections]) { delete t.paths; delete t.path; } await readFrames(out, spec[s.name].frames);
    const f = spec[s.name].frames.filter((x) => x.light !== undefined), lights = f.map((x) => x.light);
    if (f.length > 4 && Math.max(...lights) - Math.min(...lights) < 0.012 && f.every((x) => parseInt((x.colours[0] || "").split(" ")[1]) > 94)) note("The " + s.name + " frames are almost one flat colour from top to bottom, so a loading screen or overlay probably covered the page. Type, layout and section heights still hold; do not rely on the colours, frames or motion at that size.");
  }
} finally {
  await Promise.race([browser.close(), sleep(8000)]);
}
if (spec.blocked) { spec.notes = [spec.blocked]; report.splice(2, 0, spec.blocked, ""); }
await writeFile(join(out, "report.md"), report.filter((x) => x !== undefined).join("\\n"));
await writeFile(join(out, "spec.json"), JSON.stringify(spec, null, 1));
await writeFile(join(out, "spec.md"), specMd(spec));
if (process.env.STUDY_RAW) await writeFile(join(out, "raw.json"), JSON.stringify(raws));
console.log((spec.blocked ? "Blocked: " + spec.blocked + " See " : failed ? "Finished with failures: " : "Done: ") + join(out, "spec.md") + " and report.md, in " + Math.round((Date.now() - started) / 1000) + "s");
// A reference that cannot be measured must not stop the build. Only the builder's own local page failing outright is an error.
process.exit(!spec.blocked && !spec.desktop && !spec.phone && /^https?:\\/\\/(localhost|127\\.|\\[::1\\])/.test(url) ? 1 : 0);
`;
