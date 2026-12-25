import { createTrackScene } from './trackScene.js';
import { createWorldScene } from './worldScene.js';

/**
 * Holds the one piece of level content in the scene: a track scene or a stunt
 * world. Setting either removes and disposes the previous one. No WebGL needed.
 */
export function createContentSlot(scene) {
  let current = null;
  let kind = null;
  function swap(next, k) {
    kind = k;
    if (current) {
      scene.remove(current.group);
      current.dispose();
    }
    current = next;
    scene.add(next.group);
  }
  return {
    setTrack(track) { swap(createTrackScene(track), 'track'); },
    setWorld(world) { swap(createWorldScene(world), 'world'); },
    /** 'track', 'world' or null. */
    get kind() { return kind; },
    /** Index of the gate to highlight; -1 or out of range highlights nothing. */
    setHighlight(index) { if (current) current.setHighlight(index); },
    /** Advance time-driven effects (the finish marker's pulse). */
    tick(dt) { if (current && current.tick) current.tick(dt); },
    get current() { return current; },
  };
}
