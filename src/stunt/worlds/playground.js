// Playground: a small stunt world (~200 m across) to play with the physics.
// Plain data (plus a little arithmetic for the curved quarter-pipe). No imports.
//
// The car spawns at the origin facing +z. Layout, in world axes (facing +z from
// the spawn, +x is on your LEFT):
//   centre lane (x = 0):    low kicker at z = 30, quarter-pipe at the far end (z = 78..90)
//   x = +25:                row of pillars to slalom (z = 15..75), bouncy pads behind it (z = -40..-20)
//   x = +55:                staircase of three ramps up to a 15 m platform (z = -90..10),
//                           drop off its far (+z) edge
//   x = -30:                big ramp (z = -42..-18, lip 5 m high), flat landing zone, wall at z = 88
//   x = -70:                2 m wide beam bridge between two 6 m platforms (z = -86..22)
//   behind the spawn:       a small steep quarter-pipe (z = -55..-61)

const ORANGE = 0xf28c28;
const RED = 0xd8433b;
const BLUE = [0x3d6fd1, 0x4d86e8, 0x6aa0f5];
const STONE = 0x9aa1a8;
const YELLOW = 0xf4c534;
const WHITE = 0xeeeeee;
const PINK = 0xf05bb5;
const TEAL = 0x1fb5a8;
const BROWN = 0x8a5a3c;
const GREEN = 0x5bbf4a;

/**
 * Curved ramp from flat to near vertical, built from angled slabs tangent to a
 * circle of radius r. Rises toward +z (dir = 1) or -z (dir = -1) starting at
 * (x, 0, z0), width w.
 */
function quarterPipe(x, z0, r, w, segments, color, dir = 1) {
  const out = [];
  const thick = 0.6;
  const step = Math.PI / 2 / segments;
  const len = r * step * 1.15; // a little overlap so there are no gaps
  for (let i = 0; i < segments; i++) {
    const th = (i + 0.5) * step; // slope of this slab
    const sz = z0 + r * Math.sin(th); // point on the curve
    const sy = r - r * Math.cos(th);
    // surface normal (0, cos th, -sin th); centre the slab half a thickness behind the surface
    out.push({
      shape: 'box',
      pos: [x, sy - (thick / 2) * Math.cos(th), z0 + dir * (sz - z0 + (thick / 2) * Math.sin(th))],
      size: [w, thick, len],
      rot: [-(th * 180) / Math.PI, dir > 0 ? 0 : 180, 0],
      color,
    });
  }
  return out;
}

