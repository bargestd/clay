// Phase I's check (PROMPT §13 Phase I, I1–I4; ADR-0025): the editor's Wardrobe through what it runs, in Node: the
// library the tab lists, the presets it dresses with, the Fitter the wardrobe worker runs (src/human/wardrobe/runtime/
// fitter.ts, on the same wasm) and the outfit's rules.
//   node tools/human/wardrobe/checks/i.mjs           (SAMPLES=0 leaves out the hats' import: I4's second half)
// 1. I1 the library: public/data/v1/npc/garments/index.json (tools/human/wardrobe/library.mjs) read as the tab reads
//    it, every garment's manifest and editor level read back, each artist garment's licence and source, its line in
//    ATTRIBUTION.md; the presets (library.ts PRESET_OUTFITS) on each band: casual first, what each one picks;
// 2. I2 the fit: the adult's casual outfit on a character with a face preset, the character's Human with the face
//    loaded (as the editor's is) and the references' without it: the body the garments go over is the body drawn
//    (the face moves the neck and the shoulders), its penetration at rest and over the poses (§14), against the same
//    fit on the body baked without the face; the tuck; the strain the overlay draws; the rest posed back to itself;
// 3. I3 the outfit's rules (format/outfit.ts, what the tab's pickers and the driver apply): under 18 the base layer
//    put back, an adult's garment kept but not worn on a child (W11), the base slot locked; the child's outfit fitted
//    over the base layer's shape (W12: the stage's BaseLayerShape), against the same fit over the bare skin;
// 4. I4 the importer: the browser's importer runs pipeline.ts as the tool does (its levels byte for byte the tool's:
//    the session's record, worklog); here the hats, whose front the aligner now keeps, imported and tried on again;
// 5. pictures: the outfits, the child's over the base layer, the poses.
// Writes docs/adam/wardrobe/phase-i/check.json and its pictures. Exit 1 if a check fails.
import '../../ts_hooks.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { here } from '../../../clay.mjs';
import { PACK, OUT_DOCS, body, render, sheet, png, bodyMesh, bodyFrame, KNIT } from '../lib.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
const js = await import(url('src/wasm/human/accra_human.js'));
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
const { Fitter } = await import(url('src/human/wardrobe/runtime/fitter.ts'));
const C = await import(url('src/human/contract.ts'));
const F = await import(url('src/human/wardrobe/format/index.ts'));
const LIB = await import(url('src/human/wardrobe/look/library.ts'));
const { DNA_DEFAULT } = await import(url('src/human/dna.gen.ts'));
const Q = await import(url('src/human/wardrobe/import/qa.ts'));
const { heelToes } = await import(url('src/human/wardrobe/runtime/heel.ts'));
const { extraQuats } = await import(url('src/human/rig/full.ts'));

const OUT = `${OUT_DOCS}/phase-i`;
const GARMENTS = here('public/data/v1/npc/garments');
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], i1: {}, i2: {}, i3: {}, i4: {}, timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
const pct = (x) => `${(x * 100).toFixed(2)} %`;
const REG = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const GATE = REG.fit;

// ---- the pack and the wardrobe worker's setup (runtime/worker.ts 'load', in Node)
const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const manifest = text('human.json');
const parts = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const p of parts) offsets.push(offsets.at(-1) + p.length);
const RIG = JSON.parse(text('rig.json'));
const human = (face) => {
  const h = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
  h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
  if (face) h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
  return h;
};
const contract = JSON.parse(text('contract.json'));
const cbin = read('contract.bin');
const { baseLayer: field } = C.readContractBin(cbin.buffer.slice(cbin.byteOffset, cbin.byteOffset + cbin.byteLength), contract);
const HEAD = RIG.street.bones.indexOf('head');
/** a Fitter as the worker makes it; `face` false: the character's Human without the face (what the fit was before);
 *  `layer` false: no base layer (the garments over the bare skin under 18) */
