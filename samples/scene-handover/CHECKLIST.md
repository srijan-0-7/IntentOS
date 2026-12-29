# The checklist: everything the user ordered

This outranks SCENE.md wherever they disagree. An item is done only when it can be pointed at in the finished video. Nothing is dropped quietly: if something fails, say so.

## Orders
| # | In the user's words | What it means here | Done |
|---|---|---|---|
| 1 | "make a 15 second scene" | 360 frames, 24 fps, 2560x1440 (the user asked for 1440p) | Yes |
| 2 | "make sure our one is hyper realistic" | Compared with real photographs, not with games | Partly: skin, eye and mud hold up; rain, spit and the wide shot do not |
| 3 | "i dont need 60fps i need aaa quality" | Pre-rendered. The 60 fps page and the 16.6 ms budget are cancelled | Yes |
| 4 | "ray tracing ... do what its meant for" | Every frame path traced on the RTX card | Yes |
| 5 | "DONT WORRY ABOUT TIME I WANT FINE OUTPUTS" | Quality is never cut to save render time | Yes |
| 6 | "ts dinosaur genuinely doesnt scare me" | Scanned-quality sculpts, staged in the dark, real weight | Partly: the user liked the roar and foot thumps, but found the movement robotic |
| 7 | "source figures", "not just dianosaurs whatever u can source" | Creature, trees, plants, rocks, wood, lamp, ground, sky and sounds are sourced | Partly: the flying reptiles were made in code in the first film and replaced with a sourced animated pterodactyl in the flock-1440p videos (29 Dec 2026). Vines are still made in code |
| 8 | "the rain looks ugly too" | Real falling drops, seen only where light catches them | Partly: better, but near drops still look like glowing sticks |
| 9 | "make sure everything compliments" | One wetness, mud, colour and detail level over every model | Yes |
| 10 | "finalize first production later" | Look and motion are locked before the full render starts | Yes; two frames repaired afterwards |
| 11 | "DO NOT BLOW UP MY COMPUTER" | One heavy job at a time, 8 threads, stop at 85 C, resumable | Yes: 87 C at the hottest, computer fine |
| 12 | "use every free and open source tool that helps" | Listed with licences in CREDITS.md | Yes |
| 13 | "fix everything and give me the final result" | One finished video with sound | Yes |

## Techniques the user named
| Technique | Where it shows | Done |
|---|---|---|
| L-systems | Vines and creepers hung on the sourced trees | Yes, 46 vines |
| Poisson disk sampling | Placement of every plant, rock and leaf | Yes |
| Parallax occlusion mapping | Its ray-traced equivalent: real displaced mud | Yes |
| Skeletal animation | Walk, head, jaw, breathing | Yes |
| Spring bones | Tail, arms, neck settling after each step | Yes |
| Triplanar mapping | Mud and wetness laid over every sourced model | Yes |
| Marching cubes | Splash crowns, spit and drips as liquid surfaces | Yes |
| Boids | Flying reptiles bursting out at 3.9 s | Yes. Looked like bats in the first film; sourced pterodactyls in the flock-1440p videos |
| Blackbody radiation | Lamp flame, 1900 K down to 900 K | Yes |
| Flow maps | River current and run-off | Yes |
| Fluid simulation | Footprint puddle rings and breath vapour | Yes |
| Behavior tree | Creature chooses: approach, notice lamp, inspect, find lens, roar. Its output drives the animation | Yes, with planned timings |
| Global illumination | Path traced bounce light | Yes |
| Ambient occlusion | Comes from the same ray tracing | Yes |
| GPU particles | Rain, spray, blown leaves; simulated, then rendered on the card | Yes, simulated on the processor, rendered on the card |

## Techniques the user did not name but the scene needs
"If I knew the terms why would I use a third party prompter." Finding these is intentos's job, not the user's.

| Area | Techniques in use |
|---|---|
| Light | Path tracing, multiple importance sampling, light tree, area and soft shadows, light linking, volumetric scattering, light shafts, rim lighting, motivated key light |
| Materials | Physically based shading, clear-coat water film, subsurface scattering, leaf translucency, normal and bump detail, height blending, cavity darkening, flowing wetness, refraction |
| Creature | Voxel proxy skinning, volume-preserving skinning, inverse kinematics, foot locking, soft-tissue jiggle, breathing, eye darts, blink, pupil response, layered noise so nothing is ever still |
| Eye | Refracting cornea, carved iris, real slit pupil, iris caustics traced through the lens, limbus, tear line, caruncle, plica, third eyelid, micro-saccades, lantern and storm-sky reflections, 100 mm macro |
| World | Micro-displacement, terrain deformation under the foot, instancing, procedural scatter, foliage pushed by leg and roar, trees shouldered aside |
| Water and air | Shallow-water waves, rain ripple fields, splash crowns, thrown mud, spit, saliva strands, jaw drips, simulated breath, drifting mist |
| Camera | Real focal lengths, bladed depth of field, 180 degree shutter motion blur, handheld shake, impact shake, late focus, exposure adaptation after lightning, drops on the lens |
| Finish | AgX tone mapping, white balance, guided denoising, halation, chromatic aberration, vignette, film grain |
| Sound | Real recordings, layered roar, silence before the roar, delayed thunder, jungle echo |

## Left out, and why
| Technique | Reason |
|---|---|
| Upscaling, frame generation, level of detail, streaming, occlusion culling | They buy speed in live games and cost quality. This is pre-rendered |
| Screen-space reflections, light probes, baked light | Cheaper stand-ins for the ray tracing already used |
| Full 3D water simulation | No shot has a body of water that breaks or pours |
| Cloth, hair, crowds | Nothing in the scene has them |
| Ray-traced caustics on the ground | Very noisy, and hidden by the rain-broken mud around the lamp. The eye does have them |
