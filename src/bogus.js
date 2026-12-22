import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { paint, merge, toonVC, toon, inked, inkMat } from './assets.js';
import { reel } from './world.js';
import { rand, clamp, lerp, damp, angleDamp, Spring, C, V, easeOut, TAU, pick } from './util.js';

const _a = V(), _b = V(), _c = V(), _d = V(), _n = V(), _t = V(), _u = V(), UP = V(0, 1, 0);
const rb = (w, h, d, r = 0.1, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);

export function fistGeo() {
  // Pięść patrzy w +Z: kula, cztery kłykcie i kciuk.
  const p = [paint(new THREE.SphereGeometry(0.5, 20, 14), C.yellow, { s: [1, 0.9, 0.95] })];
  for (let i = 0; i < 4; i++) p.push(paint(new THREE.SphereGeometry(0.19, 12, 8), 0xffd37a, { p: [-0.33 + i * 0.22, 0.12 - Math.abs(i - 1.5) * 0.03, 0.4] }));
  p.push(paint(new THREE.SphereGeometry(0.18, 12, 8), 0xffd37a, { s: [1.7, 0.85, 1], p: [0.1, -0.24, 0.42] }), paint(new THREE.CylinderGeometry(0.33, 0.3, 0.2, 18), C.cream, { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.5] }));
  return merge(p);
}

