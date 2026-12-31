"""Gate 7, part, and again before the final join: missing, damaged, frozen, repeated or smeared frames, and sound length.
  python cuts.py rough/%04d.png [--sound rough/mix.wav] [--size 1920x1080]
Cuts come from intentos/shots.json. Excuses go in it too: "smear_ok":{"442":"why this blur is right"}, "hold_ok":{"120":"why it is held"}"""
import argparse
import os
import wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from common import Report, blank, frame_files, here, load, picture, run, state, words

SMEAR = 0.80         # measured on our own films: three real smears gave .36, .42 and .69 to .76; the fixed frames .85 and up; ordinary frames fall below in about 1 of 100
FROZEN = 0.0006      # mean change between two frames, 0..1


def detail(a):
    g = a.mean(2)
    return np.abs(np.diff(g, axis=1)).mean(), np.abs(np.diff(g, axis=0)).mean()


def sharp(d, f, step, inside):
    """How sharp a frame is against its three neighbours in the same shot, in its worst direction."""
    n = [d[f + step * k] for k in (1, 2, 3) if f + step * k in inside and f + step * k in d]
    if f not in d or len(n) < 3:
        return None
    a, n = np.array(d[f]) + 1e-6, np.array(n) + 1e-6
    return float(max((a / n[0]).min(), (a / np.median(n, 0)).min()))


def check(pattern, sound=None, size=None):
    r = Report("cuts and joins")
    s = load(state("shots.json"), "The shot list")
    shots = s["shots"]
    if any(not isinstance(x[k], int) for x in shots for k in ("start", "end")):
        r.fail("a cut falls between two frames. Put every cut on a whole frame")
        return r
    files = frame_files(pattern, shots[0]["start"], shots[-1]["end"])
    missing = [f for f, p in files.items() if not os.path.exists(p)]
    if missing:
        r.fail(f"{len(missing)} frame(s) missing: {missing[:12]}")

    def read(item):
        f, p = item
        try:
            a = picture(p)
        except Exception as e:
            return f, None, None, None, str(e)[:80]
        small = picture(p, 640) if a.shape[1] != 640 else a
        return f, a.shape[1::-1], detail(small), small[::4, ::4].copy(), blank(small)
    with ThreadPoolExecutor(3) as pool:
        got = list(pool.map(read, [(f, p) for f, p in files.items() if f not in missing]))
    sizes, d, tiny = {}, {}, {}
    for f, wh, sharpness, t, why in got:
        if wh is None:
            r.fail(f"frame {f} is damaged: {why}")
            continue
        sizes.setdefault(wh, []).append(f)
        d[f], tiny[f] = sharpness, t
        if why:
            r.fail(f"frame {f} {why}")
    if len(sizes) > 1:
        r.fail("frames of different sizes: " + ", ".join(f"{k[0]}x{k[1]} ({len(v)}, first {v[0]})" for k, v in sizes.items()))
    if size and any(k != size for k in sizes):
        r.fail(f"frames are not {size[0]}x{size[1]}")
    excuse = lambda group, f: words(s.get(group, {}).get(str(f), ""))
    for x in shots:
        inside = range(x["start"], x["end"])
        for f, step in ((x["start"], 1), (x["end"] - 1, -1)):
            v = sharp(d, f, step, inside)
            if v is not None and v < SMEAR:
                if excuse("smear_ok", f):
                    r.excuse(f"soft frame {f} at a cut: {s['smear_ok'][str(f)]}")
                else:
                    r.fail(f"frame {f}, {'first' if step > 0 else 'last'} of {x['name']}, is smeared: {v:.0%} as sharp as its neighbours. Blur is crossing the cut")
        run_from = None
        for f in [*list(inside)[1:], None]:
            same = f is not None and f in tiny and f - 1 in tiny and tiny[f].shape == tiny[f - 1].shape and np.abs(tiny[f] - tiny[f - 1]).mean() < FROZEN
            if same and run_from is None:
                run_from = f - 1
            if not same and run_from is not None:
                if excuse("hold_ok", run_from):
                    r.excuse(f"held picture from {run_from}: {s['hold_ok'][str(run_from)]}")
                else:
                    r.fail(f"the picture is frozen from frame {run_from} to {(f or x['end']) - 1} in {x['name']}")
                run_from = None
    if sound:
        if not os.path.exists(here(sound)):
            r.fail(f"no sound file: {sound}")
        else:
            with wave.open(here(sound)) as w:
                length = w.getnframes() / w.getframerate()
                raw = np.frombuffer(w.readframes(w.getnframes()), np.uint8)
            want = len(files) / s["fps"]
            if abs(length - want) > .75:
                r.fail(f"the sound is {length:.2f} s and the picture {want:.2f} s")
            if raw.std() < 1:
                r.fail("the sound is silent")
    else:
        r.note("no sound given: a rough cut needs --sound to pass its gate")
    return r


def main(a):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pattern"), p.add_argument("--sound"), p.add_argument("--size")
    o = p.parse_args(a)
    return check(o.pattern, o.sound, tuple(int(v) for v in o.size.split("x")) if o.size else None).show()


if __name__ == "__main__":
    run(main)