function fitterOf({ face = true, layer = true } = {}) {
  const h = human(face), hr = human(false);
  const W = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
  const R = new js.WardrobeRig(text('rig.json'), read('rig-weights.bin'));
  const tri = W.triangles();
  let n = 0;
  for (const v of tri) if (v >= n) n = v + 1;
  const f = new Fitter(js, h, W, R, contract, n, HEAD, hr, layer ? { field, iso: contract.baseLayer.iso, offset: contract.baseLayer.offset } : null);
  return { f, h, W, n, tri };
}

// ---- I1: the library
const index = JSON.parse(readFileSync(`${GARMENTS}/index.json`, 'utf8'));
const library = index.garments;
const garmentData = new Map();
const dataOf = (id) => {
  let d = garmentData.get(id);
  if (!d) {
    const m = JSON.parse(readFileSync(`${GARMENTS}/${id}/garment.json`, 'utf8'));
    const b = readFileSync(`${GARMENTS}/${id}/${m.lods[0].file}`);
    d = { manifest: m, lod: F.readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) };
    garmentData.set(id, d);
  }
  return d;
};
{
  const bad = [];
  for (const g of library) {
    try { const d = dataOf(g.id); if (d.manifest.id !== g.id || d.lod.indices.length === 0) bad.push(`${g.id}: its manifest or level`); } catch (e) { bad.push(`${g.id}: ${String(e.message).slice(0, 120)}`); }
  }
  const byOrigin = {}, byBand = {}, byQa = {};
  for (const g of library) {
    const o = g.id.split('/')[0];
    byOrigin[o] = (byOrigin[o] ?? 0) + 1;
    for (const b of g.ageBands) byBand[b] = (byBand[b] ?? 0) + 1;
    byQa[g.qa] = (byQa[g.qa] ?? 0) + 1;
  }
  results.i1.library = { version: index.version, garments: library.length, byOrigin, byBand, byQa, unreadable: bad };
  check('I1: the library\'s index is version 1 and every garment\'s manifest and editor level read back', index.version === 1 && library.length > 0 && !bad.length,
    `${library.length} garments (${Object.entries(byOrigin).map(([k, v]) => `${v} ${k}`).join(', ')}); ${bad.length ? bad.slice(0, 3).join('; ') : 'none unreadable'}`);
  const attribution = readFileSync(here('ATTRIBUTION.md'), 'utf8');
  const artist = library.filter((g) => !g.id.startsWith('fixture/'));
  const unlicensed = artist.filter((g) => !g.licence || !g.source);
  const unlisted = artist.filter((g) => !g.id.startsWith('imported/') && !attribution.includes(g.name));
  results.i1.attribution = { artist: artist.length, unlicensed: unlicensed.map((g) => g.id), unlisted: unlisted.map((g) => g.id) };
  check('I1: every artist garment has its licence and source, and its line in ATTRIBUTION.md', !unlicensed.length && !unlisted.length,
    `${artist.length} artist garments; ${unlicensed.length} without a licence, ${unlisted.length} not in ATTRIBUTION.md`);
  // the presets
  results.i1.presets = {};
  for (const band of ['infant', 'child', 'teen', 'adult']) {
    results.i1.presets[band] = LIB.PRESET_OUTFITS.map((p) => ({ id: p.id, items: LIB.presetItems(p, library, band).map((i) => ({ id: i.garment, name: library.find((g) => g.id === i.garment)?.name, slot: i.slot, tucked: i.tucked })) }));
  }
  const order = LIB.PRESET_OUTFITS.map((p) => p.id);
  check('I1: the presets are casual, then smart, then the outdoors\' (casual → formal → traditional; none traditional)', order.join() === 'casual,smart,outdoors', order.join(', '));
  const adult = Object.fromEntries(results.i1.presets.adult.map((p) => [p.id, p.items]));
  const cat = (it) => library.find((g) => g.id === it.id)?.category ?? '';
  const casualOk = ['top.shortSleeve', 'footwear'].every((c) => adult.casual.some((i) => cat(i) === c)) && adult.casual.some((i) => cat(i).startsWith('bottom.'));
  const smartShoe = adult.smart.find((i) => cat(i) === 'footwear');
  const smartTop = adult.smart.find((i) => cat(i) === 'top.longSleeve');
  const smartBottom = adult.smart.find((i) => cat(i).startsWith('bottom.'));
  const smartOk = smartShoe && !/heel|sneaker|airmax/i.test(smartShoe.name) && smartTop?.tucked === true && smartBottom && !/cargo|jean/i.test(smartBottom.name);
  check('I1: the adult\'s casual is a tee, a bottom and shoes; the smart a tucked shirt, trousers that aren\'t cargo or jeans, shoes that aren\'t heels or trainers',
    casualOk && smartOk, `casual: ${adult.casual.map((i) => i.name).join(', ')}; smart: ${adult.smart.map((i) => `${i.name}${i.tucked ? ' (tucked)' : ''}`).join(', ')}`);
  const childCasual = results.i1.presets.child.find((p) => p.id === 'casual').items;
  check('I1: a child is dressed from the child\'s garments only', childCasual.length > 0 && childCasual.every((i) => library.find((g) => g.id === i.id)?.ageBands.includes('child')),
    childCasual.map((i) => i.name).join(', '));
}

