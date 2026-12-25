// Chain reaction: a stunt world imported from a layout by Zeptjan, used with permission.
//
// GENERATED FILE: do not edit by hand. Made by tools/import-map.mjs from
// new-map/Chain-reaction-for-Claude.json with:
//   node tools/import-map.mjs new-map/Chain-reaction-for-Claude.json src/stunt/worlds/chain-reaction.js
// Change the converter (or the source) and run that again instead.
//
// Layout: 4507 placements of 11 piece types, rebuilt from our box blocks:
//      26  Straight road with side barriers (type 0)
//       1  Start road with side barriers (type 5)
//    3537  Pillar middle segment (type 20)
//      87  Short capped pillar (type 22)
//      43  Thin square plane (type 25)
//     586  Full rectangular block (type 29)
//       1  Wide flat finish platform and gate (type 78)
//     215  Narrow block bridge beam (type 130)
//       9  Cross intersection of narrow block beams (type 133)
//       1  Banked straight road (type 159)
//       1  Straight-to-banked road transition (type 167)
// 4841 boxes from 731 entries (the repeat rule carries the placement patterns).
// Roads, the banked road, the twisting transition and the finish platform are
// rebuilt as decks and barriers; see the converter for how.
//
// Medals: PLACEHOLDERS, not from a reference run (the standard car cannot
// complete this layout); an estimate of 33 s for a clean run. See the converter.
// Plain data. No imports.