// Gumowa ręka: rurka po krzywej Béziera, przeliczana co klatkę.
class Tube {
  constructor(parent, r = 0.13, seg = 18) {
    this.seg = seg; this.r = r; const R = 8; this.R = R; const idx = [];
    for (let i = 0; i < seg; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    this.geo = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array((seg + 1) * (R + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage); this.nor = new THREE.BufferAttribute(new Float32Array((seg + 1) * (R + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.pos); this.geo.setAttribute('normal', this.nor); this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, Tube.mat ||= toon({ color: 0x4a3630 })); this.mesh.castShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  set(p0, p1, p2, wob = 0, t = 0, thick = 1) {
    const P = this.pos.array, N = this.nor.array; let k = 0;
    for (let i = 0; i <= this.seg; i++) {
      const s = i / this.seg, m = 1 - s;
      _a.set(0, 0, 0).addScaledVector(p0, m * m).addScaledVector(p1, 2 * m * s).addScaledVector(p2, s * s);
      _t.set(0, 0, 0).addScaledVector(p0, -2 * m).addScaledVector(p1, 2 * (m - s)).addScaledVector(p2, 2 * s).normalize();
      _n.crossVectors(_t, UP); if (_n.lengthSq() < 1e-4) _n.set(1, 0, 0); _n.normalize(); _u.crossVectors(_n, _t);
      if (wob) _a.addScaledVector(_n, Math.sin(s * 11 - t * 45) * wob * Math.sin(s * Math.PI)).addScaledVector(_u, Math.cos(s * 9 - t * 40) * wob * 0.7 * Math.sin(s * Math.PI));
      const r = this.r * thick * (1 + 0.25 * Math.sin(s * Math.PI) * (thick > 1 ? 1 : 0));
      for (let j = 0; j <= this.R; j++) { const a = j / this.R * TAU, c = Math.cos(a), d = Math.sin(a); const x = _n.x * c + _u.x * d, y = _n.y * c + _u.y * d, z = _n.z * c + _u.z * d; P[k] = _a.x + x * r; P[k + 1] = _a.y + y * r; P[k + 2] = _a.z + z * r; N[k] = x; N[k + 1] = y; N[k + 2] = z; k += 3; }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

const REACH = 0.05, HOLD = 0.045, BACK = 0.2;

export class Bogus {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); this.root.scale.setScalar(1.18); scene.add(this.root);
    this.body = new THREE.Group(); this.root.add(this.body);
    this.x = 0; this.z = 1.2; this.yaw = 0; this.goal = V(0, 0, 1.2); this.walk = 0; this.speed = 0; this.t = 0;
    this.sq = new Spring(1, 260, 11); this.lx = new Spring(0, 150, 9); this.lz = new Spring(0, 150, 9); this.hop = new Spring(0, 200, 14); this.pulse = new Spring(1, 380, 16);
    this.mood = 'ok'; this.moodT = 0; this.blink = 1; this.nextBlink = 1; this.look = V(0, 0, 9); this.reelV = 1; this.sip = 0; this.turbo = 0; this.dance = 0; this.dizzy = 0;
    this.build(); this.arms = []; this.side = 0;
    const fg = fistGeo();
    for (let i = 0; i < 8; i++) { const f = inked(fg, toonVC, 0.045); f.visible = false; scene.add(f); const tube = new Tube(scene); tube.mesh.visible = false; this.arms.push({ f, tube, busy: false, t: 0, target: V(), side: 0, pos: V(), sq: 1 }); }
    // Ręce w spoczynku: lewa wolna, prawa z kawą.
    this.rest = [0, 1].map((i) => { const tube = new Tube(scene); const h = inked(new THREE.SphereGeometry(0.27, 18, 12), toon({ color: C.yellow }), 0.045); scene.add(h); return { tube, h, p: V(i ? 2 : -2, 2, 1.2), v: V() }; });
    this.mug = this.buildMug(); scene.add(this.mug);
    this.charge = null;
  }

  build() {
    const G = C.green, p = [];
    p.push(paint(rb(2.1, 3.0, 1.25, 0.2, 4), G, { p: [0, 2.2, 0] }), paint(rb(1.8, 0.72, 0.12, 0.05), C.greenDark, { p: [0, 3.2, 0.62] }));
    // muszka
    for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(0, 0.05); sh.lineTo(s * 0.34, 0.17); sh.lineTo(s * 0.34, -0.17); sh.lineTo(0, -0.05); p.push(paint(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 }), C.orange, { p: [0, 1.67, 0.66] })); }
    p.push(paint(new THREE.SphereGeometry(0.1, 14, 10), C.yellow, { p: [0, 1.67, 0.79] }));
    // karta dziurkowana, lampki, kreska
    p.push(paint(rb(0.98, 0.46, 0.08, 0.04), C.tan, { p: [-0.36, 1.12, 0.64] }), paint(rb(0.42, 0.05, 0.05, 0.02), C.ink, { p: [0.62, 0.95, 0.64] }));
    for (const [x, y] of [[-0.3, 0.09], [-0.17, -0.09], [-0.04, 0.09], [0.08, 0.09], [0.21, -0.09], [0.35, 0.09]]) p.push(paint(new THREE.BoxGeometry(0.045, 0.12, 0.03), C.ink, { p: [-0.36 + x, 1.12 + y, 0.69] }));
    this.shell = inked(merge(p), toonVC, 0.055); this.body.add(this.shell);
    this.lamps = [0, 1].map((i) => { const l = inked(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshBasicMaterial({ color: i ? C.yellow : C.orange }), 0.035); l.position.set(0.5 + i * 0.25, 1.2, 0.63); this.body.add(l); return l; });
    this.reels = [-1, 1].map((s) => { const r = reel(0.27); r.position.set(s * 0.45, 3.2, 0.72); this.body.add(r); return r; });
    // twarz
    this.face = inked(rb(1.8, 1.02, 0.14, 0.12, 4), new THREE.MeshBasicMaterial({ color: 0xfff1d6 }), 0.05); this.face.position.set(0, 2.28, 0.62); this.body.add(this.face);
    const fz = 0.09; const ink = new THREE.MeshBasicMaterial({ color: C.ink });
    this.eyes = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.position.set(s * 0.36, 0.13, fz); this.face.add(g);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.23, 28), new THREE.MeshBasicMaterial({ color: 0xffffff })); lens.position.z = 0.005; g.add(lens);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.034, 10, 32), ink); rim.position.z = 0.03; g.add(rim);
      const pup = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), ink); pup.scale.set(0.8, 1.15, 0.35); pup.position.z = 0.03; g.add(pup);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); gl.position.set(0.03, 0.045, 0.045); g.add(gl);
      const happy = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), ink); happy.position.set(0, -0.04, 0.04); happy.visible = false; g.add(happy);
      const br = new THREE.Mesh(rb(0.32, 0.055, 0.06, 0.02), ink); br.position.set(s * 0.02, 0.33, 0.06); g.add(br);
      return { g, pup, gl, br, s, happy };
    });
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 14, Math.PI), ink); bridge.position.set(0, 0.13, fz + 0.03); this.face.add(bridge);
    // wąsy
    const m = new THREE.Shape(); m.moveTo(0, 0.1); m.bezierCurveTo(0.12, 0.2, 0.3, 0.14, 0.38, 0.02); m.bezierCurveTo(0.44, -0.04, 0.52, 0, 0.56, 0.03); m.bezierCurveTo(0.52, -0.16, 0.36, -0.2, 0.22, -0.18); m.bezierCurveTo(0.12, -0.16, 0.05, -0.1, 0, -0.06);
    const mg = new THREE.ExtrudeGeometry(m, { depth: 0.09, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 10 });
    this.stache = [1, -1].map((s) => { const o = new THREE.Group(); o.position.set(0, -0.27, fz + 0.02); const geo = mg.clone(); if (s < 0) { geo.scale(-1, 1, 1); const ix = geo.attributes; for (const k of ['position', 'normal', 'uv']) { const a = ix[k], z = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < z; c++) { const q = a.array[(i + 1) * z + c]; a.array[(i + 1) * z + c] = a.array[(i + 2) * z + c]; a.array[(i + 2) * z + c] = q; } } } const x = inked(geo, toon({ color: C.rust }), 0.035); o.add(x); this.face.add(o); return { o, s }; });
    // nogi i buty
    this.legs = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.position.set(s * 0.52, 0.72, 0); this.root.add(g);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10), toon({ color: 0x4a3630 })); leg.position.y = -0.22; leg.castShadow = true; g.add(leg);
      const shoe = inked(merge([paint(rb(0.46, 0.28, 0.46, 0.09), C.shoe, { p: [0, 0, -0.03] }), paint(new THREE.SphereGeometry(0.25, 16, 10), C.shoe, { s: [1, 0.72, 1.35], p: [0, -0.02, 0.24] }), paint(rb(0.52, 0.08, 0.86, 0.03), C.ink, { p: [0, -0.15, 0.1] })]), toonVC, 0.04); shoe.position.y = -0.54; g.add(shoe); return { g, s };
    });
  }
  buildMug() {
    const g = new THREE.Group(); const cup = inked(merge([paint(new THREE.CylinderGeometry(0.27, 0.25, 0.5, 20, 1), C.cream, {}), paint(new THREE.TorusGeometry(0.14, 0.045, 8, 16), C.cream, { p: [0.32, 0, 0] })]), toonVC, 0.04); g.add(cup);
    const cof = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5a2f1c })); cof.position.y = 0.256; g.add(cof); return g;
  }

  setMood(m, t = 1) { this.mood = m; this.moodT = t; }
  shoulder(side, out) { return this.body.localToWorld(out.set(side ? 1.02 : -1.02, 1.85, 0.05)); }
  head(out) { return this.body.localToWorld(out.set(0, 3.9, 0.3)); }
  belly(out) { return this.body.localToWorld(out.set(-0.36, 1.12, 0.8)); }

  // Cios: pięść jest na celu po ~50 ms, żeby klik i trafienie zlewały się w jedno.
  punch(target, size, onHit) {
    let a = this.arms.find((q) => !q.busy); if (!a) { a = this.arms.reduce((m, q) => (q.t > m.t ? q : m)); if (!a.hit) { a.hit = true; a.cb?.(); } }
    this.side ^= 1; a.busy = true; a.t = 0; a.hit = false; a.target.copy(target); a.size = size; a.cb = onHit; a.side = this.side; a.mega = false; a.wob = 0;
    this.shoulder(a.side, a.from ||= V()); a.f.visible = a.tube.mesh.visible = true; this.kickBody(target, 1); return a;
  }
  kickBody(target, p) {
    const dx = target.x - this.x, dz = target.z - this.z, l = Math.hypot(dx, dz) || 1, c = Math.cos(this.yaw), s = Math.sin(this.yaw), fx = dx / l, fz = dz / l;
    this.lx.kick((fx * s + fz * c) * 2.6 * p); this.lz.kick(-(fx * c - fz * s) * 2.6 * p); this.sq.kick(2.2 * p);
    if (l > 1.2) this.faceTo = Math.atan2(dx, dz); this.faceT = 1.4;
  }
  startCharge(target) { if (this.charge) return; const a = this.arms.find((q) => !q.busy); if (!a) return; a.busy = true; a.t = 0; a.hit = false; a.mega = true; a.side = 0; a.phase = 0; a.k = 0; a.from ||= V(); a.target.copy(target); a.pos.copy(this.shoulder(0, _d)); a.f.visible = a.tube.mesh.visible = true; this.charge = a; }
  releaseCharge(cb) { const a = this.charge; if (!a) return; this.charge = null; a.phase = 1; a.t = 0; a.cb = cb; a.start = a.pos.clone(); this.kickBody(a.target, 1.6); }
  cancelCharge() { const a = this.charge; if (!a) return; this.charge = null; a.busy = false; a.f.visible = a.tube.mesh.visible = false; }

  place(a, pos, dir, size, sq, wob) {
    a.pos.copy(pos); this.shoulder(a.side, a.from); a.f.position.copy(pos);
    a.f.quaternion.setFromUnitVectors(_c.set(0, 0, 1), _d.copy(dir).normalize()); a.f.scale.set(size * (2 - sq), size * (2 - sq), size * sq);
    const L = a.from.distanceTo(pos); _b.lerpVectors(a.from, pos, 0.5); _b.y += L * 0.28 + (a.mega ? 1 : 0.3); _u.copy(pos).addScaledVector(_d, -size * 0.45); a.tube.set(a.from, _b.clone(), _u.clone(), wob, this.t, 1 + (size - 1) * 0.35);
  }

  update(dt, rdt, ground, cursor) {
    this.t += dt; const t = this.t; const busyL = this.arms.some((a) => a.busy && !a.side), busyR = this.arms.some((a) => a.busy && a.side);
    // ruch
    const dx = this.goal.x - this.x, dz = this.goal.z - this.z, d = Math.hypot(dx, dz); const want = this.dance ? 0 : clamp((d - 0.25) * 3, 0, 5.2);
    this.speed = damp(this.speed, want, 9, dt); if (d > 0.05) { this.x += dx / d * this.speed * dt; this.z += dz / d * this.speed * dt; }
    this.walk += this.speed * dt * 2.6; this.faceT = Math.max(0, (this.faceT || 0) - dt);
    let yaw = this.faceT > 0 ? this.faceTo : this.speed > 0.8 ? Math.atan2(dx, dz) : 0; yaw = clamp(((yaw + Math.PI) % TAU + TAU) % TAU - Math.PI, -1.25, 1.25);
    if (this.dance) yaw = Math.sin(t * 5) * 0.7; this.yaw = angleDamp(this.yaw, yaw, 14, dt);
    const w = clamp(this.speed / 3), st = Math.sin(this.walk * 2);
    const bob = Math.abs(st) * 0.14 * w + Math.max(0, this.hop.step(dt)) + (this.dance ? Math.abs(Math.sin(t * 7)) * 0.6 : 0);
    this.root.position.set(this.x, ground(this.x, this.z) + bob, this.z); this.root.rotation.y = this.yaw;
    const breathe = 1 + Math.sin(t * 2.4) * 0.012, s = clamp(this.sq.step(dt), 0.6, 1.5) * breathe * this.pulse.step(dt);
    this.body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); this.body.rotation.set(clamp(this.lx.step(dt), -0.5, 0.5) + w * 0.06, 0, clamp(this.lz.step(dt), -0.5, 0.5) + st * 0.05 * w + (this.dance ? Math.sin(t * 7) * 0.16 : 0));
    if (this.charge || this.turbo) { this.body.position.x = rand(-1, 1) * 0.02 * (this.turbo ? 1 : this.charge.k * 1.6); } else this.body.position.x = 0;
    for (const l of this.legs) { l.g.rotation.x = Math.sin(this.walk * 2 + (l.s > 0 ? Math.PI : 0)) * 0.6 * w; l.g.position.y = 0.72 - bob * 0.4; }
    // szpule, lampki, twarz
    this.reelV = damp(this.reelV, this.turbo ? 26 : this.wantReel || 1.2, 4, rdt); this.reels[0].rotation.z -= this.reelV * dt; this.reels[1].rotation.z -= this.reelV * dt;
    this.lamps[0].material.color.set(C.orange).multiplyScalar(Math.sin(t * (4 + this.reelV)) > 0 ? 1.9 : 0.55); this.lamps[1].material.color.set(C.yellow).multiplyScalar(Math.sin(t * (4 + this.reelV) + 2) > 0 ? 1.8 : 0.5);
    this.animFace(dt, cursor);
    // ciosy
    for (const a of this.arms) {
      if (!a.busy) continue; a.t += dt;
      if (a.mega) { this.megaArm(a, dt, cursor); continue; }
      this.shoulder(a.side, a.from);
      if (a.t < REACH) { const k = easeOut(a.t / REACH); _c.lerpVectors(a.from, a.target, k); _c.y += Math.sin(k * Math.PI) * 0.8; const dir = a.target.clone().sub(a.from); dir.y -= 2.5; this.place(a, _c.clone(), dir, lerp(0.6, a.size, k), 1.35, 0); }
      else {
        if (!a.hit) { a.hit = true; a.cb?.(); }
        const q = a.t - REACH; const dir = a.target.clone().sub(a.from); dir.y -= 2.5;
        if (q < HOLD) this.place(a, a.target.clone(), dir, a.size, 0.62, 0);
        else { const k = (q - HOLD) / BACK; if (k >= 1) { a.busy = false; a.f.visible = a.tube.mesh.visible = false; continue; } const e = k * k * (3 - 2 * k); _c.lerpVectors(a.target, a.from, e); _c.y += Math.sin(e * Math.PI) * 1.1; this.place(a, _c.clone(), dir, lerp(a.size, 0.55, e), 1, 0.22 * (1 - k)); }
      }
    }
    this.restArms(dt, busyL, busyR);
    this.sip = Math.max(0, this.sip - dt); this.moodT -= dt; if (this.moodT < 0) this.mood = 'ok'; this.dizzy = Math.max(0, this.dizzy - dt);
  }

  megaArm(a, dt, cursor) {
    const down = _d.set(0, -1, 0.001).clone();
    if (a.phase === 0) {
      if (cursor) a.target.lerp(cursor, 1 - Math.exp(-16 * dt)); const k = a.k, sz = a.size0 * (1 + k * (a.grow || 1.6)); const top = _c.copy(a.target); top.y += 2.6 + k * 2.4 + sz * 0.5; top.x += rand(-1, 1) * 0.05 * k; top.z += rand(-1, 1) * 0.05 * k;
      a.pos.lerp(top, 1 - Math.exp(-20 * dt)); this.place(a, a.pos.clone(), down, sz, 1, 0.03 + k * 0.05); a.sz = sz;
    } else if (a.phase === 1) {
      const T = 0.075, k = clamp(a.t / T); _c.lerpVectors(a.start, a.target, k * k); _c.y = lerp(a.start.y, a.target.y + a.sz * 0.35, k * k); this.place(a, _c.clone(), down, a.sz, 1.3, 0);
      if (k >= 1) { a.phase = 2; a.t = 0; a.cb?.(a); }
    } else {
      const q = a.t; _c.copy(a.target); if (q < 0.16) { _c.y += a.sz * 0.35; this.place(a, _c.clone(), down, a.sz, 0.6 + q * 1.5, 0); }
      else { const k = (q - 0.16) / 0.32; if (k >= 1) { a.busy = false; a.f.visible = a.tube.mesh.visible = false; return; } const e = k * k * (3 - 2 * k); this.shoulder(a.side, a.from); _c.y += a.sz * 0.35; _c.lerp(a.from, e); _c.y += Math.sin(e * Math.PI) * 1.8; this.place(a, _c.clone(), down, lerp(a.sz, 0.5, e), 1, 0.35 * (1 - k)); }
    }
  }

  restArms(dt, busyL, busyR) {
    const t = this.t; const cheer = this.mood === 'joy' || this.dance; const sip = this.sip > 0;
    for (let i = 0; i < 2; i++) {
      const r = this.rest[i], s = i ? 1 : -1; let lx = s * 1.72, ly = 1.9, lz = 0.35;
      if (!i) { ly = cheer ? 3.7 + Math.sin(t * 14) * 0.25 : 2.5 + Math.sin(t * 2) * 0.1; if (cheer) lx = -1.5; } else { ly = 1.95 + Math.sin(t * 2 + 1) * 0.07; if (sip) { lx = 0.55; ly = 2.2; lz = 1.25; } else if (cheer) { ly = 3.1 + Math.sin(t * 14 + 2) * 0.2; } }
      this.body.localToWorld(_c.set(lx, ly, lz)); r.v.addScaledVector(_d.copy(_c).sub(r.p), 190 * dt).multiplyScalar(Math.exp(-17 * dt)); r.p.addScaledVector(r.v, dt); if (r.p.distanceTo(_c) > 1.4) r.p.lerp(_c, 0.3);
      const hide = i ? false : busyL; r.h.visible = r.tube.mesh.visible = !hide; r.h.position.copy(r.p); this.shoulder(i, _a); const sh = _a.clone(); const mid = sh.clone().lerp(r.p, 0.5); this.body.localToWorld(_d.set(s * 1.85, 1.35, 0.1)); mid.lerp(_d, 0.75); r.tube.set(sh, mid, r.p.clone(), 0, 0, 0.95);
      if (i) { this.mug.position.copy(r.p); this.mug.position.y += 0.27; this.mug.rotation.set(sip ? -0.75 : 0, this.yaw, clamp(-r.v.x * 0.05, -0.5, 0.5)); }
    }
  }

  animFace(dt, cursor) {
    const t = this.t; this.nextBlink -= dt; if (this.nextBlink < 0) { this.blinkT = 0.13; this.nextBlink = rand(1.4, 4.5); } this.blinkT = Math.max(0, (this.blinkT || 0) - dt);
    const m = this.mood, open = this.blinkT > 0 ? 0.08 : m === 'wow' ? 1.25 : m === 'mad' ? 0.75 : 1; this.blink = damp(this.blink, open, 40, dt);
    if (cursor) this.look.lerp(cursor, 1 - Math.exp(-14 * dt)); this.face.worldToLocal(_c.copy(this.look)); const l = Math.hypot(_c.x, _c.y, Math.max(1, _c.z)) || 1; const ex = clamp(_c.x / l, -1, 1) * 0.1, ey = clamp(_c.y / l, -1, 1) * 0.09;
    const joy = m === 'joy' && !this.turbo;
    for (const e of this.eyes) {
      let px = ex, py = ey; if (this.dizzy > 0) { px = Math.cos(t * 16 + e.s) * 0.09; py = Math.sin(t * 16 + e.s) * 0.09; } if (this.turbo) { px += rand(-0.012, 0.012); py += rand(-0.012, 0.012); }
      const pk = this.turbo ? 0.55 : m === 'wow' ? 0.75 : 1; e.pup.position.set(px, py, 0.03); e.pup.scale.set(0.8 * pk, 1.15 * pk * this.blink, 0.35); e.gl.position.set(px + 0.03, py + 0.045, 0.07); e.pup.visible = !joy; e.gl.visible = !joy && this.blink > 0.5; e.happy.visible = joy;
      const by = m === 'wow' || this.turbo ? 0.42 : m === 'mad' ? 0.27 : 0.34 + (joy ? 0.05 : 0), br = m === 'mad' ? e.s * 0.38 : m === 'wow' ? -e.s * 0.2 : -e.s * 0.05; e.br.position.y = damp(e.br.position.y, by, 18, dt); e.br.rotation.z = damp(e.br.rotation.z, br, 18, dt);
    }
    const talk = this.talkT > 0 ? Math.sin(t * 28) * 0.14 : 0; this.talkT = Math.max(0, (this.talkT || 0) - dt);
    for (const s of this.stache) s.o.rotation.z = s.s * ((joy || this.turbo ? 0.2 : m === 'mad' ? -0.12 : 0) + Math.sin(t * 2.2) * 0.025 + talk + this.lx.v * 0.8);
  }
}

