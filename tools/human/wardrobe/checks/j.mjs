// Phase J's check (PROMPT §13 Phase J, §11, §7.10, §13.1; ADR-0026): the runtime the wardrobe worker and the game run,
// in Node on the same wasm.
//   node tools/human/wardrobe/checks/j.mjs
// J1 fitOutfit and its cache: the same outfit again fits nothing; a ring dragged fits the layers over it only; a layer changed fits it
//    and what is above it, and gives the same arrays as a fresh fit of the whole; another body fits all; §13.1's
//    times (one garment, an outfit of six, at the editor level; a garment at the near level).
// J2 the skinned garments: each garment's street rest, full-rig weights and corrective morphs (Fitter.skinned), posed
//    as a GPU would (the body's bone matrices, its keys' weights) against the worker's own pose (Fitter.pose): the same
//    positions; the influences and the weight sums.
// J3 the hide: the outfit's coverage on this body (F1's rays), its records and its triangles, against the packaged
//    masks; what shows when one garment is taken off.
// J4 the outfit API: wear, remove, list; a slot's garment replaced; under 18 the base layer kept and an adult's
//    garment refused; wearing a hat re-fits only the hat.
// J5 the heel solver: the stance of each adult shoe (pitch, lift, h_heel, s_b), the rig's pose (withHeel, then the
//    street matrices) against G3's (wardrobe_heel_pose), and the shoes planted on the floor in it.
// J6 the street pack read back: every variant within budget, each file as recorded, the minors' base layer, the stance
//    carried; the palette's prints (1 in 40 of each sex) and hats; the dressed crowd's draws and triangles.
// J7 the main character: settings.hero carried onto the wardrobe's rings, what he has off, the edits fitted on his body,
//    a picture of each shirt from every side (phase-j/hero.png).
// G5 wired: the worn hat's inside from the runtime's fit, the hair's rule on points grown off the scalp.
// Writes docs/adam/wardrobe/phase-j/check.json. Exit 1 if a check fails.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { performance } from 'node:perf_hooks';
import { OUT_DOCS, REGION, body, bodyFrame, bodyMesh, png, render, sheet } from '../lib.mjs';
import { fitterOf, dataOf, dnaText, library, js, wasm, tsModule, LIB, RIG } from '../runtime_node.mjs';

const OUT = `${OUT_DOCS}/phase-j`;
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], j1: {}, j2: {}, j3: {}, j4: {}, j5: {}, j6: {}, j7: {}, g5: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const f2 = (x) => +x.toFixed(2);
const mm = (x) => +(x * 1000).toFixed(2);
const maxDiff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
const { withHeel } = await tsModule('src/human/wardrobe/runtime/heel.ts');
const { OutfitApi } = await tsModule('src/human/wardrobe/runtime/outfit.ts');
const { streetMatrices } = await tsModule('src/human/rig/ik.ts');
const { restPose } = await import('@clay/editor/rig/skeleton');

const BASE = (await tsModule('src/human/contract.ts')).BASE_LAYER_GARMENT;
const item = (id, extra = {}) => { const d = dataOf(id); return { garment: d, slot: d.manifest.layer, ...extra }; };
const ADULT = dnaText({ age: 30, sex: 0.7 });
const BODIES = [{ age: 30, sex: 0.2 }, { age: 30, sex: 0.8, weight: 0.8 }, { age: 45, sex: 0.5, muscle: 0.8 }, { age: 22, sex: 0.3, weight: 0.2 }, { age: 60, sex: 0.9 }].map(dnaText);
// (the recipes' crew tee and jeans: the imported clothes left the library, Kobina's 28 Nov)
const casual = ['bespoke/adult/men-tee-crew', 'bespoke/adult/men-jeans', 'fixture/adult/shoes'];
const SIX = ['fixture/adult/tee', 'fixture/adult/trousers', 'fixture/adult/jumper', 'fixture/adult/jacket', 'fixture/adult/shoes', 'fixture/adult/cap'];

