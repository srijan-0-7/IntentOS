"""The blind clip comparison. The viewer sees pairs called 1A and 1B, all made the same shape, with the names hidden.
  python blind.py pack clips.json OUT        clips.json: {"wave":{"intentos":"a.mp4","plain":"b.mp4","cook":"c.mp4"}, "race":{...}}
  python blind.py tally OUT                  after the viewer has filled OUT/answers.csv
Every pair is intentos against one rival. A missing or failed clip counts as a loss for that side: write null for it."""
import csv
import json
import os
import random
import secrets
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "scripts"))
from clip import ffmpeg
from common import load, refuse, run, save

US = "intentos"


def make(src, out):
    """Same size, rate, length limit and encoding for all, and no file information that gives the maker away."""
    q = subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-i", src, "-t", "12", "-vf", "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:-1:-1,fps=24",
                        "-map_metadata", "-1", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-threads", "2", "-c:a", "aac", out])
    if q.returncode:
        refuse(f"could not read {src}")


def pack(plan, out):
    d = load(plan, "The clip list")
    if os.path.exists(out):
        refuse(f"{out} exists")
    os.makedirs(out)
    pairs = [(p, r) for p, c in d.items() for r in c if r != US]
    dice = random.Random(secrets.token_hex(8))
    dice.shuffle(pairs)
    key, rows = [], []
    for n, (prompt, rival) in enumerate(pairs, 1):
        sides = [US, rival]
        dice.shuffle(sides)
        lost = [s for s in sides if not d[prompt].get(s)]
        key.append({"pair": n, "prompt": prompt, "A": sides[0], "B": sides[1], "no_clip": lost})
        if not lost:
            for letter, s in zip("AB", sides):
                make(d[prompt][s], os.path.join(out, f"{n:02d}{letter}.mp4"))
            rows.append([n, prompt, "", ""])
    with open(os.path.join(out, "answers.csv"), "w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows([["pair", "prompt", "better (A, B or same)", "one word why"], *rows])
    save(os.path.abspath(out) + "-KEY-do-not-open.json", key)
    print(f"{len(rows)} pairs to watch. The key is beside the folder: do not open it before the answers are in")


def tally(out):
    key = load(os.path.abspath(out) + "-KEY-do-not-open.json", "The key")
    with open(os.path.join(out, "answers.csv"), encoding="utf-8-sig") as f:
        said = {int(r[0]): r[2].strip().upper() for r in list(csv.reader(f))[1:] if r}
    score = {}
    for k in key:
        rival = k["B"] if k["A"] == US else k["A"]
        s = score.setdefault(rival, {"win": 0, "loss": 0, "same": 0})
        if k["no_clip"]:
            s["same" if len(k["no_clip"]) == 2 else "loss" if US in k["no_clip"] else "win"] += 1
            continue
        a = said.get(k["pair"], "")
        if a not in ("A", "B", "SAME"):
            refuse(f"pair {k['pair']} has no answer")
        s["same" if a == "SAME" else "win" if k[a] == US else "loss"] += 1
    best = True
    for rival, s in score.items():
        n = sum(s.values())
        ok = n >= 10 and s["win"] >= .8 * n
        best &= ok
        print(f"against {rival}: {s['win']} won, {s['loss']} lost, {s['same']} same of {n}" + ("" if n >= 10 else "  (under 10 pairs: no claim yet)"))
    print("MAY SAY: beats all of these" if best and score else "MAY NOT CLAIM TO BE BEST")
    return 0 if best and score else 1


def main(a):
    if len(a) == 3 and a[0] == "pack":
        return pack(a[1], a[2])
    if len(a) == 2 and a[0] == "tally":
        return tally(a[1])
    refuse(__doc__)


if __name__ == "__main__":
    run(main)
