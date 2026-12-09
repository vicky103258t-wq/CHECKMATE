import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { groundHeightAt } from './world.js';

const SHIRTS = [0xd9d9d9, 0x8f2f2f, 0x2f4f8f, 0x2f6e4f, 0xd9a23a, 0x6f2f8f, 0x28323c, 0xb45a8f, 0x4a6d8f];

export class NPCs {
  constructor(scene, soldierGltf, flamingoGltf, world) {
    this.peds = [];
    this.birds = [];

    const LOWGFX = typeof window !== 'undefined' && window.__LOWGFX;
    const nPeds = LOWGFX ? 2 : 10, nBirds = LOWGFX ? 2 : 5;

    /* ---- pedestrians strolling the sidewalks ----
       MUST clone via SkeletonUtils or the skinned mesh loses its skeleton. */
    for (let i = 0; i < nPeds; i++) {
      const m = SkeletonUtils.clone(soldierGltf.scene);
      const tint = new THREE.Color(SHIRTS[i % SHIRTS.length]);
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.material = o.material.clone();
          o.material.color.lerp(tint, 0.5 + Math.random() * 0.2);
        }
      });
      m.scale.setScalar(0.93 + Math.random() * 0.14); // height variety

      const mixer = new THREE.AnimationMixer(m);
      const clips = {};
      for (const c of soldierGltf.animations) clips[c.name.toLowerCase()] = c;
      const walk = mixer.clipAction(clips['walk']); walk.play();
      const idle = mixer.clipAction(clips['idle']); idle.play(); idle.weight = 0; idle.timeScale = 0.9 + Math.random() * 0.2;
      const run = mixer.clipAction(clips['run']); run.play(); run.weight = 0;
      walk.timeScale = 0.9 + Math.random() * 0.25;

      const side = i % 2 === 0 ? 12.3 : -12.3;
      const ped = {
        model: m, mixer, walk, idle, run,
        laneX: side + (Math.random() - 0.5) * 2.4,
        z: -110 + Math.random() * 220,
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 1.3 + Math.random() * 1.5,
        jog: Math.random() < 0.28,
        idleTimer: Math.random() < 0.4 ? 1 + Math.random() * 3 : 0,
        heading: 0,
      };
      m.position.set(ped.laneX, 0, ped.z);
      scene.add(m);
      this.peds.push(ped);
    }

    /* ---- flamingos circling over the beach ---- */
    for (let i = 0; i < nBirds; i++) {
      const b = SkeletonUtils.clone(flamingoGltf.scene);
      const mixer = new THREE.AnimationMixer(b);
      if (flamingoGltf.animations.length) mixer.clipAction(flamingoGltf.animations[0]).play();
      b.scale.setScalar(0.045);
      const bird = {
        model: b, mixer,
        cx: 34, cz: 0,
        r: 42 + Math.random() * 26,
        y: 22 + Math.random() * 14,
        a: Math.random() * Math.PI * 2,
        w: 0.14 + Math.random() * 0.08,
      };
      scene.add(b);
      this.birds.push(bird);
    }
  }

  update(dt, t) {
    for (const p of this.peds) {
      if (p.idleTimer > 0) {
        p.idleTimer -= dt;
        p.idle.weight = Math.min(1, p.idle.weight + dt * 3);
        p.walk.weight = Math.max(0, p.walk.weight - dt * 3);
        p.run.weight = 0;
        p.mixer.update(dt);
        if (p.idleTimer <= 0) p.idle.weight = 0;
        continue;
      }
      if (Math.random() < dt * 0.02) { p.idleTimer = 2 + Math.random() * 4; continue; }

      const sp = p.speed * (p.jog ? 1.9 : 1);
      p.z += p.dir * sp * dt;
      if (p.z > 112) { p.z = 112; p.dir = -1; }
      if (p.z < -112) { p.z = -112; p.dir = 1; }
      p.model.position.set(p.laneX, groundHeightAt(p.laneX) + 0.05, p.z);

      /* soldier's native forward is +Z: rotation.y = 0 faces +Z, π faces -Z */
      const targetHeading = p.dir > 0 ? 0 : Math.PI;
      let a = targetHeading - p.heading;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      p.heading += a * Math.min(1, dt * 6);
      p.model.rotation.y = p.heading;

      const target = p.jog ? p.run : p.walk;
      const other = p.jog ? p.walk : p.run;
      target.weight = Math.min(1, target.weight + dt * 2.5);
      other.weight = Math.max(0, other.weight - dt * 2.5);
      target.timeScale = THREE.MathUtils.clamp(sp / 1.55, 0.6, 1.9);
      p.mixer.update(dt);
    }

    for (const b of this.birds) {
      b.a += b.w * dt;
      const x = b.cx + Math.cos(b.a) * b.r;
      const z = b.cz + Math.sin(b.a) * b.r;
      b.model.position.set(x, b.y + Math.sin(t * 0.7 + b.a) * 1.6, z);
      b.model.rotation.y = -b.a + Math.PI / 2;
      b.mixer.update(dt);
    }
  }
}
