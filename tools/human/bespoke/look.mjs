// Bespoke's look-check offline (PROMPT P1.6; Clay's look-check: every side, close up, with evidence): every packed
// Bespoke garment, fitted by the runtime (the Fitter, as the worker does, from the library's packed levels) on every
// §14 body of its band, drawn from the front, the left, the back and the right, and close up front and back (a top at
// its neckline and armholes, a bottom at its seat and crotch); under them the fixture it stands for on the band's first
// bodies, for the side by side; then each street level (close, near, middle, far) on the band's first body (a shell's
// near, middle and far on the body's own level less what the street hides, P4), and the
// tee and the trousers worn together. Under them the garment in the poses its phase's done-when names (P2: a top with
// the arms raised to 150° and 170°, a bottom squatting and sitting), with the correctives, on the band's bodies that
// went furthest inside in Phase 2's matrix and its first. One sheet a recipe: docs/adam/bespoke/<PHASE, phase-1
// by default>/look/<recipe>.png.
//   [PHASE=phase-2] node tools/human/bespoke/look.mjs [recipe id …]
import { mkdirSync } from 'node:fs';
import { here } from '../../clay.mjs';
import { body, bodyMesh, bodyFrame, render, sheet, png } from '../wardrobe/lib.mjs';
import { fitterOf, dataOf, dnaText, library, js, read, wasm, tsModule, C } from '../wardrobe/runtime_node.mjs';

const OUT = here(`docs/adam/bespoke/${process.env.PHASE ?? 'phase-1'}/look`);
mkdirSync(OUT, { recursive: true });
const ids = process.argv.slice(2);
/** §14's bodies by band (as Phase K's look-check) */
const BODIES = {
  adult: [['thin F', { age: 30, sex: 0, weight: 0.1 }], ['thin M', { age: 30, sex: 1, weight: 0.1 }], ['average F', { age: 30, sex: 0 }], ['average M', { age: 30, sex: 1 }],
    ['heavy F', { age: 30, sex: 0, weight: 1, bodyFat: 0.9 }], ['heavy M', { age: 30, sex: 1, weight: 1, bodyFat: 0.9 }], ['muscular F', { age: 30, sex: 0, muscle: 1, weight: 0.6 }],
    ['muscular M', { age: 30, sex: 1, muscle: 1, weight: 0.6 }], ['elderly F', { age: 80, sex: 0 }], ['elderly M', { age: 80, sex: 1 }]],
  teen: [['teen F', { age: 14, sex: 0 }], ['teen M', { age: 14, sex: 1 }]],
  child: [['child', { age: 6, sex: 0.5 }]],
  /** P6.2: the infant's girth and proportions (wardrobe_bodies.rs's group 4 and the QA's one-year-old) */
  infant: [['1y', { age: 1, sex: 0.5 }], ['1y thin', { age: 1, sex: 0.5, weight: 0.1 }], ['1y heavy', { age: 1, sex: 0.5, weight: 1, bodyFat: 0.9 }],
    ['6m', { age: 0.5, sex: 0.5 }], ['2.5y', { age: 2.5, sex: 0.5 }]],
};
const FIXTURE = { 'top.longSleeve': 'shirt', 'top.shortSleeve': 'tee', 'top.sleeveless': 'vest', 'bottom.trousers': 'trousers', 'bottom.shorts': 'shorts' };
const PARTNER = { 'top.longSleeve': 'unisex-trousers-tight', 'top.shortSleeve': 'unisex-trousers-tight', 'top.sleeveless': 'unisex-shorts', 'bottom.trousers': 'unisex-tee-crew', 'bottom.shorts': 'unisex-vest' };
/** P3: a line's garment worn with its own line's (the shirts with the tight trousers, the shorts and trousers with the
 *  crew tee) */
