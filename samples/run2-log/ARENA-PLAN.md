# Arena plan: any prompt, not one dinosaur

**Status:** a plan. Nothing here is built. Everything is a proposal unless marked as known from run 2.

## The idea
Do not write a recipe for each prompt. Ask the same questions every time, and let the agent research the answers for this prompt.

### Seven questions for every prompt
1. **Moment:** what is the one thing people will remember?
2. **Hero:** who or what is it about?
3. **Movement:** how does the real thing move, and where can that movement be sourced?
4. **Giveaway:** what makes this kind of scene look fake? Write the list before building.
5. **World:** what reacts to the hero, in the same shot?
6. **Source:** what already exists, for models, movement, surfaces and sound?
7. **Bar:** which reference must it stand next to?

The answers become the checks. That is what makes the method general.

## The same method on three prompts
| | Jurassic scene | "Top Gun game cutscene" | "GTA 6 but Dubai cutscene" |
|---|---|---|---|
| Hero | Living creature | Machine | People, cars and a city |
| Moment | It notices us | A pass so close the camera shakes | The city opens up as the car comes over a rise |
| Movement | Weight, breath, muscle | Banking before turning, G-force, tiny corrections | Walking, gestures, faces, car suspension, traffic |
| Giveaway | Frozen hips, smooth sine movement | No sense of speed, a jet that slides like a toy | Stiff people, dead eyes, empty streets, clean cars |
| World reacts | Trees break, mud sinks | Vapour, heat haze, spray, cloud torn open | Dust, reflections, crowd turning, palms moving |
| Main sources | Models, animal motion | Aircraft models, sky and cloud data | Map data, building kits, human motion capture |
| Difficulty | Hard | **Easiest of the three** | **Hardest:** people and a whole city |

Named games and films are a **feeling to match**. **Real brands and real places are welcome** (user, 29 December 2026): a Dubai scene should have real supercars and the real skyline.

## Craft packs
Small, reusable knowledge, loaded only when the prompt needs it: **creature, human, vehicle, aircraft, city, nature, weather and water, destruction.**

Each holds four things: where to source, how it moves, what gives it away, how to check it. "GTA 6 but Dubai" loads human, vehicle and city. The Jurassic scene loads creature, nature and weather. If no pack fits, the agent answers the seven questions from research.

## Always the same, whatever the prompt
1. Answer the seven questions.
2. Source, and record every search.
3. Grey version with movement and timing.
4. A judge that did not build it finds faults. Fix and repeat, up to a limit.
5. Light, surfaces, effects and sound.
6. Judge again, on a small complete version.
7. Every order proven, every exception stated. **Only then** the long render.

Steps 2, 4 and 7 are programs that block, not advice.

## Cutscene first, then playable
| Stage | What it adds | Status |
|---|---|---|
| 1. Cutscene | Everything above | One attempt, with heavy user help |
| 2. A place you can move through | Live engine, frame rate, controls, collisions | Not tried |
| 3. A real game | Rules, goals, enemies, balance, feel | Not tried |

Stages 2 and 3 reuse the questions, sourcing, packs and judge. They need their own engine work and their own tests. Do not promise them until stage 1 works.

## How we find out cheaply
1. **Judge test.** Clips of unlike kinds, good and bad, with known faults. Can an AI find stiff movement by itself? If not, redesign.
2. **Paper test.** Give the seven questions ten very different prompts. Are the answers specific and right? No rendering.
3. **Grey test, aircraft.** The least like the dinosaur, and the easiest. Shows whether the method travels.
4. **Grey test, city with people.** The hardest. Shows where it breaks.
5. **One full render** of whichever passes.

**Stop rule:** if a test fails, fix the method, not that one scene. A fix that only helps one prompt does not count.

## Known limits
- People are the weakest spot for free assets and for AI-made movement.
- The result cannot look better than its weakest visible asset.
- It depends on the user's computer and coding agent.
- One shot "on average" has to be measured across many prompts. One good film proves nothing.
