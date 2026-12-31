"""Makes the real bad and good explosion crops with the jet film's own two scripts, read-only. Needs OpenCV and the film's files.
  python real_explosion.py OUTPUT_FOLDER"""
import importlib.util
import os
import sys

import cv2
import numpy as np

sys.dont_write_bytecode = True
J = "C:/scene-test/jets/"
sys.path.insert(0, J)


def script(name, path):
    s = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(s)
    s.loader.exec_module(m)
    return m


old, new, out = script("old", J + "old/endhit-v1.py"), script("new", J + "endhit.py"), sys.argv[1]
for f in (677, 682):
    plate = (cv2.imread(J + f"work/prev4/{f:04d}.png").astype("f4") / 255) ** 2.2
    h, w = plate.shape[:2]
    clip = cv2.imread(J + f"work/vfx/aer/{f - 671 + 2:04d}.png", -1).astype("f4") / 255
    eye, right, up, ahead, lens = new.S.view(f / 24)
    v = new.pos(f / 24) - eye
    k = lens / 36 * w / (v @ ahead)
    s = new.W0 * k / clip.shape[1]
    x, y = w / 2 + (v @ right) * k - new.C0[0] * clip.shape[1] * s, h / 2 - (v @ up) * k - new.C0[1] * clip.shape[0] * s
    ys, xs = np.where((clip[..., :3].max(2) - clip[..., :3].min(2)) * clip[..., 3] > .5)          # the flame, without its edges
    x0, x1 = np.percentile(xs, [8, 92]).astype(int)
    y0, y1 = np.percentile(ys, [8, 92]).astype(int)
    cv2.imwrite(os.path.join(out, f"clip_{f}.png"), (clip[y0:y1, x0:x1, :3] * 255).astype("u1"))
    for name, m in (("old", old), ("new", new)):
        a = m.over(plate.copy(), f).clip(0, 1) ** (1 / 2.2)
        cv2.imwrite(os.path.join(out, f"{name}_{f}.png"), (a[int(y + y0 * s):int(y + y1 * s), int(x + x0 * s):int(x + x1 * s)] * 255).astype("u1"))
