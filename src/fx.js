import * as THREE from 'three';
import { rand, TAU, clamp, C, backOut } from './util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3(), _e = new THREE.Euler();
const Z = new THREE.Vector3(0, 0, 1);

class Pool {
  constructor(scene, geo, mat, n) {
    this.n = n; this.i = 0; this.live = 0;
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.set(0xffffff)); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.a = []; scene.add(this.mesh);
  }
  add(o) { if (this.a.length >= this.n) this.a.shift(); this.a.push(o); return o; }
  flush(k) { this.mesh.count = k; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
}

const ATLAS = '0123456789+-×!?%,.ABCDEFGHIJKLMNOPQRSTUVWXYZĄĆĘŁŃÓŚŹŻ ';

export class FX {
  constructor(scene, camera, groundY) {
    this.cam = camera; this.groundY = groundY; this.scene = scene;
    // Kłęby, maź i odłamki: małe bryłki, które kurczą się do zera.
    this.puffs = new Pool(scene, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: 0.12 }), 900);
    this.bits = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 700);
    this.bits.mesh.castShadow = true;
    // Iskry: rozciągnięte wzdłuż prędkości, jaśniejsze niż biel, więc świecą w bloomie.
    this.sparks = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 700);
    this.conf = new Pool(scene, new THREE.PlaneGeometry(1, 0.6), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.1 }), 700);
    this.rings = new Pool(scene, new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 40);
    this.disc = new Pool(scene, starGeo(), new THREE.MeshBasicMaterial({ transparent: true, depthFunc: THREE.AlwaysDepth }), 24);
    this.disc.mesh.renderOrder = 5;
    this.decals = new Pool(scene, new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 40);
    this.goo = new Pool(scene, new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gooTex(), alphaTest: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 50);
    this.initText(scene); this.bolts = []; this.initBolts(scene);
  }

  puff(x, y, z, o = {}) { this.puffs.add({ x, y, z, vx: 0, vy: 1, vz: 0, r: 0.3, g: 0, drag: 3, t: 0, life: 0.6, col: 0xfff1d6, grow: 1.4, ...o }); }
  spark(x, y, z, o = {}) { this.sparks.add({ x, y, z, vx: 0, vy: 1, vz: 0, r: 0.05, g: 14, drag: 1.2, t: 0, life: 0.45, col: 0xffc060, k: 1.6, ...o }); }
  bit(x, y, z, o = {}) { this.bits.add({ x, y, z, vx: 0, vy: 1, vz: 0, r: 0.12, g: 22, t: 0, life: 1.1, col: 0xffffff, rx: rand(0, 6), ry: rand(0, 6), wx: rand(-14, 14), wy: rand(-14, 14), ...o }); }

  dust(x, z, n, power, col = 0xf2debb) {
    const y = this.groundY(x, z);
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(2.5, 6) * power; this.puff(x + Math.cos(a) * 0.3, y + 0.15, z + Math.sin(a) * 0.3, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(0.4, 2.2) * power, r: rand(0.14, 0.36) * Math.sqrt(power), drag: 5, life: rand(0.35, 0.75), col }); }
  }
  burst(x, y, z, n, col, power = 1, up = 5) {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(1, 6.5) * power; this.bit(x, y, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(0.4, 1.5) * up, r: rand(0.07, 0.2) * Math.sqrt(power), col: Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col, life: rand(0.6, 1.3) }); }
  }
  gooBurst(x, y, z, n, col, power = 1) {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(1, 5) * power; this.puff(x, y, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(2, 7), g: 20, drag: 0.6, r: rand(0.07, 0.2) * Math.sqrt(power), col, grow: 1, life: rand(0.4, 0.8) }); }
    this.goo.add({ x: x + rand(-0.1, 0.1), z: z + rand(-0.1, 0.1), r: rand(0.5, 0.85) * power, a: rand(0, TAU), t: 0, life: 5, col });
  }
  sparkBurst(x, y, z, n, col, speed = 9) {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), e = rand(-0.1, 1.3), s = rand(0.35, 1) * speed; this.spark(x, y, z, { vx: Math.cos(a) * Math.cos(e) * s, vz: Math.sin(a) * Math.cos(e) * s, vy: Math.sin(e) * s, col, life: rand(0.18, 0.5), r: rand(0.03, 0.07) }); }
  }
  ring(x, z, r, col, life = 0.38, k = 1) { this.rings.add({ x, z, y: this.groundY(x, z) + 0.12, r, t: 0, life, col, k }); }
  // Komiksowa gwiazda uderzenia: ciemny obrys, kolor, jasny środek. Trwa kilka klatek.
  pop(x, y, z, r, col = 0xffffff, life = 0.09) { const a = rand(0, TAU); this.disc.add({ x, y, z, r: r * 1.3, a, t: 0, life, col: 0x3a2a26 }); this.disc.add({ x, y, z, r: r * 1.12, a, t: 0, life, col }); this.disc.add({ x, y, z, r: r * 0.6, a: a + 0.4, t: 0, life, col: 0xfffaf0 }); }
  crack(x, z, r) { this.decals.add({ x, z, r, a: rand(0, TAU), t: 0, life: 2.6 }); }
  splash(x, z, p = 1) {
    for (let i = 0; i < 22 * p; i++) { const a = rand(0, TAU), s = rand(0.4, 3.6) * p; this.puff(x, -1.5, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(4, 11) * Math.sqrt(p), g: 20, drag: 0.4, r: rand(0.08, 0.26), col: Math.random() < 0.5 ? 0xffffff : 0xbfe9e2, grow: 1, life: rand(0.5, 1) }); }
  }
  confetti(x, y, z, n, power = 1) {
    const cols = [C.orange, C.yellow, C.green, C.cream, C.rust, 0x6fc6c0, 0xf08a9b];
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(1, 9) * power; this.conf.add({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(6, 17) * power, r: rand(0.14, 0.28), t: 0, life: rand(1.8, 3.6), col: cols[(Math.random() * cols.length) | 0], rx: rand(0, 6), ry: rand(0, 6), wx: rand(-9, 9), wy: rand(-9, 9), ph: rand(0, 6) }); }
  }

  // ——— Napisy w świecie: jeden atlas znaków, jedno wywołanie rysowania ———
  initText(scene) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const g = cv.getContext('2d');
    this.adv = {};
    g.font = '78px "Titan One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    [...ATLAS].forEach((ch, i) => {
      const x = (i % 8) * 128 + 64, y = ((i / 8) | 0) * 128 + 66;
      g.strokeStyle = '#000'; g.lineWidth = 20; g.strokeText(ch, x, y); g.fillStyle = '#fff'; g.fillText(ch, x, y);
      this.adv[ch] = (g.measureText(ch).width + 5) / 128;
    });
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const N = 420, geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    this.tA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tB = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('ta', this.tA); geo.setAttribute('tb', this.tB); geo.setAttribute('tc', this.tC); geo.instanceCount = 0;
    this.tMat = new THREE.ShaderMaterial({
      transparent: true, depthFunc: THREE.AlwaysDepth, uniforms: { map: { value: tex } },
      vertexShader: `attribute vec4 ta,tb,tc; varying vec2 vu; varying vec4 vc;
        void main(){ float i=tb.z; vec2 cell=vec2(mod(i,8.),floor(i/8.)); vu=(cell+vec2(uv.x,1.-uv.y))/8.; vu.y=1.-vu.y; vc=tc;
        vec4 mv=viewMatrix*vec4(ta.xyz,1.); float c=cos(tb.w),s=sin(tb.w); vec2 q=position.xy*tb.y+vec2(tb.x,0.); mv.xy+=mat2(c,s,-s,c)*q; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vu; varying vec4 vc; void main(){ vec4 t=texture2D(map,vu); if(t.a*vc.a<.3) discard; gl_FragColor=vec4(mix(vec3(.045,.024,.02),vc.rgb,t.r/max(t.a,.01)),t.a*vc.a); }`,
    });
    this.tMesh = new THREE.Mesh(geo, this.tMat); this.tMesh.frustumCulled = false; this.tMesh.renderOrder = 20; scene.add(this.tMesh);
    this.texts = []; this.tN = N;
  }
  text(str, x, y, z, { size = 0.7, col = 0xffffff, life = 0.8, vx = rand(-1.4, 1.4), vy = 5.5, rot = rand(-0.14, 0.14) } = {}) {
    if (this.texts.length > 46) this.texts.shift();
    this.texts.push({ s: [...str.toUpperCase()], x, y, z, size, c: new THREE.Color(col), t: 0, life, vx, vy, rot });
  }
  updateText(dt) {
    let k = 0; const A = this.tA.array, B = this.tB.array, Cc = this.tC.array;
    for (let j = this.texts.length - 1; j >= 0; j--) { const o = this.texts[j]; o.t += dt; if (o.t >= o.life) this.texts.splice(j, 1); }
    for (const o of this.texts) {
      o.x += o.vx * dt; o.y += o.vy * dt; o.vy -= o.vy * 5 * dt; o.vx -= o.vx * 3 * dt;
      const pop = backOut(clamp(o.t / 0.14)), fade = clamp((o.life - o.t) / 0.22), sz = o.size * pop * (0.7 + 0.3 * fade);
      let w = 0; for (const ch of o.s) w += this.adv[ch] || 0.4; let cx = -w * sz / 2;
      for (const ch of o.s) {
        const ad = (this.adv[ch] || 0.4) * sz, id = ATLAS.indexOf(ch);
        if (id >= 0 && k < this.tN) { A.set([o.x, o.y, o.z, 0], k * 4); B.set([cx + ad / 2, sz, id, o.rot], k * 4); Cc.set([o.c.r, o.c.g, o.c.b, fade], k * 4); k++; }
        cx += ad;
      }
    }
    this.tMesh.geometry.instanceCount = k; this.tMesh.visible = k > 0;
    if (k) { this.tA.needsUpdate = this.tB.needsUpdate = this.tC.needsUpdate = true; }
  }

  // ——— Pioruny ———
  initBolts(scene) {
    this.boltGeo = new THREE.BufferGeometry(); this.boltN = 1200;
    this.boltPos = new THREE.BufferAttribute(new Float32Array(this.boltN * 18), 3).setUsage(THREE.DynamicDrawUsage);
    this.boltGeo.setAttribute('position', this.boltPos);
    this.boltMesh = new THREE.Mesh(this.boltGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 3.2, 4.2), side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.boltMesh.frustumCulled = false; scene.add(this.boltMesh);
  }
  bolt(a, b, w = 0.09) { if (this.bolts.length > 30) this.bolts.shift(); this.bolts.push({ a: a.clone(), b: b.clone(), t: 0, life: 0.2, w, re: 0, pts: null }); }
  updateBolts(dt) {
    let k = 0; const P = this.boltPos.array;
    const quad = (p, q, w) => {
      if (k >= this.boltN) return;
      _v.copy(q).sub(p); _p.copy(this.cam.position).sub(p); _v.cross(_p).normalize().multiplyScalar(w);
      const o = k * 18, x = _v.x, y = _v.y, z = _v.z;
      P[o] = p.x - x; P[o + 1] = p.y - y; P[o + 2] = p.z - z; P[o + 3] = p.x + x; P[o + 4] = p.y + y; P[o + 5] = p.z + z; P[o + 6] = q.x + x; P[o + 7] = q.y + y; P[o + 8] = q.z + z;
      P[o + 9] = p.x - x; P[o + 10] = p.y - y; P[o + 11] = p.z - z; P[o + 12] = q.x + x; P[o + 13] = q.y + y; P[o + 14] = q.z + z; P[o + 15] = q.x - x; P[o + 16] = q.y - y; P[o + 17] = q.z - z; k++;
    };
    this.bolts = this.bolts.filter((b) => (b.t += dt) < b.life);
    for (const b of this.bolts) {
      if (!b.pts || b.t > b.re) {
        b.re = b.t + 0.035; const L = b.a.distanceTo(b.b), n = Math.max(4, Math.round(L * 2.2)); b.pts = [];
        for (let i = 0; i <= n; i++) { const t = i / n, j = Math.sin(t * Math.PI) * (0.18 + L * 0.05); b.pts.push(new THREE.Vector3().lerpVectors(b.a, b.b, t).add(new THREE.Vector3(rand(-j, j), rand(-j, j) + Math.sin(t * Math.PI) * L * 0.1, rand(-j, j)))); }
      }
      const w = b.w * (1 - b.t / b.life); for (let i = 1; i < b.pts.length; i++) quad(b.pts[i - 1], b.pts[i], w);
    }
    this.boltGeo.setDrawRange(0, k * 6); this.boltMesh.visible = k > 0; if (k) this.boltPos.needsUpdate = true;
  }

  update(dt, t) {
    const step = (pool, fn) => {
      let k = 0; const a = pool.a; let w = 0;
      for (let i = 0; i < a.length; i++) { const o = a[i]; o.t += dt; if (o.t >= o.life) continue; a[w++] = o; fn(o, k++); }
      a.length = w; pool.flush(k);
    };
    const phys = (o) => {
      o.vy -= (o.g || 0) * dt; const d = Math.exp(-(o.drag || 0) * dt); o.vx *= d; o.vz *= d; if (o.drag) o.vy *= Math.exp(-(o.drag * 0.5) * dt);
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    };
    const bounce = (o) => { const y = o.x * o.x + o.z * o.z < 176 ? this.groundY(o.x, o.z) + o.r * 0.5 : -50; if (o.y < y && o.y > y - 1.2 && o.vy < 0) { o.y = y; o.vy *= -0.42; o.vx *= 0.65; o.vz *= 0.65; if (o.wx) { o.wx *= 0.6; o.wy *= 0.6; } } };
    let M = this.puffs.mesh;
    step(this.puffs, (o, k) => { phys(o); const f = o.t / o.life, r = o.r * (f < 0.2 ? 0.5 + f * 2.5 : 1) * (o.grow > 1 ? 1 + f * (o.grow - 1) : 1) * (1 - f * f * f); M.setMatrixAt(k, _m.makeScale(r, r, r).setPosition(o.x, o.y, o.z)); M.setColorAt(k, _c.set(o.col)); });
    M = this.bits.mesh;
    step(this.bits, (o, k) => { phys(o); bounce(o); o.rx += o.wx * dt; o.ry += o.wy * dt; const s = o.r * clamp((o.life - o.t) / 0.25); _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.rx, o.ry, 0)), _s.set(s, s, s * 0.6)); M.setMatrixAt(k, _m); M.setColorAt(k, _c.set(o.col)); });
    M = this.sparks.mesh;
    step(this.sparks, (o, k) => {
      phys(o); bounce(o); const f = 1 - o.t / o.life, sp = Math.hypot(o.vx, o.vy, o.vz) || 0.01;
      _q.setFromUnitVectors(Z, _v.set(o.vx / sp, o.vy / sp, o.vz / sp)); _m.compose(_p.set(o.x, o.y, o.z), _q, _s.set(o.r * f, o.r * f, Math.max(o.r, sp * 0.05) * f)); M.setMatrixAt(k, _m); M.setColorAt(k, _c.set(o.col).multiplyScalar(o.k * (0.4 + f)));
    });
    M = this.conf.mesh;
    step(this.conf, (o, k) => { o.vy -= 13 * dt; const d = Math.exp(-1.8 * dt); o.vx *= d; o.vz *= d; if (o.vy < -2.2) o.vy = -2.2; o.x += (o.vx + Math.sin(t * 3 + o.ph) * 0.9) * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.wx * dt; o.ry += o.wy * dt; const s = o.r * clamp((o.life - o.t) / 0.4); _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.rx, o.ry, 0)), _s.set(s, s, s)); M.setMatrixAt(k, _m); M.setColorAt(k, _c.set(o.col)); });
    M = this.rings.mesh;
    step(this.rings, (o, k) => { const f = o.t / o.life, e = 1 - Math.pow(1 - f, 3), r = 0.2 + o.r * e; M.setMatrixAt(k, _m.makeScale(r, 1, r).setPosition(o.x, o.y, o.z)); M.setColorAt(k, _c.set(o.col).multiplyScalar((1 - f) * (1 - f) * 1.6 * o.k)); });
    M = this.disc.mesh;
    step(this.disc, (o, k) => { const f = o.t / o.life, r = o.r * (0.55 + 0.45 * Math.sqrt(f)) * (f > 0.6 ? 1 - (f - 0.6) * 1.6 : 1); _m.compose(_p.set(o.x, o.y, o.z), _q.copy(this.cam.quaternion).multiply(_q2.setFromAxisAngle(Z, o.a)), _s.set(r, r, r)); M.setMatrixAt(k, _m); M.setColorAt(k, _c.set(o.col)); });
    M = this.decals.mesh;
    step(this.decals, (o, k) => { const f = clamp((o.life - o.t) / 1.2), r = o.r * Math.min(1, 0.6 + o.t * 7) * (0.4 + 0.6 * f); _m.compose(_p.set(o.x, this.groundY(o.x, o.z) + 0.05, o.z), _q.setFromEuler(_e.set(0, o.a, 0)), _s.set(r, 1, r)); M.setMatrixAt(k, _m); M.setColorAt(k, _c.set(0x4a3a2c)); });
    M = this.goo.mesh;
    step(this.goo, (o, k) => { const f = clamp((o.life - o.t) / 1), r = o.r * Math.min(1, 0.3 + o.t * 9) * f; _m.compose(_p.set(o.x, this.groundY(o.x, o.z) + 0.07, o.z), _q.setFromEuler(_e.set(0, o.a, 0)), _s.set(r, 1, r)); M.setMatrixAt(k, _m); M.setColorAt(k, _c.set(o.col).multiplyScalar(0.8)); });
    this.updateText(dt); this.updateBolts(dt);
  }
}

function starGeo() { const s = new THREE.Shape(), n = 11; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, r = i % 2 ? 0.58 : [1, 0.82, 0.94][(i / 2) % 3]; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s); }
function crackTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.translate(128, 128); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const branch = (x, y, a, len, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); const n = 4; for (let i = 0; i < n; i++) { a += rand(-0.5, 0.5); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; g.lineTo(x, y); if (w > 3 && Math.random() < 0.5) { const px = x, py = y; g.stroke(); branch(px, py, a + rand(0.5, 1) * (Math.random() < 0.5 ? -1 : 1), len * 0.4, w * 0.5); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } } g.stroke(); };
  for (let i = 0; i < 9; i++) branch(0, 0, i / 9 * TAU + rand(-0.2, 0.2), rand(70, 118), 7);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fill();
  return new THREE.CanvasTexture(c);
}
function gooTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.translate(128, 128);
  g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.fill();
  for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + rand(-0.2, 0.2), d = rand(55, 104), r = rand(9, 24); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, TAU); g.fill(); if (d < 90) { g.lineWidth = r; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); g.stroke(); } }
  return new THREE.CanvasTexture(c);
}