// ---- J1: the cache
{
  const { f } = fitterOf();
  const items = casual.map((id) => item(id));
  const a = f.fit(ADULT, items);
  const b = f.fit(ADULT, items);
  const same = a.garments.every((g, k) => maxDiff(g.positions, b.garments[k].positions) === 0);
  check('J1: the same outfit on the same body again fits nothing and gives the same arrays', b.fitted.length === 0 && b.reused.length === items.length && same,
    `${b.fitted.length} fitted, ${b.reused.length} from the cache, ${f2(b.ms)} ms (the first ${f2(a.ms)} ms, its garments made ready)`);
  // a ring edited: its own garment is not fitted again (the rings come after the fit, out of its key), the layers over
  // it are, over the cloth as edited (K4: a tee's hem widened went through the jacket over it), as a fresh fit has them
  const ringOn = (k) => items.map((it, j) => (j === k ? { ...it, rings: { whole: [0, 0, 0, 0, 0, 0, 1.06, 1, 1, 1] } } : it));
  const outer = items.length - 1 - [...items].reverse().findIndex((it) => it.slot === 'feet');
  const c0 = f.fit(ADULT, ringOn(0));
  const fresh0 = fitterOf().f.fit(ADULT, ringOn(0));
  const c0Diff = Math.max(...c0.garments.map((g, k) => maxDiff(g.positions, fresh0.garments[k].positions)));
  f.fit(ADULT, items);
  const c = f.fit(ADULT, ringOn(outer));
  check('J1: a ring edited fits only the layers over it, as a fresh fit does (the shoes\' over nothing: none fitted)', c.fitted.length === 0 && maxDiff(c.garments[outer].positions, a.garments[outer].positions) > 0.001
    && !c0.fitted.includes(0) && c0Diff === 0 && maxDiff(c0.garments[0].positions, a.garments[0].positions) > 0.001,
    `the shoes edited: ${c.fitted.length} fitted (${f2(c.ms)} ms), moved ${mm(maxDiff(c.garments[outer].positions, a.garments[outer].positions))} mm; the tee edited: ${c0.fitted.map((i) => items[i].garment.manifest.id.split('/')[1]).join(', ') || 'none'} fitted over it (${f2(c0.ms)} ms), ${mm(c0Diff)} mm from a fresh fit`);
  // a ring edit's change to the body's hide (the K4 review: a hem moved up kept the skin under it hidden, a hole): the
  // trousers shortened by their whole's length show skin their mask hid; a ring's drag (quickHide) hides the mask
  const ti = items.findIndex((it) => it.garment.manifest.category.startsWith('bottom.'));
  const shortOn = (L) => items.map((it, j) => (j === ti ? { ...it, rings: { whole: [0, 0, 0, 0, 0, 0, 1, 1, 1, L] } } : it));
  const count = (m) => m.reduce((n, w) => { let x = w >>> 0, k = 0; while (x) { k += x & 1; x >>>= 1; } return n + k; }, 0);
  const asMade = f.fit(ADULT, items).hidden.slice();
  const tShort = performance.now(), shortened = f.fit(ADULT, shortOn(0.7)), shortMs = performance.now() - tShort;
  const dragged = f.fit(ADULT, shortOn(0.72), { quickHide: true });
  const shown = asMade.reduce((n, w, k) => n + count([w & ~shortened.hidden[k]]), 0);
  check('J1: a ring edit takes its change to the body\'s hide (the trousers at 70 % show skin their mask hid; a ring\'s drag hides the mask)',
    shown > 200 && dragged.hidden.every((w, k) => w === asMade[k]),
    `${shown} of ${count(asMade)} body triangles shown, ${count(shortened.hidden)} hidden, in ${f2(shortMs)} ms (its rays as fitted and as edited, the layers over it fitted again); a drag's preview ${dragged.hidden.every((w, k) => w === asMade[k]) ? 'the mask as made' : 'NOT the mask as made'}`);
  // a layer changed: the shoes for others, then the outer layer added
  const swapped = items.map((it) => (it.slot === 'feet' ? item('artist/mh-sneakers') : it));
  const d = f.fit(ADULT, swapped);
  const fresh = fitterOf().f.fit(ADULT, swapped);
  const dDiff = Math.max(...d.garments.map((g, k) => maxDiff(g.positions, fresh.garments[k].positions)));
  const withJacket = [...swapped, item('fixture/adult/jacket')];
  const e = f.fit(ADULT, withJacket);
  const freshE = fitterOf().f.fit(ADULT, withJacket);
  const eDiff = Math.max(...e.garments.map((g, k) => maxDiff(g.positions, freshE.garments[k].positions)));
  results.j1.partial = { shoes: { fitted: d.fitted.map((i) => swapped[i].garment.manifest.id), reused: d.reused.length, ms: f2(d.ms), againstFreshMm: mm(dDiff) }, jacket: { fitted: e.fitted.map((i) => withJacket[i].garment.manifest.id), reused: e.reused.length, ms: f2(e.ms), againstFreshMm: mm(eDiff) } };
  check('J1: a layer changed fits it and those above it only, the same as a fresh fit of the whole', d.fitted.length === 1 && e.fitted.every((i) => ['outer', 'feet', 'head', 'face'].includes(withJacket[i].slot)) && e.fitted.length === 2 && dDiff === 0 && eDiff === 0,
    `new shoes: ${results.j1.partial.shoes.fitted.join(', ')} fitted, ${d.reused.length} kept (${f2(d.ms)} ms, the sneakers made ready); a jacket on: ${results.j1.partial.jacket.fitted.join(', ')} fitted (${f2(e.ms)} ms); against fresh fits ${mm(Math.max(dDiff, eDiff))} mm`);
  const g = f.fit(BODIES[0], items);
  check('J1: another body fits every layer (the DNA is in the key)', g.fitted.length === items.length, `${g.fitted.length} of ${items.length}`);
  results.j1.cache = f.cacheStats();
  results.j1.genVersion = js.wardrobe_gen_version();
}
// §13.1's times: each fit on a new body (a miss), the garments made ready before
{
  const { f } = fitterOf();
  const one = [], outfit = [], near = [], measured = [];
  const oneItem = [item('fixture/adult/tee')], sixItems = SIX.map((id) => item(id));
  const nearItems = SIX.map((id) => ({ garment: dataOf(id, 2), slot: dataOf(id).manifest.layer }));
  f.fit(ADULT, oneItem); f.fit(ADULT, sixItems); f.fit(ADULT, nearItems);
  const bake = [];
  for (const dna of BODIES) {
    // (the body baked first, its own step: §11's fitOutfit takes the bake; then each fit with the cache emptied)
    const t0 = performance.now(); f.fit(dna, []); bake.push(performance.now() - t0);
    for (const [arr, its] of [[one, oneItem], [outfit, sixItems], [near, nearItems]]) {
      f.clearCache();
      const t1 = performance.now(); const r = f.fit(dna, its, { measure: false }); arr.push(performance.now() - t1);
      if (r.fitted.length !== its.length) throw new Error('the timing fit was cached');
    }
    // (the editor's: with the overlays' measures)
    f.clearCache();
    const t2 = performance.now(); f.fit(dna, sixItems); measured.push(performance.now() - t2);
  }
  results.j1.bakeMs = f2(med(bake));
  results.j1.editorOutfitOfSixMs = f2(med(measured));
  const nearPer = med(near) / nearItems.length;
  results.j1.timing = { oneGarmentMs: f2(med(one)), outfitOfSixMs: f2(med(outfit)), nearPerGarmentMs: f2(nearPer), samples: BODIES.length,
    vertices: { tee: dataOf('fixture/adult/tee').lod.vertices, six: sixItems.reduce((s, x) => s + x.garment.lod.vertices, 0) } };
  check('J1 §13.1: one garment at the editor level ≤ 8 ms, an outfit of six ≤ 40 ms, the near level ≤ 1.5 ms a garment (medians in Node, one thread)',
    med(one) <= 8 && med(outfit) <= 40 && nearPer <= 1.5, `one ${f2(med(one))} ms, six ${f2(med(outfit))} ms, near ${f2(nearPer)} ms a garment (the body's bake ${f2(med(bake))} ms before; the editor's six with the overlays' measures ${f2(med(measured))} ms)`);
}

