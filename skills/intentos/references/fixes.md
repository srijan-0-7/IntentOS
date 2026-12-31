# Faults and fixes

From our own logs of two films. `look.py ask` searches this file. Each entry: what you see, how to test for the cause, the fix, what to do if that fails.
"Seen" says how sure we are: **passed** = the user accepted the result, **better** = improved but not judged alone, **open** = not solved.

## Movement

### stiff-body
- **See:** creature or person looks robotic, like a statue with a moving head; stills are good but the clip is stiff.
- **Test:** `motion.py`. Measure how fast the hips and chest turn. In our failed roar the hips turned 0 degrees a second for over 2 seconds.
- **Fix:** whole body takes part. Weight goes back first, ribs fill, chest drops, then neck, then head; tail or hips balance. Take the timing from a real clip.
- **Fallback:** shorter shot; frame closer on the part that does move well. Last: cut the shot.
- **Seen:** better (a pilot's turn timed from a real clip was accepted; the dinosaur was not redone).

### fixed-beat
- **See:** head or limb swings like a metronome, mechanical, monotone.
- **Test:** `motion.py` reports one wave. Ours was a single sine, 7 degrees, 1.35 times a second.
- **Fix:** delete the formula. Copy event times from footage: fast start, long hold, failed starts, uneven gaps.
- **Fallback:** mix many unrelated frequencies (`opcam.mix`) for small life only, never for the main action.
- **Seen:** better.

### joints-together
- **See:** neck and head move as one block; no weight or follow-through.
- **Test:** compare when each joint's speed peaks. Same frame everywhere is wrong.
- **Fix:** eyes, head, neck, chest, hips, tail, each a little after the last. For a whip round: hand braces, shoulders lead, head follows fast, loose gear swings late.
- **Fallback:** delay each child by one to three frames, then adjust against the clip.
- **Seen:** passed (pilot shot).

### jet-seems-to-stop
- **See:** fast vehicle hangs, freezes or looks stopped before or after a hit; weird delay at the impact.
- **Test:** plot its speed on screen time. Hit-stop at 5 percent and slow motion at 26 percent both read as a fault.
- **Fix:** no hit-stop in film. Slowest 56 percent with soft ramps. What is destroyed keeps its speed and loses it to drag, in pieces.
- **Fallback:** no slow motion at all.
- **Seen:** better.

### no-sense-of-speed
- **See:** jet or car slides like a toy, chase feels slow.
- **Test:** hide the hero. Does the background still stream past?
- **Fix:** fly the camera close and low, let the subject gain on the lens, near objects at the frame edge, bank before turning.
- **Fallback:** wider lens nearer the ground.
- **Seen:** better.

### camera-computer-made
- **See:** camera too perfect, rigid, glued to the subject, or shaking in a repeating pattern.
- **Test:** `motion.py` camera part.
- **Fix:** `opcam.py`: the operator sees late, guesses, misses and corrects; shake without a period, stronger near an impact.
- **Fallback:** locked tripod, with the reason written down.
- **Seen:** better.

### idle-body-frozen
- **See:** seated or waiting character looks dead.
- **Test:** cover the face; does anything move?
- **Fix:** breath in chest and shoulders, small weight shifts, head reacts to load and turns, gear hangs and follows late.
- **Fallback:** keep them small in frame.
- **Seen:** better.

### feet-slide
- **See:** feet skate on the ground.
- **Test:** mark contacts in the track; `motion.py` measures the drift.
- **Fix:** lock the foot until it lifts; drop the hips after contact.
- **Fallback:** hide the feet behind ground cover and say so.
- **Seen:** passed (0.0 cm of sliding), but it did not make the animal look alive.

### entrance-is-flat
- **See:** the reveal has no event; hero is simply there.
- **Test:** list what else in the shot moves because of the hero.
- **Fix:** the world reacts in the same shot: something bends, breaks, splashes or turns.
- **Fallback:** cut in later, already moving.
- **Seen:** open.

## Close to the lens

### toy-like-prop
- **See:** looks like a children's game, blocky, polygonal, plastic, Roblox.
- **Test:** `lens.py`, then look at the outline at full size.
- **Fix:** a real model. Nothing built from boxes and tubes goes near the lens.
- **Fallback:** move the camera away. Last: cut the shot. We cut the hand shots.
- **Seen:** passed.

### rubber-arm
- **See:** bent sleeve or elbow looks like a rubber tube; elbow collapses.
- **Test:** bend it to 90 degrees in grey.
- **Fix:** simulate the sleeve as cloth over a hard arm with a bony elbow; extra length only at elbow and cuff.
- **Fallback:** extra loops and a helper bone. Last: frame above the elbow.
- **Seen:** better.

### hand-looks-wrong
- **See:** hand too big, flat, clawed, or passes through the surface it touches.
- **Test:** compare hand length with the face; check the lens distance: a wide lens at 0.8 m drew a glove 1.5 times too big.
- **Fix:** real hand or glove model, palm set to the surface, longer lens from further back (ours: 42 mm at 1.7 m).
- **Fallback:** crop the hand out.
- **Seen:** better.

### hose-or-strap-passes-through
- **See:** cable, hose, strap or tail cuts through the body.
- **Test:** step frame by frame through the fastest part.
- **Fix:** simulate as a rope: fixed ends, constant length, collides with body and arm.
- **Fallback:** shorten it or move the anchor.
- **Seen:** better.

### dead-eye-or-tongue
- **See:** eye like a painted ball, black eye socket, tongue a flat plank.
- **Test:** full-size crop of the eye and mouth at the closest frame.
- **Fix:** separate lens over a carved iris, wet lid line, something bright to reflect, tiny jumps. Mouth parts get bones and a wet layer.
- **Fallback:** keep the mouth shut or the face turned.
- **Seen:** eye better, tongue open.

## Surface and light

### washed-out-surface
- **See:** surface bleached, milky, washed out, pale.
- **Test:** switch layers off one at a time: vapour or haze in front, fill lights, snow, paint gamma. Then measure how close the camera is to the sun's mirror angle.
- **Fix:** the layer that causes it. Ours was a cloud in front of the jet, a fill light, one roughness everywhere and a mirror angle only 10 degrees away.
- **Fallback:** move the camera clear of the mirror angle. Never start with exposure.
- **Seen:** passed.

### flat-light
- **See:** frame feels flat, no ray traced feel, dull.
- **Test:** `light.py`. Sun-to-view angle: 89 degrees looked flat, 124 passed.
- **Fix:** turn camera and sun together until the light rakes across the hero and a dark area sits behind its bright edge.
- **Fallback:** another time of day for the whole scene, not one shot.
- **Seen:** passed.

### grey-veil-haze
- **See:** haze washes the frame grey; no beams, no depth.
- **Test:** look toward the sun and away from it with the same haze. Sun behind the camera at 134 degrees gave a veil.
- **Fix:** sun ahead of the lens, about 30 degrees off, clear of the terrain; thin haze.
- **Fallback:** less haze.
- **Seen:** passed.

### material-edit-does-nothing
- **See:** the code says fixed, the picture is the same.
- **Test:** `diffcheck.py`. Then cast a ray at the pixel to find the real object and material.
- **Fix:** take the material from the object (`bl_tools.material_of`), and stop when a name is missing.
- **Fallback:** a bright test colour to prove what is being edited.
- **Seen:** passed.

### one-roughness-everywhere
- **See:** surface looks like plastic or an old game; same shine all over.
- **Test:** view roughness alone.
- **Fix:** vary by part and history: panels, wet streaks, worn edges, soot from the exhaust. Paint is not metal.
- **Fallback:** scanned material.
- **Seen:** passed.

### black-underside
- **See:** shaded side or cloth crushed to black.
- **Test:** check texture gamma, then the lit colour of the cloth, then what light can reach it.
- **Fix:** correct the colour value or the angle. An extra gamma of 1.95 had crushed our paint; a photo gave 5 to 1 contrast.
- **Fallback:** a reflecting object that belongs in the scene.
- **Seen:** passed.

### neon-tint
- **See:** clothing or panel glows green or red, neon colour cast.
- **Test:** `shots.py record` against the last test frame of the same shot.
- **Fix:** set the strength per shot; turn down lamps near the body. Ours were cut to 12 percent.
- **Fallback:** undo the shared change.
- **Seen:** better.

### rock-like-fingerprints
- **See:** cliff has curly swirling lines.
- **Test:** switch off the noise that bends the joint lines.
- **Fix:** joints are flat planes. Bend the beds, never the joints.
- **Fallback:** scanned rock.
- **Seen:** better.

### copied-forest
- **See:** trees, rocks or crowd look cloned, even, like a carpet.
- **Test:** view from above in flat colour.
- **Fix:** causes first: slope, shelter, slides, water. Then mixed ages, gaps, fallen ones, a real species.
- **Fallback:** fewer, larger groups.
- **Seen:** passed.

### subject-hard-to-read
- **See:** hero lost against the background, dark on dark, hard to read action.
- **Test:** small greyscale picture.
- **Fix:** move the camera so light and dark separate; keep mist behind the hero.
- **Fallback:** rim light from the scene's own sun.
- **Seen:** passed.

## Fire, smoke, impact

### weak-explosion
- **See:** explosion small, soft, flat, smooth balls, orange smoke.
- **Test:** hide the fireball. Is there still light, push, dust and debris?
- **Fix:** filmed or high-quality simulated element with real transparency; light the scene from it; dust ring on the ground; debris that keeps speed; late sound by distance.
- **Fallback:** a finer simulation. Do not patch the shader of a coarse one: after two misses change the method.
- **Seen:** better with the user's own footage. Our own simulations failed twice.

### clip-looks-like-sticker
- **See:** supplied footage looks flat, yellow, cardboard smoke, pasted on.
- **Test:** `footage.py`, clip beside composite at full size.
- **Fix:** read heat from all colour channels, keep soot and red edges, light the smoke from the scene's sun, let near things overlap it.
- **Fallback:** another clip.
- **Seen:** better.

### smoke-like-pipe
- **See:** smoke trail is a smooth tube, sausage, white pipe.
- **Test:** look along its length.
- **Fix:** puffs that wander, swell, tear and fade with age; wind.
- **Fallback:** shorter trail, seen from the side.
- **Seen:** better.

### pink-fire
- **See:** fire trail reads as pink or orange fog.
- **Test:** view heat alone. Even glow everywhere is wrong.
- **Fix:** small hot cores, dark gaps, black smoke between.
- **Fallback:** smaller flame, more smoke.
- **Seen:** better.

### droplets-like-sticks
- **See:** rain or sparks look like glowing sticks or white eggs.
- **Test:** full-size crop near a lamp.
- **Fix:** real motion blur, faded ends, only bright near light. Hot heads small, tail as smoke.
- **Fallback:** fewer, farther from the lens.
- **Seen:** rain open, flares better.

## Cuts, frames, render

### smeared-cut
- **See:** last or first frame of a shot is a blur.
- **Test:** `cuts.py`.
- **Fix:** every cut on a whole frame; blur opens at the first frame and closes at the last (`bl_render.py --shots`).
- **Fallback:** render that one frame with the camera held still.
- **Seen:** passed by holding the camera still. The blur setting is not tested yet.

### shot-renders-nothing
- **See:** frame is black, flat or empty after a code change.
- **Test:** `shots.py`.
- **Fix:** one test frame of every shot that shares the changed code, before queueing.
- **Fallback:** go back to the last recorded version.
- **Seen:** passed.

### render-very-slow
- **See:** frames take many times longer than in the test; card idle, low load.
- **Test:** card load one minute after loading ends. 0 to 4 percent means starved or on the processor.
- **Fix:** above-normal priority, card selected again after opening the file, no tiles when memory allows (ours: 370 to 980 s down to 83 to 143 s).
- **Fallback:** free card memory, smaller textures far away.
- **Seen:** passed.

### card-too-hot
- **See:** card overheats in a long render.
- **Test:** read the temperature during a frame, not between frames. Ours reached 87 inside a frame while the check saw 82.
- **Fix:** `render.py` pauses inside the frame.
- **Fallback:** lower the power limit, with the user's yes.
- **Seen:** pause tested on a stand-in program only.

### ai-pass-melts-detail
- **See:** an AI finishing pass paints faces on helmets, melts switches, blurs weave.
- **Test:** full-size crop before and after.
- **Fix:** mask close hero parts out; half strength on land only.
- **Fallback:** no AI pass.
- **Seen:** passed.

### sound-does-not-land
- **See:** hit feels weak though the picture is right; synthetic noise.
- **Test:** watch it once with sound only.
- **Fix:** real recordings; a short hush before the hit; delay by distance; voices above the bed.
- **Fallback:** fewer sounds.
- **Seen:** better.
