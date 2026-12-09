import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d') };
}

function finish(c, repeatX = 1, repeatY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noise(g, w, h, n, alpha, dark = true) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() * 255 | 0;
    g.fillStyle = dark ? `rgba(0,0,0,${Math.random() * alpha})` : `rgba(255,255,255,${Math.random() * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

/* ---------------- asphalt road, lanes baked in ---------------- */
export function asphaltTexture() {
  const { c, g } = canvas(512, 1024);
  g.fillStyle = '#3a3a3e';
  g.fillRect(0, 0, 512, 1024);
  noise(g, 512, 1024, 9000, .16, true);
  noise(g, 512, 1024, 4000, .05, false);
  // center double yellow
  g.fillStyle = '#c9a23a';
  g.fillRect(250, 0, 5, 1024);
  g.fillRect(262, 0, 5, 1024);
  // lane dashes
  g.fillStyle = '#d8d8d2';
  for (let y = 0; y < 1024; y += 128) {
    g.fillRect(128, y, 6, 72);
    g.fillRect(378, y, 6, 72);
  }
  // worn tyre tracks
  const grd = g.createLinearGradient(0, 0, 512, 0);
  grd.addColorStop(.18, 'rgba(20,20,20,0)');
  grd.addColorStop(.24, 'rgba(18,18,20,.28)');
  grd.addColorStop(.30, 'rgba(20,20,20,0)');
  grd.addColorStop(.70, 'rgba(20,20,20,0)');
  grd.addColorStop(.76, 'rgba(18,18,20,.28)');
  grd.addColorStop(.82, 'rgba(20,20,20,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 1024);
  // solid white edge lines, worn
  g.fillStyle = 'rgba(216,216,210,.75)';
  g.fillRect(26, 0, 7, 1024);
  g.fillRect(479, 0, 7, 1024);
  // repair patches (darker fresh asphalt, rough edges)
  for (let i = 0; i < 6; i++) {
    const px = 30 + Math.random() * 440, py = Math.random() * 950;
    const pw = 50 + Math.random() * 90, ph = 60 + Math.random() * 130;
    g.fillStyle = `rgba(22,22,26,${.25 + Math.random() * .2})`;
    g.beginPath();
    g.ellipse(px, py, pw / 2, ph / 2, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // oil drips
  for (let i = 0; i < 9; i++) {
    const px = 60 + Math.random() * 390, py = Math.random() * 1000;
    const r = 8 + Math.random() * 22;
    const og = g.createRadialGradient(px, py, 1, px, py, r);
    og.addColorStop(0, 'rgba(10,10,14,.5)');
    og.addColorStop(1, 'rgba(10,10,14,0)');
    g.fillStyle = og;
    g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
  }
  // hairline cracks
  g.strokeStyle = 'rgba(12,12,16,.55)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 10; i++) {
    let x = 30 + Math.random() * 450, y = Math.random() * 1024;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (Math.random() - .5) * 46; y += 18 + Math.random() * 34;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return finish(c, 1, 14);
}

export function crosswalkTexture() {
  const { c, g } = canvas(256, 256);
  g.fillStyle = '#3a3a3e';
  g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 2200, .15, true);
  g.fillStyle = '#e4e4dc';
  for (let x = 16; x < 256; x += 48) g.fillRect(x, 24, 26, 208);
  noise(g, 256, 256, 1200, .22, true);
  return finish(c);
}

/* ---------------- concrete sidewalk ---------------- */
export function sidewalkTexture() {
  const { c, g } = canvas(256, 256);
  g.fillStyle = '#9d968c';
  g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 5200, .12, true);
  noise(g, 256, 256, 2200, .07, false);
  g.strokeStyle = 'rgba(60,58,55,.6)';
  g.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  return finish(c, 30, 2);
}

/* ---------------- beach sand ---------------- */
export function sandTexture() {
  const { c, g } = canvas(512, 512);
  g.fillStyle = '#d9c49a';
  g.fillRect(0, 0, 512, 512);
  noise(g, 512, 512, 16000, .08, true);
  noise(g, 512, 512, 8000, .07, false);
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(120,100,70,${.04 + Math.random() * .05})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    const y = Math.random() * 512;
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + 20 - Math.random() * 40, 340, y + 20 - Math.random() * 40, 512, y);
    g.stroke();
  }
  return finish(c, 8, 8);
}

/* ---------------- palm bark ---------------- */
export function barkTexture() {
  const { c, g } = canvas(128, 256);
  g.fillStyle = '#7a6047';
  g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 14) {
    g.fillStyle = `rgba(40,28,18,${.5 + Math.random() * .3})`;
    g.beginPath();
    g.ellipse(64, y, 60 + Math.random() * 6, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = `rgba(160,130,95,${.14 + Math.random() * .12})`;
    g.fillRect(0, y + 7, 128, 4);
  }
  noise(g, 128, 256, 1400, .14, true);
  return finish(c, 2, 4);
}

/* ---------------- art-deco hotel facades ----------------
   palette of pastel deco colors, random lit windows, neon trim strips */
const DECO = [
  ['#f4d9e0', '#e8a7bd'], // rose
  ['#dff0ee', '#9fd8cf'], // mint
  ['#fdeecd', '#f2c86e'], // cream gold
  ['#dfe6f5', '#a3b6ea'], // powder blue
  ['#f5e3f0', '#d9a3d6'], // orchid
  ['#fde4d6', '#f5a985'], // peach
];

export function facadeTexture(floors, seed = 0) {
  const [wall, accent] = DECO[seed % DECO.length];
  const W = 512, FH = 96;
  const H = floors * FH + 64;
  const { c, g } = canvas(W, H);
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H);
  // vertical deco fluting
  for (let x = 8; x < W; x += 32) {
    g.fillStyle = 'rgba(255,255,255,.20)';
    g.fillRect(x, 0, 7, H);
    g.fillStyle = 'rgba(120,80,90,.08)';
    g.fillRect(x + 11, 0, 4, H);
  }
  // ground floor: lobby glass + doors
  g.fillStyle = '#2b2633';
  g.fillRect(0, H - 96, W, 96);
  g.fillStyle = 'rgba(255,190,230,.16)';
  for (let x = 24; x < W - 60; x += 90) g.fillRect(x, H - 84, 66, 84);
  g.fillStyle = accent;
  g.fillRect(0, H - 96, W, 6);
  g.fillRect(0, H - 10, W, 10);
  // windows per floor
  for (let f = 0; f < floors; f++) {
    const y = H - 96 - (f + 1) * FH;
    g.fillStyle = accent;
    g.fillRect(0, y + FH - 8, W, 4);
    for (let x = 22; x < W - 80; x += 84) {
      const lit = Math.random() < .38;
      g.fillStyle = lit ? `rgba(255,208,140,${.75 + Math.random() * .25})` : '#232a38';
      g.fillRect(x, y + 16, 56, 58);
      if (lit) {
        g.fillStyle = 'rgba(0,0,0,.25)';
        g.fillRect(x, y + 16, 56, 8);
      }
      // balcony rail hint
      g.strokeStyle = 'rgba(255,255,255,.5)';
      g.lineWidth = 2;
      g.strokeRect(x - 3, y + 42, 62, 34);
    }
  }
  noise(g, W, H, 2600, .05, true);
  return finish(c);
}

/* windows-only variant for use as an emissiveMap: black walls, warm lit windows */
export function facadeWindowsTexture(floors, seed = 0) {
  const [wall, accent] = DECO[seed % DECO.length];
  const W = 512, FH = 96;
  const H = floors * FH + 64;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#000000';
  g.fillRect(0, 0, W, H);
  for (let f = 0; f < floors; f++) {
    const y = H - 96 - (f + 1) * FH;
    for (let x = 22; x < W - 80; x += 84) {
      const lit = Math.random() < .38;
      g.fillStyle = lit ? `rgba(255,208,140,${.75 + Math.random() * .25})` : 'rgba(20,26,38,0.9)';
      g.fillRect(x, y + 16, 56, 58);
    }
  }
  return finish(c);
}

export function neonSignTexture(text, color = '#ff5fa8') {
  const { c, g } = canvas(512, 128);
  g.fillStyle = '#140b1c';
  g.fillRect(0, 0, 512, 128);
  g.font = 'italic 900 74px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 26;
  g.fillStyle = color;
  for (let i = 0; i < 3; i++) g.fillText(text, 256, 66);
  g.shadowBlur = 8;
  g.fillStyle = '#ffffff';
  g.fillText(text, 256, 66);
  g.shadowBlur = 0;
  // tube frame
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.shadowBlur = 14;
  g.shadowColor = color;
  g.strokeRect(10, 10, 492, 108);
  return finish(c);
}

export function glowSprite(color = '#ffb7e0', size = 128) {
  const { c, g } = canvas(size, size);
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, color);
  grd.addColorStop(.25, color + '88');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function pickupTexture() {
  const { c, g } = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, '#ffffff');
  grd.addColorStop(.3, '#7df9ff');
  grd.addColorStop(.65, '#2bb3ff66');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
