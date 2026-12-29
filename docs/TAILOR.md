# Website requests: one fitting, one ZIP, one prompt

Every question, choice and preference happens inside Intentos. The user leaves with one ZIP and one short prompt. Claude Code, Codex or Antigravity is told to build the site from start to finish without asking anything. Whether it finishes in one run still depends on the agent, its permissions and the connection.

## Who is asking

`readProfile` (`shared/tailor/profile.ts`) reads the request with keyword rules and picks one of three levels. Each signal keeps the words it came from.

| Level | What the request shows | What Intentos does |
| --- | --- | --- |
| guided | A goal, but nothing about look or technique | Picks a product blueprint for the trade and asks up to three questions about the business |
| taste | How it should look, feel or move, in everyday words | Asks about feel, and offers colours, a reference and live components |
| technical | Concrete build decisions | Asks about stack, motion, 3D, budgets, tokens, testing and delivery, and skips what the request settled |

If a model is available, `POST /api/profile` asks it for a second read. After eight seconds, or on any error, the keyword read is used. The user can change the level on screen.

## Flow

1. `detectWebIntent` decides whether the request is to build a website. `readNeeds` reads the hard limits: banned colours, dark or light, cheap phones, no motion.
2. The user answers the questions from `interview.ts`. Each option carries the instruction the builder gets. Unanswered questions become decisions the builder makes and lists at the end. The guided questions come from `blueprints.ts`, which describes the pages, journeys, data and states a good site in that trade needs.
3. The user can pick a palette and give a reference link or screenshot. For a link, "As close as possible" tells the builder to measure the site and rebuild its structure, proportions and motion. It also says not to take the site's text, logo, pictures, fonts or code. "Only as good as this" uses it as a standard and tells the builder not to copy it.
4. Outside the guided level, the showroom plays components live and the user keeps or skips each one. With two or more kept, they can scroll them as one page. A request for no motion gets no component picks.
5. The user can add their own files and notes. Outside the guided level, they can also pick one of three ideas written by a model, or connect Figma.
6. "Download the ZIP" builds the project in the browser, and the user copies the one prompt (`ONE_PROMPT` in `starter.ts`). The files the user adds are not uploaded.

## Templates: six classes of site

Measured with `study.mjs` in a real browser at 1440 and 390 on 26 December 2026. The numbers live in `shared/tailor/templates.ts` and go into the plan the coding agent reads. No words, pictures, marks or fonts were taken.

| Class | Measured on | What makes it that class | Template |
| --- | --- | --- | --- |
| Working shop | amazon.in, instacart.com | 28 to 32px headings, 14px body, white for 74 to 91% of the scroll, nothing moves | Guided blueprints |
| Basic theme | the WordPress Twenty Twenty-Four demo | 40px serif, three neutral grounds, even 104px spacing, no scroll effects | The floor to beat, not offered |
| Campaign shop | allbirds.com | one brand film, then products on oat tints, four screens long | Campaign shop |
| Clean product | linear.app, stripe.com | one ground, one medium weight, exact alignment | Quiet craft |
| Premium product | apple.com/airpods-max | 110px headline, two near-white grounds, one accent, 160px of space | Product film |
| Editorial | vogue.com/fashion | white for 79%, no accent, fine serif, colour only in pictures | Edition |
| Personal showpiece | landonorris.com | 110px at 0.83 line height, neutrals that share one hue, one electric accent, about 60 moves | Signature |
| Immersive | igloo.inc, lusion.co | one screen, one scene, small quiet type | One world |

Not measured: Blinkit, Zomato, Aesop, Rolex and Hermès refused or blocked an automated visit, and Porsche stayed behind its cookie notice. Nothing in the code quotes numbers for them.

A template fixes the lettering, three palettes, which components may appear together and one question of its own. Someone with taste picks it by looking at the cards on the Look step. Someone technical sees the same cards. Someone who only gave an objective is not asked: a working shop gets the working-shop rules, and any other business gets the restraint of the nearest template.

## Any kind of business

Keyword lists cannot name every business. When a model reads the person (`/api/profile`), it also returns the kind of business, one word from the request to set large, and a template. `cleanReading` in `profile.ts` accepts known ids only, and only a word that is really in the request. Without a model, keywords choose; when they find nothing, the general small business plan is used. A request that never says what the thing is gets one question first: "What is it?"

The 3D stand-ins are headphones, a bottle, a watch, a phone, a can and a speaker. Anything else gets no exploding product, and the plan tells the builder to model the real subject.

## One light

Components used to keep their own backgrounds, so a page looked assembled. Now `colourScript` in `shared/tailor/harmony.ts` works out every scene's colours from one palette, in small OKLCH steps, and each component takes its colours from there. Scenes dissolve in place. Dark-only scenes are left out of light pages. At most two scenes are built on the name alone, unless there is nothing else to use.

