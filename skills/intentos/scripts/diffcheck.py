"""Did an edit change what it should, and nothing else?
  python diffcheck.py before.png after.png [--region x0,y0,x1,y1] [--limit 0.03]
The region is in shares of the picture, from the top left. Inside it something must change. Outside it nothing may.
Without a region: something must change somewhere. Pictures are compared in blocks, so render noise averages out."""
import argparse
import numpy as np
from common import Report, picture, run

SEEN = 0.012       # smallest block change that counts as a change. Two of our own renders of one frame at different sample counts stay under it
LIMIT = 0.03       # largest block change allowed outside the region


def blocks(path):
    a = picture(path, 640)
    h, w = a.shape[0] // 20, a.shape[1] // 20
    return a[:h * 20, :w * 20].reshape(h, 20, w, 20, 3).mean((1, 3))


def change(before, after):
    a, b = blocks(before), blocks(after)
    return np.abs(a - b).max(2) if a.shape == b.shape else None


def compare(before, after, region=None, limit=LIMIT):
    r = Report("before and after")
    d = change(before, after)
    if d is None:
        r.fail("the two pictures have different shapes")
        return r
    h, w = d.shape
    inside = np.ones((h, w), bool)
    if region:
        x0, y0, x1, y1 = region
        y, x = np.mgrid[0:h, 0:w]
        inside = ((x + 1) / w > x0) & (x / w < x1) & ((y + 1) / h > y0) & (y / h < y1)
    if not inside.any():
        r.fail("the region is empty")
        return r
    if d[inside].max() < SEEN:
        r.fail(f"nothing changed where it should (largest change {d[inside].max():.4f}). The edit did not reach the picture: check the name of what was edited")
    if (~inside).any():
        out = np.where(inside, 0, d)
        if out.max() > limit:
            y, x = np.unravel_index(out.argmax(), out.shape)
            r.fail(f"{(out > limit).mean():.1%} of the picture outside the region also changed; worst at x {(x + .5) / w:.2f}, y {(y + .5) / h:.2f} ({out.max():.3f})")
    return r


def main(a):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("before"), p.add_argument("after"), p.add_argument("--region"), p.add_argument("--limit", type=float, default=LIMIT)
    o = p.parse_args(a)
    return compare(o.before, o.after, [float(v) for v in o.region.split(",")] if o.region else None, o.limit).show()


if __name__ == "__main__":
    run(main)