// ---- J2: skinned garments, posed as the GPU would, against the worker's pose
{
  const { f, h } = fitterOf();
  const items = [...casual, 'fixture/adult/glasses'].map((id) => item(id));
  f.fit(ADULT, items);
  const SK = f.skinned(0);
  const turns = {
    armsUp: [['upperArmL', [0, 0, 1], -150], ['upperArmR', [0, 0, 1], 150]],
    squat: [['thighL', [1, 0, 0], -100], ['thighR', [1, 0, 0], -100], ['shinL', [1, 0, 0], 110], ['shinR', [1, 0, 0], 110]],
    stride: [['thighL', [1, 0, 0], -40], ['thighR', [1, 0, 0], 25], ['shinR', [1, 0, 0], 40], ['upperArmL', [1, 0, 0], 30]],
  };
  const rows = [];
  let worst = 0, sums = 0, infl = 0, morphs = 0;
  for (const sk of SK) {
    if (sk.bone !== null) continue;
    infl = Math.max(infl, sk.influences);
    for (let r = 0; r < sk.skinWeight.length / sk.influences; r++) { let s = 0; for (let k = 0; k < sk.influences; k++) s += sk.skinWeight[r * sk.influences + k]; sums = Math.max(sums, Math.abs(s - 1)); }
    morphs += sk.morphs.length;
  }
  for (const [name, t] of Object.entries(turns)) {
    const street = js.wardrobe_street_pose(h, JSON.stringify(t));
    const worker = f.pose(street, 2);
    // the body's pose now: its bones (street rest to pose, 12 a full-rig bone) and its keys' weights
    const nb = RIG.bones.length, bones = new Float32Array(wasm.memory.buffer, h.pose_bones_ptr(), 12 * nb).slice();
    const keys = JSON.parse(h.pose_keys()).map((x) => x.w);
    SK.forEach((sk, gi) => {
      if (sk.bone !== null) return;
      const n = sk.position.length / 3, rest = sk.position.slice(), out = new Float32Array(3 * n);
      for (const m of sk.morphs) { const a = keys[m.key] ?? 0; if (!a) continue; m.index.forEach((r, i) => { for (let c = 0; c < 3; c++) rest[3 * r + c] += a * m.delta[3 * i + c]; }); }
      for (let r = 0; r < n; r++) for (let k = 0; k < sk.influences; k++) {
        const w = sk.skinWeight[r * sk.influences + k];
        if (!w) continue;
        const B = bones.subarray(12 * sk.skinIndex[r * sk.influences + k]);
        for (let c = 0; c < 3; c++) out[3 * r + c] += w * (B[4 * c] * rest[3 * r] + B[4 * c + 1] * rest[3 * r + 1] + B[4 * c + 2] * rest[3 * r + 2] + B[4 * c + 3]);
      }
      const dmax = maxDiff(out, worker[gi].positions);
      worst = Math.max(worst, dmax);
      rows.push({ pose: name, garment: sk.id, mm: mm(dmax), activeKeys: keys.filter((x) => x > 0).length });
    });
  }
  results.j2 = { rows, influences: infl, weightSumOff: sums, morphs };
  check('J2: the skinned garments posed by the body\'s bones and its keys\' weights are the worker\'s pose (the GPU\'s skin is the editor\'s)', worst < 1e-4,
    `${rows.length} garment-poses, at most ${mm(worst)} mm apart; ${morphs} corrective morphs mirrored`);
  check('J2: at most 8 influences a vertex at the editor level, the weights summing to 1 ± 1e-5', infl <= 8 && sums <= 1e-5, `${infl} influences, the sums off by ${sums.toExponential(1)} at most`);
  const SK1 = f.skinned(1);
  check('J2: the close level\'s skin has 4 influences', SK1.every((s) => s.bone !== null || s.influences <= 4), SK1.map((s) => s.influences).join(', '));
}

