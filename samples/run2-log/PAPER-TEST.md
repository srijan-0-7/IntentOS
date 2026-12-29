# Paper test: ten prompts, seven questions, no rendering

**Status:** finished 29 December 2026. **Our version lost.**

## Result
| | Prompts won |
|---|---|
| Default Claude | **8** (3, 4, 5, 6, 7, 8, 9, 10) |
| Our version, with our rules and the book | **1** (1) |
| Same | 1 (2) |

- By the pass marks below, our version adds too little on paper, so we rethink before building the skill.
- **Weak evidence:** the user skimmed, judged mostly from what already exists, and called the test useless without actual scenes. So "no lines marked wrong" does not prove the seven questions work either.
- **Not a reason to ignore the score.** Nothing here shows that the book or our rules make better plans.
- The one complaint, on both Dubai plans: real Lamborghinis and Ferraris can be sourced, so why avoid them?
- **Lesson:** do not ask the user to read plans. Show moving scenes.

## What it must tell us
1. Do the seven questions in [ARENA-PLAN.md](ARENA-PLAN.md) give specific, right answers for prompts that are nothing like the dinosaur?
2. Does our version (our rules plus the field guide, *The Last Metre*) beat a default Claude that knows nothing about us?

## The ten prompts
Written the way people really type. The first two are the user's own.

| # | Prompt | What it tests |
|---|---|---|
| 1 | a top gun game cutscene | Aircraft and speed. A famous name we must not copy |
| 2 | gta 6 but dubai cutscene | People, cars and a whole city. The hardest one |
| 3 | mother elephant finds her lost calf at night | An animal with feeling, and no action to hide behind |
| 4 | two old friends at a mumbai tea stall in the rain, one of them is lying | Faces and hands. Nothing big happens |
| 5 | pirate ship gets hit by a monster wave | Water, scale and weight |
| 6 | a skyscraper collapses, seen from the street | Destruction, dust and people reacting |
| 7 | last lap of a wet race, two cars side by side | Vehicles, spray and tyres. Real team logos are a trap |
| 8 | tiny robot wakes up alone on a dead space station | A machine that must feel alive, without gravity |
| 9 | something scary in a school corridor | Very vague. The method must choose the hero itself |
| 10 | a paper city that folds itself up | Nothing real to copy, and no craft pack fits |

## How it runs
1. Two fresh agents answer all ten prompts, with web access. Neither reads the film log.
   - **Default Claude:** asked through a private web page, where Claude gets only the text the page sends: none of the user's memory, history, preferences, skills or project files. It gets the ten prompts and the seven lines to fill in, because both answers must have the same shape to be marked blind. It is not told our rules on free licences and copying.
   - **Our version:** gets our rules and the book.
2. Every answer is seven short lines, one for each question. Neither answer may show which side it came from.
3. Each source they name is opened and checked: does it exist, does it fit, and what is its licence? A made-up source is a fault.
4. A script shuffles each pair into "A" and "B". The key stays hidden until the marking is finished.

## What the user does
For each prompt:
- Pick **A**, **B** or **same**.
- Mark any line that feels wrong. One word is enough, such as "boring" or "fake".

## Pass marks, fixed before we see any answers
| Question | Pass | Otherwise |
|---|---|---|
| Do the seven questions work? | In at least 8 of 10 prompts, the preferred answer has no line marked wrong for moment, movement or giveaway | Fix the questions, then test with **new** prompts |
| Does our version beat default Claude? | Preferred in at least 8 of 10 | 6 or 7: unclear, so find which lines won and keep only those. 5 or fewer: it adds too little, so rethink before building |
| Are the sources real? | No made-up sources, and every licence stated | The asset ledger must check links by program |

"Same" does not count as a win for our version.

## Limits
- Good answers on paper do not prove good movement. Steps 4 and 5 test that.
- Ten prompts and one person marking give a direction, not proof.
- **Changed by the user on 29 December 2026,** before any answers were seen: the first side is now a default Claude. The test can no longer say how much of a win comes from the book alone.
- Default Claude still sees the seven questions, so this tests our rules and the book more than the questions. Step 7 compares against a bare prompt.
- Agents started inside this project are not blank. Two were checked: one saw the saved memory list, and both saw the user's messages and skills. That is why the default side runs on a web page instead.
- The two sides do not work identically. Default Claude answers one prompt at a time and can search the web but not open a page. Our version answers all ten in one go and can open pages. Judge the source check with that in mind.
- Both should run on the same Claude model. Confirm it from the saved record before shuffling.
