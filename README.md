# Ghost Lap

A 3D driving game that runs in the browser, built with three.js and plain
JavaScript. It has two modes:

- **Race**: time trials over two or three laps on four tracks, with checkpoints,
  a ghost of your best run, split times and medals. A bronze medal unlocks the next track.
- **Stunt**: a rigid-body car in block-built worlds with a lot of height. Roam
  freely, or drive a timed run to the finish box.

Every map can also be explored with a free-flying camera, and has a recorded
demo run to watch.

## Run it

Needs Node.js 20.19 or later in the 20 series, or 22.12 or later.

```
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 5173 |
| `npm test` | Headless tests, using Node's built-in test runner |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the production build locally |

One test, "5,000 boxes are one instanced mesh and build fast", has a 100 ms
time limit and can fail when the computer is busy. To check it alone:

```
node --test --test-name-pattern="5,000 boxes" test/render.test.mjs
```

## Controls

**Driving**

| Key | Action |
|---|---|
| W / Up | Accelerate |
| S / Down | Brake, then reverse |
| A D / Left Right | Steer |
| Space | Handbrake |
| R | Restart; in free roam, back to the start |
| Esc / P | Pause |

In the air in stunt mode, steer to turn, accelerate and brake to tilt, and hold
Space while steering to roll. If the car lands on its roof, accelerate to flip
it back.

**Explore**: W A S D to move, Space and C for up and down, mouse (click first)
or arrows to look, Shift to go faster, Esc for the menu.

**Demo runs**: Space to pause, Left and Right to skip 5 seconds, Up and Down to
change speed, F for the free camera, R to restart, Esc for the menu. With the
free camera on, use K to pause, J and L to skip, and comma and full stop to
change speed.

## Maps

| Race tracks | Laps | |
|---|---|---|
| Meadow Loop | 3 | Flat |
| Quarry Run | 2 | Mixed surfaces: sand and dirt |
| Ridgeway | 2 | Hills and a banked sweeper |
| Highline | 2 | Ramps, a banked hairpin and a dirt climb |

| Stunt worlds | |
|---|---|
| Playground | Small sandbox of ramps, pads and platforms |
| Spires | Three towers, the tallest 120 m, with a safe and a risky route |
| Chain reaction | Imported layout, with launch pads added across the gaps |
| Chain reaction (no pads) | The same layout as built; only a tool-assisted run has finished it |

## Car settings and records

The menu has sliders for acceleration and top speed, and a grip assist option.
Only the standard car counts for records, ghosts, medals and unlocks. Records
and settings are kept in the browser's local storage, so they stay on one
browser and are lost if its site data is cleared.

## Project documents

- [AGENTS.md](AGENTS.md): code layout, conventions and rules for AI agents
- [MILESTONES.md](MILESTONES.md): roadmap, and what still needs a playtest
- [src/contracts.d.ts](src/contracts.d.ts): interfaces between modules

## Credits

- Chain reaction: layout by Zeptjan, used with permission
- [three.js](https://threejs.org) (MIT) for rendering
- [Rapier](https://rapier.rs) (Apache 2.0) for stunt-mode physics
