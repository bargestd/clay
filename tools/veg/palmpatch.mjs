// The palms (tools/veg/palms.mjs) put into public/veg/models.bin without running spiderbench again: the container is
// read, its palm sections replaced and the royal palm's added, its list of models brought up to date, and
// src/veg/models.gen.ts written again. tools/veg/bake.mjs makes the same palms when it bakes everything.
// And the palms' textures: the coconut palm's bark from evolveduk's model (--bark= its .glb), the royal palm's trunk and
// crownshaft from PlantCatalog's (--royal= its .glb); flight-sim's copies by default.
//   node tools/veg/palmpatch.mjs [--bark=/path/to/coconut_palm.glb] [--royal=/path/to/realistic_hd_royal_palm_625.glb]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { coconut, royal, palmSections, modelInfoTs } from './palms.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const FILE = join(ROOT, 'public/veg/models.bin');
const ORDER = ['street', 'park', 'elm', 'small', 'conifer', 'palm', 'royal'];   // src/veg/species.ts VEG_MODELS
const DT = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, f32: Float32Array };

const raw = gunzipSync(readFileSync(FILE));
if (raw.readUInt32LE(0) !== 0x31524341) throw new Error('models.bin is not an ACR1 container');
const hlen = raw.readUInt32LE(4), meta = JSON.parse(raw.subarray(8, 8 + hlen).toString());
const base = 8 + hlen + ((8 - ((8 + hlen) % 8)) % 8);
const sections = {};
for (const [name, s] of Object.entries(meta.sections)) {
  if (name.startsWith('palm_') || name.startsWith('royal_')) continue;
  const b = raw.subarray(base + s.offset, base + s.offset + s.length);
  sections[name] = new DT[s.dtype](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
delete meta.sections;
const unit = meta.unit ?? 1024, made = {};
for (const [name, make] of [['palm', coconut], ['royal', royal]]) {
  const { sec, info } = palmSections(name, make(), unit);
  Object.assign(sections, sec);
  made[name] = info;
}
const species = ORDER.map((n) => made[n] ?? meta.species.find((s) => s.name === n));
if (species.some((s) => !s)) throw new Error(`models.bin lacks one of ${ORDER.join(', ')}`);
meta.species = species;
meta.source = String(meta.source).replace(/; the palm.*$/, '') + '; the palms are made in tools/veg/palms.mjs';

// (the container as tools/veg/bake.mjs writes it)
const NAMES = new Map(Object.entries(DT).map(([k, v]) => [v, k]));
const table = {}, blobs = [];
let off = 0;
for (const [name, a] of Object.entries(sections)) {
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8;
  table[name] = { offset: off, length: b.length, dtype: NAMES.get(a.constructor), count: a.length };
  blobs.push(b, Buffer.alloc(pad));
  off += b.length + pad;
}
const header = Buffer.from(JSON.stringify({ ...meta, sections: table }));
const hpad = (8 - ((8 + header.length) % 8)) % 8, len = Buffer.alloc(4);
len.writeUInt32LE(header.length);
const out = Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]);
writeFileSync(FILE, gzipSync(out, { level: 9 }));
writeFileSync(join(ROOT, 'src/veg/models.gen.ts'), modelInfoTs(species));

// the coconut palm's bark: evolveduk's "Coconut Palm" (Sketchfab, CC-BY 4.0; credited in ATTRIBUTION.md), the trunk
// material's colour and normal images taken out of the model as they are stored in it (WebP, not decoded or re-encoded)
const GLB = process.argv.find((a) => a.startsWith('--bark='))?.slice(7)
  ?? '/Users/kobina/WebstormProjects/flight-sim/dist/assets/coconut_palm-jLhCwsRW.glb';
// and the royal palm's trunk and crownshaft: PlantCatalog's "Realistic HD Royal palm (6/25)" (Sketchfab, CC-BY 4.0), the
// same way (PNG strips as stored)
const ROYAL = process.argv.find((a) => a.startsWith('--royal='))?.slice(8)
  ?? '/Users/kobina/WebstormProjects/flight-sim/dist/assets/realistic_hd_royal_palm_625.glb';
/** a material's colour and normal images from a .glb, written as they are stored in it */
function takeImages(path, material, files) {
  const g = readFileSync(path), jl = g.readUInt32LE(12), j = JSON.parse(g.subarray(20, 20 + jl).toString()), bin = 20 + jl + 8;
  const mat = j.materials.find((m) => m.name === material);
  if (!mat) throw new Error(`${path}: no material ${material}`);
  const image = (tex) => { const t = j.textures[tex.index], src = t.extensions?.EXT_texture_webp?.source ?? t.source, bv = j.bufferViews[j.images[src].bufferView]; return g.subarray(bin + (bv.byteOffset ?? 0), bin + (bv.byteOffset ?? 0) + bv.byteLength); };
  for (const [file, tex] of [[files[0], mat.pbrMetallicRoughness.baseColorTexture], [files[1], mat.normalTexture]]) {
    const b = image(tex);
    writeFileSync(join(ROOT, 'public/veg', file), b);
    console.log(`  ${file} ${(b.length / 1024).toFixed(0)} kB (${material}, from ${path.split('/').pop()})`);
  }
}
takeImages(GLB, 'Tree_0Mat', ['palm_bark_col.webp', 'palm_bark_nrm.webp']);
takeImages(ROYAL, 'Roy_trunk', ['royal_trunk_col.png', 'royal_trunk_nrm.png']);
takeImages(ROYAL, 'Roy_crownshaft', ['royal_shaft_col.png', 'royal_shaft_nrm.png']);
for (const n of ['palm', 'royal']) {
  const p = made[n].parts;
  console.log(`  ${n.padEnd(6)} near crown ${p.canopy.tris} tris (${p.canopy.verts} verts) | crowns ${p.crownMid.tris} / ${p.crownFar.tris} | stems ${p.trunkMid.tris} / ${p.trunkFar.tris} | height ${made[n].height} m, trunk ${made[n].trunk} m`);
}
console.log(`models.bin ${(readFileSync(FILE).length / 1024).toFixed(0)} kB (${(out.length / 1024).toFixed(0)} kB raw)`);
