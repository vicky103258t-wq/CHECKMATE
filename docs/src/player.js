import * as THREE from 'three';
import { groundHeightAt } from './world.js';

const WALK = 2.9, RUN = 6.6, ACCEL = 26;
const PLAYER_R = 0.45;

export class Player {
  constructor(scene, soldierGltf, colliders, worldBounds) {
    this.scene = scene;
    this.colliders = colliders;
    this.bounds = worldBounds;

    this.root = new THREE.Group();
    scene.add(this.root);

    this.model = soldierGltf.scene;
    this.model.position.y = 0.05; // stride frames plant the feet a hair below the root — keep him on the surface
    this.model.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    // Soldier's native forward is +Z (verified empirically), so root.rotation.y = heading works directly
    this.root.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    for (const c of soldierGltf.animations) this.clips[c.name.toLowerCase()] = c;
    this.actions = {};
    for (const [name, clip] of Object.entries(this.clips)) {
      if (name === 'tpose') continue;
      this.actions[name] = this.mixer.clipAction(clip);
    }
    this.current = 'idle';
    this.actions.idle.play();

    this.pos = new THREE.Vector3(-12.8, 0.24, 27);
    this.heading = 0;
    this.vel = 0;
    this.stamina = 1;
    this.active = true;

    // camera orbit state — start behind the player looking north up the strip
    this.camYaw = Math.PI;
    this.camPitch = 0.32;
    this.camDist = 6.5;
  }

  play(name) {
    if (this.current === name) return;
    const next = this.actions[name];
    const prev = this.actions[this.current];
    if (!next) return;
    next.reset().fadeIn(0.22).play();
    if (prev) prev.fadeOut(0.22);
    this.current = name;
  }

  inputDir() {
    const k = (window.__input_keys || {}); // live reference — never replaced (see input.js blur)
    let x = 0, z = 0;
    if (k['KeyW'] || k['ArrowUp']) z -= 1;
    if (k['KeyS'] || k['ArrowDown']) z += 1;
    if (k['KeyA'] || k['ArrowLeft']) x -= 1;
    if (k['KeyD'] || k['ArrowRight']) x += 1;
    if (x === 0 && z === 0) return null;
    const len = Math.hypot(x, z);
    return { x: x / len, z: z / len };
  }

  update(dt, camera, mouse, anchor) {
    if (!this.active) {
      this.mixer.update(dt);
      this.updateCamera(camera, mouse, anchor || this.pos, dt);
      return;
    }

    const dir = this.inputDir();
    const sprinting = (k['ShiftLeft'] || k['ShiftRight']) && this.stamina > 0.02 && !!dir;
    if (sprinting) this.stamina = Math.max(0, this.stamina - dt * 0.16);
    else this.stamina = Math.min(1, this.stamina + dt * 0.22);

    const target = dir ? (sprinting ? RUN : WALK) : 0;
    this.vel += (target - this.vel) * Math.min(1, ACCEL * dt * 0.25);
    if (Math.abs(this.vel) < 0.01) this.vel = 0;

    if (dir) {
      // move relative to camera yaw
      const moveAngle = Math.atan2(dir.x, dir.z) + this.camYaw;
      this.heading += shortestAngle(this.heading, moveAngle) * Math.min(1, dt * 12);
      const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
      const step = this.vel * dt;
      this.pos.x += sin * step;
      this.pos.z += cos * step;
    }

    // collisions: push out of AABBs (circle vs box)
    for (const c of this.colliders) {
      const cx = THREE.MathUtils.clamp(this.pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(this.pos.z, c.minZ, c.maxZ);
      const dx = this.pos.x - cx, dz = this.pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < PLAYER_R * PLAYER_R) {
        const d = Math.max(Math.sqrt(d2), 1e-5);
        const push = PLAYER_R - d;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }
    // world bounds (keep out of deep water / city grid)
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, this.bounds.minX, this.bounds.maxX);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, this.bounds.minZ, this.bounds.maxZ);

    // step onto curbs / beach smoothly
    const groundY = groundHeightAt(this.pos.x);
    this.pos.y += (groundY - this.pos.y) * Math.min(1, dt * 12);

    // animation state
    if (!dir) this.play('idle');
    else if (sprinting) this.play('run');
    else this.play('walk');

    // sync stride speed to ground speed so feet never skate/moonwalk
    const walkA = this.actions.walk, runA = this.actions.run, idleA = this.actions.idle;
    if (walkA) walkA.timeScale = THREE.MathUtils.clamp(this.vel / 1.55, 0.6, 1.9);
    if (runA) runA.timeScale = THREE.MathUtils.clamp(this.vel / 4.6, 0.6, 1.9);
    if (idleA) idleA.timeScale = 1;

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.mixer.update(dt);

    this.updateCamera(camera, mouse, this.pos, dt);
  }

  updateCamera(camera, mouse, anchor, dt) {
    // camera orbit from mouse drag
    this.camYaw -= mouse.dx * 0.0042;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + mouse.dy * 0.003, 0.06, 1.15);
    this.camDist = THREE.MathUtils.clamp(this.camDist + mouse.wheel * 0.008, 3.2, 14);

    const camTarget = new THREE.Vector3(anchor.x, (anchor.y || 0) + 1.55, anchor.z);
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const offset = new THREE.Vector3(
      Math.sin(this.camYaw) * cp,
      sp,
      Math.cos(this.camYaw) * cp
    ).multiplyScalar(this.camDist);
    const desired = camTarget.clone().add(offset);
    desired.y = Math.max(desired.y, 0.7);
    // never let the camera sink through buildings: clamp along the segment
    const hitT = this.segmentHitT(camTarget, desired);
    const clamped = hitT < 1 ? camTarget.clone().lerp(desired, hitT * 0.92) : desired;
    camera.position.lerp(clamped, 1 - Math.pow(0.0001, dt));
    camera.lookAt(camTarget);
  }

  segmentHitT(from, to) {
    let best = 1;
    for (const c of this.colliders) {
      let tmin = 0, tmax = 1;
      const d = { x: to.x - from.x, y: 0, z: to.z - from.z };
      const o = { x: from.x, z: from.z };
      let hit = true;
      for (const [ro, rd, lo, hi] of [[o.x, d.x, c.minX, c.maxX], [o.z, d.z, c.minZ, c.maxZ]]) {
        if (Math.abs(rd) < 1e-6) {
          if (ro < lo || ro > hi) { hit = false; break; }
        } else {
          let t1 = (lo - ro) / rd, t2 = (hi - ro) / rd;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) { hit = false; break; }
        }
      }
      if (hit && tmin < best && tmin > 0.05) best = tmin;
    }
    return best;
  }

  exitAt(x, z) {
    this.pos.set(x, 0, z);
    // never let the player materialise inside a collider (lamp / palm / wall)
    for (let it = 0; it < 3; it++) {
      for (const c of this.colliders) {
        const cx = THREE.MathUtils.clamp(this.pos.x, c.minX, c.maxX);
        const cz = THREE.MathUtils.clamp(this.pos.z, c.minZ, c.maxZ);
        const dx = this.pos.x - cx, dz = this.pos.z - cz;
        const d2 = dx * dx + dz * dz;
        const R = 0.8;
        if (d2 < R * R) {
          const d = Math.max(Math.sqrt(d2), 1e-4);
          this.pos.x += (dx / d) * (R - d);
          this.pos.z += (dz / d) * (R - d);
        }
      }
    }
    this.root.visible = true;
    this.active = true;
  }
}

function shortestAngle(from, to) {
  let a = to - from;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
