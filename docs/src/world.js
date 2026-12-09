import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { asphaltTexture, crosswalkTexture, sidewalkTexture, sandTexture, facadeWindowsTexture, neonSignTexture, glowSprite, pickupTexture } from './textures.js';
import { createPalm } from './palm.js';

/* soft dark blob that sells ground contact for cars & characters */
let contactTex = null;
function getContactTex() {
  if (contactTex) return contactTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.78)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  contactTex = new THREE.CanvasTexture(c);
  return contactTex;
}
export function makeContactShadow(size) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: getContactTex(), transparent: true, depthWrite: false, opacity: 0.85 })
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}

export const ROAD_HALF = 9;          // road spans x in [-9, 9]
const BEACH_X0 = 15, BEACH_X1 = 62;  // sand strip
const Z_LEN = 240;                   // strip runs -Z_LEN/2 .. +Z_LEN/2

const colliders = []; // {minX,maxX,minZ,maxZ}

/* walkable ground height: sidewalks are raised 24cm, road is asphalt, beach is sand */
export function groundHeightAt(x) {
  if (x > -16 && x < -9) return 0.24;      // west sidewalk
  if (x >= -9 && x <= 9) return 0.02;      // road
  if (x > 9 && x <= 16) return 0.24;       // east sidewalk
  if (x > 16 && x <= 64) return 0.06;      // beach
  return 0.01;                             // city side
}
export function addCollider(cx, cz, hx, hz) {
  colliders.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz });
}
export function getColliders() { return colliders; }

const signs = ['FLAMINGO', 'RIVIERA', 'OCEANIC', 'BREAKWATER', 'TIDES', 'PALM COURT', 'NEON SANDS', 'AVALON'];
const NEON = ['#ff5fa8', '#5fd7ff', '#ffb14e', '#b06cff', '#ff8ad4', '#6effc4'];

