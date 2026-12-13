// The importer's try-on QA (Phase H6, PROMPT §10 step 7, §14), shared by the Node importer (tools/human/wardrobe/
// import_qa.mjs, which adds the pictures) and the editor's (src/editor/human/wardrobe/importer: the try-on grid). An
// imported garment fitted to its bands' targets and posed over a range of motion through the wasm, then passed, warned
// or failed by §14's gates:
//   - the fit's own strain (ADR-0019): no more than penetrationRest's share of the area past strainFail (fail), past
//     strainWarn (warn);
//   - penetration (skin::contact's classes 1–2): ≤ penetrationRest at rest, ≤ penetrationRom over the poses;
//   - rigid groups: the largest Kabsch RMS ≤ rigidRmsMax;
//   - by category: footwear's soles shaped to each foot, eyewear's temple tips at the ears and its front off the face
//     (WardrobeEyewear on each head), a hat's brim scaled by the head (clamped to headScale);
//   - the budgets (§13.1): the editor level's triangles.
// Where the bodies come from is the caller's (`QaEnv`): Node reads the crate's baked bodies, the editor bakes them.
import type * as Accra from '../../../wasm/human/accra_human';
import { REGISTRY, categorySpec, cutFor, unwearable } from '../format/registry';
import type { AgeBand } from '../format/types';
import type { Imported, Report } from './pipeline';
import { shellScales } from '../runtime/heel';

type Issue = Report['issues'][number];

type Wasm = typeof Accra;

const FIT = REGISTRY.fit;
const FWD = [-1, 0, 0], SIDE = [0, 0, 1];
/** the range of motion (Phase D's poses), each at its extreme */
export const POSES: [string, [string, number[], number][]][] = [
  ['arms up', [['upperArmL', SIDE, 150], ['upperArmR', SIDE, 150]]],
  ['elbows', [['upperArmL', FWD, 30], ['upperArmR', FWD, 30], ['forearmL', FWD, 140], ['forearmR', FWD, 140]]],
  ['squat', [['thighL', FWD, 110], ['thighR', FWD, 110], ['shinL', [1, 0, 0], 130], ['shinR', [1, 0, 0], 130]]],
  ['sprint', [['thighL', FWD, 55], ['thighR', FWD, -25]]],
];
/** each band's targets (wardrobe-bodies.bin's labels, wasm/accra-human/examples/wardrobe_bodies.rs, and their DNA's
 *  body members) */
/** a target DNA's body member (`"age":30,"sex":0` → 30 for age), NaN when it gives none */
const member = (dna: string, k: string) => { const r = new RegExp(`"${k}":(-?[0-9.]+)`).exec(dna); return r ? +r[1] : NaN; };
/** the targets of a band a garment can be worn by and is cut for (Bespoke D3; ADR-0035: every line on any body, a
 *  line's garment tried on the side its reference is cut for, cutFor; the sex member a target leaves out is 0.5) */
export function targetsFor(m: Imported['manifest'], b: AgeBand): [string, string][] {
  return TARGETS[b].filter(([, dna]) => {
    const sex = Number.isNaN(member(dna, 'sex')) ? 0.5 : member(dna, 'sex');
    return unwearable({ ...m, ageBands: [b] }, { age: member(dna, 'age'), sex }) === null && cutFor(m.line, sex);
  });
}
export const TARGETS: Record<AgeBand, [string, string][]> = {
  adult: [['adult average F', '"age":30,"sex":0'], ['adult average M', '"age":30,"sex":1'], ['adult thin F', '"age":30,"sex":0,"weight":0.1'],
    ['adult heavy M', '"age":30,"sex":1,"weight":1,"bodyFat":0.9'], ['adult muscular M', '"age":30,"sex":1,"muscle":1,"weight":0.6'], ['elderly 80y F', '"age":80,"sex":0']],
  teen: [['teen 14y F', '"age":14,"sex":0'], ['teen 14y M', '"age":14,"sex":1']],
  child: [['child 6y', '"age":6,"sex":0.5']],
  infant: [['infant 1y', '"age":1,"sex":0.5']],
};

