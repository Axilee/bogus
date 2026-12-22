// Pakuje wybrane modele KayKit (CC0) do jednego pliku GLB.
// Użycie: node scripts/pack-models.mjs <katalog z repozytoriami KayKit> <plik wyjściowy.glb>
import { NodeIO } from '@gltf-transform/core';
import { mergeDocuments, dedup, prune, unpartition, weld } from '@gltf-transform/functions';
import { execSync } from 'node:child_process';
import path from 'node:path';
const [src, out] = process.argv.slice(2);
const PICK = {
  'Medieval-Hexagon-Pack': 'tree_single_A tree_single_B rock_single_A rock_single_C rock_single_E cloud_big cloud_small waterlily_A waterplant_A mountain_A_grass_trees mountain_B_grass_trees hills_A_trees building_windmill_yellow building_home_A_green barrel crate_A_big crate_B_big sack',
  'Space-Base-Bits': 'cargo_A cargo_B containers_A solarpanel windturbine_tall lights structure_tall',
  'City-Builder-Bits': 'car_taxi car_hatchback car_police car_stationwagon firehydrant bush box_A dumpster watertower building_A_withoutBase building_C_withoutBase building_E_withoutBase building_H_withoutBase',
  'Furniture-Bits': 'armchair couch chair_A cabinet_small_decorated shelf_B_large_decorated cactus_medium_A lamp_standing',
  'Restaurant-Bits': 'fridge_A oven crate_tomatoes food_burger',
};
const io = new NodeIO();
let doc = null;
for (const [pack, names] of Object.entries(PICK)) {
  for (const n of names.split(' ')) {
    const file = execSync(`find "${path.join(src, pack)}" -name "${n}.gltf" | head -1`).toString().trim();
    if (!file) throw new Error('brak modelu: ' + n);
    const d = await io.read(file);
    const scene = d.getRoot().listScenes()[0];
    const wrap = d.createNode('M_' + n);
    for (const c of scene.listChildren()) { scene.removeChild(c); wrap.addChild(c); }
    scene.addChild(wrap);
    d.getRoot().listTextures().forEach((t) => t.setName(pack));
    if (!doc) doc = d; else mergeDocuments(doc, d);
  }
}
const [main, ...rest] = doc.getRoot().listScenes();
for (const s of rest) { for (const c of s.listChildren()) main.addChild(c); s.dispose(); }
await doc.transform(dedup(), prune({ keepAttributes: false }), unpartition());
await io.write(out, doc);
console.log('tekstury', doc.getRoot().listTextures().length, 'materiały', doc.getRoot().listMaterials().length);
