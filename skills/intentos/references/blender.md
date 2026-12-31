# Working with Blender

Two ways in. Use both: live for building and looking, background for anything long or repeatable.

| | Live, through Blender MCP | Background |
|---|---|---|
| For | building, posing, looking, small edits | probes, test frames, simulations, long renders |
| How | the `blender` tools, mainly the one that runs Python in the open file | `blender -b scene.blend --python script.py -- arguments` |
| Danger | edits live only in memory; the chat can cut out; the window holds card memory | opening a file can drop the graphics card setting |

No Blender MCP connected: do everything in the background and look at pictures you render. Do not install it without asking.

## Live
1. Look first: list objects, materials and what is selected. Never assume a name.
2. Load the helpers, so a wrong name stops you instead of doing nothing:
   ```python
   import sys; sys.path.insert(0, r"SKILL/scripts")
   import bl_tools as T
   mat = T.material_of(T.must(bpy.data.objects, "Pilot"), "vest")
   T.set_input(mat, "Principled BSDF", "Roughness", 0.6)
   ```
3. Keep each call small. Return numbers, not long prints.
4. **Save after every change.** `look.py` watches the saved file. Unsaved work is invisible to every check.
5. Measure without leaving Blender: `import probe; probe.measure(r"PROJECT")`.
6. Before a background render: save, then close the live scene or free its memory.

## Background
- Movement track and scene numbers: `blender -b scene.blend --python SKILL/scripts/probe.py -- PROJECT`
- Frames: `blender -b scene.blend --python SKILL/scripts/bl_render.py -- --dir OUT --frames 0,28,57 --shots intentos/shots.json`
- Always through `bl_render.py` or `bl_tools.gpu_on()`. It picks the card and stops if there is none.
- Name the cameras with timeline markers, one per shot, on whole frames.
- Downloaded .blend files can hold scripts. Do not turn on automatic script running for files you did not make.

## Settings that worked for us
Starting points from two films on an 8 GB laptop card, not laws.
- Cycles, 8 bounces, denoised, AgX. 1920x1080: 16 samples for fast wide shots, 32 for close shots. 1440p stills: up to 256.
- No tiles when the frame fits in card memory: 83 to 143 seconds a frame instead of 370 to 980.
- Shutter 0.3 to 0.5 for film.
- Small textures for far things; full size only near the lens.

## The render plan
`intentos/render.json` holds one job per shot. Command for each:
`["C:/Program Files/Blender Foundation/Blender 5.3/blender.exe","-b","scene.blend","--python","SKILL/scripts/bl_render.py","--","--dir","{dir}","--frames","{frames}","--shots","intentos/shots.json"]`
The queue keeps finished frames, pauses inside a frame when the card is hot, stops if the card sits idle, waits for the charger, and writes `RESUME_RENDER` to double-click after a restart. Start it outside the chat app for long renders: an app restart killed ours twice.

## Joining
Check the final frames with `cuts.py`, then join with ffmpeg at the film's own frame rate, once, from the full-size frames. Do not join from an earlier compressed video. Listen to the sound on speakers: measuring is not hearing.
