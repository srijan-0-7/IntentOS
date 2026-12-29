# Next steps for intentos

Scanned 29 December 2026. **Start here in a new conversation**, then read [ARENA-PLAN.md](ARENA-PLAN.md). Use [RUN2-LOG.md](RUN2-LOG.md) sections 11 to 14 for the evidence.

## The goal, in the user's words
- Reach the desired outcome "in one shot on average", so people skip the cycle of prompting, noticing and fixing.
- Work for any prompt: "a top gun game cutscene", "gta 6 but dubai cutscene", not only a dinosaur.
- "first we plan,reason and only then we build". We cannot afford ten more experiments like the film.
- Use open source assets for everything possible, background included. State any exception before the costly step.
- "a viral agent skill that actually people use not some portfolio project".

## Where things stand
| Part | State |
|---|---|
| Film | Finished, with a sourced flock. User's verdict on the first version: impressed, "not hell yeah", movement is the worst part. **No verdict yet on the new flock** |
| Method (seven questions, craft packs, gates) | Written. Not tested, not built |
| Moving intentos to an agent skill | Raised by the user, recommended by Claude, **not confirmed** |
| Website app | Large rewrite on local branch `concept-first-refiner`. Saved in a local commit, not pushed |

## Do these, in this order
| # | Step | Done when | Needs the user? |
|---|---|---|---|
| 0 | **Done 29 December 2026.** The user brought a field guide, *The Last Metre*. See "What the book changes" below | Steps 3, 4, 5 and 6 updated | No |
| 1 | **Done 29 December 2026.** Type check fixed, branch saved in a local commit | Not pushed, so it is still only on this laptop | No |
| 2 | Decide: is intentos now an agent skill, with the website as its front door? | One recorded answer | **Yes** |
| 3 | Paper test: ten very different prompts through the seven questions, **each answered with and without the book**. No rendering | User marks which answers feel wrong without knowing which used the book. The questions are fixed, and we know whether the book helps | **Yes:** marking |
| 4 | Judge test: can an AI find known faults, such as stiff movement, in clips? Include clips that pass every number check but still look lifeless | Known faults found on unlike clips, or the judge is redesigned | **Yes:** clips would be uploaded to Gemini |
| 5 | Grey movement tests: aircraft first (easiest), **with the flight path from a flight simulator (JSBSim), not hand-written curves**. Then a city with people (hardest) | Movement passes in plain grey, minutes of rendering, not hours | Reacts to the clips |
| 6 | Build the smallest skill: the questions, asset ledger, order ledger and blocking checks. **The book supplies the craft packs, one chapter loaded at a time** | A fresh agent cannot reach the long render with an empty row | Approve the build |
| 7 | One full run by an agent that has never seen this work, bare prompt against intentos | One prompt each, no help from us, compared blind | Judges it |

**Stop rule:** if a test fails, fix the method, not that one scene.

**Why step 7 matters most:** the film had many rounds of feedback, so it is not yet proof that intentos works in one shot.

## What the book changes
*The Last Metre, 3rd edition*: 135 chapters on building believable game worlds, plus model lists and a word list. Files are in `C:\Users\srija\Downloads\` (`.md`, `.html`, `technique_lab.py`). Not copied into this repo. The main chapters for our steps were read, not the whole book.

**The order of steps stays the same.** The book is knowledge. It does not replace the blocking checks, the separate judge or the movement tests.

| It gives us | Chapters | Used in |
|---|---|---|
| Most of the craft packs, already written: source, build, move, check, for each subject | 71 to 92 | Step 6 |
| What to do when no pack or model fits: split the subject, borrow each part, list what cannot be borrowed | 93 | Steps 3 and 6 |
| Real numbers for movement, such as T. rex walking speed, blink timing and turn size at a given speed | 40, 72, 79, 92 | Checks in step 5 |
| Tested aircraft: F-15 and F-16 flight data flew level for 60 seconds. **F-22 failed, do not use it** | 79 | Step 5 |
| Set-piece recipes, including a carrier landing | 112 | Step 3 |
| Rules for AI builders, close to ours: source first, prove it, never swap the design silently | 134 | Step 6 |

### What it does not solve
- **Licences:** its model lists show no licence, and one entry is a "Jurassic Park" T. rex, which our rules forbid. Every model still needs its own licence check in the asset ledger.
- **Movement that feels alive:** good advice and ranges, but no moving example and no test for "robotic". Our worst fault still needs steps 4 and 5.
- **Mostly for live games in Unreal:** its Unreal steps were never run by its author, and no Unreal engine was found in the usual folder here. Blender 5.3 is installed. Cutscenes come first, so skip the frame-rate chapters for now.
- **Its own score is not proof:** the same author wrote the book, the prompts and the grading. It says so itself.
- **Missing helpers:** it mentions `find_models.py`, `subjects.txt`, `flight_check.py` and `systems_lab.py`. They were not found in Downloads.
- `technique_lab.py` was run here: all 16 checks pass. They cover engine maths, not how things look.

### To settle before step 6
- Who wrote the book, and may a public skill include its text? No author or licence was found in it. Until then, use it privately only.
- Check JSBSim's licence, and the licence of each aircraft file, before anything built on them is shared.

## Faults and risks found in the scan
- **Only one copy:** the work is committed but not pushed. A lost or broken laptop would still lose it.
- **Videos are not in git:** four files of about 92 MB in `samples/scene-film/` are ignored, because GitHub refuses files over 100 MB. They need their own backup.
- **Before any push:** the commit holds about 60 MB of film stills and one 7 MB model. Decide whether they belong in the public repo, and check their licences.
- **Type check:** fixed. All packages pass.
- **Tests:** 644 worker and 5 web tests pass, and the web app builds. The root packages pass too, but five `packages/broker` tests hit their 5-second limit when the laptop is busy. Browser tests were not run.
- **Status files may be out of date:** `WHATS_DONE_AND_LEFT.md` still reports 98 worker tests. Check it and `IMPLEMENTATION_STATUS.md` before anyone relies on them.

## Before showing the film publicly
- [ ] User watches the new flock and the sound on proper speakers
- [ ] Use `flock-1440p-cleared-sound.mp4`. The T. rex recording in the other version has no known owner
- [ ] Open the pterodactyl's own page and confirm its licence. It came from a dataset listing
- [ ] Say "what intentos is aiming for", not "one prompt made this"

## Parked on purpose
- **Redoing the film's movement, reveal and tongue:** about 14.5 hours of rendering. Only after the grey tests prove the method.
- **Playable games:** after cutscenes work.
- **Earlier website 3D steps 2 to 4:** wait for the decision in step 2.
- **Old film files:** `C:\scene-test\final` holds 15 GB, with 534 GB free on the disk. No need to delete anything.

## Rules that stay in force
- No commit, push, deploy or publishing without a clear yes. `apps/studio` stays as it is.
- Never open or print `worker/.dev.vars`.
- Free licences only (CC0, public domain, CC BY). No copied film or game logos, characters, music or footage.
- One heavy graphics job at a time, with the heat guard on.
- After any edit, also check the parts that should not have changed.