// ---- J3: the hide on the character's body
{
  const { f } = fitterOf();
  const items = [...casual, 'fixture/adult/cap'].map((id) => item(id));
  const r = f.fit(BODIES[1], items);
  const hd = f.hide(0);
  const count = (m) => { let c = 0; for (const w of m) { let x = w >>> 0; while (x) { x &= x - 1; c++; } } return c; };
  const packaged = count(r.hidden), here = count(hd.triangles), both = count(Uint32Array.from(r.hidden, (w, i) => w & hd.triangles[i]));
  // records: each base vertex's bits, against the coverages
  const n = hd.records.length;
  let recOk = true;
  for (let v = 0; v < n && recOk; v++) for (let g = 0; g < hd.covered.length; g++) if (((hd.records[v] >>> g) & 1) !== ((hd.covered[g][v >> 5] >>> (v & 31)) & 1)) { recOk = false; break; }
  // the shoes taken off: what shows is what only they covered
  const shoesK = items.findIndex((it) => it.slot === 'feet');
  let shows = 0;
  for (let v = 0; v < n; v++) if (hd.records[v] === 1 << shoesK) shows++;
  results.j3 = { packagedTriangles: packaged, thisBodyTriangles: here, inBoth: both, ms: f2(hd.ms), shoesOnly: shows, garments: items.map((i) => i.garment.manifest.id) };
  check('J3: the outfit\'s hide made on the body worn (F1\'s rays) and the records agree; the shoes off shows what only they covered', recOk && here > 0 && shows > 0,
    `${here} body triangles hidden on the heavy body (${packaged} by the packaged masks made on the references, ${both} in both) in ${f2(hd.ms)} ms; the shoes alone cover ${shows} base vertices`);
}

// ---- J4: the outfit API
{
  const byId = new Map(library.map((g) => [g.id, LIB.asManifest(g)]));
  const host = (age, sex = 0.5) => ({ manifest: (id) => byId.get(id), age: () => age, sex: () => sex });
  const adult = new OutfitApi(host(30));
  const w1 = adult.wear('fixture/adult/tee'), w2 = adult.wear('bespoke/adult/men-jeans'), w3 = adult.wear('bespoke/adult/men-tee-crew');
  const listed = adult.list().map((i) => i.garment);
  check('J4: wear and list; a tee worn where one is takes the first off', w1.ok && w2.ok && w3.ok && w3.removed.join() === 'fixture/adult/tee' && listed.join() === 'bespoke/adult/men-jeans,bespoke/adult/men-tee-crew',
    `worn ${listed.join(', ')}; the crew tee took off ${w3.removed.join(', ')}`);
  const rm = adult.remove('bespoke/adult/men-tee-crew');
  check('J4: remove takes a garment off', rm.ok && adult.list().length === 1, adult.list().map((i) => i.garment).join(', '));
  const child = new OutfitApi(host(6));
  const c1 = child.wear('fixture/child/tee'), c2 = child.wear('fixture/adult/jacket'), c3 = child.remove(BASE);
  const cl = child.list().map((i) => i.garment);
  results.j4 = { adult: listed, child: cl, refused: { adultJacket: c2.issues.map((i) => i.message), baseLayer: c3.issues.map((i) => i.message) } };
  check('J4: under 18 the base layer is worn first and can\'t be taken off; an adult\'s jacket is refused', c1.ok && !c2.ok && c2.issues[0]?.code === 'band' && !c3.ok && c3.issues[0]?.code === 'base-locked' && cl[0] === BASE,
    `${cl.join(', ')}; ${c2.issues[0]?.message}; ${c3.issues[0]?.message}`);
  // wearing a hat fits the hat only (the API's items through the Fitter: J1's cache)
  const { f } = fitterOf();
  const api = new OutfitApi(host(30));
  for (const id of casual) api.wear(id);
  const asFit = () => api.wearItems().map((i) => ({ garment: dataOf(i.id), slot: i.slot, tucked: i.tucked, rings: i.rings }));
  f.fit(ADULT, asFit());
  api.wear('artist/bucket-hat');
  const r = f.fit(ADULT, asFit());
  const fittedIds = r.fitted.map((i) => asFit()[i].garment.manifest.id);
  check('J4: wearing a hat re-fits only the hat', fittedIds.join() === 'artist/bucket-hat', `fitted ${fittedIds.join(', ')}, ${r.reused.length} kept, ${f2(r.ms)} ms`);
}

