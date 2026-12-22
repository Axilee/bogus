import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mesh, paint, merge, toonVC, toon, inked, model } from './assets.js';
import { rand, TAU, clamp, damp, lerp, Spring, C, pick } from './util.js';

const HEX = 1, SX = Math.sqrt(3) * HEX, SZ = 1.5 * HEX;
export const ISLAND_R = 13.2;
export const SEA_Y = -1.6;
const _m = new THREE.Matrix4(), _c = new THREE.Color(), _c2 = new THREE.Color();

// ——— Wyspa z sześciokątnych klawiszy. Każdy cios puszcza po nich prawdziwą falę (równanie falowe na siatce). ———
export class Tiles {
  constructor(scene) {
    this.list = []; this.map = new Map();
    for (let r = -10; r <= 10; r++) for (let q = -14; q <= 14; q++) {
      const x = (q + r / 2) * SX, z = r * SZ, d = Math.hypot(x, z);
      if (d > ISLAND_R + Math.sin(Math.atan2(z, x) * 5) * 0.35) continue;
      const floor = z < -3.8 && Math.abs(x) < 8.4, sand = d > ISLAND_R - 2.1 && !floor;
      this.map.set(q + ',' + r, this.list.length);
      this.list.push({ q, r, x, z, d, floor, sand, h: 0, v: 0, g: 0, base: sand ? -0.2 - rand(0, 0.12) : floor ? 0.1 : 0, col: new THREE.Color(), nb: [] });
    }
    for (const t of this.list) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) { const i = this.map.get((t.q + a) + ',' + (t.r + b)); if (i !== undefined) t.nb.push(this.list[i]); }
    const top = new THREE.CylinderGeometry(0.965, 0.985, 0.34, 6), bev = new THREE.CylinderGeometry(0.9, 0.965, 0.07, 6), side = new THREE.CylinderGeometry(0.985, 0.8, 2.6, 6);
    const geo = merge([paint(bev, 0xffffff, { p: [0, -0.035, 0] }), paint(top, 0xf0f0f0, { p: [0, -0.24, 0] }), paint(side, 0x8d6a52, { p: [0, -1.71, 0] })]);
    // Kolor instancji dotyczy tylko wierzchu, ziemia pod spodem zostaje brązowa.
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uGlow = this.glowCol; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <color_vertex>', 'vGlow = aGlow * step(-0.5, position.y);\nvColor.xyz = color; if (position.y > -0.42) vColor.xyz *= instanceColor.xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform vec3 uGlow;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uGlow * vGlow;');
    };
    this.glowCol = { value: new THREE.Color(1, 0.6, 0.2) };
    this.mesh = new THREE.InstancedMesh(geo, mat, this.list.length);
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(this.list.length), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGlow', this.glow);
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.tex = new THREE.DataTexture(new Float32Array(256), 256, 1, THREE.RedFormat, THREE.FloatType);
    this.gl = 1; this.recolor(new THREE.Color(0xa9b95a), new THREE.Color(0xe9c98d), new THREE.Color(0xe8d3ab));
    this.acc = 0;
  }
  recolor(grass, sand, floor) {
    this.list.forEach((t, i) => {
      const k = ((t.q * 7 + t.r * 13) % 5 + 5) % 5;
      t.col.copy(t.floor ? floor : t.sand ? sand : grass);
      if (t.floor) t.col.multiplyScalar(((t.q - t.r) % 3 + 3) % 3 === 0 ? 0.74 : 1); else t.col.multiplyScalar(0.92 + k * 0.035);
      this.mesh.setColorAt(i, t.col);
    });
    this.mesh.instanceColor.needsUpdate = true;
  }
  at(x, z) {
    const r = z / SZ, q = x / SX - r / 2, s = -q - r; let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(s);
    const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    const i = this.map.get(rq + ',' + rr); return i === undefined ? null : this.list[i];
  }
  y = (x, z) => { const t = this.at(x, z); return t ? t.base + t.h : 0; };
  wave = (x, z) => { const t = this.at(x, z); return t ? t.h : 0; };
  hit(x, z, power, radius) {
    for (const t of this.list) { const d = Math.hypot(t.x - x, t.z - z); if (d < radius) { const f = 1 - d / radius; t.v -= power * f * 7; t.g = Math.min(2.2, t.g + power * f * 1.3); } }
  }
  step(dt) {
    this.acc = Math.min(this.acc + dt, 0.05); const h = 1 / 120;
    while (this.acc >= h) {
      this.acc -= h;
      for (const t of this.list) { let s = 0; for (const n of t.nb) s += n.h - t.h; t.a = s * 95 - t.h * 70 - t.v * 5.2; }
      for (const t of this.list) { t.v += t.a * h; t.h = clamp(t.h + t.v * h, -0.85, 0.85); if (Math.abs(t.v) > 1.3) t.g = Math.max(t.g, Math.min(1.4, Math.abs(t.v) * 0.18)); }
    }
    const D = this.tex.image.data, G = this.glow.array, dec = Math.exp(-4.2 * dt);
    this.list.forEach((t, i) => { t.g *= dec; G[i] = t.g * this.gl; D[i] = t.base + t.h; this.mesh.setMatrixAt(i, _m.makeTranslation(t.x, t.base + t.h, t.z)); });
    this.mesh.instanceMatrix.needsUpdate = true; this.glow.needsUpdate = true; this.tex.needsUpdate = true;
  }
}

