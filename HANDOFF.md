# Handoff: canyon chase, F-22 against Su-57

Written 2026-12-30, about 03:45. The user is asleep and wants good progress by the time they wake.

## Goal
Intentos turns a vague prompt into expert-level work, one shot on average. This film is its test. The user decides, the library decides technique. Read `C:\intentos\CLAUDE.md` first. Scene: a Maverick and Rooster F-22 fights Su-57s in a snowy canyon. The user's exact words are in `log/prompts.jsonl`.

The user on the passed frames: "you have captured the essence, tone, requirements just utilize the same for all of them depending on the dynamic of the situation". On the library: never pull a good frame down for not following it; if the library is better use it, if it is weak add to it.

## Status
| Item | State |
|---|---|
| `still/final.png`, `still/chase_584.png`, `still/pilot_410.png` | Passed by the user |
| Look carried to all 13 shots | Done: sun per shot (`SUN` in film.py), own mist and cloud in `work/airs/` |
| Shot 3, the blast | `clips/shot3_blast.mp4`, 79 frames, 1280x720, with sound. Not seen by the user |
| Full moving preview | Rendering: `work/preview2.py`, log `work/prev2_run.log`, frames in `work/prev2`, 640 wide, every 2nd frame |
| Final film at full size | NOT allowed without the user's clear yes |

## Active state
- Repo `C:\scene-test\jets`, branch main, local only. Last commit has message "Passed look in every shot...". `old/` and some `research/src` files are untracked on purpose.
- `C:\intentos`: nothing committed; do not commit without a yes. Library changes (learned 0009, 0010) are saved but uncommitted in its own folder.
- Blast: `hero3.py` (clock, camera, cards, debris; run it to rebuild footage plates in `work/vfx/h3`), `film.py ... 3 h3 land=3h` (render), `hero3fx.py in out` (lens), `hero3snd.py` (sound to `work/h3.wav`), `work/night1.sh` (join). Quick test: `bash work/h3t.sh NAME 640 16 frames`.
- User's footage: `C:\intentos\explosionvfx`, 3 ProRes files with alpha.
- One test frame per shot: `bash work/pt.sh work/OUT 960 24 "4 8"`.

## Next steps, in order
1. Let the preview finish (one Blender at a time: a job takes about 4 to 5 of 8 GB). It resumes if stopped: rerun `python work/preview2.py`.
2. Shot 4: the Su-57 slides out of the bottom of the frame (about frames 167 to 195). Pull the camera back or aim lower in `shots2.py`, s==3, rebuild ground with `python landfilm.py 4`, delete its frames from `work/prev2`, render again.
3. Shot 8 (frames 365 to 407): Su-57 small on plain blue sky, least of the passed look.
4. Blast faults: vapour ring too round and thick (screen frames 39 to 51; `cone` and the `wk` puffs in hero3.py), bent spark streaks (39), black specks at the ridge edge (64 to 69), pale strip on the ice under the fire.
5. Rooster's hand (`pilots9.py`): anatomy is right (five fingers, palm to the glass) but the fingers are stiff, so it reads as a wave. Bend them so he pushes on the glass. Keep the passed still; show the change as a new version.
6. Join: `work/join2.py` doubles frames for `cut.py`, but shot 3 must be swapped for the blast clip. Screen order: 0 to 4.75 s, blast 79 frames, then from 6.6 s. The old sound is `work/preview.wav`; put `work/h3.wav` in the gap and let its tail run over shot 4.
7. Watch the joined film as contact sheets, fix, log, commit, send the user the clips.

## Known limits, say them plainly
- Sonic boom and vapour cone are film licence (F-22 about 205 m/s). All sound is synthetic and has only been measured, never heard.
- Shots 3, 5, 9 and 10 have the sun turned round, so they do not match their neighbours exactly.
- Late in the film: F-22 nose points down the frame about 595 to 612 so the balloon reads as a dive; about 530 to 557 it is a speck. Shot 12 is checked at 584 and 585 only.
- The AI finishing pass has only been used on stills; it may flicker in motion. Never use it on helmets or cockpit (learned:0010).

## Rules easily missed
- Ask first: push, upload, long final render, spending, deleting. Old work goes to `old/`.
- Look up before EVERY look change: `python devlog.py ask "words"`, then `open`. On WEAK, ask again by symptom. Log with `devlog.py note` and `lesson`.
- After a reset, add the new session's file name to the NEW list in `prompts.py`, then run it.
- Edit code with exact-match replacements that stop when the text is missing; `film.py` is read again at the start of each shot, so never leave it broken while the preview runs.
- Do not change exposure per shot or add fill lights. Do not put comments mid-line in `groundmat.py`.
- F-22 pilots wear the F-35 helmet. Never open `worker/.dev.vars`; leave `apps/studio` alone; keep the user's email private.
- Replies short, plain words, show scenes and state weak points.
