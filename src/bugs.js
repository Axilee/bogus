import * as THREE from 'three';
import { paint, merge, toonVC, inked } from './assets.js';
import { C, TAU, Spring } from './util.js';

const cache = new Map();
function geos(shell, boss) {
  const key = shell + '_' + boss; if (cache.has(key)) return cache.get(key);
  const S = (r, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h), p = [];
  const dark = new THREE.Color(shell).multiplyScalar(0.62).getHex();
  p.push(paint(S(0.42), shell, { s: [1, 0.78, 1.2], p: [0, 0.36, -0.08] }), paint(S(0.27), C.ink, { s: [1.1, 0.9, 0.9], p: [0, 0.32, 0.42] }), paint(new THREE.BoxGeometry(0.035, 0.03, 0.86), C.ink, { p: [0, 0.69, -0.1] }));
  for (const [x, z, r] of [[0.2, 0.1, 0.09], [-0.2, 0.1, 0.09], [0.24, -0.25, 0.08], [-0.24, -0.25, 0.08]]) p.push(paint(S(r, 10, 8), dark, { s: [1, 0.5, 1], p: [x, 0.6 - Math.abs(z) * 0.12, z] }));
  for (const s of [-1, 1]) {
    p.push(paint(S(0.13, 12, 10), 0xffffff, { p: [s * 0.14, 0.44, 0.6] }), paint(S(0.062, 10, 8), 0x1a1210, { p: [s * 0.125, 0.44, 0.71] }));
    p.push(paint(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 5), C.ink, { r: [0.7, 0, s * -0.35], p: [s * 0.12, 0.66, 0.6] }), paint(S(0.05, 8, 6), shell, { p: [s * 0.17, 0.78, 0.7] }));
    p.push(paint(new THREE.BoxGeometry(0.2, 0.05, 0.05), C.ink, { r: [0, 0, s * (boss ? 0.55 : 0.3)], p: [s * 0.14, 0.58, 0.68] }));
    if (boss) p.push(paint(new THREE.ConeGeometry(0.08, 0.34, 8), C.cream, { r: [1.0, 0, s * -0.4], p: [s * 0.13, 0.26, 0.78] }));
  }
  if (boss) for (let i = 0; i < 4; i++) p.push(paint(new THREE.ConeGeometry(0.09, 0.24, 6), C.cream, { p: [0, 0.78 - i * i * 0.02, 0.2 - i * 0.2] }));
  const leg = (set) => { const l = []; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) if ((i + (s > 0 ? 1 : 0)) % 2 === set) { const z = 0.22 - i * 0.26; l.push(paint(new THREE.CylinderGeometry(0.035, 0.03, 0.3, 6), C.ink, { r: [0, 0, s * 1.1], p: [s * 0.44, 0.3, z] }), paint(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 6), C.ink, { r: [0, 0, s * 0.25], p: [s * 0.59, 0.13, z] })); } return merge(l); };
  const out = { body: merge(p), a: leg(0), b: leg(1) }; cache.set(key, out); return out;
}

export function makeBug(shell, boss = false) {
  const g = new THREE.Group(), k = geos(shell, boss); const body = inked(k.body, toonVC, boss ? 0.018 : 0.035);
  const a = new THREE.Mesh(k.a, toonVC), b = new THREE.Mesh(k.b, toonVC); a.castShadow = b.castShadow = true; g.add(body, a, b);
  return { g, body, a, b, sq: new Spring(1, 300, 11), shell };
}
export function animBug(v, t, sp) { const w = Math.sin(t * sp); v.a.rotation.y = w * 0.28; v.b.rotation.y = -w * 0.28; v.body.position.y = Math.abs(w) * 0.04; v.body.rotation.z = w * 0.05; }

export function makeButton() {
  const g = new THREE.Group();
  const p = [paint(new THREE.CylinderGeometry(1.7, 1.85, 0.55, 32), C.tan, { p: [0, 0.27, 0] }), paint(new THREE.CylinderGeometry(1.3, 1.3, 0.2, 32), C.ink, { p: [0, 0.6, 0] })];
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; p.push(paint(new THREE.BoxGeometry(0.4, 0.36, 0.06), i % 2 ? C.ink : C.yellow, { r: [0, -a + Math.PI / 2, 0], p: [Math.cos(a) * 1.78, 0.27, Math.sin(a) * 1.78] })); }
  g.add(inked(merge(p), toonVC, 0.05));
  const cap = inked(merge([paint(new THREE.CylinderGeometry(1.1, 1.15, 0.5, 32), 0xd8392b, {}), paint(new THREE.SphereGeometry(1.1, 32, 12, 0, TAU, 0, Math.PI / 2), 0xe84a35, { s: [1, 0.35, 1], p: [0, 0.25, 0] })]), toonVC, 0.05); cap.position.y = 0.85; g.add(cap);
  return { g, cap };
}
