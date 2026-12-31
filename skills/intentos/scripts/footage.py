"""Supplied footage in the picture must keep the detail it came with.
  python footage.py clip.png composite.png --in x0,y0,x1,y1 --out x0,y0,x1,y1
Two crops of the same part: --in from the clip, --out from the composite, in shares of each picture. Same frame of the clip in both."""
import argparse
import numpy as np
from common import Report, here, picture, run

KEEP = 0.60          # share of the clip's own detail that must survive. Measured on our last explosion: the rejected "flat yellow sticker" kept 33 and 39 percent, the fixed one 82 and 98


def crop(path, box):
    a = picture(here(path))
    h, w = a.shape[:2]
    x0, y0, x1, y1 = box
    return a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]


def fit(a, w, h):
    from PIL import Image
    im = Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8)).resize((w, h), Image.BOX)
    return np.asarray(im, np.float32) / 255


def detail(a):
    """Fine structure in every colour channel, against how bright that channel is. A brighter picture is not a more detailed one."""
    return np.mean([np.mean([np.abs(np.diff(a[..., c], axis=k)).mean() for k in (0, 1)]) / (a[..., c].mean() + .05) for c in range(3)])


def check(clip, comp, box_in, box_out):
    r = Report("supplied footage")
    a, b = crop(clip, box_in), crop(comp, box_out)
    if min(a.shape[:2] + b.shape[:2]) < 32:
        r.fail("a crop is under 32 pixels: too small to judge")
        return r
    w, h = min(a.shape[1], b.shape[1]), min(a.shape[0], b.shape[0])
    a, b = fit(a, w, h), fit(b, w, h)
    kept = detail(b) / max(detail(a), 1e-6)
    burnt = lambda x: float((x.min(2) > .985).mean())          # white in every channel: a flame may fill red alone
    if kept < KEEP:
        r.fail(f"only {kept:.0%} of the clip's detail is left. The grade or the scaling is throwing it away")
    if burnt(b) > burnt(a) + .10:
        r.fail(f"{burnt(b):.0%} of it is burnt out, against {burnt(a):.0%} in the clip")
    r.note(f"detail kept {kept:.0%}, burnt out {burnt(b):.0%} (clip {burnt(a):.0%})")
    return r


def main(a):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("clip"), p.add_argument("composite"), p.add_argument("--in", dest="i", default="0,0,1,1"), p.add_argument("--out", default="0,0,1,1")
    o = p.parse_args(a)
    box = lambda s: [float(v) for v in s.split(",")]
    return check(o.clip, o.composite, box(o.i), box(o.out)).show()


if __name__ == "__main__":
    run(main)