// ---- J5: the heel solver
{
  const { f, h } = fitterOf();
  const shoes = library.filter((g) => g.category === 'footwear' && g.ageBands.includes('adult')).map((g) => g.id);
  const rest48 = () => new Float32Array(wasm.memory.buffer, h.street_ptr(), 3 * 48).slice();
  const rows = [];
  let mOk = true, plantOk = true, worstM = 0;
  for (const id of shoes) {
    f.fit(ADULT, [item(id)]);
    const s = f.stance();
    // the rig's pose: the rest stood in the shoes (withHeel, then Clay's street matrices) against G3's
    const p = withHeel(restPose(), s), r48 = rest48();
    const mine = streetMatrices(r48, p).subarray(0, 12 * 18);
    const g3 = js.wardrobe_heel_pose(h, Float32Array.from(s.pitch), new Float32Array(6).fill(0), 0).subarray(0, 12 * 18);
    // (G3's lift for the balls given; here the lift is the stance's: compare the turns, then the lift on its own)
    let dm = 0;
    for (let b = 0; b < 18; b++) for (let rr = 0; rr < 3; rr++) for (let c = 0; c < 3; c++) dm = Math.max(dm, Math.abs(mine[12 * b + 4 * rr + c] - g3[12 * b + 4 * rr + c]));
    worstM = Math.max(worstM, dm);
    if (dm > 1e-4) mOk = false;
    // the shoes posed in it: their lowest point on each side against the floor the barefoot body stood on
    const posed = f.pose(Float32Array.from(mine), 0);
    const P = posed[0].positions;
    const st = js.wardrobe_body_street_rest(h);
    let floor = Infinity;
    for (let v = 1; v < st.length; v += 3) floor = Math.min(floor, st[v]);
    const low = [Infinity, Infinity];
    for (let v = 0; v < P.length / 3; v++) { const k = P[3 * v] > 0 ? 0 : 1; low[k] = Math.min(low[k], P[3 * v + 1]); }
    const off = low.map((x) => mm(x - floor));
    if (off.some((x) => Math.abs(x) > 3)) plantOk = false;
    rows.push({ shoe: id, pitchDeg: s.pitch.map((x) => f2((x * 180) / Math.PI)), liftMm: mm(s.lift), heelHeightMm: s.heelHeight.map((x) => (x === null ? null : mm(x))), ballSoleMm: s.ballSole.map((x) => (x === null ? null : mm(x))), lowestOverFloorMm: off });
  }
  results.j5 = { rows, turnsAgainstG3: worstM };
  for (const r of rows) console.log(`     ${r.shoe}: ${r.pitchDeg.join('°/')}° lift ${r.liftMm} mm, h_heel ${r.heelHeightMm.join('/')} s_b ${r.ballSoleMm.join('/')} mm, lowest ${r.lowestOverFloorMm.join('/')} mm`);
  const heelShoe = rows.find((r) => r.shoe === 'artist/high-heel-shoes'), flat = rows.find((r) => r.shoe === 'artist/mh-sneakers');
  check('J5: the stance by the heel: the high heels pitch the feet over 20° and lift the hips over 5 cm, the trainers under 5°', heelShoe && heelShoe.pitchDeg[0] > 20 && heelShoe.liftMm > 50 && flat && Math.abs(flat.pitchDeg[0]) < 5,
    `${heelShoe?.pitchDeg[0]}° and ${heelShoe?.liftMm} mm; trainers ${flat?.pitchDeg[0]}°`);
  check('J5: the rig\'s pose in the shoes (withHeel) turns the feet as G3\'s heel pose does', mOk, `the matrices within ${worstM.toExponential(1)}`);
  check('J5: in the stance every adult shoe stands on the floor (its lowest within 3 mm of it, both sides)', plantOk, rows.map((r) => `${r.shoe.split('/')[1]} ${r.lowestOverFloorMm.join('/')}`).join('; '));
}