const LINE_PARTNER = { men: { top: 'men-trousers-tight', bottom: 'men-tee-crew' }, women: { top: 'women-trousers-tight', bottom: 'women-tee' } };
/** P4: the base pieces worn as a set */
const SET = { 'women-bra': 'women-brief', 'women-brief': 'women-bra', 'women-bikini-top': 'women-bikini-bottom', 'women-bikini-bottom': 'women-bikini-top' };
/** what is drawn and posed as a top: the tops, the base top (P4), a dress and a onepiece (P5, P6) */
const isTop = (cat) => cat.startsWith('top.') || cat === 'base.top' || cat === 'dress' || cat === 'onepiece';
/** a line's bodies: the men's on the band's male bodies, the women's on its female ones (the hard split at 0.5) */
const onLine = (line) => ([, dna]) => (line === 'men' ? (dna.sex ?? 0.5) >= 0.5 : line === 'women' ? (dna.sex ?? 0.5) < 0.5 : true);
/** the poses shown (P2's done-when): a top's arms raised, a bottom squatting and sitting (§14's, the QA's) */
const SIDE = [0, 0, 1], FWD = [-1, 0, 0], KNEE = [1, 0, 0];
const POSED = {
  top: [['arms up', [['upperArmL', SIDE, 150], ['upperArmR', SIDE, 150]]], ['arms up 170', [['upperArmL', SIDE, 170], ['upperArmR', SIDE, 170]]]],
  bottom: [['squat', [['thighL', FWD, 110], ['thighR', FWD, 110], ['shinL', KNEE, 130], ['shinR', KNEE, 130]]], ['sitting', [['thighL', FWD, 90], ['thighR', FWD, 90], ['shinL', KNEE, 90], ['shinR', KNEE, 90]]]],
  /** P5: a hang sitting, striding (35°, the back knee bent) and kicking a calf up behind (a run's) */
  hang: [['sitting', [['thighL', FWD, 90], ['thighR', FWD, 90], ['shinL', KNEE, 90], ['shinR', KNEE, 90]]], ['stride', [['thighL', FWD, 35], ['thighR', FWD, -17.5], ['shinR', KNEE, 21]]],
    ['kick', [['thighL', FWD, 35], ['shinL', KNEE, 45], ['thighR', FWD, 30], ['shinR', KNEE, 115]]]],
  /** P6: a onesie's arms raised, squatting and sitting (a top's and a bottom's) */
  onepiece: [['arms up', [['upperArmL', SIDE, 150], ['upperArmR', SIDE, 150]]], ['squat', [['thighL', FWD, 110], ['thighR', FWD, 110], ['shinL', KNEE, 130], ['shinR', KNEE, 130]]],
    ['sitting', [['thighL', FWD, 90], ['thighR', FWD, 90], ['shinL', KNEE, 90], ['shinR', KNEE, 90]]]],
};
/** P5: a skirt and a dress hang from the waist */
const isHang = (cat) => cat === 'bottom.skirt' || cat === 'dress';
/** the bodies the posed rows show: the band's first, and those that went furthest inside in Phase 2's matrix */
const POSED_ON = { adult: ['average F', 'muscular M', 'heavy M', 'thin F', 'average M', 'thin M'], teen: ['teen F', 'teen M'], child: ['child'], infant: ['1y', '1y heavy', '1y thin', '2.5y'] };
const VIEWS = [[0, 'front'], [90, 'left'], [180, 'back'], [-90, 'right']];
const CLOTH = [70, 110, 200], FIX = [190, 120, 60], OTHER = [60, 70, 90];
const W = 150, H = 220;
const { f } = fitterOf();
const { STREET_HIDE } = await tsModule('src/human/wardrobe/runtime/fitter.ts');
/** the body's street levels (close, near, middle, far), for a shell's level rows */
const LEVEL_INFO = JSON.parse(f.human.load_levels(read('levels.bin')));
/** P4: a shell's street level as the street draws it: the body's own level less the triangles its hide takes (fitted
 *  at the editor level, as the street pack does), and the garment's near level over it; on middle and far, which the
 *  street paints, those triangles in the cloth's colour. A shell sits 3.5 mm off the skin and its coarse levels sag
 *  between their corners as the body's do, so over the whole body they read as holes */
