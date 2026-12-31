# Next project: the canyon chase, playable in Unreal

**User, 1 January 2027:** "with unreal our next chase will be make that exact film a1:1 playable story sequence (f22 pilot playable) exact everything, so be ready". Not started. Starts after the 1080p film is finished, in its own chat.

**Order:** the film, 1:1, as a story sequence. The player is the F-22 pilot. Same jets, canyon, pilots, beats, order, sound and look.

## Proposed, needs the user's yes
- The player flies the chase, gun and missile moments inside the same canyon path. The same event triggers the next beat.
- Pilot close-ups, the Su-57's flip and the two kills stay as the film's own shots, running live in the engine and handing control back without a loading break.
- First test: **one stretch, about 20 seconds**, flyable, beside the same seconds of the film. Nothing else until it passes.

## Known limits
- The film takes minutes per frame. A game has 16 to 33 ms, so the look must be rebuilt for live light, not copied across.
- Card has 8 GB: about 6 to 6.5 GB for the game (`card:memory-budgets`). Lumen on High for 60 fps (`card:lumen`). Computer has 16 GB of memory, tight for Unreal.
- Library is WEAK on jet controls and on handing over from cutscene to player. Look again by symptom, then open a case.

## Carries over / must be redone
| Carries over | Must be redone |
|---|---|
| Jet and pilot models, survey canyon, flight paths, cut times, camera moves, soundtrack, filmed blast clips | Materials, trees and snow, light, smoke and fire, cloth sleeve (baked), flight controls, enemy behaviour, detail levels |

## Checked 1 January 2027
- Disk: 429 GB free. A Visual Studio 18 folder exists.
- **Unreal 5.9 is installed:** `C:\Users\srija\Epic Games\UE_5.9`, editor present. It already contains the `ModelContextProtocol` and `Toolsets` plugin folders that Epic's skill uses. A `GameStarter` project exists in `C:\Users\srija\UnrealProjects`. Not opened yet.
- Epic's official skill still has to be added, and its two editor plugins switched on. Ask before installing.
