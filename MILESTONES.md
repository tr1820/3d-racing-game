# Ghost Lap milestones

The game has two modes:

- **Race mode**: time trials on spline-built tracks with the arcade car, laps,
  checkpoints, ghost and medals.
- **Stunt mode**: a rigid-body car in a block-built world with a lot of height
  and obstacles, meant for playing with the physics. Free roam, with timed
  start-to-finish runs as an option.

Each milestone is sized for roughly 30 to 60 minutes of agent work plus a
playtest. Models follow `AGENTS.md`: Opus for physics, geometry and
integration, Sonnet for view, UI, audio and data, Fable only for contracts.

## Done

### M1 First playable

- [x] Flat looped track (Meadow Loop), endless grass plain
- [x] Arcade car physics, chase camera
- [x] Three-lap time trial with ordered checkpoints
- [x] Best-run ghost, split deltas, live delta
- [x] Menu, HUD (speed, time, lap), pause, results table
- [x] Wrong-way and missed-checkpoint warnings

### M2 Handling, sound and surfaces — built, awaiting playtest

Ticked items were checked in the running game by measurement. Two things only
a player can judge are still open: whether the steering now feels right, and
whether the sounds are pleasant.

- [x] Sharper steering: less understeer, stronger reaction to key input
      (about twice the turn-in measured in the browser; feel not yet confirmed)
- [x] Option to hold on the grid until the player starts the countdown
- [x] Generated engine sound that follows speed and throttle (measured, not heard)
- [x] Countdown beeps, checkpoint and finish sounds (measured, not heard)
- [x] Road surfaces with their own grip, drag and traction: dirt, sand, ice
- [x] Skid and surface rumble sounds (built and unit-tested; not measured in the browser)
- [x] Second track that mixes surfaces (Quarry Run: sand and dirt; the ice
      stretch was removed at the player's request, and ice stays available as
      a surface for later tracks)
- [x] Settings for sound, volume and the start hold, saved between visits

## Outstanding

Order and contents approved by the player on 2026-12-12, including Rapier for
stunt mode. Gamepad support was removed from M7 at the player's request.

### M3 Hills and ramps (race) — built, awaiting playtest

Checked in the running game with the test autopilot. Open for the player to
judge: how hills, banking and jumps feel to drive, whether the medal times are
fair for a human, and whether the two new tracks are hard enough (they are
harder in technique but not slower than the first two).

- [x] Track elevation: climbs, descents, crests that unload the car
- [x] Banked corners
- [x] Ramps and jumps with airtime and landings
- [x] Two more tracks that use them: Ridgeway (hills, banked sweeper) and
      Highline (two ramps, banked hairpin, dirt climb)
- [x] Bronze, silver and gold target times per track, derived from each
      track's geometry
- [x] Tracks unlock in order with a bronze on the one before; an "Unlock all
      tracks" option skips this

### M4 Stunt mode: rigid-body sandbox (stunt) — built, awaiting playtest

Prerequisite changes 1, 2 and the first half of 7. Checked in the running
game with scripted inputs. Open for the player to judge: how the car feels to
drive and crash, and whether the playground is fun. Known gaps, all scheduled
for M6: the camera can end up behind a block, and the view distance and fog
are still the race-mode values.

- [x] Physics engine (Rapier, open source, WebAssembly) under `src/stunt/`
      only, loaded when stunt mode is first opened (about 0.9 s). Race mode
      keeps its own engine-free simulation and its tuned handling
- [x] Collision against blocks from any direction: floors, walls, stacked
      levels (boxes, wedge ramps and cylinders; arbitrary meshes are not
      needed until an importer exists)
- [x] Rigid-body car: chassis on four sprung wheels that bounces, rolls
      over and flies off ramps; fixed 120 Hz step, deterministic
- [x] Our own block-world data format: boxes, ramps and cylinders with
      position, rotation, size, colour, friction and bounce, plus a nested
      repeat rule so large structures stay compact
- [x] A first playground world (56 blocks): kicker, two quarter-pipes, big
      ramp, three-ramp climb to a 15 m platform, 2 m beam bridge, pillar
      slalom, bouncy pads, a wall
- [x] Instanced block rendering; the existing car model and chase camera
- [x] Mode choice in the menu: Race or Stunt tabs. Free roam; R returns to
      the spawn
- [x] Modest air control (steer to turn, accelerate and brake to tilt),
      added beyond the original list; strengths are revisited in M6

### M5 Stunt mode: timed runs (stunt) — built, awaiting playtest

Prerequisite changes 3 and 8. Checked in the running game by replaying the
scripted reference run. Open for the player to judge: whether the route is
fun, and whether the medal times (gold 23.9 s, silver 26.7 s, bronze 32.4 s)
are fair for a human. A player's own run can be exported in the dev build
with `__ghostlap.exportRun()` to become the new reference.

