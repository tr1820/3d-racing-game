import * as THREE from 'three';

export const LAUNCH_LIFT = 0.03;        // fill sits this far above the top face, metres
export const LAUNCH_OUTLINE_LIFT = 0.02;
export const LAUNCH_GUIDE_LIFT = 0.04;
export const GUIDE_PER_SPEED = 0.25;    // metres of guide line per m/s of launch speed
export const GUIDE_MAX = 20;
export const FALLBACK_RATIO = 0.12;     // planar part below this fraction of the speed: ring instead of arrow
const MARGIN = 0.1;                     // fraction of the smaller side left clear
const FILL_COLOR = 0xfff3a0;
const OUTLINE_COLOR = 0x151515;
const GUIDE_COLOR = 0xfff3a0;
const CHEVRONS = 3;
const PULSE_RATE = 0.9;                 // cycles per second
const MIN_OPACITY = 0.3;

const INV_SQRT2 = Math.SQRT1_2;

/** The block's top face as a local frame: centre c, in-plane axes e1 and e2, outward normal n, usable half extents. */
function topFrame(block) {
  const hx = block.size.x / 2, hy = block.size.y / 2, hz = block.size.z / 2;
  const e1 = new THREE.Vector3(1, 0, 0);
  if (block.shape === 'ramp') {
    const L = Math.hypot(block.size.y, block.size.z);
    const e2 = new THREE.Vector3(0, block.size.y / L, block.size.z / L);
    const n = new THREE.Vector3().crossVectors(e2, e1);
    return { c: new THREE.Vector3(0, 0, 0), e1, e2, n, ex: hx * (1 - MARGIN), ey: (L / 2) * (1 - MARGIN) };
  }
  const e2 = new THREE.Vector3(0, 0, 1);
  const n = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Vector3(0, hy, 0);
  if (block.shape === 'cylinder') {
    const r = hx * (1 - MARGIN);
    return { c, e1, e2, n, ex: r * INV_SQRT2, ey: r * INV_SQRT2, round: r };
  }
  return { c, e1, e2, n, ex: hx * (1 - MARGIN), ey: hz * (1 - MARGIN) };
}

/** Writes 2D plane coordinates (a, b) of a flat position array into the face's 3D local frame, lifted along n. */
function mapToFace(pos, fr, lift) {
  for (let i = 0; i < pos.length; i += 3) {
    const a = pos[i], b = pos[i + 1];
    pos[i] = fr.c.x + a * fr.e1.x + b * fr.e2.x + fr.n.x * lift;
    pos[i + 1] = fr.c.y + a * fr.e1.y + b * fr.e2.y + fr.n.y * lift;
    pos[i + 2] = fr.c.z + a * fr.e1.z + b * fr.e2.z + fr.n.z * lift;
  }
}

/**
 * Chevron pointing along +s, centred on the origin, as a flat triangle list in the face's frame.
 * f = (fx, fy) is the in-plane unit direction. `grow` fattens it for the outline.
 */
function chevronGeometry(fr, f, e, w, grow, lift) {
  const d = e / 2.8, th = 0.8 * d;
  const g = grow;
  // (s, t) corners of the upper half: outer tip, outer arm end, inner arm end, inner tip
  const tipO = [e / 2 + g * 2, 0], endO = [-d + th / 2 + g, w + g], endI = [-d - th / 2 - g, w + g], tipI = [d - th / 2 - g * 2, 0];
  const mirror = (p) => [p[0], -p[1]];
  const tris = [
    tipO, endO, endI,
    tipO, endI, tipI,
    tipO, tipI, mirror(endI),
    tipO, mirror(endI), mirror(endO),
  ];
  const rx = -f[1], ry = f[0];
  const pos = new Float32Array(tris.length * 3);
  tris.forEach(([s, t], i) => {
    pos[i * 3] = s * f[0] + t * rx;
    pos[i * 3 + 1] = s * f[1] + t * ry;
    pos[i * 3 + 2] = 0;
  });
  mapToFace(pos, { ...fr, c: new THREE.Vector3() }, lift);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return geo;
}

function ringGeometry(fr, inner, outer, lift) {
  const geo = new THREE.RingGeometry(inner, outer, 40, 1);
  const p = geo.getAttribute('position').array;
  mapToFace(p, { ...fr, c: new THREE.Vector3() }, lift);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo.getAttribute('position').needsUpdate = true;
  return geo;
}

function fitChevron(fr, f) {
  // Largest half-length Ls (and half-width A*Ls) whose rotated box still fits the footprint.
  const A = 0.7;
  const rx = -f[1], ry = f[0];
  const lx = Math.abs(f[0]) + A * Math.abs(rx);
  const ly = Math.abs(f[1]) + A * Math.abs(ry);
  const Ls = Math.min(fr.ex / Math.max(lx, 1e-6), fr.ey / Math.max(ly, 1e-6));
  return { Ls, Ws: A * Ls };
}

/**
 * Markers for every launch pad among the world's blocks: a pulsing chevron arrow (or concentric rings when the
 * launch is straight out of the face) lying on the top face, plus a faint guide line along the launch.
 * Returns null when there are no launch pads. Built once; tick(dt) only writes material opacities.
 */
