// Quarry Run: flat, 12 m wide, about 1194 m per lap, 2 laps. Mixed surfaces.
// Clockwise as driven (every corner turns right except the kinks named left).
//   0.000  start/finish straight, 110 m
//   0.092  right 90 (R 24), short straight,
//   0.166  left 60 (R 35) into
//   0.221  a long right sweeper, R 55 through 150 degrees (tarmac; ice stays
//          available as a surface but is not used on this track)
//   0.342  back straight, 160 m, sand over its last stretch into
//   0.476  right 90 (R 40): SAND braking zone
//   0.529  bottom straight with a left-right kink (R 50)
//   0.742  right 90 (R 30), straight, then
//   0.831  right hairpin (R 20): DIRT, through the short exit straight
//   0.909  left 180 (R 25) and back onto the start straight.
// Checkpoints after the sweeper, on the bottom straight and in the hairpin,
// so neither the sweeper nor the switchback can be cut.
// Points were generated from lines and arcs and rounded to 0.1 m.

export default {
  id: 'quarry-run',
  name: 'Quarry Run',
  version: 2, // v2: the ice stretch through the sweeper (0.205-0.345) was removed
  laps: 2,
  width: 12,
  startOffset: 8,
  checkpoints: [0.36, 0.6, 0.86],
  surfaces: [
    { from: 0.425, to: 0.5, surface: 'sand' },
    { from: 0.815, to: 0.9, surface: 'dirt' },
  ],
  points: [
    { x: 0, z: 0 }, { x: 0, z: 11 }, { x: 0, z: 22 }, { x: 0, z: 33 },
    { x: 0, z: 44 }, { x: 0, z: 55 }, { x: 0, z: 66 }, { x: 0, z: 77 },
    { x: 0, z: 88 }, { x: 0, z: 99 }, { x: 0, z: 110 }, { x: -1.2, z: 117.4 },
    { x: -4.6, z: 124.1 }, { x: -9.9, z: 129.4 }, { x: -16.6, z: 132.8 }, { x: -24, z: 134 },
    { x: -34, z: 134 }, { x: -44, z: 134 }, { x: -54, z: 134 }, { x: -64, z: 134 },
    { x: -74, z: 134 }, { x: -81.3, z: 134.8 }, { x: -88.2, z: 137 }, { x: -94.6, z: 140.7 },
    { x: -100, z: 145.6 }, { x: -104.3, z: 151.5 }, { x: -109.3, z: 160.2 }, { x: -114.3, z: 168.8 },
    { x: -119.3, z: 177.5 }, { x: -123.8, z: 184.1 }, { x: -129.2, z: 190 }, { x: -135.4, z: 195 },
    { x: -142.3, z: 199.1 }, { x: -149.6, z: 202.2 }, { x: -157.4, z: 204.1 }, { x: -165.3, z: 205 },
    { x: -173.3, z: 204.6 }, { x: -181.2, z: 203.1 }, { x: -188.7, z: 200.5 }, { x: -195.8, z: 196.8 },
    { x: -202.3, z: 192.1 }, { x: -208, z: 186.5 }, { x: -212.9, z: 180.2 }, { x: -216.8, z: 173.2 },
    { x: -219.6, z: 165.8 }, { x: -221.4, z: 158 }, { x: -221.9, z: 150 }, { x: -221.9, z: 138.5 },
    { x: -221.9, z: 127.1 }, { x: -221.9, z: 115.7 }, { x: -221.9, z: 104.2 }, { x: -221.9, z: 92.8 },
    { x: -221.9, z: 81.4 }, { x: -221.9, z: 69.9 }, { x: -221.9, z: 58.5 }, { x: -221.9, z: 47.1 },
    { x: -221.9, z: 35.6 }, { x: -221.9, z: 24.2 }, { x: -221.9, z: 12.8 }, { x: -221.9, z: 1.3 },
    { x: -221.9, z: -10.1 }, { x: -221.2, z: -17.9 }, { x: -218.9, z: -25.4 }, { x: -215.2, z: -32.3 },
    { x: -210.2, z: -38.4 }, { x: -204.2, z: -43.4 }, { x: -197.2, z: -47.1 }, { x: -189.7, z: -49.3 },
    { x: -181.9, z: -50.1 }, { x: -170.9, z: -50.1 }, { x: -159.8, z: -50.1 }, { x: -148.8, z: -50.1 },
    { x: -137.7, z: -50.1 }, { x: -126.6, z: -50.1 }, { x: -115.6, z: -50.1 }, { x: -104.5, z: -50.1 },
    { x: -93.4, z: -50.1 }, { x: -82.4, z: -50.1 }, { x: -71.3, z: -50.1 }, { x: -63.5, z: -50.7 },
    { x: -55.9, z: -52.6 }, { x: -48.6, z: -55.6 }, { x: -41.9, z: -59.7 }, { x: -36, z: -64.7 },
    { x: -30.7, z: -70.1 }, { x: -25.4, z: -75.4 }, { x: -19.4, z: -80.5 }, { x: -12.7, z: -84.6 },
    { x: -5.5, z: -87.6 }, { x: 2.2, z: -89.4 }, { x: 10, z: -90 }, { x: 20, z: -90 },
    { x: 30, z: -90 }, { x: 40, z: -90 }, { x: 50, z: -90 }, { x: 60, z: -90 },
    { x: 67.8, z: -89 }, { x: 75, z: -86 }, { x: 81.2, z: -81.2 }, { x: 86, z: -75 },
    { x: 89, z: -67.8 }, { x: 90, z: -60 }, { x: 90, z: -48 }, { x: 90, z: -36 },
    { x: 90, z: -24 }, { x: 90, z: -12 }, { x: 90, z: 0 }, { x: 88.5, z: 7.7 },
    { x: 84.1, z: 14.1 }, { x: 77.7, z: 18.5 }, { x: 70, z: 20 }, { x: 62.3, z: 18.5 },
    { x: 55.9, z: 14.1 }, { x: 51.5, z: 7.7 }, { x: 50, z: 0 }, { x: 50, z: -10 },
    { x: 50, z: -20 }, { x: 50, z: -30 }, { x: 48.8, z: -37.7 }, { x: 45.2, z: -44.7 },
    { x: 39.7, z: -50.2 }, { x: 32.7, z: -53.8 }, { x: 25, z: -55 }, { x: 17.3, z: -53.8 },
    { x: 10.3, z: -50.2 }, { x: 4.8, z: -44.7 }, { x: 1.2, z: -37.7 }, { x: 0, z: -30 },
    { x: 0, z: -20 }, { x: 0, z: -10 },
  ],
};