// ---- I2: the fit
const T0 = performance.now();
const withFace = fitterOf({ face: true });
const noFace = fitterOf({ face: false });
results.timing.setupMs = Math.round(performance.now() - T0);
/** the editor's Character 1's face as saved (its preset and the sculpt the preset left: the sculpt moves the neck and
 *  the shoulders' tops, up to 17 mm; the preset alone moves no base vertex) */
const FACE = { presetBlend: [{ presetId: 'placeholder-15', weight: 1 }], regionBlends: {}, asymmetry: 0,
  sculpt: {'bow-peak-l': [0, 0.00063, 0], 'bow-peak-r': [0, 0.00063, 0], 'cheek-l': [0.00018, -0.00387, -0.00173], 'cheek-r': [-0.00018, -0.00387, -0.00173], 'cheekbone-l': [0.00029, -0.00193, -0.00052], 'cheekbone-r': [-0.00029, -0.00193, -0.00052], 'chin': [-0.00019, -0.00026, 0.00415], 'chin-fold': [-0.0001, 0.00035, 0.00197], 'ear-lobe-l': [-0.00404, -0.00181, -0.00213], 'ear-lobe-r': [0.00404, -0.00181, -0.00213], 'ear-top-l': [-0.00353, -0.00184, -0.00148], 'ear-top-r': [0.00353, -0.00184, -0.00148], 'forehead': [-5e-05, -0.0034, 0.0034], 'glabella': [1e-05, -0.00425, 0.00425], 'jaw-angle-l': [0.00254, 1e-05, 0.00017], 'jaw-angle-r': [-0.00254, 1e-05, 0.00017], 'jaw-mid-l': [0.0021, -0.00062, 0.00059], 'jaw-mid-r': [-0.0021, -0.00062, 0.00059], 'lower-lip': [0, 0.00063, 0], 'menton': [-0.00029, -0.00109, 0.00611], 'mouth-corner-l': [0, 0.00063, 0], 'mouth-corner-r': [0, 0.00063, 0], 'nasion': [0, 0, 0.00127], 'nose-tip': [0, -7e-05, -0.00338], 'nose-wing-l': [0.00074, -0.0037, 0], 'nose-wing-r': [-0.00074, -0.0037, 0], 'stomion': [0, 0.00063, 0], 'subnasale': [0, -0.00314, -0.00057], 'temple-l': [-0.00141, -0.00687, 0.00333], 'temple-r': [0.00141, -0.00687, 0.00333], 'upper-lip': [0, 0.00063, 0]} };
const dnaOf = (body, face = FACE) =>
  JSON.stringify({ ...DNA_DEFAULT, body: { ...DNA_DEFAULT.body, ...body }, face: { ...DNA_DEFAULT.face, ...face } });
