"""Gate 8: the order ledger. Every request from the user is a row with proof, or the work is not done.
  python orders.py add "the user's exact words"
  python orders.py prove ID proof/frame.png "where in the picture it can be seen"
  python orders.py except ID "why it was not done" ["the user's words accepting that"]
  python orders.py                                                       check"""
import os
from common import Report, digest, here, load, picture, blank, refuse, run, save, state, words

PATH = lambda: state("orders.json")


def check():
    r = Report("order ledger")
    rows = load(PATH(), "The order ledger")
    if not rows:
        r.fail("no orders recorded: the user's prompt itself is the first one")
    for x in rows:
        at = f"order {x['id']} \"{x['words'][:70]}\""
        if x.get("exception"):
            r.excuse(f"{at} NOT DONE: {x['exception']}")
            if not words(x.get("accepted", "")):
                r.fail(f"{at}: the user has not accepted this exception")
            continue
        p = x.get("proof")
        if not p or not os.path.exists(here(p)):
            r.fail(f"{at}: no picture proves it")
            continue
        if digest(here(p)) != x.get("proof_digest"):
            r.fail(f"{at}: the proof picture changed after it was recorded; look again and re-record it")
        try:
            why = blank(picture(here(p), 320))
        except Exception as e:
            why = f"cannot be opened ({e})"
        if why:
            r.fail(f"{at}: the proof picture {why}")
    return r


def main(a):
    if not a:
        return check().show()
    rows = load(PATH(), "The order ledger") if os.path.exists(PATH()) else []
    if a[0] == "add" and len(a) == 2 and words(a[1]):
        rows.append({"id": len(rows) + 1, "words": a[1]})
    elif a[0] in ("prove", "except") and len(a) >= 3:
        x = next((x for x in rows if str(x["id"]) == a[1]), None) or refuse(f"there is no order {a[1]}")
        if a[0] == "prove":
            if len(a) < 4 or len(words(a[3])) < 3:
                refuse("say where in the picture it can be seen")
            if not os.path.exists(here(a[2])):
                refuse(f"no such picture: {a[2]}")
            x.update(proof=a[2], proof_digest=digest(here(a[2])), seen_at=a[3])
            x.pop("exception", None)
        else:
            x.update(exception=a[2], accepted=a[3] if len(a) > 3 else "")
    else:
        refuse(__doc__)
    save(PATH(), rows)
    print("saved")
    return 0


if __name__ == "__main__":
    run(main)
