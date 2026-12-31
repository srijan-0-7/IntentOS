"""Turn a reference clip into numbered frames, to compare with ours moment by moment.
  python clip.py clip.mp4 ref/lead --from 65.2 --to 67.5 --fps 24"""
import argparse
import os
import shutil
import subprocess
from common import here, refuse, run


def ffmpeg():
    p = shutil.which("ffmpeg")
    if p:
        return p
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        refuse("ffmpeg is not on this computer. Ask the user before installing it, or export the frames another way")


def main(a):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("clip"), p.add_argument("folder"), p.add_argument("--from", dest="a", type=float, default=0)
    p.add_argument("--to", dest="b", type=float), p.add_argument("--fps", type=float, default=24), p.add_argument("--width", type=int, default=960)
    o = p.parse_args(a)
    if not os.path.exists(here(o.clip)):
        refuse(f"no such clip: {o.clip}")
    os.makedirs(here(o.folder), exist_ok=True)
    if any(f.endswith(".png") for f in os.listdir(here(o.folder))):
        refuse(f"{o.folder} already holds frames")
    cut = ["-ss", str(o.a), *(["-t", str(o.b - o.a)] if o.b else [])]
    q = subprocess.run([ffmpeg(), "-loglevel", "error", *cut, "-i", here(o.clip), "-vf", f"fps={o.fps},scale={o.width}:-2", "-start_number", "0", os.path.join(here(o.folder), "%04d.png")])
    n = len([f for f in os.listdir(here(o.folder)) if f.endswith(".png")])
    print(f"{n} frames")
    return 0 if q.returncode == 0 and n else 1


if __name__ == "__main__":
    run(main)