export function buildWorld(scene, renderer, loading) {
  const group = new THREE.Group();
  scene.add(group);

  /* ================= SKY + SUN ================= */
  const sky = new Sky();
  sky.scale.setScalar(2000);
  group.add(sky);
  const u = sky.material.uniforms;
  u.turbidity.value = 9;
  u.rayleigh.value = 2.6;
  u.mieCoefficient.value = 0.006;
  u.mieDirectionalG.value = 0.85;

  const sunDir = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 3.2);
  const theta = THREE.MathUtils.degToRad(92);
  sunDir.setFromSphericalCoords(1, phi, theta);
  u.sunPosition.value.copy(sunDir);

  scene.fog = new THREE.Fog(0xe89bb0, 130, 520);

  /* ================= LIGHTS ================= */
  const LOWGFX = typeof window !== 'undefined' && window.__LOWGFX;
  const sun = new THREE.DirectionalLight(0xffc08a, 2.6);
  sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LOWGFX ? 1024 : 2048, LOWGFX ? 1024 : 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 320;
  const S = 95;
  sun.shadow.camera.left = -S; sun.shadow.camera.right = S;
  sun.shadow.camera.top = S; sun.shadow.camera.bottom = -S;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  group.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xffc4d8, 0x2c2440, 0.55);
  group.add(hemi);

  /* ================= ENVIRONMENT (HDRI) ================= */
  const pmrem = new THREE.PMREMGenerator(renderer);
  loading.item('env');
  new RGBELoader().load('assets/textures/venice_sunset_1k.hdr', (hdr) => {
    const env = pmrem.fromEquirectangular(hdr).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.9;
    hdr.dispose();
    pmrem.dispose();
    loading.done('env');
  });

  /* ================= OCEAN ================= */
  loading.item('water');
  const waterNormals = new THREE.TextureLoader().load('assets/textures/waternormals.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    loading.done('water');
  });
  const water = new Water(new THREE.PlaneGeometry(900, 1400), {
    textureWidth: LOWGFX ? 128 : 512,
    textureHeight: LOWGFX ? 128 : 512,
    waterNormals,
    sunDirection: sunDir.clone(),
    sunColor: 0xffd9a8,
    waterColor: 0x0c4d5e,
    distortionScale: 2.8,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(BEACH_X1 + 420, 0.12, 0);
  group.add(water);

  /* ================= GROUND: city side ================= */
  const westGround = new THREE.Mesh(
    new THREE.PlaneGeometry(300, Z_LEN + 200),
    new THREE.MeshStandardMaterial({ color: 0x37323e, roughness: .95 })
  );
  westGround.rotation.x = -Math.PI / 2;
  westGround.position.set(-150, 0.01, 0);
  westGround.receiveShadow = true;
  group.add(westGround);

  /* ================= ROAD ================= */
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: .9 });
  roadMat.map.anisotropy = 8;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, Z_LEN), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, 0);
  road.receiveShadow = true;
  group.add(road);

  const cwTex = crosswalkTexture();
  for (const z of [-70, -20, 30, 80]) {
    const cw = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 5), new THREE.MeshStandardMaterial({ map: cwTex, roughness: .9, transparent: true, opacity: .9 }));
    cw.rotation.x = -Math.PI / 2;
    cw.position.set(0, 0.03, z);
    group.add(cw);
  }

  /* ================= SIDEWALKS ================= */
  const swMat = new THREE.MeshStandardMaterial({ map: sidewalkTexture(), roughness: .92 });
  for (const [x0, w] of [[-ROAD_HALF - 7, 7], [ROAD_HALF, 7]]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, Z_LEN), swMat);
    sw.position.set(x0 + w / 2, 0.12, 0);
    sw.receiveShadow = true;
    sw.castShadow = false;
    group.add(sw);
  }
  // curbs
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: .85 });
  for (const x of [-ROAD_HALF - 0.2, ROAD_HALF + 0.2]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, Z_LEN), curbMat);
    curb.position.set(x, 0.15, 0);
    curb.receiveShadow = true;
    group.add(curb);
  }

  /* ================= BEACH ================= */
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(BEACH_X1 - BEACH_X0 + 20, Z_LEN + 40),
    new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: .96 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set((BEACH_X0 + BEACH_X1) / 2 + 5, 0.06, 0);
  sand.receiveShadow = true;
  group.add(sand);

  // wet sand line
  const wet = new THREE.Mesh(
    new THREE.PlaneGeometry(12, Z_LEN + 40),
    new THREE.MeshStandardMaterial({ color: 0x9c8563, roughness: .7 })
  );
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(BEACH_X1 + 4, 0.07, 0);
  wet.receiveShadow = true;
  group.add(wet);

  // shoreline foam — breathes in and out with the swell
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xeaf6f4, transparent: true, opacity: 0.3, depthWrite: false });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, Z_LEN + 30), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(BEACH_X1 + 1.5, 0.09, 0);
  group.add(foam);

  /* ================= ART-DECO HOTELS ================= */
  const hotelGroup = new THREE.Group();
  group.add(hotelGroup);
  const neonMats = []; // emissive trims, boosted at night
  const streakMats = []; // neon road reflections, faded in at night
  const facadeMats = []; // hotel walls: brick PBR + glowing windows at night

  /* real photo-based PBR walls (three.js example assets) */
  const texLoader = new THREE.TextureLoader();
  const loadTex = (url, repX, repY) => {
    loading.item(url);
    const t = texLoader.load(url, () => loading.done(url));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const brickMap = loadTex('assets/tex/brick_diffuse.jpg', 3.2, 2.2);
  const brickBump = loadTex('assets/tex/brick_bump.jpg', 3.2, 2.2);
  const brickRough = loadTex('assets/tex/brick_roughness.jpg', 3.2, 2.2);
  const buildingRects = [];
  const zStart = -Z_LEN / 2 + 30;
  const gap = 42;
  let idx = 0;
  for (let z = zStart; z <= -zStart; z += gap) {
    if (idx >= signs.length) break;
    const floors = 3 + (idx % 3) + (Math.random() < .3 ? 1 : 0);
    const h = floors * 3.3 + 5;
    const w = 26, d = 20;
    const winTex = facadeWindowsTexture(floors, idx);
    const mat = new THREE.MeshStandardMaterial({
      map: brickMap,
      bumpMap: brickBump, bumpScale: 0.9,
      roughnessMap: brickRough, roughness: 1.0,
      emissiveMap: winTex, emissive: 0xffffff, emissiveIntensity: 0.22,
    });
    facadeMats.push(mat);
    const b = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), mat);
    b.position.set(-34, h / 2, z + Math.random() * 4 - 2);
    b.castShadow = true;
    b.receiveShadow = true;
    hotelGroup.add(b);
    buildingRects.push({ x: b.position.x, z: b.position.z, w: d, d: w, h });
    addCollider(b.position.x, b.position.z, d / 2 + 0.4, w / 2 + 0.4);

    // roof trim (neon edge)
    const trimColor = new THREE.Color(NEON[idx % NEON.length]);
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, emissive: trimColor, emissiveIntensity: 2.2 });
    neonMats.push(trimMat);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, w + 0.6), trimMat);
    trim.position.set(-34 + d / 2 - 0.1, h + 0.2, b.position.z);
    hotelGroup.add(trim);
    const trimV = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), trimMat);
    trimV.position.set(-34 + d / 2 - 0.1, h + 2.1, b.position.z - w / 2 + 0.3);
    hotelGroup.add(trimV);
    const trimV2 = trimV.clone();
    trimV2.position.z = b.position.z + w / 2 - 0.3;
    hotelGroup.add(trimV2);

    // rooftop neon sign facing the ocean
    const signTex = neonSignTexture(signs[idx], NEON[idx % NEON.length]);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3.4),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
    );
    sign.position.set(-34 + d / 2 + 0.15, h + 3.4, b.position.z);
    sign.rotation.y = Math.PI / 2;
    hotelGroup.add(sign);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4, 14.6), new THREE.MeshStandardMaterial({ color: 0x1a1020, roughness: .8 }));
    signBack.position.set(-34 + d / 2 - 0.12, h + 3.4, b.position.z);
    hotelGroup.add(signBack);

    // glow sprite (skipped in lowgfx — blended overdraw is expensive)
    if (!LOWGFX) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(NEON[idx % NEON.length]), transparent: true, opacity: .35, depthWrite: false }));
      glow.scale.set(22, 10, 1);
      glow.position.set(-34 + d / 2 + 2, h + 3.4, b.position.z);
      hotelGroup.add(glow);
    }

    // neon reflecting off the road at night (additive streak)
    if (!LOWGFX) {
      const sc = document.createElement('canvas');
      sc.width = 64; sc.height = 256;
      const sg = sc.getContext('2d');
      const grad = sg.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, NEON[idx % NEON.length]);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      sg.fillStyle = grad;
      sg.fillRect(0, 0, 64, 256);
      const sx = sg.createLinearGradient(0, 0, 64, 0);
      sx.addColorStop(0, 'rgba(0,0,0,1)');
      sx.addColorStop(0.5, 'rgba(0,0,0,0)');
      sx.addColorStop(1, 'rgba(0,0,0,1)');
      sg.globalCompositeOperation = 'destination-out';
      sg.fillStyle = sx;
      sg.fillRect(0, 0, 64, 256);
      const streakMat = new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(sc), transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      streakMats.push(streakMat);
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(7, 26), streakMat);
      streak.rotation.x = -Math.PI / 2;
      streak.position.set(-6.5, 0.03, b.position.z);
      streak.renderOrder = 2;
      group.add(streak);
    }

    // entrance canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xff5fa8, emissive: 0xff5fa8, emissiveIntensity: .8, roughness: .6 }));
    canopy.position.set(-34 + d / 2 + 2, 3.4, b.position.z);
    canopy.castShadow = true;
    hotelGroup.add(canopy);

    /* ---- real entrance: framed double door, step, wall sconces ---- */
    const doorFrame = new THREE.Group();
    const fx = -34 + d / 2 + 0.08; // road-facing wall surface
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x241b26, roughness: .55, metalness: .3 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a2d22, roughness: .5, metalness: .15 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: .1, metalness: .6 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 2.6), frameMat);
    frame.position.set(fx, 1.7, b.position.z);
    doorFrame.add(frame);
    for (const side of [-0.62, 0.62]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.9, 1.06), doorMat);
      leaf.position.set(fx + 0.06, 1.45, b.position.z + side);
      doorFrame.add(leaf);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.72), glassMat);
      pane.position.set(fx + 0.16, 2.0, b.position.z + side);
      doorFrame.add(pane);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0xc9a23a, roughness: .3, metalness: .9 }));
      handle.rotation.x = Math.PI / 2;
      handle.position.set(fx + 0.18, 1.4, b.position.z + side * 0.32);
      doorFrame.add(handle);
    }
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 3.2), new THREE.MeshStandardMaterial({ color: 0x8f887c, roughness: .9 }));
    step.position.set(fx + 0.75, 0.1, b.position.z);
    step.receiveShadow = true;
    doorFrame.add(step);
    for (const side of [-1.7, 1.7]) {
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xffd9a0, emissiveIntensity: 1.2 }));
      sconce.position.set(fx + 0.12, 2.9, b.position.z + side);
      doorFrame.add(sconce);
    }
    hotelGroup.add(doorFrame);

    idx++;
  }

  /* ================= PALMS ================= */
  const palms = [];
  const sandMatPit = new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: .97 });
  const pitGeo = new THREE.CylinderGeometry(1.25, 1.45, 0.1, 14);
  const addPalm = (x, z, s = 0.9 + Math.random() * 0.5) => {
    const p = createPalm(s);
    p.position.set(x + (Math.random() - .5), 0, z + (Math.random() - .5) * 2);
    p.rotation.y = Math.random() * Math.PI * 2;
    /* sandy planting pit at the base so trees don't sit on bare pavement */
    const pit = new THREE.Mesh(pitGeo, sandMatPit);
    pit.position.set(p.position.x, 0.26, p.position.z);
    pit.receiveShadow = true;
    group.add(pit);
    group.add(p);
    palms.push(p);
    addCollider(p.position.x, p.position.z, 0.45, 0.45);
  };
  for (let z = -Z_LEN / 2 + 8; z <= Z_LEN / 2 - 8; z += 17) {
    addPalm(-11.6, z);
    if (Math.random() < .85) addPalm(11.6, z + 8);
  }
  for (let i = 0; i < 16; i++) {
    addPalm(BEACH_X0 + 6 + Math.random() * 26, -Z_LEN / 2 + 15 + Math.random() * (Z_LEN - 30), 0.75 + Math.random() * 0.45);
  }

  /* ================= STREET LAMPS ================= */
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: .6, metalness: .6 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc477, emissiveIntensity: 3 });
  const glowTex = LOWGFX ? null : glowSprite('#ffca7a');
  const lampZs = [];
  for (let z = -Z_LEN / 2 + 12; z <= Z_LEN / 2 - 12; z += 30) {
    lampZs.push(z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.4, 8), lampMat);
    pole.position.set(10.4, 3.2, z);
    pole.castShadow = true;
    group.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), lampMat);
    arm.position.set(9.7, 6.3, z);
    group.add(arm);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), bulbMat);
    bulb.position.set(9, 6.2, z);
    group.add(bulb);
    if (glowTex) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: .5, depthWrite: false }));
      glow.scale.set(4.5, 4.5, 1);
      glow.position.copy(bulb.position);
      group.add(glow);
    }
    addCollider(10.4, z, 0.25, 0.25);
  }

  /* lamp light pool: a few real PointLights that hop to the lamps
     nearest the player, switched on as night falls */
  const lampLights = [];
  const NLIGHTS = LOWGFX ? 2 : 4;
  for (let i = 0; i < NLIGHTS; i++) {
    const pl = new THREE.PointLight(0xffc477, 0, 22, 1.8);
    pl.position.set(9, 5.9, 0);
    group.add(pl);
    lampLights.push(pl);
  }

  /* ================= PARKED CARS (static bodies) ================= */
  // bodies added later by car module; positions recorded here
  const parkingSpots = [];
  for (let z = -Z_LEN / 2 + 26; z <= Z_LEN / 2 - 26; z += 21) {
    parkingSpots.push(new THREE.Vector3(6.4, 0, z + Math.random() * 3));
  }

  /* ================= BEACH PROPS ================= */
  const umbrellaColors = ['#ff5f7e', '#5fd7ff', '#ffd14e', '#b06cff'];
  const umbrellaGeo = new THREE.ConeGeometry(2.2, 0.9, 10);
  for (let i = 0; i < 7; i++) {
    const c = umbrellaColors[i % umbrellaColors.length];
    const umb = new THREE.Mesh(umbrellaGeo, new THREE.MeshStandardMaterial({ color: c, roughness: .8, side: THREE.DoubleSide }));
    const x = BEACH_X0 + 14 + Math.random() * 24;
    const z = -Z_LEN / 2 + 20 + Math.random() * (Z_LEN - 40);
    umb.position.set(x, 2.1, z);
    umb.castShadow = true;
    group.add(umb);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4), lampMat);
    pole.position.set(x, 1.2, z);
    group.add(pole);
    const towel = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshStandardMaterial({ color: umbrellaColors[(i + 2) % 4], roughness: .95 }));
    towel.rotation.x = -Math.PI / 2;
    towel.rotation.z = Math.random() * Math.PI;
    towel.position.set(x + 1.5 + Math.random() * 2, 0.09, z + 1 + Math.random() * 2);
    towel.receiveShadow = true;
    group.add(towel);
  }

  /* ================= DISTANT SKYLINE (across the water) ================= */
  const skylineMat = new THREE.MeshStandardMaterial({ color: 0x3d3050, roughness: .9, emissive: 0x2a1f3d, emissiveIntensity: .5 });
  for (let i = 0; i < 26; i++) {
    const h = 30 + Math.random() * 90;
    const w = 18 + Math.random() * 30;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), skylineMat);
    b.position.set(330 + Math.random() * 160, h / 2 - 2, -380 + i * 30 + Math.random() * 12);
    group.add(b);
  }

  /* ================= NEON SHARD PICKUPS ================= */
  const pickups = new THREE.Group();
  const pkTex = pickupTexture();
  const pkGeo = new THREE.OctahedronGeometry(0.42);
  const pkMat = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x35d5ff, emissiveIntensity: 3, roughness: .2 });
  const pkPositions = [];
  for (let i = 0; i < 10; i++) {
    const onBeach = i % 3 === 2;
    const x = onBeach ? 24 + Math.random() * 20 : (i % 2 ? 12 : -12) + Math.random() * 2;
    const z = -Z_LEN / 2 + 24 + i * (Z_LEN - 48) / 9 + (Math.random() - .5) * 6;
    const m = new THREE.Mesh(pkGeo, pkMat);
    m.position.set(x, 1.3, z);
    if (!LOWGFX) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: pkTex, transparent: true, opacity: .8, depthWrite: false }));
      halo.scale.set(3, 3, 1);
      m.add(halo);
    }
    pickups.add(m);
    pkPositions.push(m.position.clone());
  }
  group.add(pickups);

  /* ================= EXPORT ================= */
  const night = { target: 0, t: 0 }; // 0 = dusk, 1 = night
  const DUSK = { sunI: 2.6, hemiI: 0.55, fog: new THREE.Color(0xe89bb0), env: 0.9, neon: 2.2, bulb: 3, bloomSky: 0.82 };
  const NIGHT = { sunI: 0.10, hemiI: 0.14, fog: new THREE.Color(0x0a1026), env: 0.22, neon: 4.5, bulb: 6 };

  return {
    group, water, sun, palms, pickups, pkPositions, parkingSpots,
    buildingRects, Z_LEN, night,
    update(t, dt, focus) {
      if (focus) {
        sun.position.set(focus.x + sunDir.x * 120, sunDir.y * 120 + 20, focus.z + sunDir.z * 120);
        sun.target.position.set(focus.x, 0, focus.z);
      }
      const wt = performance.now() * 0.0006;
      if (water.material.uniforms.time) water.material.uniforms.time.value = wt;

      // lamp pool follows the player down the strip
      if (focus) {
        const zs = lampZs.map(z => ({ z, d: Math.abs(z - focus.z) })).sort((a, b) => a.d - b.d);
        for (let i = 0; i < lampLights.length; i++) {
          lampLights[i].position.z = zs[i].z;
          lampLights[i].intensity = window.__lampOff ? 0 : night.t * 750;
        }
      }
      for (const p of pickups.children) {
        p.rotation.y += dt * 1.6;
        p.position.y = 1.3 + Math.sin(t * 2 + p.position.z) * 0.18;
      }

      // shoreline foam breathing
      foam.position.x = BEACH_X1 + 1.5 + Math.sin(t * 0.5) * 1.6;
      foamMat.opacity = 0.22 + 0.14 * (0.5 + 0.5 * Math.sin(t * 0.5 + Math.PI * 0.4));

      // ---- dusk <-> night blend ----
      if (night.t !== night.target) {
        const dir = Math.sign(night.target - night.t);
        night.t = THREE.MathUtils.clamp(night.t + dir * dt * 0.5, 0, 1);
        const k = night.t;
        sun.intensity = THREE.MathUtils.lerp(DUSK.sunI, NIGHT.sunI, k);
        hemi.intensity = THREE.MathUtils.lerp(DUSK.hemiI, NIGHT.hemiI, k);
        scene.fog.color.copy(DUSK.fog).lerp(NIGHT.fog, k);
        if (scene.environmentIntensity !== undefined) scene.environmentIntensity = THREE.MathUtils.lerp(DUSK.env, NIGHT.env, k);
        for (const m of neonMats) m.emissiveIntensity = THREE.MathUtils.lerp(DUSK.neon, NIGHT.neon, k);
        bulbMat.emissiveIntensity = THREE.MathUtils.lerp(DUSK.bulb, NIGHT.bulb, k);
        for (const m of streakMats) m.opacity = k * 0.5;
        for (const m of facadeMats) m.emissiveIntensity = THREE.MathUtils.lerp(0.22, 2.1, k);
        const su = sky.material.uniforms;
        su.rayleigh.value = THREE.MathUtils.lerp(2.6, 0.28, k);
        su.turbidity.value = THREE.MathUtils.lerp(9, 6, k);
        su.mieCoefficient.value = THREE.MathUtils.lerp(0.006, 0.003, k);
        if (scene.environment) scene.environmentIntensity = THREE.MathUtils.lerp(DUSK.env, NIGHT.env, k);
        window.__nightT = k;
      }
    },
  };
}