export default {
  id: 'playground',
  name: 'Playground',
  description: 'Ramps, a tower, a beam, pillars and bouncy pads. Just drive.',
  version: 5, // 4: medals re-derived for STUNT_SIM_VERSION 3 (no geometry change); 5: pads 0.1 m tall (were 0.3)
  spawn: { x: 0, y: 0, z: 0, yaw: 0 },
  // Timed run: over the kicker, U-turn left behind it, back south between the
  // pillars / pink pads and the small quarter-pipe, right at the far end, east
  // along the foot of the staircase, then left up the three ramps. Any route
  // counts. The finish covers the top of the 15 m platform (y 14.5..21.5) so
  // it also catches a car that arrives in the air off the last ramp.
  finish: { pos: [55, 18, 0], size: [19, 7, 18] },
  // From the scripted reference run (test/fixtures/stunt-playground-reference.json, 28.13 s with STUNT_SIM_VERSION 3,
  // the same to the bit with 4 and world version 5, so the medals stand):
  // bronze = reference + 15 %, silver = reference - 5 %, gold = reference - 15 %, rounded to 0.1 s.
  medals: { gold: 23.9, silver: 26.7, bronze: 32.4 },
  defaultColor: STONE,
  blocks: [
    // ── centre lane: kicker and quarter-pipe ──
    { shape: 'ramp', pos: [0, 0.4, 30], size: [8, 0.8, 5], color: ORANGE },
    ...quarterPipe(0, 78, 10, 24, 6, TEAL),
    // lip on top of the quarter-pipe so it reads as a wall from behind
    { shape: 'box', pos: [0, 5, 89.5], size: [24, 10, 1], color: TEAL },

    // ── pillar slalom ──
    { shape: 'cylinder', pos: [25, 1.5, 15], size: [1.2, 3, 1.2], color: WHITE, repeat: [{ count: 6, step: [0, 0, 12] }] },
    { shape: 'cylinder', pos: [25, 3.1, 15], size: [1.25, 0.2, 1.25], color: RED, repeat: [{ count: 6, step: [0, 0, 12] }] },

    // ── bouncy pads (a 3 x 3 grid) and a bouncy wall ──
    // The pads are 0.1 m tall (version 5; were 0.3, the car's ground
    // clearance, so the nose clipped their edges at speed, and a wheel over a
    // 0.5 m gap between two pads lost the ground). Driven onto, a pad is an
    // ordinary surface; landed on from the air it bounces.
    { shape: 'box', pos: [20, 0.05, -40], size: [4.5, 0.1, 4.5], color: PINK, bounce: 0.9, repeat: [{ count: 3, step: [5, 0, 0] }, { count: 3, step: [0, 0, 5] }] },
    { shape: 'box', pos: [40, 2, -30], size: [1, 4, 16], color: PINK, bounce: 0.9 },

    // ── staircase to the 15 m tower (x = 55), climbing +z ──
    // three 5 m ramps, each 20 m long, 30 m apart in z and 5 m apart in height
    { shape: 'ramp', pos: [55, 2.5, -80], size: [10, 5, 20], color: BLUE[0], repeat: [{ count: 3, step: [0, 5, 30] }] },
    // supports under ramps 2 and 3 (columns of 5 m cubes-ish blocks)
    { shape: 'box', pos: [55, 2.5, -50], size: [10, 5, 20], color: STONE },
    { shape: 'box', pos: [55, 2.5, -20], size: [10, 5, 20], color: STONE, repeat: [{ count: 2, step: [0, 5, 0] }] },
    // landings between the ramps
    { shape: 'box', pos: [55, 2.5, -65], size: [10, 5, 10], color: BLUE[1] },
    { shape: 'box', pos: [55, 5, -35], size: [10, 10, 10], color: BLUE[1] },
    // the top platform, 15 m high; its +z edge is a straight drop
    { shape: 'box', pos: [55, 7.5, 0], size: [20, 15, 20], color: BLUE[2] },
    // low guard kerbs on the platform's sides
    { shape: 'box', pos: [45.25, 15.25, 0], size: [0.5, 0.5, 20], color: YELLOW, repeat: [{ count: 2, step: [19.5, 0, 0] }] },

    // ── big ramp (x = -30): a 7 degree lead-in, then 14 degrees up to a 5 m lip at z = -18 ──
    { shape: 'ramp', pos: [-30, 0.5, -38], size: [10, 1, 8], color: RED },
    { shape: 'box', pos: [-30, 0.5, -26], size: [10, 1, 16], color: STONE },
    { shape: 'ramp', pos: [-30, 3, -26], size: [10, 4, 16], color: RED },
    // flat landing zone ahead, then a wall to hit at the far end
    { shape: 'box', pos: [-30, 2, 88], size: [24, 4, 1], color: BROWN },

    // ── beam bridge (x = -70) ──
    { shape: 'ramp', pos: [-70, 3, -74], size: [8, 6, 24], color: GREEN },
    { shape: 'box', pos: [-70, 3, -57], size: [12, 6, 10], color: GREEN, repeat: [{ count: 2, step: [0, 0, 50] }] },
    { shape: 'box', pos: [-70, 5.75, -32], size: [2, 0.5, 40], color: YELLOW },
    { shape: 'ramp', pos: [-70, 3, 10], size: [8, 6, 24], rot: [0, 180, 0], color: GREEN },

    // ── a smaller, steeper quarter-pipe behind the spawn (rises toward -z) ──
    ...quarterPipe(5, -55, 6, 16, 5, TEAL, -1),
    { shape: 'box', pos: [5, 3, -61.5], size: [16, 6, 1], color: TEAL },
  ],
};
