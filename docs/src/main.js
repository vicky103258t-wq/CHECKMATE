import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

import { buildWorld, getColliders, makeContactShadow } from './world.js';
import { animatePalms } from './palm.js';
import { Player } from './player.js';
import { CarSystem } from './car.js';
import { NPCs } from './npc.js';
import { HUD } from './hud.js';
import { GameAudio } from './audio.js';
import { initInput, input, consumeMouse } from './input.js';

/* ================= loading tracker ================= */
const $ = (id) => document.getElementById(id);
const loading = {
  total: 0, loaded: 0,
  item(name) { this.total++; this.refresh(); },
  done(name) { this.loaded++; this.refresh(); },
  refresh() {
    const p = this.total ? Math.round((this.loaded / this.total) * 100) : 0;
    $('bar').firstElementChild.style.width = `${p}%`;
    $('tip').textContent = `loading the strip… ${p}%`;
    if (this.loaded >= this.total && !this._finished) {
      this._finished = true;
      setTimeout(showTitle, 500);
    }
  },
};

/* ================= renderer / scene ================= */
const LOWGFX = new URLSearchParams(location.search).has('lowgfx');
window.__LOWGFX = LOWGFX;
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(LOWGFX ? 1 : Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;

const scene = new THREE.Scene();
window.__scene = scene; // debug hook
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1600);
camera.position.set(20, 6, 30);

/* post-processing */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.42, 0.55, 0.82);
if (!LOWGFX) composer.addPass(bloom);
const fxaa = new ShaderPass(FXAAShader);
if (!LOWGFX) composer.addPass(fxaa);
composer.addPass(new OutputPass());

function setSizes() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio();
  if (fxaa) fxaa.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
}
setSizes();
window.addEventListener('resize', setSizes);

initInput(canvas);
window.__input_keys = input.keys;

/* ================= asset loading ================= */
const draco = new DRACOLoader();
draco.setDecoderPath('vendor/three/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);

const loadGLTF = (url, name) => new Promise((res, rej) => {
  loading.item(name);
  gltfLoader.load(url, (g) => { loading.done(name); res(g); }, undefined, (e) => { loading.done(name); console.error(e); rej(e); });
});

const world = buildWorld(scene, renderer, loading);

/* soft contact shadows under everything that moves */
const shadows = [];
function attachShadow(entity, size, lift) {
  const s = makeContactShadow(size);
  s.position.y = lift;
  entity.add(s);
  shadows.push(s);
}
const [ferrariG, soldierG, flamingoG] = await Promise.all([
  loadGLTF('assets/models/ferrari.glb', 'ferrari'),
  loadGLTF('assets/models/Soldier.glb', 'soldier'),
  loadGLTF('assets/models/Flamingo.glb', 'flamingo'),
]);

/* ================= systems ================= */
const worldBounds = { minX: -46, maxX: 74, minZ: -118, maxZ: 118 };
const colliders = getColliders();
const player = new Player(scene, soldierG, colliders, worldBounds);
attachShadow(player.model, 1.6, 0.03);
const cars = new CarSystem(scene, ferrariG, colliders, worldBounds, world.parkingSpots);
window.__cars = cars; // debug hook
const npcs = new NPCs(scene, soldierG, flamingoG, world);
window.__world = world; // debug hook
window.__npcs = npcs; // debug hook
window.__player = player; // debug hook
attachShadow(cars.car, 5.2, 0.04);
for (const c of [...cars.parked, ...cars.traffic]) attachShadow(c, 5.2, 0.04);
for (const p of npcs.peds) attachShadow(p.model, 1.4, 0.03);
const hud = new HUD(world);
const audio = new GameAudio();

let started = false;
let driving = false;
let camYawAuto = true;
let lastDrag = 0;
let pickupsGot = 0;

function showTitle() {
  $('loading').classList.add('hidden');
  $('title').classList.remove('hidden');
}

$('title').addEventListener('click', () => {
  if (started) return;
  started = true;
  audio.start();
  $('title').classList.add('hidden');
  $('hud').classList.add('on');
  hud.toast('WELCOME TO VICE SHORES', 2600);
});

/* ================= pickup collection ================= */
function checkPickups(pos) {
  for (const p of world.pickups.children) {
    if (!p.visible) continue;
    const dx = p.position.x - pos.x, dz = p.position.z - pos.z;
    if (dx * dx + dz * dz < 2.4 * 2.4) {
      p.visible = false;
      pickupsGot++;
      audio.pickup();
      hud.setPickups(pickupsGot, world.pickups.children.length);
    }
  }
}

/* ================= night mode (N) + horn (H) ================= */
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyN' && started) {
    world.night.target = world.night.target ? 0 : 1;
    hud.toast(world.night.target ? 'NIGHTFALL — THE STRIP WAKES UP' : 'BACK TO DUSK', 2000);
  }
  if (e.code === 'KeyH' && driving) audio.horn();
});