The stand-in products (`web/src/scenes/products.ts`) are headphones, a bottle, a watch, a phone, a can and a speaker, built in code and lit by one soft studio room. They are stand-ins: a real model or photo of the product is always better.

## How components are picked

`directByRules` makes the first picks from keywords. They have no thread (the one idea that ties the scenes together), because keyword rules cannot have one. A model can write a better direction through `POST /api/direction`, which needs the provider header, like `/api/refine`.

`guardDirection` checks the model's answer. It accepts only catalogue components, without repeats. It empties lines that contain invented numbers, sales talk, hype or claims the user did not make. It keeps a quote only if the words are in the request. It repairs or replaces colours that are unreadable or banned, and fills missing scenes from the keyword picks. A thread that is missing, untrue or built on a stock effect is replaced with sentences from the model's own scene notes that passed the same checks. If there are none, or almost no usable picks, the answer is refused.

The model gets one retry with the reasons, then the API returns a 502. A used-up quota returns a 429 straight away. `POST /api/concepts` works the same way, with its own checks in `guardConcepts`.

The checks match words. They miss things, and they cannot tell a good idea from an odd one. The user does that.

## Where the components come from

The catalogue is `shared/tailor/library.ts`.

| Source | Licence | How it reaches the user's project |
| --- | --- | --- |
| React Bits | MIT + Commons Clause | `setup.mjs` fetches each kept component from the registry at reactbits.dev. The ZIP does not contain their source. |
| Vanta.js | MIT | From npm, with the older Three.js it needs (`three-r134`). |
| Intentos scenes (`web/src/scenes`) | This repository's licence | As source in the ZIP. |

The scenes also use GSAP (its own free standard licence), Lenis (MIT) and Three.js (MIT), all from npm.

The Commons Clause allows React Bits components inside an app or a site, but not selling or redistributing the components themselves. That is why they are left out of the ZIP. The Intentos web app keeps its own copies in `web/src/vendor/reactbits` to run the live preview.

## What is in the ZIP

A Vite, React and TypeScript project, plus `START-HERE.md`, `AGENTS.md`, `PROMPT.md`, `CONCEPT.md` (not for a guided build), `study.mjs` and `setup.mjs`. With kept components, `src/App.tsx` is the stitched page. For a guided build it is an empty shell with a router, and `PROMPT.md` holds the blueprint. The user's pictures, video, models and fonts go in `public/from-you`, and documents such as a price list go in `from-you`, which is not published with the site.

The agent runs `node setup.mjs` (Node 20.19 or newer), which needs an internet connection. It installs the packages and fetches the React Bits components. It then tries to install a browser for `study.mjs` and the Taste and Impeccable skills, and carries on if those fail. It is safe to run again and fetches only what is missing.

Each coding agent reads different files:

| Agent | Instructions | Skills | MCP servers |
| --- | --- | --- | --- |
| Claude Code | `CLAUDE.md`, which loads `AGENTS.md` | `.claude/skills` | `.mcp.json` |
| Codex | `AGENTS.md` | `.agents/skills` | `.codex/config.toml` |
| Antigravity | `AGENTS.md` | `.agents/skills` | `.agents/mcp_config.json` |

All three are told to read `AGENTS.md` and `PROMPT.md`. The MCP servers are Playwright, shadcn when components were kept, and Figma if the user chose it. They are optional, and the build goes on without them. The agent's own app may still ask the user to trust the folder, run commands or use the network. Intentos cannot answer those prompts for them.

### Stand-ins the user must replace

The agent is told to list every stand-in in its last message, with the file that replaces it. Expect these unless the user supplied the real thing:

- The 3D object is built from simple shapes. Replace it with the real product model or photos.
- The drawn line is a placeholder. Replace it with a line traced from the subject.
- The words are drafts. Replace them with the client's own.
- The button on the stitched page does nothing yet. Give it a real destination.
- In a blueprint build, the products, prices, people and times are samples. Payment, orders and forms are not connected to a real service until the user connects one.

### The bundled skills

`web/public/skills.json` holds MIT-licensed agent skills from GSAP, Lenis and Emil Kowalski. They are recorded as unmodified copies. Each set stores its repository, the exact commit it was copied from and its licence text, and the ZIP writes these to `SKILLS-LICENCES.md`. No script in this repository rebuilds the file. To update a set, copy the files from the new commit without editing them, and change the commit and licence text with them.

## Adding a component to the catalogue

