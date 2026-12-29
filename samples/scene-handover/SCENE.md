# 15 seconds: the lantern

**What the user said:** "make me a jurassic world scene, 15 seconds"

**What it means:** the feeling of that kind of film: something enormous is near, and you know it before you see it. Everything is original. No film names, logos, music, characters, or copies of a film's shots.

**The idea in one sentence:** a dropped lantern in the rain is the only warm light in the jungle, and we watch it notice the dinosaur before we do.

**Delivery:** a real-time page at 1920 x 1080, 60 fps on an RTX 3070 Ti laptop. It plays 15 s, fades and loops. Sound starts on a click. `?t=8.2` freezes at that time and `window.seek(t)` jumps there; the same time always gives the same frame.

## 1. The shots

| Time | Camera | What happens | What we hear |
|---|---|---|---|
| 0.0-3.2 | 35 mm, 20 cm off the mud, slow push | Rain. A lantern on its side by a three-toed footprint filling with water. At 1.3 and 2.6 s rings cross the water, and the flame shivers a moment later | Rain, insects. Two thuds felt more than heard. After the second, the insects stop |
| 3.2-6.2 | 24 mm, wide, almost still | River clearing, mist, black wall of trees. At 3.9 s small flying reptiles burst out. Treetops part in a line that moves towards us. No dinosaur yet | Wings, wood cracking, coming closer |
| 6.2-10.8 | 40 mm, low, looking up, handheld | A foot lands in the lantern light and mud squeezes out. Ferns bend. Lightning at 8.1 s shows the whole outline for four frames. The head lowers into the warm light, steaming. The eye finds the lens at 10.2 s | Weight, breath, water running off skin. Near silence at 10.2 s |
| 10.8-13.8 | 28 mm, close, shaking | It inhales for half a second, then roars. Jaw, throat, spit, drops on the lens. Its breath flattens the ferns and the flame | The roar, built in layers |
| 13.8-15.0 | Same, locked off | The lantern dies: white-yellow, orange, dull red, black. The last thing left is the reflection in its eye. It blinks | One drip |

**Rules of the picture**
- Two light colours only: cold blue-grey moonlight (about 7500 K) and the warm lantern (about 1900 K). The creature belongs to the cold until it enters the warm.
- The brightest thing is always where we should look. At least a third of every frame is near black but never empty: silhouettes read against mist.
- Show scale: raindrops, ferns, a 30 cm lantern, a 5 m creature.
- Hold still before every big moment. No camera moves without a reason.

## 2. Tools, all free

- Blender 5.3 at `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`: sculpt, skin, rig, animate, bake, export GLB. Python only, no clicking. numpy and openvdb are included, scipy is not. EEVEE is the only render engine listed at factory startup; enable the Cycles add-on for baking.
- three.js 0.188 `WebGPURenderer` with TSL (MIT). WebGPU is confirmed on this machine. These ship inside `three/examples/jsm/tsl/display`: `SSGINode`, `GTAONode`, `SSRNode`, `SSSNode` (contact shadows), `GodraysNode`, `TRAANode`, `DepthOfFieldNode`, `MotionBlur`, `BloomNode`, `FilmNode`, `Lut3DNode`. Read the top of each file before using it; do not guess its arguments.
- `@dgreenheck/ez-tree` (MIT), `simplex-noise` (MIT), `meshoptimizer` (MIT), `@gltf-transform/cli` (MIT), Web Audio.
- Playwright's Chromium to look at the result, with `--enable-unsafe-webgpu`.
- Optional: up to 150 MB of CC0 ground, bark and rock textures and one night sky from polyhaven.com or ambientcg.com. Record each in CREDITS.md. No ready-made creatures, animations, sounds or film material.

## 3. What to use, where, and how to know it worked

### Creature (most of the effort goes here)
| Technique | Where | Seen when |
|---|---|---|
| Signed distance shapes, then surface extraction (marching cubes or voxel remesh) | Blend skull, neck, ribcage, thighs, tail from anatomy, not tubes. Skull has brow ridges, nostrils, jaw muscle, gum line, uneven teeth | The black silhouette alone reads as a large predator |
| Retopology and baking | 40-60k triangles in game; bake normals, ambient occlusion, curvature and thickness from the dense sculpt | Scales catch side light, with no faceting |
| Scale pattern | Voronoi cells sized by body area: large on the back, fine round eye and mouth, stretched along folds | No visible repeat on the neck |
| Skeletal animation | About 45 bones, 4 weights each: spine, neck, jaw, eyelids, toes, 10 tail bones | Knees, ankles and jaw bend without collapsing |
| Foot locking (two-bone IK) | Feet pinned while they carry weight | Zero sliding in the 6-9 s foot shot |
| Weight | Hips drop after contact, chest lags, head steadies itself, one step takes 1.1 s | It looks like 6 tonnes, not a lizard |
| Spring bones | Tail tip, throat skin, belly; fixed step, damped | They settle about 0.4 s after a step |
| Corrective shapes | Jaw open, throat full, neck bend, ribs breathing | The roar changes the neck, not only the jaw |
| Skin shading | Wetness lowers roughness in creases and along the back; thin skin glows slightly against the lantern | It looks wet, not plastic |
| Eye | Separate cornea, slit pupil that tightens in light, tear line, small quick jumps, third eyelid | The 10.2 s frame works as a poster |

