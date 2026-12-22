import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, C } from './util.js';

export const models = {};

export async function loadModels(onProgress) {
  const gltf = await new GLTFLoader().loadAsync('./models/world.glb', (e) => onProgress?.(e.total ? e.loaded / e.total : 0.5));
  const mats = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((n) => {
    if (!n.name.startsWith('M_')) return;
    const geos = []; let src = null;
    n.traverse((m) => {
      if (!m.isMesh) return; src = m.material;
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      geos.push(g.index ? g.toNonIndexed() : g);
    });
    const geo = mergeGeometries(geos);
    geo.computeBoundingBox(); const b = geo.boundingBox;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    const key = src.map?.uuid || src.uuid;
    if (!mats.has(key)) { const map = src.map; if (map) { map.anisotropy = 4; } mats.set(key, new THREE.MeshLambertMaterial({ map })); }
    models[n.name.slice(2)] = { geo, mat: mats.get(key) };
  });
}

// Model przeskalowany tak, by najdłuższy bok miał zadany rozmiar.
const sized = new Map();
export function model(name, size, axis = 'max') {
  const key = name + size + axis; if (sized.has(key)) return sized.get(key);
  const m = models[name]; if (!m) throw new Error('model? ' + name);
  const geo = m.geo.clone(); const d = m.geo.boundingBox.getSize(new THREE.Vector3());
  const s = size / (axis === 'max' ? Math.max(d.x, d.y, d.z) : d[axis]); geo.scale(s, s, s); geo.computeBoundingBox(); geo.computeBoundingSphere();
  const out = { geo, mat: m.mat, dim: d.multiplyScalar(s), name }; sized.set(key, out); return out;
}
export function mesh(name, size, axis) { const m = model(name, size, axis); const o = new THREE.Mesh(m.geo, m.mat); o.castShadow = o.receiveShadow = true; return o; }

// Prawdziwe pęknięcie: trójkąty modelu trafiają do najbliższego z losowych „ziaren”,
// więc odłamki zachowują oryginalną teksturę i kształt.
const shardCache = new Map();
export function shards(m, n = 9) {
  const key = m.name + n + m.dim.x.toFixed(2); if (shardCache.has(key)) return shardCache.get(key);
  const P = m.geo.attributes.position.array, U = m.geo.attributes.uv.array, N = m.geo.attributes.normal.array;
  const max = Math.max(m.dim.x, m.dim.y, m.dim.z) / 3.2; const tris = [];
  const cut = (p, u, nn, depth) => {
    const L = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
    const l = [L(0, 1), L(1, 2), L(2, 0)], k = l.indexOf(Math.max(...l));
    if (depth > 5 || l[k] < max) { tris.push([p, u, nn]); return; }
    const a = k, b = (k + 1) % 3, c = (k + 2) % 3;
    const g3 = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]], g2 = (arr, i) => [arr[i * 2], arr[i * 2 + 1]], mid = (x, y) => x.map((v, i) => (v + y[i]) / 2);
    const pm = mid(g3(p, a), g3(p, b)), um = mid(g2(u, a), g2(u, b)), nm = mid(g3(nn, a), g3(nn, b));
    cut([...g3(p, a), ...pm, ...g3(p, c)], [...g2(u, a), ...um, ...g2(u, c)], [...g3(nn, a), ...nm, ...g3(nn, c)], depth + 1);
    cut([...pm, ...g3(p, b), ...g3(p, c)], [...um, ...g2(u, b), ...g2(u, c)], [...nm, ...g3(nn, b), ...g3(nn, c)], depth + 1);
  };
  for (let i = 0; i < P.length / 9; i++) cut([...P.subarray(i * 9, i * 9 + 9)], [...U.subarray(i * 6, i * 6 + 6)], [...N.subarray(i * 9, i * 9 + 9)], 0);
  const seeds = Array.from({ length: n }, () => [rand(-0.45, 0.45) * m.dim.x, rand(0.08, 0.92) * m.dim.y, rand(-0.45, 0.45) * m.dim.z]);
  const bins = seeds.map(() => [[], [], []]);
  for (const [p, u, nn] of tris) {
    const cx = (p[0] + p[3] + p[6]) / 3, cy = (p[1] + p[4] + p[7]) / 3, cz = (p[2] + p[5] + p[8]) / 3; let bi = 0, bd = 1e9;
    seeds.forEach((s, i) => { const d = (s[0] - cx) ** 2 + (s[1] - cy) ** 2 + (s[2] - cz) ** 2; if (d < bd) { bd = d; bi = i; } });
    bins[bi][0].push(...p); bins[bi][1].push(...u); bins[bi][2].push(...nn);
  }
  const mat = m.mat.shardMat ||= Object.assign(m.mat.clone(), { side: THREE.DoubleSide });
  const out = bins.filter((b) => b[0].length).map(([p, u, nn]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
    geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()), h = geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    geo.translate(-c.x, -c.y, -c.z); return { geo, mat, c, h };
  });
  shardCache.set(key, out); return out;
}

// ——— Pomocniki dla brył rysowanych kodem (Boguś, bugi, komputer) ———
const grad = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
export const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o });
export const toonVC = toon({ vertexColors: true });

export function paint(geo, color, tf) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
  if (tf) { if (tf.r) g.rotateX(tf.r[0]).rotateY(tf.r[1] || 0).rotateZ(tf.r[2] || 0); if (tf.s) g.scale(...tf.s); if (tf.p) g.translate(...tf.p); }
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export const merge = (list) => mergeGeometries(list);

const inkMats = new Map();
export function inkMat(w, color = C.ink) {
  const key = w + '_' + color; if (inkMats.has(key)) return inkMats.get(key);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${w.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ink' + w; inkMats.set(key, m); return m;
}
// Gruby tuszowy obrys jak na rysunku: ta sama bryła, wywrócona i nadmuchana.
export function inked(geo, mat, w = 0.05) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  const o = new THREE.Mesh(geo, inkMat(w)); m.add(o); m.outline = o; return m;
}
