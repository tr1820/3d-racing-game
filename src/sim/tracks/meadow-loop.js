// Meadow Loop: flat, 12 m wide, about 853 m per lap.
// Long start/finish straight (x = 0, driving +Z), a fast 75 m sweeper, a short
// straight into a hairpin (about 20 m radius at the centreline), a medium
// corner, an S-bend, then two 40 m corners back onto the straight.
// Checkpoints: hairpin exit, S-bend exit, bottom straight after the first
// 40 m corner, so cutting across the infield misses them.
// Points were generated from lines and arcs and rounded to 0.1 m.

export default {
  id: 'meadow-loop',
  name: 'Meadow Loop',
  version: 1,
  laps: 3,
  width: 12,
  startOffset: 8,
  checkpoints: [0.47, 0.7, 0.89],
  points: [
    { x: 0, z: -60 }, { x: 0, z: -40 }, { x: 0, z: -20 }, { x: 0, z: 0 },
    { x: 0, z: 20 }, { x: 0, z: 40 }, { x: 0, z: 60 }, { x: 0, z: 80 },
    { x: 0, z: 100 }, { x: 0, z: 120 }, { x: -0.4, z: 127.8 }, { x: -1.6, z: 135.6 },
    { x: -3.7, z: 143.2 }, { x: -6.5, z: 150.5 }, { x: -10, z: 157.5 }, { x: -14.3, z: 164.1 },
    { x: -19.3, z: 170.2 }, { x: -24.8, z: 175.7 }, { x: -30.9, z: 180.7 }, { x: -37.5, z: 185 },
    { x: -44.5, z: 188.5 }, { x: -51.8, z: 191.3 }, { x: -59.4, z: 193.4 }, { x: -67.2, z: 194.6 },
    { x: -75, z: 195 }, { x: -95, z: 195 }, { x: -115, z: 195 }, { x: -122.5, z: 193.7 },
    { x: -129.1, z: 189.9 }, { x: -134.1, z: 184 }, { x: -136.7, z: 176.8 }, { x: -136.7, z: 169.2 },
    { x: -134.1, z: 162 }, { x: -129.1, z: 156.1 }, { x: -122.5, z: 152.3 }, { x: -115, z: 151 },
    { x: -100, z: 151 }, { x: -92.2, z: 150 }, { x: -85, z: 147 }, { x: -78.8, z: 142.2 },
    { x: -74, z: 136 }, { x: -71, z: 128.8 }, { x: -70, z: 121 }, { x: -70, z: 99.7 },
    { x: -70, z: 78.3 }, { x: -70, z: 57 }, { x: -70.8, z: 49.7 }, { x: -73, z: 42.8 },
    { x: -76.7, z: 36.4 }, { x: -81.6, z: 31 }, { x: -87.5, z: 26.7 }, { x: -93.4, z: 22.4 },
    { x: -98.3, z: 17 }, { x: -102, z: 10.6 }, { x: -104.2, z: 3.7 }, { x: -105, z: -3.6 },
    { x: -105, z: -22.6 }, { x: -105, z: -41.6 }, { x: -105, z: -60.6 }, { x: -105, z: -79.6 },
    { x: -104.2, z: -87.4 }, { x: -102, z: -94.9 }, { x: -98.3, z: -101.8 }, { x: -93.3, z: -107.9 },
    { x: -87.2, z: -112.9 }, { x: -80.3, z: -116.6 }, { x: -72.8, z: -118.9 }, { x: -65, z: -119.6 },
    { x: -40, z: -119.6 }, { x: -32.2, z: -118.9 }, { x: -24.7, z: -116.6 }, { x: -17.8, z: -112.9 },
    { x: -11.7, z: -107.9 }, { x: -6.7, z: -101.8 }, { x: -3, z: -94.9 }, { x: -0.8, z: -87.4 },
    { x: 0, z: -79.6 },
  ],
};
