# AGENTS.md

Rules for any AI agent working in this repository. The first half is about which
model does which work. The second half is the project conventions every agent
needs.

## 1. Model routing

Use the cheapest model that can do the task well. A stronger model is justified
by the task, never by habit or caution.

### Tiers

| Model | Use it for | Do not use it for |
|---|---|---|
| **Haiku** | Finding files or symbols, renames, formatting, mechanical find-and-replace, summarising logs or test output | Writing new logic |
| **Sonnet** (default for coding) | Any module whose behaviour is already specified: DOM UI, CSS, three.js meshes and scenery, track data files, storage, input, tests, boilerplate, fixes where the cause is known | Tasks where the approach is still open |
| **Opus** | Work with real design freedom or tricky maths inside a module: vehicle physics, spline and surface geometry, timing and checkpoint logic, cross-module integration, bugs whose cause is unknown, game-feel tuning | Anything in the Sonnet row |
| **Fable** | Orchestration only: architecture, cross-module contracts, choices that affect several modules, writing briefs, and problems Opus has already failed at once | Writing module code, routine review, anything a brief could hand to Opus or Sonnet |

### Rules

1. **Start low.** Pick the lowest tier whose row fits. If a task sits between two
   tiers, use the lower one.
2. **Escalate on evidence only.** Move up one tier when the lower model has failed
   a verification gate after one fix attempt, or reports that the spec is
   ambiguous or contradictory. "It might be hard" is not evidence.
3. **De-escalate once the design is settled.** When a higher tier has decided the
   approach, hand the implementation back down.
4. **Split design from typing.** If a task is 10% hard and 90% routine, the higher
   tier writes the interface, formulas or skeleton and the lower tier fills it in.
5. **Small edits stay with whoever holds the context.** If the brief would be
   longer than the change (roughly under 30 lines), make the edit directly instead
   of spawning an agent. This is the only case where Fable or Opus writes routine
   code.
6. **Do not raise reasoning effort** above the default unless the user asks.
7. **At most four agents at once**, and no multi-agent workflows unless the user
   asks for one.
8. **The orchestrator stays lean.** It verifies by running `npm test`,
   `npm run build` and the game itself, and reads code only where a failure
   points.

### Task map for this project

| Task | Model |
|---|---|
| Contracts in `src/contracts.d.ts`, architecture changes | Fable |
| `src/sim/` physics, track geometry, session and ghost logic | Opus |
| Wiring modules together in `src/main.js`; integration bugs | Opus |
| Handling and camera tuning from playtest feedback | Opus |
| Elevation, banking, ramps, jumps, collision (physics side) | Opus |
| Procedural track generation | Opus |
| `src/stunt/` rigid-body car, collision setup, stunt tuning, timed-run logic | Opus |
| Stunt world data files, instanced block rendering, stunt HUD and menus | Sonnet |
| `src/render/` meshes, scenery, camera, effects | Sonnet |
| `src/ui/`, `src/input.js`, `src/storage.js`, `src/format.js` | Sonnet |
| New track data files, medal times, audio, gamepad support | Sonnet |
| Track editor | Opus designs the data flow, Sonnet builds the UI |
| Tests for already-specified behaviour | Sonnet |
| Searching the codebase, renames, formatting | Haiku |

### Briefs

Every delegated task states: the goal, the files the agent owns, the contract
sections it must satisfy, what "done" means, and the commands that prove it.
An agent edits only the files it owns. If a contract needs to change, the agent
stops and reports that instead of changing it.

## 2. Project conventions

**Stack:** Vite, plain JavaScript ES modules, three.js. DOM overlays for menu and
HUD. No other runtime dependencies without asking, with one approved exception:
the Rapier physics engine (`@dimforge/rapier3d-compat`), for stunt mode only.
It may be imported only under `src/stunt/`, and must be loaded with a dynamic
import when stunt mode is first opened, never at startup. Race mode
(`src/sim/`) stays engine-free and keeps its own arcade physics.

**Two modes:** race mode (spline tracks, arcade car, laps, ghost, medals) and
stunt mode (rigid-body car in a block-built world). They share input, audio,
UI, settings and the car model, and have separate simulations. Every map in
both modes can also be explored with a free camera and has a recorded demo run.

**Commands**

- `npm run dev` starts the game on http://localhost:5173
- `npm test` runs the headless simulation tests (Node's built-in test runner)
- `npm run build` must succeed before a task is reported as done
- `node tools/make-demos.mjs` regenerates the demo runs in `src/demos/`
- `node tools/import-map.mjs <source.json> <output.js>` rebuilds the imported
  Chain reaction world; another map needs its own entry in the script's `META`

**Layout**

```
src/contracts.d.ts   interfaces shared between modules (source of truth)
src/sim/             race simulation: track, car, session, ghost. No three.js, no DOM
src/sim/tracks/      race tracks, one data file each
src/stunt/           stunt simulation on Rapier. No three.js, no DOM
src/stunt/worlds/    stunt worlds as data files
src/demos/           recorded demo runs. Generated, do not edit
src/render/          three.js view: scene, road, car, camera
src/ui/              DOM menu, HUD, pause and results screens
src/audio/           Web Audio synthesis: engine, skid, beeps. No audio files
src/input.js         keyboard to CarInput
src/storage.js       best records in localStorage
src/settings.js      player settings in localStorage
src/format.js        time formatting
src/replay.js        demo-run playback logic
src/main.js          game loop and screen flow
test/                node tests; helpers/ has the autopilot and scripted stunt
                     runs, fixtures/ the recorded reference runs
tools/               scripts run by hand: map importer, demo generator
new-map/             source data for the imported Chain reaction layout. The
                     importer and its tests read the JSON. START-HERE is the
                     original import brief, kept for its notes on the format;
                     the other files it lists are not in this repository
```

**Hard rules**

- `src/sim/` never imports three.js or touches `window`, `document` or
  `localStorage`. It must run in Node.
- The simulation advances in fixed ticks of `DT` from `src/sim/constants.js`.
  Race time is derived from tick counts, never from wall-clock time.
- Units are metres, seconds and radians. Y is up. Yaw 0 faces +Z, and turning
  left increases yaw. Details are at the top of `src/contracts.d.ts`.
- A track is data. New tracks are new files in `src/sim/tracks/`; they need no
  changes to physics or rendering.
- Changing a track's geometry or surfaces means bumping its `version`, which
  retires old records for that track. Changing car physics or surface values
  means bumping `SIM_VERSION` in `src/sim/constants.js`, which retires all
  race records. Changing stunt physics means bumping `STUNT_SIM_VERSION` in
  `src/stunt/constants.js` and regenerating the stunt reference runs (the
  scripts in `test/helpers/` that take `--write`).
- After any of those version bumps, or a new version of a stunt world, regenerate the demo runs. The tests fail
  while a demo is out of date.
- `src/stunt/worlds/chain-reaction.js` and `src/demos/` are generated. Change
  the script that makes them, never the output.
- Text files use LF line endings (`.gitattributes`), because tests compare
  generated files byte for byte.
- `MILESTONES.md` is the roadmap. Tick items off when they are verified in the
  running game, not when the code is written.
- Do not use the browser pane from a sub-agent. Visual checks are the
  orchestrator's job.
