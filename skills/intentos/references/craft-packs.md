# Craft packs

Read only the packs the scene needs. Each has four parts: where to source it, how it moves, what gives it away, how to check it.
**Tried** = used in one of our two films. **Untried** = common knowledge, not tested by us: check it against the reference clip and tell the user it is untested.
If no pack fits, split the subject into parts and borrow each part's pack.

## Creature (tried)
- **Source:** finished sculpt or rigged model, one animal for every shot. Also open the animations inside rejected models: ours held usable clips nobody looked at. Then footage of the nearest living animal.
- **Moves:** eyes, head, neck, chest, hips, tail, in that order. Lift, contact, hips drop, flesh arrives late. Weight shifts even at rest.
- **Giveaway:** still hips, one beat, plank tongue, painted eye, world that does not react.
- **Check:** at least hips, chest, neck and head in the track; contacts marked; close crop of eye and mouth.

## Human (partly tried: seated pilots with covered faces only)
- **Source:** scanned or production character, motion capture or a filmed reference. Real hand and glove models.
- **Moves:** the hand or foot braces first, shoulders lead, the head whips fast, loose gear follows. One pilot's turn: 120 degrees in about 0.23 seconds, read from the clip.
- **Giveaway:** claw hands, tube elbows, faces with nothing behind the eyes, everyone starting together.
- **Check:** palm against the surface it touches; hand length against the face. Open faces and dialogue are untried: say so and prefer helmets, backs, distance.

## Aircraft (tried)
- **Source:** the user's model or a sourced one with separate control surfaces and nozzles. Published flight data for unusual moves.
- **Moves:** bank before turning; the nose leads the path; control surfaces work all the time; vapour only when lift and humidity are high. A stall flip loses half its speed or more: if the film needs it faster, say it is film licence.
- **Giveaway:** sliding like a toy, hanging in the air, identical flames, plain sky with nothing to show speed.
- **Check:** `fast: true` in the track; terrain close behind; true size at true distance, never scaled by hand.
- **Camera:** cockpit 10 to 50 mm, flying alongside 20 to 300 mm, ground 24 to 400 mm. Average shot 2.2 to 4 seconds.

## Vehicle (untried)
- **Source:** real make and model with separate wheels, glass and lamps.
- **Moves:** body rolls out of the turn, dips under braking, wheels steer before the body turns, tyres deform, spray and dust start at the contact patch.
- **Giveaway:** wheels that do not match the speed, floating contact, clean paint, no driver.
- **Check:** wheel turns times circumference equals distance; mark wheels `cyclic`.

## City (untried)
- **Source:** map data for layout, building kits for near blocks, photos of the real street.
- **Moves:** traffic with gaps, people who react, signs, cloth, water.
- **Giveaway:** empty streets, equal window light, no dirt at ground level, repeated blocks.
- **Check:** near blocks pass `lens.py`; look for twins from above.

## Nature and terrain (tried)
- **Source:** laser survey or real elevation, scanned cliffs and rocks, scanned trees of a named species.
- **Moves:** wind decided once for the whole scene.
- **Giveaway:** even scatter, melted cliffs, swirling rock lines, snow in specks, hard edge between ground and object.
- **Check:** causes first (slope, shelter, slides); loose rock rests at 30 to 40 degrees; same still standard as the hero.

## Weather, water, mud (partly tried: rain, puddles, mud, snow)
- **Source:** simulation for what must react; scanned or filmed splashes for what is seen close.
- **Moves:** rings, splash, delay, then ripples. Ground sinks and pushes up a rim.
- **Giveaway:** rain that ignores light, sticks instead of drops, water with no foam or wet edge.
- **Check:** effect alone on black, no visible pattern. Open sea is untried.

## Destruction, fire, smoke (tried)
- **Source:** filmed elements with real transparency beat our own simulations. Ask the user for clips early.
- **Moves:** flash, pressure and dust, fireball, black smoke, debris that keeps its speed, silence, late sound.
- **Giveaway:** smooth balls, pink fog, vanished object, sticker look, no light on the surroundings.
- **Check:** hide the fireball; `footage.py`; the wreck stays in the track.

## Machine or robot (untried)
- **Source:** a model with real joints.
- **Moves:** each motor has a limit; parts overshoot and settle; cables lag.
- **Giveaway:** smooth easing everywhere, no cause for each move.
- **Check:** `subject: "creature"` if it must feel alive, `object` if not.
