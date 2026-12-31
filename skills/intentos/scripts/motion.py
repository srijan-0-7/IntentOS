"""Gate 5: is the grey movement alive, and does it match the real thing?
  python motion.py intentos/tracks/lead.json [more.json]
A track (probe.py writes these; you add ref, contacts, fast and allow):
 {"fps":24, "subject":"creature", "size_m":9, "parts":{
    "hips":{"main":true, "pos":[[x,y,z],...], "rot":[[w,x,y,z],...], "local":[[w,x,y,z],...], "contacts":[[0,12]], "cyclic":false}},
  "camera":{"pos":[...], "rot":[...], "screen":[[x,y],...], "locked":""},
  "ref":{"source":"clip or data file, or link", "events":[{"part":"head","start":1.0,"end":1.2,"degrees":115}]},
  "allow":[{"check":"still|speed|beat|sync|camera", "part":"hips", "why":"reason in words"}]}
subject: creature human vehicle object. fast:true for anything that must never seem to stop.
rot is in the world; local is against the parent joint."""
import os
import numpy as np
from common import Report, allowed, here, load, refuse, run

STILL_S = 0.5            # from the dinosaur film: any main part nearly still longer than this read as a statue
STILL_DEG = 1.0          # degrees a second. Assumption: the failed hips measured 0.0
STILL_MOVE = 0.01        # body lengths a second. Assumption
SLOWEST = 0.5            # jet film: 5 and 26 percent of normal speed read as stopped, 56 percent did not
REF_TIME, REF_AMOUNT, REF_AT = 0.35, 0.30, 0.15       # assumptions: length, amount, and seconds of offset against the real clip
SLIDE = 0.005            # body lengths a planted foot may drift. Assumption


def turning(q, fps):
    """Rotation vector for each frame step, degrees a second."""
    q = np.asarray(q, float)
    q = q / np.linalg.norm(q, axis=1, keepdims=True)
    a, b = q[:-1], q[1:]
    w = (a * b).sum(1)
    v = b[:, 1:] * a[:, :1] - a[:, 1:] * b[:, :1] - np.cross(b[:, 1:], a[:, 1:])
    v = v * np.where(w < 0, -1, 1)[:, None]
    n = np.linalg.norm(v, axis=1)
    angle = 2 * np.arctan2(n, np.abs(w))
    return np.degrees(v / np.maximum(n, 1e-12)[:, None] * angle[:, None]) * fps


def longest(mask):
    """(start, length) of the longest run of True."""
    best, start = (0, 0), None
    for i, m in enumerate([*mask, False]):
        if m and start is None:
            start = i
        if not m and start is not None:
            if i - start > best[1]:
                best = (start, i - start)
            start = None
    return best


def one_wave(x, fps):
    """(share of the movement in a single frequency, that frequency, cycles). A formula sits near 1; living movement spreads out."""
    x = np.asarray(x, float)
    n = len(x)
    if n < fps or x.std() < 1e-9:
        return 0, 0, 0
    t = np.arange(n) / fps
    x = x - np.polyval(np.polyfit(t, x, 1), t)
    if x.std() < 1e-9:
        return 0, 0, 0
    best = (0, 0)
    for f in np.arange(2.5 / (n / fps), fps / 4, 0.05):
        m = np.stack([np.sin(2 * np.pi * f * t), np.cos(2 * np.pi * f * t), np.ones(n)], 1)
        c, *_ = np.linalg.lstsq(m, x, rcond=None)
        best = max(best, (1 - ((x - m @ c) ** 2).sum() / (x ** 2).sum(), f))
    return best[0], best[1], best[1] * n / fps


def main_axis(v):
    """The turning along its strongest direction."""
    v = v - v.mean(0)
    return v @ np.linalg.svd(v, full_matrices=False)[2][0]


def check(path):
    t = load(path, "The track")
    name = os.path.basename(path)
    r = Report(f"movement of {name}")
    fps, size, living = float(t["fps"]), float(t.get("size_m", 1)), t.get("subject") in ("creature", "human")
    parts = t.get("parts", {})

    def fault(kind, part, text):
        a = next((a for a in t.get("allow", []) if a.get("check") == kind and a.get("part", part) == part), None)
        if not allowed(a, r, f"{part} {kind}"):
            r.fail(text)

    mains = {k: p for k, p in parts.items() if p.get("main")}
    if not mains:
        r.fail("no part is marked main")
    if living and len(mains) < 3:
        r.fail("a living thing needs at least three main parts tracked, such as hips, chest and head: the failed roar was a moving head on a still body")
    bend = {}
    for k, p in parts.items():
        pos = np.array([[np.nan] * 3 if v is None or v[0] is None else v for v in p["pos"]], float)
        gone = ~np.isfinite(pos).all(1)
        if gone.any():
            if t.get("fast"):
                fault("speed", k, f"{k} vanishes at {np.argmax(gone) / fps:.2f} s. What is destroyed keeps its speed: track the wreck")
            continue
        step = np.linalg.norm(np.diff(pos, axis=0), axis=1) * fps
        spin = turning(p["rot"], fps) if p.get("rot") else np.zeros((len(step), 3))
        speed = np.linalg.norm(spin, axis=1)
        if p.get("main") and living:
            s, n = longest((speed < STILL_DEG) & (step < STILL_MOVE * size))
            if n / fps > STILL_S:
                fault("still", k, f"{k} is nearly still for {n / fps:.2f} s from {s / fps:.2f} s")
        if t.get("fast") and p.get("main"):
            usual = np.median(step)
            low = step < SLOWEST * usual
            s, n = longest(low)
            if n >= 2:
                fault("speed", k, f"{k} drops to {step[s:s + n].min() / max(usual, 1e-9):.0%} of its usual speed at {s / fps:.2f} s, for {n / fps:.2f} s. A fast thing must not seem to stop")
        if not p.get("cyclic") and living:
            own = turning(p["local"], fps) if p.get("local") else spin
            if np.abs(own).max() > 5:
                bend[k] = main_axis(own)
                share, f, cycles = one_wave(bend[k], fps)
                if share > .85 and cycles >= 2.5:
                    fault("beat", k, f"{k} swings on one fixed beat ({f:.2f} times a second, {share:.0%} of its movement). Real movement is irregular")
        for a, b in p.get("contacts", []):
            held = pos[a:b + 1]
            drift = np.linalg.norm(held - held[0], axis=1).max() if len(held) else 0
            if drift > SLIDE * size:
                r.fail(f"{k} slides {drift * 100:.1f} cm while planted (frames {a} to {b})")
    names = [k for k in bend if parts[k].get("main")]
    locked = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            x, y = bend[a], bend[b]
            c = [abs(np.corrcoef(x[max(0, -d):len(x) - max(0, d)], y[max(0, d):len(y) - max(0, -d)])[0, 1]) for d in (-2, -1, 0, 1, 2)]
            if c[2] > .95 and np.argmax(c) == 2:
                locked.append(f"{a} and {b}")
    if locked:
        fault("sync", "body", f"joints peak together: {', '.join(locked)}. One should lead and the next follow late")
    camera(t, r, fault, fps)
    reference(t, r, parts, fps)
    return r