/** a body as the QA reads it: base vertices at rest and the landmarks */
export interface QaBody { label?: string; pos: Float32Array; landmarks: Record<string, ArrayLike<number> | null | undefined> }
export interface QaEnv {
  js: Wasm; H: Accra.Human; W: Accra.WardrobeBody;
  /** a band's reference body, at a sex (0.5 the band's own; Bespoke D5's 0 and 1 for the women's and men's lines) */
  reference(band: AgeBand, sex?: number): QaBody;
  /** a target by its label and its DNA's body members */
  target(label: string, dna: string): QaBody;
  /** H baked at a DNA's body members (its street and pose prepared): the street rest, in the base's vertices */
  bakeAt(dna: string, pos?: Float32Array): Float32Array;
  /** each point's signed distance to a body's skin (lib.mjs clearance: below 0 inside) */
  clearance(P: Float32Array, b: QaBody): Float32Array;
  /** the band's import context made again after (the Humans baked at its reference) */
  restore?(band: AgeBand, sex?: number): void;
}
/** what a picture is drawn from: the body, the garment's positions and its drawn triangles */
export interface QaShot { label: string; body: QaBody; P: Float32Array; tri: Uint32Array; views?: boolean; pose?: string }

export interface QaRow {
  band: AgeBand; body: string; fitMs?: number; strainFailArea?: number; strainWarnArea?: number; strainP99?: number; restPenetration?: number;
  streetPenetration?: number; deepestMm?: number; rigidMm?: number; brimScale?: number; poses?: Record<string, number>;
  scale?: number; clamped?: boolean; tipErrorMm?: number[]; frontClearMm?: number; templeClearMm?: number;
  /** eyewear: each temple's swing out to clear the head (degrees) */
  swingDeg?: number[];
}
export interface QaReport {
  id: string; name: string; category: string; bands: AgeBand[]; status: 'pass' | 'warn' | 'fail'; issues: Issue[];
  import: Imported['report']; levels: { level: string; triangles: number; renderVertices: number; bytes: number }[];
  bindingBytesPerVertex: number; fits: QaRow[]; ms: number;
}

const lmJson = (b: QaBody) => JSON.stringify(Object.fromEntries(Object.entries(b.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p!)])));
const inside = (cls: ArrayLike<number>) => { let c = 0; for (let i = 0; i < cls.length; i++) if (cls[i] === 1 || cls[i] === 2) c++; return c / cls.length; };
const r3 = (x: number) => +x.toFixed(3);
const mm = (x: number) => +(x * 1000).toFixed(2);

/** the garment shaped for a body before its fit: the soles to the feet, a brim to the head */
function shapeFor(X: Accra.WardrobeGarment, imp: Imported, W: Accra.WardrobeBody, tb: QaBody, refBody: QaBody): { brimScale?: number } {
  const d = imp.detect;
  if (d.category === 'footwear') {
    for (const r of d.rigid) if (r.name.startsWith('sole.')) X.shape_sole(r.id, r.name.endsWith('L') ? 1 : -1, lmJson(refBody), lmJson(tb));
    // (a shoe worn as one shell: along the foot as a sole, and across it by the foot's width)
    for (const r of d.rigid) {
      if (!r.name.startsWith('shell.')) continue;
      const side = r.name.endsWith('L') ? 1 : -1;
      const k = shellScales(refBody.pos, refBody.landmarks, tb.pos, tb.landmarks, side);
      X.shape_shell(r.id, side, lmJson(refBody), lmJson(tb), k.across, k.up);
    }
  }
  if (d.category === 'headwear.hat') {
    const brim = d.rigid.find((r) => r.name === 'brim'), rim = imp.manifest.openings.find((o) => o.name === 'rim');
    if (brim && rim) {
      for (const r of d.rigid) X.set_shape(r.id, 0, 0, 0, 0, 1);
      const first = X.fit(W, true);
      // the rim's cloth vertices: the manifest's are render vertices at the editor level; the cloth's are the split's
      const cloth = Uint32Array.from(rim.loopVertexIds.map((r) => imp.levels[0].split[r]));
      return { brimScale: X.shape_brim(brim.id, cloth, first) };
    }
  }
  return {};
}

/** H6: the garment `imp` (pipeline.ts importGarment's) on its bands' targets; the report. `shot` is given what a
 *  picture would show (the reference's first and last targets at rest, the first at each pose's extreme, eyewear's
 *  first three heads); `progress` each target as it is tried */
