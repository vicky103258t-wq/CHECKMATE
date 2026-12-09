import * as THREE from 'three';
import { barkTexture } from './textures.js';

/* Procedural palm: tapered bent trunk + hand-built feathered fronds.
   All geometry is built once and shared between instances. */

const UP = new THREE.Vector3(0, 1, 0);

function trunkGeometry(bend) {
  const segs = 14, radial = 9;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.15, 2.2, 0),
    new THREE.Vector3(bend * 0.55, 4.4, 0),
    new THREE.Vector3(bend * 1.1, 6.4, 0),
  ]);
  const pos = [], norm = [], uv = [], idx = [];
  const frames = curve.computeFrenetFrames(segs, false);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const r = 0.30 - 0.15 * t + Math.max(0, Math.sin(t * Math.PI)) * 0.02;
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2;
      const sin = Math.sin(a), cos = Math.cos(a);
      const nx = cos * N.x + sin * B.x, ny = cos * N.y + sin * B.y, nz = cos * N.z + sin * B.z;
      norm.push(nx, ny, nz);
      pos.push(p.x + r * nx, p.y + r * ny, p.z + r * nz);
      uv.push(j / radial * 2, t * 5);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function frondGeometry() {
  /* spine droops along +X; ~30 thin leaflet pairs fan out in Z, giving a feathery
     silhouette instead of flat triangles. Vertex colors: dark base -> lit tip. */
  const steps = 30;
  const pos = [], norm = [], col = [], idx = [];
  const base = new THREE.Color('#2f5c2a');
  const mid = new THREE.Color('#478238');
  const tip = new THREE.Color('#7fae44');
  const spine = (t) => {
    const x = t * 3.4;
    const y = Math.sin(t * Math.PI * 0.62) * 0.55 - t * t * 1.5;
    return new THREE.Vector3(x, y, 0);
  };
  let v = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p = spine(t);
    // leaflet length envelope: short at base & tip, long in the middle
    const env = Math.sin(Math.min(1, t * 1.08) * Math.PI);
    const leafLen = (0.25 + 1.05 * env) * (1 - t * 0.2);
    const droop = -(0.35 + t * 0.9);
    for (const side of [-1, 1]) {
      // one thin leaflet: sliver from the spine outwards, slightly swept back
      const c = base.clone().lerp(tip, t + (Math.random() - 0.5) * 0.2);
      const rx = p.x, ry = p.y, rz = p.z;
      const a1 = 0.10 + t * 0.1;                       // sweep back along spine
      const w = leafLen * (0.82 + Math.random() * 0.1); // spread
      pos.push(rx, ry, rz,
               rx - a1, ry + droop * 0.55, rz + side * w * 0.55,
               rx - a1 * 2.2, ry + droop, rz + side * w);
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      const ny = 0.75, nz = side * 0.55;
      for (let k = 0; k < 3; k++) norm.push(0, ny, nz);
      idx.push(v, v + 1, v + 2);
      v += 3;
    }
  }
  // spine ribbon
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const p0 = spine(t0), p1 = spine(t1);
    pos.push(p0.x, p0.y - 0.025, 0, p0.x, p0.y + 0.025, 0, p1.x, p1.y + 0.025, 0, p1.x, p1.y - 0.025, 0);
    const c = base.clone().lerp(mid, t0);
    for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
    for (let k = 0; k < 4; k++) norm.push(0, 0, 1);
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    v += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

let shared = null;
function getShared() {
  if (shared) return shared;
  shared = {
    trunkGeo: trunkGeometry(1),
    frondGeo: frondGeometry(),
    trunkMat: new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0xb99a78, roughness: .95, metalness: 0 }),
    frondMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, side: THREE.DoubleSide }),
    deadMat: new THREE.MeshStandardMaterial({ color: 0x8a6f42, roughness: .95, metalness: 0, side: THREE.DoubleSide }),
    cocoGeo: new THREE.SphereGeometry(0.14, 8, 6),
    cocoMat: new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: .9 }),
  };
  return shared;
}

export function createPalm(scale = 1) {
  const s = getShared();
  const palm = new THREE.Group();

  const trunk = new THREE.Mesh(s.trunkGeo, s.trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  palm.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(1.1 * 1.1, 6.4, 0); // trunk top (bend 1)
  const n = 13;
  for (let i = 0; i < n; i++) {
    const f = new THREE.Mesh(s.frondGeo, s.frondMat);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    f.rotation.y = a;
    f.rotation.z = -0.45 - Math.random() * 0.5;
    f.rotation.x = (Math.random() - 0.5) * 0.25;
    f.castShadow = true;
    crown.add(f);
  }
  /* a few dead brown fronds hanging steeply under the crown — realism cue */
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(s.frondGeo, s.deadMat);
    const a = (i / 4) * Math.PI * 2 + Math.random() * 1.2;
    f.rotation.y = a;
    f.rotation.z = -1.5 - Math.random() * 0.5;
    crown.add(f);
  }
  for (let i = 0; i < 3; i++) {
    const coco = new THREE.Mesh(s.cocoGeo, s.cocoMat);
    coco.position.set((Math.random() - .5) * 0.3, -0.12, (Math.random() - .5) * 0.3);
    coco.castShadow = true;
    crown.add(coco);
  }
  palm.add(crown);
  palm.scale.setScalar(scale);
  palm.userData.crown = crown;
  palm.userData.phase = Math.random() * Math.PI * 2;
  return palm;
}

export function animatePalms(palms, t) {
  for (const p of palms) {
    const c = p.userData.crown;
    const ph = p.userData.phase;
    c.rotation.z = Math.sin(t * 0.9 + ph) * 0.045;
    c.rotation.x = Math.cos(t * 0.7 + ph * 1.3) * 0.035;
    /* per-frond flutter: each leaf trembles on its own phase so the crown
       ripples like a real palm instead of rocking as one plastic piece */
    let i = 0;
    for (const f of c.children) {
      if (!f.isMesh) continue;
      const fp = (f.userData.ph ??= Math.random() * Math.PI * 2);
      if (f.userData.bz === undefined) { f.userData.bz = f.rotation.z; f.userData.bx = f.rotation.x; }
      f.rotation.z = f.userData.bz + Math.sin(t * (1.6 + (i % 3) * 0.35) + fp) * 0.022;
      f.rotation.x = f.userData.bx + Math.cos(t * 1.1 + fp * 1.7) * 0.016;
      i++;
    }
  }
}
