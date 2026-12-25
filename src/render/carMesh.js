import * as THREE from 'three';

export const CAR_LENGTH = 4.2;
export const CAR_WIDTH = 1.9;
export const WHEEL_RADIUS = 0.34;

/**
 * Low-poly car facing +Z, origin on the ground under the centre.
 * Hierarchy: root (pose) > tilt (visual body roll) > parts.
 * Front wheels sit in pivots that steer about Y; every wheel spins about X.
 * Pass `ghost` to build it from one shared translucent material.
 */
export function createCarModel({ ghost = false, bodyColor = 0xd8362f } = {}) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const tilt = new THREE.Group();
  root.add(tilt);

  const materials = [];
  let ghostMat = null;
  if (ghost) {
    ghostMat = new THREE.MeshBasicMaterial({
      color: 0xbfe6ff, transparent: true, opacity: 0.35, depthWrite: false,
    });
    materials.push(ghostMat);
  }
  const cache = new Map();
  const mat = (color, basic = false) => {
    if (ghostMat) return ghostMat;
    const key = color + (basic ? 'b' : 'l');
    let m = cache.get(key);
    if (!m) {
      m = basic ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color });
      cache.set(key, m);
      materials.push(m);
    }
    return m;
  };

  const box = (parent, w, h, d, x, y, z, color, basic = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, basic));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // body, cabin, glass
  box(tilt, 1.8, 0.5, 4.2, 0, 0.62, 0, bodyColor);
  box(tilt, 1.5, 0.12, 1.2, 0, 0.93, 1.3, bodyColor); // bonnet step
  box(tilt, 1.46, 0.5, 2.0, 0, 1.12, -0.35, 0x2a2f38); // cabin glass
  box(tilt, 1.5, 0.08, 1.9, 0, 1.4, -0.35, bodyColor); // roof
  box(tilt, 1.9, 0.1, 0.5, 0, 1.2, -1.85, 0x22252b); // spoiler
  box(tilt, 1.0, 0.1, 0.25, 0, 0.35, 0, 0x22252b); // underbody

  // front: pale headlights, back: red tail lights
  box(tilt, 0.42, 0.18, 0.08, -0.62, 0.68, 2.06, 0xfff3b0, true);
  box(tilt, 0.42, 0.18, 0.08, 0.62, 0.68, 2.06, 0xfff3b0, true);
  box(tilt, 0.42, 0.18, 0.08, -0.62, 0.7, -2.06, 0xff1a1a, true);
  box(tilt, 0.42, 0.18, 0.08, 0.62, 0.7, -2.06, 0xff1a1a, true);

  // wheels
  const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.28, 8);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  const frontPivots = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.88, WHEEL_RADIUS, sz * 1.3);
    tilt.add(pivot);
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(wheelGeo, mat(0x16171a));
    wheel.add(tyre);
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.1), mat(0xc9ced6));
    wheel.add(hub);
    pivot.add(wheel);
    wheels.push(wheel);
    if (sz > 0) frontPivots.push(pivot);
  }

  // geometries are per model, so list them for disposal
  const geometries = [];
  root.traverse((o) => { if (o.geometry && !geometries.includes(o.geometry)) geometries.push(o.geometry); });

  return {
    root, tilt, wheels, frontPivots,
    material: ghostMat,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/** Soft dark ellipse that sits under the car. Needs a DOM for the gradient; falls back to a flat disc. */
export function createBlob() {
  let map = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
  }
  const material = new THREE.MeshBasicMaterial({
    color: map ? 0xffffff : 0x000000,
    map,
    transparent: true,
    opacity: map ? 1 : 0.3,
    depthWrite: false,
  });
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(2.8, 1, 5.4);
  const pivot = new THREE.Group();
  pivot.rotation.order = 'YXZ';
  pivot.add(mesh);
  pivot.renderOrder = 2;
  mesh.renderOrder = 2;
  return {
    root: pivot,
    material,
    dispose() { geometry.dispose(); material.dispose(); if (map) map.dispose(); },
  };
}

export const BLOB_FADE_HEIGHT = 6; // the shadow is gone this far above the ground
export const BLOB_FADE_HEIGHT_STUNT = 60; // stunt mode: long falls need a shadow to aim with
export const BLOB_MIN_SCALE = 0.45;
export const BLOB_LIFT = 0.02; // stunt mode: metres along the surface normal

const _n = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _m = new THREE.Matrix4();

/**
 * Put the blob shadow on the ground at groundY under the car. While airborne it
 * stays level, shrinks and fades with height; while grounded it takes the car's
 * pitch and roll. baseOpacity is the material opacity at full strength.
 *
 * Stunt mode: pass the surface `normal` ({x, y, z}) and stunt = true. The shadow
 * then lies flat on that surface (heading from the car's yaw), sits BLOB_LIFT
 * along the normal, and fades over BLOB_FADE_HEIGHT_STUNT metres.
 */
export function placeBlob(blob, p, grounded, groundY, baseOpacity, normal = null, stunt = false) {
  const fade = stunt ? BLOB_FADE_HEIGHT_STUNT : BLOB_FADE_HEIGHT;
  const h = grounded ? 0 : Math.max(0, p.y - groundY);
  const air = Math.min(1, h / fade);
  blob.root.scale.setScalar(1 - (1 - BLOB_MIN_SCALE) * air);
  blob.root.visible = air < 0.999;
  if (stunt) {
    blob.material.opacity = baseOpacity * (1 - air) * (1 - air);
    _n.set(normal ? normal.x : 0, normal ? normal.y : 1, normal ? normal.z : 0);
    if (!(_n.lengthSq() > 1e-12)) _n.set(0, 1, 0);
    _n.normalize();
    _f.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    _f.addScaledVector(_n, -_f.dot(_n));
    if (_f.lengthSq() < 1e-8) _f.set(0, 0, 1).addScaledVector(_n, -_n.z);
    if (_f.lengthSq() < 1e-8) _f.set(1, 0, 0).addScaledVector(_n, -_n.x);
    _f.normalize();
    _r.crossVectors(_n, _f);
    _m.makeBasis(_r, _n, _f);
    blob.root.quaternion.setFromRotationMatrix(_m);
    blob.root.position.set(
      p.x + _n.x * BLOB_LIFT, groundY + _n.y * BLOB_LIFT, p.z + _n.z * BLOB_LIFT,
    );
    return;
  }
  blob.material.opacity = baseOpacity * (1 - air);
  blob.root.position.set(p.x, groundY + 0.07, p.z);
  if (grounded) blob.root.rotation.set(p.pitch || 0, p.yaw, p.roll || 0);
  else blob.root.rotation.set(0, p.yaw, 0);
}