export function tryOn(imp: Imported, env: QaEnv, { band, shot, progress }: { band?: AgeBand; shot?: (s: QaShot) => void; progress?: (label: string, done: number, of: number) => void } = {}): QaReport {
  const t0 = performance.now();
  const { js, H, W } = env;
  const m = imp.manifest, d = imp.detect, cat = m.category;
  const b0 = band ?? m.authoredOn.band, sex0 = m.authoredOn.sex ?? 0.5;
  const refBody = env.reference(b0, sex0);
  const rows: QaRow[] = [], issues: Issue[] = [...imp.report.issues];
  const all = m.ageBands.flatMap((b) => targetsFor(m, b).map(([label, dna]) => ({ b, label, dna })));
  for (const b of m.ageBands) if (!targetsFor(m, b).length) issues.push({ level: 'error', message: `no ${b} target can wear it (its line, D3)` });
  if (cat === 'eyewear') {
    // placed, not fitted: on each head of its bands, the temples aimed at the ears, the front pushed off the face
    const parts = d.eyewearParts!, e = d.eyewear!;
    const E = new js.WardrobeEyewear(imp.cloth.pos, parts, Uint32Array.from([e.bridgeAnchor, e.hingeL, e.hingeR, e.templeTipL, e.templeTipR]), lmJson(refBody));
    let shots = 0;
    try {
      all.forEach(({ b, label, dna }, i) => {
        progress?.(label, i, all.length);
        const tb = env.target(label, dna);
        W.set(tb.pos);
        const P = E.solve(W, lmJson(tb), true, new Float32Array(0));
        const rep = JSON.parse(E.report()) as { scale: number; clamped: boolean; tipError: number[]; swing: number[] };
        const c = env.clearance(P, tb);
        let front = Infinity, temple = Infinity;
        for (let v = 0; v < parts.length; v++) (parts[v] ? (temple = Math.min(temple, c[v])) : (front = Math.min(front, c[v])));
        rows.push({ band: b, body: label, scale: r3(rep.scale), clamped: rep.clamped, tipErrorMm: rep.tipError.map(mm), frontClearMm: mm(front), templeClearMm: mm(temple), swingDeg: rep.swing });
        if (shot && shots < 3) { shots++; shot({ label, body: tb, P, tri: imp.cloth.tri }); }
      });
    } finally { E.free(); }
    // (a temple swung out to clear the head leaves its ear top by as much: its tip isn't the aim's miss)
    const tip = Math.max(...rows.flatMap((r) => r.tipErrorMm!.filter((_, k) => !r.swingDeg?.[k]))), front = Math.min(...rows.map((r) => r.frontClearMm!)), temple = Math.min(...rows.map((r) => r.templeClearMm!));
    if (tip > 1) issues.push({ level: 'warn', message: `eyewear: a temple tip ${tip} mm off its ear top` });
    if (front < 1.8) issues.push({ level: 'error', message: `eyewear: the front ${front} mm off the face (2 mm wanted)` });
    if (temple <= 0) issues.push({ level: 'error', message: `eyewear: a temple inside the head (${temple} mm)` });
  } else {
    const X = imp.editor!;
    all.forEach(({ b, label, dna }, i) => {
      progress?.(label, i, all.length);
      const tb = env.target(label, dna);
      const rest = env.bakeAt(dna, tb.pos);
      W.set(tb.pos);
      const shaped = shapeFor(X, imp, W, tb, env.reference(b, sex0));
      const t = performance.now();
      const out = X.fit(W, true);
      const fitMs = performance.now() - t;
      const r = JSON.parse(X.report(W)) as Record<string, number>;
      const rigid = d.rigid.length ? X.rigidity_at(out) : 0;
      const st = X.repose(W, H, out);
      W.set(rest);
      const row: QaRow = { band: b, body: label, fitMs: +fitMs.toFixed(1), strainFailArea: r.fitStrainFailArea, strainWarnArea: r.fitStrainWarnArea, strainP99: r3(r.fitStrainP99), restPenetration: r.penetration, streetPenetration: inside(X.penetration_at(W, st)), deepestMm: mm(r.deepest), rigidMm: mm(rigid), ...shaped, poses: {} };
      const own = targetsFor(m, b), first = label === own[0][0], last = label === own.at(-1)![0];
      for (const [pname, turns] of POSES) {
        const mtx = js.wardrobe_street_pose(H, JSON.stringify(turns));
        H.pose(mtx, 2);
        const posed = js.wardrobe_body_pose(H, mtx, 2);
        W.set(posed);
        const P = X.pose(H, mtx, 0, true);
        row.poses![pname] = inside(X.penetration_at(W, P));
        if (shot && first && b === b0) shot({ label: pname, pose: pname, body: { ...tb, pos: posed }, P, tri: X.drawn() });
      }
      if (shot && (first || last) && b === b0) shot({ label, body: tb, P: out, tri: X.drawn(), views: true });
      rows.push(row);
    });
    const worst = (k: keyof QaRow) => rows.reduce((a, r) => ((r[k] as number) > (a[k] as number) ? r : a), rows[0]);
    const pct = (x: number) => `${(x * 100).toFixed(2)} %`;
    const ws = worst('strainFailArea'), wsw = worst('strainWarnArea'), wp = worst('restPenetration'), wr = worst('rigidMm');
    const rom = rows.flatMap((r) => Object.entries(r.poses!).map(([p, v]) => ({ body: r.body, pose: p, v })));
    const wrom = rom.reduce((a, x) => (x.v > a.v ? x : a), rom[0]);
    if (ws.strainFailArea! > FIT.penetrationRest) issues.push({ level: 'error', message: `strain: ${pct(ws.strainFailArea!)} of the area past ${FIT.strainFail} on ${ws.body}` });
    if (wsw.strainWarnArea! > FIT.penetrationRest) issues.push({ level: 'warn', message: `strain: ${pct(wsw.strainWarnArea!)} of the area past ${FIT.strainWarn} on ${wsw.body}` });
    if (wp.restPenetration! > FIT.penetrationRest) issues.push({ level: 'error', message: `penetration at rest: ${pct(wp.restPenetration!)} on ${wp.body} (≤ ${pct(FIT.penetrationRest)})` });
    if (wrom && wrom.v > FIT.penetrationRom) issues.push({ level: 'error', message: `penetration over the poses: ${pct(wrom.v)} on ${wrom.body}, ${wrom.pose} (≤ ${pct(FIT.penetrationRom)})` });
    if (wr.rigidMm! > FIT.rigidRmsMax * 1000) issues.push({ level: 'error', message: `a rigid group ${wr.rigidMm} mm RMS off its shape on ${wr.body} (≤ ${FIT.rigidRmsMax * 1000} mm)` });
    const brim = rows.filter((r) => r.brimScale !== undefined);
    if (brim.some((r) => r.brimScale! < FIT.headScale[0] - 1e-4 || r.brimScale! > FIT.headScale[1] + 1e-4)) issues.push({ level: 'error', message: 'a brim scaled past headScale' });
    // the reference again for whoever uses the context after
    env.restore?.(b0, sex0);
  }
  // the budgets
  const ed = imp.levels[0];
  const spec = categorySpec(cat);
  if (ed.triangleCount > spec.budget) issues.push({ level: 'error', message: `the editor level's ${ed.triangleCount} triangles are over ${spec.budget} (§13.1)` });
  // K = 4: u16 triangles, unorm16 α β, i16 offsets, unorm16 weights, i16 detail (format.rs: 62 bytes; the K4 review
  // found 50 here, α β counted once, not an anchor); eyewear is fitted rigid by the head's frame and has no binding
  const bindBytes = cat === 'eyewear' ? 0 : 4 * 2 + 4 * 2 * 2 + 4 * 3 * 2 + 4 * 2 + 3 * 2;
  const levels = imp.levels.map((l) => ({ level: l.level, triangles: l.triangleCount, renderVertices: l.vertexCount, bytes: l.bytes.byteLength }));
  const status = issues.some((i) => i.level === 'error') ? 'fail' : issues.some((i) => i.level === 'warn') ? 'warn' : 'pass';
  return { id: m.id, name: m.name, category: cat, bands: m.ageBands, status, issues, import: imp.report, levels, bindingBytesPerVertex: bindBytes, fits: rows, ms: +(performance.now() - t0).toFixed(0) };
}