// Stażysta: mały Boguś z jednym zadaniem w życiu.
let internGeo = null;
export function makeIntern(i) {
  const col = [0xe47a38, 0x4f8fb0, 0xf7c561, 0xb8512e, 0x8d6fb0, 0x5f936d][i % 6];
  internGeo ||= {};
  const g = new THREE.Group(); const p = [paint(rb(0.7, 0.95, 0.45, 0.1), col, { p: [0, 0.75, 0] }), paint(rb(0.58, 0.32, 0.06, 0.05), C.cream, { p: [0, 0.82, 0.22] })];
  for (const s of [-1, 1]) p.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), C.tan, { r: [Math.PI / 2, 0, 0], p: [s * 0.15, 1.09, 0.23] }), paint(new THREE.SphereGeometry(0.045, 8, 8), C.ink, { p: [s * 0.13, 0.85, 0.25] }), paint(new THREE.SphereGeometry(0.1, 10, 8), C.yellow, { p: [s * 0.45, 0.7, 0.1] }));
  p.push(paint(rb(0.26, 0.07, 0.05, 0.02), C.rust, { p: [0, 0.74, 0.27] }), paint(new THREE.ConeGeometry(0.14, 0.22, 10), 0xffffff, { p: [0, 1.32, 0] }));
  const b = inked(merge(p), toonVC, 0.035); g.add(b);
  const legs = [-1, 1].map((s) => { const l = new THREE.Mesh(merge([paint(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 6), C.ink, { p: [0, -0.1, 0] }), paint(rb(0.2, 0.12, 0.3, 0.04), C.shoe, { p: [0, -0.24, 0.05] })]), toonVC); l.position.set(s * 0.18, 0.3, 0); g.add(l); return l; });
  return { g, b, legs };
}