const itemsOf = (outfit) => outfit.map((it) => ({ garment: dataOf(it.id), slot: it.slot, tucked: it.tucked }));
const inside = (cls) => { let c = 0; for (let i = 0; i < cls.length; i++) if (cls[i] === 1 || cls[i] === 2) c++; return c / cls.length; };
/** the last fit's garments' cloth (the render positions back to the cloth's vertices: cloth.of) */
const clothOf = (p, render) => { const P = new Float32Array(p.cloth.pos.length); for (let r = 0; r < p.cloth.of.length; r++) for (let k = 0; k < 3; k++) P[3 * p.cloth.of[r] + k] = render[3 * r + k]; return P; };
/** each garment of `fx`'s last fit: its penetration against `bodyPos` (classes 1–2, the QA's), the cloth `P` given or as fitted */
function penetration(fx, bodyPos, Ps) {
  const Wm = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
  try {
    Wm.set(bodyPos);
    return fx.f.last.prepared.map((p, i) => (p.X ? inside(p.X.penetration_at(Wm, Ps ? Ps[i] : fx.f.last.fitted[i])) : 0));
  } finally { Wm.free(); }
}
const characterBody = (fx) => fx.f.current.body;
const adultCasual = results.i1.presets.adult.find((p) => p.id === 'casual').items;
const adultSmart = results.i1.presets.adult.find((p) => p.id === 'smart').items;
// the fixtures' adult outfit too: the procedural tee, trousers and shoes pass Phase H's QA, so their numbers are the fit's
const fixtureOutfit = ['fixture/adult/tee', 'fixture/adult/trousers', 'fixture/adult/shoes'].filter((id) => library.some((g) => g.id === id)).map((id) => {
  const g = library.find((x) => x.id === id);
  return { id, name: g.name, slot: g.layer, tucked: g.options?.defaultTucked };
});
const CHARACTERS = [['the editor\'s 30 y, the editor\'s face', {}], ['heavy man, the editor\'s face', { sex: 1, weight: 1, bodyFat: 0.9 }], ['thin woman, the editor\'s face', { sex: 0, weight: 0.1 }]];
results.i2.fits = [];
for (const [outfitName, outfit] of [['fixtures (tee, trousers, shoes)', fixtureOutfit], ['casual preset', adultCasual], ['smart preset', adultSmart]]) {
  if (!outfit.length) continue;
  for (const [label, b] of CHARACTERS) {
    const dna = dnaOf({ age: 30, ...b });
    const t = performance.now();
    const r = withFace.f.fit(dna, itemsOf(outfit));
    const ms = performance.now() - t;
    const drawn = characterBody(withFace).pos;
    const own = penetration(withFace, drawn);
    noFace.f.fit(dna, itemsOf(outfit));
    const was = penetration(noFace, drawn);
    let faceMoveMm = 0;
    const nf = characterBody(noFace).pos;
    for (let i = 0; i < drawn.length; i += 3) faceMoveMm = Math.max(faceMoveMm, Math.hypot(drawn[i] - nf[i], drawn[i + 1] - nf[i + 1], drawn[i + 2] - nf[i + 2]) * 1000);
    const strainFail = r.garments.map((g) => { let c = 0; for (const s of g.strain) if (s > GATE.strainFail) c++; return g.strain.length ? c / g.strain.length : 0; });
    results.i2.fits.push({ outfit: outfitName, character: label, ms: Math.round(ms), faceMoveMm: +faceMoveMm.toFixed(1),
      garments: r.garments.map((g, i) => ({ id: g.id, inside: +own[i].toFixed(4), insideFitOnNoFace: +was[i].toFixed(4), strainFailTriangles: +strainFail[i].toFixed(4), tucked: !!g.tucked })),
      issues: r.issues });
  }
}
{
  const fx = results.i2.fits.filter((x) => x.outfit.startsWith('fixtures'));
  const worst = Math.max(...fx.flatMap((x) => x.garments.map((g) => g.inside)));
  check('I2: the fixtures\' outfit on the face-loaded characters: penetration at rest within §14 (≤ 0.5 %) against the body drawn',
    fx.length && worst <= GATE.penetrationRest, `the worst ${pct(worst)} over ${fx.length} characters`);
  const all = results.i2.fits.flatMap((x) => x.garments.map((g) => ({ ...g, outfit: x.outfit, character: x.character })));
  const better = all.filter((g) => g.insideFitOnNoFace > g.inside + 1e-4).length, worse = all.filter((g) => g.inside > g.insideFitOnNoFace + 1e-4);
  const move = Math.max(...results.i2.fits.map((x) => x.faceMoveMm));
  check('I2: the face moves the body (the neck and the shoulders), and the fit over the body with it goes no deeper into the body drawn than the fit without it',
    move > 1 && !worse.length, `the face moves the base up to ${move} mm; ${better} garment fits less inside with it, ${worse.length} more (${worse.slice(0, 2).map((g) => `${g.id} on ${g.character}`).join('; ') || 'none'})`);
  const tucked = results.i2.fits.filter((x) => x.outfit.startsWith('smart')).flatMap((x) => x.garments.filter((g) => g.tucked));
  check('I2: the smart preset\'s shirt is tucked (Q7) and fitted tucked', adultSmart.some((i) => i.tucked) ? tucked.length > 0 : true, `${tucked.length} tucked fits`);
  const slow = Math.max(...results.i2.fits.map((x) => x.ms));
  results.timing.fitMsWorst = slow;
}
// posing: the casual fixtures on the editor's character, each pose of the QA's range of motion, the editor's skin
// (corrected: SKINS[2]); and the rest posed back to the fit
{
  const dna = dnaOf({ age: 30 });
  withFace.f.fit(dna, itemsOf(fixtureOutfit));
  const h = withFace.h;
  h.bake_street(); h.prepare_pose();
  const rest = js.wardrobe_street_pose(h, '[]');
  const atRest = withFace.f.pose(rest, 2);
  let restOffMm = 0, ballMm = 0;
  const stance = withFace.f.stance();
  withFace.f.last.prepared.forEach((p, i) => {
    const P = clothOf(p, atRest[i].positions), A = withFace.f.last.fitted[i];
    // (the fit is in the body's rest, the pose in the street's rest: compared through the street rest's own map; the
    // shoes' street rest is their fit reposed and then bent at the balls for the stance they give, J5, so they are
    // compared with the rest the worker holds, and the bend is reported: a repose here would undo it)
    const shoe = p.data.manifest.category === 'footwear';
    const st = shoe ? p.X.street_rest() : p.X.repose(withFace.W, h, A);
    for (let k = 0; k < P.length; k++) restOffMm = Math.max(restOffMm, Math.abs(P[k] - st[k]) * 1000);
    if (shoe) {
      const raw = p.X.repose(withFace.W, h, A);
      for (let k = 0; k < raw.length; k++) ballMm = Math.max(ballMm, Math.abs(raw[k] - st[k]) * 1000);
    }
  });
  // (the reposes above undid the shoes' bend: the fitter reposes and bends them again at the next pose)
  withFace.f.last.reposed = false;
  results.i2.restPosedOffMm = +restOffMm.toFixed(2);
  results.i2.ballBendMm = +ballMm.toFixed(2);
  check('I2: posed at the street\'s rest, each garment is its fit reposed (the worker\'s pose follows the body; the shoes bent at the balls for their stance, J5)', restOffMm < 1,
    `${restOffMm.toFixed(2)} mm at the most; the shoes' bend at the balls ${ballMm.toFixed(1)} mm at the most (a pitch of ${stance ? stance.pitch.map((x) => ((x * 180) / Math.PI).toFixed(1)).join('° and ') : '—'}°)`);
  results.i2.poses = [];
  // (each pose stood in the shoes, as the editor poses it, J5: the feet pitched by the stance, and the toes bent back by
  // it with the shoes' toe box (heelToes; unbent, the bent shoes are 2.3 % into them). The hips' lift moves the body
  // and the cloth alike, so it is left out)
  const heelTurns = (stance?.pitch ?? []).map((a, k) => [k ? 'footR' : 'footL', [1, 0, 0], (a * 180) / Math.PI]);
  const toes = extraQuats(heelToes({}, stance), RIG.bones.map((b) => b.name));
  for (const [pname, turns] of Q.POSES) {
    const mtx = js.wardrobe_street_pose(h, JSON.stringify([...turns, ...heelTurns]));
    const posedG = withFace.f.pose(mtx, 2, toes);
    const posedBody = js.wardrobe_body_pose(h, mtx, 2);
    const Ps = withFace.f.last.prepared.map((p, i) => clothOf(p, posedG[i].positions));
    const pen = penetration(withFace, posedBody, Ps);
    results.i2.poses.push({ pose: pname, garments: withFace.f.last.prepared.map((p, i) => ({ id: p.data.manifest.id, inside: +pen[i].toFixed(4) })), body: posedBody, Ps });
  }
  // (Phase D's open bends, the knee in the squat and the elbow, as Phase H's QA marks them known: reported, not gated)
  const KNOWN = { squat: 'bottom', elbows: 'top' };
  const over = results.i2.poses.flatMap((x) => x.garments.filter((g) => g.inside > GATE.penetrationRom).map((g) => ({ ...g, pose: x.pose,
    known: KNOWN[x.pose] && F.categorySpec(library.find((l) => l.id === g.id).category).part === KNOWN[x.pose] ? 'Phase D\'s open bend' : null })));
  results.i2.romOver = over;
  check('I2: the fixtures posed by the worker over the QA\'s range of motion: penetration within §14 (≤ 2 %) but for Phase D\'s open bends', over.every((g) => g.known),
    `${results.i2.poses.map((x) => `${x.pose} ${pct(Math.max(...x.garments.map((g) => g.inside)))}`).join(', ')}${over.length ? `; over: ${over.map((g) => `${g.id} ${g.pose} ${pct(g.inside)}${g.known ? ` (${g.known})` : ''}`).join(', ')}` : ''}`);
}

