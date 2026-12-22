import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { loadModels } from './assets.js';
import { Game, UP } from './game.js';
import { Post } from './post.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';

const $ = (id) => document.getElementById(id);
const fail = (m) => { const n = $('nope'); n.textContent = m; n.hidden = false; };
const store = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const opts = { muted: false, music: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, ...store('bogus-opcje'), save() { try { localStorage.setItem('bogus-opcje', JSON.stringify({ muted: this.muted, music: this.music, shake: this.shake })); } catch { /* prywatne okno */ } } };

async function boot() {
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) { fail('Boguś mieszka na komputerze. Wpadnij z myszką!'); return; }
  let r; try { r = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); } catch { fail('Ta przeglądarka nie pokazuje grafiki 3D. Spróbuj w Chrome, Edge albo Firefoksie.'); return; }
  r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
  const audio = new Audio(); audio.muted = opts.muted; audio.musicOn = opts.music;
  const ui = new UI(); const pct = (x) => { $('go').textContent = `Wczytuję taśmy… ${Math.round(x * 100)}%`; };
  await Promise.all([RAPIER.init(), loadModels(pct), document.fonts.load('40px "Titan One"', 'AĄŻ')]);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 1, 260), post = new Post(r, scene, camera);
  const game = new Game({ scene, camera, post, audio, ui }); game.shakeK = opts.shake ? 1 : 0.15; ui.bind(game, audio, opts);

  // Jakość dopasowuje się sama do karty graficznej.
  const Q = [[1.5, 1, 2048], [1.25, 1, 2048], [1, 1, 2048], [0.85, 1, 1024], [0.7, 0, 1024], [0.55, 0, 512]]; let q = devicePixelRatio > 1 ? 0 : 2;
  const forced = new URLSearchParams(location.search).get('q'); if (forced) q = +forced;
  const apply = () => { const [pr, bloom, sm] = Q[q]; r.setPixelRatio(1); r.setSize(innerWidth * Math.min(pr, Math.max(1, devicePixelRatio) * 1), innerHeight * Math.min(pr, Math.max(1, devicePixelRatio)), false); post.setSize(r.domElement.width, r.domElement.height, 1); post.useBloom = !!bloom; const sh = game.world.sun.shadow; if (sh.mapSize.x !== sm) { sh.mapSize.set(sm, sm); sh.map?.dispose(); sh.map = null; } camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  apply(); addEventListener('resize', apply);

  const saved = store('bogus'); if (saved?.lv) { try { game.load(saved); } catch { game.reset(); } } ui.ready(!!saved?.total); game.seed();
  $('fresh').addEventListener('pointerdown', (e) => { e.stopPropagation(); try { localStorage.removeItem('bogus'); } catch { /* */ } game.reset(); game.seed(); begin(innerWidth / 2); });

  const mouse = (e) => game.setMouse(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  const begin = (x) => { if (game.started) return; audio.start(); ui.start(x / innerWidth); game.start(); };
  const cv = $('c'); cv.addEventListener('pointermove', mouse);
  cv.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; mouse(e); audio.start(); try { cv.setPointerCapture(e.pointerId); } catch { /* */ } if (!game.started) { begin(e.clientX); } game.press(); });
  addEventListener('pointerup', () => game.release()); addEventListener('pointercancel', () => game.release()); addEventListener('blur', () => game.release()); cv.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,[contenteditable]')) return; if (e.code === 'Space') { e.preventDefault(); if (!game.started) { begin(innerWidth / 2); return; } if (!game.startTurbo()) audio.no(); } else if (/^Digit[1-6]$/.test(e.code)) game.buy(+e.code[5] - 1); else if (e.code === 'KeyM') ui.sndB.click(); });
  addEventListener('beforeunload', () => { if (game.started) game.save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { game.release(); audio.ctx?.suspend(); if (game.started) game.save(); } else audio.ctx?.resume(); });

  let last = performance.now(), slow = 0, n = 0, acc = 0; const stats = { fps: 0, calls: 0, tris: 0, q };
  const frame = (now) => {
    requestAnimationFrame(frame); const dt = Math.max(0.0001, (now - last) / 1000); last = now; if (game.manual) return;
    game.tick(dt); r.info.reset(); post.render(game.time, game.heat, game.fade || 0); stats.calls = r.info.render.calls; stats.tris = r.info.render.triangles;
    acc += dt; if (++n >= 45) { stats.fps = n / acc; stats.q = q; if (stats.fps < 50 && !forced) { if (++slow >= 2 && q < Q.length - 1) { q++; slow = 0; apply(); } } else slow = 0; n = 0; acc = 0; }
  };
  requestAnimationFrame(frame); if (new URLSearchParams(location.search).has('test')) Object.assign(window, { game, stats, post, THREE, renderer: r, UPS: UP });
}
boot().catch((e) => { console.error(e); fail('Coś się nie wczytało. Odśwież stronę.'); });
