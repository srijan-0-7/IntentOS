---
name: intentos
description: Turns one plain prompt into a finished, realistic 3D action scene or cutscene in Blender, with real models, movement matched to real footage, and checks that stop bad work before the user sees it. Use when someone asks for a cinematic scene, cutscene, film shot, chase, fight, crash, creature, explosion, aircraft, vehicle or disaster scene, "make it look like a AAA game or film", or wants a Blender animation that looks real, with Blender MCP or with Blender in the background. Not for playable games, stylised cartoons, product renders or single 3D-print models.
---

# Intentos

One prompt in, one finished clip out. The making, noticing and fixing happens here, on cheap previews. The user should not be the one who finds the faults.

**The gates are programs. If one fails, stop and fix that. Never explain a failure away, edit a check, or fill a record with something you did not do or see.**

## Start

1. `S` below is this skill's `scripts` folder. Work in a new project folder; all records go in its `intentos/` folder. Run everything from the project folder, or set `INTENTOS_PROJECT`.
2. Read [references/blender.md](references/blender.md) before touching Blender. Read only the packs you need from [references/craft-packs.md](references/craft-packs.md).
3. Each script explains its own files: open the top of the script before writing its record.
4. `python S/gate.py` runs every gate in order and stops at the first that fails. Run it whenever you are unsure where you are, and after any reset.

Before asking the user anything, find out what the computer can do: graphics card and memory, Blender version, whether Blender MCP is connected, disk space. Ask before installing anything, spending, or any large download.

## The nine gates

**1. Ask once.** One message, with a default for each: to watch or to play? realistic or not? what should it feel like? any models, clips, pictures or sounds of your own? The last one matters most: our biggest jumps came from the user's own files. If there is no answer, take the defaults and list them. If they want to play it, say this version only makes scenes to watch.

**2. One-page brief.** `brief.py new`, fill it, `brief.py`. The giveaway list is written before building: what makes this kind of scene look fake? Every item on it must be looked for later.
Record every request, starting with the prompt itself, in the user's words: `orders.py add "..."`. Do this for every later message too.

**3. Real things first.** `assets.py`. Search before making. Open the file and look at it; a listing proves nothing. A row for everything visible, background included, and a row for the movement source: a clip, motion capture or measured data.
Made in code is for water, weather, dust and other things that must react. Nothing made from simple shapes goes near the lens: find a model, move the camera, or cut the shot.

**4. One still.** The most important frame, full size, final quality, beside a real photo (`still.json`). Order: shape in grey, then light, then surface, then effects. No movement work until it passes.

**5. Movement in grey.** No materials, no effects. Turn the reference into frames with `clip.py`. Read the real times off it frame by frame: what moves first, how long, how far. Copy those into the track's `ref`, then animate to them. `probe.py` measures the scene, `motion.py` checks it. Use `opcam.py` for the camera.
- The whole body takes part. One part leads, the next follows late. Nothing swings on a formula.
- Fast things never seem to stop, not even at a hit. What is destroyed keeps its speed.
- The world reacts in the same shot.

**6. Every shot, at full size.** First, middle and last frame of each shot. Open each at 100 percent before `shots.py record`. Then `probe.py`, `lens.py`, `light.py`. Use `footage.py` wherever a supplied clip is placed in the picture. After editing anything shared, remake the test frames of every shot that uses it.

**7. Rough cut with sound.** Whole film, small, real recordings where possible. `cuts.py`, then the judge.

**8. Every order proven.** `orders.py prove` with a frame and where to look. What was not done is recorded as an exception, told to the user, and accepted by them.

**9. The user's yes.** `render.py trial` renders one real frame per shot and gives an honest time. Show the user the rough cut, the time, and the exceptions. Then `gate.py approve "their exact words"`, and `render.py run`. Never write that approval yourself. After the render, `cuts.py` again on the final frames, then join.

## Every change needs its own lookup

This is the rule that was broken most often, so a program holds it.

```
python S/look.py watch "scripts/*.py" scene.blend         once, at the start
python S/look.py ask "wing looks washed out"              the symptom, in plain words
python S/look.py open fix:washed-out-surface              read it in full, run its test first
   ... make ONE change, save the file, render the same frame ...
python S/look.py change kind=look what="..." why="..." record=ID before=a.png after=b.png region=x0,y0,x1,y1
```

- Find the cause before changing anything: switch parts off one at a time.
- It refuses when nothing changed in the picture, or when something outside the region did.
- A weak answer: ask again in other words. No answer: research it, test it, give `source=`.
- The same fix failed twice: change the method, not the numbers. Then take the fallback in the record. Then cut the shot.
- It searches our own [fix list](references/fixes.md), and The Last Metre library when that is on this computer. That library is private: quote its record names, never copy its text into anything you publish.

## The judge

The builder always passes its own work. So gates 4, 5 and 7 need someone else.

1. `python S/judge.py pack still|motion|rough` makes unnamed sheets. One has a fault planted on purpose.
2. Give a **fresh agent** only that folder and "read READ-FIRST.txt, then judge". No history, no reasons, no hints. No agents available: ask the user to look.
3. `python S/judge.py mark ...`. If the planted fault was missed, the round does not count. Otherwise fix what was named, and pack again. After five rounds it stops: tell the user plainly what still fails.

A judge of still sheets can miss stiff movement. `motion.py` is the main guard there. Play the clip yourself too.

## Rules that outrank taste

- One sky, one sun, one exposure. A dark or flat shot is fixed by turning the camera or sun, never by a fill light or brightness. Give a reason in `light.json` for anything else.
- True size at true distance. Never scale something by hand to look right.
- One heavy graphics job at a time.
- Exceptions go in the first line of every report. A wrong guess about time or cause is corrected as soon as it is known.
- Models: note the link and licence of each. Free to download is not free to publish: say so if the user wants to share it.
- Never overwrite the last good version. Copy it first.

## Talking to the user

Short and plain. Show clips and frames, not plans or documents. Interrupt only for: gate 1, a missing thing only they can supply, a cost, and gate 9. When you show something, say first what is weak.

## What is not proven

Built from two films with heavy help from the user. Faces with dialogue, crowds, cities, road vehicles and open sea are untried. No comparison with other tools has been run ([TEST-PLAN.md](TEST-PLAN.md)). Say this if the scene depends on one of them.