/* ================= enter / exit car ================= */
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyE' || !started) return;
  if (!driving) {
    const other = cars.nearestOther(player.pos);
    const d = cars.car.position.distanceTo(player.pos);
    if (other && other.dist < 5.5 && other.dist < d) {
      cars.takeOver(other.car);
      driving = true;
      player.active = false;
      player.root.visible = false;
      cars.enter();
      hud.toast('NICE PICK — GO', 1600);
    } else if (d < cars.nearRadius) {
      driving = true;
      player.active = false;
      player.root.visible = false;
      cars.enter();
      hud.toast('OCEAN DRIVE AWAITS', 1800);
    }
  } else {
    const spot = cars.exitSpot();
    if (spot.x < worldBounds.maxX - 2) {
      driving = false;
      cars.exit();
      player.exitAt(spot.x, spot.z);
    }
  }
});

/* ================= main loop ================= */
const clock = new THREE.Clock();
const focus = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  const mouse = consumeMouse();
  if (mouse.dx || mouse.dy) lastDrag = t;

  if (driving) player.pos.copy(cars.pos);
  player.update(dt, camera, driving ? { dx: 0, dy: 0, wheel: mouse.wheel } : mouse, driving ? cars.pos : null);
  cars.update(dt, input.keys, player, hud);
  npcs.update(dt, t);

  const focusPos = driving ? cars.pos : player.pos;
  world.update(t, dt, focusPos);
  animatePalms(world.palms, t);

  // pickup collection by player or car
  checkPickups(focusPos);

  // driving camera auto-follow
  if (driving) {
    const targetYaw = cars.heading + Math.PI;
    if (t - lastDrag > 1.2) {
      let a = targetYaw - player.camYaw;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      player.camYaw += a * Math.min(1, dt * 2.2);
    }
    // pull camera back a bit at speed
    player.camDist = THREE.MathUtils.lerp(player.camDist, 8.5 + Math.abs(cars.speed) * 0.06, dt);
  } else {
    player.camDist = THREE.MathUtils.lerp(player.camDist, 6.5, dt);
  }

  // speed feel: widen FOV as the car flies
  const speedFov = 58 + (driving ? Math.min(14, Math.abs(cars.speed) * 0.3) : 0);
  if (Math.abs(camera.fov - speedFov) > 0.05) {
    camera.fov += (speedFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  // night bloom boost
  if (!LOWGFX && typeof window.__nightT === 'number') {
    bloom.strength = 0.42 + window.__nightT * 0.5;
  }

  // subtle speed shake (driving fast feels alive)
  if (driving && !LOWGFX) {
    const amp = Math.min(0.045, Math.abs(cars.speed) * 0.0011);
    camera.position.y += Math.sin(t * 41) * amp;
    camera.position.x += Math.sin(t * 27 + 1.7) * amp * 0.6;
  }

  audio.update();
  window.__playerPos = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
  if (started) hud.update(focusPos, driving ? cars.heading : player.heading, [cars.car, ...cars.traffic]);

  // interaction prompt
  if (started) {
    if (!driving && cars.car.position.distanceTo(player.pos) < cars.nearRadius) hud.prompt('<b>E</b> — get in the car');
    else hud.prompt(null);
  }

  composer.render();
}
animate();