// ---- J6: the street's dressed people (street_pack.mjs's output, read back as the people program reads it)
{
  const DIR = here('public/data/v1/npc/human/dressed');
  const { readDressed, DRESSED_CLASSES } = await tsModule('src/human/wardrobe/runtime/dressed.ts');
  const { personPalette, kindShares, PRINT_SHARE, HAT_SHARE, KIND_PALETTES } = await tsModule('src/human/wardrobe/runtime/streetPalette.ts');
  const index = existsSync(`${DIR}/index.json`) ? JSON.parse(readFileSync(`${DIR}/index.json`, 'utf8')) : null;
  if (!index) check('J6: the street pack is built (node tools/human/wardrobe/street_pack.mjs)', false, `no ${DIR}/index.json`);
  else {
    const over = [], bad = [];
    let tris = { near: [], middle: [], far: [] };
    for (const c of index.combos) {
      for (const [ln, l] of Object.entries(c.levels)) { if (!l.within || l.triangles > index.budget[ln]) over.push(`${c.variant}.${c.kind} ${ln} ${l.triangles}`); tris[ln].push(l.triangles); }
      const levels = readDressed(new Uint8Array(readFileSync(`${DIR}/${c.file}`)).buffer);
      levels.forEach((l) => {
        const rec = c.levels[l.name], n = l.vertices;
        let wOk = true, iOk = true, cOk = true;
        for (let v = 0; v < n && wOk; v++) { const s4 = l.skinWeight[4 * v] + l.skinWeight[4 * v + 1] + l.skinWeight[4 * v + 2] + l.skinWeight[4 * v + 3]; if (Math.abs(s4 - 255) > 2) wOk = false; }
        for (const x of l.index) if (x >= n) { iOk = false; break; }
        for (const x of l.cls) if (x >= DRESSED_CLASSES.length) { cOk = false; break; }
        const bonesOk = l.skinIndex.every((b) => b < 18);
        if (l.index.length / 3 !== rec.triangles || n !== rec.vertices || !wOk || !iOk || !cOk || !bonesOk) bad.push(`${c.file} ${l.name}: ${l.index.length / 3}/${rec.triangles} tris, ${n}/${rec.vertices} verts, weights ${wOk}, index ${iOk}, classes ${cOk}, bones ${bonesOk}`);
      });
    }
    const range = (a) => (a.length ? `${Math.min(...a)}–${Math.max(...a)}` : '–');
    results.j6.pack = { combos: index.combos.length, variants: new Set(index.combos.map((c) => c.variant)).size, kinds: Object.keys(index.kinds), unpacked: Object.keys(index.unpacked ?? {}),
      triangles: Object.fromEntries(Object.entries(tris).map(([k, a]) => [k, range(a)])), modes: Object.fromEntries(['near', 'middle', 'far'].map((ln) => [ln, [...new Set(index.combos.map((c) => c.levels[ln].mode))]])) };
    check('J6: every dressed variant within the street budgets at every level (near 7k, middle 1.6k, far 450)', index.combos.length > 0 && !over.length,
      `${index.combos.length} variants (${results.j6.pack.variants} archetypes × their kinds): near ${range(tris.near)}, middle ${range(tris.middle)}, far ${range(tris.far)}${over.length ? `; over: ${over.join(', ')}` : ''}`);
    check('J6: each file reads back as recorded (counts, the 18 street bones, weights summing to 255, indices and classes in range)', !bad.length, bad.slice(0, 4).join('; ') || `${index.combos.length * 3} levels`);
    const minors = index.combos.filter((c) => c.minor);
    const knitOk = minors.every((c) => {
      const l = readDressed(new Uint8Array(readFileSync(`${DIR}/${c.file}`)).buffer)[0];
      return l.cls.some((x) => DRESSED_CLASSES[x] === 'KNIT') || c.garments.length > 0;
    });
    check('J6: the minors are dressed over the base layer (W12)', minors.length > 0 && knitOk && minors.every((c) => c.garments.every((g) => !g.id.startsWith('fixture/adult/'))), `${minors.length} minor variants, none in an adult garment`);
    const heels = index.combos.filter((c) => c.heel);
    check('J6: each dressed variant carries its shoes\' stance for the clip (J5)', heels.length === index.combos.length && heels.every((c) => c.heel.pitch.every(Number.isFinite) && c.heel.lift >= 0 && c.heel.lift < 0.12),
      [...new Map(heels.map((c) => [c.heel.shoe, c.heel])).entries()].map(([s, h]) => `${s.split('/')[1]} ${f2((h.pitch[0] * 180) / Math.PI)}° ${mm(h.lift)} mm`).join('; '));
  }
  // the palette: a print only on a print outfit (ADR-0015: never on a casual or formal garment), the print outfits 1 in
  // 40 of each sex by kindShares, the hat at 1 in 3 where the kind has one, a suit's jacket its trousers'
  const clothing = await import('@clay/npc/clothing');
  const palettes = Object.fromEntries(clothing.PALETTES.map((p) => [p.key, p.colours]));
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const TOP = 4 * DRESSED_CLASSES.indexOf('TOP') + 3, ACC = 4 * DRESSED_CLASSES.indexOf('ACC') + 3, B = 4 * DRESSED_CLASSES.indexOf('BOTTOM'), O = 4 * DRESSED_CLASSES.indexOf('OUTER');
  let casualPrints = 0, printed = 0, nPrintKinds = 0;
  const hats = {};
  for (const o of clothing.OUTFIT_KINDS) {
    const n = 4000;
    let pr = 0, hat = 0;
    for (let i = 0; i < n; i++) { const p = personPalette(o.name, palettes, [0.3, 0.2, 0.15], rnd, !!o.print); pr += p[TOP]; hat += p[ACC]; }
    if (o.print) { printed += pr === n ? 1 : 0; nPrintKinds++; } else casualPrints += pr;
    if (KIND_PALETTES[o.name]?.ACC) hats[o.name] = hat / n;
  }
  const sexShare = (female) => [...kindShares(clothing.OUTFIT_KINDS.filter((o) => o.female === female)).entries()].filter(([k]) => clothing.OUTFIT_KINDS.find((o) => o.name === k).print).reduce((s, [, v]) => s + v, 0);
  const packedShare = (female) => [...kindShares(clothing.OUTFIT_KINDS.filter((o) => o.female === female && KIND_PALETTES[o.name])).values()].reduce((s, v) => s + v, 0);
  const share = { m: sexShare(false), f: sexShare(true), packedM: packedShare(false), packedF: packedShare(true) };
  let suitOk = true;
  for (let i = 0; i < 200; i++) { const p = personPalette('suit', palettes, [0.3, 0.2, 0.15], rnd); if (p[B] !== p[O] || p[B + 1] !== p[O + 1] || p[B + 2] !== p[O + 2]) suitOk = false; }
  results.j6.palette = { share, casualPrints, printKinds: nPrintKinds, hats, printShare: PRINT_SHARE, hatShare: HAT_SHARE, kinds: Object.keys(KIND_PALETTES) };
  const hatOk = Object.values(hats).length > 0 && Object.values(hats).every((h) => Math.abs(h - 1 / 3) < 0.03);
  check('J6: a print only on a print outfit (ADR-0015: never on a casual or formal garment), the print outfits 1 in 40 of each sex, the hat on 1 in 3 where the kind has one, a suit\'s jacket in its trousers\' cloth',
    casualPrints === 0 && printed === nPrintKinds && nPrintKinds > 0 && Math.abs(share.m - PRINT_SHARE) < 1e-9 && Math.abs(share.f - PRINT_SHARE) < 1e-9 && Math.abs(share.packedM - 1) < 1e-9 && Math.abs(share.packedF - 1) < 1e-9 && hatOk && suitOk,
    `no print on ${clothing.OUTFIT_KINDS.length - nPrintKinds} casual and formal kinds, every one on ${nPrintKinds} print kinds; the print kinds ${(share.m * 100).toFixed(2)} % of men and ${(share.f * 100).toFixed(2)} % of women (none packed yet, so none on the street); hats ${Object.entries(hats).map(([k, h]) => `${k} ${(h * 100).toFixed(1)} %`).join(', ')}`);
  // the crowd's cost dressed (tools/human/crowd_bench.mjs --dressed): the same draws, triangles no more
  const perf = readdirSync(here('docs/perf')).filter((f) => f.endsWith('-crowd-dressed.json')).sort().at(-1);
  if (perf) {
    const rows = JSON.parse(readFileSync(here(`docs/perf/${perf}`), 'utf8')).dressed ?? [];
    results.j6.bench = { file: `docs/perf/${perf}`, rows };
    check('J6: the dressed crowd draws no more than the undressed (no extra draws on the street) and no more triangles', rows.length > 0 && rows.every((r) => r.draws[1] === r.draws[0] && r.triangles[1] <= r.triangles[0]),
      rows.map((r) => `${r.preset} ${r.view} ${r.draws[1]} draws, ${r.triangles[0]}→${r.triangles[1]} tris, ${r.addedMs >= 0 ? '+' : ''}${r.addedMs} ms (noise ${r.noiseMs})`).join('; '));
  }
}

