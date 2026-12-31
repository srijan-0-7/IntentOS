"""No change without a lookup first. One question, one opened record, one change.
  python look.py watch FILE_OR_PATTERN ...      which files hold the scene (scripts, .blend); sets the starting point
  python look.py ask "the symptom in plain words"
  python look.py open ID [ID ...]               read the record in full
  python look.py change kind=look what="..." why="..." record=ID before=a.png after=b.png [region=x0,y0,x1,y1]
                  kind=motion needs what, why and record; kind=other (no visible effect) needs what and why only
                  after a MISS: source="link or test that answered it" instead of record
  python look.py                                check: fails if a watched file changed and no change was recorded
Looks in references/fixes.md, then in The Last Metre library when it is on this computer (INTENTOS_LIBRARY, or the known path)."""
import glob
import json
import os
import re
import subprocess
import sys
import time
from common import SKILL, Report, digest, here, load, project, refuse, run, save, state, words
import diffcheck

LIBRARY = os.environ.get("INTENTOS_LIBRARY", "C:/scene-test/library/The-Last-Metre")
STOP = set("a an the and or of to for in on is are it its my looks look like too very not with at be".split())
LOG = lambda: state("look.jsonl")
stem = lambda w: re.sub(r"(ing|ed|es|s)$", "", w) if len(w) > 4 else w
bag = lambda t: {stem(w) for w in words(t) if w not in STOP}


def log():
    if not os.path.exists(LOG()):
        return []
    with open(LOG(), encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def add(**e):
    os.makedirs(state(), exist_ok=True)
    with open(LOG(), "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps({"at": time.strftime("%Y-%m-%d %H:%M:%S"), **e}, ensure_ascii=False) + "\n")


def fixes():
    """{id: text} from references/fixes.md: one '### id' block for each fault."""
    with open(os.path.join(SKILL, "references", "fixes.md"), encoding="utf-8") as f:
        parts = re.split(r"^### ", f.read(), flags=re.M)[1:]
    return {"fix:" + p.split("\n", 1)[0].strip(): p.split("\n", 1)[1].strip() for p in parts}


def own(question):
    q = bag(question)
    scored = sorted(((len(q & bag(i + " " + t)) / max(1, len(q)), i) for i, t in fixes().items()), reverse=True)
    return [(s, i) for s, i in scored if s > 0][:4]


def library(*args):
    tool = os.path.join(LIBRARY, "bible.py")
    if not os.path.exists(tool):
        return None
    p = subprocess.run([sys.executable, "-B", tool, *args], capture_output=True, text=True, encoding="utf-8", timeout=90)
    return p.stdout if p.returncode in (0, 3, 4) else None


def hashes():
    w = load(state("watch.json"), "The watch list (run: look.py watch FILES)")
    found = sorted({p for pat in w for p in glob.glob(here(pat), recursive=True) if os.path.isfile(p)})
    if not found:
        refuse("the watch list matches no files, so changes cannot be seen: " + ", ".join(w))
    return {os.path.relpath(p, project()).replace("\\", "/"): digest(p) for p in found}


def last_hashes(rows):
    return next((e["files"] for e in reversed(rows) if "files" in e), None)


def since_change(rows):
    n = max((i for i, e in enumerate(rows) if e["type"] == "change"), default=-1)
    return rows[n + 1:]


def ask(q):
    if len(bag(q)) < 2:
        refuse("describe the symptom in more words")
    hits = own(q)
    for s, i in hits:
        print(f"[{i}] match {s:.0%}\n  {fixes()[i][:300]}\n")
    verdict = "STRONG" if hits and hits[0][0] >= .75 else "WEAK" if hits and hits[0][0] >= .34 else "MISS"
    text = library("find", q, "--n", "4")
    if text:
        print("--- The Last Metre\n" + text)
        theirs = text.split()[0]
        verdict = min(verdict, theirs, key=lambda v: ["STRONG", "WEAK", "MISS"].index(v) if v in ("STRONG", "WEAK", "MISS") else 9)
    add(type="ask", q=q, verdict=verdict)
    print("VERDICT:", verdict, {"STRONG": "open the best record.", "WEAK": "open the best record, then ask again in other words.",
                                "MISS": "ask in other words; if still nothing, research it, test it, and give source=."}[verdict])


def open_(ids):
    for i in ids:
        text = fixes().get(i) or (None if i.startswith("fix:") else library("open", i))
        if not text:
            refuse(f"no such record: {i}")
        print("=====", i, "\n" + text)
        add(type="open", id=i)


def change(e):
    rows, kind = log(), e.get("kind")
    recent = since_change(rows)
    if last_hashes(rows) is None:
        refuse("no starting point: run look.py watch first")
    if kind not in ("look", "motion", "other"):
        refuse("kind must be look, motion or other")
    if len(words(e.get("what", ""))) < 3 or len(words(e.get("why", ""))) < 3:
        refuse("say what changed and why, in words")
    if kind != "other":
        asks = [x for x in recent if x["type"] == "ask"]
        if not asks:
            refuse("no lookup since the last change. Ask by symptom first: every change needs its own")
        best = min((["STRONG", "WEAK", "MISS"].index(x["verdict"]) for x in asks))
        if best > 0 and len({frozenset(bag(x["q"])) for x in asks}) < 2:
            refuse("the only answer was weak. Ask again in other words before changing anything")
        if best == 2:
            if len(words(e.get("source", ""))) < 1:
                refuse("both lookups missed: give source= with the page or test that answered it")
        elif e.get("record") not in {x["id"] for x in recent if x["type"] == "open"}:
            refuse(f"record {e.get('record')} was not opened since the last change")
    if kind == "look":
        for k in ("before", "after"):
            if not e.get(k) or not os.path.exists(here(e[k])):
                refuse(f"{k}= must be a picture: a look change is judged by looking")
        region = [float(v) for v in e["region"].split(",")] if e.get("region") else None
        r = diffcheck.compare(here(e["before"]), here(e["after"]), region)
        if r.show():
            add(type="refused", what=e["what"], faults=r.faults)
            return 1
    add(type="change", files=hashes(), **e)
    print("recorded")
    return 0


def check():
    r = Report("lookup before change")
    rows = log()
    was, now = last_hashes(rows), hashes()
    if was is None:
        r.fail("no starting point: run look.py watch")
        return r
    for f in sorted(set(was) | set(now)):
        if was.get(f) != now.get(f):
            r.fail(f"{f} {'changed' if f in was and f in now else 'appeared' if f in now else 'is gone'} and no change was recorded for it")
    n = [e for e in rows if e["type"] == "change"]
    r.note(f"{len(n)} change(s) recorded, {sum(e['kind'] != 'other' for e in n)} with their own lookup")
    return r


def main(a):
    if not a:
        return check().show()
    if a[0] == "watch" and a[1:]:
        if last_hashes(log()) is not None and check().faults:
            refuse("there are unrecorded changes. Record them first; the starting point cannot be reset to hide them")
        save(state("watch.json"), a[1:])
        add(type="watch", files=hashes())
        print("watching", len(hashes()), "file(s)")
    elif a[0] == "ask" and len(a) == 2:
        ask(a[1])
    elif a[0] == "open" and a[1:]:
        open_(a[1:])
    elif a[0] == "change":
        return change(dict(x.split("=", 1) for x in a[1:] if "=" in x))
    else:
        refuse(__doc__)
    return 0


if __name__ == "__main__":
    run(main)
