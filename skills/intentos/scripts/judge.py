"""A judge that did not build it, and proof that it was really looking.
  python judge.py pack still|motion|rough      make unnamed sheets for the judge; one of them has a fault planted on purpose
  python judge.py mark still|motion|rough      read intentos/judge/WHAT/answer.json and give the verdict
Give the judge ONLY the folder intentos/judge/WHAT: a fresh agent with no history, or a person. Never tell it which sheet is which.
A round counts only if the planted fault was found. Reads:
  still    intentos/still.json   {"still":"still/a.png", "photo":"ref/real.jpg"}
  motion   intentos/motion.json  [{"name":"lead", "frames":"grey/%04d.png", "start":0, "end":60, "ref_frames":"ref/%04d.png", "ref_start":0}]
  rough    intentos/rough.json   {"frames":"rough/%04d.png", "sound":"rough/mix.wav"} and intentos/shots.json"""
import hashlib
import os
import secrets
import shutil
import string
import sys
import numpy as np
from common import digest, frame_files, here, load, refuse, run, save, state, words

WHAT = ("still", "motion", "rough")
LIMIT = 5            # rounds before the user is told. Assumption
CELLS = 24
ASK = """You are judging pictures from a scene. You did not make them. You see only this folder.
What it is meant to be: {brief}
Known ways this kind of scene looks fake: {giveaway}
{how}
Look at every sheet at full size, slowly, for: stiff or frozen bodies, repeated or stuck frames, parts that pass through each other, soft or smeared
areas, flat shapes near the lens, wrong size, wrong light, anything that looks like a game or a toy, anything cut off or missing.
At least one sheet has a fault that was put there on purpose. Do not guess: say where you see it.
Write answer.json here:
{{"judge":"who you are", "sheets":{{"A":{{"verdict":"pass or fix", "faults":["where, and what is wrong"]}}}}}}
Give every sheet a verdict. 'pass' means it could be shown to the user now."""
HOW = {"still": "Each sheet: our picture on the left, a real photo on the right.",
       "motion": "Each sheet reads left to right, top to bottom. Upper row of each pair: ours, in plain grey. Lower row: the real thing at the same moments.",
       "rough": "Each sheet is one shot: frames in order, left to right, top to bottom, with frame numbers."}


def image(path):
    from PIL import Image
    return Image.open(path).convert("RGB")


def side_by_side(a, b):
    from PIL import Image
    h = max(a.height, 400)
    a, b = [x.resize((round(x.width * h / x.height), h)) for x in (a, b)]
    s = Image.new("RGB", (a.width + b.width + 12, h), "white")
    s.paste(a, (0, 0)), s.paste(b, (a.width + 12, 0))
    return s


