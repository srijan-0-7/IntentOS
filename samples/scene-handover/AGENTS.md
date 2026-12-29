# Read this first

The user said one line: "make me a jurassic world scene, 15 seconds". SCENE.md is what a senior game team would hear in it.

1. Read all of SCENE.md before writing code.
2. Every decision is already made. Do not ask questions; where something is open, choose, and list it at the end.
3. Build in the stage order. Each stage leaves a scene that plays from 0 to 15 s, so stopping early still leaves something whole.
4. Judge the pictures, not the feature list. A technique nobody can see on screen is cut.
5. Helper agents are allowed. Give each its own files: creature (`creature/`), world (`src/world/`), effects (`src/fx/`), sound (`src/audio/`). The lead owns the timeline, camera, light and final picture.

## Keep the computer safe
- One heavy job at a time: never render in Blender while the browser scene is running.
- Blender runs in background mode with `--factory-startup --threads 8`. Keep any one mesh under 3 million faces.
- The laptop has 16 GB of memory and an 8 GB graphics card, about 3 GB of which is already used. Keep the scene under 2.5 GB of graphics memory.
- No endless loops in shaders. Cap every march, search and particle count.
- Open one browser at a time and close it. Stop only programs you started, by their own process id. Install nothing system-wide.
