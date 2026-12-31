# Next steps for intentos

Updated 1 January 2027. **The skill build is approved and has its own chat: read [SKILL-BRIEF.md](SKILL-BRIEF.md) first, then [RIVALS.md](RIVALS.md).** The table below keeps the older history.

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
| Jet film (steps 3b) | Preview v3 approved by the user on 30-31 December 2026. 1080p final is rendering in `C:\scene-test\jets\final`; joining and sound come after. Not yet compared with plain Claude |
| Skill | **First version built 1 January 2027** in `C:\intentos\skills\intentos`. Checks tested, never used on a real scene. See "The skill" below |
| Dinosaur film | Finished, with a sourced flock. User's verdict on the first version: impressed, "not hell yeah", movement is the worst part. **No verdict yet on the new flock** |
| Method (seven questions, craft packs, gates) | Written. Lost its only test, on paper, 8 to 1. Being built as blocking checks |
| Moving intentos to an agent skill | **Confirmed by the user, 29 December 2026.** The website becomes the front door |
| Website app | Large rewrite on local branch `concept-first-refiner`. Saved in a local commit, not pushed |

## The skill (1 January 2027)
**Untested, and the most important lines here:**
- No scene has been made with it. No comparison has been run. It is not shown to be better than plain Claude or any rival.
- `probe.py` and `bl_render.py` have never run inside Blender, because the film render needed the card. `bl_tools.py` was tested only with a stand-in for Blender. Several checks depend on `probe.py`, so this comes first.
- The heat pause and idle-card stop were tested on a stand-in program, not on Blender.
- No AI judge has been tried on it. It proves a judge noticed one planted fault, not that it notices stiff movement.
- An agent that wants to cheat still can: it could write the user's yes, a source or the judge's answer itself.
- Some limits are assumptions, marked in the scripts: how close is "near the lens", how still is "still", how far timing may differ from the clip.
- `sleeve.py`, `hero3fx.py`, `endhit.py`, `soundmix.py` and `alive.py` were not turned into general tools. Their lessons are in the fix list.

**Built:** `SKILL.md` (89 lines), 19 scripts and one shared helper file, a Blender guide, craft packs, 35 faults with test, fix and fallback, 39 tests, and `TEST-PLAN.md`.

**Tested:** 39 of 39 tests give the right answer, each with bad and good work (`python tests/run_tests.py`). Seven use real files from the two films, among them the three smeared cut frames, the explosion logged as a flat yellow sticker, and the pilot turn the user accepted. The rest use small made-up data copied from logged failures, such as the hit where the jet hung.

**Next, in this order:**
1. When `C:\scene-test\jets\final\DONE.txt` exists: run `probe.py` and `bl_render.py` on a small scene, then on a copy of a film scene. Fix what breaks.
2. Judge trial on our own clips with known faults.
3. The small round in `TEST-PLAN.md`: two prompts against plain Claude. Needs the user's yes.
4. Install into the user's Claude folder. Needs the user's yes.

## Do these, in this order
| # | Step | Done when | Needs the user? |
|---|---|---|---|
| 0 | **Done 29 December 2026.** The user brought a field guide, *The Last Metre*. See "What the book changes" below | Steps 3, 4, 5 and 6 updated | No |
| 1 | **Done 29 December 2026.** Type check fixed, branch saved in a local commit | Not pushed, so it is still only on this laptop | No |
| 2 | **Done 29 December 2026.** Intentos is an agent skill. The website is its front door: where people find it and see examples | Recorded here | No |
| 3 | **Done 29 December 2026: our version lost.** Default Claude won 8, we won 1, 1 was the same. [PAPER-TEST.md](PAPER-TEST.md) | The user skimmed and says only real scenes count. No more paper tests | No |
| 3b | **In progress: an F-22 against a Su-57 in a frozen fjord, 14 seconds** (user, 29 December 2026: "ditch dubai"). Files in `C:\scene-test\jets`. The F-22's flip is built from NASA high-angle flight research. Lighting follows the book: path traced, one sky, one key light. **First one still, no animation until it passes** (the first look was rejected). Jets are the user's own models, scenery is scanned. Every visible thing has a row in `CHECKLIST.md` there. Then plain Claude gets the same request with none of our research | The user compares the two clips | **Yes:** before the long render |
| 4 | Judge test, **on our own preview clips from step 3b**: can an AI find known faults, such as stiff movement? | Known faults found, or the judge is redesigned | **Yes:** clips would be uploaded to Gemini |
| 5 | A second real scene, unlike the dogfight | The same method works on a scene it was not built for | Picks the scene, reacts to the clip |
| 6 | **First version built 1 January 2027, not yet used on a scene.** Build the smallest skill from **what worked in steps 3b and 5**: asset ledger, order ledger and blocking checks. The book is a reference to look things up in, not the core | A fresh agent cannot reach the long render with an empty row | Approve the build |
| 7 | One full run by an agent that has never seen this work, bare prompt against intentos | One prompt each, no help from us, compared blind | Judges it |

