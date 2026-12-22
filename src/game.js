import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { model, shards, mesh } from './assets.js';
import { Tiles, World, Mainframe, ISLAND_R, MOODS } from './world.js';
import { Bogus, makeIntern } from './bogus.js';
import { makeBug, animBug, makeButton } from './bugs.js';
import { FX } from './fx.js';
import { rand, clamp, damp, lerp, pick, Spring, C, TAU, V, fmt, angleDamp } from './util.js';

// name, model, bok, życie, wartość, punkty, materiał, od którego etapu
const T = (m, size, hp, val, pts, mat, st, n = 7) => ({ m, size, hp, val, pts, mat, st, n });
export const TYPES = [
  T('crate_A_big', 1.35, 1, 1, 1, 'wood', 0), T('crate_B_big', 1.35, 1, 1, 1, 'wood', 0), T('cargo_A', 1.25, 1, 1.2, 1, 'metal', 0), T('box_A', 1.15, 1, 1, 1, 'wood', 0), T('crate_tomatoes', 1.4, 1, 1.3, 1, 'squish', 0), T('chair_A', 1.7, 1, 1.2, 1, 'wood', 0), T('food_burger', 1.4, 1, 1.6, 1, 'squish', 0),
  T('armchair', 1.8, 1.8, 2.2, 1.5, 'wood', 1), T('couch', 2.6, 2.2, 2.8, 2, 'wood', 1, 8), T('oven', 1.7, 2.2, 2.8, 2, 'metal', 1), T('fridge_A', 2.7, 2.4, 3.2, 2, 'metal', 1, 8), T('cabinet_small_decorated', 1.7, 1.8, 2.4, 1.5, 'glass', 1), T('shelf_B_large_decorated', 2.6, 2, 2.6, 2, 'glass', 1, 8),
  T('car_taxi', 2.9, 3, 4.4, 2.5, 'glass', 2, 9), T('car_hatchback', 2.8, 3, 4.2, 2.5, 'metal', 2, 9), T('car_police', 2.9, 3, 4.6, 2.5, 'glass', 2, 9), T('car_stationwagon', 2.9, 3, 4.4, 2.5, 'metal', 2, 9), T('dumpster', 2.1, 3, 3.8, 2.5, 'metal', 2, 8), T('containers_A', 2.1, 3, 4, 2.5, 'metal', 2, 8),
  T('watertower', 3.1, 3.6, 5.5, 3, 'wood', 3, 9), T('building_H_withoutBase', 3.2, 4.2, 6.5, 3.5, 'rock', 3, 11), T('building_A_withoutBase', 3.3, 4.2, 6.5, 3.5, 'rock', 3, 11),
  T('building_C_withoutBase', 3.8, 5, 8, 4, 'rock', 4, 12), T('building_E_withoutBase', 3.8, 5, 8, 4, 'rock', 4, 12), T('structure_tall', 3.4, 4.4, 7, 3.5, 'metal', 4, 10),
];
const TNT = T('barrel', 1.45, 1, 1.5, 1, 'metal', 0, 7);

export const UP = [
  { id: 'fist', name: 'Pięść', desc: 'Większa i mocniejsza', base: 12, k: 2.7, max: 10 },
  { id: 'arc', name: 'Zwarcie', desc: 'Prąd skacze na sąsiadów', base: 60, k: 3.2, max: 8 },
  { id: 'multi', name: 'Wątki', desc: 'Dodatkowe pięści naraz', base: 140, k: 4.2, max: 6 },
  { id: 'drop', name: 'Dostawy', desc: 'Więcej rzeczy do rozwalania', base: 35, k: 2.9, max: 8 },
  { id: 'intern', name: 'Stażyści', desc: 'Klikają za ciebie', base: 220, k: 4.4, max: 6 },
  { id: 'coffee', name: 'Kawa', desc: 'Częstsze i dłuższe turbo', base: 80, k: 3.2, max: 7 },
];
export const STAGES = [
  { name: 'Szpule', need: 45, boss: 'ZGUBIONY ŚREDNIK', col: 0xe8842e },
  { name: 'Drukarka', need: 190, boss: 'DRUKARKA OFFLINE', col: 0x4f8fb0 },
  { name: 'Pamięć', need: 470, boss: 'WYCIEK PAMIĘCI', col: 0x5fa35a },
  { name: 'Procesor', need: 900, boss: 'PĘTLA BEZ KOŃCA', col: 0x9a5fb5 },
  { name: 'Rdzeń', need: 1400, boss: 'BUG Z PRODUKCJI', col: 0xf0a020 },
];
const VALK = 2.1, HPK = 1.85;
const SHOUT = [[10, 'Nieźle!'], [25, 'Ale młóci!'], [50, 'Miazga!'], [100, 'Totalny kernel panic!'], [250, 'Legenda serwerowni!'], [500, 'To już nie jest legalne!'], [1000, 'BOGUŚ!!!'], [2000, 'Prąd się kończy!']];
const LINES = {
  idle: ['Spokojnie, ja to skompiluję.', 'W 1964 to by zajęło trzy szafy.', 'U mnie działa.', 'Kawa stygnie, bugi nie.', 'Karty dziurkowane nigdy się nie wieszały.', 'Kiedyś to były taśmy.', 'Nie dotykać kabli. Tylko klikać.'],
  poke: ['Hej, łaskocze!', 'Uwaga na wąsy!', 'To nie jest przycisk.', 'Szpule mi się kręcą.', 'Muszka! Prosta była!', 'Jeszcze raz i wpisuję do logów.'],
  boss: ['O, stary znajomy.', 'Tego pamiętam z 1967.', 'Większe się debugowało.', 'Trzymaj kawę.', 'No to na produkcję.'],
  win: ['Skompilowane!', 'Zero ostrzeżeń. Prawie.', 'Szpule grzeją aż miło!', 'Procesor wstał lewą nóżką!', 'Wszystkie moduły gotowe!'],
};

const _v = V(), _w = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V(), _e = new THREE.Euler(), _c = new THREE.Color();
const WHITE = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.97, 0.9) });

export class Game {
  constructor({ scene, camera, post, audio, ui }) {
    Object.assign(this, { scene, camera, post, audio, ui });
    this.world = new World(scene); this.tiles = this.world.tiles; this.main = new Mainframe(scene, this.tiles);
    this.fx = new FX(scene, camera, this.tiles.y); this.bogus = new Bogus(scene);
    this.phys = new RAPIER.World({ x: 0, y: -30, z: 0 }); this.initPhysics();
    this.objs = []; this.sh = []; this.bugs = []; this.cards = []; this.interns = []; this.queue = []; this.boss = null; this.button = null;
    this.initCards(); this.initCursor();
    this.trauma = 0; this.shakeK = 1; this.fov = new Spring(0, 160, 13); this.kick = new Spring(0, 220, 15); this.kx = new Spring(0, 200, 14); this.camOff = V(); this.stop = 0; this.slow = 0; this.slowK = 1; this.time = 0;
    this.mouse = { x: 0, y: 0, down: false, t: 0, on: false }; this.ray = new THREE.Raycaster(); this.aim = V(0, 0, 4); this.started = false; this.idleT = 9; this.auto = 0;
    this.reset();
  }

  // ——— Stan ———
  reset(ng = 0) {
    this.s = { cards: 0, total: 0, lv: Object.fromEntries(UP.map((u) => [u.id, 0])), stage: 0, pts: 0, ng, kills: 0, squashed: 0, clicks: 0, best: 0, time: 0, hint: 0, done: false };
    this.combo = 0; this.comboT = 0; this.coffee = 0; this.turbo = 0; this.phase = 'play'; this.spawnT = 0; this.bugT = 7; this.shown = 0; this.heat = 0;
    for (const o of [...this.objs]) this.removeObj(o); for (const b of [...this.bugs]) this.removeBug(b); if (this.boss) { this.scene.remove(this.boss.v.g); this.boss = null; } if (this.button) { this.scene.remove(this.button.g); this.button = null; }
    this.cards.length = 0; this.queue.length = 0; this.syncStage(true); this.syncInterns();
  }
  load(d) { this.reset(d.ng || 0); Object.assign(this.s, d, { lv: { ...this.s.lv, ...d.lv } }); this.shown = this.s.cards; if (this.s.stage >= 5 && !this.s.done) this.dropButton(); this.syncStage(true); this.syncInterns(); }
  save() { try { localStorage.setItem('bogus', JSON.stringify(this.s)); } catch { /* prywatne okno */ } }
  syncStage(now) {
    const st = this.s.stage; for (let i = 0; i < 5; i++) { this.main.setOn(i, i < st ? 1 : 0); if (now) this.main.on[i] = i < st ? 1 : 0; }
    this.world.setMood(this.s.done ? 5 : Math.min(st, 4)); if (now) this.world.applyMood(1); this.audio.stage = Math.min(st, 5); this.main.scr.mode = this.s.done ? 'win' : st >= 5 ? 'button' : 'boot'; this.main.scr.title = st < 5 ? `MODUŁ ${st + 1}/5: ${STAGES[st].name.toUpperCase()}` : '';
  }
  get dmg() { return Math.pow(1.6, this.s.lv.fist); }
  get radius() { return 1.3 + this.s.lv.fist * 0.13; }
  get fistSize() { return 1.05 + this.s.lv.fist * 0.13; }
  get mult() { return 1 + Math.min(20, Math.floor(this.combo / 10)) * 0.1; }
  get st() { return Math.min(this.s.stage, 4); }
  cost(u) { const L = this.s.lv[u.id]; return L >= u.max ? Infinity : Math.floor(u.base * Math.pow(u.k, L)); }
  buy(i) {
    const u = UP[i], c = this.cost(u); if (!this.started) return false;
    if (this.s.cards < c || c === Infinity) { this.audio.no(); this.ui.deny(i); return false; }
    this.s.cards -= c; this.s.lv[u.id]++; this.shown = Math.min(this.shown, this.s.cards); this.audio.buy(this.s.lv[u.id]); this.ui.bought(i);
    const b = this.bogus; b.setMood('joy', 1.2); b.hop.kick(6); b.pulse.kick(3); this.fx.ring(b.x, b.z, 3.5, C.yellow, 0.5); this.fx.confetti(b.x, 3, b.z, 26, 0.6); this.fx.text(u.name + '!', b.x, 5, b.z, { size: 0.9, col: 0xffd86a, life: 1.1, vx: 0, vy: 4 }); this.tiles.hit(b.x, b.z, 0.35, 3);
    this.syncInterns(); if (u.id === 'fist' && this.s.lv.fist === 1) this.say('Rośnie jak dług technologiczny!'); this.save(); return true;
  }

