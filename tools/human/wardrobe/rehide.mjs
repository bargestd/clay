// The skin hidden under loose cloth, at every level: each top's, jacket's and pair of trousers'
// hide made again on its own reference body with the cloth looked for EXTRA past its template's hideDistance, and added
// to what it hid already (nothing is uncovered). The import's 10 to 60 mm left the whole belly and back drawn under a tee
// that hangs 60 mm off them: triangles nobody sees, and skin through a bomber's back as its wearer bent (20 Dec 2026).
// Skirts are left, and a dress from halfway down to its hips: a leg swings out of them. The visibility test, the slit and the margin are the import's.
//   node tools/human/wardrobe/rehide.mjs [--only=<text>] [--extra=0.1] [--write] [--undo]
// --write keeps each level's old mask in .cache/human-levels/hides; --undo puts them back.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { here } from '../../clay.mjs';
import { GARMENTS, LEVELS, dataOf, fitterOf, js, library, tsModule } from './runtime_node.mjs';

const opt = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const WRITE = process.argv.includes('--write'), UNDO = process.argv.includes('--undo');
const EXTRA = +(opt('extra') ?? 0.1), KEPT = here('.cache/human-levels/hides');
const { hideByVertex, readLod, writeLod, HGLD_FLAG_HIDE_VERTICES } = await tsModule('src/human/wardrobe/format/lod.ts');
const { referenceDna, STREET_HIDE } = await tsModule('src/human/wardrobe/runtime/fitter.ts');
const { f, h, n } = fitterOf();
const words = Math.ceil(n / 32);
const ones = (m) => { let s = 0; for (let w of m) for (; w; w &= w - 1) s++; return s; };
const put = (path, bytes) => { writeFileSync(`${path}.new`, bytes); renameSync(`${path}.new`, path); };
let done = 0, failed = 0;
const editor = [0, 0], was = [0, 0, 0, 0], now = [0, 0, 0, 0];
for (const g of library) {
  const gown = /^(dress|onepiece)/.test(g.category);
  if (!(gown || /^(top\.|bottom\.(trousers|shorts))/.test(g.category)) || (opt('only') && !g.id.includes(opt('only')))) continue;
  const m = JSON.parse(readFileSync(`${GARMENTS}/${g.id}/garment.json`, 'utf8'));
  let covered = null;
  if (!UNDO) {
    try {
      const a = m.authoredOn;
      f.fit(a.dna ?? referenceDna(a.ageBand ?? a.band, a.sex), [{ garment: dataOf(g.id, 0), slot: 'body' }], { measure: false, quickHide: true });
      covered = f.hide(0, { extra: EXTRA, slitDeg: STREET_HIDE.slitDeg }).covered[0];
      // (a dress's bodice alone: down to halfway from the waist to the hips)
      if (gown) { const b = f.current.body, y = (b.lm['waist.L'][1] + b.lm['hip.L'][1]) / 2; for (let v = 0; v < n; v++) if (b.pos[3 * v + 1] < y) covered[v >> 5] &= ~(1 << (v & 31)); }
    } catch (e) { failed++; console.error(`${g.id}: ${e.message ?? e}`); continue; }
  }
  for (const l of m.lods) {
    const level = LEVELS.indexOf(l.level);
    if (level < 0) continue;
    const path = `${GARMENTS}/${g.id}/${l.file}`, keep = `${KEPT}/${g.id}/${l.level}.bin`, bytes = readFileSync(path);
    // (the editor's level keeps its hide by the body's triangles)
    if (!level) {
      const own = (mask) => put(path, writeLod({ ...readLod(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)), bodyHideMask: mask }));
      if (UNDO) { if (existsSync(keep)) { const b = readFileSync(keep); own(new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } continue; }
      const old = dataOf(g.id, 0).lod.bodyHideMask, more = js.wardrobe_hide_level(h, 0, covered);
      if (more.length !== old.length) { failed++; console.error(`${g.id} editor: ${old.length} words of hide, ${more.length} made`); continue; }
      const mask = old.map((w, i) => w | more[i]);
      editor[0] += ones(old); editor[1] += ones(mask);
      if (!WRITE) continue;
      if (!existsSync(keep)) { mkdirSync(dirname(keep), { recursive: true }); writeFileSync(keep, new Uint8Array(old.buffer, old.byteOffset, old.byteLength)); }
      own(mask);
      continue;
    }
    if (UNDO) {
      if (!existsSync(keep)) continue;
      const b = readFileSync(keep);
      put(path, hideByVertex(bytes, new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))));
      continue;
    }
    const lod = dataOf(g.id, level).lod;
    if (!(lod.flags & HGLD_FLAG_HIDE_VERTICES) || lod.bodyHideMask.length !== words) { failed++; console.error(`${g.id} ${l.level}: its hide is not by vertex`); continue; }
    const mask = lod.bodyHideMask.map((w, i) => w | covered[i]);
    was[level - 1] += ones(js.wardrobe_hide_level(h, level, lod.bodyHideMask));
    now[level - 1] += ones(js.wardrobe_hide_level(h, level, mask));
    if (!WRITE) continue;
    if (!existsSync(keep)) { mkdirSync(dirname(keep), { recursive: true }); writeFileSync(keep, new Uint8Array(lod.bodyHideMask.buffer, lod.bodyHideMask.byteOffset, lod.bodyHideMask.byteLength)); }
    put(path, hideByVertex(bytes, mask));
  }
  done++;
}
console.log(`${done} garments${UNDO ? ' put back' : WRITE ? ' written' : ''}, ${failed} failed`);
if (!UNDO) console.log(`skin triangles hidden a garment, editor ${Math.round(editor[0] / done)} -> ${Math.round(editor[1] / done)}, ${LEVELS.slice(1).map((l, i) => `${l} ${Math.round(was[i] / done)} -> ${Math.round(now[i] / done)}`).join(', ')}`);
if (failed) process.exitCode = 1;