def camera(t, r, fault, fps):
    c = t.get("camera")
    if not c:
        r.note("no camera in this track")
        return
    if c.get("locked"):
        r.excuse(f"locked camera: {c['locked']}")
        return
    v = turning(c["rot"], fps)
    n = max(3, int(fps * .4) | 1)
    if len(v) <= n:
        r.note("shot too short to judge the camera")
        return
    x = np.vander(np.arange(n) - n // 2, 3)                # a gentle local curve: a planned move follows it, a hand does not
    fit = (x @ np.linalg.pinv(x))[n // 2]
    smooth = np.stack([np.convolve(v[:, k], fit[::-1], "valid") for k in range(3)], 1)
    rough = np.sqrt(((v[n // 2:len(v) - n // 2] - smooth) ** 2).sum(1).mean())
    if rough < .05:            # degrees a second. opcam.py gives .5 to 1.2, smooth computed moves 0 to .02
        fault("camera", "camera", f"the camera is perfectly smooth ({rough:.3f} degrees a second of unevenness). A person would miss a little and correct (opcam.py)")
    share, f, cycles = max((one_wave(v[:, k], fps) for k in range(3)), key=lambda x: x[0])
    if share > .85 and cycles >= 2.5 and np.abs(v).max() > .5:
        fault("camera", "camera", f"the camera shake is one repeating wave ({f:.1f} a second)")
    s = c.get("screen")
    if s:
        s = np.asarray(s, float)
        if len(s) > fps / 2 and s.std(0).max() < .002:
            fault("camera", "camera", "the subject is nailed to one point of the picture: perfect aim looks computer made")


def reference(t, r, parts, fps):
    ref = t.get("ref") or {}
    src = str(ref.get("source", ""))
    if not (src.startswith(("http://", "https://")) or (src and os.path.exists(here(src)))) or not ref.get("events"):
        r.fail("no real reference: add ref.source (clip or data) and the timed events read from it. Movement is matched to something real, not to taste")
        return
    for e in ref["events"]:
        p = parts.get(e["part"])
        if not p or not p.get("rot"):
            r.fail(f"the reference times '{e['part']}', which is not tracked")
            continue
        speed = np.linalg.norm(turning(p["rot"], fps), axis=1)
        want = e["end"] - e["start"]
        a, b = max(0, int((e["start"] - want - REF_AT) * fps)), int((e["end"] + want + REF_AT) * fps) + 1
        s = speed[a:b]
        if len(s) < 3 or s.max() < 1e-6:
            r.fail(f"{e['part']} does not move at {e['start']} s, where the real one does")
            continue
        k = int(s.argmax())
        lo = hi = k
        while lo > 0 and s[lo - 1] > .15 * s[k]:
            lo -= 1
        while hi < len(s) - 1 and s[hi + 1] > .15 * s[k]:
            hi += 1
        took, turned, middle = (hi - lo + 1) / fps, s[lo:hi + 1].sum() / fps, (a + (lo + hi + 1) / 2) / fps
        bad = []
        if abs(took - want) > max(REF_TIME * want, 1.5 / fps):
            bad.append(f"takes {took:.2f} s, the real one {want:.2f} s")
        if abs(turned - e["degrees"]) > REF_AMOUNT * e["degrees"]:
            bad.append(f"turns {turned:.0f} degrees, the real one {e['degrees']:.0f}")
        if abs(middle - (e["start"] + e["end"]) / 2) > REF_AT:
            bad.append(f"happens at {middle:.2f} s, the real one at {(e['start'] + e['end']) / 2:.2f} s")
        if bad:
            r.fail(f"{e['part']} against the reference at {e['start']} s: " + "; ".join(bad))


def main(a):
    if not a:
        refuse(__doc__)
    return max(check(here(p)).show() for p in a)


if __name__ == "__main__":
    run(main)
