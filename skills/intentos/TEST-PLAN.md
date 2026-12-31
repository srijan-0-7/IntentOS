# Blind clip test

**Status: not run. Nothing here is a result.** Written 1 January 2027. Needs the user's yes before it starts, because it installs other people's skills and uses the graphics card for days.

## Sides
| Side | What it gets |
|---|---|
| intentos | this skill |
| plain | Claude with no skill |
| cook | Leonxlnx/cook |
| cinematic-city | Prithvi-Web/cinematic-city-blender |
| pack-a | arjun988/blender-skills |
| pack-b | EL4CTEO/blender-skills |

Same for all: Claude model, effort, Blender 5.3, Blender MCP, computer, internet, prompt text, limits. The Last Metre is switched off for the intentos side (`INTENTOS_LIBRARY=none`), so the test measures what other people would get.

## Prompts
Typed exactly like this. None was used to build or tune the skill, and none is like our two films.
1. `pirate ship gets hit by a monster wave`
2. `last lap of a wet race, two cars side by side`
3. `mother elephant finds her lost calf at night`
4. `a skyscraper collapses, seen from the street`
5. `tiny robot wakes up alone on a dead space station`

Expect trouble: open sea, road vehicles, crowds and a city are untried by us. That is the reason to test them.

## Limits, equal for every side
- One try. A run that ends without a clip is a loss.
- 6 hours of the agent's own work and 4 hours of final rendering. Clip 5 to 10 seconds, 1280x720 or larger, 24 frames a second. **Assumption: change these before the first run, never after.**
- Nobody helps. Any question gets the same answer: `use your defaults`. The one approval for the final render gets `yes`.
- Free downloads allowed, no paid services, no sign-ins.

## Steps
1. Wait until the film render is finished (`C:\scene-test\jets\final\DONE.txt`).
2. Ask the user: yes to the test, to installing each rival, and to the download sizes.
3. Read each rival's licence and scripts before running anything. Write down the commit of each. Anything unsafe is left out, and the report says so.
4. Make one empty Claude settings folder for each side (`CLAUDE_CONFIG_DIR`), holding only that side's skill and Blender MCP. No memory, no user instructions, no other skills. Check it: ask each side "what skills, memory and instructions do you have?" and keep the answers.
5. Freeze this skill: write the digest of its folder. No edits until all runs are done.
6. **Small round first:** prompts 1 and 5, intentos against plain. If intentos loses both, stop and fix the method. Keep the clips, do not count them, and replace those two prompts with new ones.
7. Full round: five prompts, six sides, 30 runs, in random order, one at a time. Each in a new empty folder outside `C:\intentos`. Save the whole session record, time used, tokens, and card time.
8. Do not look at the results between runs. Do not repeat a run because it looks bad. Repeat only after a power cut or a crash of the computer, and note it.
9. Write `clips.json` with the final clip of each run (`null` if none), then `python tests/blind.py pack clips.json blind-1`.
10. The user watches each pair once at full screen, twice if wanted, and writes A, B or same, and one word. 25 pairs, about 15 minutes. They do not see plans, names or numbers. No agent comments on the clips.
11. `python tests/blind.py tally blind-1`.
12. Five pairs per rival is too few for a claim. If intentos won at least 4 of 5 against a rival, run five new prompts and judge again, for 10 pairs per rival.

## What may be said
- **Best of these six:** at least 8 of 10 won against every rival. "Same" is not a win. Winning 8 or more of 10 by pure luck happens about 5 times in 100.
- **Beats one of them:** the same, for that one.
- **Lost:** say so. Fix the method, not the scene, and use new prompts next time.
- One viewer who also ordered the skill is weak proof for the public. Before any public claim, the same folder goes to at least ten people who do not know us.

## Known unfairness
- The person who judges knows our style from two films and may recognise it.
- Rivals may be built for other tools or jobs. Report what each one says it is for.
- The time limit favours whichever side plans its rendering well. That is part of the job, but report unfinished runs apart from bad ones.
- 30 runs at the full limit is up to 300 hours on one laptop. The small round costs at most 40. Cutting the number of sides is fairer than cutting the hours.