1. Pick one that moves by itself, with scroll or with the pointer. Check that its licence allows this use.
2. Add an entry to `PIECES` in `shared/tailor/library.ts`: a unique id, the component name, source, role, techniques, what the visitor sees, the subjects it suits, length, and which version of the palette it uses. Set `heavy` if it is slow on cheap phones. `props` must return plain JSON values and no remote URLs.
3. Make it playable in the app by adding it to `COMPONENTS` in `web/src/tailor/pieces.tsx`. For React Bits, put the preview copy in `web/src/vendor/reactbits` and list it in the `LICENSE` file there. The name must match the registry, because `setup.mjs` asks for `@react-bits/<Name>-TS-CSS`.
4. For a new Intentos scene, put the file in `web/src/scenes` and add its id to `SCENE_FILES` in `shared/tailor/starter.ts`. If it needs another npm package, add that to the generated `package.json` in the same file.
5. Run `npm --prefix worker test`. The tests go through every catalogue entry and need `web/node_modules` to be installed. They do not check that the component looks right or that the registry has it, so play it in the showroom and run `setup.mjs` from a fresh ZIP too.

## study.mjs

The kit includes a Playwright script the agent runs on the reference and again on its own build. It scrolls the page with real wheel events at 1440 and 390 wide, saves a frame per stop and a video, and lists the 3D, video and Rive files loaded and which elements moved. It uses the graphics card when it can and stops scrolling after 50 seconds per size.

`POST /api/reference` reads only page source (public hosts only, capped, redirects re-checked). It cannot see 3D or motion.

It also writes `spec.md` and `spec.json`: type sizes, spacing, colours, sections, pins and scroll motion. When the user asked for a close match, the agent compares its build with the reference and fixes the differences from the top:

    node study.mjs --compare study/reference study/build

It never signs in, clicks a consent banner or gets around a bot check. If a site refuses, the report says it was not measured.

## Files

- `shared/tailor/profile.ts`: who is asking
- `shared/tailor/templates.ts`: the six templates, their measurements and questions
- `shared/tailor/harmony.ts`: one palette carried through every scene
- `shared/tailor/interview.ts`: questions, answers, palettes and sites named without a link
- `shared/tailor/blueprints.ts`: product blueprints by trade
- `shared/tailor/ventures.ts`: blueprints for new companies, phone apps, marketplaces, product brands, industry, media and communities
- `shared/tailor/library.ts`: the component catalogue and techniques
- `shared/tailor/direction.ts`: keyword picks, model prompt, checks and colours
- `shared/tailor/starter.ts`: the files in the ZIP
- `shared/tailor/index.ts`: detection, limits, plan and kit
- `shared/tailor/concept.ts`: questions, concept schema, model prompt and checks
- `shared/tailor/study.ts`: source of `study.mjs`
- `shared/tailor/catalog.ts`: tools and install commands (read from each README on 2026-12-20)
- `worker/src/profile.ts`, `worker/src/direction.ts`, `worker/src/concepts.ts`: the model calls
- `worker/test/`: tests, in `profile`, `direction`, `starter`, `handover` and `tailor`. `handover.test.ts` fails if any generated file tells the agent to ask, wait or get approval

## Your own 3D model

The Motion step takes a GLB, glTF, OBJ, FBX, USDZ or STL file. It is read in the browser and never uploaded. `web/src/tailor/importModel.ts` turns it into one clean GLB:

- centred, one size, pictures at most 2048px, about 180,000 triangles at most;
- split into up to 12 named pieces, including things that only share a mesh;
- glTF and OBJ files find the `.bin`, `.mtl` and pictures picked with them. A `.blend` file cannot be read; the app says how to export it.

That same GLB plays in the preview and goes in the ZIP at `public/from-you/`. Five scenes can show it, or a built-in stand-in when there is no file and a stand-in would be truthful:

| Scene | What it does | One solid piece |
| --- | --- | --- |
| ExplodedObject | comes apart and closes | no |
| Cutaway | a slice travels through it | yes |
| CloseUp | the camera glides over its surfaces | yes |
| Assemble | small tiles settle into its shape | yes |
| XRay | a line of light turns it to glass | yes |

They share `stage.ts` (room, lights, ground shadow, lens), `surface.ts` (grain, brushing, weave and smudges, made in code) and `model.ts` (loading). To add a scene, write a `direct(stage)` function that returns what to do on each frame, then list it in `library.ts`, `starter.ts` and `pieces.tsx`.

Groups named in the file ("Battery", "Front shell") stay whole and keep their names. Clear materials let light through, and lit surfaces glow past their edges.

`samples/controller/controller.glb` is a 12-part see-through controller to try all of this with. `samples/controller/build.ts` is the code that sculpts it; it runs in a browser and returns a Three.js group to export.
