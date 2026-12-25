import * as THREE from 'three';

export const GROUND_TILE = 32; // metres per texture repeat
const REPEATS = 96;
export const GROUND_SIZE = GROUND_TILE * REPEATS; // 3072 m

/** Small seamless grass texture: mowing stripes plus lighter and darker patches. Needs a DOM. */
export function createGroundTexture() {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#4c9a3a';
  g.fillRect(0, 0, N, N);
  // 8 stripes per tile (4 m each), alternating
  g.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 8; i += 2) g.fillRect(0, (i * N) / 8, N, N / 8);
  // patches, drawn wrapped so the tile stays seamless
  let a = 12345;
  const rnd = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * N, y = rnd() * N, r = 8 + rnd() * 22;
    g.fillStyle = rnd() < 0.5 ? 'rgba(20,70,20,0.10)' : 'rgba(190,230,110,0.10)';
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        g.beginPath();
        g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(REPEATS, REPEATS);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGround(texture, anisotropy = 1) {
  if (texture) texture.anisotropy = anisotropy;
  const geometry = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshLambertMaterial({ color: texture ? 0xffffff : 0x4c9a3a, map: texture });
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    /**
     * Make the plane reach at least `reach` metres from its centre. Uses an even
     * number of tiles (never fewer than the default) and keeps the tile size, so
     * the pattern stays seamless under follow().
     */
    setReach(reach) {
      let tiles = Math.ceil((2 * reach) / GROUND_TILE);
      if (tiles % 2) tiles++;
      tiles = Math.max(REPEATS, tiles);
      mesh.scale.set(tiles / REPEATS, 1, tiles / REPEATS);
      if (texture) texture.repeat.set(tiles, tiles);
    },
    /** Half the plane's current side, metres. */
    get reach() { return (GROUND_SIZE * mesh.scale.x) / 2; },
    /** Re-centre on (x, z), snapped to the tile size so the pattern does not swim. */
    follow(x, z) {
      mesh.position.x = Math.round(x / GROUND_TILE) * GROUND_TILE;
      mesh.position.z = Math.round(z / GROUND_TILE) * GROUND_TILE;
    },
    dispose() { geometry.dispose(); material.dispose(); if (texture) texture.dispose(); },
  };
}
