// The Wardrobe's library for the editor (Phase I): every procedural fixture of every band (the nine, and Phase E's
// jumper and jacket) and every artist garment (samples.mjs; not its UNLISTED clothes) imported and packed into Adam's
// public/data/v1/npc/garments/ (git-ignored), with index.json, what the Wardrobe tab lists
// (src/human/wardrobe/look/library.ts). Each garment's licence goes into ATTRIBUTION.md (I8).
//   node tools/human/wardrobe/library.mjs [--only fixtures|artist] [--band adult] [--sample <an artist garment's name>]
// Each garment is tried on here by the QA (import_qa.mjs, §14's gates on its band's bodies and poses: a second or two
// each) and packed with its status, which the Wardrobe shows beside it (Phase I: a status carried over from an earlier
// run hid an importer that had since broken the garment's shape).
// A garment that can't be imported is listed and left out. The drive's files are parsed only.
import { existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { references, BANDS } from './lib.mjs';
import { testGarments, layerGarments } from './test_garments.mjs';
import { P, RD, context } from './import_ctx.mjs';
import { pack, GARMENTS } from './import_pack.mjs';
import { importFile, parseArgs } from './import.mjs';
import { qa } from './import_qa.mjs';
import { OFF_LIST, SAMPLES, UNLISTED, sampleFile, sampleId, glbOf } from './samples.mjs';
import { listOff, unlist } from './library_files.mjs';

const { flags } = parseArgs(process.argv.slice(2));
const only = flags.only, bands = flags.band ? [flags.band] : BANDS;
const TMP = mkdtempSync(join(tmpdir(), 'wardrobe-library-'));
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const log = [];
// the fixtures' plain colours in the editor (each its own, by what it is: one blue for all drew an outfit as a body
// suit), a part's by its material: the rigid parts (buttons, soles, heels, a brim) apart
const FIXTURE_COLOURS = {
  tee: [0.62, 0.63, 0.6], shirt: [0.8, 0.83, 0.88], vest: [0.85, 0.85, 0.82], 'three-quarter': [0.3, 0.4, 0.32],
  jumper: [0.42, 0.16, 0.15], jacket: [0.16, 0.18, 0.22], trousers: [0.11, 0.12, 0.16], shorts: [0.5, 0.44, 0.31],
  shoes: [0.24, 0.14, 0.08], cap: [0.12, 0.17, 0.32], glasses: [0.06, 0.06, 0.06],
};
// (the fixtures' clothes packed for the checks and the street pack but off the editor's lists, the index entry's
// `listed: false` (Kobina, 28 Nov 2026: "now remove B too or hide from user list if you need them for testing"); their
// caps, glasses and shoes still listed)
const FIXTURE_OFF_LIST = new Set(['tee', 'shirt', 'vest', 'three-quarter', 'shorts', 'trousers', 'jumper', 'jacket']);
// (and a band's alone, by its id: the adult's shoes, the placed shoes in their place (Kobina, 28 Nov 2026: "remove
// Shoes (adult)"); the younger bands' kept, the child's and the infant's having no placed shoes yet)
const FIXTURE_OFF_IDS = new Set(['fixture/adult/shoes']);
const fixtureColour = (g) => (p) => {
  const m = String(p.material ?? p.name).toLowerCase();
  if (/sole|heel/.test(m)) return [0.05, 0.05, 0.05];
  if (/button/.test(m)) return [0.9, 0.9, 0.86];
  return FIXTURE_COLOURS[g.name] ?? [0.5, 0.5, 0.5];
};

if (only !== 'artist') {
  const refs = references();
  for (const band of bands) {
    const ctx = context(band);
    for (const g of [...testGarments(refs[band], band), ...layerGarments(refs[band], band)]) {
      const id = `fixture/${band}/${g.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
      const t = performance.now();
      try {
        const model = RD.readModel(`${g.name}.glb`, glbOf(g, undefined, TMP, fixtureColour(g))).model;
        const opts = {
          category: g.category, bands: [band], template: g.fitTemplate, layer: g.layer, id, name: `${title(g.name)} (${band})`,
          licence: 'CC0-1.0', author: 'adam', source: 'procedural (tools/human/wardrobe/test_garments.mjs)', align: 'auto',
          // (Q7: a dress shirt is tucked; a tee, a vest, a jumper and a jacket aren't)
          ...(g.name === 'shirt' ? { defaultTucked: true } : {}),
        };
        const imp = P.importGarment(model, opts, ctx);
        const report = qa(imp, { band });
        pack(imp, report, { root: GARMENTS, force: true });
        if (FIXTURE_OFF_LIST.has(g.name) || FIXTURE_OFF_IDS.has(id)) listOff(id);
        imp.editor?.free?.();
        log.push({ id, status: report.status, ms: Math.round(performance.now() - t), issues: report.issues.filter((i) => i.level !== 'info').map((i) => i.message).slice(0, 4) });
      } catch (e) { log.push({ id, error: String(e.message).slice(0, 200) }); }
      console.log(JSON.stringify(log.at(-1)));
    }
  }
}

if (only !== 'fixtures') {
  for (const s of SAMPLES) {
    if (flags.sample && s.name !== flags.sample) continue;
    const id = sampleId(s), file = sampleFile(s);
    // (off the Outfit list: out of the index, ATTRIBUTION.md and the library's folder, not packed; samples.mjs UNLISTED)
    if (UNLISTED.has(s.name)) {
      const was = unlist(id);
      if (existsSync(`${GARMENTS}/${id}`)) rmSync(`${GARMENTS}/${id}`, { recursive: true, force: true });
      if (was) console.log(JSON.stringify({ id, unlisted: true }));
      continue;
    }
    if (!file) { log.push({ id, error: 'not on this machine' }); console.log(JSON.stringify(log.at(-1))); continue; }
    const t = performance.now();
    try {
      const r = importFile(file, {
        category: s.category, bands: ['adult'], template: s.template, id, name: s.name, licence: s.licence, author: s.author, source: s.source,
        // (packed whatever its status: the Wardrobe lists it with it)
        align: 'auto', pick: s.pick, gap: s.gap, force: true, ...(s.tucked ? { defaultTucked: true } : {}), ...(s.remesh ? { remesh: s.remesh } : {}),
      }, {});
      r.imported.editor?.free?.();
      // (packed for the tools, off the editor's lists: samples.mjs OFF_LIST)
      if (OFF_LIST.has(s.name)) listOff(id);
      log.push({ id, status: r.report.status, ms: Math.round(performance.now() - t), issues: r.report.issues.filter((i) => i.level !== 'info').map((i) => i.message).slice(0, 4) });
    } catch (e) { log.push({ id, error: String(e.message).slice(0, 200) }); }
    console.log(JSON.stringify(log.at(-1)));
  }
}

rmSync(TMP, { recursive: true, force: true });
if (!flags.sample) writeFileSync(`${GARMENTS}/library-log.json`, JSON.stringify({ date: new Date().toISOString(), log }, null, 1));
console.log(`${log.filter((l) => !l.error).length} of ${log.length} packed into ${GARMENTS}`);