def contact(rows, labels):
    """rows: lists of pictures of equal length (ours, and the reference if there is one)."""
    from PIL import Image, ImageDraw
    cols, w = 6, 400
    h = round(w * rows[0][0].height / rows[0][0].width)
    lines = (len(rows[0]) + cols - 1) // cols
    s = Image.new("RGB", (cols * w, lines * len(rows) * (h + 4)), "black")
    draw = ImageDraw.Draw(s)
    for k, row in enumerate(rows):
        for i, im in enumerate(row):
            x, y = i % cols * w, (i // cols * len(rows) + k) * (h + 4)
            s.paste(im.resize((w, h)), (x, y))
            if k == 0:
                draw.text((x + 6, y + 4), str(labels[i]), fill="yellow")
    return s


def pick(start, end):
    n = min(CELLS, end - start)
    return [start + round(i * (end - 1 - start) / max(1, n - 1)) for i in range(n)]


def movement(files, frames):
    t = [np.asarray(image(files[f]).resize((80, 45)), float) for f in frames]
    return float(np.mean([np.abs(a - b).mean() for a, b in zip(t, t[1:])])) if len(t) > 1 else 0


def frozen(files, frames):
    """The same shot with the picture stuck for a quarter of it, never less than four cells."""
    n = max(4, len(frames) // 4)
    at = max(1, (len(frames) - n) // 2)
    return [files[frames[at]] if at <= i < at + n else files[f] for i, f in enumerate(frames)]


def sources(what):
    """(the things to judge, every file they depend on)."""
    if what == "still":
        s = load(state("still.json"), "still.json")
        items = [s]
        used = [here(s["still"]), here(s["photo"])]
    elif what == "motion":
        items = load(state("motion.json"), "motion.json")
        used = []
        for m in items:
            n = m["end"] - m["start"]
            m["files"] = frame_files(m["frames"], m["start"], m["end"])
            m["refs"] = frame_files(m["ref_frames"], m["ref_start"], m["ref_start"] + n)
            used += [*m["files"].values(), *m["refs"].values()]
    else:
        s, items = load(state("rough.json"), "rough.json"), load(state("shots.json"), "The shot list")["shots"]
        used = []
        for m in items:
            m["files"] = frame_files(s["frames"], m["start"], m["end"])
            used += m["files"].values()
    lost = [p for p in used if not os.path.exists(p)]
    if lost or not items:
        refuse(f"{len(lost)} picture(s) missing, first: {lost[:1]}")
    return items, used


def stamp(used):
    return hashlib.sha256("".join(digest(p) for p in used).encode()).hexdigest()[:20]


def pack(what, more=""):
    items, used = sources(what)
    folder = state("judge", what)
    old = load(os.path.join(folder, "..", what + ".key.json"), "key") if os.path.exists(state("judge", what + ".key.json")) else {}
    n = old.get("round", 0) + 1
    if n > LIMIT and not words(more):
        refuse(f"{LIMIT} rounds are used up. Tell the user what still fails and what the last resort is. With their yes: pack {what} --more \"their words\"")
    sheets = []
    if what == "still":
        a, b = image(here(items[0]["still"])), image(here(items[0]["photo"]))
        sheets.append((side_by_side(a, b), False))
        bad, (w, h) = a.copy(), a.size
        box = (w * 3 // 10, h * 3 // 10, w * 7 // 10, h * 7 // 10)
        part = bad.crop(box)
        bad.paste(part.resize((max(1, part.width // 24), max(1, part.height // 24))).resize(part.size), box)
        sheets.append((side_by_side(bad, b), True))
    else:
        if what == "motion":
            views = []
            for m in items:
                f = pick(m["start"], m["end"])
                views.append((m["files"], f, [m["refs"][x - m["start"] + m["ref_start"]] for x in f]))
        else:
            views = [(m["files"], pick(m["start"], m["end"]), None) for m in items]
        busy = max(range(len(views)), key=lambda i: movement(views[i][0], views[i][1]) if len(views[i][1]) >= 8 else -1)
        for i, (files, f, refs) in enumerate(views):
            extra = [[image(p) for p in refs]] if refs else []
            sheets.append((contact([[image(files[x]) for x in f], *extra], f), False))
            if i == busy:
                sheets.append((contact([[image(p) for p in frozen(files, f)], *extra], f), True))
    if len(sheets) > 26:
        refuse("more than 25 shots: judge it in parts")
    if os.path.isdir(folder):
        shutil.rmtree(folder)                       # only ever holds sheets made by this script
    os.makedirs(folder)
    secrets.SystemRandom().shuffle(sheets)
    salt, planted = secrets.token_hex(8), ""
    for letter, (sheet, bad) in zip(string.ascii_uppercase, sheets):
        sheet.save(os.path.join(folder, letter + ".jpg"), quality=93)
        planted = letter if bad else planted
    b = load(state("brief.json"), "The brief")
    with open(os.path.join(folder, "READ-FIRST.txt"), "w", encoding="utf-8") as f:
        f.write(ASK.format(brief=b.get("prompt", ""), giveaway="; ".join(b.get("giveaway", [])), how=HOW[what]))
    save(state("judge", what + ".key.json"), {"round": n, "salt": salt, "key": lock(salt, planted), "sheets": len(sheets), "stamp": stamp(used)})
    print(f"round {n}: {len(sheets)} sheets in {folder}. Give a fresh judge that folder only")
    return 0


def lock(salt, letter):
    return hashlib.sha256((salt + letter).encode()).hexdigest()


def verdict(what):
    """A list of what stops this from passing. Empty means passed."""
    if not os.path.exists(state("judge", what + ".key.json")):
        return [f"no judge has seen it: judge.py pack {what}"]
    k = load(state("judge", what + ".key.json"), "The key")
    if stamp(sources(what)[1]) != k["stamp"]:
        return ["the pictures changed after they were judged. Pack and judge them again"]
    if not os.path.exists(state("judge", what, "answer.json")):
        return ["the judge has not answered"]
    s = load(state("judge", what, "answer.json"), "The judge's answer").get("sheets", {})
    letters = string.ascii_uppercase[:k["sheets"]]
    if any(s.get(x, {}).get("verdict") not in ("pass", "fix") for x in letters):
        return ["the judge did not give every sheet a verdict"]
    planted = next((x for x in letters if lock(k["salt"], x) == k["key"]), None)
    p = s[planted]
    if p["verdict"] != "fix" or not p.get("faults"):
        return ["this round does not count: the judge passed the sheet with the planted fault. Use another judge"]
    return [f"sheet {x}: " + ("; ".join(map(str, s[x].get("faults", []))) or "to be fixed, no fault named") for x in letters if x != planted and s[x]["verdict"] == "fix"]


def main(a):
    if len(a) < 2 or a[1] not in WHAT or a[0] not in ("pack", "mark"):
        refuse(__doc__)
    if a[0] == "pack":
        return pack(a[1], a[a.index("--more") + 1] if "--more" in a[:-1] else "")
    bad = verdict(a[1])
    for b in bad:
        print("FAIL:", b)
    print(f"judge, {a[1]}:", "FAILED" if bad else "PASS (the planted fault was found, everything else passed)")
    return 1 if bad else 0


if __name__ == "__main__":
    run(main)
