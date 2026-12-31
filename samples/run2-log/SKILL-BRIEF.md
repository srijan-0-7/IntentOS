# Build brief: the Intentos skill, first version

Approved by the user on 1 January 2027 ("ye build it but in a fresh chat"). Written after reading LESSONS.md, every judged entry in the jet film log and RUN2-LOG sections 3 to 14.

## Goal, in the user's words
- "the best available 3d/gamedev skill in the market", it "must surpass them in output and performance and results". For "various prompts", not one scene.
- Reach the outcome in one shot on average. The loop of making, noticing and fixing happens inside, on cheap previews.
- "blender mcp will be a part of the skill, not a competition."

## First version: one prompt to a realistic action scene (cutscene)
1. Blender: live through Blender MCP when connected, in the background for tests and long renders. Both must work.
2. Unreal through Epic's own skill is stage 2. Playable games are not promised yet.
3. Checks at least as strict as Cook and Cinematic City ([RIVALS.md](RIVALS.md)).
4. Our core: real models, real movement, the fix-it library.

## What the evidence says
| Evidence | So the skill must |
|---|---|
| Plans with our rules and the book lost 8 to 1 to plain Claude (weak test, user skimmed) | Be small. Tools and blocking checks, not chapters of advice. Knowledge is looked up only when needed |
| Written orders were broken again and again; `biblecheck.py`, which refuses to render, worked | Make each gate a program with an exit code |
| Lesson 10 is still open: lookups stop during the fix loop | Require a lookup for every look change, not once per shot. **Nothing enforces this yet** |
| Both films: stills impress, movement is stiff | Pass movement in grey first, against a real clip, frame by frame |
| Every big jump came from a sourced model or the user's reference | Search first, and ask for references at the start |
| The builder always passed its own work; the user found the faults | Use a judge that did not build it and sees only pictures and the brief |

## The gates, in order
1. **Intake, once:** watch or play, look, feeling, own files or references, computer. Each has a default.
2. **Brief:** the seven questions in ARENA-PLAN.md, one page.
3. **Asset ledger:** each visible thing has a row: source, link, licence, closest camera distance. No real model for a close-up means cut the shot.
4. **One still at full quality**, beside a real photo.
5. **Grey movement**, beside a real clip.
6. **Every shot, one full-size test frame**, first and last frame of each cut.
7. **Rough cut with sound**, separate judge, fix, repeat up to a limit.
8. **Order ledger:** each user request has a picture proving it. Exceptions are the first line of the report.
9. **Long render** only after the user's yes and after 1 to 8 pass.

## Checks to turn into scripts (each one was a real failure)
- Movement: a main body part nearly still for over 0.5 s; repeats on a fixed beat; joints peaking together; a fast vehicle that slows or stops; a perfectly steady camera.
- Close to the lens: too few faces, simple shapes, small textures.
- A look change whose target is missing must stop, not pass silently. After an edit, compare the areas that should not have changed.
- One test frame of every shot that shares a changed function.
- Cuts: smeared frames each side. Joins: missing or damaged frames.
- Render: card load after one minute (ours sat at 0 to 4 percent at low priority), memory, heat during frames, charger, resume, honest time from one frame per shot.
- Light: one sky, one key, fixed exposure, sun-to-camera angle. No fill lights in place of a cause.
- Supplied footage: the composite never shows less detail than the clip.

## Reuse
`C:\scene-test\jets\`: `biblecheck.py`, `devlog.py`, `final.py` (render queue), `opcam.py` (human camera), `alive.py` (idle body movement), `rooster/sleeve.py` (cloth), `hero3fx.py`, `endhit.py`, `soundmix.py`. Library: `C:\scene-test\library\The-Last-Metre\` (`START.md`, `bible.py`, `scripts/find_models.py`, `verify_assets.py`, `flight_check.py`). They are tied to this film, so make general versions and leave the originals alone.

## Test
1. Scripts: feed each one a known-bad example from the logs. It must fail. Then a good one. It must pass.
2. Five unlike prompts, one try each, same model and computer, against plain Claude, Cook, Cinematic City and both Blender packs. Nobody helps any side.
3. The user judges **clips, blind**. Never plans or documents.
4. "Best" is claimed only at 8 wins out of 10. If it loses, fix the method, not that scene.

## Rules in force
- Bible first for every step (`C:\intentos\CLAUDE.md`). Say when it has no answer.
- Commit nothing in `C:\intentos`, no push, upload, spending or deleting without a clear yes. Leave `apps/studio`. Never open `worker/.dev.vars`. Ask before large downloads: the internet is bad.
- Free-to-download models and real brands are fine for this personal project (29 December 2026). This replaces the older "refuse non-commercial" line in RUN2-LOG section 9. A public release needs its own licence check.
- Short, plain replies. Clips, not documents.

## Open, and not to be guessed
- **Who wrote The Last Metre, and may its text be public?** Until the user answers, keep its text out of the skill folder and read it from its own path.
- An AI judge has never been tested on known faults (step 4 of NEXT-STEPS.md).
- Install into the user's Claude skills folder: ask first.