- [x] Optional timed run per world: a spawn and an oriented finish box, clock
      from GO to the box with sub-tick timing, no laps, checkpoints or
      centreline. Chosen with a "Free roam / Timed run" switch on the Stunt tab
- [x] Best time per world, saved with its recorded inputs; results screen
      for stunt runs
- [x] Target times set from a scripted reference run (now 28.133 s on the
      playground), with the same bronze, silver and gold medals
- [x] Tests without an autopilot: recorded-input replays that reproduce the
      same finish time exactly, a fixture that fails if stunt physics changes
      by accident, plus invariants (the car rests on a block, does not pass
      through a wall at top speed, falls under gravity, the finish box fires
      once)
- [x] Finish box drawn as a translucent chequered volume with a 60 m beacon

### M6 Stunt mode: vertical world and tuning (stunt) — built, awaiting playtest

Second half of prerequisite change 7. Checked in the running game with
scripted inputs, in a browser pane that drew about one frame per second, so
nothing here has been seen in smooth motion. The tuning was done to stated
targets without any player feedback; every strength is a named tunable in
`src/stunt/car.js`.

- [x] A large original world built for height: Spires, 1,537 blocks, about
      390 by 590 m and 121 m tall. Three towers (36, 78 and 120 m) with spiral
      lanes, bridges, 2 m beams, a tunnel, bounce pads and three ways up.
      Two routes to the finish on the 120 m top: safe 2:20.307, risky 1:07.024
      when built (the safe reference run is now 2:19.884)
- [x] Stunt tuning: stronger air control with roll (handbrake + steer),
      landings that stick, bounce that scales predictably, glancing wall hits
      that deflect instead of stopping the car
- [x] Self-righting, added beyond the original list: a car at rest on its
      roof hops back onto its wheels when accelerate is pressed. Switch:
      `STUNT_CAR.selfRighting`
- [x] Camera for verticality: looks down into drops and up at climbs, pulls
      in when a block would hide the car, keeps the horizon level through
      rolls (seen mid-fall and on the towers; smooth motion not checked)
- [x] Longer view distance and fog scaled to the world's size
- [x] Shadow that lies on whatever is under the car, including slopes
- [x] Holds 60 frames per second with about 5,000 blocks: 0.075 ms per
      physics tick with 5,000 blocks (tests), and about 6 ms of frame work in
      the browser with the 4,841-block imported world, against a 16.7 ms
      budget. Measured over a handful of frames in a pane drawing about one
      frame per second, so smooth-motion frame rate is still unconfirmed

### Playtest round, 2026-12-13 — built, awaiting playtest

From the player's first stunt-mode playtest. Checked in the running game.

