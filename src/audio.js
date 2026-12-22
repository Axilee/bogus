import { clamp, pick, rand } from './util.js';

const FILES = {
  punch: 5, slam: 3, squish: 3, wood: 4, metal: 4, glass: 3, rock: 3, spring: 3, splash: 2, thud: 3,
  clang: 0, gong: 0, bell: 0, boom: 0, thunder: 0, ui_click: 0, ui_buy: 0, ui_no: 0, ui_open: 0,
};
// Pentatonika: dowolna kolejność trafień brzmi melodyjnie.
const PENTA = [0, 2, 4, 7, 9];
const semi = (n) => Math.pow(2, n / 12);
const note = (i) => PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);

export class Audio {
  constructor() {
    this.raw = {}; this.buf = {}; this.ctx = null; this.last = {}; this.voices = 0;
    this.muted = false; this.musicOn = true; this.heat = 0; this.stage = 0; this.cardStep = 0; this.cardT = 0;
    for (const [k, n] of Object.entries(FILES)) {
      const names = n ? Array.from({ length: n }, (_, i) => k + (i + 1)) : [k];
      for (const nm of names) this.raw[nm] = fetch(`./sfx/${nm}.ogg`).then((r) => r.arrayBuffer()).catch(() => null);
    }
  }

  async start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12;
    this.sfx = c.createGain(); this.sfx.gain.value = 0.85;
    this.mus = c.createGain(); this.mus.gain.value = 0;
    this.duck = c.createGain();
    // Krótki pogłos wygenerowany w kodzie skleja próbki w jedną przestrzeń.
    const len = c.sampleRate * 1.1, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const rev = c.createConvolver(); rev.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.16;
    this.sfx.connect(lim); this.sfx.connect(rev); rev.connect(wet); wet.connect(lim);
    this.mus.connect(this.duck); this.duck.connect(lim); lim.connect(this.master); this.master.connect(c.destination);
    const nb = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.1; this.step = 0;
    this.mus.gain.linearRampToValueAtTime(this.musicOn ? 0.3 : 0, c.currentTime + 2);
    await Promise.all(Object.entries(this.raw).map(async ([k, p]) => {
      const ab = await p; if (ab) try { this.buf[k] = await c.decodeAudioData(ab); } catch { /* bez tej próbki */ }
    }));
  }

  setMuted(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
  setMusic(on) { this.musicOn = on; if (this.ctx) this.mus.gain.setTargetAtTime(on ? 0.3 : 0, this.ctx.currentTime, 0.2); }

  // Próbka: losowy wariant (bez powtórzenia), losowa wysokość, panorama z pozycji na ekranie.
  play(kind, { vol = 1, rate = 1, pan = 0, jitter = 0.08, delay = 0, gap = 0.03 } = {}) {
    const c = this.ctx; if (!c || this.voices > 40) return;
    const now = c.currentTime;
    if (this.last[kind + 't'] && now - this.last[kind + 't'] < gap) return;
    this.last[kind + 't'] = now;
    let nm = kind; const n = FILES[kind];
    if (n) { let i; do i = 1 + ((Math.random() * n) | 0); while (n > 1 && i === this.last[kind]); this.last[kind] = i; nm = kind + i; }
    const b = this.buf[nm]; if (!b) return;
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * rand(1 - jitter, 1 + jitter);
    const g = c.createGain(); g.gain.value = vol;
    const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.7, 0.7);
    s.connect(g); g.connect(p); p.connect(this.sfx);
    this.voices++; s.onended = () => { this.voices--; };
    s.start(now + delay);
  }

  tone({ f = 440, to = f, type = 'sine', t = 0.15, vol = 0.3, delay = 0, a = 0.002, pan = 0, bus = this.sfx }) {
    const c = this.ctx; if (!c) return;
    const now = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(f, now); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + t);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + a); g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    p.pan.value = clamp(pan, -0.7, 0.7);
    o.connect(g); g.connect(p); p.connect(bus); o.start(now); o.stop(now + t + 0.02);
  }

  hiss({ f = 2000, to = f, q = 1, t = 0.12, vol = 0.2, type = 'bandpass', delay = 0, bus = this.sfx, a = 0.002 }) {
    const c = this.ctx; if (!c) return;
    const now = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, now); if (to !== f) fl.frequency.exponentialRampToValueAtTime(Math.max(30, to), now + t);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + a); g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    s.connect(fl); fl.connect(g); g.connect(bus); s.start(now, Math.random() * 0.5); s.stop(now + t + 0.02);
  }

  // ——— Gotowe zdarzenia ———
  swing(pan) { this.hiss({ f: 700, to: 2600, t: 0.07, vol: 0.13, q: 0.8 }); this.tone({ f: 320, to: 620, t: 0.05, vol: 0.07, type: 'triangle', pan }); }

  // Uderzenie = „klik” (noise) + basowy kop (sinus) + próbka ciosu. Im większa siła, tym niżej i dłużej.
  impact(power, combo, pan, hitSomething) {
    const p = clamp(power, 0, 3);
    this.hiss({ f: 4200, t: 0.025, vol: 0.22, type: 'highpass' });
    this.tone({ f: 165 - p * 18, to: 38, t: 0.16 + p * 0.12, vol: 0.55 + p * 0.1 });
    this.play(p > 1.4 ? 'slam' : 'punch', { vol: 0.62 + p * 0.1, rate: 1.05 - p * 0.13, pan });
    if (p > 1.8) this.play('boom', { vol: 0.75, rate: 1.1, gap: 0.12 });
    if (hitSomething) this.tone({ f: 330 * semi(note(Math.min(combo, 60) * 0.34 | 0)), t: 0.16, vol: 0.13, type: 'triangle', pan });
  }
  break(mat, pan, big = 0) {
    this.play(mat, { vol: 0.7, pan, rate: 1.08 - big * 0.12 });
    if (big > 0.6) this.play('rock', { vol: 0.6, rate: 0.8, pan });
  }
  squish(pan, size = 1) { this.play('squish', { vol: 0.6, pan, rate: 1.25 / Math.sqrt(size), jitter: 0.18 }); this.tone({ f: 520 / size, to: 130 / size, t: 0.1, vol: 0.16, type: 'square', pan }); }
  // Karty wpadające seriami grają coraz wyższą gamę.
  card() {
    const c = this.ctx; if (!c) return; const now = c.currentTime;
    if (now - this.cardT > 0.7) this.cardStep = 0;
    if (now - this.cardT < 0.028) return;
    this.cardT = now; const i = this.cardStep++; const f = 587 * semi(note(i % 15));
    this.tone({ f, t: 0.11, vol: 0.075, type: 'square' }); this.tone({ f: f * 2, t: 0.16, vol: 0.06 });
  }
  zap() { this.hiss({ f: 6500, to: 1200, t: 0.13, vol: 0.2, q: 2.5 }); this.tone({ f: 1500, to: 180, t: 0.12, vol: 0.09, type: 'sawtooth' }); }
  crit() { [0, 4, 7, 12].forEach((s, i) => this.tone({ f: 880 * semi(s), t: 0.22, vol: 0.1, type: 'triangle', delay: i * 0.028 })); this.play('bell', { vol: 0.25, rate: 1.4 }); }
  buy(lv) { this.play('ui_buy', { vol: 0.4 }); [0, 4, 7, 12, 16].forEach((s, i) => this.tone({ f: 392 * semi(s + (lv % 6)), t: 0.2, vol: 0.12, type: 'square', delay: i * 0.045 })); }
  no() { this.play('ui_no', { vol: 0.35 }); }
  milestone(i) { [0, 7, 12].forEach((s, k) => this.tone({ f: 330 * semi(s + i * 2), t: 0.3, vol: 0.12, type: 'sawtooth', delay: k * 0.05 })); }
  fanfare() {
    [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.52], [12, 0.64], [16, 0.64], [19, 0.64]].forEach(([s, d]) => {
      this.tone({ f: 392 * semi(s), t: d > 0.6 ? 1.1 : 0.22, vol: 0.13, type: 'square', delay: d }); this.tone({ f: 196 * semi(s), t: d > 0.6 ? 1.1 : 0.22, vol: 0.14, type: 'triangle', delay: d });
    });
    this.play('gong', { vol: 0.35, delay: 0.64 });
  }
  powerUp() { this.tone({ f: 60, to: 900, t: 1.1, vol: 0.16, type: 'sawtooth' }); this.hiss({ f: 200, to: 5000, t: 1.1, vol: 0.1, a: 0.6 }); }
  slurp() { this.hiss({ f: 700, to: 2600, t: 0.4, vol: 0.2, q: 5, a: 0.1 }); this.tone({ f: 200, to: 1300, t: 0.5, vol: 0.14, type: 'sawtooth', delay: 0.25 }); }
  talk() { for (let i = 0; i < 4; i++) this.tone({ f: rand(170, 290), to: rand(150, 260), t: 0.07, vol: 0.055, type: 'square', delay: i * 0.085 }); }

  // Buczenie ładowania: ciągły dźwięk, który rośnie razem z pięścią.
  charge(x) {
    const c = this.ctx; if (!c) return;
    if (x <= 0) { if (this.ch) { this.ch.g.gain.setTargetAtTime(0, c.currentTime, 0.02); const o = this.ch; setTimeout(() => { o.o.stop(); o.o2.stop(); }, 150); this.ch = null; } return; }
    if (!this.ch) {
      const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth'; o2.type = 'square'; g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 6;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfx); o.start(); o2.start(); this.ch = { o, o2, g, f };
    }
    const t = c.currentTime, f = 55 + x * 165;
    this.ch.o.frequency.setTargetAtTime(f, t, 0.02); this.ch.o2.frequency.setTargetAtTime(f * 1.505, t, 0.02);
    this.ch.f.frequency.setTargetAtTime(250 + x * x * 2600, t, 0.02); this.ch.g.gain.setTargetAtTime(0.03 + x * 0.09, t, 0.03);
  }

  // Muzyka: pętla funkowa, której kolejne warstwy wchodzą z rosnącym kombem.
  update(dt, heat) {
    this.heat += (heat - this.heat) * Math.min(1, dt * (heat > this.heat ? 3 : 0.6));
    const c = this.ctx; if (!c || !this.musicOn) { if (c) this.next = c.currentTime + 0.05; return; }
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    const s16 = 60 / (104 + this.stage * 5) / 4;
    while (this.next < c.currentTime + 0.12) { this.tick16(this.step++, this.next - c.currentTime, s16); this.next += s16; }
  }
  tick16(n, d, s16) {
    const bar = (n >> 4) % 4, i = n % 16, h = this.heat, bus = this.mus, dl = d + (i % 2 ? s16 * 0.16 : 0);
    const root = [0, -4, 3, -2][bar] + 45;
    const hz = (m) => 440 * semi(m - 69);
    const bass = [0, null, null, 12, null, 0, null, null, 0, null, 10, null, 12, null, 7, null][i];
    if (bass !== null) this.tone({ f: hz(root - 12 + bass), t: s16 * 1.7, vol: 0.5, type: 'triangle', delay: dl, bus });
    if (i % 8 === 0 || (h > 0.5 && i === 10)) { this.tone({ f: 130, to: 42, t: 0.16, vol: 0.85, delay: dl, bus }); }
    if (i % 8 === 4) this.hiss({ f: 1900, t: 0.11, vol: 0.34, q: 0.7, delay: dl, bus });
    if (h > 0.12 ? i % 2 === 0 : i % 4 === 2) this.hiss({ f: 8500, t: i % 4 === 2 ? 0.05 : 0.025, vol: 0.13, type: 'highpass', delay: dl, bus });
    if (i === 3 || i === 6 || i === 11) for (const s of [12, 15, 19, 22]) this.tone({ f: hz(root + s), t: 0.13, vol: 0.075, type: 'sawtooth', delay: dl, bus });
    if (h > 0.3 && i % 2 === 0) { const a = [0, 3, 7, 10, 12, 10, 7, 3][i / 2]; this.tone({ f: hz(root + 24 + a), t: 0.12, vol: 0.12 * h, type: 'square', delay: dl, bus }); }
    if (h > 0.7 && i % 4 === 0) { const a = pick([12, 15, 19, 22]); this.tone({ f: hz(root + 24 + a), t: 0.3, vol: 0.12, type: 'sawtooth', delay: dl, bus }); }
  }
  // Muzyka na moment przycicha pod mocnym ciosem.
  dip(x = 0.35) { const c = this.ctx; if (!c) return; const g = this.duck.gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(x, c.currentTime, 0.01); g.setTargetAtTime(1, c.currentTime + 0.1, 0.18); }
}
