import * as THREE from 'three';

/* Minimap: pre-render the strip once, blit a viewport around the player each frame. */
export class HUD {
  constructor(world) {
    this.world = world;
    this.health = 1;
    this.driving = false;
    this.speedKmh = 0;

    this.$ = (id) => document.getElementById(id);
    this.mapCtx = this.$('minimap-canvas').getContext('2d');
    this.staticMap = document.createElement('canvas');
    this.renderStaticMap();
  }

  renderStaticMap() {
    const c = this.staticMap;
    c.width = 512; c.height = 1024;
    const g = c.getContext('2d');
    const W = this.world.Z_LEN; // 240
    // map covers x in [-90, 110], z in [-130, 130] -> 200 x 260 world meters
    this.mapX0 = -90; this.mapZ0 = -130; this.mapSpan = 220; // x span; scale = 512/220
    this.scale = 512 / this.mapSpan;
    const S = this.scale;
    const X = (x) => (x - this.mapX0) * S;
    const Z = (z) => (z - this.mapZ0) * S;

    g.fillStyle = '#1c1430';
    g.fillRect(0, 0, 512, 1024);
    // city side
    g.fillStyle = '#241b3a';
    g.fillRect(0, 0, X(15), 1024);
    // beach
    g.fillStyle = '#8a7a54';
    g.fillRect(X(15), 0, X(62) - X(15), 1024);
    // ocean
    g.fillStyle = '#0f3d52';
    g.fillRect(X(62), 0, 512 - X(62), 1024);
    // road
    g.fillStyle = '#40404a';
    g.fillRect(X(-9), Z(-120), (18) * S, 240 * S);
    g.strokeStyle = '#c9a23a';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(X(-1), Z(-120)); g.lineTo(X(-1), Z(120)); g.stroke();
    // sidewalks
    g.fillStyle = '#565064';
    g.fillRect(X(-16), Z(-120), 7 * S, 240 * S);
    g.fillRect(X(9), Z(-120), 7 * S, 240 * S);
    // buildings
    g.fillStyle = '#6e4a7e';
    for (const b of this.world.buildingRects) {
      g.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), b.w * S, b.d * S);
    }
  }

  setDriving(on, kmh) {
    this.driving = on;
    this.speedKmh = kmh;
    this.$('speedo').classList.toggle('on', on);
  }

  toast(text, ms = 2200) {
    const el = this.$('toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => el.classList.remove('on'), ms);
  }

  prompt(text) {
    const el = this.$('prompt');
    if (text) { el.innerHTML = text; el.classList.add('on'); }
    else el.classList.remove('on');
  }

  setPickups(n, total) {
    this.$('pickup-count').textContent = n;
    if (n === total) this.toast('ALL NEON SHARDS COLLECTED — YOU OWN THE STRIP');
    else if (n > 0) this.toast(`NEON SHARD ${n} / ${total}`);
  }

  setHealth(h) {
    this.health = h;
    this.$('healthbar').firstElementChild.style.width = `${Math.round(h * 100)}%`;
  }

  drawMap(playerPos, playerHeading, driving, cars) {
    const g = this.mapCtx;
    const view = 150; // world meters visible
    const px = playerPos.x, pz = playerPos.z;
    const S = this.scale;
    // source rect in static map pixels
    const sx = (px - this.mapX0 - view / 2) * S;
    const sy = (pz - this.mapZ0 - view / 2) * S;
    const sw = view * S;
    g.clearRect(0, 0, 380, 380);
    g.save();
    g.beginPath();
    g.arc(190, 190, 188, 0, Math.PI * 2);
    g.clip();
    g.imageSmoothingEnabled = true;
    g.drawImage(this.staticMap, sx, sy, sw, sw, 0, 0, 380, 380);
    const toMap = (x, z) => [((x - (px - view / 2)) / view) * 380, ((z - (pz - view / 2)) / view) * 380];

    // traffic + parked + hero car
    g.fillStyle = '#ffb14e';
    for (const c of cars) {
      const [mx, my] = toMap(c.position.x, c.position.z);
      g.fillRect(mx - 3, my - 3, 6, 6);
    }
    // pickups
    g.fillStyle = '#7df9ff';
    for (const p of this.world.pickups.children) {
      const [mx, my] = toMap(p.position.x, p.position.z);
      g.beginPath(); g.arc(mx, my, 4, 0, Math.PI * 2); g.fill();
    }
    // player arrow
    const [mx, my] = toMap(px, pz);
    g.save();
    g.translate(mx, my);
    g.rotate(-playerHeading + Math.PI);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ff5fa8';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath();
    g.fill(); g.stroke();
    g.restore();
    g.restore();
  }

  update(playerPos, playerHeading, cars) {
    this.drawMap(playerPos, playerHeading, this.driving, cars);
    if (this.driving) {
      this.$('speedo').querySelector('.num').textContent = Math.round(this.speedKmh);
    }
  }
}