// ---- I3: the outfit's rules and the base layer
{
  const lib = (id) => { const g = library.find((x) => x.id === id); return g ? LIB.asManifest(g) : undefined; };
  const adultTee = library.find((g) => g.id === 'fixture/adult/tee');
  const childTee = library.find((g) => g.id === 'fixture/child/tee');
  const o1 = { items: [{ slot: adultTee.layer, garment: adultTee.id }] };
  const v1 = F.validateOutfit(o1, 6, lib, 0.5);
  const hasBase = v1.worn.items.some((i) => i.garment === C.BASE_LAYER_GARMENT && i.slot === C.BASE_LAYER_SLOT);
  const band = v1.issues.find((i) => i.code === 'band');
  results.i3.adultTeeOnChild = { issues: v1.issues, worn: v1.worn.items };
  // (the outfit itself is the DNA's, left as it is: the tab lists the item "not worn at this age", the driver fits `worn`)
  const notWorn = !v1.worn.items.some((i) => i.garment === adultTee.id);
  check('I3: on a child (6 y) the base layer is put back and an adult\'s tee is not worn (W11, W12)', hasBase && band && notWorn,
    `${band?.message ?? 'no band issue'}; the base layer ${hasBase ? 'on' : 'missing'}`);
  const o2 = { items: [{ slot: C.BASE_LAYER_SLOT, garment: childTee.id }, { slot: 'inner', garment: C.BASE_LAYER_GARMENT }] };
  const v2 = F.validateOutfit(o2, 6, lib, 0.5);
  results.i3.baseSlot = v2.issues;
  const onlyLayer = v2.worn.items.filter((i) => i.slot === C.BASE_LAYER_SLOT).every((i) => i.garment === C.BASE_LAYER_GARMENT)
    && v2.worn.items.filter((i) => i.garment === C.BASE_LAYER_GARMENT).length === 1;
  check('I3: under 18 the base slot holds the base layer alone, and the base layer nowhere else', onlyLayer, v2.issues.map((i) => i.message).join('; ') || 'no issue');
  const v3 = F.validateOutfit({ items: [] }, 30, lib, 0.5);
  check('I3: an adult has no base layer put on', !v3.worn.items.some((i) => i.garment === C.BASE_LAYER_GARMENT), `${v3.worn.items.length} items`);
}
{
  // the child's outfit over the base layer (W12): the garments fitted over the base layer's shape, measured against it,
  // and the same outfit fitted over the bare skin measured against the base layer
  const outfit = results.i1.presets.child.find((p) => p.id === 'casual').items;
  const bare = fitterOf({ face: true, layer: false });
  results.i3.overLayer = [];
  for (const [label, b] of [['child 6 y, the editor\'s face', { age: 6 }], ['teen 14 y, the editor\'s face', { age: 14 }]]) {
    const items = (b.age < 12 ? outfit : results.i1.presets.teen.find((p) => p.id === 'casual').items);
    if (!items.length) continue;
    const dna = dnaOf(b);
    withFace.f.fit(dna, itemsOf(items));
    const over = characterBody(withFace).over;
    const own = penetration(withFace, over);
    bare.f.fit(dna, itemsOf(items));
    const was = penetration(bare, over);
    let lift = 0;
    const skin = characterBody(withFace).pos;
    for (let i = 0; i < skin.length; i += 3) lift = Math.max(lift, Math.hypot(over[i] - skin[i], over[i + 1] - skin[i + 1], over[i + 2] - skin[i + 2]) * 1000);
    results.i3.overLayer.push({ character: label, items: items.map((i) => i.id), layerLiftMm: +lift.toFixed(1),
      garments: withFace.f.last.prepared.map((p, i) => ({ id: p.data.manifest.id, insideLayer: +own[i].toFixed(4), insideLayerFitOnSkin: +was[i].toFixed(4) })) });
  }
  const rows = results.i3.overLayer.flatMap((x) => x.garments.map((g) => ({ ...g, character: x.character })));
  const worst = Math.max(...rows.map((g) => g.insideLayer)), wasWorst = Math.max(...rows.map((g) => g.insideLayerFitOnSkin));
  check('I3: under 18 the garments go over the base layer as drawn: within §14 (≤ 0.5 %) against its shape', rows.length && worst <= GATE.penetrationRest,
    `the worst ${pct(worst)} (fitted over the bare skin, ${pct(wasWorst)} inside the base layer); the layer lifts the skin up to ${Math.max(...results.i3.overLayer.map((x) => x.layerLiftMm))} mm`);
  const adultOver = (() => { withFace.f.fit(dnaOf({ age: 30 }), itemsOf(fixtureOutfit)); return characterBody(withFace).over; })();
  check('I3: over 18 there is no base layer to go over', adultOver === undefined, adultOver ? 'a layer' : 'none');
}