// Pory dnia kolejnych etapów: od poranka z rysunku do neonowej nocy.
export const MOODS = [
  { sky: 0xf6dfb6, low: 0xfbeed2, sea: 0x4f9c97, sea2: 0x86c5b8, sun: 0xffe6b8, si: 2.5, hemi: 0xfff0d8, gnd: 0xb08a62, hi: 1.25, grass: 0x9fc25a, sand: 0xecca8c, floor: 0xeed9b0, glow: 0xffa94a, gl: 0.35, star: 0, sunp: [-9, 16, 9], tile: 0.4 },
  { sky: 0x8fd0d6, low: 0xe6f2dc, sea: 0x2f94a8, sea2: 0x7fd3cc, sun: 0xfff3d6, si: 2.8, hemi: 0xe0f4ff, gnd: 0x9aa070, hi: 1.25, grass: 0x8fc05a, sand: 0xf3d79a, floor: 0xf0e2c4, glow: 0xfff08a, gl: 0.45, star: 0, sunp: [6, 18, 8], tile: 0.5 },
  { sky: 0xf0935a, low: 0xffd08a, sea: 0x3f7f8f, sea2: 0xf0a874, sun: 0xffb56b, si: 3.0, hemi: 0xffd9b0, gnd: 0x9a5f58, hi: 1.05, grass: 0xb9b054, sand: 0xf0b678, floor: 0xf0c999, glow: 0xff7a2e, gl: 0.8, star: 0, sunp: [-13, 9, 7], tile: 0.7 },
  { sky: 0x6a4a86, low: 0xf08a7a, sea: 0x3d4a80, sea2: 0xb56a94, sun: 0xffb49e, si: 2.5, hemi: 0xc9a8e6, gnd: 0x5a4068, hi: 1.6, grass: 0x86a878, sand: 0xdcab9e, floor: 0xd8b8c0, glow: 0xff5fa0, gl: 1.5, star: 0.45, sunp: [12, 11, 8], tile: 0.6 },
  { sky: 0x101c3a, low: 0x2c5a78, sea: 0x12304e, sea2: 0x2f8a96, sun: 0xb4d0ff, si: 2.1, hemi: 0x9cbcf0, gnd: 0x4a4a78, hi: 1.7, grass: 0x4f927a, sand: 0x9aa6b4, floor: 0x93a6bc, glow: 0x35f0c8, gl: 2.4, star: 1, sunp: [-7, 15, 9], tile: 0.75 },
  { sky: 0x232456, low: 0xe8806a, sea: 0x2f5f92, sea2: 0xe8a88c, sun: 0xffd9a8, si: 2.9, hemi: 0xd8c4f0, gnd: 0x8a6a80, hi: 1.45, grass: 0x9cc068, sand: 0xf0cc98, floor: 0xf0dcc0, glow: 0xffd24a, gl: 1.4, star: 0.9, sunp: [-10, 14, 10], tile: 0.7 },
];

