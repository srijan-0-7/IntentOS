"""Gate 3: the asset ledger. Every visible thing has a row in intentos/assets.json, or the work stops.
  python assets.py         check the ledger, and check it against intentos/probe.json when that exists
A row:
 {"thing":"lead jet", "kind":"vehicle", "source":"sourced|user|made", "link":"https://...", "licence":"CC BY 4.0", "file":"assets/jet.glb",
  "closest_m":12, "objects":["Jet*"], "searches":[{"words":"...","where":"...","result":"why it failed"}]}
kind: creature human vehicle prop building plant terrain sky effect motion sound"""
import fnmatch
import os
from common import Report, allowed, here, load, run, state, words

KINDS = "creature human vehicle prop building plant terrain sky effect motion sound".split()
NEAR_M = 3.0        # assumption, wider than our two real failures (a cockpit bow at 0.6 m and a cockpit at 1 m)
LARGE = 0.15        # assumption: share of the picture height that counts as a close-up
SMALL_EXCUSES = ("only background", "just background", "background only", "not important", "nobody will notice")


def close_up(row):
    return float(row.get("closest_m", 0)) < NEAR_M or float(row.get("max_screen", 0)) >= LARGE


def check():
    r = Report("asset ledger")
    rows = load(state("assets.json"), "The asset ledger")
    if not rows:
        r.fail("the ledger is empty")
    for n, row in enumerate(rows, 1):
        at = f"row {n} ({row.get('thing', '?')})"
        kind, source = row.get("kind"), row.get("source")
        if kind not in KINDS:
            r.fail(f"{at}: kind must be one of {' '.join(KINDS)}")
        text = " ".join(str(v) for v in row.values()).lower()
        if any(x in text for x in SMALL_EXCUSES):
            r.fail(f"{at}: 'only background' is not a reason. Background gets the same steps as the hero")
        seen = kind not in ("motion", "sound", "sky")
        if seen and "closest_m" not in row:
            r.fail(f"{at}: no closest camera distance")
        if source in ("sourced", "user"):
            if not row.get("file") or not os.path.exists(here(row["file"])):
                r.fail(f"{at}: the file is not there: {row.get('file')}")
            if source == "sourced":
                if not str(row.get("link", "")).startswith(("http://", "https://")):
                    r.fail(f"{at}: no link")
                if not words(row.get("licence", "")) or set(words(row["licence"])) & {"unknown", "unclear", "todo"}:
                    r.fail(f"{at}: licence not recorded. Write what the page says, even if it is 'none stated'")
        elif source == "made":
            s = row.get("searches", [])
            if len({" ".join(sorted(words(x.get("words", "")))) for x in s if words(x.get("result", ""))}) < 2:
                r.fail(f"{at}: made in code without two different recorded searches and why each result failed")
            if seen and kind != "effect" and close_up(row):
                if not allowed(row.get("exception"), r, f"{at} is made in code and near the lens"):
                    r.fail(f"{at}: made in code and near the lens. Find a real model, move the camera, or cut the shot")
        else:
            r.fail(f"{at}: source must be sourced, user or made")
    if not any(x.get("kind") == "motion" and x.get("source") in ("sourced", "user") for x in rows):
        r.fail("no movement source: add a 'motion' row with a real clip, motion capture or measured data")
    if os.path.exists(state("probe.json")):
        patterns = [p for x in rows for p in x.get("objects", [])]
        for o in load(state("probe.json"), "The probe").get("objects", []):
            if o.get("seconds_seen", 0) > 0.5 and not any(fnmatch.fnmatchcase(o["name"], p) for p in patterns):
                r.fail(f"'{o['name']}' is on screen for {o['seconds_seen']:.1f} s and has no row")
    else:
        r.note("not compared with the scene yet (no intentos/probe.json)")
    return r


if __name__ == "__main__":
    run(lambda a: check().show())
