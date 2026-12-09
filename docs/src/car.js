import * as THREE from 'three';
import { groundHeightAt } from './world.js';

const BODY_COLORS = [0xb4161c, 0x111418, 0xe8e4dc, 0x1d4f8f, 0xc9a23a, 0x2f6e4f, 0x8f1d5f, 0xd94f1d];
const MAX_SPEED = 47;      // m/s ~ 170 km/h
const MAX_REVERSE = -9;
const WHEELBASE = 2.6;

function setupCarModel(gltf, color) {
  const car = new THREE.Group();
  const inner = gltf.scene.clone(true); // each car needs its own object tree
  // the ferrari's visual nose is on its -Z side — flip so code-forward (+Z) is the nose
  inner.rotation.y = Math.PI;
  car.add(inner);
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color, metalness: 1.0, roughness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.03,
  });
  const detailsMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff, metalness: 1.0, roughness: 0.5,
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x111111, metalness: 0.25, roughness: 0, transmission: 1.0,
  });
  car.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // ferrari's native forward is +Z (verified empirically) — matches heading convention directly
  const body = car.getObjectByName('body');
  if (body) body.material = bodyMaterial;
  for (const rim of ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'trim']) {
    const o = car.getObjectByName(rim);
    if (o) o.material = detailsMaterial;
  }
  const glass = car.getObjectByName('glass');
  if (glass) glass.material = glassMaterial;
  const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']
    .map((n) => car.getObjectByName(n)).filter(Boolean);
  car.userData.wheels = wheels;

  /* ---- running lights: tails / heads (emissive quads glued to the body) ---- */
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x330606, emissive: 0xff1a1a, emissiveIntensity: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x555544, emissive: 0xfff2cc, emissiveIntensity: 0.4 });
  const lightGeo = new THREE.BoxGeometry(0.34, 0.11, 0.06);
  for (const sx of [-0.55, 0.55]) {
    const tail = new THREE.Mesh(lightGeo, tailMat);
    tail.position.set(sx, 0.62, -2.02);
    car.add(tail);
    const head = new THREE.Mesh(lightGeo, headMat);
    head.position.set(sx, 0.58, 2.02);
    car.add(head);
  }
  car.userData.tailMat = tailMat;
  car.userData.headMat = headMat;
  return car;
}

