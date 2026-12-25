# Recreate this PolyTrack map in my existing game

Please adapt the attached map **Chain reaction**, by **Zeptjan**, into the game we are already building. Use the game's similar blocks where they reproduce the source shape. Read the existing game's rendering, coordinate and collision code before integrating it.

The PolyTrack code has already been decoded. **Do not attempt OCR, decompression or guessing the layout.** `Chain-reaction-for-Claude.json` is the main readable source. It contains every placement and a small block catalog; all 4,507 placements are represented by 240 exact repetition patterns. Reconstruction was checked against the source game's track identity.

## Files to use

- **Chain-reaction-for-Claude.json**: complete layout, block names, dimensions, equivalent boxes, palettes, rotations, player spawn and finish trigger. Start here.
- **import-map.mjs**: dependency-free JavaScript decoder and shape helpers. It returns 4,507 ordinary instances with world positions and quaternions. Adapt it to our game's language if needed.
- **block-meshes.json**: optional exact local collision geometry for the 11 block types. Use it for roads, the banked road and the twisted transition when our game has no close equivalent. These are collision meshes, not the fully detailed visual assets.
- **all-blocks.csv**: optional expanded, human-readable list of every block, useful for inspection.
- **Chain-reaction-collision.obj** with its `.mtl`: optional complete mesh for a visual/layout reference or a static-mesh import. Its uniform per-block colors approximate the source's multiple named materials.
- **conversion-validation.json**: counts and round-trip verification.

## Conversion requirements

1. Preserve all instances, their relative positions, orientations and colors. Different parts sometimes intentionally share the same grid anchor; keep each as a separate source instance. There are 3,537 pillar-middle segments; do not remove them or disable their collisions merely because many look decorative. Some narrow pieces may be part of the driving tricks.
2. Source coordinates are **right-handed, Y-up**, in source metres. One placement-grid step is **5 metres**. A grid anchor of `[0,40,80]` means the block pivot is at `[0,200,400]`. The actual player spawn is separately supplied; use it rather than spawning at the block pivot.
3. The block pivot is the authored anchor, not its bounding-box center. Apply its supplied quaternion `[x,y,z,w]` or integer `basisColumns`. Rotation codes alone are insufficient for blocks placed on a wall or ceiling. If our game uses different axes, convert positions, rotations and mesh winding consistently.
4. Use the JSON's **local box centers AND sizes** for the equivalent primitive shapes. Rotate each local center before adding the block anchor. Bounds describe occupied extents, not an instruction to fill all the space inside them.
5. Road barriers and the finish gate have open areas. A solid bounding-box replacement would obstruct the route. Prefer the supplied mesh or build the deck, rails and gate separately. The 60m twisted road transition is not a single wedge.
6. Collision meshes for the banked and twisted parts already include their authored internal offset/bank. Apply only the per-instance placement orientation and position to them; do not apply that internal transform twice.
7. Keep palette IDs including **32,35,37,38**. Resolve `materialDefaultsSrgb` first, then apply `blockTypes[partId].materialOverridesByPaletteId[paletteId]`. Palette IDs are identifiers, not RGB numbers.
8. Implement the supplied finish trigger as an oriented box, with its center, local size and quaternion. There is one start, one finish and **zero checkpoints**. The visible finish geometry is separate from its trigger.
9. If scale or origin needs changing, apply a **single global** scale/translation consistently to geometry, positions, spawn and trigger. Do not independently recenter blocks. Keep the source elevation unless making a deliberate global change.
10. Prefer instanced rendering for repeated parts. Combine/static-batch collision where the target engine supports it, while retaining the narrow contacts and openings.

## Pattern decoding

Each entry has `properties = [partId, rotationCode, axisCode, paletteId, checkpointOrder, startOrder]` and `axes = [X,Y,Z]` in grid units.

An axis is either an explicit list, such as `[0,4,12]`, or an arithmetic range `{start,step,count}`. Expand ranges with `start + step*i` for `i=0..count-1`. Emit the Cartesian product of the three coordinate sets, sharing the same properties. **Keep gaps in explicit lists empty.** Do not infer a solid filled region between the lowest and highest coordinate.

The portable decoder can be used like this:

```js
import {expandMap, equivalentBoxes, worldCollisionMesh} from './import-map.mjs';

// Supply parsed JSON using our game's asset-loading method.
const imported = expandMap(mapData);
for (const block of imported.objects) {
  const boxes = equivalentBoxes(block);
  if (boxes) {
    // Create our equivalent block(s) using box.center, box.size and quaternionXYZW.
  } else {
    const mesh = worldCollisionMesh(block, meshData);
    // Create a STATIC triangle collider or equivalent open road/gate geometry.
    // mesh.positions are already in world coordinates; don't transform them twice.
  }
}
// Spawn the player from imported.playerStart and create imported.triggers.
```

## Verify the result

- Count exactly **4,507 source instances** and **11 source types** after expansion; a compound block may create several target shapes.
- Confirm the start and finish positions and their orientations.
- Inspect the pillar spacing, narrow beams, banked straight and twisted transition in an overview and along the route.
- Preserve a source-part identifier in target objects to make substitutions easy to review.

The map code specifies geometry and map metadata. It does **not** contain PolyTrack vehicle physics, replays, driving inputs or a guarantee that the same bounce bugs work in another physics engine. First reproduce the layout, then playtest and adapt vehicle physics or individual substitutions explicitly if needed.