// ---- I4: the hats imported again, their front kept (the aligner turns no hat: pipeline.ts alignGarment)
if (process.env.SAMPLES !== '0') {
  const { importFile } = await import('../import.mjs');
  const { SAMPLES, sampleFile, sampleId } = await import('../samples.mjs');
  results.i4.hats = [];
  for (const s of SAMPLES.filter((x) => x.category === 'headwear.hat' && x.from === 'models/')) {
    const file = sampleFile(s);
    if (!file) { results.i4.hats.push({ name: s.name, error: 'not on this machine' }); continue; }
    const pics = `${OUT}/hats/${sampleId(s).split('/')[1]}`;
    const t = performance.now();
    try {
      const r = importFile(file, { category: s.category, bands: ['adult'], template: s.template, id: sampleId(s), name: s.name, licence: s.licence, author: s.author, source: s.source, align: 'auto' }, { noPack: true, pictures: pics });
      results.i4.hats.push({ name: s.name, status: r.report.status, yawDeg: +r.imported.report.align.yawDeg.toFixed(1), note: r.imported.report.align.note, issues: r.report.issues.map((i) => i.message), ms: Math.round(performance.now() - t) });
      r.imported.editor?.free?.();
    } catch (e) { results.i4.hats.push({ name: s.name, error: String(e.message).slice(0, 200) }); }
  }
  const H = existsSync(`${OUT_DOCS}/phase-h/check.json`) ? JSON.parse(readFileSync(`${OUT_DOCS}/phase-h/check.json`, 'utf8')) : { samples: [] };
  const before = (n) => H.samples?.find((x) => x.name === n)?.status;
  check('I4: the hats are imported unturned (their file\'s front) and no worse in the QA than Phase H\'s', results.i4.hats.length && results.i4.hats.every((h) => !h.error && h.yawDeg === 0 && (before(h.name) !== 'pass' || h.status === 'pass')),
    results.i4.hats.map((h) => `${h.name}: ${h.error ?? `${h.status} (Phase H: ${before(h.name) ?? '–'}), turned ${h.yawDeg}°`}`).join('; '));
}

