// Phase K3's look-check offline (PROMPT §13 K3; Clay's look-check: every side, with evidence): every fixture of every
// band and every artist garment in the library, fitted by the runtime (the Fitter, as the worker does) on every §14
// body of its bands, drawn from the front, the left, the back and the right; a sheet a garment in
// docs/adam/wardrobe/phase-k/look/<id>.png, and the whole outfits on four bodies (golden pictures, §14) in
// phase-k/look/outfits.png. The editor's window and the street scene are shot in the browser (the worklog).
//   node tools/human/wardrobe/look_check.mjs [--only <id>]
import { mkdirSync } from 'node:fs';
import { OUT_DOCS, body, bodyMesh, bodyFrame, render, sheet, png } from './lib.mjs';
import { fitterOf, dataOf, dnaText, library } from './runtime_node.mjs';

const OUT = `${OUT_DOCS}/phase-k/look`;
mkdirSync(OUT, { recursive: true });
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
/** §14's bodies by band (their DNA's body members) */
const BODIES = {
  adult: [['thin F', { age: 30, sex: 0, weight: 0.1 }], ['thin M', { age: 30, sex: 1, weight: 0.1 }], ['average F', { age: 30, sex: 0 }], ['average M', { age: 30, sex: 1 }],
    ['heavy F', { age: 30, sex: 0, weight: 1, bodyFat: 0.9 }], ['heavy M', { age: 30, sex: 1, weight: 1, bodyFat: 0.9 }], ['muscular F', { age: 30, sex: 0, muscle: 1, weight: 0.6 }],
    ['muscular M', { age: 30, sex: 1, muscle: 1, weight: 0.6 }], ['elderly F', { age: 80, sex: 0 }], ['elderly M', { age: 80, sex: 1 }]],
  teen: [['teen F', { age: 14, sex: 0 }], ['teen M', { age: 14, sex: 1 }]],
  child: [['child', { age: 6, sex: 0.5 }]],
  infant: [['infant', { age: 1, sex: 0.5 }]],
};
// (every fixture of every band, and every artist garment in the library: each looked at, not one a category)
const GARMENTS = [
  ...['vest', 'tee', 'shirt', 'shorts', 'trousers', 'jumper', 'jacket', 'cap', 'glasses', 'shoes'].flatMap((n) => ['adult', 'teen', 'child', 'infant'].map((b) => `fixture/${b}/${n}`)),
  ...library.filter((g) => g.id.startsWith('artist/')).map((g) => g.id),
].filter((id) => library.some((g) => g.id === id) && (!only || id === only));
const VIEWS = [[0, 'front'], [90, 'left'], [180, 'back'], [-90, 'right']];
const COLOR = [70, 110, 200];
const { f } = fitterOf();
// (the head's and the feet's frames centred on them in depth too: turned to the side, a frame centred at z = 0 put the
// head and the feet off the picture's middle)
// (a hat's or a pair of glasses' frame holds the head from the chin up and the garment whole: Cap 5's visor, 15 cm in
// front of the nose, was out of a frame of the head alone)
const frameFor = (cat, b, P) => {
  const L = b.landmarks;
  if (cat === 'eyewear' || cat === 'headwear.hat') {
    const n = L.noseBridge;
    let y0 = n[1] - 0.14, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, x1 = 0;
    for (let v = 0; v < b.pos.length / 3; v++) if (b.pos[3 * v + 1] > y0) { y1 = Math.max(y1, b.pos[3 * v + 1]); z0 = Math.min(z0, b.pos[3 * v + 2]); z1 = Math.max(z1, b.pos[3 * v + 2]); x1 = Math.max(x1, Math.abs(b.pos[3 * v])); }
    for (let v = 0; v < P.length / 3; v++) { y0 = Math.min(y0, P[3 * v + 1]); y1 = Math.max(y1, P[3 * v + 1]); z0 = Math.min(z0, P[3 * v + 2]); z1 = Math.max(z1, P[3 * v + 2]); x1 = Math.max(x1, Math.abs(P[3 * v])); }
    const wide = (220 / 150) * Math.max(2 * Math.min(x1, 0.25), z1 - z0);
    return { cx: 0, cy: (y0 + y1) / 2, cz: (z0 + z1) / 2, h: 1.08 * Math.max(y1 - y0, wide) };
  }
  if (cat === 'footwear') {
    let lo = Infinity;
    for (let v = 1; v < b.pos.length; v += 3) lo = Math.min(lo, b.pos[v]);
    const z = (L['heel.L'][2] + L['toeTip.L'][2]) / 2, len = L['toeTip.L'][2] - L['heel.L'][2];
    // (from the front and the back both feet, apart in the rest: a wider frame there)
    const across = 2 * (Math.abs(L['heel.L'][0]) + 0.08) * (220 / 150);
    return (yaw) => ({ cx: 0, cy: lo + 0.1, cz: z, h: Math.abs(yaw) === 90 ? Math.max(0.22, 1.9 * Math.abs(len)) : Math.max(0.3, across) });
  }
  return bodyFrame(b);
};
// (the minors' fixtures a sheet a kind, their bands' rows together: teen F and M, child, infant)
const minors = new Map();
for (const id of GARMENTS) {
  const g = library.find((x) => x.id === id), d = dataOf(id);
  const minor = /^fixture\/(teen|child|infant)\//.exec(id), kind = id.split('/').pop();
  const rows = minor ? (minors.get(kind) ?? minors.set(kind, []).get(kind)) : [];
  for (const band of g.ageBands) for (const [label, dna] of BODIES[band] ?? []) {
    f.fit(dnaText(dna), [{ garment: d, slot: d.manifest.layer, tucked: d.manifest.options?.defaultTucked }]);
    const b = body(f.current.body.pos), P = f.last.fitted[0], T = f.last.prepared[0].cloth.tri, fr = frameFor(g.category, b, P);
    rows.push(VIEWS.map(([yaw, v], k) => ({ img: render([bodyMesh(b), { pos: P, tri: T, color: COLOR }], { w: 150, h: 220, yaw, frame: typeof fr === 'function' ? fr(yaw) : fr }), label: (k ? v : label).toUpperCase() })));
  }
  if (!minor) png(`${OUT}/${id.replace(/\//g, '-')}.png`, sheet(rows, `${g.name} (${g.category})`.toUpperCase()));
  console.log(`${id}: ${rows.length} bodies`);
}
for (const [kind, rows] of minors) png(`${OUT}/fixture-minors-${kind}.png`, sheet(rows, `${kind}: teen, child, infant`.toUpperCase()));
// the outfits whole (golden pictures, §14: four bodies)
if (!only) {
  const OUTFITS = [
    ['FIX', ['fixture/adult/tee', 'fixture/adult/trousers', 'fixture/adult/shoes', 'fixture/adult/cap', 'fixture/adult/glasses']],
    ['ART', ['bespoke/adult/men-tee-crew', 'bespoke/adult/men-jeans', 'artist/mh-sneakers', 'artist/bucket-hat', 'artist/mh-sagerfrog-glasses']],
  ];
  const rows = [];
  for (const [name, ids] of OUTFITS) for (const [label, dna] of [BODIES.adult[2], BODIES.adult[3], BODIES.adult[5], BODIES.adult[8]]) {
    const items = ids.filter((id) => library.some((g) => g.id === id)).map((id) => { const d = dataOf(id); return { garment: d, slot: d.manifest.layer, tucked: d.manifest.options?.defaultTucked }; });
    f.fit(dnaText(dna), items);
    const b = body(f.current.body.pos), fr = bodyFrame(b);
    const meshes = [bodyMesh(b), ...f.last.prepared.map((p, i) => ({ pos: f.last.fitted[i], tri: p.cloth.tri, color: [[70, 110, 200], [60, 70, 90], [200, 200, 200], [150, 90, 60], [40, 40, 40]][i % 5] }))];
    rows.push(VIEWS.map(([yaw, v], k) => ({ img: render(meshes, { w: 150, h: 220, yaw, frame: fr }), label: (k ? v : `${name} ${label}`).toUpperCase().slice(0, 22) })));
  }
  png(`${OUT}/outfits.png`, sheet(rows, 'THE OUTFITS ON FOUR BODIES'));
  console.log('outfits: 8 rows');
}