// ---- J7: the main character's clothes through the wardrobe (hero.ts: settings.hero onto the library's garments)
{
  const { heroOutfit, HERO_SHIRTS, HERO_GARMENTS } = await tsModule('src/human/wardrobe/runtime/hero.ts');
  const namesOf = (id) => [...dataOf(id).manifest.openings.map((o) => o.name), 'whole'];
  const missing = [...Object.values(HERO_GARMENTS), ...HERO_SHIRTS.map((s) => s.garment)].filter((id) => !library.some((g) => g.id === id));
  check('J7: his garments are in the library (the cargo pants, the Air Max, the bucket hat, his three shirts)', !missing.length, missing.join(', ') || [...Object.values(HERO_GARMENTS), ...HERO_SHIRTS.map((s) => s.garment)].join(', '));
  // his saved edits as the editor writes them (Clay's settings.hero: a ring's nine numbers, a whole's ten)
  const E = (h = 0, size = 1, width = 1, depth = 1) => [h, 0, 0, 0, 0, 0, size, width, depth];
  const settings = {
    shirt: 'vneck',
    pants_waist: E(0.02, 1.06), pants_foot_l: E(0, 1.25), pants_foot_r: E(0, 1.25), pants_knee_l: E(0, 1.1),
    'tee_sleeve_end_l@vneck': E(-0.02, 1.2), 'tee_sleeve_end_r@vneck': E(-0.02, 1.2), 'tee_waist@vneck': E(0, 1.08), 'tee_neck@colorblock': E(0, 1.1),
    hat_bottom: E(0, 1.05), hat_top: E(0.01),
    shoes_whole_l: [0, 0, 0, 0, 0, 0, 1.04, 1, 1, 1], shoes_whole_r: [0, 0, 0, 0, 0, 0, 1.04, 1, 1, 1], shoes_opening_l: E(0, 1.1),
  };
  const ho = heroOutfit(settings, namesOf);
  const carried = Object.fromEntries(ho.carried.map((c) => [c.key, c.ring]));
  results.j7 = { shirt: ho.shirt, carried: ho.carried, dropped: ho.dropped, outfit: ho.outfit };
  // (the Air Max's collars found since Phase K's rims piece by piece: his shoe's opening is carried onto collar.L)
  const want = { pants_waist: 'waist', pants_foot_l: 'ankle.L', pants_foot_r: 'ankle.R', 'tee_sleeve_end_l@vneck': 'cuff.L', 'tee_sleeve_end_r@vneck': 'cuff.R', 'tee_waist@vneck': 'hem', hat_bottom: 'rim', shoes_whole_l: 'whole', shoes_opening_l: 'collar.L' };
  const wantDropped = ['pants_knee_l', 'hat_top'];
  check('J7: his ring edits carried onto the wardrobe\'s rings by what each ring is; the others listed, a colour-block tee\'s edit kept for it', Object.entries(want).every(([k, r]) => carried[k] === r) && !('tee_neck@colorblock' in carried) && !('shoes_whole_r' in carried)
    && wantDropped.every((k) => ho.dropped.some((d) => d.key === k)) && ho.shirt === 'vneck' && ho.outfit.items.length === 4,
    `${ho.carried.length} carried (${ho.carried.map((c) => `${c.key}→${c.ring}`).join(', ')}); ${ho.dropped.length} listed (${ho.dropped.map((d) => d.key).join(', ')})`);
  const off = heroOutfit({ ...settings, off: 'hat,shoes' }, namesOf);
  check('J7: what he has off is left out, and its edits listed', off.outfit.items.map((i) => i.garment).join() === `${HERO_SHIRTS[2].garment},${HERO_GARMENTS.pants}` && off.dropped.some((d) => d.key === 'hat_bottom' && /off/.test(d.why)),
    off.outfit.items.map((i) => i.garment).join(', '));
  // fitted on a man's body: the edits move what they say, and the pictures of each shirt
  const { f } = fitterOf();
  const HERO = dnaText({ age: 27, sex: 0.95, muscle: 0.6 });
  const asItems = (o) => o.items.map((i) => ({ garment: dataOf(i.garment), slot: i.slot, rings: i.rings }));
  const plain = f.fit(HERO, asItems(heroOutfit({ shirt: 'vneck' }, namesOf).outfit));
  const edited = f.fit(HERO, asItems(ho.outfit));
  const again = f.fit(HERO, asItems(ho.outfit));
  const moved = Object.fromEntries(edited.garments.map((g, k) => [g.id, mm(maxDiff(g.positions, plain.garments[k].positions))]));
  results.j7.movedMm = moved;
  results.j7.issues = edited.issues;
  // (each garment's own edits come after its fit; the layers over an edited one fit over it as edited (the K4 review):
  // every one of his four is edited, so all but the lowest are fitted again, and the same edits again fit nothing)
  check('J7: fitted on his body, the carried edits move his garments (the pants, the shirt, the hat, the shoes); the layers over an edited one fitted over it as edited, and the same edits again fit nothing',
    Object.values(HERO_GARMENTS).every((id) => moved[id] > 3) && moved[HERO_SHIRTS[2].garment] > 3 && edited.fitted.length === edited.garments.length - 1 && again.fitted.length === 0,
    `${Object.entries(moved).map(([id, d]) => `${id.split('/')[1]} ${d} mm`).join(', ')}; ${edited.fitted.length} of ${edited.garments.length} refitted, then ${again.fitted.length}`);
  const tiles = [];
  const COLS = { [HERO_GARMENTS.pants]: [96, 104, 72], [HERO_GARMENTS.shoes]: [230, 230, 226], [HERO_GARMENTS.hat]: [70, 80, 60] };
  for (const s of HERO_SHIRTS) {
    const o = heroOutfit({ ...settings, shirt: s.id }, namesOf).outfit;
    f.fit(HERO, asItems(o));
    const bd = body(f.current.body.pos);
    const ms = f.last.prepared.map((p, i) => ({ pos: f.last.fitted[i], tri: p.cloth.tri, color: COLS[p.data.manifest.id] ?? [70, 110, 190] }));
    tiles.push([0, 90, 180].map((yaw, k) => ({ img: render([bodyMesh(bd), ...ms], { w: 180, h: 300, yaw, frame: bodyFrame(bd) }), label: k ? ['', 'SIDE', 'BACK'][k] : s.id.toUpperCase() })));
  }
  png(`${OUT}/hero.png`, sheet(tiles, 'J7: THE MAIN CHARACTER IN THE WARDROBE, HIS EDITS CARRIED'));
}

