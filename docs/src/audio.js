/* Fully synthesized audio: ocean waves, wind, engine. No assets needed. */
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineSub = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;

    // ---- shared noise buffer ----
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish
      data[i] = last * 3.2;
    }

    const loopNoise = () => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.start();
      return src;
    };

    // ---- ocean: low rumble with slow wave swells ----
    const ocean = loopNoise();
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass'; oceanFilter.frequency.value = 420; oceanFilter.Q.value = 0.4;
    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.16;
    ocean.connect(oceanFilter).connect(oceanGain).connect(ctx.destination);
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.09;
    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.07;
    swell.connect(swellGain).connect(oceanGain.gain);
    swell.start();

    // ---- wind: soft high band ----
    const wind = loopNoise();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 950; windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.028;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);

    // ---- engine: saw + sub, pitch follows speed ----
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square'; sub.frequency.value = 27;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 700;
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    osc.connect(engFilter); sub.connect(engFilter);
    engFilter.connect(engGain).connect(ctx.destination);
    osc.start(); sub.start();
    this.engineOsc = osc; this.engineSub = sub; this.engineGain = engGain;
  }

  update() {
    if (!this.ctx) return;
    const rpm = window.__carRpmNorm || 0;
    const driving = rpm > 0;
    const t = this.ctx.currentTime;
    const targetGain = driving ? 0.05 + rpm * 0.09 : 0;
    this.engineGain.gain.setTargetAtTime(targetGain, t, 0.12);
    if (driving) {
      const f = 48 + rpm * 180 + Math.sin(t * 9) * 3;
      this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
      this.engineSub.frequency.setTargetAtTime(f / 2, t, 0.06);
    }
  }

  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
    g.gain.setValueAtTime(0.14, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1800;
    for (const fr of [392, 494]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = fr;
      o.connect(f);
      o.start(t); o.stop(t + 0.52);
    }
    f.connect(g).connect(ctx.destination);
  }

  pickup() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1568, ctx.currentTime + 0.18);
    g.gain.setValueAtTime(0.18, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.42);
  }
}
