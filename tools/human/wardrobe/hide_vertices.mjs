// Every garment's street levels' hide kept by base vertex, not by the body level's triangles (HGLD_FLAG_HIDE_VERTICES,
// src/human/wardrobe/format/lod.ts; 20 Dec 2026): the body's levels may then be cut again (levels.mjs, the Adam
// window's Levels) with no garment made again. Run once over the library, with the levels.bin its masks were made on:
//   node tools/human/wardrobe/hide_vertices.mjs --levels=<levels.bin> --base=<base.bin> [--backup=<folder>] [--write]
// Proves each: the triangles made back from the vertices on those levels are the mask's own, bit for bit.
import '../ts_hooks.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { here } from '../../clay.mjs';

const opt = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const WRITE = process.argv.includes('--write'), BACKUP = opt('backup');
const PACK = here('public/data/v1/npc/human'), GARMENTS = here('public/data/v1/npc/garments');
const url = (p) => new URL(`file://${here(p)}`).href;
const js = await import(url('src/wasm/human/accra_human.js'));
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
const { hideByVertex, readLod, HGLD_FLAG_HIDE_VERTICES } = await import(url('src/human/wardrobe/format/lod.ts'));
const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const bundles = JSON.parse(text('human.json')).bundles.map((b) => read(b.file)), offsets = [0];
for (const b of bundles) offsets.push(offsets.at(-1) + b.length);
const h = new js.Human(text('human.json'), text('calibration.json'), text('measures.json'), readFileSync(opt('base') ?? `${PACK}/base.bin`), Buffer.concat(bundles), Uint32Array.from(offsets));
h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
const info = JSON.parse(h.load_levels(readFileSync(opt('levels') ?? `${PACK}/levels.bin`)));
const bodyTris = info.map((l) => l.groups.find((g) => g.part < 0).count / 3);
let done = 0, already = 0, bad = 0;
for (const f of readdirSync(GARMENTS, { recursive: true }).filter((x) => x.endsWith('.hgld'))) {
  const path = `${GARMENTS}/${f}`, bytes = readFileSync(path);
  const lod = readLod(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  if (!lod.level) continue;
  if (lod.flags & HGLD_FLAG_HIDE_VERTICES) { already++; continue; }
  const covered = js.wardrobe_hide_vertices(h, lod.level, lod.bodyHideMask), back = js.wardrobe_hide_level(h, lod.level, covered);
  const own = lod.bodyHideMask, words = Math.max(own.length, back.length);
  let same = lod.bodyTriangles >= bodyTris[lod.level - 1];
  for (let w = 0; w < words; w++) if ((own[w] ?? 0) !== (back[w] ?? 0)) same = false;
  if (!same) { bad++; console.error(`${f}: not its own mask back (${lod.bodyTriangles} triangles)`); continue; }
  done++;
  if (!WRITE) continue;
  if (BACKUP && !existsSync(`${BACKUP}/${f}`)) { mkdirSync(dirname(`${BACKUP}/${f}`), { recursive: true }); copyFileSync(path, `${BACKUP}/${f}`); }
  writeFileSync(`${path}.new`, hideByVertex(bytes, covered));
  renameSync(`${path}.new`, path);
}
console.log(`${done} levels ${WRITE ? 'written' : 'would be written'}, ${already} already by vertex, ${bad} not (kept)`);
if (bad) process.exitCode = 1;
