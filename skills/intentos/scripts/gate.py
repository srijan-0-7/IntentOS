"""The nine gates, in order. Nothing is remembered as passed: every check runs again each time, so an old pass cannot hide a new fault.
  python gate.py                          run from gate 1 and stop at the first one that fails
  python gate.py N                        the same, up to gate N
  python gate.py approve "the user's exact words"      gate 9, only after gates 1 to 8 pass and an estimate exists"""
import glob
import os
import time
from common import digest, here, load, refuse, run, save, size_of, state, words
import assets
import brief
import cuts
import judge
import lens
import light
import look
import motion
import orders
import shots

NAMES = ["", "intake and brief", "intake and brief", "asset ledger", "one full-quality still", "grey movement", "a test frame of every shot",
         "rough cut with sound", "order ledger", "the user's yes"]


def reports(*items):
    """Show each report. True when all pass."""
    return all([i.show() == 0 for i in items])


def fail(*lines):
    for x in lines:
        print("FAIL:", x)
    return not lines


def still():
    s, d = load(state("still.json"), "still.json"), load(state("shots.json"), "The shot list")
    p, bad = here(s["still"]), []
    if not os.path.exists(p) or not os.path.exists(here(s.get("photo", ""))):
        bad.append("the still or the real photo beside it is missing")
    elif size_of(p)[0] < d["size"][0] or size_of(p)[1] < d["size"][1]:
        bad.append(f"the still is {size_of(p)}, smaller than the final size {tuple(d['size'])}")
    return fail(*bad) and reports(look.check()) and fail(*judge.verdict("still"))


def grey():
    heroes = load(state("brief.json"), "The brief")["heroes"]
    paths = [state("tracks", h + ".json") for h in heroes]
    lost = [h for h, p in zip(heroes, paths) if not os.path.exists(p)]
    if lost:
        return fail(*[f"no movement track for '{h}' (intentos/tracks/{h}.json)" for h in lost])
    extra = [p for p in sorted(glob.glob(state("tracks", "*.json"))) if os.path.abspath(p) not in map(os.path.abspath, paths)]
    return reports(*[motion.check(p) for p in paths + extra]) and fail(*judge.verdict("motion"))


def rough():
    s = load(state("rough.json"), "rough.json")
    if not s.get("sound"):
        return fail("the rough cut has no sound")
    return reports(cuts.check(s["frames"], s["sound"])) and fail(*judge.verdict("rough"))


def approval():
    p = state("approval.json")
    if not os.path.exists(p):
        return fail("the user has not said yes to the long render")
    a = load(p, "The approval")
    now = {k: digest(state(k)) if os.path.exists(state(k)) else None for k in ("render.json", "estimate.json")}
    return fail(*[f"{k} changed after the user said yes: show the new time and ask again" for k in now if a["files"].get(k) != now[k]])


CHECKS = {2: lambda: reports(brief.check()), 3: lambda: reports(assets.check()), 4: still, 5: grey,
          6: lambda: reports(shots.check(), lens.check(), light.check(), look.check()), 7: rough, 8: lambda: reports(orders.check()), 9: approval}


def passed(upto=9):
    for n, f in CHECKS.items():
        if n > max(2, upto):
            break
        print(f"--- gate {n if n > 2 else '1 and 2'}: {NAMES[n]}")
        if not f():
            print(f"STOPPED AT GATE {n}. Fix this before any later work")
            return False
    print("ALL GATES ASKED FOR PASS")
    return True


def main(a):
    if a and a[0] == "approve":
        if len(a) != 2 or not words(a[1]):
            refuse("give the user's own words")
        if not os.path.exists(state("estimate.json")):
            refuse("no measured time yet: run render.py trial and show the user the estimate first")
        if not passed(8):
            return 1
        save(state("approval.json"), {"words": a[1], "at": time.strftime("%Y-%m-%d %H:%M"), "files": {k: digest(state(k)) for k in ("render.json", "estimate.json")}})
        print("recorded")
        return 0
    if a and not a[0].isdigit():
        refuse(__doc__)
    return 0 if passed(int(a[0]) if a else 9) else 1


if __name__ == "__main__":
    run(main)
