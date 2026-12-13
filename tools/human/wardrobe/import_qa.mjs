// The importer's QA (Phase H6, PROMPT §10 step 7, §14): an imported garment fitted to its band's targets and posed over
// a range of motion, through the wasm the worker runs, then passed, warned or failed by §14's gates:
//   - the fit's own strain (ADR-0019): no more than penetrationRest's share of the area past strainFail (fail), past
//     strainWarn (warn);
//   - penetration (skin::contact's classes 1–2): ≤ penetrationRest at rest, ≤ penetrationRom over the poses;
//   - rigid groups: the largest Kabsch RMS ≤ rigidRmsMax;
//   - by category: the openings found (a named opening missing warns), footwear's heel measured and its sole shaped to
//     each foot, eyewear's temple tips at the ears and its front off the face (WardrobeEyewear on each head), a hat's
//     brim scaled by the head (clamped to headScale);
//   - the budgets (§13.1): the editor level's triangles, the binding's bytes a vertex.
// The pictures: the garment on the reference and on the band's two extremes, front, side and back, and on the
// reference at the poses' extremes. report.json and report.txt beside them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { here } from '../../clay.mjs';
import { js, H, W, refAt, bodyByLabel, bakeAt, context } from './import_ctx.mjs';
import { render, sheet, png, bodyMesh, bodyFrame, clearance } from './lib.mjs';

/** the shared try-on (src/human/wardrobe/import/qa.ts): the poses, the targets and the gates are its */
const Q = await import(new URL(`file://${here('src/human/wardrobe/import/qa.ts')}`).href);
export const { POSES, TARGETS, targetsFor } = Q;

/** the QA's bodies in Node: the crate's baked bodies (wardrobe-bodies.bin), the import context's Humans */
const env = {
  js, H, W,
  reference: (band, sex) => refAt(band, sex),
  target: (label) => bodyByLabel(label),
  bakeAt: (dna, pos) => bakeAt(H, dna, pos),
  clearance: (P, b) => clearance(P, b),
  restore: (band, sex) => context(band, undefined, sex),
};

/** H6: the garment `imp` (pipeline.ts importGarment's) on its bands' targets; the report (and `pictures`' sheet) */
export function qa(imp, { pictures, band } = {}) {
  const m = imp.manifest, cat = m.category;
  band ??= m.authoredOn.band;
  const keep = [];
  const report = Q.tryOn(imp, env, { band, shot: pictures ? (s) => keep.push({ label: s.label, b: s.body, P: s.P, tri: s.tri, views: s.views, frame: s.pose ? bodyFrame(bodyByLabel(Q.targetsFor(m, band)[0][0])) : undefined }) : undefined });
  const status = report.status;
  if (pictures) {
    mkdirSync(pictures, { recursive: true });
    const tiles = [];
    const views = keep.filter((k) => k.views), poses = keep.filter((k) => !k.views);
    const VIEW = { 0: 'front', 90: 'side', 180: 'back', 60: 'turned' };
    const tile = (k, yaw, label = `${k.label} ${VIEW[yaw]}`) => {
      const fr = cat === 'eyewear' || cat === 'headwear.hat' ? head(k.b) : cat === 'footwear' ? feet(k.b) : (k.frame ?? bodyFrame(k.b));
      return { img: render([bodyMesh(k.b), { pos: k.P, tri: k.tri, color: [70, 110, 200] }], { w: 160, h: 240, yaw, frame: fr }), label: label.toUpperCase().slice(0, 15) };
    };
    for (const k of views) tiles.push([0, 90, 180].map((y, i) => tile(k, y, i ? VIEW[y] : `${k.label}`)));
    if (poses.length) tiles.push(poses.map((k) => tile(k, 0)));
    if (cat === 'eyewear') tiles.push(keep.map((k) => tile(k, 0, k.label)), keep.map((k) => tile(k, 60, 'turned')));
    if (tiles.length) png(`${pictures}/qa.png`, sheet(tiles, `${m.name} (${cat}): ${status}`.toUpperCase()));
    writeFileSync(`${pictures}/report.json`, JSON.stringify(report, null, 1));
    writeFileSync(`${pictures}/report.txt`, text(report));
  }
  return report;
}

const head = (b) => { const c = b.landmarks.noseBridge; return { cx: 0, cy: c[1] + 0.02, h: 0.36 }; };
const feet = (b) => ({ cx: 0, cy: 0.12, h: 0.36 });

/** the report as a reader wants it */
export function text(r) {
  const out = [`${r.name} (${r.id}): ${r.category}, ${r.bands.join(', ')}: ${r.status.toUpperCase()}`, ''];
  for (const i of r.issues) out.push(`  ${i.level}: ${i.message}`);
  const f = r.import.frame, c = r.import.cloth;
  out.push('', `the file: ${r.import.file.format}, ${r.import.file.vertices} vertices, ${r.import.file.triangles} triangles, ${r.import.file.materials} materials${r.import.file.uvs ? ', UVs' : ''}`);
  out.push(`the frame: ${f.unitName} (×${f.unit}), ${f.chosen}`);
  out.push(`the cloth: ${c.vertices} vertices, ${c.triangles} triangles, ${c.pieces} pieces; ${c.open} open edges, ${c.nonManifold} non-manifold, ${c.degenerate} degenerate and ${c.duplicate} repeated triangles dropped`);
  if (r.import.align) out.push(`aligned: ${r.import.align.note}`);
  const d = r.import.detect;
  if (d) out.push(`openings: ${d.openings.map((o) => o.name).join(', ') || 'none'}${d.unmatchedLoops ? `; ${d.unmatchedLoops} loops unnamed` : ''}; rigid groups: ${d.rigid.map((g) => `${g.name} (${g.mode}, ${g.vertices})`).join(', ') || 'none'}`);
  out.push('', 'levels:');
  for (const l of r.levels) out.push(`  ${l.level.padEnd(7)} ${String(l.triangles).padStart(6)} triangles, ${String(l.renderVertices).padStart(6)} render vertices, ${(l.bytes / 1024).toFixed(0)} KB`);
  if (r.fits.length) {
    out.push('', 'fits:');
    for (const f2 of r.fits) {
      if (f2.poses) out.push(`  ${f2.body.padEnd(18)} strain fail ${(f2.strainFailArea * 100).toFixed(2)} %, warn ${(f2.strainWarnArea * 100).toFixed(1)} %; inside at rest ${(f2.restPenetration * 100).toFixed(2)} %, street ${(f2.streetPenetration * 100).toFixed(2)} %; poses ${Object.entries(f2.poses).map(([p, v]) => `${p} ${(v * 100).toFixed(2)} %`).join(', ')}; rigid ${f2.rigidMm} mm${f2.brimScale ? `; brim ×${f2.brimScale.toFixed(3)}` : ''}`);
      else out.push(`  ${f2.body.padEnd(18)} scale ${f2.scale}${f2.clamped ? ' (clamped)' : ''}; tips ${f2.tipErrorMm.join(', ')} mm off${f2.swingDeg?.some((d) => d) ? ` (swung out ${f2.swingDeg.join(', ')}°)` : ''}; front ${f2.frontClearMm} mm, temples ${f2.templeClearMm} mm off the head`);
    }
  }
  return `${out.join('\n')}\n`;
}