### World
| Technique | Where | Seen when |
|---|---|---|
| L-systems / ez-tree | 4 tree types, 3 ferns, vines, buttress roots; three seeds each | No twins side by side |
| Poisson disk sampling | Tree, fern, rock and litter placement; radius by size, density by wetness and slope, clear path for the creature | No clumps, grid or gaps |
| Instancing, detail levels, culling | All plants; cards beyond 40 m | Under 3 million triangles drawn |
| Triplanar mapping | Rocks, bank, roots | No stretching on steep faces |
| Parallax occlusion mapping | Mud within 4 m of the camera, 24 steps at most, with self-shadow | The footprint has depth when the camera moves |
| Height blending | Mud, leaves, stones, water | Leaves sit in the mud, not under a fade |
| Flow maps | River and run-off, two phases blended | Water bends round rocks without pulsing |
| Wind and bending | Three layers: trunk, branch, leaf; a moving push field from the creature | Ferns part before the leg and spring back |

### Things that move by themselves
| Technique | Where | Seen when |
|---|---|---|
| Fluid simulation | Shallow-water height field, 256 x 256, on the GPU, for the footprint puddle: two thuds, plus raindrops. Not a full 3D fluid | Rings reflect off the footprint's edge |
| GPU particles | 60k rain streaks, 8k splashes, 3k leaves, 2k spit and mud, all in compute | Rain is lit by the lantern and hidden under leaves |
| Boids | 60 flying reptiles, startled away from the creature's position | They scatter, not a neat flock |
| Soft smoke | Breath and mist as lit, depth-faded volumes or sheets | No hard edges where mist meets trees |
| Blackbody radiation | Lantern colour comes from temperature: 1900 K falling to 900 K from 13.8 s | It goes yellow, orange, red, black; not a plain dimmer |

### Light and picture
| Technique | Where | Seen when |
|---|---|---|
| Global illumination | `SSGINode` for bounce, plus a baked or probe base so light does not vanish off screen | Warm lantern light on the underside of the jaw |
| Ambient occlusion, contact shadows | GTAO at half size; SSS near the lantern | Feet and leaves touch the ground |
| Shadows | Moon: cascades. Lantern: one shadow light. Lightning: reuse the moon | Fern shadows swing over the skin |
| Volumetric fog, light shafts | Height fog everywhere, shafts at the clearing | The outline reads at 8.1 s |
| Reflections | `SSRNode` on water and wet mud, sky fallback | Lantern and eye reflect in the puddle |
| Clean edges | TRAA with correct motion for skinned and swaying things | No ghost trails behind the head |
| Lens | Depth of field on the focus target, slight motion blur, bloom only above white, drops on glass at 11-13 s, light grain | Nobody notices any of it |
| Tone and grade | AgX or ACES, one grade for all shots, exposure keyed per shot | All five shots look like one film |

### Sound, made in code
Rain bed, insects that stop, sub-bass thuds at 28-40 Hz with a mud slap, breath from filtered noise. The roar is at least four layers (low growl with slow pitch wobble, rough mid tone, breathy hiss, late jungle echo), quiet before, never clipping.

### Deliberately left out
- **Behaviour tree:** nothing here makes a decision; a timeline does it better. Use one if this becomes a playable level.
- **Full 3D fluid, path tracing, cloth, crowds:** cost a lot and would not show in these five shots.
- Any item above that costs more than 2 ms and cannot be pointed at in a frame.

## 4. Frame budget at 1080p: 16.6 ms

Shadows 2.5, main picture 4.5, bounce light and AO 3, fog 1.5, particles and water 1.5, reflections 1, clean-up and lens 2. Spare 0.6. Measure with GPU timestamps. If over: halve the size of bounce light first, then fog, then rain. Never cut the creature's skin or shadows.

## 5. Order of work, and the gate for each stage

1. **Grey boxes.** All five shots, cameras, cuts and thuds with plain shapes. *Gate: tense with no detail at all.*
2. **Creature.** Silhouette, sculpt, rig, walk, head turn, roar. View it alone on grey from four sides. *Gate: black outline reads at once; feet do not slide.* Return here if it looks like a toy.
3. **World and light.** Plants, mud, water, two lights, fog. *Gate: shot 2 is a good picture before anything moves.*
4. **Life.** Puddle, rain, flock, bending ferns, breath, spit, lantern.
5. **Lens and sound.** Bounce light, reflections, clean edges, grade, then the full mix.
6. **Review.** Below.

## 6. Review: look, then fix

Capture frames at 0.5, 1.4, 2.8, 4.1, 5.6, 6.6, 8.1, 9.4, 10.2, 11.2, 12.4, 13.9, 14.3, 14.8 and put them on one sheet. Also capture 12 frames in a row at 6.6 and 11.2 to check motion. For each frame write what is wrong as if a stranger made it, fix the worst three, and repeat at least three times.

It is not finished if:
- the dinosaur looks like plastic, rubber, a tube, or a toy, or stands in a T-pose at any time
- a foot slides, goes through the ground or floats
- any frame is so dark that the subject is lost, or evenly grey
- plants repeat visibly, or stop in a straight line
- the roar is only an open mouth
- there is a stall longer than 50 ms after loading, or an error in the console

Finish with: how to open it, average and worst frame time, what was cut and why, and the three weakest things left.
