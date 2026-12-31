"""Gates 1 and 2: the one round of questions, and the one-page brief.
  python brief.py new      write an empty intentos/brief.json
  python brief.py          check it"""
import os
from common import Report, here, load, refuse, run, save, state, words

INTAKE = {
    "prompt": "", "watch_or_play": "watch", "look": "realistic", "feeling": "", "own_files": "none given",
    "computer": "", "defaults_used": [],
}
QUESTIONS = {
    "moment": "the one thing people will remember",
    "hero": "who or what it is about",
    "movement": "how the real thing moves, and the clip or data that shows it",
    "giveaway": "a list: what makes this kind of scene look fake",
    "world": "what reacts to the hero, in the same shot",
    "source": "what already exists: models, movement, surfaces, sound",
    "bar": "the photo or clip it must stand next to (file or link)",
}


def check():
    r = Report("brief")
    b = load(state("brief.json"), "The brief")
    for k in ("prompt", "watch_or_play", "look", "feeling", "own_files", "computer"):
        if not words(b.get(k, "")):
            r.fail(f"intake '{k}' is empty: ask once, or take the default and list it in defaults_used")
    if str(b.get("watch_or_play", "")).lower() != "watch":
        r.fail("this version makes things to watch. Playable games are not supported yet: tell the user")
    if b.get("defaults_used"):
        r.note("defaults the user did not choose: " + ", ".join(b["defaults_used"]))
    for k, meaning in QUESTIONS.items():
        v = b.get(k)
        if k == "giveaway":
            if not isinstance(v, list) or len([x for x in v if len(words(x)) >= 2]) < 3:
                r.fail("'giveaway' needs at least three things that would look fake")
        elif len(words(v or "")) < 3:
            r.fail(f"'{k}' is not answered ({meaning})")
    if not isinstance(b.get("heroes"), list) or not b["heroes"]:
        r.fail("'heroes' must list the moving subjects by name; each needs a track in intentos/tracks/")
    for k in ("movement_reference", "bar_reference"):
        v = str(b.get(k, ""))
        if not v.startswith(("http://", "https://")) and not (v and os.path.exists(here(v))):
            r.fail(f"'{k}' must be a link or an existing file: a real thing to compare with, not a description")
    return r


def main(a):
    if a and a[0] == "new":
        p = state("brief.json")
        if os.path.exists(p):
            refuse(f"{p} already exists")
        save(p, {**INTAKE, **{k: [] if k == "giveaway" else "" for k in QUESTIONS},
                 "heroes": [], "movement_reference": "", "bar_reference": ""})
        print("wrote", p)
        return 0
    return check().show()


if __name__ == "__main__":
    run(main)
