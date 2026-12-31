"""Stands in for Blender in the render tests: writes small numbered pictures. FAKE = crash | slow | ticks"""
import os
import sys
import time
import numpy as np
from PIL import Image

folder, frames = sys.argv[1:3]
mode = os.environ.get("FAKE", "")
if "nothing" in sys.argv:
    sys.exit(0)
for n, f in enumerate(map(int, frames.split(","))):
    if mode == "crash" and n == 4:
        os._exit(1)
    if mode == "slow":
        time.sleep(3)
    if mode == "ticks":
        for _ in range(40):
            with open(os.path.join(folder, "ticks.txt"), "a") as t:
                t.write(f"{time.time()}\n")
            time.sleep(.05)
    a = (np.random.default_rng(f).random((180, 320, 3)) * 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(folder, f"part_{f}.png"))
    os.replace(os.path.join(folder, f"part_{f}.png"), os.path.join(folder, f"{f:04d}.png"))