export class World {
  constructor(scene) {
    this.scene = scene; this.t = 0; this.tiles = new Tiles(scene);
    this.mood = 0; this.cur = {};
    for (const [k, v] of Object.entries(MOODS[0])) this.cur[k] = Array.isArray(v) ? new THREE.Vector3(...v) : ['si', 'hi', 'gl', 'star', 'tile'].includes(k) ? v : new THREE.Color(v);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); const s = sun.shadow.camera; s.left = s.bottom = -17; s.right = s.top = 17; s.near = 1; s.far = 60; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
    scene.add(sun, sun.target); this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(this.hemi);
    this.punchLight = new THREE.PointLight(0xffb060, 0, 14, 1.6); this.punchLight.position.y = 2; scene.add(this.punchLight);
    this.buildSky(); this.buildSea(); this.buildGrass(); this.buildProps(); this.buildFar();
    this.applyMood(1);
  }

  buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: this.cur.sky }, low: { value: this.cur.low }, star: { value: 0 }, t: { value: 0 }, sd: { value: new THREE.Vector3() }, sc: { value: this.cur.sun } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,low,sd,sc; uniform float star,t;
        float h(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
        void main(){ vec3 n=normalize(d); vec3 c=mix(low,top,smoothstep(-.02,.42,n.y));
          vec3 g=floor(n*70.); float s=h(g); vec3 f=fract(n*70.)-.5; c+=star*step(.988,s)*smoothstep(.35,.0,length(f))*(.6+.4*sin(t*3.+s*900.))*step(0.,n.y)*1.6;
          float a=dot(n,normalize(vec3(-.25,.13,-1.))); c=mix(c,sc*1.05,smoothstep(.9915,.9925,a)*.9); c+=sc*pow(max(a,0.),40.)*.18;
          gl_FragColor=vec4(c,1.); }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20), this.skyMat); m.renderOrder = -10; this.scene.add(m);
  }

  buildSea() {
    this.splashes = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)); this.si = 0;
    this.seaMat = new THREE.ShaderMaterial({
      uniforms: { a: { value: this.cur.sea }, b: { value: this.cur.sea2 }, low: { value: this.cur.low }, t: { value: 0 }, sp: { value: this.splashes }, pulse: { value: new THREE.Vector2(-9, 0) } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`varying vec3 w; uniform vec3 a,b,low; uniform float t; uniform vec4 sp[6]; uniform vec2 pulse;
        float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=w.xz; float d=length(p); float wob=n(p*.55+t*.25)*1.1+n(p*1.6-t*.35)*.35;
          vec3 c=mix(b,a,smoothstep(13.,27.,d+wob*1.4));
          float shore=d-13.9-wob*.75; float foam=smoothstep(.42,.36,abs(shore-.2));
          float r=fract((shore-t*.55)/3.4); foam=max(foam,smoothstep(.05,.03,abs(r-.5))*smoothstep(8.5,1.,shore)*step(0.,shore)*step(.42,n(p*1.3+7.)));
          float g=n(vec2(p.x*.32+sin(p.y*.5+t*.4)*.5,p.y*1.5-t*.3)); foam=max(foam,smoothstep(.79,.82,g)*.42*smoothstep(75.,30.,d));
          for(int i=0;i<6;i++){ float q=t-sp[i].z; if(q<0.||q>2.4) continue; float l=length(p-sp[i].xy); foam=max(foam,smoothstep(.26,.12,abs(l-q*3.2*sp[i].w))*(1.-q/2.4)); foam=max(foam,smoothstep(.2,.08,abs(l-q*1.7*sp[i].w))*(1.-q/2.4)); }
          float q=t-pulse.x; if(q>0.&&q<2.) foam=max(foam,smoothstep(.55,.25,abs(d-13.6-q*9.))*(1.-q*.5)*pulse.y);
          c=mix(c,vec3(1.,.985,.94)*(.35+.65*dot(low,vec3(.34))),clamp(foam,0.,1.)*.88);
          c=mix(c,low,smoothstep(34.,125.,d)); gl_FragColor=vec4(c,1.); }`,
    });
    const m = new THREE.Mesh(new THREE.CircleGeometry(165, 64).rotateX(-Math.PI / 2), this.seaMat); m.position.y = SEA_Y; this.scene.add(m);
  }
  splash(x, z, p = 1) { this.splashes[this.si++ % 6].set(x, z, this.t, p); }
  seaPulse(p) { this.seaMat.uniforms.pulse.value.set(this.t + 0.18, clamp(p)); }

  buildGrass() {
    const blade = (a, h, w) => { const g = new THREE.BufferGeometry(); const c = Math.cos(a), s = Math.sin(a), l = 0.09; g.setAttribute('position', new THREE.Float32BufferAttribute([-s * w + c * 0.03, 0, c * w + s * 0.03, s * w + c * 0.03, 0, -c * w + s * 0.03, c * l, h, s * l, s * w + c * 0.03, 0, -c * w + s * 0.03, -s * w + c * 0.03, 0, c * w + s * 0.03, c * l, h, s * l], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => +(i % 3 === 1)), 3)); return g; };
    const geo = merge([0, 1.3, 2.5, 3.7, 5].map((a, i) => blade(a, 0.26 + (i % 3) * 0.08, 0.05)));
    const spots = []; this.tiles.list.forEach((t, i) => { if (t.floor || t.sand) return; const n = 9; for (let k = 0; k < n; k++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 0.82; spots.push([t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, i]); } });
    const ig = geo; ig.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(spots.map((s) => s[2])), 1));
    this.pushes = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, -9, 0)); this.pi = 0;
    // Bez zapisu głębi: dzięki temu tuszowe kontury omijają źdźbła.
    this.grassMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
    this.gU = { uT: { value: 0 }, tH: { value: this.tiles.tex }, uP: { value: this.pushes } };
    this.grassMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.gU);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT; uniform float uT; uniform sampler2D tH; uniform vec4 uP[5]; varying float vH;')
        .replace('#include <begin_vertex>', `vec3 transformed=position; vec2 gp=instanceMatrix[3].xz; vH=position.y*3.; float bend=position.y*position.y*4.;
          transformed.x+=sin(uT*1.8+gp.x*.7+gp.y*.5)*.16*bend; vec2 push=vec2(0.);
          for(int i=0;i<5;i++){ float q=uT-uP[i].z; if(q<0.||q>1.3) continue; vec2 d=gp-uP[i].xy; float l=length(d); float w=exp(-pow((l-q*11.)*.75,2.))*exp(-q*2.6)*uP[i].w*2.4+exp(-l*l*.6)*exp(-q*3.)*cos(q*18.)*uP[i].w; push+=d/max(l,.2)*w; }
          mat3 gim=mat3(instanceMatrix); transformed.xz+=(transpose(gim)*vec3(push.x,0.,push.y)).xz*bend; transformed.y*=1.-min(.6,length(push)*.3);
          transformed.y+=texelFetch(tH,ivec2(int(aT+.5),0),0).r/length(gim[1]);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.86+.42*vH;');
    };
    const im = new THREE.InstancedMesh(ig, this.grassMat, spots.length); const q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach(([x, z], i) => { const s = rand(0.7, 1.35); im.setMatrixAt(i, _m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e.set(0, rand(0, TAU), 0)), new THREE.Vector3(s, s, s))); });
    im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = -1; this.scene.add(im); this.grass = im;
  }
  push(x, z, p) { this.pushes[this.pi++ % 5].set(x, z, this.t, p); }

  // Rzeczy, które stoją na wyspie i uginają się od fal.
  buildProps() {
    this.props = [];
    const add = (name, size, x, z, o = {}) => {
      const m = mesh(name, size); m.position.set(x, 0, z); m.rotation.y = o.ry ?? rand(0, TAU); this.scene.add(m);
      this.props.push({ m, x, z, r: o.r ?? 0.7, kind: o.kind || 'rock', tx: new Spring(0, 120, 5), tz: new Spring(0, 120, 5), sq: new Spring(1, 240, 9), stiff: o.stiff ?? 1, h: size, ry: m.rotation.y }); return m;
    };
    for (const [x, z, s, n] of [[-10.7, 2.2, 3.1, 'A'], [-9.7, 4.6, 2.3, 'B'], [-11.4, -0.6, 2.5, 'B'], [10.8, 1.4, 3.0, 'A'], [9.9, 4.2, 2.2, 'B'], [11.4, -1.4, 2.4, 'A'], [-8.2, 7.6, 1.9, 'A'], [8.3, 7.6, 2.0, 'A'], [-10.3, -3.6, 3.0, 'A'], [10.4, -4.2, 3.0, 'B']]) add('tree_single_' + n, s, x, z, { kind: 'tree', r: 0.9 });
    for (const [x, z, s, n] of [[-7.2, 9.4, 1.1, 'A'], [6.6, 10, 0.8, 'C'], [-12, 3.8, 1.0, 'E'], [12.1, 3.4, 1.2, 'A'], [0.6, 12.1, 0.9, 'E'], [-3.4, 11.4, 0.6, 'C']]) add('rock_single_' + n, s, x, z, { stiff: 0.25 });
    for (const [x, z] of [[-8.9, 6.3], [9.4, 6], [-11.7, 1], [3.6, 11.3], [-5.2, 10.6]]) add('bush', 0.9, x, z, { kind: 'tree', r: 0.6 });
    this.turbine = add('windturbine_tall', 4.6, -8.9, -7.6, { ry: 0.5, r: 0.9, kind: 'metal', stiff: 0.5 });
    add('solarpanel', 1.9, 9.2, -7, { ry: -0.5, r: 1, kind: 'metal', stiff: 0.4 });
    add('lights', 2.6, 7.6, -5.0, { ry: -0.7, kind: 'metal', stiff: 0.8 }); add('lights', 2.6, -7.4, -5.0, { ry: 0.7, kind: 'metal', stiff: 0.8 });
    add('cactus_medium_A', 1.2, 6.4, -3.6, { kind: 'tree', r: 0.5 }); add('lamp_standing', 2, -6.2, -3.4, { kind: 'metal', r: 0.4 });
  }
  poke(x, z, power, radius) {
    for (const p of this.props) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d > radius * 2.2 + 1) continue;
      const f = power * p.stiff * (1 - d / (radius * 2.2 + 1)) * 5; p.tx.kick(dz / (d + 0.3) * f); p.tz.kick(-dx / (d + 0.3) * f); if (d < radius) p.sq.kick(-f * 0.7);
    }
  }
  propAt(ray) {
    let best = null, bt = 1e9; const v = new THREE.Vector3();
    for (const p of this.props) { v.set(p.x, p.h * 0.5, p.z); const t = v.clone().sub(ray.origin).dot(ray.direction); if (ray.distanceToPoint(v) < p.h * 0.33 + 0.1 && t < bt) { bt = t; best = p; } }
    return best && { p: best, t: bt };
  }

  buildFar() {
    this.far = [];
    const isle = (x, z, s, names) => {
      const g = new THREE.Group(); g.position.set(x, SEA_Y, z); this.scene.add(g);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(s * 1.0, s * 0.92, 1.0, 7), new THREE.MeshLambertMaterial({ color: 0xffffff })); base.position.y = 0.1; g.add(base); base.isBase = 1;
      for (const [n, sz, px, pz] of names) { const m = mesh(n, sz); m.position.set(px, 0.6, pz); m.rotation.y = rand(0, TAU); m.castShadow = m.receiveShadow = false; g.add(m); }
      this.far.push({ g, base, ph: rand(0, 6) });
    };
    isle(-27, -26, 6, [['mountain_A_grass_trees', 9, 0, 0]]); isle(24, -31, 6.5, [['mountain_B_grass_trees', 10, 0, 0]]);
    isle(-21, 4, 2.6, [['hills_A_trees', 4, 0, 0]]); isle(22, -9, 3, [['building_windmill_yellow', 3.6, 0, 0], ['tree_single_A', 1.8, 1.8, 0.8]]);
    isle(20.5, 9, 1.9, [['building_home_A_green', 2.3, 0, 0]]); isle(3, -46, 6, [['mountain_A_grass_trees', 10, 0, 0]]);
    this.clouds = [];
    for (const [x, y, z, s] of [[-19, 9, -19, 8], [18, 11, -23, 10], [2, 14, -34, 13], [-34, 13, -34, 15], [34, 12, -14, 9]]) { const m = mesh(pick(['cloud_big', 'cloud_small']), s); m.material = this.cloudMat ||= new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.16 }); m.castShadow = m.receiveShadow = false; m.position.set(x, y, z); this.scene.add(m); this.clouds.push({ m, x, y, s }); }
    for (const [x, z] of [[-15.4, 8.5], [14.9, 9.8], [-16.8, -4], [16.4, -3]]) { const l = mesh('waterlily_A', 1.1); l.position.set(x, SEA_Y + 0.02, z); l.castShadow = false; this.scene.add(l); this.far.push({ g: l, ph: rand(0, 6), lily: 1 }); }
  }

  setMood(i) { this.mood = clamp(i, 0, MOODS.length - 1); }
  applyMood(k) {
    const m = MOODS[this.mood], c = this.cur;
    for (const key in m) { const v = m[key]; if (Array.isArray(v)) c[key].lerp(_v3.set(...v), k); else if (typeof c[key] === 'number') c[key] = lerp(c[key], v, k); else c[key].lerp(_c.set(v), k); }
    this.sun.color.copy(c.sun); this.sun.intensity = c.si; this.sun.position.copy(c.sunp).multiplyScalar(1.6); this.hemi.color.copy(c.hemi); this.hemi.groundColor.copy(c.gnd); this.hemi.intensity = c.hi;
    this.skyMat.uniforms.star.value = c.star; this.tiles.glowCol.value.copy(c.glow); this.tiles.gl = c.tile; this.grassMat.color.copy(c.grass);
    if (!this.lastCol || k === 1 || this.t - this.lastCol > 0.05) { this.lastCol = this.t; this.tiles.recolor(c.grass, c.sand, c.floor); for (const f of this.far) if (f.base) f.base.material.color.copy(c.sand); this.cloudMat.color.copy(c.low).lerp(_c.set(0xffffff), 0.4); this.cloudMat.emissive.copy(c.low); }
    this.moodDone = Math.abs(c.si - m.si) < 0.004;
  }

  update(dt, rdt) {
    this.t += dt; const t = this.t;
    if (!this.moodDone || this.lastMood !== this.mood) { this.lastMood = this.mood; this.applyMood(1 - Math.exp(-1.5 * rdt)); }
    this.tiles.step(dt); this.gU.uT.value = t; this.seaMat.uniforms.t.value = t; this.skyMat.uniforms.t.value = t;
    for (const p of this.props) {
      const sway = p.kind === 'tree' ? Math.sin(t * 1.3 + p.x) * 0.02 : 0;
      p.m.rotation.set(clamp(p.tx.step(dt), -0.9, 0.9), p.ry, clamp(p.tz.step(dt) + sway, -0.9, 0.9), 'ZXY'); const s = clamp(p.sq.step(dt), 0.5, 1.6); p.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); p.m.position.y = this.tiles.y(p.x, p.z);
    }
    for (const c of this.clouds) { c.m.position.x = ((c.x + t * 0.35 + 45) % 90) - 45; c.m.position.y = c.y + Math.sin(t * 0.4 + c.x) * 0.3; }
    for (const f of this.far) f.g.position.y = SEA_Y + (f.lily ? 0.04 : 0) + Math.sin(t * 0.9 + f.ph) * (f.lily ? 0.05 : 0.1);
    this.punchLight.intensity *= Math.exp(-12 * dt);
  }
}
const _v3 = new THREE.Vector3();

// ——— Wielki Komputer: pięć modułów, które budzą się po kolei ———
export class Mainframe {
  constructor(scene, tiles) {
    this.g = new THREE.Group(); this.g.position.set(0, 0.1, -8.6); scene.add(this.g); this.tiles = tiles;
    this.on = [0, 0, 0, 0, 0]; this.want = [0, 0, 0, 0, 0]; this.sq = new Spring(1, 220, 10); this.shake = 0; this.boot = 0;
    const rb = (w, h, d, r = 0.14) => new RoundedBoxGeometry(w, h, d, 3, r);
    const parts = []; const G = 0x5f936d, D = 0x2f4a3c;
    // szafy: x, szerokość, wysokość
    const cab = [[-4.75, 2.3, 4.3], [-2.65, 1.7, 5.1], [2.65, 1.7, 5.1], [4.75, 2.3, 4.3]];
    parts.push(paint(rb(12.6, 0.5, 3.1), C.ink, { p: [0, 0.25, 0] }));
    for (const [x, w, h] of cab) parts.push(paint(rb(w, h, 2.2), G, { p: [x, 0.5 + h / 2, 0] }));
    parts.push(paint(rb(3.7, 6.2, 2.6, 0.2), G, { p: [0, 3.6, 0] }), paint(rb(3.3, 2.5, 0.2), C.ink, { p: [0, 4.75, 1.28] }), paint(rb(2.9, 1.1, 0.14), D, { p: [0, 2.7, 1.28] }), paint(rb(2.9, 0.75, 0.9, 0.1), C.tan, { p: [0, 1.35, 1.5], r: [0.28, 0, 0] }));
    for (const s of [-1, 1]) parts.push(paint(rb(1.95, 2.0, 0.14), D, { p: [s * 4.75, 3.35, 1.1] }), paint(rb(1.95, 1.1, 0.14), C.tan, { p: [s * 4.75, 1.45, 1.1] }), paint(rb(1.35, 3.6, 0.14), C.ink, { p: [s * 2.65, 3.35, 1.1] }), paint(rb(1.35, 0.4, 0.14), C.orange, { p: [s * 2.65, 1.05, 1.1] }));
    for (let i = 0; i < 9; i++) parts.push(paint(rb(0.12, 0.12, 0.12, 0.03), [C.orange, C.yellow, C.cream][i % 3], { p: [-1.2 + i * 0.3, 1.55, 1.9] }));
    parts.push(paint(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 8), C.ink, { p: [-1.3, 7.7, 0] }), paint(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 8), C.ink, { p: [1.3, 7.4, 0] }));
    this.body = inked(merge(parts), toonVC, 0.06); this.body.receiveShadow = true; this.g.add(this.body);
    // szpule taśmy
    this.reels = [];
    for (const s of [-1, 1]) for (const k of [-1, 1]) { const r = reel(0.44); r.position.set(s * 4.75 + k * 0.47, 3.5 + 0.18 * k, 1.24); this.g.add(r); this.reels.push({ r, mod: s < 0 ? 0 : 3, dir: k }); }
    // lampki
    this.lampN = 2 * 4 * 11 + 24; this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.17, 0.1), new THREE.MeshBasicMaterial(), this.lampN); this.li = [];
    for (const s of [-1, 1]) for (let r = 0; r < 11; r++) for (let c = 0; c < 4; c++) this.li.push({ x: s * 2.65 - 0.45 + c * 0.3, y: 1.85 + r * 0.3, z: 1.2, mod: s < 0 ? 1 : 2, ph: Math.random() });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) this.li.push({ x: -1.12 + c * 0.32, y: 2.38 + r * 0.32, z: 1.38, mod: 4, ph: Math.random() });
    this.li.forEach((l, i) => { this.lamps.setMatrixAt(i, _m.makeTranslation(l.x, l.y, l.z)); this.lamps.setColorAt(i, _c.set(0x222222)); }); this.g.add(this.lamps);
    this.bulbs = [-1.3, 1.3].map((x, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0x552211 })); b.position.set(x, i ? 8.2 : 8.85, 0); this.g.add(b); return b; });
    // ekran
    this.cv = document.createElement('canvas'); this.cv.width = 512; this.cv.height = 384; this.cx = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 2.15), new THREE.MeshBasicMaterial({ map: this.tex, color: 0xffffff })); this.screen.position.set(0, 4.75, 1.4); this.g.add(this.screen);
    this.scr = { mode: 'boot', pct: 0, title: '', t: 0 }; this.drawT = 0;
  }
  hit(p) { this.sq.kick(-p * 2.2); this.shake = Math.min(1, this.shake + p * 0.5); }
  setOn(i, v = 1) { this.want[i] = v; }
  screenPos(v) { return v.set(0, 5.4, -7); }
  update(dt, t, heat) {
    for (let i = 0; i < 5; i++) this.on[i] = damp(this.on[i], this.want[i], 3, dt);
    this.shake *= Math.exp(-7 * dt); const s = this.sq.step(dt); this.g.scale.set(1 / Math.sqrt(s), s, 1);
    this.g.position.x = Math.sin(t * 70) * this.shake * 0.09; this.g.position.y = 0.1 + this.tiles.wave(0, -7.5) * 0.3;
    for (const r of this.reels) r.r.rotation.z -= dt * r.dir * (0.25 + this.on[r.mod] * (3 + heat * 10));
    const pal = [0xffb040, 0xff6a3a, 0x7dffb0, 0xfff0b0, 0x6ae0ff];
    this.li.forEach((l, i) => {
      const o = this.on[l.mod]; const b = Math.sin(t * (2 + l.ph * 7) * (1 + heat * 2) + l.ph * 40) > (0.1 - heat * 0.5) ? 1 : 0.12; const wave = l.mod === 4 ? 1 : 0.55 + 0.45 * Math.sin(l.y * 3 - t * 5);
      _c.set(0x2a2320); _c2.set(pal[(l.ph * 5) | 0]).multiplyScalar(1.7 * b * wave); this.lamps.setColorAt(i, _c.lerp(_c2, o));
    }); this.lamps.instanceColor.needsUpdate = true;
    const n = this.on.reduce((a, b) => a + b, 0) / 5; this.bulbs.forEach((b, i) => b.material.color.set(0x4a2418).lerp(_c.setRGB(3.2, 0.9, 0.3), clamp(n * 1.2) * (0.5 + 0.5 * Math.sin(t * 5 + i * 3))));
    this.drawT -= dt; if (this.drawT <= 0) { this.drawT = 0.09; this.draw(t); }
  }
  draw(t) {
    const g = this.cx, s = this.scr, W = 512, H = 384; const alarm = s.mode === 'boss'; const fg = alarm ? '#ff8a5c' : '#9dffc0';
    g.fillStyle = alarm ? '#3a100c' : '#0f2a20'; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const f = (px) => { g.font = `${px}px "Titan One"`; };
    if (s.mode === 'win') {
      f(74); g.fillStyle = '#fff1b0'; g.fillText('HELLO,', W / 2, 130 + Math.sin(t * 6) * 8); g.fillText('WORLD!', W / 2, 220 + Math.sin(t * 6 + 1) * 8); f(32); g.fillStyle = fg; g.fillText('0 błędów · 0 ostrzeżeń', W / 2, 320);
    } else if (s.mode === 'boss') {
      f(56); if ((t * 3 | 0) % 2) g.fillText('BŁĄD KRYTYCZNY', W / 2, 90); f(44); g.fillStyle = '#fff'; g.fillText(s.title, W / 2, 170, 480); g.fillStyle = '#6a1f16'; g.fillRect(56, 230, 400, 54); g.fillStyle = fg; g.fillRect(56, 230, 400 * s.pct, 54);
    } else if (s.mode === 'button') { f(66); if ((t * 3 | 0) % 2) g.fillText('NACIŚNIJ', W / 2, 150); f(66); g.fillText('GUZIK!', W / 2, 235); }
    else {
      f(34); g.fillText(s.title || 'WIELKI KOMPUTER', W / 2, 66, 470); f(128); g.fillText(Math.floor(s.pct * 100) + '%', W / 2, 180);
      for (let i = 0; i < 16; i++) { g.fillStyle = i < s.pct * 16 ? fg : '#1d4a38'; g.fillRect(48 + i * 26.2, 270, 20, 48); }
    }
    g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
    this.tex.needsUpdate = true;
  }
}

export function reel(r) {
  const parts = [paint(new THREE.CylinderGeometry(r, r, 0.1, 28), C.tan, { r: [Math.PI / 2, 0, 0] }), paint(new THREE.CylinderGeometry(r * 0.32, r * 0.32, 0.16, 18), C.ink, { r: [Math.PI / 2, 0, 0] })];
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + Math.PI / 2; const b = new THREE.BoxGeometry(r * 0.17, r * 0.34, 0.06).rotateZ(a - Math.PI / 2); parts.push(paint(b, C.ink, { p: [Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, 0.045] })); }
  return inked(merge(parts), toonVC, r * 0.075);
}
export { toon };
