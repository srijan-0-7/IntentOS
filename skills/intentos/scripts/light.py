"""Gate 6, part: one sky, one key, one exposure, and a known sun angle in every shot. Reads intentos/probe.json.
  python light.py
Reasons go in intentos/light.json: {"allow":{"Lamp name":"what in the scene makes this light"}, "shots":{"shot 5":"why its sun or exposure differs"}}"""
import os
from common import Report, load, run, state, words

SIDE = (75, 105)      # sun square to the view. Our flip frame at 89 degrees looked flat; the passed one was at 124
BEHIND = 130          # our haze test at 134 was a flat grey veil


def check():
    r = Report("light")
    p = load(state("probe.json"), "The probe")
    why = load(state("light.json"), "light.json") if os.path.exists(state("light.json")) else {}
    reason = lambda group, k: len(words(why.get(group, {}).get(k, ""))) >= 3
    lamps = [l for l in p.get("lights", []) if l.get("energy", 0) > 0]
    suns = [l for l in lamps if l["type"] == "SUN"]
    if len(suns) > 1:
        r.fail("more than one sun: " + ", ".join(l["name"] for l in suns))
    if p.get("skies", 1) > 1:
        r.fail("more than one sky")
    for l in lamps:
        if l["type"] != "SUN":
            if reason("allow", l["name"]):
                r.excuse(f"extra light {l['name']}: {why['allow'][l['name']]}")
            else:
                r.fail(f"light '{l['name']}' has no cause in the scene. Move the sun or the camera; do not fill")
    shots = p.get("shots", [])
    if not shots:
        r.fail("the probe has no shots")
        return r
    base = next((s for s in shots if not reason("shots", s["name"])), shots[0])
    for s in shots:
        ok = reason("shots", s["name"])
        if ok:
            r.excuse(f"{s['name']}: {why['shots'][s['name']]}")
            continue
        if s.get("exposure_moves"):
            r.fail(f"{s['name']}: the exposure changes during the shot")
        if abs(s.get("exposure", 0) - base.get("exposure", 0)) > .01:
            r.fail(f"{s['name']}: exposure {s['exposure']} differs from {base['name']} ({base['exposure']})")
        if s.get("sun_direction") and base.get("sun_direction"):
            if max(abs(a - b) for a, b in zip(s["sun_direction"], base["sun_direction"])) > .02:
                r.fail(f"{s['name']}: the sun moved since {base['name']}")
        a = s.get("sun_angle")
        if a is not None and SIDE[0] <= a <= SIDE[1]:
            r.fail(f"{s['name']}: the sun is {a:.0f} degrees off the view, square to the side: flat. Turn the camera, or give the reason")
        if a is not None and a > BEHIND and p.get("haze"):
            r.fail(f"{s['name']}: the sun is {a:.0f} degrees off the view with haze in the air: a grey veil. Put the sun ahead")
    if p.get("engine") == "CYCLES" and p.get("device") != "GPU":
        r.fail("the scene is set to render on the processor, not the graphics card")
    return r


if __name__ == "__main__":
    run(lambda a: check().show())