  // ——— Fizyka (Rapier) ———
  initPhysics() {
    const w = this.phys, F = RAPIER.RigidBodyDesc.fixed;
    this.G = { ground: 0x0001ffff, obj: (0x0002 << 16) | 0x0007, shard: (0x0004 << 16) | 0x0001 };
    const g = w.createRigidBody(F().setTranslation(0, -1, 0)); w.createCollider(RAPIER.ColliderDesc.cylinder(1, ISLAND_R + 0.1).setFriction(0.9), g);
    const m = w.createRigidBody(F().setTranslation(0, 3, -8.6)); w.createCollider(RAPIER.ColliderDesc.cuboid(6.4, 4, 1.7), m);
    this.bb = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1.9, 1.2)); w.createCollider(RAPIER.ColliderDesc.capsule(1, 1).setRestitution(0.6), this.bb);
  }
  spawn(type, x, z, y = 15, o = {}) {
    if (x === undefined) for (let i = 0; i < 24; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 9; x = Math.cos(a) * r; z = Math.sin(a) * r * 0.66 + 1.5; if (z > -3.6 && Math.hypot(x - this.bogus.x, z - this.bogus.z) > 2.4 && !this.objs.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1.1)) break; }
    const md = model(type.m, type.size), h = md.dim.clone().multiplyScalar(0.5); const tnt = type === TNT, gold = !tnt && !o.plain && Math.random() < 0.035 + this.s.lv.drop * 0.006;
    const mat = tnt ? (this.tntMat ||= Object.assign(md.mat.clone(), { color: new THREE.Color(1.6, 0.45, 0.35), emissive: new THREE.Color(0xff3010) })) : gold ? (this.goldMat ||= new THREE.MeshPhongMaterial({ map: null, color: 0xffc53a, emissive: 0xb06a00, emissiveIntensity: 0.75, specular: 0x6a5020, shininess: 40 })) : md.mat;
    const m = new THREE.Mesh(md.geo, mat); m.castShadow = m.receiveShadow = true; this.scene.add(m);
    const body = this.phys.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinvel(0, -7, 0).setAngvel({ x: rand(-1.5, 1.5), y: rand(-2, 2), z: rand(-1.5, 1.5) }).setRotation(_q.setFromEuler(_e.set(0, rand(0, TAU), 0))).setAngularDamping(0.9).setLinearDamping(0.12));
    this.phys.createCollider(RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z).setRestitution(0.22).setFriction(0.8).setDensity(1).setCollisionGroups(this.G.obj), body);
    const hp = type.hp * Math.pow(HPK, this.st) * (this.s.ng ? 1 + this.s.ng * 0.4 : 1);
    const q = { type, m, mat, md, body, hp, max: hp, x, y, z, r: Math.max(h.x, h.z), hy: h.y, half: h, flash: 0, sq: new Spring(1, 320, 12), gold, tnt, vy: -7, air: true, born: this.time, mass: body.mass() };
    this.objs.push(q); return q;
  }
  removeObj(o) { const i = this.objs.indexOf(o); if (i < 0) return; this.objs.splice(i, 1); this.phys.removeRigidBody(o.body); this.scene.remove(o.m); o.dead = true; }
  spawnRandom() {
    const st = this.st, pool = TYPES.filter((t) => t.st <= st && t.st >= st - 2); const w = pool.map((t) => (t.st === st ? 3 : t.st === st - 1 ? 1.6 : 0.7)); let r = rand(0, w.reduce((a, b) => a + b, 0)), t = pool[0]; for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) { t = pool[i]; break; } }
    if (this.s.kills > 9 && Math.random() < 0.12) t = TNT; return this.spawn(t);
  }

  // ——— Celowanie ———
  setMouse(nx, ny) { this.mouse.x = nx; this.mouse.y = ny; this.mouse.on = true; }
  pickTarget() {
    this.ray.setFromCamera(this.mouse, this.camera); const r = this.ray.ray; let best = null, bt = 1e9;
    const test = (p, rad, ref, kind, bias = 0) => { const t = _v.copy(p).sub(r.origin).dot(r.direction) + bias; if (r.distanceToPoint(p) < rad && t < bt) { bt = t; best = { ref, kind, p: p.clone() }; } };
    for (const o of this.objs) test(_w.set(o.x, o.m.position.y + 0 * o.hy + (o.cy || 0), o.z), Math.max(o.r, o.hy) * 0.92 + 0.12, o, 'obj');
    for (const b of this.bugs) test(_w.set(b.x, b.y + 0.4 * b.size, b.z), b.size * 0.62 + 0.25, b, 'bug', -1);
    if (this.boss) test(_w.set(this.boss.x, this.boss.y + this.boss.size * 0.4, this.boss.z), this.boss.size * 0.6, this.boss, 'boss', -2);
    if (this.button) test(_w.set(this.button.x, 0.9, this.button.z), 1.8, this.button, 'button', -3);
    const g = V(); const hit = r.direction.y < -0.01 ? r.origin.y / -r.direction.y : 1e9; g.copy(r.origin).addScaledVector(r.direction, Math.min(hit, 200));
    if (best && best.kind !== 'obj') return { ...best, g };
    if (!best) { const p = _w.set(this.bogus.x, 2.2, this.bogus.z); if (r.distanceToPoint(p) < 1.35) return { kind: 'bogus', ref: this.bogus, p: p.clone(), g }; }
    if (best) return { ...best, g };
    const pr = this.world.propAt(r); if (pr) return { kind: 'prop', ref: pr.p, p: V(pr.p.x, 0.6, pr.p.z), g };
    const box = (this.mbox ||= new THREE.Box3(V(-6.3, 0, -9.8), V(6.3, 6.9, -7.2))), hp = r.intersectBox(box, V()); if (hp) return { kind: 'main', p: hp, g };
    for (const c of this.world.clouds) if (r.distanceToPoint(c.m.position) < c.s * 0.36) return { kind: 'cloud', ref: c, p: c.m.position.clone(), g };
    const d = Math.hypot(g.x, g.z); if (d > ISLAND_R) return { kind: 'sea', p: g.clone(), g };
    // Lekkie wspomaganie: klik tuż obok i tak trafia.
    let near = null, nd = 0.75; for (const o of [...this.objs, ...this.bugs]) { const q = Math.hypot(o.x - g.x, o.z - g.z) - (o.r || o.size * 0.5); if (q < nd && (o.y || 0) < 3) { nd = q; near = o; } }
    if (near) return { kind: near.type ? 'obj' : 'bug', ref: near, p: V(near.x, 0.7, near.z), g };
    return { kind: 'ground', p: g.clone(), g };
  }
  targetPos(t, out = V()) {
    const o = t.ref;
    if (t.kind === 'obj' && !o.dead) return out.set(o.x, Math.max(0.5, o.y + o.hy * 0.5), o.z);
    if (t.kind === 'bug' && !o.dead) return out.set(o.x, o.y + 0.5 * o.size, o.z);
    if (t.kind === 'boss') return out.set(o.x, o.size * 0.62, o.z).addScaledVector(_v.copy(this.camera.position).sub(out).setY(0).normalize(), o.size * 0.3);
    if (t.kind === 'button') return out.set(o.x, 1.2, o.z); if (t.kind === 'ground') return out.copy(t.p).setY(this.tiles.y(t.p.x, t.p.z) + 0.3); return out.copy(t.p);
  }

  // ——— Wejście ———
  press() {
    if (!this.started) return; const m = this.mouse; m.down = true; m.t = 0; m.charged = false; this.auto = 0; this.s.clicks++;
    this.click(this.pickTarget()); this.cur.sq.kick(-9);
  }
  release() { const m = this.mouse; if (!m.down) return; m.down = false; if (this.bogus.charge) this.fireMega(); }
  click(t, turboShot) {
    const b = this.bogus, pos = this.targetPos(t), sz = this.fistSize * (this.turbo > 0 ? 1.25 : 1); this.audio.swing(this.panOf(pos));
    if (t.kind === 'sea') { b.punch(pos.setY(-1.2), sz, () => this.hitSea(pos)); return; }
    if (t.kind === 'cloud') { b.punch(pos, sz * 1.6, () => { for (let i = 0; i < 26; i++) this.fx.puff(pos.x + rand(-2, 2), pos.y + rand(-1, 1), pos.z + rand(-1, 1), { vx: rand(-5, 5), vy: rand(-3, 4), r: rand(0.4, 1), col: 0xffffff, life: rand(0.5, 1) }); this.audio.play('thunder', { vol: 0.5, rate: 1.3, gap: 0.5 }); this.fx.text('Bum!', pos.x, pos.y, pos.z, { size: 1.8 }); this.cardsAt(pos.x, pos.y, pos.z, 4, this.valBase() * 2); t.ref.x -= 200; setTimeout(() => { t.ref.x = -45 - this.world.t * 0.35; }, 6000); this.shake(0.3); }); return; }
    if (t.kind === 'main') { b.punch(pos, sz, () => this.hitMain(pos)); return; }
    if (t.kind === 'bogus') { this.poke(); return; }
    b.punch(pos, sz, () => { if (t.ref && !t.ref.dead && (t.kind === 'obj' || t.kind === 'bug')) this.targetPos(t, pos); this.strike(pos, { t, turboShot }); });
    this.moveBogus(pos); const extra = this.s.lv.multi + (this.turbo > 0 ? 2 : 0); if (extra) this.extraFists(pos, extra, t.ref);
  }
  moveBogus(p) { const b = this.bogus, d = Math.hypot(p.x - b.x, p.z - b.z); if (d > 4.6) { const k = (d - 3.4) / d; b.goal.set(clamp(b.x + (p.x - b.x) * k, -7.5, 7.5), 0, clamp(b.z + (p.z - b.z) * k, -3.2, 5.5)); } }
  extraFists(pos, n, not) {
    const c = [...this.bugs, ...this.objs].filter((o) => o !== not && !o.dead && (o.y || 0) < 5).sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z));
    for (let i = 0; i < Math.min(n, 6); i++) { let o = c[i]; if (!o && this.boss) o = this.boss; if (!o) break; this.after(0.045 * (i + 1), () => { if (o.dead) return; const p = V(o.x + (o === this.boss ? rand(-1, 1) : 0), Math.max(0.5, (o.y || 0) + 0.6), o.z); this.bogus.punch(p, this.fistSize * 0.85, () => { if (!o.dead) p.set(o.x, Math.max(0.5, (o.y || 0) + 0.6), o.z); this.strike(p, { k: 0.7, minor: true }); }); }); }
  }
  after(t, fn) { this.queue.push({ t, fn }); }

  fireMega() {
    const b = this.bogus, a = b.charge, k = a.k; this.audio.charge(0); if (k < 0.12) { b.cancelCharge(); return; }
    this.audio.swing(0); b.releaseCharge((q) => { const p = q.target.clone(); p.y = 0.4; this.strike(p, { mega: k }); });
  }

  // ——— TRAFIENIE: tu mieszka cała frajda ———
  strike(p, { t, k = 1, minor = false, mega = 0, turboShot = false } = {}) {
    const crit = !mega && !minor && Math.random() < 0.07 + this.s.lv.coffee * 0.012; const L = this.s.lv.fist;
    let dmg = this.dmg * k * (crit ? 3 : 1), rad = this.radius * (minor ? 0.8 : 1) * (this.turbo > 0 ? 1.25 : 1) * (crit ? 1.35 : 1), pw = 0.55 + L * 0.06 + (crit ? 0.6 : 0);
    if (mega) { dmg = this.dmg * (2 + 9 * mega); rad = this.radius * (1.2 + 1.7 * mega); pw = 1.1 + mega * (1.4 + L * 0.05); }
    if (minor) pw *= 0.6;
    let hits = 0, kills = 0; const pan = this.panOf(p); const arcFrom = [];
    for (const o of [...this.objs]) {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) - o.r * 0.75; if (d > rad || Math.abs(o.y - p.y) > 2.6 + o.hy + (mega ? 2 : 0)) continue;
      const f = 1 - clamp(d / rad) * 0.55; hits++; arcFrom.push(o); const air = o.air && o.y > o.hy + 0.9;
      if (this.damageObj(o, dmg * f, { crit, air, pw })) kills++; else this.fling(o, dx, dz, (4 + pw * 4.5) * f);
    }
    for (const b of [...this.bugs]) { const d = Math.hypot(b.x - p.x, b.z - p.z) - b.size * 0.4; if (d < rad) { hits++; arcFrom.push(b); if (this.damageBug(b, dmg * (1 - clamp(d / rad) * 0.4))) kills++; } }
    if (this.boss) { const B = this.boss, d = Math.hypot(B.x - p.x, B.z - p.z) - B.size * 0.55; if (d < rad) { hits++; this.damageBoss(dmg * (mega ? 0.75 : 1), p, crit || mega > 0.6); } }
    if (this.button && Math.hypot(this.button.x - p.x, this.button.z - p.z) < rad + 1.4) { this.pressButton(); hits++; }
    for (const s of this.sh) { const q = s.body.translation(), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < rad + 1) { const f = (4 + pw * 4) / (0.6 + d); s.body.setLinvel({ x: dx * f, y: rand(4, 8) * Math.min(2, pw + 0.4), z: dz * f }, true); s.life = Math.max(s.life, 1); } }

    // Reakcja świata: im większe pw, tym więcej wszystkiego.
    const gy = this.tiles.y(p.x, p.z), onG = p.y < 3; const X = this.fx;
    if (onG) {
      this.tiles.hit(p.x, p.z, 0.5 + pw * 0.75, rad * (mega ? 1.15 : 1.25)); this.world.push(p.x, p.z, clamp(pw * 0.8, 0.4, 2)); this.world.poke(p.x, p.z, pw, rad); X.dust(p.x, p.z, Math.round(5 + pw * 8), 0.6 + pw * 0.45); X.ring(p.x, p.z, rad * 1.5, mega ? 0xffb347 : 0xffe9b8, 0.3 + pw * 0.08);
      if (mega) { X.crack(p.x, p.z, rad * 1.05); X.ring(p.x, p.z, rad * 2.6, 0xffffff, 0.5, 0.7); this.world.seaPulse(mega); for (let i = 0; i < 14 * mega; i++) { const a = rand(0, TAU); X.bit(p.x + Math.cos(a) * rad * 0.6, gy + 0.2, p.z + Math.sin(a) * rad * 0.6, { vx: Math.cos(a) * rand(2, 6), vz: Math.sin(a) * rand(2, 6), vy: rand(7, 15), r: rand(0.14, 0.36), col: pick([0x8d6a52, 0x7a5a45, 0xa9b95a]), life: 1.4 }); } }
    }
    const cy = Math.max(p.y, gy + 0.5);
    if (hits) { X.pop(p.x, cy, p.z, rad * (crit ? 0.8 : 0.42), crit ? 0xfff0a0 : 0xffffff, 0.06 + pw * 0.012, 0.9); X.sparkBurst(p.x, cy, p.z, Math.round((minor ? 4 : 9) + pw * 9), crit ? 0xffe066 : 0xffb050, 7 + pw * 5); this.world.punchLight.position.set(p.x, 2, p.z); this.world.punchLight.intensity = Math.max(this.world.punchLight.intensity, 9 + pw * 16); }
    const nd = _v.copy(p).project(this.camera); this.post.ripple(nd, clamp((hits ? 0.35 : 0.18) + pw * 0.34, 0, 1.7) * (minor ? 0.4 : 1) * this.shakeK); this.post.aberr = Math.max(this.post.aberr, (hits ? 0.01 : 0) + (pw - 0.4) * 0.028 * this.shakeK);
    this.shake((hits ? 0.16 : 0.07) + pw * 0.15 * (minor ? 0.4 : 1)); if (!minor) { this.kick.kick(-(hits ? 2.4 : 1) * (0.5 + pw)); this.kx.kick(clamp(p.x / 12, -1, 1) * pw * 1.2); this.fov.kick(-(6 + pw * 11)); }
    this.audio.impact(pw * (minor ? 0.5 : 1), this.combo, pan, hits > 0); if (pw > 1.5) this.audio.dip(0.3);
    if (crit && hits) { this.audio.crit(); X.text('Krytyk!', p.x, cy + 1.6, p.z, { size: 1.05, col: 0xffe14d, life: 0.9 }); this.stop = Math.max(this.stop, 0.07); }
    else if (kills) this.stop = Math.max(this.stop, mega ? 0.1 : turboShot || minor ? 0 : 0.026 + Math.min(kills, 4) * 0.008);
    if (mega && kills > 2) { X.text(kills > 7 ? 'Demolka!' : 'Łubudu!', p.x, cy + 2.6, p.z, { size: 1.5, col: 0xff9a4d, life: 1.2, vx: 0 }); this.post.doFlash(0.22, 0xffe2b0); }
    if (hits) { this.addCombo((minor ? 0 : 1) + kills); this.zapFrom(arcFrom, dmg * 0.55); if (!minor && this.bogus.mood === 'ok') this.bogus.setMood(crit || mega ? 'wow' : 'joy', 0.35); }
    return kills;
  }
  fling(o, dx, dz, s) { const l = Math.hypot(dx, dz) + 0.4, m = o.mass, k = Math.min(1, 1.25 / Math.sqrt(Math.max(1, m * 0.35))); o.body.applyImpulse({ x: (dx / l * s * 0.8 + rand(-1, 1)) * m * k, y: (5 + s * 0.55) * m * k, z: (dz / l * s * 0.8 + rand(-1, 1)) * m * k }, true); const a = m * 0.5 * o.r * o.r * k; o.body.applyTorqueImpulse({ x: rand(-6, 6) * a, y: rand(-3, 3) * a, z: rand(-6, 6) * a }, true); o.sq.kick(-9); o.flash = 0.07; o.air = true; }
  damageObj(o, d, { crit, air, pw = 0.5 } = {}) {
    if (o.dead) return false; o.hp -= d; if (o.hp > 0.001) { o.sq.kick(-9); o.flash = 0.07; this.audio.play(o.type.mat === 'squish' ? 'thud' : o.type.mat, { vol: 0.35, rate: 1.35, pan: this.panOf(o) }); this.fx.burst(o.x, o.y, o.z, 4, 0xe8d2a8, 0.7, 4); return false; }
    this.breakObj(o, { crit, air, pw }); return true;
  }
  breakObj(o, { crit, air, pw = 0.5 } = {}) {
    const { x, y, z } = o, big = clamp((o.type.size - 1.2) / 2.5); this.removeObj(o); this.s.kills++;
    const list = shards(o.md, o.type.n), q = _q.copy(o.m.quaternion), v = o.body0 || { x: 0, z: 0 }; const mat = o.gold ? this.goldMat : null;
    for (const s of list) {
      if (this.sh.length > 110) this.dropShard(this.sh[0]); const m = new THREE.Mesh(s.geo, mat || s.mat); m.castShadow = true; const c = _w.copy(s.c); c.y -= o.hy; c.applyQuaternion(q); const w = c.clone(); m.position.set(x + w.x, y + w.y, z + w.z); m.quaternion.copy(q); this.scene.add(m);
      const sp = rand(3.5, 7) * (0.8 + pw * 0.4), l = Math.hypot(w.x, w.z) + 0.25; const b = this.phys.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(m.position.x, Math.max(0.2, m.position.y), m.position.z).setRotation(q).setLinvel(w.x / l * sp + rand(-1.5, 1.5) + v.x * 0.3, rand(4, 9) * (0.8 + pw * 0.25), w.z / l * sp + rand(-1.5, 1.5) + v.z * 0.3).setAngvel({ x: rand(-11, 11), y: rand(-11, 11), z: rand(-11, 11) }));
      this.phys.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.05, s.h.x * 0.75), Math.max(0.05, s.h.y * 0.75), Math.max(0.05, s.h.z * 0.75)).setRestitution(0.42).setFriction(0.6).setCollisionGroups(this.G.shard), b); this.sh.push({ m, body: b, life: rand(1.3, 2.4) });
    }
    const X = this.fx, dustc = { wood: 0xe8c89a, metal: 0xd8d8d0, glass: 0xdff4f0, rock: 0xd8c4b4, squish: 0xff8a5c }[o.type.mat]; for (let i = 0; i < 7 + big * 9; i++) X.puff(x + rand(-1, 1) * o.r, y + rand(-0.5, 0.8), z + rand(-1, 1) * o.r, { vx: rand(-4, 4), vy: rand(0, 4), vz: rand(-4, 4), r: rand(0.22, 0.5) * (1 + big * 0.8), col: dustc, life: rand(0.35, 0.8), drag: 4 });
    X.burst(x, y, z, 9 + big * 8, o.gold ? [0xffd24a, 0xfff0a0] : [dustc, 0xffffff, 0xc98f5a], 1 + big * 0.4, 6 + pw * 2); if (big > 0.55) { this.tiles.hit(x, z, 0.7 + big, 3 + big * 2); this.shake(0.22 * big); }
    this.audio.break(o.type.mat, this.panOf({ x }), big); if (o.type.mat === 'squish') X.gooBurst(x, y, z, 12, 0xe5432e, 1);
    let v2 = this.valBase() * o.type.val * (air ? 2 : 1) * (o.gold ? 10 : 1); if (air) X.text('W locie ×2', x, y + 1.4, z, { size: 0.72, col: 0x9be8ff, life: 0.9 });
    if (o.gold) { this.audio.crit(); this.audio.play('bell', { vol: 0.5 }); X.text('Złoto!', x, y + 2, z, { size: 1.25, col: 0xffd24a, life: 1.2, vx: 0 }); X.sparkBurst(x, y, z, 34, 0xffd24a, 13); X.ring(x, z, 4.5, 0xffd24a, 0.6, 1.4); this.shake(0.25); }
    this.cardsAt(x, y, z, clamp(Math.round(2 + o.type.val * 1.1 + (o.gold ? 12 : 0)), 3, 20), v2); this.progress(o.type.pts); this.addCoffee(0.017 + o.type.pts * 0.004);
    if (o.tnt) this.after(0.08, () => this.explode(x, y, z)); this.checkHints();
  }
  dropShard(s) { const i = this.sh.indexOf(s); if (i < 0) return; this.sh.splice(i, 1); this.phys.removeRigidBody(s.body); this.scene.remove(s.m); }
  explode(x, y, z, pw = 1) {
    const X = this.fx, R = 3.5 + this.s.lv.fist * 0.12; X.pop(x, y + 0.5, z, R * 0.95, 0xffd080, 0.13, 2); for (let i = 0; i < 26; i++) { const a = rand(0, TAU), s = rand(1, 8); X.puff(x, y + 0.4, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(1, 8), r: rand(0.4, 0.95), col: pick([0xff8a3a, 0xffc04a, 0xff5a2a, 0x5a4640, 0x7a625a]), life: rand(0.35, 0.95), drag: 3.5 }); }
    X.sparkBurst(x, y + 0.5, z, 40, 0xffa040, 17); X.ring(x, z, R * 1.7, 0xff9a40, 0.42, 1.5); X.crack(x, z, R * 0.7); this.tiles.hit(x, z, 1.9 * pw, R * 1.1); this.world.push(x, z, 2); this.world.poke(x, z, 1.6, R); this.world.seaPulse(0.6);
    this.audio.play('boom', { vol: 0.95, rate: rand(1.05, 1.3), gap: 0.05 }); this.audio.play('slam', { vol: 0.6, rate: 0.8, pan: this.panOf({ x }) }); this.audio.dip(0.3); this.post.ripple(_v.set(x, y, z).project(this.camera), 1.2 * this.shakeK); this.post.aberr = Math.max(this.post.aberr, 0.045 * this.shakeK); this.post.doFlash(0.13, 0xffb870); this.shake(0.4); this.world.punchLight.position.set(x, 2, z); this.world.punchLight.intensity = 55; this.stop = Math.max(this.stop, 0.035);
    let n = 0; const D = this.dmg * 3; for (const o of [...this.objs]) { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) - o.r * 0.6; if (d < R && o.y < 6) { if (o.tnt) { o.hp = 0; this.after(0.07 + d * 0.03, () => { if (!o.dead) this.breakObj(o, { pw: 1.2 }); }); n++; } else if (this.damageObj(o, D * (1 - clamp(d / R) * 0.5), { pw: 1.2 })) n++; else this.fling(o, dx, dz, 13); } }
    for (const b of [...this.bugs]) if (Math.hypot(b.x - x, b.z - z) < R + 0.4 && this.damageBug(b, D)) n++; if (this.boss && Math.hypot(this.boss.x - x, this.boss.z - z) < R + this.boss.size * 0.5) this.damageBoss(D, V(x, 1, z), true);
    if (n) this.addCombo(n); if (n >= 3) X.text(`Reakcja ×${n}!`, x, y + 2.6, z, { size: 1.15, col: 0xffa04d, life: 1.1, vx: 0 });
  }
  zapFrom(list, dmg) {
    const n = this.s.lv.arc; if (!n || !list.length) return; let from = list[0], D = dmg * (0.7 + n * 0.08); const seen = new Set(list); let p = V(from.x, Math.max(0.6, from.y || 0.6), from.z);
    for (let i = 0; i < 1 + n; i++) {
      let best = null, bd = 3.6 + n * 0.35; for (const o of [...this.bugs, ...this.objs]) { if (seen.has(o) || o.dead) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd && (o.y || 0) < 7) { bd = d; best = o; } } if (!best) break;
      seen.add(best); const a = p.clone(), o = best, q = V(o.x, Math.max(0.5, o.y || 0.5), o.z); p = q;
      this.after(0.035 + i * 0.045, () => { this.fx.bolt(a, q, 0.07 + n * 0.012); this.fx.sparkBurst(q.x, q.y, q.z, 7, 0x8fe8ff, 8); this.fx.pop(q.x, q.y, q.z, 0.8, 0x9be8ff, 0.09, 1.4); this.audio.zap(); if (o.dead) return; if (o.type) { if (this.damageObj(o, D, { pw: 0.5 })) this.addCombo(1); else this.fling(o, rand(-1, 1), rand(-1, 1), 4); } else if (this.damageBug(o, D)) this.addCombo(1); });
    }
  }
  valBase() { return Math.pow(VALK, this.st) * this.mult * (this.turbo > 0 ? 2 : 1) * (1 + this.s.ng); }

  hitSea(p) { this.world.splash(p.x, p.z, 1); this.fx.splash(p.x, p.z, 1); this.audio.play('splash', { vol: 0.8, pan: this.panOf(p) }); this.shake(0.12); this.post.ripple(_v.copy(p).project(this.camera), 0.4); if (Math.random() < 0.16) { this.cardsAt(p.x, 0, p.z, 5, this.valBase() * 3); this.fx.text(pick(['Złów-ka!', 'Karta z morza!', 'Bul bul!']), p.x, 1, p.z, { size: 0.9, col: 0xbff4ff, life: 1.1 }); } }
  hitMain(p) { this.main.hit(0.7); this.shake(0.22); this.audio.play('metal', { vol: 0.7, rate: 0.8, pan: this.panOf(p) }); this.audio.impact(0.6, this.combo, this.panOf(p), true); this.fx.sparkBurst(p.x, p.y, p.z + 0.3, 14, 0xffc060, 8); this.fx.pop(p.x, p.y, p.z + 0.2, 0.9); this.post.ripple(_v.copy(p).project(this.camera), 0.5); this.mainPokes = (this.mainPokes || 0) + 1; if (this.mainPokes % 6 === 0) { this.say(pick(['Delikatnie, to antyk!', 'Tak się naprawiało w sześćdziesiątym czwartym.', 'Uderz w bok. Zawsze działa.'])); this.cardsAt(p.x, p.y, p.z + 0.5, 6, this.valBase() * 3); } }
  poke() { const b = this.bogus; b.sq.kick(-7); b.hop.kick(7); b.lz.kick(rand(-6, 6)); b.setMood('wow', 0.8); b.dizzy = 0.7; this.audio.play('spring', { vol: 0.5, rate: rand(0.9, 1.4) }); this.shake(0.1); for (let i = 0; i < 8; i++) this.fx.puff(b.x + 1.6, 2.4, b.z + 0.5, { vx: rand(-2, 3), vy: rand(3, 7), vz: rand(-1, 3), g: 18, drag: 0.5, r: rand(0.06, 0.13), col: 0x6a3a22, grow: 1, life: 0.7 }); this.poked = (this.poked || 0) + 1; if (this.poked % 2) this.say(pick(LINES.poke)); if (this.poked === 10) { this.cardsAt(b.x, 3, b.z, 14, this.valBase() * 15); this.say('Dobra, dobra! Masz i nie łaskocz!'); } }

  // ——— Karty ———
  initCards() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 80; const g = cv.getContext('2d'); g.fillStyle = '#3a2a26'; g.fillRect(0, 0, 128, 80); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(24, 6); g.lineTo(122, 6); g.lineTo(122, 74); g.lineTo(6, 74); g.lineTo(6, 24); g.fill(); g.fillStyle = '#3a2a26'; for (const [x, y] of [[26, 34], [42, 50], [58, 22], [58, 50], [74, 34], [90, 22], [90, 50], [104, 34]]) g.fillRect(x, y, 8, 14);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; this.cardMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.33, 0.03), new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffe0a0, emissiveIntensity: 0.22 }), 420); this.cardMesh.frustumCulled = false; this.cardMesh.castShadow = true; this.cardMesh.setColorAt(0, _c.set(0xffffff)); this.scene.add(this.cardMesh);
  }
  cardsAt(x, y, z, n, value) {
    const each = Math.max(1, value) / n; if (this.cards.length + n > 400) { this.gain(value); return; }
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(1.5, 5.5); this.cards.push({ x, y: Math.max(y, 0.5), z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(6, 12), v: each, t: 0, d: rand(0.42, 0.85), rx: rand(0, 6), ry: rand(0, 6), sp: rand(6, 13), c: pick([0xf2debb, 0xfff1d6, 0xf7c561, 0xf3b27a]) }); }
    if (value >= 1.5) this.fx.text('+' + fmt(value), x, y + 0.8, z, { size: 0.62, col: 0xfff1d6, life: 0.75 });
  }
  gain(v) { this.s.cards += v; this.s.total += v; }
  updateCards(dt) {
    const t = this.bogus.belly(_w); let k = 0; const M = this.cardMesh; let got = 0;
    for (let i = this.cards.length - 1; i >= 0; i--) {
      const c = this.cards[i]; c.t += dt;
      if (c.t < c.d) { c.vy -= 24 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < 0.25 && c.x * c.x + c.z * c.z < 175) { c.y = 0.25; c.vy *= -0.45; c.vx *= 0.7; c.vz *= 0.7; } }
      else { const dx = t.x - c.x, dy = t.y - c.y, dz = t.z - c.z, d = Math.hypot(dx, dy, dz), q = c.t - c.d, sp = 5 + q * 62; if (d < 0.5 + sp * dt || q > 1.5) { this.gain(c.v); got++; this.cards.splice(i, 1); if (Math.random() < 0.4) this.fx.spark(t.x, t.y, t.z, { vx: rand(-3, 3), vy: rand(1, 5), vz: rand(1, 4), life: 0.25 }); continue; } const f = 1 - Math.exp(-11 * dt); c.vx = lerp(c.vx, dx / d * sp, f); c.vy = lerp(c.vy, dy / d * sp + (q < 0.25 ? 5 : 0), f); c.vz = lerp(c.vz, dz / d * sp, f); c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; }
      c.rx += c.sp * dt; c.ry += c.sp * 0.7 * dt; if (k < 420) { M.setMatrixAt(k, _m.compose(_v.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.rx, c.ry, 0)), _s.setScalar(Math.min(1, c.t * 9)))); M.setColorAt(k, _c.set(c.c)); k++; }
    }
    M.count = k; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; if (got) { this.audio.card(); this.bogus.pulse.kick(Math.min(0.9, 0.3 + got * 0.1)); this.ui.cardPop(); }
  }

  // ——— Kombo, kawa, postęp ———
  addCombo(n) {
    const a = this.combo; this.combo += n; this.comboT = 2.8; this.s.best = Math.max(this.s.best, this.combo); this.ui.combo(this.combo, this.mult);
    for (let i = 0; i < SHOUT.length; i++) if (a < SHOUT[i][0] && this.combo >= SHOUT[i][0]) { this.audio.milestone(i); this.ui.shout(SHOUT[i][1], `kombo ${SHOUT[i][0]}`); const b = this.bogus; this.fx.confetti(b.x, 3.5, b.z, 24 + i * 16, 0.7 + i * 0.07); this.fx.ring(b.x, b.z, 5 + i, 0xffc861, 0.6); this.tiles.hit(b.x, b.z, 0.5 + i * 0.12, 4); b.setMood('joy', 1); }
  }
  addCoffee(x) { if (this.turbo > 0 || !this.started) return; const a = this.coffee; this.coffee = Math.min(1, a + x * (1 + this.s.lv.coffee * 0.14)); if (a < 1 && this.coffee >= 1) { this.audio.play('ui_open', { vol: 0.6 }); this.ui.coffeeReady(); this.say('Kawa gotowa. Spacja!'); } }
  startTurbo() {
    if (this.coffee < 1 || this.turbo > 0 || this.phase === 'win' || !this.started) return false; this.coffee = 0; const b = this.bogus; b.sip = 0.65; this.audio.slurp();
    this.after(0.6, () => { if (this.phase === 'win') return; this.turboMax = this.turbo = 7 + this.s.lv.coffee * 0.7; this.s.turbos = (this.s.turbos || 0) + 1; this.audio.powerUp(); this.audio.play('boom', { vol: 0.9 }); this.ui.turbo(true); this.ui.shout('TURBO KAWA', 'przytrzymaj myszkę!'); this.post.doFlash(0.5, 0xffb050); this.post.ripple(_v.set(b.x, 2, b.z).project(this.camera), 1.6); this.shake(0.7); this.tiles.hit(b.x, b.z, 2, 5); this.fx.ring(b.x, b.z, 12, 0xff9a40, 0.7, 1.5); this.fx.sparkBurst(b.x, 2.5, b.z, 60, 0xffa040, 18); for (const o of this.objs) if (o.y < 3) this.fling(o, o.x - b.x, o.z - b.z, 7); for (let i = 0; i < 6; i++) this.after(i * 0.12, () => this.spawnRandom()); }); return true;
  }
  progress(p) {
    if (this.phase !== 'play' || this.s.stage >= 5) return; const S = STAGES[this.s.stage], n = this.need(); this.s.pts = Math.min(n, this.s.pts + p); if (this.s.pts >= n) this.startBoss(S);
  }
  need() { return STAGES[this.st].need * (1 + this.s.ng * 0.25); }
  startBoss(S) {
    this.phase = 'boss'; const i = this.s.stage, a = rand(0.35, 0.65) * Math.PI, size = 3.1 + i * 0.42; const v = makeBug(S.col, true); v.g.scale.setScalar(size); this.scene.add(v.g); const side = Math.random() < 0.5 ? -1 : 1;
    const perHit = this.dmg * (1 + this.s.lv.multi * 0.55); const hp = perHit * (20 + i * 7); this.boss = { v, x: side * Math.sin(a) * 15.5, z: 6.5, y: -3, size, hp, max: hp, t: 0, stage: i, name: S.boss, stun: 0, sx: side, r: size * 0.5, hop: 0, rage: 0, vx: 0, vz: 0 };
    this.ui.boss(S.boss); this.main.scr.mode = 'boss'; this.main.scr.title = S.boss; this.audio.play('thunder', { vol: 0.8 }); this.audio.play('gong', { vol: 0.5, rate: 0.6 }); this.shake(0.6); this.after(1.5, () => this.say(LINES.boss[i])); this.bogus.setMood('mad', 3); this.fx.splash(this.boss.x * 0.97, this.boss.z, 2.4); this.world.splash(this.boss.x, this.boss.z, 1.8); this.save();
  }
  damageBoss(d, p, heavy) {
    const B = this.boss; if (!B || B.dead) return; B.hp -= d; B.v.sq.kick(heavy ? -8 : -4.5); if (heavy || !(B.flash > -0.1)) B.flash = 0.045; const dx = B.x - p.x, dz = B.z - p.z, l = Math.hypot(dx, dz) + 0.3; B.vx += dx / l * (heavy ? 6 : 1.8); B.vz += dz / l * (heavy ? 6 : 1.8); if (heavy) B.stun = Math.max(B.stun, 0.9);
    this.audio.squish(this.panOf(B), 1.7); this.audio.play('thud', { vol: 0.6, rate: 0.7 }); this.fx.gooBurst(p.x, Math.max(p.y, 1), p.z, heavy ? 18 : 8, B.v.shell, heavy ? 1.4 : 0.9); this.cardsAt(p.x, 2, p.z, heavy ? 5 : 2, this.valBase() * (heavy ? 3 : 1.2)); this.addCoffee(0.012); if (Math.random() < 0.13 && this.bugs.length < 12) this.spawnBug(B.x + rand(-1, 1), B.z + rand(-1, 1)); if (B.hp <= 0) this.killBoss();
  }
  killBoss() {
    const B = this.boss; B.dead = true; B.dt = 0; this.slow = 1.15; this.slowK = 0.28; this.phase = 'won'; this.audio.play('boom', { vol: 1, rate: 0.7 }); this.audio.play('squish', { vol: 1, rate: 0.5 }); this.audio.dip(0.1); this.post.doFlash(0.55, 0xfff0d0); this.shake(0.8); this.post.ripple(_v.set(B.x, 2, B.z).project(this.camera), 1.7);
  }
  burstBoss() {
    const B = this.boss, X = this.fx; this.scene.remove(B.v.g); this.boss = null; const i = B.stage;
    X.gooBurst(B.x, 2, B.z, 80, B.v.shell, 2.6); X.confetti(B.x, 2, B.z, 170, 1.2); X.sparkBurst(B.x, 2, B.z, 70, 0xffd060, 20); X.ring(B.x, B.z, 13, 0xffd890, 0.9, 1.6); X.pop(B.x, 2, B.z, 5, 0xffffff, 0.16, 2); for (let k = 0; k < 7; k++) X.goo.add({ x: B.x + rand(-3, 3), z: B.z + rand(-3, 3), r: rand(0.7, 1.7), a: rand(0, TAU), t: 0, life: 7, col: B.v.shell });
    this.tiles.hit(B.x, B.z, 3.2, 6); this.world.seaPulse(1); this.world.poke(B.x, B.z, 2, 7); this.shake(1); this.post.doFlash(0.6, 0xffe6c0); this.post.aberr = 0.1 * this.shakeK; this.audio.play('boom', { vol: 1, rate: 0.85, gap: 0 }); this.audio.play('rock', { vol: 0.8, rate: 0.6 }); this.audio.squish(0, 3);
    this.cardsAt(B.x, 2, B.z, 60, this.valBase() * (28 + i * 8)); this.addCombo(10); for (const b of [...this.bugs]) this.after(rand(0.1, 0.6), () => this.damageBug(b, 1e9));
    this.after(0.75, () => this.stageUp());
  }
  stageUp() {
    const i = this.s.stage; this.s.stage++; this.s.pts = 0; this.syncStage(); this.main.on[i] = 0; this.main.hit(1.6); this.audio.fanfare(); this.ui.boss(null); this.ui.stage(i + 1, STAGES[i].name); this.say(LINES.win[i], 3.5); const b = this.bogus; b.dance = 2.6; b.setMood('joy', 3); this.tiles.hit(0, -5.5, 2.6, 5); this.fx.ring(0, -5.5, 16, 0xffd890, 1, 1.4); this.post.doFlash(0.3, 0xfff0c0); this.coffee = Math.min(1, this.coffee + 0.25);
    for (let k = 0; k < 5; k++) this.after(0.15 + k * 0.17, () => { this.fx.confetti(rand(-6, 6), 6, -6.5, 34, 0.8); this.fx.sparkBurst(rand(-6, 6), 6, -7, 20, pick([0xffc04a, 0x8fffc0, 0xff7a4a]), 12); this.audio.play('thud', { vol: 0.5, rate: 1.4 }); });
    this.after(2.2, () => { if (this.s.stage >= 5) this.dropButton(); else this.phase = 'play'; this.save(); });
  }
  dropButton() { this.phase = 'button'; const v = makeButton(); this.button = { ...v, x: 0, z: 3.4, y: 18, vy: 0, down: 0, land: false }; v.g.position.set(0, 18, 3.4); this.scene.add(v.g); for (const o of [...this.objs]) if (Math.hypot(o.x, o.z - 3.4) < 4.6) this.after(0.8, () => { if (!o.dead) this.breakObj(o); }); this.bogus.goal.set(-4.5, 0, 1); this.main.scr.mode = 'button'; this.say('To ten guzik. Naciskaj!', 5); }
  pressButton() {
    const B = this.button; if (!B || !B.land || B.down) return; B.down = 1; this.phase = 'win'; this.s.done = true; this.turbo = 0; this.ui.turbo(false); this.slow = 0.7; this.slowK = 0.2; this.audio.play('clang', { vol: 1, rate: 0.6 }); this.audio.play('boom', { vol: 1, rate: 0.7 }); this.shake(1); this.post.doFlash(0.6); this.audio.powerUp(); this.ui.hud(false);
    this.after(0.5, () => { for (const o of this.objs) { o.body.setGravityScale(-0.35, true); o.body.setLinvel({ x: rand(-1, 1), y: rand(3, 7), z: rand(-1, 1) }, true); o.body.setAngvel({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) }, true); } this.tiles.hit(0, 3.4, 3, 7); });
    this.after(1.6, () => { this.audio.fanfare(); this.syncStage(); this.main.hit(2); this.bogus.dance = 9; this.bogus.setMood('joy', 9); this.say('HELLO, WORLD!', 7); this.post.doFlash(0.8, 0xfff2c8); this.shake(1); this.tiles.hit(0, 0, 3, 8); for (const o of [...this.objs]) this.after(rand(0.1, 2.2), () => { if (!o.dead) this.breakObj(o, { pw: 1.4 }); }); });
    for (let i = 0; i < 44; i++) this.after(1.9 + i * 0.22, () => this.firework()); this.after(5.4, () => { this.save(); this.ui.win(this.s); });
  }
  firework() { const x = rand(-19, 15), y = rand(10, 16), z = rand(-20, -12), col = pick([0xffc04a, 0xff6a4a, 0x7dffb8, 0x7ad4ff, 0xff8ad0, 0xffffff]); for (let i = 0; i < 64; i++) { const a = rand(0, TAU), e = Math.acos(rand(-1, 1)), s = rand(10, 15); this.fx.spark(x, y, z, { vx: Math.sin(e) * Math.cos(a) * s, vy: Math.cos(e) * s, vz: Math.sin(e) * Math.sin(a) * s, g: 5, drag: 2, col, r: 0.38, life: rand(1, 1.8), k: 1.8 }); } this.fx.ring(0, 0, 14, col, 0.5, 0.35); this.audio.play('boom', { vol: 0.4, rate: rand(1.3, 1.9), pan: x / 20, gap: 0.05 }); this.shake(0.1); }
  again() { const ng = this.s.ng + 1; this.ui.hud(true); this.reset(ng); this.save(); this.phase = 'play'; this.say('Wersja 2.0. Karty warte więcej!', 4); this.seed(); }
  stay() { this.ui.hud(true); this.phase = 'free'; if (this.button) { this.scene.remove(this.button.g); this.button = null; } this.say('To co, jeszcze trochę?'); this.save(); }

  // ——— Bugi ———
  spawnBug(x, z) {
    if (x === undefined) { const a = rand(-0.15, Math.PI + 0.15); x = Math.cos(a) * 14; z = Math.sin(a) * 13.6; if (z < 1) z = rand(1, 6); this.world.splash(x, z, 0.5); this.fx.splash(x, z, 0.35); }
    const r = Math.random(), st = this.st; const kind = r < 0.05 ? 'gold' : r < 0.25 && st > 0 ? 'big' : r < 0.5 ? 'fast' : 'norm'; const col = { gold: 0xffc53a, big: 0x7d5aa8, fast: 0x4fae6a, norm: 0xee7a35 }[kind], size = { gold: 0.95, big: 1.9, fast: 0.85, norm: 1.15 }[kind]; const v = makeBug(col); v.g.scale.setScalar(size); this.scene.add(v.g);
    const hp = Math.pow(HPK, st) * { gold: 1, big: 3, fast: 0.5, norm: 0.8 }[kind]; this.bugs.push({ v, kind, x, z, y: 0, size, hp, sp: { gold: 4.4, big: 1.3, fast: 3.2, norm: 1.9 }[kind], ph: rand(0, 9), yaw: 0, tx: rand(-5, 5), life: kind === 'gold' ? 9 : 1e9, vx: 0, vz: 0 });
  }
  removeBug(b) { const i = this.bugs.indexOf(b); if (i >= 0) { this.bugs.splice(i, 1); this.scene.remove(b.v.g); } b.dead = true; }
  damageBug(b, d) {
    if (b.dead) return false; b.hp -= d; b.v.sq.kick(-10); if (b.hp > 0) { this.audio.squish(this.panOf(b), b.size); b.flash = 0.06; return false; }
    this.removeBug(b); this.s.squashed++; const X = this.fx, pan = this.panOf(b); this.audio.squish(pan, b.size); X.gooBurst(b.x, 0.5, b.z, 14, b.v.shell, b.size * 1.05); X.burst(b.x, 0.5, b.z, 6, C.ink, 0.8, 6); X.pop(b.x, 0.5, b.z, b.size * 0.8, 0xffffff, 0.07);
    const g = b.kind === 'gold'; if (g) { X.text('Złoty bug!', b.x, 2, b.z, { size: 1.2, col: 0xffd24a, life: 1.2 }); this.audio.crit(); X.sparkBurst(b.x, 1, b.z, 30, 0xffd24a, 13); } this.cardsAt(b.x, 0.5, b.z, g ? 18 : b.kind === 'big' ? 6 : 3, this.valBase() * { gold: 16, big: 4, fast: 1.8, norm: 1.5 }[b.kind]); this.progress(b.kind === 'big' ? 2 : 1); this.addCoffee(0.022); return true;
  }
  updateBugs(dt) {
    let chew = 0;
    for (const b of [...this.bugs]) {
      b.life -= dt; let gx = b.tx, gz = -6.4; if (b.kind === 'gold') { const a = this.time * 0.9 + b.ph; gx = Math.cos(a) * 8; gz = Math.sin(a * 1.3) * 5 + 2.5; if (b.life < 0) { this.fx.dust(b.x, b.z, 8, 0.7); this.removeBug(b); continue; } }
      const dx = gx - b.x, dz = gz - b.z, d = Math.hypot(dx, dz); const w = Math.sin(this.time * 3 + b.ph) * 0.6; const tyaw = Math.atan2(dx, dz) + (d > 1.5 ? w : 0); b.yaw = angleDamp(b.yaw, tyaw, 8, dt);
      if (d > 0.5) { b.x += Math.sin(b.yaw) * b.sp * dt; b.z += Math.cos(b.yaw) * b.sp * dt; } else { chew++; b.chew = (b.chew || 0) + dt; if (Math.random() < dt * 4) { this.fx.sparkBurst(b.x, 0.8, b.z - 0.5, 4, 0xffd060, 5); this.main.hit(0.12); } }
      const e = Math.hypot(b.x, b.z); const gy = e > ISLAND_R - 0.3 ? -1.5 + clamp((ISLAND_R + 1 - e) / 1.3) * 1.3 : this.tiles.y(b.x, b.z); b.y = damp(b.y, gy, 18, dt); animBug(b.v, this.time + b.ph, 12 + b.sp * 6); const s = clamp(b.v.sq.step(dt), 0.4, 1.6), k = b.size; b.v.g.position.set(b.x, b.y, b.z); b.v.g.rotation.y = b.yaw; b.v.g.scale.set(k / Math.sqrt(s), k * s, k / Math.sqrt(s)); this.flashMat(b, b.v.body, dt);
    }
    if (chew && this.phase === 'play') { this.s.pts = Math.max(0, this.s.pts - chew * 0.35 * dt); this.chewT = (this.chewT || 0) - dt; if (this.chewT <= 0) { this.chewT = 12; this.say('Bugi gryzą kable! Rozgnieć je!'); } }
  }
  flashMat(o, m, dt) { if (o.flash > 0) { if (!o.keep) o.keep = m.material; m.material = WHITE; o.flash -= dt; if (o.flash <= 0) { m.material = o.keep; } } }
  updateBoss(dt) {
    const B = this.boss; if (!B) return; B.t += dt; const g = B.v.g;
    if (B.dead) { B.dt += dt; const k = clamp(B.dt / 0.34), s = B.size * (1 + k * 0.55); g.scale.set(s + rand(-0.2, 0.2) * k, s + rand(-0.2, 0.2) * k, s + rand(-0.2, 0.2) * k); g.position.x = B.x + rand(-0.15, 0.15); B.v.body.material = (B.dt * 30 | 0) % 2 ? WHITE : B.keep || B.v.body.material; if (k >= 1) this.burstBoss(); return; }
    B.stun -= dt; const tx = Math.sin(B.t * 0.5) * 5.5, tz = 1.5 + Math.cos(B.t * 0.37) * 3.2, dx = tx - B.x, dz = tz - B.z, d = Math.hypot(dx, dz); const sp = B.stun > 0 ? 0 : B.t < 1.6 ? 5 : 2.1 + B.stage * 0.25; if (d > 0.3) { B.x += dx / d * sp * dt; B.z += dz / d * sp * dt; } B.x += B.vx * dt; B.z += B.vz * dt; B.vx *= Math.exp(-6 * dt); B.vz *= Math.exp(-6 * dt); const e = Math.hypot(B.x, B.z); if (e > 10.5 && B.t > 2) { B.x *= 10.5 / e; B.z *= 10.5 / e; }
    B.yaw = angleDamp(B.yaw || 0, B.stun > 0 ? (B.yaw || 0) + 3 : Math.atan2(this.bogus.x - B.x, this.bogus.z - B.z + 6), 5, dt); B.y = damp(B.y, this.tiles.y(B.x, B.z), 6, dt); B.step = (B.step || 0) + dt * sp; if (B.step > 1.5) { B.step = 0; this.tiles.hit(B.x, B.z, 0.8, 2.8); this.shake(0.12); this.audio.play('thud', { vol: 0.5, rate: 0.6 }); this.fx.dust(B.x, B.z, 8, 0.9); for (const o of this.objs) if (Math.hypot(o.x - B.x, o.z - B.z) < B.size * 0.5 + o.r) this.breakObj(o, { pw: 0.8 }); }
    animBug(B.v, B.t, B.stun > 0 ? 30 : 9); const s = clamp(B.v.sq.step(dt), 0.45, 1.5); g.position.set(B.x, B.y, B.z); g.rotation.set(0, B.yaw, B.stun > 0 ? Math.sin(B.t * 40) * 0.08 : 0); g.scale.set(B.size / Math.sqrt(s), B.size * s, B.size / Math.sqrt(s)); if (B.flash <= 0) B.flash -= dt; this.flashMat(B, B.v.body, dt); this.main.scr.pct = clamp(B.hp / B.max);
  }

  // ——— Stażyści ———
  syncInterns() { const n = this.s.lv.intern; while (this.interns.length > n) this.scene.remove(this.interns.pop().g); while (this.interns.length < n) { const v = makeIntern(this.interns.length); this.scene.add(v.g); this.interns.push({ ...v, x: this.bogus.x + rand(-1, 1), z: this.bogus.z + 1, y: 6, vy: 0, yaw: 0, t: rand(0, 1), sq: new Spring(1, 280, 11), tgt: null, walk: 0 }); } }
  updateInterns(dt) {
    for (const n of this.interns) {
      n.t -= dt; if (!n.tgt || n.tgt.dead) { const c = [...this.bugs, ...this.objs].filter((o) => (o.y || 0) < 2.5 && !this.interns.some((m) => m !== n && m.tgt === o)); let bd = 99; n.tgt = null; for (const o of c) { const d = Math.hypot(o.x - n.x, o.z - n.z); if (d < bd) { bd = d; n.tgt = o; } } if (!n.tgt && this.boss) n.tgt = this.boss; }
      const o = n.tgt; let mv = 0; if (o) { const dx = o.x - n.x, dz = o.z - n.z, d = Math.hypot(dx, dz), reach = (o.r || o.size * 0.5) + 0.65; n.yaw = angleDamp(n.yaw, Math.atan2(dx, dz), 12, dt); if (d > reach) { mv = 1; const sp = 4.2 * (this.turbo > 0 ? 1.8 : 1); n.x += dx / d * sp * dt; n.z += dz / d * sp * dt; } else if (n.t <= 0) { n.t = this.turbo > 0 ? 0.35 : 0.85; n.lunge = 0.2; n.sq.kick(7); const D = this.dmg * 0.75; this.audio.play('thud', { vol: 0.3, rate: 1.7, pan: this.panOf(n) }); this.fx.pop(o.x, 0.8, o.z, 0.5); this.fx.sparkBurst(o.x, 0.8, o.z, 4, 0xffc060, 6); if (o === this.boss) this.damageBoss(D, V(n.x, 1, n.z), false); else if (o.type) { if (!this.damageObj(o, D)) this.fling(o, dx, dz, 3.5); } else this.damageBug(o, D); } }
      n.walk += mv * dt * 16; n.vy -= 30 * dt; n.y += n.vy * dt; const gy = this.tiles.y(n.x, n.z); if (n.y < gy) { if (n.vy < -4) n.sq.kick(-6); n.y = gy; n.vy = 0; } if (this.tiles.at(n.x, n.z)?.v > 4 && n.y < gy + 0.1) n.vy = 6; n.lunge = Math.max(0, (n.lunge || 0) - dt); const s = n.sq.step(dt); n.g.position.set(n.x, n.y + Math.abs(Math.sin(n.walk)) * 0.12, n.z); n.g.rotation.set(n.lunge * 3.5, n.yaw, Math.sin(n.walk) * 0.1); n.g.scale.set(1.15 / Math.sqrt(s), 1.15 * s, 1.15 / Math.sqrt(s)); n.legs[0].rotation.x = Math.sin(n.walk) * 0.8 * mv; n.legs[1].rotation.x = -Math.sin(n.walk) * 0.8 * mv;
    }
  }

  // ——— Celownik ———
  initCursor() { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false })); m.renderOrder = 8; const f = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, depthTest: false })); f.renderOrder = 7; this.scene.add(m, f); this.cur = { m, f, sq: new Spring(1, 300, 12) }; }
  updateCursor(dt, rdt) {
    if (!this.mouse.on) { this.cur.m.visible = this.cur.f.visible = false; return; } const t = this.pickTarget(); this.hover = t; const on = ['obj', 'bug', 'boss', 'button'].includes(t.kind); const gx = on ? t.ref.x : t.g.x, gz = on ? t.ref.z : t.g.z; const c = this.cur, vis = this.started && this.phase !== 'win' && t.kind !== 'cloud' && t.kind !== 'main' && t.kind !== 'bogus' && Math.hypot(gx, gz) < 24;
    this.aim.set(gx, 0.4, gz); c.m.visible = vis; const ch = this.bogus.charge; let r = this.radius * (this.turbo > 0 ? 1.25 : 1); if (ch) r = this.radius * (1.2 + 1.7 * ch.k); r *= clamp(c.sq.step(rdt), 0.4, 1.8); c.m.position.set(damp(c.m.position.x, gx, 40, rdt), (Math.hypot(gx, gz) < ISLAND_R ? this.tiles.y(gx, gz) : -1.5) + 0.15, damp(c.m.position.z, gz, 40, rdt)); c.m.scale.set(r, 1, r); c.m.material.color.set(ch ? (ch.k >= 1 && (this.time * 20 | 0) % 2 ? 0xffffff : 0xff8a30) : on ? 0xffd24a : 0xffffff); c.m.material.opacity = on || ch ? 0.95 : 0.5; c.f.visible = !!ch; if (ch) { c.f.position.copy(c.m.position); c.f.scale.set(r * ch.k, 1, r * ch.k); c.f.material.opacity = 0.14 + ch.k * 0.24; }
  }

  // ——— Pomocnicze ———
  panOf(p) { return clamp(p.x / 16, -0.7, 0.7); }
  shake(x) { this.trauma = Math.min(1, this.trauma + x * 0.62); }
  say(s, t = 2.6) { this.ui.say(s, t); this.bogus.talkT = 0.5; this.audio.talk(); this.idleT = rand(14, 24); }
  checkHints() { const s = this.s; if (s.hint === 1 && s.kills >= 5) { s.hint = 2; this.say('Teraz przytrzymaj myszkę i puść.', 4.5); } if (s.hint === 2 && s.cards >= this.cost(UP[0]) && s.kills > 9) { s.hint = 3; this.say('Masz karty! Kliknij ulepszenie na dole.', 5); this.ui.hintBuy(); } }
  seed() { const P = [[-3.6, 3.6], [3.6, 3.4], [-5.8, 0.6], [5.9, 0.4], [0.2, 6.2], [-6, 5.6], [6.4, 5.2]]; P.forEach(([x, z], i) => this.after(0.05 + i * 0.09, () => { if (!this.objs.some((o) => Math.hypot(o.x - x, o.z - z) < 1.5)) this.spawn(TYPES[[0, 2, 4, 1, 3, 6, 5][i]], x, z, 9 + i, { plain: true }); })); }
  start() { this.started = true; if (this.s.hint < 1) { this.s.hint = 1; this.after(0.7, () => this.say('Kliknij skrzynkę. No, śmiało.', 4)); } else this.after(0.5, () => this.say(pick(LINES.idle), 3)); }

  // ——— Główny krok ———
  tick(rdt) {
    rdt = Math.min(rdt, 0.05); let ts = 1; if (this.stop > 0) { this.stop -= rdt; ts = 0.04; } else if (this.slow > 0) { this.slow -= rdt; ts = this.slowK; } const dt = rdt * ts; this.time += dt; if (this.started && this.phase !== 'win') this.s.time += rdt;
    for (let i = this.queue.length - 1; i >= 0; i--) this.queue[i].t -= dt; const due = this.queue.filter((q) => q.t <= 0); if (due.length) { this.queue = this.queue.filter((q) => q.t > 0); for (const q of due) q.fn(); }
    // trzymanie myszy
    const m = this.mouse, b = this.bogus; if (m.down && this.started && this.phase !== 'win') { m.t += rdt; if (this.turbo > 0) { if (b.charge) b.cancelCharge(), this.audio.charge(0); this.auto -= rdt; if (m.t > 0.12 && this.auto <= 0) { this.auto = 0.075; const p = this.pickTarget(); if (p.kind === 'bogus') { p.kind = 'ground'; p.p = p.g.clone(); } this.click(p, true); } } else if (m.t > 0.19 && !b.charge) { b.startCharge(this.aim); if (b.charge) { b.charge.size0 = this.fistSize; b.charge.grow = 1.7; } } }
    if (b.charge && m.down) { const c = b.charge, was = c.k; c.k = Math.min(1, c.k + rdt / 0.85); this.audio.charge(c.k); this.trauma = Math.max(this.trauma, c.k * 0.2); if (Math.random() < c.k * rdt * 50) { const a = rand(0, TAU), r = 2.6; this.fx.spark(c.pos.x + Math.cos(a) * r, c.pos.y + rand(-1, 1), c.pos.z + Math.sin(a) * r, { vx: -Math.cos(a) * 9, vz: -Math.sin(a) * 9, vy: 0, g: 0, life: 0.26, r: 0.06 }); } if (was < 1 && c.k >= 1) { this.audio.crit(); this.fx.pop(c.pos.x, c.pos.y, c.pos.z, 3, 0xffd070, 0.14); this.fx.ring(this.aim.x, this.aim.z, 5, 0xffc060, 0.4); b.setMood('mad', 9); } }
    // turbo, kombo
    if (this.turbo > 0) { this.turbo -= dt; if (Math.random() < rdt * 40) this.fx.puff(b.x + rand(-1, 1), 3.8, b.z, { vy: rand(2, 5), vx: rand(-1, 1), r: rand(0.12, 0.3), col: pick([0xffffff, 0xffd9a0]), life: 0.7 }); if (this.turbo <= 0) { this.ui.turbo(false); this.audio.play('spring', { vol: 0.5, rate: 0.6 }); } } b.turbo = this.turbo > 0 ? 1 : 0;
    if (this.combo > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.ui.comboEnd(this.combo); this.combo = 0; } } this.heat = damp(this.heat, clamp(this.combo / 60 + (this.turbo > 0 ? 0.6 : 0)), 4, rdt); b.wantReel = 1.2 + this.heat * 12; b.dance = Math.max(0, b.dance - dt);
    // dostawy
    const cap = this.started ? Math.min(26, 8 + this.s.lv.drop * 2 + (this.turbo > 0 ? 7 : 0) - (this.st > 2 ? 2 : 0)) : 7; this.spawnT -= dt; if (this.spawnT <= 0 && this.objs.length < cap && !['button', 'win'].includes(this.phase) && this.started) { this.spawnT = (this.turbo > 0 ? 0.16 : 0.62) * Math.pow(0.86, this.s.lv.drop); this.spawnRandom(); }
    this.bugT -= dt; if (this.started && this.bugT <= 0 && ['play', 'free'].includes(this.phase) && this.s.kills > 7) { this.bugT = rand(1.6, 3.4) * Math.pow(0.9, this.st); if (this.bugs.length < 9 + this.st * 2) for (let i = 0; i < 1 + (Math.random() * (1 + this.st * 0.5) | 0); i++) this.spawnBug(); }
    this.idleT -= rdt; if (this.started && this.idleT < 0) this.say(pick(LINES.idle));

    if (dt > 0.0004) { this.bb.setNextKinematicTranslation({ x: b.x, y: 1.95, z: b.z }); this.phys.timestep = Math.min(dt, 1 / 30); this.phys.step(); }
    this.world.update(dt, rdt);
    for (const o of [...this.objs]) {
      const p = o.body.translation(), q = o.body.rotation(), v = o.body.linvel(); o.x = p.x; o.y = p.y; o.z = p.z; o.body0 = v; if (p.y < -1.7) { this.removeObj(o); this.s.kills++; this.world.splash(p.x, p.z, 1.1); this.fx.splash(p.x, p.z, 1 + o.r * 0.3); this.audio.play('splash', { vol: 0.8, pan: this.panOf(p), rate: 0.85 }); this.fx.text('Plusk!', p.x, 1, p.z, { size: 0.95, col: 0xbff4ff }); this.cardsAt(p.x, 0, p.z, 5, this.valBase() * o.type.val * 1.5); this.progress(o.type.pts); continue; } if (p.y > 40 && this.phase === 'win') { this.removeObj(o); continue; }
      const low = p.y < o.hy + 1.2; if (o.vy < -5 && v.y > o.vy + 5 && p.y < 5) { const f = clamp(-o.vy / 16) * clamp(o.type.size / 2.2, 0.5, 1.6); o.sq.kick(-11 * f); this.tiles.hit(p.x, p.z, 0.85 * f, 1.6 + o.r); this.fx.dust(p.x, p.z, Math.round(7 * f) + 2, 0.5 + f * 0.5); this.audio.play('thud', { vol: 0.45 * f + 0.1, rate: 1.25 - o.type.size * 0.12, pan: this.panOf(p) }); this.shake(0.07 * f); this.world.push(p.x, p.z, f * 0.7); } o.vy = v.y; if (low && Math.abs(v.y) < 1.5) o.air = false;
      const s = clamp(o.sq.step(dt), 0.5, 1.5); _q.set(q.x, q.y, q.z, q.w); _v.set(0, -o.hy, 0).applyQuaternion(_q); const wave = this.tiles.y(p.x, p.z) * clamp(1 - (p.y - o.hy) / 3); o.m.position.set(p.x + _v.x, p.y + _v.y + wave, p.z + _v.z); o.m.quaternion.copy(_q); o.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); o.cy = p.y + wave - o.m.position.y; if (o.flash > 0) { o.flash -= dt; o.m.material = o.flash > 0 ? WHITE : o.mat; }
    }
    if (this.tntMat) this.tntMat.emissiveIntensity = 0.25 + 0.3 * Math.sin(this.time * 7);
    for (const s of [...this.sh]) { s.life -= dt; const p = s.body.translation(), q = s.body.rotation(); if (s.life <= 0 || p.y < -2) { if (p.y < -2) this.fx.splash(p.x, p.z, 0.18); this.dropShard(s); continue; } s.m.position.set(p.x, p.y + this.tiles.y(p.x, p.z) * clamp(1 - p.y), p.z); s.m.quaternion.set(q.x, q.y, q.z, q.w); s.m.scale.setScalar(clamp(s.life / 0.3)); }
    if (this.button) { const B = this.button; if (!B.land) { B.vy -= 34 * dt; B.y += B.vy * dt; if (B.y <= 0) { B.y = 0; B.land = true; this.tiles.hit(B.x, B.z, 2.4, 5); this.shake(0.8); this.fx.dust(B.x, B.z, 34, 1.7); this.fx.ring(B.x, B.z, 7, 0xffffff, 0.5); this.audio.play('slam', { vol: 1, rate: 0.6 }); this.audio.play('boom', { vol: 0.9 }); this.fx.crack(B.x, B.z, 3); } } B.g.position.set(B.x, B.y + (B.land ? this.tiles.wave(B.x, B.z) : 0), B.z); B.cap.position.y = damp(B.cap.position.y, B.down ? 0.5 : 0.85 + Math.sin(this.time * 6) * 0.05, 25, rdt); }
    this.updateBugs(dt); this.updateBoss(dt); this.updateInterns(dt); this.updateCards(dt); this.updateCursor(dt, rdt); b.update(dt, rdt, this.tiles.y, this.mouse.on ? this.aim : null); this.main.update(dt, this.time, this.heat); this.fx.update(dt, this.time); this.post.update(rdt); this.audio.update(rdt, this.heat);
    if (this.main.scr.mode === 'boot') this.main.scr.pct = this.s.pts / this.need();
    this.updateCamera(rdt); this.shown = Math.abs(this.s.cards - this.shown) < 0.6 ? this.s.cards : damp(this.shown, this.s.cards, 12, rdt); this.ui.update(this, rdt); this.saveT = (this.saveT || 0) + rdt; if (this.saveT > 8 && this.started) { this.saveT = 0; this.save(); }
  }
  updateCamera(rdt) {
    const c = this.camera, t = (this.ct = (this.ct || 0) + rdt); this.trauma = Math.max(0, this.trauma - rdt * 1.9); const s = this.trauma * this.trauma * this.shakeK, n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.7 + b * 2.3) * 0.4; const mx = this.mouse.on ? this.mouse.x : 0, my = this.mouse.on ? this.mouse.y : 0; this.camOff.x = damp(this.camOff.x, mx * 1.1, 3, rdt); this.camOff.y = damp(this.camOff.y, my * 0.7, 3, rdt); const intro = this.intro = damp(this.intro ?? 1, this.phase === 'win' && this.s.done && this.main.scr.mode === 'win' ? 0.82 : this.started ? 0 : 1, this.phase === 'win' ? 1.6 : 3.2, rdt); const asp = clamp(1.72 / c.aspect, 1, 1.6);
    const px = this.camOff.x + Math.sin(t * 0.25) * intro * 2.5, py = lerp(19.2, 9.5, intro) + this.camOff.y, pz = lerp(23.5, 19, intro); c.position.set(px * 1, py * asp, pz * asp); c.position.x += n(47, 1) * s * 0.9 + this.kx.step(rdt) * 0.05; c.position.y += n(53, 4) * s * 0.9 + this.kick.step(rdt) * 0.1 * this.shakeK; c.lookAt(this.camOff.x * 0.55, lerp(0.2, this.phase === 'win' ? 5.6 : 2.6, intro), lerp(-0.9, 0, intro)); c.rotation.z += n(41, 7) * s * 0.055; c.fov = 38 + clamp(this.fov.step(rdt), -30, 30) * 0.05 * this.shakeK + (this.turbo > 0 ? 1.6 : 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