function streetLevel(dna, items, k) {
  f.fit(dnaText(dna), items(0), { measure: false });
  const { triangles: hid, covered } = f.hide(k, STREET_HIDE);
  f.fit(dnaText(dna), items(k), { measure: false });
  f.human.bake_levels(false);
  const li = k - 1, nv = f.human.level_vertex_count(li), idx = f.human.level_index(li);
  const pos = new Float32Array(wasm.memory.buffer, f.human.level_position_ptr(li), 3 * nv).slice(), keep = [], paint = [];
  // (middle and far draw no garment: the street paints the body's own level a vertex at a time where the garment
  // covers its base vertex; a triangle here takes the paint when two of its corners have it)
  const render = f.human.level_render(li), on = (v) => { const b = SRC[render[v]]; return b !== undefined && covered.some((c) => (c[b >> 5] >>> (b & 31)) & 1); };
  for (let t = 0; t < idx.length / 3; t++) {
    const tri = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
    if (k > 2) (tri.filter(on).length >= 2 ? paint : keep).push(...tri);
    else if (!((hid[t >> 5] >>> (t & 31)) & 1)) keep.push(...tri);
  }
  const meshes = k > 2 ? [{ pos, tri: Uint32Array.from(paint) }] : f.last.prepared.map((p, i) => ({ pos: f.last.fitted[i], tri: p.cloth.tri }));
  return { b: body(f.current.body.pos), skin: { pos, tri: Uint32Array.from(keep), color: [205, 160, 125] }, meshes };
}
if (LEVEL_INFO.length !== 4) throw new Error('the body has no street levels');
/** each render vertex's base vertex (the paint's: a level vertex takes its colour from its base vertex's cover) */
const BASE_BIN = read('base.bin'), SRC = C.renderTopology(BASE_BIN.buffer.slice(BASE_BIN.byteOffset, BASE_BIN.byteOffset + BASE_BIN.byteLength)).src;

/** the garments fitted on a body: the body and each garment's fitted cloth */
function wear(dna, items) {
  f.fit(dnaText(dna), items.map((d) => ({ garment: d, slot: d.manifest.layer, tucked: d.manifest.options?.defaultTucked })));
  const b = body(f.current.body.pos);
  return { b, meshes: f.last.prepared.map((p, i) => ({ pos: f.last.fitted[i], tri: p.cloth.tri })) };
}
/** the last fit posed (with the correctives, as the editor draws it): the body and each garment's cloth */
function posed(turns) {
  f.reposeLast(); // (the character's street bake and full rig, which the street pose is read from)
  const street = js.wardrobe_street_pose(f.human, JSON.stringify(turns));
  f.pose(street, 2);
  const b = body(js.wardrobe_body_pose(f.human, street, 2));
  return { b, meshes: f.last.prepared.map((p) => ({ pos: p.X.pose(f.human, street, 0, true), tri: p.cloth.tri })) };
}
/** close up: a top's neckline and armholes, a bottom's seat and crotch */
function closeFrame(cat, b) {
  const L = b.landmarks, full = bodyFrame(b);
  // (a onepiece's close frame at its crotch: the snaps)
  if (isTop(cat) && cat !== 'onepiece') return { cx: 0, cy: L.neckBase[1] - 0.12 * (full.h / 1.9), h: 0.42 * (full.h / 1.9) };
  return { cx: 0, cy: L.crotch[1] + 0.02 * (full.h / 1.9), h: 0.46 * (full.h / 1.9) };
}
/** the body as the game draws it: the minors' base layer (always on under 18) and an adult's bare skin (P4: the knit
 *  drawn on every body hid what the underwear covers) */
const skin = (b, dna) => ((dna?.age ?? 30) < 18 ? bodyMesh(b) : { ...bodyMesh(b), field: undefined });
const tiles = (meshes, fr, label) => VIEWS.map(([yaw, v], k) => ({ img: render(meshes, { w: W, h: H, yaw, frame: fr }), label: (k ? v : label).toUpperCase().slice(0, 18) }));