// ---- G5 wired (PROMPT G5's note: Phase J's): the worn hat's inside from the runtime's fit, and the hair's rule on it
{
  const hat = await tsModule('src/human/hair/hat.ts');
  const { f } = fitterOf();
  f.fit(ADULT, [item('bespoke/adult/men-tee-crew')]);
  const none = f.hatVolume();
  f.fit(ADULT, [item('bespoke/adult/men-tee-crew'), item('artist/bucket-hat')]);
  const flat = f.hatVolume(), vol = flat ? hat.readHatVolume(flat) : null;
  const bd = body(f.current.body.pos);
  // points grown off the scalp as the hair's are: roots on it (a short-hair strand's), and cards 5 mm to 6 cm out and
  // hanging 1 to 8 cm
  const roots = [], cards = [];
  for (let v = 0; v < bd.pos.length / 3; v++) {
    if (bd.labels[v] !== REGION.scalp) continue;
    const p = [bd.pos[3 * v], bd.pos[3 * v + 1], bd.pos[3 * v + 2]], n = [bd.normals[3 * v], bd.normals[3 * v + 1], bd.normals[3 * v + 2]];
    roots.push(...p, v);
    for (const d of [0.005, 0.015, 0.03, 0.06]) cards.push(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d);
    for (const d of [0.01, 0.03, 0.08]) cards.push(p[0] + n[0] * 0.01, p[1] + n[1] * 0.01 - d, p[2] + n[2] * 0.01);
  }
  const R = Float32Array.from(roots), K = Float32Array.from(cards), K0 = K.slice();
  const got = vol ? hat.hatOverHair(vol, R, K) : null;
  // after: no card point over the rim's plane outside the crown's inner wall, none pressed past the rim, the rest as it was
  let out = 0, moved = 0, kept = 0;
  if (vol) for (let i = 0; i < K.length; i += 3) {
    const p = K.subarray(i, i + 3), q = K0.subarray(i, i + 3), r = Math.hypot(p[0] - vol.centre[0], p[1] - vol.centre[1], p[2] - vol.centre[2]);
    const h0 = hat.overRim(vol, q), changed = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-7;
    if (h0 > 0) { const cd = hat.crownDistance(vol, p); if (cd > hat.INSIDE && r > cd - hat.INSIDE + 1e-5) out++; }
    else if (h0 > -hat.PRESS) { if (changed) moved++; }
    else if (!changed) kept++;
  }
  const below = vol ? K0.length / 3 - [...Array(K0.length / 3).keys()].filter((i) => hat.overRim(vol, K0.subarray(3 * i, 3 * i + 3)) > -hat.PRESS).length : 0;
  results.g5 = { volume: !!vol, rows: vol?.rows, cols: vol?.cols, ...got, cardsOutsideCrown: out, pressedMoved: moved, keptBelow: kept, below };
  check('G5 wired: the runtime\'s fit gives the worn hat\'s inside (none without a hat); the hair\'s strands rooted in the crown hidden, the cards inside it or pressed under the rim, the rest as grown (§15 Q3: hide inside, keep below)',
    none === null && vol && got.hidden > 0 && got.inside + got.pressed > 0 && out === 0 && kept === below,
    vol ? `${vol.rows} × ${vol.cols}; ${got.hidden} of ${R.length / 4} scalp roots hidden, ${got.inside} card points pulled inside the crown, ${got.pressed} pressed under the rim, ${out} left outside it; ${kept} of ${below} below the band as grown` : 'no volume');
}

writeFileSync(`${OUT}/check.json`, JSON.stringify(results, null, 1));
const failed = results.checks.filter((c) => !c.ok);
console.log(`\n${results.checks.length - failed.length} of ${results.checks.length}`);
process.exit(failed.length ? 1 : 0);
