"""Gate 6, part: anything close to the lens must hold up there. Reads intentos/probe.json (written by probe.py inside Blender) and the asset ledger.
  python lens.py"""
import fnmatch
import os
from common import Report, allowed, load, run, state
from assets import LARGE, NEAR_M

FACET_PX = 1.0        # an outline made of flat faces shows once it leaves the true curve by about a pixel
STRETCH = 1.0         # screen pixels for each texture pixel; above 1 the texture is softer than the picture


def check():
    r = Report("close to the lens")
    p = load(state("probe.json"), "The probe")
    rows = load(state("assets.json"), "The asset ledger")
    for o in p.get("objects", []):
        n = o["name"]
        if o.get("closest_m", 1e9) >= NEAR_M and o.get("max_screen", 0) < LARGE:
            continue
        row = next((x for x in rows if any(fnmatch.fnmatchcase(n, q) for q in x.get("objects", []))), {})
        at = f"{n} ({o.get('closest_m', 0):.2f} m away, {o.get('max_screen', 0):.0%} of the picture height, frame {o.get('worst_frame', '?')})"
        bad = []
        if row.get("source") == "made" and row.get("kind") != "effect":
            bad.append("is built by hand from simple shapes. Find a real model, move the camera or cut the shot")
        if o.get("facet_px", 0) > FACET_PX:
            bad.append(f"has too few faces: its outline is {o['facet_px']:.1f} pixels off a true curve")
        if o.get("texture_stretch", 0) > STRETCH:
            bad.append(f"has too small a texture: each texture pixel covers {o['texture_stretch']:.1f} screen pixels")
        if o.get("texture_stretch") is None and not o.get("procedural"):
            bad.append("has no image texture and no procedural detail")
        if bad and not allowed(row.get("lens_exception"), r, n):
            for b in bad:
                r.fail(f"{at} {b}")
        worst = {"facet": o.get("facet_px"), "stretch": o.get("texture_stretch")}
        if not bad:
            r.note(f"{at} holds up {worst}")
    return r


if __name__ == "__main__":
    run(lambda a: check().show())
