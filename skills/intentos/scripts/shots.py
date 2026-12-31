"""Gate 6: one full-size test frame for the first, middle and last frame of every shot, remade after anything it uses changes.
  python shots.py record "shot 3" 57 tests/0057.png [--seen "what you checked at full size"]
  python shots.py             check
intentos/shots.json: {"fps":24, "size":[1920,1080], "shots":[{"name":"shot 1","start":0,"end":58,"uses":["scripts/suit.py"]}]}
start is the first frame, end is one past the last. "uses" lists every file or shared function file the shot depends on."""
import os
import numpy as np
from common import Report, blank, digest, here, load, picture, refuse, run, save, size_of, state, words
import diffcheck

JUMP = 0.12          # block change against the last test frame of the same shot that must be explained
TESTS = lambda: state("tests.json")


def needed(s):
    return sorted({s["start"], (s["start"] + s["end"] - 1) // 2, s["end"] - 1})


def layout():
    d = load(state("shots.json"), "The shot list")
    return d, d.get("shots", [])


def record(name, frame, path, seen):
    d, shots = layout()
    s = next((s for s in shots if s["name"] == name), None) or refuse(f"no shot called {name}")
    if not os.path.exists(here(path)):
        refuse(f"no such picture: {path}")
    if int(frame) not in needed(s):
        refuse(f"{name} needs frames {needed(s)}")
    tests = load(TESTS(), "Tests") if os.path.exists(TESTS()) else {}
    key = f"{name}|{int(frame)}"
    old = tests.get(key)
    if old and os.path.exists(here(old["copy"])):
        c = diffcheck.change(here(old["copy"]), here(path))
        if c is None or c.max() > JUMP:
            if len(words(seen)) < 3:
                print(f"FAIL: {key} looks different from its last test frame (largest change {0 if c is None else c.max():.2f}). "
                      "Look at both at full size. If it is right, record it again with --seen and what you saw")
                return 1
    copy = f"intentos/seen/{name.replace(' ', '_')}_{int(frame):04d}.png"       # kept, so the next test has something to compare with
    os.makedirs(os.path.dirname(here(copy)), exist_ok=True)
    with open(here(path), "rb") as a, open(here(copy), "wb") as b:
        b.write(a.read())
    tests[key] = {"file": path, "copy": copy, "digest": digest(here(path)), "seen": seen,
                  "uses": {u: digest(here(u)) if os.path.exists(here(u)) else None for u in s.get("uses", [])}}
    save(TESTS(), tests)
    print("recorded", key)
    return 0


def check():
    r = Report("shot test frames")
    d, shots = layout()
    tests = load(TESTS(), "Tests") if os.path.exists(TESTS()) else {}
    if not shots:
        r.fail("no shots listed")
    last = None
    for s in shots:
        n = s["name"]
        if any(not isinstance(s[k], int) for k in ("start", "end")):
            r.fail(f"{n}: a cut falls between two frames ({s['start']} to {s['end']}). Put every cut on a whole frame, or blur crosses it")
            continue
        if s["end"] <= s["start"]:
            r.fail(f"{n}: has no frames")
            continue
        if last is not None and s["start"] != last:
            r.fail(f"{n}: starts at {s['start']} but the shot before ends at {last}")
        last = s["end"]
        if not s.get("uses"):
            r.fail(f"{n}: 'uses' is empty, so a change to shared code would not be noticed")
        for f in needed(s):
            t = tests.get(f"{n}|{f}")
            if not t:
                r.fail(f"{n}: no test frame for frame {f}")
                continue
            p = here(t["file"])
            if not os.path.exists(p) or digest(p) != t["digest"]:
                r.fail(f"{n}: test frame {f} is gone or was replaced without being recorded")
                continue
            stale = [u for u in s.get("uses", []) if not os.path.exists(here(u)) or digest(here(u)) != t["uses"].get(u)]
            if stale:
                r.fail(f"{n}: {', '.join(stale)} changed after test frame {f} was made. Render it again")
            if list(size_of(p)) != list(d["size"]):
                r.fail(f"{n}: test frame {f} is {size_of(p)}, not full size {tuple(d['size'])}")
            why = blank(picture(p, 320))
            if why:
                r.fail(f"{n}: test frame {f} {why}: the shot renders nothing")
    return r


def main(a):
    if a and a[0] == "record" and len(a) >= 4:
        return record(a[1], a[2], a[3], a[a.index("--seen") + 1] if "--seen" in a[:-1] else "")
    if a:
        refuse(__doc__)
    return check().show()


if __name__ == "__main__":
    run(main)