export default {
  id: "chain-reaction",
  name: "Chain reaction",
  description: "A long road 200 m up twists into a bank, then wide decks, narrow beams and big gaps lead to a finish platform 30 m higher.",
  credit: "Layout by Zeptjan, used with permission",
  version: 1,
  spawn: { x: 0, y: 200.21, z: 398.65, yaw: 3.1415926536 },
  finish: { pos: [430, 232.2, 220], size: [38.25, 3.8, 2], quat: [0, 0.7071067812, 0, 0.7071067812] },
  medals: { gold: 28.1, silver: 31.4, bronze: 38 },
  blocks: [
    // pattern 0: Straight road with side barriers (type 0), palette 1, 18 placements
    { shape: 'box', pos: [0, 200.105, 40], size: [13.13, 0.21, 20], color: 0x949494, repeat: [{ count: 18, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-6.415, 200.575, 40], size: [0.3, 0.73, 20], color: 0x4d4d4d, repeat: [{ count: 18, step: [0, 0, 20] }] },
    { shape: 'box', pos: [6.415, 200.575, 40], size: [0.3, 0.73, 20], color: 0x4d4d4d, repeat: [{ count: 18, step: [0, 0, 20] }] },
    // pattern 1: Straight road with side barriers (type 0), palette 2, 8 placements
    { shape: 'box', pos: [390, 220.105, 40], size: [13.13, 0.21, 20], quat: [0, 1, 0, 0], color: 0x5077b2, repeat: [{ count: 8, step: [0, 0, 20] }] },
    { shape: 'box', pos: [396.415, 220.575, 40], size: [0.3, 0.73, 20], quat: [0, 1, 0, 0], color: 0x898989, repeat: [{ count: 8, step: [0, 0, 20] }] },
    { shape: 'box', pos: [383.585, 220.575, 40], size: [0.3, 0.73, 20], quat: [0, 1, 0, 0], color: 0x898989, repeat: [{ count: 8, step: [0, 0, 20] }] },
    // pattern 2: Start road with side barriers (type 5), palette 1, 1 placement
    { shape: 'box', pos: [0, 200.105, 400], size: [13.13, 0.21, 20], color: 0x949494 },
    { shape: 'box', pos: [-6.415, 200.575, 400], size: [0.3, 0.73, 20], color: 0x4d4d4d },
    { shape: 'box', pos: [6.415, 200.575, 400], size: [0.3, 0.73, 20], color: 0x4d4d4d },
    // pattern 3: Pillar middle segment (type 20), palette 3, 144 placements
    { shape: 'box', pos: [-70, 2.5, 110], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 9, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 2.5, 310], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 9, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 2.5, 110], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 9, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 2.5, 310], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 9, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 4: Pillar middle segment (type 20), palette 3, 8 placements
    { shape: 'box', pos: [-70, 227.5, 110], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 227.5, 310], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 5: Pillar middle segment (type 20), palette 3, 6 placements
    { shape: 'box', pos: [-60, 257.5, 120], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [370, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    // pattern 6: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [-60, 257.5, 320], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 7: Pillar middle segment (type 20), palette 3, 16 placements
    { shape: 'box', pos: [-35, 27.5, 410], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 8, step: [0, 25, 0] }] },
    // pattern 8: Pillar middle segment (type 20), palette 3, 54 placements
    { shape: 'box', pos: [-25, 27.5, 100], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 9, step: [0, 25, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 27.5, 340], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 9, step: [0, 25, 0] }] },
    // pattern 9: Pillar middle segment (type 20), palette 3, 6 placements
    { shape: 'box', pos: [-20, 237.5, 100], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-20, 237.5, 340], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [40, 0, 0] }] },
    // pattern 10: Pillar middle segment (type 20), palette 3, 6 placements
    { shape: 'box', pos: [-5, 197.5, 100], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [10, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-5, 197.5, 340], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [10, 0, 0] }] },
    // pattern 11: Pillar middle segment (type 20), palette 3, 8 placements
    { shape: 'box', pos: [50, 227.5, 310], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 12: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [60, 237.5, 120], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 13: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [60, 277.5, 320], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 14: Pillar middle segment (type 20), palette 3, 48 placements
    { shape: 'box', pos: [80, 27.5, -80], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 27.5, -80], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 15: Pillar middle segment (type 20), palette 3, 4 placements
    { shape: 'box', pos: [80, 217.5, -80], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 16: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [90, 162.5, -70], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 20, 0] }] },
    // pattern 17: Pillar middle segment (type 20), palette 3, 44 placements
    { shape: 'box', pos: [100, 2.5, -140], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 11, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 18: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [110, 277.5, -130], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 19: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [130, 162.5, -30], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 20, 0] }] },
    // pattern 20: Pillar middle segment (type 20), palette 3, 18 placements
    { shape: 'box', pos: [150, 27.5, -100], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 9, step: [0, 25, 0] }] },
    // pattern 21: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [180, 162.5, -60], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 20, 0] }] },
    // pattern 22: Pillar middle segment (type 20), palette 3, 40 placements
    { shape: 'box', pos: [240, 2.5, -130], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 10, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 23: Pillar middle segment (type 20), palette 3, 4 placements
    { shape: 'box', pos: [250, 227.5, -80], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 24: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [250, 257.5, -120], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 25: Pillar middle segment (type 20), palette 3, 44 placements
    { shape: 'box', pos: [260, 2.5, 40], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 11, step: [0, 25, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 26: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [260, 162.5, -40], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 20, 0] }] },
    // pattern 27: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [270, 277.5, 50], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 28: Pillar middle segment (type 20), palette 3, 40 placements
    { shape: 'box', pos: [300, 2.5, 110], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 10, step: [0, 25, 0] }] },
    { shape: 'box', pos: [500, 2.5, 110], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 10, step: [0, 25, 0] }] },
    // pattern 29: Pillar middle segment (type 20), palette 3, 20 placements
    { shape: 'box', pos: [300, 2.5, 130], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 10, step: [0, 25, 0] }] },
    // pattern 30: Pillar middle segment (type 20), palette 3, 48 placements
    { shape: 'box', pos: [360, 27.5, -30], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 27.5, 60], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 27.5, 170], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 80] }] },
    // pattern 31: Pillar middle segment (type 20), palette 3, 4 placements
    { shape: 'box', pos: [360, 217.5, -30], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [100, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 32: Pillar middle segment (type 20), palette 3, 8 placements
    { shape: 'box', pos: [360, 227.5, 60], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 33: Pillar middle segment (type 20), palette 3, 6 placements
    { shape: 'box', pos: [360, 227.5, 170], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 25, 0] }, { count: 2, step: [0, 0, 80] }] },
    // pattern 34: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [370, 162.5, -20], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 20, 0] }] },
    // pattern 35: Pillar middle segment (type 20), palette 3, 4 placements
    { shape: 'box', pos: [380, 162.5, 170], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 4, step: [0, 20, 0] }] },
    // pattern 36: Pillar middle segment (type 20), palette 3, 26 placements
    { shape: 'box', pos: [395, 27.5, 290], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 7, step: [0, 25, 0] }] },
    { shape: 'box', pos: [395, 197.5, 290], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 6, step: [0, 5, 0] }] },
    // pattern 37: Pillar middle segment (type 20), palette 3, 36 placements
    { shape: 'box', pos: [400, 27.5, 200], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 9, step: [0, 25, 0] }, { count: 2, step: [0, 0, 40] }] },
    // pattern 38: Pillar middle segment (type 20), palette 3, 4 placements
    { shape: 'box', pos: [400, 162.5, 190], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 4, step: [0, 20, 0] }] },
    // pattern 39: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [410, 162.5, 20], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 20, 0] }] },
    // pattern 40: Pillar middle segment (type 20), palette 3, 16 placements
    { shape: 'box', pos: [420, 27.5, 60], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 41: Pillar middle segment (type 20), palette 3, 12 placements
    { shape: 'box', pos: [425, 197.5, 290], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 6, step: [0, 5, 0] }] },
    // pattern 42: Pillar middle segment (type 20), palette 3, 16 placements
    { shape: 'box', pos: [460, 27.5, -30], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 8, step: [0, 25, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 43: Pillar middle segment (type 20), palette 3, 9 placements
    { shape: 'box', pos: [490, 27.5, 250], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 9, step: [0, 25, 0] }] },
    // pattern 44: Pillar middle segment (type 20), palette 3, 22 placements
    { shape: 'box', pos: [500, 2.5, 90], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 11, step: [0, 25, 0] }] },
    // pattern 45: Pillar middle segment (type 20), palette 3, 9 placements
    { shape: 'box', pos: [500, 27.5, -20], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 9, step: [0, 25, 0] }] },
    // pattern 46: Pillar middle segment (type 20), palette 3, 2 placements
    { shape: 'box', pos: [500, 252.5, 110], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 47: Pillar middle segment (type 20), palette 3, 3 placements
    { shape: 'box', pos: [510, 277.5, 100], size: [2, 5, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 48: Pillar middle segment (type 20), palette 2, 560 placements
    { shape: 'box', pos: [-70, 7.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 7.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 32.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 32.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 57.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 57.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 82.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 82.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 107.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 107.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 132.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 132.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 157.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 157.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 182.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 182.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 207.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 207.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 7.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 7.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 32.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 32.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 57.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 57.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 82.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 82.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 107.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 107.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 132.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 132.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 157.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 157.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 182.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 182.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 207.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 207.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 49: Pillar middle segment (type 20), palette 2, 24 placements
    { shape: 'box', pos: [-70, 222.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 10, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 222.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 10, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 237.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [-70, 237.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 50: Pillar middle segment (type 20), palette 2, 68 placements
    { shape: 'box', pos: [-35, 12.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 32.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 57.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 82.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 107.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 132.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 157.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 182.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-35, 207.5, 410], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    // pattern 51: Pillar middle segment (type 20), palette 2, 222 placements
    { shape: 'box', pos: [-25, 12.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 12.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 32.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 32.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 57.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 57.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 82.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 82.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 107.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 107.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 132.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 132.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 157.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 157.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 182.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 182.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 207.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 207.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-25, 232.5, 100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 232.5, 340], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 2, step: [0, 5, 0] }] },
    // pattern 52: Pillar middle segment (type 20), palette 2, 24 placements
    { shape: 'box', pos: [50, 222.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 10, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 237.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [50, 257.5, 310], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 53: Pillar middle segment (type 20), palette 2, 198 placements
    { shape: 'box', pos: [80, 12.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 32.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 57.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 82.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 107.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 132.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 157.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 182.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [80, 207.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 12.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 32.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 57.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 82.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 107.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 132.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 157.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 182.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 207.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 54: Pillar middle segment (type 20), palette 2, 164 placements
    { shape: 'box', pos: [100, 7.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 32.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 57.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 82.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 107.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 132.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 157.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 182.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 207.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 232.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [100, 257.5, -140], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 55: Pillar middle segment (type 20), palette 2, 70 placements
    { shape: 'box', pos: [150, 12.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 32.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 57.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 82.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 107.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 132.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 157.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 182.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [150, 207.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [170, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    // pattern 56: Pillar middle segment (type 20), palette 2, 152 placements
    { shape: 'box', pos: [240, 7.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 32.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 57.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 82.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 107.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 132.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 157.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 182.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 207.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [240, 232.5, -130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 57: Pillar middle segment (type 20), palette 2, 14 placements
    { shape: 'box', pos: [250, 217.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 232.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 257.5, -80], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 58: Pillar middle segment (type 20), palette 2, 164 placements
    { shape: 'box', pos: [260, 7.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 32.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 57.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 82.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 107.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 132.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 157.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 182.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 207.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 232.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [260, 257.5, 40], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 59: Pillar middle segment (type 20), palette 2, 152 placements
    { shape: 'box', pos: [300, 7.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 32.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 57.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 82.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 107.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 132.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 157.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 182.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 207.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 232.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 7.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 32.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 57.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 82.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 107.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 132.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 157.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 182.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 207.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 232.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 5, 0] }] },
    // pattern 60: Pillar middle segment (type 20), palette 2, 76 placements
    { shape: 'box', pos: [300, 7.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 32.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 57.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 82.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 107.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 132.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 157.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 182.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 207.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [300, 232.5, 130], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 5, 0] }] },
    // pattern 61: Pillar middle segment (type 20), palette 2, 2 placements
    { shape: 'box', pos: [320, 232.5, -100], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }] },
    // pattern 62: Pillar middle segment (type 20), palette 2, 198 placements
    { shape: 'box', pos: [360, 12.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 12.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 12.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 32.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 32.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 32.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 57.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 57.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 57.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 82.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 82.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 82.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 107.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 107.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 107.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 132.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 132.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 132.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 157.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 157.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 157.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 182.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 182.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 182.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 207.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 207.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 207.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    // pattern 63: Pillar middle segment (type 20), palette 2, 28 placements
    { shape: 'box', pos: [360, 217.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 232.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 257.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 64: Pillar middle segment (type 20), palette 2, 28 placements
    { shape: 'box', pos: [360, 217.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 232.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 257.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    { shape: 'box', pos: [360, 282.5, 170], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 80] }] },
    // pattern 65: Pillar middle segment (type 20), palette 2, 60 placements
    { shape: 'box', pos: [395, 12.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 32.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 57.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 82.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 107.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 132.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 157.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [395, 182.5, 290], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 3, step: [0, 5, 0] }] },
    // pattern 66: Pillar middle segment (type 20), palette 2, 140 placements
    { shape: 'box', pos: [400, 12.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 32.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 57.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 82.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 107.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 132.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 157.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 182.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    { shape: 'box', pos: [400, 207.5, 200], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 40] }] },
    // pattern 67: Pillar middle segment (type 20), palette 2, 66 placements
    { shape: 'box', pos: [420, 12.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 32.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 57.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 82.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 107.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 132.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 157.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 182.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [420, 207.5, 60], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 68: Pillar middle segment (type 20), palette 2, 12 placements
    { shape: 'box', pos: [420, 207.5, 295], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [30, 0, 0] }, { count: 6, step: [0, 5, 0] }] },
    // pattern 69: Pillar middle segment (type 20), palette 2, 66 placements
    { shape: 'box', pos: [460, 12.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 32.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 57.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 82.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 107.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 132.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 157.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 182.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [460, 207.5, -30], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 70: Pillar middle segment (type 20), palette 2, 39 placements
    { shape: 'box', pos: [490, 12.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 32.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 57.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 82.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 107.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 132.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 157.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 182.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 207.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [490, 232.5, 250], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    // pattern 71: Pillar middle segment (type 20), palette 2, 82 placements
    { shape: 'box', pos: [500, 7.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 32.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 57.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 82.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 107.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 132.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 157.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 182.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 207.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 232.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 257.5, 90], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 72: Pillar middle segment (type 20), palette 2, 37 placements
    { shape: 'box', pos: [500, 12.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 32.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 57.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 82.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 107.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 132.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 157.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 182.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 207.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 4, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 232.5, -20], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [0, 5, 0] }] },
    // pattern 73: Pillar middle segment (type 20), palette 2, 6 placements
    { shape: 'box', pos: [500, 242.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 5, 0] }] },
    { shape: 'box', pos: [500, 257.5, 110], size: [2, 5, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 74: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [90, 167.5, -70], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [90, 187.5, -70], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [90, 207.5, -70], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 75: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [130, 167.5, -30], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [130, 187.5, -30], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [130, 207.5, -30], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 76: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [180, 167.5, -60], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [180, 187.5, -60], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [180, 207.5, -60], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 77: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [260, 167.5, -40], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [260, 187.5, -40], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [260, 207.5, -40], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 78: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [370, 167.5, -20], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [370, 187.5, -20], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [370, 207.5, -20], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 79: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [380, 167.5, 170], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [380, 187.5, 170], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [380, 207.5, 170], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 80: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [400, 167.5, 190], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [400, 187.5, 190], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [400, 207.5, 190], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 81: Pillar middle segment (type 20), palette 1, 9 placements
    { shape: 'box', pos: [410, 167.5, 20], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [410, 187.5, 20], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    { shape: 'box', pos: [410, 207.5, 20], size: [2, 5, 2], color: 0x7c7c7c, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 82: Pillar middle segment (type 20), palette 3, 9 placements
    { shape: 'box', pos: [390, 215, -67.5], size: [2, 5, 2], quat: [0.5, 0.5, 0.5, 0.5], color: 0x99713d, repeat: [{ count: 9, step: [0, 0, 5] }] },
    // pattern 83: Pillar middle segment (type 20), palette 3, 12 placements
    { shape: 'box', pos: [397.5, 225, 290], size: [2, 5, 2], quat: [0, 0, -0.7071067812, 0.7071067812], color: 0x99713d, repeat: [{ count: 6, step: [5, 0, 0] }] },
    { shape: 'box', pos: [447.5, 225, 290], size: [2, 5, 2], quat: [0, 0, -0.7071067812, 0.7071067812], color: 0x99713d, repeat: [{ count: 6, step: [5, 0, 0] }] },
    // pattern 84: Pillar middle segment (type 20), palette 3, 10 placements
    { shape: 'box', pos: [402.5, 195, 290], size: [2, 5, 2], quat: [0, 0, -0.7071067812, 0.7071067812], color: 0x99713d, repeat: [{ count: 5, step: [5, 0, 0] }] },
    { shape: 'box', pos: [452.5, 195, 290], size: [2, 5, 2], quat: [0, 0, -0.7071067812, 0.7071067812], color: 0x99713d, repeat: [{ count: 5, step: [5, 0, 0] }] },
    // pattern 85: Pillar middle segment (type 20), palette 2, 6 placements
    { shape: 'box', pos: [422.5, 235, 295], size: [2, 5, 2], quat: [0, 0, -0.7071067812, 0.7071067812], color: 0x2b4d7f, repeat: [{ count: 6, step: [5, 0, 0] }] },
    // pattern 86: Pillar middle segment (type 20), palette 2, 5 placements
    { shape: 'box', pos: [427.5, 205, 295], size: [2, 5, 2], quat: [0, 0, -0.7071067812, 0.7071067812], color: 0x2b4d7f, repeat: [{ count: 5, step: [5, 0, 0] }] },
    // pattern 87: Short capped pillar (type 22), palette 2, 2 placements
    { shape: 'box', pos: [-60, 270.25, 120], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 2, step: [370, 0, 0] }] },
    { shape: 'box', pos: [-60, 272.5, 120], size: [2, 4, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [370, 0, 0] }] },
    { shape: 'box', pos: [-60, 274.75, 120], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 2, step: [370, 0, 0] }] },
    // pattern 88: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [-60, 270.25, 320], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [-60, 272.5, 320], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [-60, 274.75, 320], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 89: Short capped pillar (type 22), palette 2, 6 placements
    { shape: 'box', pos: [-20, 245.25, 100], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-20, 247.5, 100], size: [2, 4, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-20, 249.75, 100], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-20, 245.25, 340], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 2, step: [40, 0, 0] }] },
    { shape: 'box', pos: [-20, 247.5, 340], size: [2, 4, 2], color: 0x2b4d7f, repeat: [{ count: 2, step: [40, 0, 0] }] },
    { shape: 'box', pos: [-20, 249.75, 340], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 2, step: [40, 0, 0] }] },
    // pattern 90: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [60, 250.25, 120], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [60, 252.5, 120], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [60, 254.75, 120], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 91: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [60, 290.25, 320], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [60, 292.5, 320], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [60, 294.75, 320], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 92: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [110, 290.25, -130], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [110, 292.5, -130], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [110, 294.75, -130], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 93: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [250, 270.25, -120], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [250, 272.5, -120], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [250, 274.75, -120], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 94: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [270, 290.25, 50], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [270, 292.5, 50], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [270, 294.75, 50], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 95: Short capped pillar (type 22), palette 2, 6 placements
    { shape: 'box', pos: [370, 265.25, 60], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 3, step: [20, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [370, 267.5, 60], size: [2, 4, 2], color: 0x2b4d7f, repeat: [{ count: 3, step: [20, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [370, 269.75, 60], size: [3, 0.5, 3], color: 0x2b4d7f, repeat: [{ count: 3, step: [20, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 96: Short capped pillar (type 22), palette 2, 1 placement
    { shape: 'box', pos: [510, 290.25, 100], size: [3, 0.5, 3], color: 0x2b4d7f },
    { shape: 'box', pos: [510, 292.5, 100], size: [2, 4, 2], color: 0x2b4d7f },
    { shape: 'box', pos: [510, 294.75, 100], size: [3, 0.5, 3], color: 0x2b4d7f },
    // pattern 97: Short capped pillar (type 22), palette 3, 15 placements
    { shape: 'box', pos: [-15, 245.25, 345], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [10, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-15, 247.5, 345], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [10, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [-15, 249.75, 345], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [10, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [10, 245.25, 345], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [10, 247.5, 345], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [10, 249.75, 345], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 5, step: [0, 5, 0] }] },
    // pattern 98: Short capped pillar (type 22), palette 3, 3 placements
    { shape: 'box', pos: [-10, 245.25, 345], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [15, 0, 0] }] },
    { shape: 'box', pos: [-10, 247.5, 345], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [15, 0, 0] }] },
    { shape: 'box', pos: [-10, 249.75, 345], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [15, 0, 0] }] },
    { shape: 'box', pos: [15, 245.25, 345], size: [3, 0.5, 3], color: 0x99713d },
    { shape: 'box', pos: [15, 247.5, 345], size: [2, 4, 2], color: 0x99713d },
    { shape: 'box', pos: [15, 249.75, 345], size: [3, 0.5, 3], color: 0x99713d },
    // pattern 99: Short capped pillar (type 22), palette 3, 1 placement
    { shape: 'box', pos: [-10, 265.25, 345], size: [3, 0.5, 3], color: 0x99713d },
    { shape: 'box', pos: [-10, 267.5, 345], size: [2, 4, 2], color: 0x99713d },
    { shape: 'box', pos: [-10, 269.75, 345], size: [3, 0.5, 3], color: 0x99713d },
    // pattern 100: Short capped pillar (type 22), palette 3, 1 placement
    { shape: 'box', pos: [5, 260.25, 345], size: [3, 0.5, 3], color: 0x99713d },
    { shape: 'box', pos: [5, 262.5, 345], size: [2, 4, 2], color: 0x99713d },
    { shape: 'box', pos: [5, 264.75, 345], size: [3, 0.5, 3], color: 0x99713d },
    // pattern 101: Short capped pillar (type 22), palette 3, 12 placements
    { shape: 'box', pos: [245, 265.25, -65], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }, { count: 3, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 267.5, -65], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }, { count: 3, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 269.75, -65], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }, { count: 3, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 265.25, -45], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }, { count: 3, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 267.5, -45], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }, { count: 3, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 269.75, -45], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }, { count: 3, step: [0, 0, 5] }] },
    // pattern 102: Short capped pillar (type 22), palette 3, 6 placements
    { shape: 'box', pos: [245, 270.25, -65], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 10] }] },
    { shape: 'box', pos: [245, 272.5, -65], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 10] }] },
    { shape: 'box', pos: [245, 274.75, -65], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 10] }] },
    // pattern 103: Short capped pillar (type 22), palette 3, 2 placements
    { shape: 'box', pos: [245, 270.25, -45], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 5, 0] }] },
    { shape: 'box', pos: [245, 272.5, -45], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [0, 5, 0] }] },
    { shape: 'box', pos: [245, 274.75, -45], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 5, 0] }] },
    // pattern 104: Short capped pillar (type 22), palette 3, 2 placements
    { shape: 'box', pos: [245, 275.25, -40], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 277.5, -40], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [0, 0, 5] }] },
    { shape: 'box', pos: [245, 279.75, -40], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 0, 5] }] },
    // pattern 105: Short capped pillar (type 22), palette 3, 1 placement
    { shape: 'box', pos: [245, 280.25, -35], size: [3, 0.5, 3], color: 0x99713d },
    { shape: 'box', pos: [245, 282.5, -35], size: [2, 4, 2], color: 0x99713d },
    { shape: 'box', pos: [245, 284.75, -35], size: [3, 0.5, 3], color: 0x99713d },
    // pattern 106: Short capped pillar (type 22), palette 3, 15 placements
    { shape: 'box', pos: [375, 265.25, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [375, 267.5, 115], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [375, 269.75, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [405, 265.25, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [405, 267.5, 115], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 5, step: [0, 5, 0] }] },
    { shape: 'box', pos: [405, 269.75, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 5, step: [0, 5, 0] }] },
    // pattern 107: Short capped pillar (type 22), palette 3, 6 placements
    { shape: 'box', pos: [380, 265.25, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [5, 0, 0] }, { count: 2, step: [0, 20, 0] }] },
    { shape: 'box', pos: [380, 267.5, 115], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [5, 0, 0] }, { count: 2, step: [0, 20, 0] }] },
    { shape: 'box', pos: [380, 269.75, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [5, 0, 0] }, { count: 2, step: [0, 20, 0] }] },
    { shape: 'box', pos: [400, 265.25, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }] },
    { shape: 'box', pos: [400, 267.5, 115], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }] },
    { shape: 'box', pos: [400, 269.75, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [0, 20, 0] }] },
    // pattern 108: Short capped pillar (type 22), palette 3, 2 placements
    { shape: 'box', pos: [380, 275.25, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [5, 0, 0] }] },
    { shape: 'box', pos: [380, 277.5, 115], size: [2, 4, 2], color: 0x99713d, repeat: [{ count: 2, step: [5, 0, 0] }] },
    { shape: 'box', pos: [380, 279.75, 115], size: [3, 0.5, 3], color: 0x99713d, repeat: [{ count: 2, step: [5, 0, 0] }] },
    // pattern 109: Thin square plane (type 25), palette 2, 9 placements
    { shape: 'box', pos: [90, 220.105, -70], size: [20, 0.21, 20], color: 0x5077b2, repeat: [{ count: 3, step: [20, 0, 0] }, { count: 3, step: [0, 0, 20] }] },
    // pattern 110: Thin square plane (type 25), palette 2, 1 placement
    { shape: 'box', pos: [170, 220.105, -50], size: [20, 0.21, 20], color: 0x5077b2 },
    // pattern 111: Thin square plane (type 25), palette 2, 3 placements
    { shape: 'box', pos: [390, 220.105, 200], size: [20, 0.21, 20], color: 0x5077b2, repeat: [{ count: 3, step: [0, 0, 20] }] },
    // pattern 112: Thin square plane (type 25), palette 2, 6 placements
    { shape: 'box', pos: [410, 230.105, 210], size: [20, 0.21, 20], color: 0x5077b2, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [470, 230.105, 210], size: [20, 0.21, 20], color: 0x5077b2, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 113: Thin square plane (type 25), palette 2, 6 placements
    { shape: 'box', pos: [430, 220.105, -20], size: [20, 0.21, 20], color: 0x5077b2, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 3, step: [0, 0, 20] }] },
    // pattern 114: Thin square plane (type 25), palette 3, 1 placement
    { shape: 'box', pos: [150, 220.105, -55], size: [20, 0.21, 20], quat: [0, 0.7071067812, 0, -0.7071067812], color: 0x997240 },
    // pattern 115: Thin square plane (type 25), palette 2, 8 placements
    { shape: 'box', pos: [180, 220.105, -50], size: [20, 0.21, 20], quat: [0, 0.7071067812, 0, -0.7071067812], color: 0x5077b2, repeat: [{ count: 8, step: [20, 0, 0] }] },
    // pattern 116: Thin square plane (type 25), palette 2, 6 placements
    { shape: 'box', pos: [370, 220.105, -20], size: [20, 0.21, 20], quat: [0, 0.7071067812, 0, -0.7071067812], color: 0x5077b2, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 3, step: [0, 0, 20] }] },
    // pattern 117: Thin square plane (type 25), palette 2, 2 placements
    { shape: 'box', pos: [390, 220.105, 0], size: [20, 0.21, 20], quat: [0, 0.7071067812, 0, -0.7071067812], color: 0x5077b2, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 118: Thin square plane (type 25), palette 3, 1 placement
    { shape: 'box', pos: [390, 220.105, -20], size: [20, 0.21, 20], quat: [0, 1, 0, 0], color: 0x997240 },
    // pattern 119: Full rectangular block (type 29), palette 35, 8 placements
    { shape: 'box', pos: [-70, 242.5, 110], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    { shape: 'box', pos: [300, 242.5, 110], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 120: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [-70, 242.5, 310], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 121: Full rectangular block (type 29), palette 35, 2 placements
    { shape: 'box', pos: [-60, 252.5, 120], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [370, 0, 0] }] },
    // pattern 122: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [-60, 252.5, 320], size: [20, 5, 20], color: 0x93862d },
    // pattern 123: Full rectangular block (type 29), palette 35, 2 placements
    { shape: 'box', pos: [-35, 222.5, 410], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [70, 0, 0] }] },
    // pattern 124: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [50, 222.5, 110], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 125: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [50, 262.5, 310], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 126: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [60, 232.5, 120], size: [20, 5, 20], color: 0x93862d },
    // pattern 127: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [60, 272.5, 320], size: [20, 5, 20], color: 0x93862d },
    // pattern 128: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [100, 262.5, -140], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 129: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [110, 272.5, -130], size: [20, 5, 20], color: 0x93862d },
    // pattern 130: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [150, 232.5, -100], size: [20, 5, 20], color: 0x93862d },
    // pattern 131: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [240, 242.5, -130], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 132: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [250, 252.5, -120], size: [20, 5, 20], color: 0x93862d },
    // pattern 133: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [260, 262.5, 40], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 134: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [270, 272.5, 50], size: [20, 5, 20], color: 0x93862d },
    // pattern 135: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [320, 242.5, -100], size: [20, 5, 20], color: 0x93862d },
    // pattern 136: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [490, 252.5, 250], size: [20, 5, 20], color: 0x93862d },
    // pattern 137: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [500, 242.5, -20], size: [20, 5, 20], color: 0x93862d },
    // pattern 138: Full rectangular block (type 29), palette 35, 4 placements
    { shape: 'box', pos: [500, 262.5, 90], size: [20, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 139: Full rectangular block (type 29), palette 35, 1 placement
    { shape: 'box', pos: [510, 272.5, 100], size: [20, 5, 20], color: 0x93862d },
    // pattern 140: Full rectangular block (type 29), palette 32, 156 placements
    { shape: 'box', pos: [-60, 2.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 8, step: [0, 5, 0] }, { count: 2, step: [0, 0, 200] }] },
    { shape: 'box', pos: [-60, 47.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 7, step: [0, 5, 0] }, { count: 2, step: [0, 0, 200] }] },
    { shape: 'box', pos: [-60, 87.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 7, step: [0, 5, 0] }, { count: 2, step: [0, 0, 200] }] },
    { shape: 'box', pos: [-60, 127.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 7, step: [0, 5, 0] }, { count: 2, step: [0, 0, 200] }] },
    { shape: 'box', pos: [-60, 167.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 7, step: [0, 5, 0] }, { count: 2, step: [0, 0, 200] }] },
    { shape: 'box', pos: [-60, 207.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 3, step: [0, 5, 0] }, { count: 2, step: [0, 0, 200] }] },
    // pattern 141: Full rectangular block (type 29), palette 32, 8 placements
    { shape: 'box', pos: [-60, 222.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [370, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    // pattern 142: Full rectangular block (type 29), palette 32, 8 placements
    { shape: 'box', pos: [-60, 222.5, 320], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 4, step: [0, 5, 0] }] },
    // pattern 143: Full rectangular block (type 29), palette 32, 2 placements
    { shape: 'box', pos: [-35, 2.5, 410], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [70, 0, 0] }] },
    // pattern 144: Full rectangular block (type 29), palette 32, 6 placements
    { shape: 'box', pos: [-25, 2.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 2.5, 340], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [50, 0, 0] }] },
    // pattern 145: Full rectangular block (type 29), palette 32, 3 placements
    { shape: 'box', pos: [60, 247.5, 320], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 146: Full rectangular block (type 29), palette 32, 6 placements
    { shape: 'box', pos: [80, 2.5, -80], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 2.5, -80], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 147: Full rectangular block (type 29), palette 32, 46 placements
    { shape: 'box', pos: [110, 2.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 8, step: [0, 5, 0] }] },
    { shape: 'box', pos: [110, 47.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [110, 87.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [110, 127.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [110, 167.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [110, 207.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [110, 247.5, -130], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 148: Full rectangular block (type 29), palette 32, 2 placements
    { shape: 'box', pos: [150, 2.5, -100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [170, 0, 0] }] },
    // pattern 149: Full rectangular block (type 29), palette 32, 43 placements
    { shape: 'box', pos: [250, 2.5, -120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 8, step: [0, 5, 0] }] },
    { shape: 'box', pos: [250, 47.5, -120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [250, 87.5, -120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [250, 127.5, -120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [250, 167.5, -120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [250, 207.5, -120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    // pattern 150: Full rectangular block (type 29), palette 32, 46 placements
    { shape: 'box', pos: [270, 2.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 8, step: [0, 5, 0] }] },
    { shape: 'box', pos: [270, 47.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [270, 87.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [270, 127.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [270, 167.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [270, 207.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [270, 247.5, 50], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 151: Full rectangular block (type 29), palette 32, 39 placements
    { shape: 'box', pos: [310, 2.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 8, step: [0, 5, 0] }] },
    { shape: 'box', pos: [310, 47.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [310, 87.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [310, 127.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [310, 167.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [310, 207.5, 120], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 152: Full rectangular block (type 29), palette 32, 6 placements
    { shape: 'box', pos: [360, 2.5, -30], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 2.5, 60], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 2.5, 170], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [0, 0, 80] }] },
    // pattern 153: Full rectangular block (type 29), palette 32, 2 placements
    { shape: 'box', pos: [395, 2.5, 290], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [80, 0, 0] }] },
    // pattern 154: Full rectangular block (type 29), palette 32, 4 placements
    { shape: 'box', pos: [400, 2.5, 200], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 2, step: [0, 0, 40] }] },
    // pattern 155: Full rectangular block (type 29), palette 32, 2 placements
    { shape: 'box', pos: [420, 2.5, 60], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 156: Full rectangular block (type 29), palette 32, 2 placements
    { shape: 'box', pos: [460, 2.5, -30], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 157: Full rectangular block (type 29), palette 32, 1 placement
    { shape: 'box', pos: [490, 2.5, 250], size: [20, 5, 20], color: 0x131313 },
    // pattern 158: Full rectangular block (type 29), palette 32, 1 placement
    { shape: 'box', pos: [500, 2.5, -20], size: [20, 5, 20], color: 0x131313 },
    // pattern 159: Full rectangular block (type 29), palette 32, 46 placements
    { shape: 'box', pos: [510, 2.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 8, step: [0, 5, 0] }] },
    { shape: 'box', pos: [510, 47.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [510, 87.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [510, 127.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [510, 167.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [510, 207.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 7, step: [0, 5, 0] }] },
    { shape: 'box', pos: [510, 247.5, 100], size: [20, 5, 20], color: 0x131313, repeat: [{ count: 3, step: [0, 5, 0] }] },
    // pattern 160: Full rectangular block (type 29), palette 38, 20 placements
    { shape: 'box', pos: [-60, 42.5, 120], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [120, 0, 0] }, { count: 5, step: [0, 40, 0] }, { count: 2, step: [0, 0, 200] }] },
    // pattern 161: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [-60, 247.5, 120], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [370, 0, 0] }] },
    // pattern 162: Full rectangular block (type 29), palette 38, 1 placement
    { shape: 'box', pos: [-60, 247.5, 320], size: [20, 5, 20], color: 0x20244b },
    // pattern 163: Full rectangular block (type 29), palette 38, 4 placements
    { shape: 'box', pos: [-35, 7.5, 410], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [70, 0, 0] }, { count: 2, step: [0, 220, 0] }] },
    // pattern 164: Full rectangular block (type 29), palette 38, 6 placements
    { shape: 'box', pos: [-25, 7.5, 100], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [50, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-25, 7.5, 340], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [50, 0, 0] }] },
    // pattern 165: Full rectangular block (type 29), palette 38, 1 placement
    { shape: 'box', pos: [60, 227.5, 120], size: [20, 5, 20], color: 0x20244b },
    // pattern 166: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [60, 242.5, 320], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 25, 0] }] },
    // pattern 167: Full rectangular block (type 29), palette 38, 6 placements
    { shape: 'box', pos: [80, 7.5, -80], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [250, 7.5, -80], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 168: Full rectangular block (type 29), palette 38, 7 placements
    { shape: 'box', pos: [110, 42.5, -130], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 6, step: [0, 40, 0] }] },
    { shape: 'box', pos: [110, 267.5, -130], size: [20, 5, 20], color: 0x20244b },
    // pattern 169: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [150, 7.5, -100], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [170, 0, 0] }] },
    // pattern 170: Full rectangular block (type 29), palette 38, 1 placement
    { shape: 'box', pos: [150, 237.5, -100], size: [20, 5, 20], color: 0x20244b },
    // pattern 171: Full rectangular block (type 29), palette 38, 6 placements
    { shape: 'box', pos: [250, 42.5, -120], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 5, step: [0, 40, 0] }] },
    { shape: 'box', pos: [250, 247.5, -120], size: [20, 5, 20], color: 0x20244b },
    // pattern 172: Full rectangular block (type 29), palette 38, 7 placements
    { shape: 'box', pos: [270, 42.5, 50], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 6, step: [0, 40, 0] }] },
    { shape: 'box', pos: [270, 267.5, 50], size: [20, 5, 20], color: 0x20244b },
    // pattern 173: Full rectangular block (type 29), palette 38, 5 placements
    { shape: 'box', pos: [310, 42.5, 120], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 5, step: [0, 40, 0] }] },
    // pattern 174: Full rectangular block (type 29), palette 38, 1 placement
    { shape: 'box', pos: [320, 247.5, -100], size: [20, 5, 20], color: 0x20244b },
    // pattern 175: Full rectangular block (type 29), palette 38, 8 placements
    { shape: 'box', pos: [355, 222.5, 170], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 4, step: [0, 20, 0] }, { count: 2, step: [0, 0, 80] }] },
    // pattern 176: Full rectangular block (type 29), palette 38, 6 placements
    { shape: 'box', pos: [360, 7.5, -30], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 7.5, 60], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [360, 7.5, 170], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 0, 80] }] },
    // pattern 177: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [395, 7.5, 290], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [80, 0, 0] }] },
    // pattern 178: Full rectangular block (type 29), palette 38, 4 placements
    { shape: 'box', pos: [400, 7.5, 200], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 2, step: [0, 0, 40] }] },
    // pattern 179: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [420, 7.5, 60], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 180: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [460, 7.5, -30], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 0, 60] }] },
    // pattern 181: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [490, 7.5, 250], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 250, 0] }] },
    // pattern 182: Full rectangular block (type 29), palette 38, 2 placements
    { shape: 'box', pos: [500, 7.5, -20], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 2, step: [0, 240, 0] }] },
    // pattern 183: Full rectangular block (type 29), palette 38, 7 placements
    { shape: 'box', pos: [510, 42.5, 100], size: [20, 5, 20], color: 0x20244b, repeat: [{ count: 6, step: [0, 40, 0] }] },
    { shape: 'box', pos: [510, 267.5, 100], size: [20, 5, 20], color: 0x20244b },
    // pattern 184: Wide flat finish platform and gate (type 78), palette 3, 1 placement
    { shape: 'box', pos: [430, 230.105, 220], size: [40, 0.21, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x997240 },
    // pattern 185: Narrow block bridge beam (type 130), palette 37, 8 placements
    { shape: 'box', pos: [-70, 162.5, 120], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    { shape: 'box', pos: [300, 162.5, 120], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 186: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [-70, 162.5, 320], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 187: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [50, 142.5, 120], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 188: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [50, 182.5, 320], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 189: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [100, 182.5, -130], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 190: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [240, 162.5, -120], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 191: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [260, 182.5, 50], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 192: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [500, 182.5, 100], size: [1.96, 5, 20], color: 0x236363, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 40, 0] }] },
    // pattern 193: Narrow block bridge beam (type 130), palette 35, 4 placements
    { shape: 'box', pos: [-70, 232.5, 120], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    { shape: 'box', pos: [300, 232.5, 120], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 194: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [-70, 232.5, 320], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 195: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [50, 212.5, 120], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 196: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [50, 252.5, 320], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 197: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [100, 252.5, -130], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 198: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [240, 232.5, -120], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 199: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [260, 252.5, 50], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 200: Narrow block bridge beam (type 130), palette 35, 8 placements
    { shape: 'box', pos: [360, 212.5, 180], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [0, 90, 0] }, { count: 4, step: [0, 0, 20] }] },
    // pattern 201: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [500, 252.5, 100], size: [1.96, 5, 20], color: 0x93862d, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 202: Narrow block bridge beam (type 130), palette 37, 8 placements
    { shape: 'box', pos: [-60, 162.5, 110], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [370, 0, 0] }, { count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 203: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [-60, 162.5, 310], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 204: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [60, 142.5, 110], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 205: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [60, 182.5, 310], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 206: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [110, 182.5, -140], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 207: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [250, 162.5, -130], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 208: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [270, 182.5, 40], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 209: Narrow block bridge beam (type 130), palette 37, 4 placements
    { shape: 'box', pos: [510, 182.5, 90], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x236363, repeat: [{ count: 2, step: [0, 40, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 210: Narrow block bridge beam (type 130), palette 35, 4 placements
    { shape: 'box', pos: [-60, 232.5, 110], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [370, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 211: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [-60, 232.5, 310], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 212: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [60, 212.5, 110], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 213: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [60, 252.5, 310], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 214: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [110, 252.5, -140], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 215: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [250, 232.5, -130], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 216: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [270, 252.5, 40], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 217: Narrow block bridge beam (type 130), palette 35, 2 placements
    { shape: 'box', pos: [510, 252.5, 90], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x93862d, repeat: [{ count: 2, step: [0, 0, 20] }] },
    // pattern 218: Narrow block bridge beam (type 130), palette 32, 6 placements
    { shape: 'box', pos: [-10, 195, 102.5], size: [1.96, 5, 20], quat: [0.5, 0.5, 0.5, 0.5], color: 0x131313, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-10, 195, 342.5], size: [1.96, 5, 20], quat: [0.5, 0.5, 0.5, 0.5], color: 0x131313, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 219: Narrow block bridge beam (type 130), palette 3, 6 placements
    { shape: 'box', pos: [-10, 240, 102.5], size: [1.96, 5, 20], quat: [0.5, 0.5, 0.5, 0.5], color: 0xb78f5b, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 100] }] },
    { shape: 'box', pos: [-10, 240, 342.5], size: [1.96, 5, 20], quat: [0.5, 0.5, 0.5, 0.5], color: 0xb78f5b, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 220: Narrow block bridge beam (type 130), palette 3, 6 placements
    { shape: 'box', pos: [370, 260, 62.5], size: [1.96, 5, 20], quat: [0.5, 0.5, 0.5, 0.5], color: 0xb78f5b, repeat: [{ count: 3, step: [20, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 221: Narrow block bridge beam (type 130), palette 32, 10 placements
    { shape: 'box', pos: [-10, 247.5, 340], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    // pattern 222: Narrow block bridge beam (type 130), palette 32, 6 placements
    { shape: 'box', pos: [90, 217.5, -80], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313, repeat: [{ count: 3, step: [20, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 223: Narrow block bridge beam (type 130), palette 32, 8 placements
    { shape: 'box', pos: [370, 217.5, -30], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313, repeat: [{ count: 2, step: [40, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    { shape: 'box', pos: [430, 217.5, -30], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 2, step: [0, 0, 60] }] },
    // pattern 224: Narrow block bridge beam (type 130), palette 32, 10 placements
    { shape: 'box', pos: [380, 267.5, 120], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313, repeat: [{ count: 2, step: [20, 0, 0] }, { count: 5, step: [0, 5, 0] }] },
    // pattern 225: Narrow block bridge beam (type 130), palette 32, 1 placement
    { shape: 'box', pos: [390, 217.5, 30], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313 },
    // pattern 226: Narrow block bridge beam (type 130), palette 32, 8 placements
    { shape: 'box', pos: [410, 227.5, 200], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, 0.7071067812], color: 0x131313, repeat: [{ count: 4, step: [20, 0, 0] }, { count: 2, step: [0, 0, 40] }] },
    // pattern 227: Narrow block bridge beam (type 130), palette 3, 1 placement
    { shape: 'box', pos: [2.5, 200, -60], size: [1.96, 5, 20], quat: [0.7071067812, -0.7071067812, 0, 0], color: 0xb78f5b },
    // pattern 228: Narrow block bridge beam (type 130), palette 32, 6 placements
    { shape: 'box', pos: [80, 217.5, -70], size: [1.96, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [60, 0, 0] }, { count: 3, step: [0, 0, 20] }] },
    // pattern 229: Narrow block bridge beam (type 130), palette 32, 10 placements
    { shape: 'box', pos: [250, 267.5, -60], size: [1.96, 5, 20], color: 0x131313, repeat: [{ count: 5, step: [0, 5, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 230: Narrow block bridge beam (type 130), palette 32, 6 placements
    { shape: 'box', pos: [360, 217.5, -20], size: [1.96, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [100, 0, 0] }, { count: 3, step: [0, 0, 20] }] },
    // pattern 231: Narrow block bridge beam (type 130), palette 32, 4 placements
    { shape: 'box', pos: [400, 227.5, 210], size: [1.96, 5, 20], color: 0x131313, repeat: [{ count: 2, step: [80, 0, 0] }, { count: 2, step: [0, 0, 20] }] },
    // pattern 232: Narrow block bridge beam (type 130), palette 3, 3 placements
    { shape: 'box', pos: [250, 262.5, -70], size: [1.96, 5, 20], color: 0xb78f5b, repeat: [{ count: 3, step: [0, 0, 20] }] },
    // pattern 233: Narrow block bridge beam (type 130), palette 3, 3 placements
    { shape: 'box', pos: [400, 222.5, 220], size: [1.96, 5, 20], color: 0xb78f5b, repeat: [{ count: 2, step: [0, 10, 0] }] },
    { shape: 'box', pos: [400, 237.5, 220], size: [1.96, 5, 20], color: 0xb78f5b },
    // pattern 234: Narrow block bridge beam (type 130), palette 3, 2 placements
    { shape: 'box', pos: [320, 222.5, -50], size: [1.96, 5, 20], quat: [0, 0.7071067812, 0, -0.7071067812], color: 0xb78f5b, repeat: [{ count: 2, step: [20, 0, 0] }] },
    // pattern 235: Narrow block bridge beam (type 130), palette 3, 1 placement
    { shape: 'box', pos: [390, 222.5, 220], size: [1.96, 5, 20], quat: [0, 1, 0, 0], color: 0xb78f5b },
    // pattern 236: Narrow block bridge beam (type 130), palette 1, 2 placements
    { shape: 'box', pos: [400, 227.5, 220], size: [1.96, 5, 20], color: 0x7e7e7e, repeat: [{ count: 2, step: [0, 15, 0] }] },
    // pattern 237: Cross intersection of narrow block beams (type 133), palette 3, 9 placements
    { shape: 'box', pos: [372.5, 235, 190], size: [1.96, 5, 20], quat: [0.5, 0.5, 0.5, -0.5], color: 0xb78f5b, repeat: [{ count: 3, step: [0, 20, 0] }, { count: 3, step: [0, 0, 20] }] },
    { shape: 'box', pos: [372.5, 235, 190], size: [20, 5, 1.96], quat: [0.5, 0.5, 0.5, -0.5], color: 0xb78f5b, repeat: [{ count: 3, step: [0, 20, 0] }, { count: 3, step: [0, 0, 20] }] },
    // pattern 238: Banked straight road (type 159), palette 2, 1 placement
    { shape: 'box', pos: [0.073095, 200.040341, -40], size: [13.13, 0.21, 20], quat: [0, 0, -0.2252911599, 0.9742914827], color: 0x5077b2 },
    { shape: 'box', pos: [-5.484375, 203.278806, -40], size: [0.3, 0.73, 20], quat: [0, 0, -0.2252911599, 0.9742914827], color: 0x898989 },
    { shape: 'box', pos: [6.043223, 197.646455, -40], size: [0.3, 0.73, 20], quat: [0, 0, -0.2252911599, 0.9742914827], color: 0x898989 },
    // pattern 239: Straight-to-banked road transition (type 167), palette 1, 1 placement
    { shape: 'box', pos: [-5.444989, 200.128816, 27.5], size: [2.238333, 0.21, 5.100227], quat: [0.0047631698, -0.0001633028, -0.0011514134, 0.9999879798], color: 0x949494 },
    { shape: 'box', pos: [-3.281699, 200.119143, 27.5], size: [2.288333, 0.21, 5.10008], quat: [0.0028287784, -0.0001568852, -0.0011511047, 0.9999953242], color: 0x949494 },
    { shape: 'box', pos: [-1.09341, 200.109359, 27.5], size: [2.288333, 0.21, 5.100008], quat: [0.0008719361, -0.0001503901, -0.0011508045, 0.9999989464], color: 0x949494 },
    { shape: 'box', pos: [1.09488, 200.099574, 27.5], size: [2.288333, 0.21, 5.100012], quat: [-0.0010849363, -0.0001438921, -0.0011505166, 0.9999987393], color: 0x949494 },
    { shape: 'box', pos: [3.283169, 200.08979, 27.5], size: [2.288333, 0.21, 5.100093], quat: [-0.0030417713, -0.0001373915, -0.0011502408, 0.9999947028], color: 0x949494 },
    { shape: 'box', pos: [5.44646, 200.080118, 27.5], size: [2.238333, 0.21, 5.100248], quat: [-0.0049761483, -0.0001309628, -0.0011499803, 0.9999869491], color: 0x949494 },
    { shape: 'box', pos: [-6.412035, 200.60314, 27.5], size: [0.3, 0.73, 5.10032], quat: [0.0056283268, -0.0005864317, -0.0011539209, 0.9999833231], color: 0x4d4d4d },
    { shape: 'box', pos: [6.417708, 200.545775, 27.5], size: [0.3, 0.73, 5.100345], quat: [-0.0058440873, -0.0005483345, -0.0011474114, 0.9999821146], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.440679, 200.218437, 22.5], size: [2.238333, 0.21, 5.101737], quat: [0.0131638114, -0.0005644415, -0.0097690365, 0.9998654717], color: 0x949494 },
    { shape: 'box', pos: [-3.278002, 200.172356, 22.5], size: [2.288333, 0.21, 5.100614], quat: [0.0078185863, -0.0005028758, -0.0097671808, 0.9999216064], color: 0x949494 },
    { shape: 'box', pos: [-1.090333, 200.125743, 22.5], size: [2.288333, 0.21, 5.10006], quat: [0.0024095487, -0.0004405127, -0.009765121, 0.9999493199], color: 0x949494 },
    { shape: 'box', pos: [1.097337, 200.07913, 22.5], size: [2.288333, 0.21, 5.100091], quat: [-0.003000124, -0.0003780812, -0.0097628787, 0.9999477699], color: 0x949494 },
    { shape: 'box', pos: [3.285007, 200.032517, 22.5], size: [2.288333, 0.21, 5.100708], quat: [-0.008409007, -0.0003155993, -0.0097604554, 0.9999169578], color: 0x949494 },
    { shape: 'box', pos: [5.447684, 199.986437, 22.5], size: [2.238333, 0.21, 5.101893], quat: [-0.0137539278, -0.0002537996, -0.0097578833, 0.9998577643], color: 0x949494 },
    { shape: 'box', pos: [-6.399541, 200.708938, 22.5], size: [0.3, 0.73, 5.102448], quat: [0.0155440222, -0.0017531588, -0.009787868, 0.9998297392], color: 0x4d4d4d },
    { shape: 'box', pos: [6.426568, 200.43565, 22.5], size: [0.3, 0.73, 5.102632], quat: [-0.0161607512, -0.0013872229, -0.0097379118, 0.9998210234], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.428826, 200.38347, 17.5], size: [2.238333, 0.21, 5.103965], quat: [0.0198700877, -0.0011703414, -0.02548463, 0.999477035], color: 0x949494 },
    { shape: 'box', pos: [-3.268832, 200.270314, 17.5], size: [2.288333, 0.21, 5.101403], quat: [0.0118032619, -0.0009540302, -0.0254824076, 0.9996051319], color: 0x949494 },
    { shape: 'box', pos: [-1.083876, 200.155851, 17.5], size: [2.288333, 0.21, 5.100138], quat: [0.0036361829, -0.000734813, -0.0254786442, 0.9996684835], color: 0x949494 },
    { shape: 'box', pos: [1.101079, 200.041387, 17.5], size: [2.288333, 0.21, 5.100208], quat: [-0.0045330855, -0.0005153223, -0.025473361, 0.9996650906], color: 0x949494 },
    { shape: 'box', pos: [3.286035, 199.926924, 17.5], size: [2.288333, 0.21, 5.101614], quat: [-0.0126996347, -0.0002956945, -0.0254665654, 0.9995949609], color: 0x949494 },
    { shape: 'box', pos: [5.446029, 199.813768, 17.5], size: [2.238333, 0.21, 5.104316], quat: [-0.0207654176, -0.0000785749, -0.0254583714, 0.9994601856], color: 0x949494 },
    { shape: 'box', pos: [-6.371913, 200.903438, 17.5], size: [0.3, 0.73, 5.105589], quat: [0.0234333697, -0.0030192423, -0.0255262664, 0.9993949025], color: 0x4d4d4d },
    { shape: 'box', pos: [6.438284, 200.232349, 17.5], size: [0.3, 0.73, 5.106002], quat: [-0.0244222048, -0.0017333215, -0.0254114487, 0.999377211], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.404584, 200.606582, 12.5], size: [2.238333, 0.21, 5.106236], quat: [0.0248745867, -0.0020080049, -0.0467069058, 0.9985968595], color: 0x949494 },
    { shape: 'box', pos: [-3.251477, 200.402677, 12.5], size: [2.288333, 0.21, 5.102208], quat: [0.0147775106, -0.0015268092, -0.0467076318, 0.9987981233], color: 0x949494 },
    { shape: 'box', pos: [-1.073488, 200.196416, 12.5], size: [2.288333, 0.21, 5.100218], quat: [0.0045499218, -0.0010389568, -0.0467036906, 0.9988978847], color: 0x949494 },
    { shape: 'box', pos: [1.104501, 199.990154, 12.5], size: [2.288333, 0.21, 5.100326], quat: [-0.0056819776, -0.0005504648, -0.0466950501, 0.9988928793], color: 0x949494 },
    { shape: 'box', pos: [3.282489, 199.783893, 12.5], size: [2.288333, 0.21, 5.102532], quat: [-0.0159085308, -0.0000618009, -0.0466817297, 0.9987831251], color: 0x949494 },
    { shape: 'box', pos: [5.435597, 199.579988, 12.5], size: [2.238333, 0.21, 5.106773], quat: [-0.0260035707, 0.0004209914, -0.0466639959, 0.9985720347], color: 0x949494 },
    { shape: 'box', pos: [-6.32487, 201.165709, 12.5], size: [0.3, 0.73, 5.108787], quat: [0.0292863693, -0.0044159473, -0.0467695281, 0.9984665339], color: 0x4d4d4d },
    { shape: 'box', pos: [6.444482, 199.956417, 12.5], size: [0.3, 0.73, 5.10942], quat: [-0.0306234645, -0.0015554334, -0.0465874492, 0.9984434854], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.363578, 200.87005, 7.5], size: [2.238333, 0.21, 5.10804], quat: [0.0281721721, -0.0030073957, -0.0718375425, 0.9970138674], color: 0x949494 },
    { shape: 'box', pos: [-3.223513, 200.558873, 7.5], size: [2.288333, 0.21, 5.10285], quat: [0.0167370533, -0.0021782374, -0.0718448881, 0.9972730009], color: 0x949494 },
    { shape: 'box', pos: [-1.058717, 200.244101, 7.5], size: [2.288333, 0.21, 5.100283], quat: [0.0051496163, -0.001337381, -0.0718428266, 0.9974017752], color: 0x949494 },
    { shape: 'box', pos: [1.10608, 199.929328, 7.5], size: [2.288333, 0.21, 5.100418], quat: [-0.0064441164, -0.0004954145, -0.0718312102, 0.9973958618], color: 0x949494 },
    { shape: 'box', pos: [3.270876, 199.614555, 7.5], size: [2.288333, 0.21, 5.103254], quat: [-0.0180300559, 0.0003466331, -0.0718100724, 0.9972552885], color: 0x949494 },
    { shape: 'box', pos: [5.410941, 199.303379, 7.5], size: [2.238333, 0.21, 5.108709], quat: [-0.0294622323, 0.0011781338, -0.0717798915, 0.9969845716], color: 0x949494 },
    { shape: 'box', pos: [-6.254715, 201.474401, 7.5], size: [0.3, 0.73, 5.111328], quat: [0.0331045518, -0.0058610682, -0.0719139291, 0.9968440818], color: 0x4d4d4d },
    { shape: 'box', pos: [6.437289, 199.628917, 7.5], size: [0.3, 0.73, 5.112116], quat: [-0.0347534352, -0.0009326036, -0.0716770617, 0.9968218135], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.30355, 201.155916, 2.5], size: [2.238333, 0.21, 5.109038], quat: [0.0297642367, -0.0040296185, -0.0992740521, 0.9946067137], color: 0x949494 },
    { shape: 'box', pos: [-3.183793, 200.728207, 2.5], size: [2.288333, 0.21, 5.103208], quat: [0.017681802, -0.0028231606, -0.0992901628, 0.9948974054], color: 0x949494 },
    { shape: 'box', pos: [-1.039539, 200.295555, 2.5], size: [2.288333, 0.21, 5.100321], quat: [0.005435812, -0.0015995742, -0.0992915717, 0.9950422489], color: 0x949494 },
    { shape: 'box', pos: [1.104714, 199.862903, 2.5], size: [2.288333, 0.21, 5.100466], quat: [-0.0068176545, -0.0003744394, -0.099277977, 0.9950363122], color: 0x949494 },
    { shape: 'box', pos: [3.248968, 199.43025, 2.5], size: [2.288333, 0.21, 5.103643], quat: [-0.0190618875, 0.000850571, -0.0992494233, 0.9948796274], color: 0x949494 },
    { shape: 'box', pos: [5.368725, 199.002541, 2.5], size: [2.238333, 0.21, 5.109759], quat: [-0.0311408715, 0.002059828, -0.0992066084, 0.9945773233], color: 0x949494 },
    { shape: 'box', pos: [-6.160272, 201.808062, 2.5], size: [0.3, 0.73, 5.112732], quat: [0.0349027397, -0.0071922103, -0.0993545436, 0.9944137698], color: 0x4d4d4d },
    { shape: 'box', pos: [6.411293, 199.271461, 2.5], size: [0.3, 0.73, 5.113581], quat: [-0.0368018237, -0.0000224517, -0.0990860342, 0.9943981009], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.225432, 201.446376, -2.5], size: [2.238333, 0.21, 5.109055], quat: [0.0296623904, -0.0048951936, -0.1274175884, 0.9913934324], color: 0x949494 },
    { shape: 'box', pos: [-3.133093, 200.900098, -2.5], size: [2.288333, 0.21, 5.103219], quat: [0.0176184482, -0.0033516566, -0.1274418093, 0.9916838921], color: 0x949494 },
    { shape: 'box', pos: [-1.016573, 200.347506, -2.5], size: [2.288333, 0.21, 5.100325], quat: [0.0054114603, -0.0017864061, -0.1274470814, 0.9918290005], color: 0x949494 },
    { shape: 'box', pos: [1.099946, 199.794915, -2.5], size: [2.288333, 0.21, 5.100463], quat: [-0.0068029915, -0.0002193717, -0.1274329644, 0.9918238305], color: 0x949494 },
    { shape: 'box', pos: [3.216465, 199.242323, -2.5], size: [2.288333, 0.21, 5.103634], quat: [-0.0190082498, 0.0013473116, -0.1273995048, 0.991668411], color: 0x949494 },
    { shape: 'box', pos: [5.308805, 198.696045, -2.5], size: [2.238333, 0.21, 5.109743], quat: [-0.0310487949, 0.0028936651, -0.1273475548, 0.9913678426], color: 0x949494 },
    { shape: 'box', pos: [-6.044111, 202.145683, -2.5], size: [0.3, 0.73, 5.112753], quat: [0.0347104777, -0.0082000843, -0.1274926598, 0.9911980443], color: 0x4d4d4d },
    { shape: 'box', pos: [6.364849, 198.90589, -2.5], size: [0.3, 0.73, 5.113563], quat: [-0.0367657576, 0.0009704033, -0.1272217152, 0.9911921976], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.133819, 201.724294, -7.5], size: [2.238333, 0.21, 5.108084], quat: [0.0278892413, -0.005412182, -0.1546836332, 0.9875555033], color: 0x949494 },
    { shape: 'box', pos: [-3.074391, 201.064397, -7.5], size: [2.288333, 0.21, 5.102877], quat: [0.0165610715, -0.0036463965, -0.1547122715, 0.9878140249], color: 0x949494 },
    { shape: 'box', pos: [-0.991163, 200.396875, -7.5], size: [2.288333, 0.21, 5.100293], quat: [0.0050819796, -0.0018563815, -0.154720352, 0.9879434903], color: 0x949494 },
    { shape: 'box', pos: [1.092065, 199.729352, -7.5], size: [2.288333, 0.21, 5.10041], quat: [-0.0064033763, -0.0000646739, -0.1547073685, 0.9879395846], color: 0x949494 },
    { shape: 'box', pos: [3.175292, 199.061829, -7.5], size: [2.288333, 0.21, 5.103229], quat: [-0.0178810382, 0.0017265543, -0.1546733592, 0.9878023281], color: 0x949494 },
    { shape: 'box', pos: [5.234721, 198.401932, -7.5], size: [2.238333, 0.21, 5.108667], quat: [-0.0292063982, 0.0034947255, -0.1546192006, 0.9875361644], color: 0x949494 },
    { shape: 'box', pos: [-5.913069, 202.467352, -7.5], size: [0.3, 0.73, 5.111384], quat: [0.0325703719, -0.0086613614, -0.1547457876, 0.9873793055], color: 0x4d4d4d },
    { shape: 'box', pos: [6.300706, 198.553726, -7.5], size: [0.3, 0.73, 5.112071], quat: [-0.0346532321, 0.00182595, -0.1545025456, 0.9873827945], color: 0x4d4d4d },
    { shape: 'box', pos: [-5.036846, 201.973679, -12.5], size: [2.238333, 0.21, 5.10629], quat: [0.0244751215, -0.0054038361, -0.1795118495, 0.9834364559], color: 0x949494 },
    { shape: 'box', pos: [-3.012792, 201.211674, -12.5], size: [2.288333, 0.21, 5.102242], quat: [0.0145290879, -0.0035996667, -0.1795391318, 0.9836369494], color: 0x949494 },
    { shape: 'box', pos: [-0.965347, 200.440864, -12.5], size: [2.288333, 0.21, 5.10023], quat: [0.0044544628, -0.0017716793, -0.1795478378, 0.983737563], color: 0x949494 },
    { shape: 'box', pos: [1.082098, 199.670053, -12.5], size: [2.288333, 0.21, 5.100316], quat: [-0.0056244384, 0.0000575863, -0.1795375018, 0.9837350496], color: 0x949494 },
    { shape: 'box', pos: [3.129543, 198.899243, -12.5], size: [2.288333, 0.21, 5.102501], quat: [-0.0156981017, 0.0018864096, -0.1795081474, 0.9836294201], color: 0x949494 },
    { shape: 'box', pos: [5.153597, 198.137238, -12.5], size: [2.238333, 0.21, 5.106721], quat: [-0.0256422444, 0.0036922238, -0.1794605223, 0.983424], color: 0x949494 },
    { shape: 'box', pos: [-5.778065, 202.754795, -12.5], size: [0.3, 0.73, 5.108857], quat: [0.0285319798, -0.0083707038, -0.1795567169, 0.9832981454], color: 0x4d4d4d },
    { shape: 'box', pos: [6.225918, 198.235603, -12.5], size: [0.3, 0.73, 5.109364], quat: [-0.0304819573, 0.0023403372, -0.1793667303, 0.9833071489], color: 0x4d4d4d },
    { shape: 'box', pos: [-4.945532, 202.179913, -17.5], size: [2.238333, 0.21, 5.104011], quat: [0.0194507988, -0.0047355332, -0.2003709014, 0.9795155655], color: 0x949494 },
    { shape: 'box', pos: [-2.955128, 201.333348, -17.5], size: [2.288333, 0.21, 5.101431], quat: [0.0115425721, -0.0031298096, -0.200391, 0.9796430066], color: 0x949494 },
    { shape: 'box', pos: [-0.941723, 200.477, -17.5], size: [2.288333, 0.21, 5.100148], quat: [0.0035360424, -0.0015038724, -0.200397865, 0.9797070636], color: 0x949494 },
    { shape: 'box', pos: [1.071682, 199.620651, -17.5], size: [2.288333, 0.21, 5.1002], quat: [-0.0044726534, 0.000122765, -0.2003911668, 0.979705752], color: 0x949494 },
    { shape: 'box', pos: [3.085088, 198.764303, -17.5], size: [2.288333, 0.21, 5.101588], quat: [-0.0124787026, 0.0017491295, -0.2003709152, 0.9796390758], color: 0x949494 },
    { shape: 'box', pos: [5.075491, 197.917738, -17.5], size: [2.238333, 0.21, 5.104272], quat: [-0.0203859833, 0.0033556942, -0.2003376119, 0.9795090567], color: 0x949494 },
    { shape: 'box', pos: [-5.653304, 202.991601, -17.5], size: [0.3, 0.73, 5.105647], quat: [0.0226412815, -0.007171796, -0.2003976104, 0.9794267382], color: 0x4d4d4d },
    { shape: 'box', pos: [6.151108, 197.970909, -17.5], size: [0.3, 0.73, 5.105955], quat: [-0.0242736186, 0.0023572119, -0.2002761914, 0.9794359], color: 0x4d4d4d },
    { shape: 'box', pos: [-4.872649, 202.329589, -22.5], size: [2.238333, 0.21, 5.10176], quat: [0.0128373664, -0.0033410257, -0.2157546885, 0.9763574929], color: 0x949494 },
    { shape: 'box', pos: [-2.90928, 201.421579, -22.5], size: [2.288333, 0.21, 5.100628], quat: [0.0076156757, -0.0021970417, -0.2157643982, 0.9764132829], color: 0x949494 },
    { shape: 'box', pos: [-0.923223, 200.503077, -22.5], size: [2.288333, 0.21, 5.100065], quat: [0.0023316402, -0.0010393246, -0.2157678447, 0.9764413554], color: 0x949494 },
    { shape: 'box', pos: [1.062834, 199.584574, -22.5], size: [2.288333, 0.21, 5.100087], quat: [-0.0029530225, 0.0001186065, -0.2157648748, 0.976440876], color: 0x949494 },
    { shape: 'box', pos: [3.048892, 198.666072, -22.5], size: [2.288333, 0.21, 5.100695], quat: [-0.0082369203, 0.0012764481, -0.2157554904, 0.9764118456], color: 0x949494 },
    { shape: 'box', pos: [5.01226, 197.758063, -22.5], size: [2.238333, 0.21, 5.101871], quat: [-0.0134583397, 0.0024206777, -0.2157399162, 0.9763551106], color: 0x949494 },
    { shape: 'box', pos: [-5.55496, 203.16293, -22.5], size: [0.3, 0.73, 5.102478], quat: [0.0149271093, -0.004987608, -0.215765784, 0.9763183045], color: 0x4d4d4d },
    { shape: 'box', pos: [6.089115, 197.777833, -22.5], size: [0.3, 0.73, 5.102608], quat: [-0.0160449971, 0.0017987931, -0.2157124317, 0.976323445], color: 0x4d4d4d },
    { shape: 'box', pos: [-4.8312, 202.409864, -27.5], size: [2.238333, 0.21, 5.10023], quat: [0.0046356336, -0.00124847, -0.2241681649, 0.9745386529], color: 0x949494 },
    { shape: 'box', pos: [-2.883264, 201.468874, -27.5], size: [2.288333, 0.21, 5.100082], quat: [0.0027495261, -0.0008189339, -0.2241695028, 0.9745459473], color: 0x949494 },
    { shape: 'box', pos: [-0.912817, 200.517009, -27.5], size: [2.288333, 0.21, 5.100009], quat: [0.0008415277, -0.0003844089, -0.2241699865, 0.9745496197], color: 0x949494 },
    { shape: 'box', pos: [1.05763, 199.565144, -27.5], size: [2.288333, 0.21, 5.100011], quat: [-0.0010665003, 0.0000501264, -0.2241695957, 0.9745495639], color: 0x949494 },
    { shape: 'box', pos: [3.028077, 198.61328, -27.5], size: [2.288333, 0.21, 5.100091], quat: [-0.0029744922, 0.0004846574, -0.2241683302, 0.97454578], color: 0x949494 },
    { shape: 'box', pos: [4.976013, 197.672289, -27.5], size: [2.238333, 0.21, 5.100245], quat: [-0.0048605869, 0.0009142051, -0.2241662197, 0.9745383753], color: 0x949494 },
    { shape: 'box', pos: [-5.499432, 203.254628, -27.5], size: [0.3, 0.73, 5.100324], quat: [0.0053872358, -0.0018506536, -0.2241695712, 0.9745335069], color: 0x4d4d4d },
    { shape: 'box', pos: [6.053119, 197.673932, -27.5], size: [0.3, 0.73, 5.100341], quat: [-0.0057988211, 0.000696868, -0.2241625812, 0.9745342607], color: 0x4d4d4d },
  ],
};