export function createLaunchMarkers(blocks) {
  const pads = blocks.filter((b) => b && b.launch);
  if (!pads.length) return null;

  const group = new THREE.Group();
  group.name = 'launch-markers';
  const geometries = [];
  const fillMats = [];
  for (let i = 0; i < CHEVRONS; i++) {
    fillMats.push(new THREE.MeshBasicMaterial({
      color: FILL_COLOR, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
  }
  const outlineMat = new THREE.MeshBasicMaterial({
    color: OUTLINE_COLOR, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const guideMat = new THREE.LineBasicMaterial({
    color: GUIDE_COLOR, transparent: true, opacity: 0.3, depthWrite: false, fog: false,
  });
  const materials = [...fillMats, outlineMat, guideMat];

  const q = new THREE.Quaternion();
  const lv = new THREE.Vector3();
  for (const block of pads) {
    const pad = new THREE.Group();
    pad.name = 'launch-marker';
    pad.position.set(block.pos.x, block.pos.y, block.pos.z);
    q.set(block.quat[0], block.quat[1], block.quat[2], block.quat[3]).normalize();
    pad.quaternion.copy(q);

    const fr = topFrame(block);
    lv.set(block.launch.x, block.launch.y, block.launch.z).applyQuaternion(q.clone().invert()); // launch in block-local axes
    const speed = lv.length();
    const fx = lv.dot(fr.e1), fy = lv.dot(fr.e2);
    const planar = Math.hypot(fx, fy);
    const useArrow = speed > 1e-6 && planar / speed >= FALLBACK_RATIO;

    if (useArrow) {
      const f = [fx / planar, fy / planar];
      const { Ls, Ws } = fitChevron(fr, f);
      const pitch = (2 * Ls) / (2 + 0.7);
      const e = 0.7 * pitch;
      const fillGeo = chevronGeometry(fr, f, e, Ws, 0, LAUNCH_LIFT);
      const outGeo = chevronGeometry(fr, f, e, Ws, Math.min(0.06, Ls * 0.06), LAUNCH_OUTLINE_LIFT);
      geometries.push(fillGeo, outGeo);
      for (let i = 0; i < CHEVRONS; i++) {
        const s = (i - (CHEVRONS - 1) / 2) * pitch;
        const out = new THREE.Mesh(outGeo, outlineMat);
        const fill = new THREE.Mesh(fillGeo, fillMats[i]);
        out.name = 'launch-outline';
        fill.name = 'launch-chevron';
        fill.userData.index = i;
        for (const m of [out, fill]) {
          m.position.copy(fr.c)
            .addScaledVector(fr.e1, s * f[0]).addScaledVector(fr.e2, s * f[1]);
          m.frustumCulled = false;
        }
        out.renderOrder = 4;
        fill.renderOrder = 5;
        pad.add(out, fill);
      }
    } else {
      const R = fr.round ? fr.round : Math.min(fr.ex, fr.ey);
      const width = R * 0.14, pad2 = R * 0.03;
      for (let i = 0; i < CHEVRONS; i++) {
        const outer = R * (0.4 + 0.3 * i) - (i === 2 ? 0.03 * R : 0);
        const inner = outer - width;
        const outGeo = ringGeometry(fr, Math.max(0, inner - pad2), outer + pad2, LAUNCH_OUTLINE_LIFT);
        const fillGeo = ringGeometry(fr, Math.max(0, inner), outer, LAUNCH_LIFT);
        geometries.push(outGeo, fillGeo);
        const out = new THREE.Mesh(outGeo, outlineMat);
        const fill = new THREE.Mesh(fillGeo, fillMats[i]); // the pulse runs outwards
        out.name = 'launch-outline';
        fill.name = 'launch-ring';
        fill.userData.index = i;
        out.frustumCulled = fill.frustumCulled = false;
        out.renderOrder = 4;
        fill.renderOrder = 5;
        pad.add(out, fill);
      }
    }

    if (speed > 1e-6) {
      const len = Math.min(GUIDE_MAX, GUIDE_PER_SPEED * speed);
      const sx = fr.c.x + fr.n.x * LAUNCH_GUIDE_LIFT, sy = fr.c.y + fr.n.y * LAUNCH_GUIDE_LIFT, sz = fr.c.z + fr.n.z * LAUNCH_GUIDE_LIFT;
      const k = len / speed;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([sx, sy, sz, sx + lv.x * k, sy + lv.y * k, sz + lv.z * k], 3));
      geometries.push(geo);
      const line = new THREE.Line(geo, guideMat);
      line.name = 'launch-guide';
      line.frustumCulled = false;
      line.renderOrder = 3;
      pad.add(line);
    }
    group.add(pad);
  }

  let phase = 0; // cycles, wrapped to [0, 1)
  const apply = () => {
    for (let i = 0; i < CHEVRONS; i++) {
      // travels from index 0 (back / inner) to the last (tip / outer)
      const w = 0.5 + 0.5 * Math.cos(2 * Math.PI * (phase - i / CHEVRONS));
      fillMats[i].opacity = MIN_OPACITY + (1 - MIN_OPACITY) * w;
    }
  };
  apply();

  return {
    group,
    geometries,
    materials,
    tick(dt) {
      if (!Number.isFinite(dt) || dt < 0) return;
      phase = (phase + dt * PULSE_RATE) % 1;
      apply();
    },
  };
}