// ---- pictures
{
  const tiles = [];
  const garmentsOf = (fx, Ps) => fx.f.last.prepared.map((p, i) => ({ pos: Ps ? Ps[i] : fx.f.last.fitted[i], tri: p.cloth.tri, color: [[70, 110, 200], [60, 70, 90], [150, 90, 60], [200, 190, 120]][i % 4] }));
  for (const [label, b, outfit] of [['ADULT, FIXTURES', { age: 30 }, fixtureOutfit], ['ADULT, CASUAL', { age: 30 }, adultCasual], ['HEAVY M, SMART', { age: 30, sex: 1, weight: 1, bodyFat: 0.9 }, adultSmart]]) {
    if (!outfit.length) continue;
    withFace.f.fit(dnaOf(b), itemsOf(outfit));
    const bd = body(characterBody(withFace).pos);
    tiles.push([0, 90, 180].map((yaw, k) => ({ img: render([bodyMesh(bd), ...garmentsOf(withFace)], { w: 180, h: 300, yaw, frame: bodyFrame(bd) }), label: k ? ['', 'SIDE', 'BACK'][k] : label })));
  }
  const childItems = results.i1.presets.child.find((p) => p.id === 'casual').items;
  if (childItems.length) {
    withFace.f.fit(dnaOf({ age: 6 }), itemsOf(childItems));
    // (the skin, and over it the base layer where it covers, as the stage draws it: W12, on every minor in every picture)
    const cb = characterBody(withFace), bd = body(cb.pos), iso = contract.baseLayer.iso, lt = [];
    for (let t = 0; t < bd.tri.length; t += 3) if (field[bd.tri[t]] >= iso && field[bd.tri[t + 1]] >= iso && field[bd.tri[t + 2]] >= iso) lt.push(bd.tri[t], bd.tri[t + 1], bd.tri[t + 2]);
    const layerMesh = { pos: cb.over, tri: Uint32Array.from(lt), color: KNIT };
    tiles.push([0, 90, 180].map((yaw, k) => ({ img: render([bodyMesh(bd), layerMesh, ...garmentsOf(withFace)], { w: 180, h: 300, yaw, frame: bodyFrame(bd) }), label: k ? ['', 'SIDE', 'BACK'][k] : 'CHILD, LAYER' })));
  }
  {
    withFace.f.fit(dnaOf({ age: 30 }), itemsOf(fixtureOutfit));
    withFace.h.bake_street(); withFace.h.prepare_pose();
    const row = [], st = withFace.f.stance(), toes = extraQuats(heelToes({}, st), RIG.bones.map((b) => b.name));
    const heelTurns = (st?.pitch ?? []).map((a, k) => [k ? 'footR' : 'footL', [1, 0, 0], (a * 180) / Math.PI]);
    for (const [pname, turns] of Q.POSES) {
      const mtx = js.wardrobe_street_pose(withFace.h, JSON.stringify([...turns, ...heelTurns]));
      const g = withFace.f.pose(mtx, 2, toes);
      const pb = body(js.wardrobe_body_pose(withFace.h, mtx, 2));
      row.push({ img: render([bodyMesh(pb), ...garmentsOf(withFace, withFace.f.last.prepared.map((p, i) => clothOf(p, g[i].positions)))], { w: 180, h: 300, yaw: 0, frame: bodyFrame(pb, 1.25) }), label: pname.toUpperCase() });
    }
    tiles.push(row);
  }
  png(`${OUT}/fit.png`, sheet(tiles, 'PHASE I: THE WORKER\'S FIT'));
}
for (const p of results.i2.poses ?? []) { delete p.body; delete p.Ps; }

writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
const failed = results.checks.filter((c) => !c.ok);
console.log(`${results.checks.length - failed.length} of ${results.checks.length} checks pass; ${OUT}/check.json`);
process.exit(failed.length ? 1 : 0);