export class CarSystem {
  constructor(scene, ferrariGltf, colliders, worldBounds, parkingSpots) {
    this.scene = scene;
    this.colliders = colliders;
    this.bounds = worldBounds;

    /* skid mark pool (fading black quads) */
    this.skidGeo = new THREE.PlaneGeometry(0.32, 1.15);
    this.skidPool = [];
    this.skidNext = 0;
    const SKID_MAX = 140;
    for (let i = 0; i < SKID_MAX; i++) {
      const m = new THREE.Mesh(this.skidGeo, new THREE.MeshBasicMaterial({ color: 0x0c0c0e, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.035;
      m.visible = false;
      m.userData.life = 0;
      scene.add(m);
      this.skidPool.push(m);
    }

    /* ---- the hero car (drivable), parked by the sidewalk ---- */
    this.car = setupCarModel(ferrariGltf, 0xb4161c);
    this.pos = new THREE.Vector3(-8.1, 0, 26.5);
    this.heading = 0;
    this.vel = new THREE.Vector2(0, 0); // world-space velocity (x, z)
    this.speed = 0;
    this.steer = 0;
    this.prevSpeed = 0;
    this.rollS = 0;
    this.active = false; // player driving?
    scene.add(this.car);
    this.car.position.copy(this.pos);

    /* ---- parked cars ---- */
    this.parked = [];
    let ci = 1;
    const LOWGFX = typeof window !== 'undefined' && window.__LOWGFX;
    const nParked = LOWGFX ? 2 : 8, nTraffic = LOWGFX ? 1 : 4;
    for (const spot of parkingSpots.slice(0, nParked)) {
      const c = setupCarModel(ferrariGltf, BODY_COLORS[ci % BODY_COLORS.length]);
      c.position.copy(spot);
      c.position.y = 0.02;
      c.rotation.y = (ci % 2 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.06;
      scene.add(c);
      this.parked.push(c);
      ci++;
    }

    /* ---- traffic ---- */
    this.traffic = [];
    for (let i = 0; i < nTraffic; i++) {
      const c = setupCarModel(ferrariGltf, BODY_COLORS[(i + 3) % BODY_COLORS.length]);
      const northbound = i % 2 === 0;
      c.position.set(northbound ? -4.3 : 4.3, 0, -Z0() + 40 + i * 110);
      c.rotation.y = northbound ? 0 : Math.PI;
      Object.assign(c.userData, { speed: 7 + Math.random() * 5, northbound });
      scene.add(c);
      this.traffic.push(c);
    }

    /* ---- hero headlight beam (night only) ---- */
    this.beam = new THREE.SpotLight(0xfff1d0, 0, 42, 0.5, 0.45, 1.6);
    this.beam.position.set(0, 0.9, 2.0);
    this.beamTarget = new THREE.Object3D();
    this.beamTarget.position.set(0, 0.2, 14);
    this.car.add(this.beam, this.beamTarget);
    this.beam.target = this.beamTarget;

  }

  nearestEntry(playerPos) {
    const d = this.car.position.distanceTo(playerPos);
    return { dist: d, position: this.car.position.clone() };
  }

  /* closest parked or traffic car the player could jack */
  nearestOther(playerPos) {
    let best = null, bd = 1e9;
    for (const c of [...this.parked, ...this.traffic]) {
      const d = c.position.distanceTo(playerPos);
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { car: best, dist: bd } : null;
  }

  /* make another car the drivable hero; the old hero is parked in its place */
  takeOver(c) {
    const pi = this.parked.indexOf(c);
    if (pi >= 0) this.parked.splice(pi, 1);
    const ti = this.traffic.indexOf(c);
    if (ti >= 0) this.traffic.splice(ti, 1);
    this.parked.push(this.car);
    this.car = c;
    this.pos.set(c.position.x, c.position.y, c.position.z);
    this.heading = c.rotation.y;
    this.vel.set(0, 0);
    this.speed = 0;
    c.add(this.beam, this.beamTarget);
    this.beam.position.set(0, 0.9, 2.0);
    this.beamTarget.position.set(0, 0.2, 14);
    this.beam.target = this.beamTarget;
  }

  get nearRadius() { return 5.5; }

  enter() {
    this.active = true;
    this.car.visible = true;
  }

  exit() {
    this.active = false;
    this.speed = 0;
    this.vel.set(0, 0);
  }

  update(dt, keys, player, hud) {
    /* ---------------- traffic ---------------- */
    for (const c of this.traffic) {
      const dir = c.userData.northbound ? 1 : -1;
      c.position.z += c.userData.speed * dir * dt;
      const lim = Z0();
      if (c.position.z > lim) c.position.z = -lim;
      if (c.position.z < -lim) c.position.z = lim;
      for (const w of c.userData.wheels || []) w.rotation.x -= THREE.MathUtils.clamp(c.userData.speed * dir * dt * 2.2, -0.38, 0.38);
    }

    /* ---------------- hero car physics ---------------- */
    const car = this.car;
    if (this.active) {
      const fwd = new THREE.Vector2(Math.sin(this.heading), Math.cos(this.heading));
      let engine = 0;
      if (keys['KeyW'] || keys['ArrowUp']) engine = 16;
      if (keys['KeyS'] || keys['ArrowDown']) engine = -20;

      // forward speed along heading
      const vf = this.vel.dot(fwd);
      let newVf = vf + engine * dt;
      if (engine === 0) newVf = vf * Math.pow(0.35, dt); // rolling drag
      newVf = THREE.MathUtils.clamp(newVf, MAX_REVERSE, MAX_SPEED);
      if (engine > 0 && vf < 0) newVf = Math.min(vf + 26 * dt, 0); // braking from reverse

      // steering
      const steerInput = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
      const steerMax = 0.55 / (1 + Math.abs(newVf) * 0.045);
      this.steer += (steerInput * steerMax - this.steer) * Math.min(1, dt * 9);
      if (Math.abs(newVf) > 0.4) {
        this.heading += (newVf / WHEELBASE) * Math.tan(this.steer) * dt * (newVf < 0 ? -1 : 1);
      }

      const handbrake = keys['Space'];
      const grip = handbrake ? 2.2 : 9.5;
      const fwdNew = new THREE.Vector2(Math.sin(this.heading), Math.cos(this.heading));
      const rightNew = new THREE.Vector2(fwdNew.y, -fwdNew.x);
      // split velocity, damp lateral (drift with handbrake)
      const latV = this.vel.dot(rightNew) * Math.pow(Math.E, -grip * dt);
      this.vel.copy(fwdNew.multiplyScalar(newVf).add(rightNew.multiplyScalar(latV)));
      this.speed = newVf;

      // lay skid marks while sliding
      this.slip = Math.abs(latV);
      if (this.slip > 1.6 || (handbrake && Math.abs(newVf) > 4)) {
        for (const side of [-0.85, 0.85]) {
          const off = new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading)).multiplyScalar(side);
          const back = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(-1.35);
          const s = this.skidPool[this.skidNext];
          this.skidNext = (this.skidNext + 1) % this.skidPool.length;
          s.position.set(this.pos.x + off.x + back.x, groundHeightAt(this.pos.x) + 0.015, this.pos.z + off.z + back.z);
          s.rotation.z = -this.heading;
          s.material.opacity = 0.5;
          s.userData.life = 14;
          s.visible = true;
        }
      }

      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.y * dt;
    }

    // follow road / beach height smoothly
    const groundY = groundHeightAt(this.pos.x);
    this.pos.y += (groundY - this.pos.y) * Math.min(1, dt * 10);

    // collisions (always, so parked traffic respects nothing / hero car always solid)
    if (this.active) this.collide();

    // bounds
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, this.bounds.minX, this.bounds.maxX);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, this.bounds.minZ, this.bounds.maxZ);

    car.position.copy(this.pos);
    car.rotation.y = this.heading;
    const spin = this.active ? this.speed : 0;
    const spinStep = THREE.MathUtils.clamp(spin * dt * 2.2, -0.38, 0.38); // cap so fast spin doesn't strobe
    for (const w of car.userData.wheels || []) w.rotation.x -= spinStep;
    for (const w of car.userData.wheels.slice(0, 2) || []) w.rotation.y = -this.steer;

    // traffic <-> hero car simple push
    if (this.active) {
      for (const c of this.traffic) {
        const dx = this.pos.x - c.position.x, dz = this.pos.z - c.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 4.2 && d > 0.01) {
          this.pos.x += (dx / d) * (4.2 - d);
          this.pos.z += (dz / d) * (4.2 - d);
          this.vel.multiplyScalar(0.7);
        }
      }
    }

    // fade skid marks
    for (const s of this.skidPool) {
      if (s.userData.life > 0) {
        s.userData.life -= dt;
        s.material.opacity = Math.min(0.5, s.userData.life * 0.08);
        if (s.userData.life <= 0) s.visible = false;
      }
    }

    // running lights react to night + braking
    const nightT = (typeof window.__nightT === 'number') ? window.__nightT : 0;
    const braking = this.active && (keys['KeyS'] || keys['ArrowDown'] || keys['Space']);
    const carSet = [this.car, ...this.traffic, ...this.parked];
    for (const c of carSet) {
      const tm = c.userData.tailMat, hm = c.userData.headMat;
      if (tm) tm.emissiveIntensity = 0.5 + nightT * 2.6 + (c === this.car && braking ? 3.2 : 0);
      if (hm) hm.emissiveIntensity = 0.35 + nightT * 3.4;
    }
    this.beam.intensity = window.__beamOff ? 0 : nightT * (this.active ? 2400 : 500);

    // visual body roll & pitch (hero only)
    if (this.active) {
      const accel = (this.speed - this.prevSpeed) / Math.max(dt, 1e-4);
      this.prevSpeed = this.speed;
      this.rollS = (this.rollS ?? 0) + (accel - (this.rollS ?? 0)) * Math.min(1, dt * 5);
      car.rotation.order = 'YXZ';
      car.rotation.z = -this.steer * Math.min(Math.abs(this.speed), 26) * 0.004;
      car.rotation.x = THREE.MathUtils.clamp(-this.rollS * 0.0022, -0.03, 0.03);
    } else {
      car.rotation.z = 0; car.rotation.x = 0;
    }

    // engine audio + speedo handled via hud/audio callbacks
    if (hud) hud.setDriving(this.active, this.active ? Math.abs(this.speed) * 3.6 : 0);
    window.__carSpeed = this.active ? Math.abs(this.speed) : 0;
    window.__carRpmNorm = this.active ? Math.min(1, Math.abs(this.speed) / MAX_SPEED) : 0;
  }

  collide() {
    const R = 1.4;
    for (const c of this.colliders) {
      const cx = THREE.MathUtils.clamp(this.pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(this.pos.z, c.minZ, c.maxZ);
      const dx = this.pos.x - cx, dz = this.pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < R * R) {
        const d = Math.max(Math.sqrt(d2), 1e-4);
        const push = R - d;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
        // kill velocity into the wall
        const nx = dx / d, nz = dz / d;
        const into = this.vel.x * nx + this.vel.y * nz;
        if (into < 0) {
          this.vel.x -= into * nx * 1.4;
          this.vel.y -= into * nz * 1.4;
          this.vel.multiplyScalar(0.72);
        }
      }
    }
  }

  /* where the player should be placed when exiting */
  exitSpot() {
    const side = new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading)).multiplyScalar(2.4);
    const p = this.pos.clone().add(side);
    p.y = groundHeightAt(p.x);
    return p;
  }
}

function Z0() {
  return 120;
}
