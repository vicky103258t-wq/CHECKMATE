import * as THREE from 'three';

const SHIRTS = [0xd9d9d9, 0x8f2f2f, 0x2f4f8f, 0x2f6e4f, 0xd9a23a, 0x6f2f8f, 0x28323c];

export class NPCs {
  constructor(scene, soldierGltf, flamingoGltf, world) {
    this.peds = [];
    this.birds = [];

    /* ---- pedestrians strolling the sidewalks ---- */
    const base = soldierGltf.scene;
    const LOWGFX = typeof window !== 'undefined' && window.__LOWGFX;
    const nPeds = LOWGFX ? 2 : 8, nBirds = LOWGFX ? 2 : 5;
    for (let i = 0; i < nPeds; i++) {
      const m = base.clone(true);
      // tint clothing subtly for variety
      const tint = new THREE.Color(SHIRTS[i % SHIRTS.length]);
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.material = o.material.clone();
          o.material.color.lerp(tint, 0.55);
        }
      });
      const mixer = new THREE.AnimationMixer(m);
      const clips = {};
      for (const c of soldierGltf.animations) clips[c.name.toLowerCase()] = c;
      const walk = mixer.clipAction(clips['walk']);
      const idle = mixer.clipAction(clips['idle']);
      const run = mixer.clipAction(clips['run']);
      walk.play();

      const side = i % 2 === 0 ? 12.3 : -12.3;
      const ped = {
        model: m, mixer, walk, idle, run,
        laneX: side + (Math.random() - 0.5) * 2.4,
        z: -110 + Math.random() * 220,
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 1.4 + Math.random() * 1.6,
        jog: Math.random() < 0.25,
        idleTimer: 0,
        heading: 0,
      };
      m.position.set(ped.laneX, 0, ped.z);
      scene.add(m);
      this.peds.push(ped);
    }

    /* ---- flamingos circling over the beach ---- */
    const fbase = flamingoGltf.scene;
    fbase.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    for (let i = 0; i < nBirds; i++) {
      const b = fbase.clone(true);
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
      // occasionally idle
      if (p.idleTimer > 0) {
        p.idleTimer -= dt;
        p.idle.weight = 1; p.walk.weight = 0;
        p.mixer.update(dt);
        continue;
      }
      if (Math.random() < dt * 0.02) { p.idleTimer = 2 + Math.random() * 4; continue; }

      const sp = p.speed * (p.jog ? 1.9 : 1);
      p.z += p.dir * sp * dt;
      if (p.z > 112) { p.z = 112; p.dir = -1; }
      if (p.z < -112) { p.z = -112; p.dir = 1; }
      p.model.position.set(p.laneX, 0, p.z);
      // soldier's native forward is -Z: face +Z (π) when walking +z, 0 when walking -z
      const targetHeading = p.dir > 0 ? Math.PI : 0;
      p.heading += (targetHeading - p.heading) * Math.min(1, dt * 6);
      p.model.rotation.y = p.heading;
      // pick walk or run blend
      const target = p.jog ? p.run : p.walk;
      const other = p.jog ? p.walk : p.run;
      target.weight = Math.min(1, target.weight + dt * 2);
      other.weight = Math.max(0, other.weight - dt * 2);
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