**Stop rule:** if a test fails, fix the method, not that one scene.

**Why step 7 matters most:** the film had many rounds of feedback, so it is not yet proof that intentos works in one shot.

## What the book changes
*The Last Metre, 3rd edition*: 135 chapters on building believable game worlds, plus model lists and a word list. Files are in `C:\Users\srija\Downloads\` (`.md`, `.html`, `technique_lab.py`). Not copied into this repo. The main chapters for our steps were read, not the whole book.

**Update after the paper test:** plans made with the book lost 8 to 1, so it is a reference, not the core of the skill. The book is knowledge. It does not replace the blocking checks, the separate judge or the movement tests.

| It gives us | Chapters | Used in |
|---|---|---|
| Most of the craft packs, already written: source, build, move, check, for each subject | 71 to 92 | Step 6 |
| What to do when no pack or model fits: split the subject, borrow each part, list what cannot be borrowed | 93 | Steps 3 and 6 |
| Real numbers for movement, such as T. rex walking speed, blink timing and turn size at a given speed | 40, 72, 79, 92 | Checks in step 5 |
| Tested aircraft: F-15 and F-16 flight data flew level for 60 seconds. **F-22 failed, do not use it** | 79 | Step 5 |
| Set-piece recipes, including a carrier landing | 112 | Step 3 |
| Rules for AI builders, close to ours: source first, prove it, never swap the design silently | 134 | Step 6 |

### What it does not solve
- **Licences:** its model lists show none. Note each one when we use a model.
- **Movement that feels alive:** good advice and ranges, but no moving example and no test for "robotic". Only real scenes will show it.
- **Mostly for live games in Unreal:** its Unreal steps were never run by its author, and no Unreal engine was found in the usual folder here. Blender 5.3 is installed. Cutscenes come first, so skip the frame-rate chapters for now.
- **Its own score is not proof:** the same author wrote the book, the prompts and the grading. It says so itself.
- **Helpers found since:** `find_models.py`, `subjects.txt`, `flight_check.py` and `systems_lab.py` are in `C:\scene-test\library\The-Last-Metre\scripts`.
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
- **Earlier website 3D steps 2 to 4:** the website is now the front door, so these wait until the skill works.
- **Old film files:** `C:\scene-test\final` holds 15 GB, with 534 GB free on the disk. No need to delete anything.

## Rules that stay in force
- No commit, push, deploy or publishing without a clear yes. `apps/studio` stays as it is.
- Never open or print `worker/.dev.vars`.
- **Assets (user's decision, 29 December 2026):** any model that is free to download is fine, including real brands and "non-commercial" ones. This is a personal project, and the user takes the risk. Do not swap in generic versions. Save the link and licence of each one. The user also removed the standing rule about film and game material on the same day.
- One heavy graphics job at a time, with the heat guard on.
- **One frame before any movement (user, 29 December 2026).** Finish one full-quality still, hold it against real photos and reject it ourselves until it holds up. Only then animate. This belongs in the skill as a blocking check.
- **Background gets hero care.** Soil, rock, snow, trees, air and fire go through the same steps as the main subject. Each has its own checklist row.
- After any edit, also check the parts that should not have changed.