const recipes = [...new Set(library.filter((g) => g.id.startsWith('bespoke/')).map((g) => g.id.split('/')[2]))].filter((r) => !ids.length || ids.includes(r)).sort();
for (const rid of recipes) {
  const rows = [];
  let title = rid;
  for (const band of ['adult', 'teen', 'child', 'infant']) {
    const id = `bespoke/${band}/${rid}`, g = library.find((x) => x.id === id);
    if (!g) continue;
    title = `${g.name.replace(/ \(\w+\)$/, '')} (${g.category})`;
    const d = dataOf(id), bodies = BODIES[band].filter(onLine(g.line));
    for (const [label, dna] of bodies) {
      const { b, meshes } = wear(dna, [d]);
      const all = [skin(b, dna), { ...meshes[0], color: CLOTH }], cf = closeFrame(g.category, b);
      rows.push([...tiles(all, bodyFrame(b), label), { img: render(all, { w: W, h: H, yaw: 0, frame: cf }), label: 'CLOSE FRONT' }, { img: render(all, { w: W, h: H, yaw: 180, frame: cf }), label: 'CLOSE BACK' }]);
    }
    // posed: front, side and back in each of the done-when's poses
    if (process.env.PHASE && process.env.PHASE !== 'phase-1') {
      for (const [label, dna] of bodies.filter(([l]) => POSED_ON[band].includes(l)).slice(0, 4)) {
        wear(dna, [d]);
        const row = [];
        for (const [pname, turns] of POSED[isHang(g.category) ? 'hang' : g.category === 'onepiece' ? 'onepiece' : isTop(g.category) ? 'top' : 'bottom']) {
          const { b, meshes } = posed(turns), all = [skin(b, dna), { ...meshes[0], color: CLOTH }], fr = bodyFrame(b);
          // (the body on the front tile, the pose on the side's: a tile holds 13 characters)
          for (const [yaw, v] of [[0, label], [90, pname], [180, 'back']]) row.push({ img: render(all, { w: W, h: H, yaw, frame: fr }), label: v.toUpperCase().slice(0, 13) });
        }
        rows.push(row);
      }
    }
    // the fixture it stands for, on the band's first body, and the levels the street draws
    const fx = `fixture/${band}/${FIXTURE[g.category]}`;
    const [label, dna] = bodies.find(([l]) => l.startsWith('average')) ?? bodies[0];
    if (library.some((x) => x.id === fx)) {
      const { b, meshes } = wear(dna, [dataOf(fx)]);
      const all = [skin(b, dna), { ...meshes[0], color: FIX }], cf = closeFrame(g.category, b);
      rows.push([...tiles(all, bodyFrame(b), `fixture ${label}`), { img: render(all, { w: W, h: H, yaw: 0, frame: cf }), label: 'CLOSE FRONT' }, { img: render(all, { w: W, h: H, yaw: 180, frame: cf }), label: 'CLOSE BACK' }]);
    }
    const lv = [];
    const shell = g.category.startsWith('base.');
    for (const [k, name] of [[1, 'close'], [2, 'near'], [3, 'middle'], [4, 'far']]) {
      const lvl = shell && k > 1 ? streetLevel(dna, (gl) => [{ garment: dataOf(id, gl), slot: g.layer ?? dataOf(id).manifest.layer }], k) : null;
      const { b, meshes } = lvl ?? wear(dna, [dataOf(id, k)]);
      const all = [lvl ? lvl.skin : skin(b, dna), { ...meshes[0], color: CLOTH }];
      lv.push({ img: render(all, { w: W, h: H, yaw: 0, frame: bodyFrame(b) }), label: `${name} ${band}`.toUpperCase() }, { img: render(all, { w: W, h: H, yaw: 135, frame: bodyFrame(b) }), label: 'BACK LEFT' });
      if (lv.length === 6) { rows.push(lv.splice(0, 6)); }
    }
    if (lv.length) rows.push(lv);
    // worn with its partner (the tee over the trousers, as the editor dresses them)
    const other = `bespoke/${band}/${SET[rid] ?? LINE_PARTNER[g.line]?.[g.category.split('.')[0]] ?? PARTNER[g.category]}`;
    if (library.some((x) => x.id === other)) {
      const pair = isTop(g.category) ? [dataOf(other), d] : [d, dataOf(other)];
      const { b, meshes } = wear(dna, pair);
      const cols = isTop(g.category) ? [OTHER, CLOTH] : [CLOTH, OTHER];
      const all = [skin(b, dna), ...meshes.map((m, i) => ({ ...m, color: cols[i] }))], cf = closeFrame(g.category, b);
      rows.push([...tiles(all, bodyFrame(b), `outfit ${label}`), { img: render(all, { w: W, h: H, yaw: 0, frame: cf }), label: 'CLOSE FRONT' }, { img: render(all, { w: W, h: H, yaw: 180, frame: cf }), label: 'CLOSE BACK' }]);
    }
  }
  png(`${OUT}/${rid}.png`, sheet(rows, title.toUpperCase()));
  console.log(`${rid}: ${rows.length} rows`);
}
