# Handoff: canyon chase, F-22 against Su-57

Written 2026-12-29, after the user passed the chase frame.

## Goal

Intentos turns a vague prompt into expert-level work, one shot on average. This scene is its test. The user decides; the library decides technique. Read `C:\intentos\CLAUDE.md` first.

Scene: a Maverick and Rooster F-22 fights Su-57s in a snowy canyon. **The Su-57 does the flip**: nose past 90 degrees, stalls, spins nose-down, and the missile misses. It recovers onto the F-22's tail, and the F-22 balloons up so it overshoots. The user's full wording is in `log/prompts.jsonl` at 2026-12-29T14:24.

## Status

| Item | State |
|---|---|
| Pass 1 still, `still/final.png` | Passed by the user |
| Chase frame 584 (shot 12), both jets | Finished at 2560x1440: `still/chase_584.png`, beside pass 1 in `still/chase_vs_pass1.jpg`. **Passed by the user** |
| Flip frame 335 (shot 7), version 2, `still/flip_335.png` | Finished and clean. Version 2 not shown to the user. Not passed |
| Pilot view (shot 9) | Next. Not started to this standard |
| Explosion | Parked by the user |
| Full film | Not allowed until the user passes a frame and clearly says yes |

## Active state

- Experiment repo: `C:\scene-test\jets`, branch main, last code commit `147a82a`. Local only. Run `git status` there for later edits.
- `C:\intentos`, branch `concept-first-refiner`, uncommitted: `CLAUDE.md`, `HANDOFF.md`, and three files in `samples/run2-log/`. Do not commit without a yes.
- Render chain: `bash work/chase.sh` = strips, depth guide, ComfyUI, `finchase.py 584`. The flip uses `work/flip.sh` and `finone.py 335`.
- `work/lf/one.npz` and `work/spinF.vdb`, `mistF.vdb`, `cloudF.vdb` are built for ONE frame at a time, now 584 with sun turn -4. For another frame run `landone.py FRAME`, `airone.py FRAME SUNTURN`, then Blender with `airvdbF.py`. The flip's copies are `one335.npz` and `*_335.vdb`.
- Move `work/final1`, `work/final1d` and `work/ref1` into `old/` before a new finish.

## Logs, the raw material for the skill

- `LESSONS.md`: prompt, mistake, cause, source, ideas, fix, result, rule. Add with `devlog.py lesson ...` when it happens. The first six were written afterwards.
- `DEVLOG.md`: every change and library question. Add with `devlog.py note ...`.
- `log/prompts.jsonl`: the user's exact words. Refresh with `python prompts.py`. It reads one named session file, so **add the new session's file to it after a reset**. A few entries are pasted text or messages from another session.

## Decisions and dead ends

- Ray tracing: pass 1 and the new frames use the same path tracing settings. The feel comes from the sun being about 124 degrees off the camera and clear of mirror glare. `work/glare.py` searches camera and sun together.
- Do not change exposure per shot, add a fill light, or put the sun behind the camera. All three flattened the picture.
- Explosion: the old fireball was only about 32 x 47 x 40 cells. Do not patch its shader again. Next try is a fine simulation on this laptop. Alternative: the JangaFX Mid-Air Explosion, 1.14 GB, which the user must download by hand; their internet is bad.
- Rock joints must be flat planes. Never put a comment in the middle of a line in `groundmat.py`; it has cut live code twice.

## Known faults

- Chase frame against pass 1 (passed anyway; aim past it): flatter, no long valley view, darker overall (median 78 against 125), less haze and ice, F-22 small, dark and a little soft.
- Shot 12's new camera is checked at frame 584 only. The previous camera lost both jets by frame 612.
- Frames around 595 to 612: the F-22's nose points down the frame, so the balloon reads as a dive. Frames around 530 to 557: the F-22 is a speck.
- Fixes made on single frames are not yet carried to all 13 shots.
- Motion blur is .03 on stills; the library asks .3 to .5 for film.
- `CREDITS.md` links and better sounds are still to do. So is the bare-Claude comparison.

## Rules easily missed

- Ask first: any push, upload, long render, spending, or deleting.
- One heavy job at a time; keep the GPU heat guard. Clip target is 1920x1080, about 8 hours at most.
- F-22 pilots wear the F-35 helmet. That is the user's standing order, not a library choice.
- Never open `worker/.dev.vars`. Leave `apps/studio` untouched.

## Immediate next step

Start the pilot view (shot 9): look up cockpit, helmet and lighting records first, run one 960-wide test, and use the same sun check.