- [x] Launchpads could not be driven onto: a pad's low edge threw the car
      backwards at 20 to 35 km/h. Low edges of bouncy blocks are now climbed
      like a kerb, and driving onto a pad gives one upward kick (about 1 m on
      the playground's pads, about 3.8 m on the strong pads in Spires)
- [x] Car strength chosen in the menu before starting, both modes:
      Acceleration and Top speed sliders, ×0.5 to ×5 of the standard car
      (up to about 990 km/h). Only the standard car counts for records,
      ghosts, medals and unlocks; a custom car's time is shown as
      "not recorded"

Second round of notes, same day:

- [x] Pads still could not be driven on: the car was kicked on arrival and
      bounced along, never on its wheels. A pad is now an ordinary surface to
      drive, steer, brake and park on, and bounces only a landing from the
      air (closing faster than 4 m/s, a fall of about 0.8 m). The drive-on
      kick is off. Pads were lowered to 0.1 m. A rebound is capped at 42 m/s,
      so strong pads level off at about 83 m instead of growing without limit
- [x] Fast cars slid: new "Grip assist" option, on by default, grows tyre
      grip and brakes with the square of the chosen top speed, in both
      modes. Off gives the sliding car back
- [x] Top speed took minutes to reach: the Acceleration slider now goes to
      ×25, and the menu shows "Reaches top speed in about N s"

Open questions for the player: whether custom cars should get their own
records instead of none, and whether grip assist should also add downforce
(a fast car is still launched by crests and ramps in race mode).

### Map import: "Chain reaction" (stunt) — imported and completable, awaiting playtest

The player has the layout creator's permission. The layout is imported; the
other game's part models, name and look are not. Menu credit: "Layout by
Zeptjan, used with permission".

- [x] Importer for the readable map format (`tools/import-map.mjs`): pattern
      expansion, rotations, colours, spawn and finish trigger, written to
      `src/stunt/worlds/chain-reaction.js`. All 4,507 placements kept
- [x] The box-shaped pieces (pillars, blocks, beams, planes) as our blocks
- [x] Our own shapes for the 30 road and gate pieces: decks with low
      barriers, a 26° banked deck, a 60 m twist built from lane strips, and a
      plain finish deck
- [x] The world loads, renders and drives: 4,841 blocks, 0.07 ms per physics
      tick and about 6 ms of frame work in the browser
- [x] Account of the route: start road, twist and bank drive cleanly, as do
      the decks, the north road and the finish platform. Three links between
      them cannot be made by our car at any tuning tried: the 20 m climb from
      the bank to the first deck, a 30 m level gap, and the 10 m climb to the
      finish platform. In the original each relies on the car being thrown
      upward by that engine's physics
- [x] Launch pads at the three links (the player's choice): a new block that
      throws a car driving onto it with a fixed velocity. Three green pads,
      kept in their own file on top of the untouched imported layout. Each
      was checked over 87 arrivals (lanes, speeds, crooked headings, clumsy
      air input)
- [x] Medal times from a reference run: 38.520 s scripted, giving gold
      32.7 s, silver 36.6 s, bronze 44.3 s. The three flights alone take
      about 11.6 s, so gold may be out of reach for the standard car

### "Chain reaction (no pads)" and a tool-assisted run — built

Requested by the player on 2026-12-13, with the suggestion to use the maximum
car and to build the run as a TAS.

- [x] Fourth stunt world: the imported layout exactly as built, no launch
      pads, original start and finish, same credit
- [x] Save states for the stunt simulation (a tool and test API), proved not
      to change how the car moves
- [x] A complete run without pads: 33.453 s, tool-assisted, with the maximum
      car (power ×25, top speed ×5, grip assist), one uninterrupted attempt.
      Found by a seeded search of about 32,000 simulated attempts. It relies
      on three frame-exact bounces and is not something a player could
      repeat: moving any link's inputs by a tenth of a percent breaks it
- [x] Its demo recording, labelled tool-assisted, watchable from the menu
- [ ] A run a person can do, or one with the standard car: none is known.
      The world's medal times (gold 28.4 s, silver 31.8 s, bronze 38.5 s) are
      a reference only, since only the standard car is ranked

### Explore mode and demo runs — built, awaiting playtest

Requested by the player on 2026-12-13. Checked in the running game.

- [x] Explore: an "Explore" button on every track and world card opens the
      map with a free-flying camera (W A S D, Space and C, mouse or arrows,
      Shift for speed). No driving, no physics engine loaded; locked tracks
      can be explored
- [x] Demo runs: one complete recorded run per map, shown on its card with
      the time and a "Watch demo" button. Scripted, not hand-driven: the test
      autopilot on race tracks, the scripted reference runs in stunt worlds,
      standard car. Regenerated by `node tools/make-demos.mjs`
- [x] Replay viewer: pause, skip 5 s, speed ×0.25 to ×4, restart, and a free
      camera (F) to watch from anywhere
- [ ] Mouse look, checked by a person (it needs a real click to capture the
      pointer, which the automated check cannot do)

Demo times: Meadow Loop 1:36.418, Quarry Run 1:37.192, Ridgeway 1:36.599,
Highline 1:40.120, Playground 28.133 s, Spires 2:19.884, Chain reaction
38.520 s, Chain reaction (no pads) 33.453 s (tool-assisted, maximum car).

### M7 Feel and feedback (both modes)

- [ ] Skid marks on the road
- [ ] Dust and spray particles that match the surface
- [ ] Camera shake on landings and impacts
- [ ] Impact and scrape sounds for stunt mode
- [ ] Drift refinement in race mode
- [ ] Wide-window check of camera distance and HUD layout

### M8 Track features (race)

- [ ] Boost pads
- [ ] Barriers and walls with collision
- [ ] Road that narrows and widens
- [ ] Crossovers and figure-eights with bridges
- [ ] Point-to-point stages as well as loops
- [ ] Moving obstacles
- [ ] A track that uses ice

### M9 Records depth (race)

- [ ] Second ghost for the previous run
- [ ] Theoretical best time from the best sectors
- [ ] Best single lap recorded per track
- [ ] Minimap with car and ghost
- [ ] Ghost export and import as a share code
- [ ] Replay camera after a race

### M10 Content tools

- [ ] Procedural race tracks from a seed, with a difficulty setting
- [ ] Daily track from the date
- [ ] Top-down race track editor: place points, set surfaces, test drive
- [ ] Stunt world editor: place and rotate blocks, test drive

### M11 Polish and shipping

- [ ] Car colours and a night or dusk scene
- [ ] Music or ambient sound
- [ ] Static build published somewhere playable
- [ ] Version control with a commit per milestone (git and a private GitHub
      repository, `3d-racing-game`, were set up on 2026-12-25; everything
      built before then is in one first commit)

## Deferred by decision

Left out of the stunt milestones on purpose. Each can become a milestone later.

- **Full 3D orientation in poses, ghost and view.** Poses stay yaw, pitch and
  roll. Consequences: stunt mode has no ghost, and the car can flicker for a
  frame when it points straight up or straight down.
- **Respawn after a fall.** A fall ends the attempt; R returns to the spawn.
- **General map importer.** `tools/import-map.mjs` converts maps in one readable
  JSON format and was written for Chain reaction. Other formats, and
  importing from inside the game, are left for later.
