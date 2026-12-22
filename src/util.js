import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
// Wygładzanie niezależne od liczby klatek.
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const backOut = (t) => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export function angleDamp(a, b, k, dt) {
  const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * (1 - Math.exp(-k * dt));
}

// Sprężyna: używana do ugięć, podskoków i wszystkiego, co ma „chlupnąć”.
export class Spring {
  constructor(v = 0, k = 180, c = 12) { this.v = v; this.t = v; this.d = 0; this.k = k; this.c = c; }
  kick(x) { this.d += x; }
  step(dt) {
    const n = dt > 0.02 ? 2 : 1, h = dt / n;
    for (let i = 0; i < n; i++) {
      this.d += (-(this.v - this.t) * this.k - this.d * this.c) * h;
      this.v += this.d * h;
    }
    return this.v;
  }
}

const UNITS = ['', ' tys.', ' mln', ' mld', ' bln', ' bld'];
export function fmt(n) {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString('pl-PL', { useGrouping: n >= 1000 });
  let i = 0;
  while (n >= 1000 && i < UNITS.length - 1) { n /= 1000; i++; }
  return n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0).replace('.', ',') + UNITS[i];
}

export const C = {
  ink: 0x3a2a26, cream: 0xfff1d6, green: 0x5f936d, greenDark: 0x2f4a3c,
  orange: 0xe47a38, yellow: 0xf7c561, rust: 0xb8512e, shoe: 0x8f3d2c, tan: 0xf2debb, wood: 0xd99a5a,
};

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
