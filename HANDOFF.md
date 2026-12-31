# Handoff: canyon jet film (updated 2027-01-01)

**Now:** v3 was approved and the 1080p final is rendering (see the last section; it was resumed on 1 January at 01:08). The Intentos skill is a separate job in its own chat: `samples/run2-log/SKILL-BRIEF.md`.

**Goal and status.** Photoreal canyon dogfight, the test for Intentos. Finished preview: `C:\scene-test\jets\clips\canyon_preview_v3.mp4` (38.2 s, 1280x720, sound included). Approved by the user, who then said yes to the 1080p render.

**Active state.** Repo `C:\scene-test\jets`, branch main, everything mine committed. Nothing committed in `C:\intentos`.
- Picture frames: `work/prev4` (main shots), `work/h3full2` -> `work/h3fin2` (first blast), `work/ins/*` (six inserts and `r_roo`).
- Rebuild: `python hero3fx.py work/h3full2 work/h3fin2`; `python soundmix.py`; `python join3.py work/prev4 work/h3fin2 work/pic.mp4 1280`; `python filmmux.py work/pic.mp4 clips/NAME.mp4`.
- Rooster's arm: `rooster/bake.py` (left), `rooster/cloth_prep.py`, `rooster/sleeve.py` (cloth solver, 2 threads only), output `work/roo_left.npz` and `hero/roo_left.blend`.
- Sound: `soundmix.py`, by the side session, from the user's Maverick audio and three supplied sounds. Nobody has listened to it.

**Known weak points.** Harness strap lifts at Rooster's shoulder in his last frames; his chest straps still dark; small green reflection under his mask in the close-up; Maverick's hose is beige (supplied model); Missile_Flyby clip unused; hand-on-stick and eye close-ups cut (no stick model).

**Decisions and dead ends.** No exposure change per shot, no fill lights. Nothing built from simple shapes near the lens. Blender's own cloth was far too slow for the sleeve. Test every shot that shares a changed function before queueing. Do not move frames while a join is running.

**Next step.** See the last section.

## 1080p final render: stopped on request 31 Dec 2026, resumed 1 Jan 2027
- 61 of 845 frames saved in `C:\scene-test\jets\final` (all checked: readable, 1920x1080). Resume: `C:\scene-test\jets\RESUME_RENDER.bat`; finished frames are skipped.
- `final.py`: pilots and launch 32 samples, chase/blast 16 (`final/fast.json`), no tiles, above-normal priority (below-normal left the card idle).
- Next: check shimmer on the first second of shot 7; when DONE: hero3fx on `final/h3`, join3 at 1920 (its insert folder is hard-coded to `work/ins`, needs `final/ins`), soundmix, filmmux, check, send.
- `final/slow` = old 64-sample test frames, not for the film. Blast may stay as the enlarged preview if time is short.
