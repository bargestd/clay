// The editor's importer (I3, PROMPT §10; ADR-0025): the Node importer's steps (src/human/wardrobe/import/pipeline.ts,
// the same TypeScript) in a worker of the Adam window, on the pack the window reads. The file the user gives is
// data: it is parsed by our own readers (read.ts), never run. Its state is kept between the steps, so the UI can stop
// after the detection, have the structure confirmed (and the rigid groups painted), then compute, try on and package.
//
// Its context is import_ctx.mjs's, made in the browser: two Humans (the body's, the levels' with the face and the
// street's levels), the body and the rig; a band's reference baked from its DNA (the crate's wardrobe-bodies.bin
// bakes the same: import_ctx.mjs checks them equal to 1e-6); the targets likewise. The shoes' alignment is Node's own
// module (tools/human/wardrobe/footwear.mjs: plain arithmetic on the reference's feet).
import init, * as js from '../../../../wasm/human/accra_human.js';
import initRemesh, { Remesher } from '../../../../wasm/remesh/remesh_core.js';
import { setRemesher } from '../../../../human/wardrobe/bespoke/reduce';
import { fetchPack } from '../../../../human/pack';
import { LANDMARKS, TriIndex, landmarkAt, readContractBin, type ContractJson } from '../../../../human/contract';
import { readBase } from '../../../../human/hair/head';
import { referenceDna } from '../../../../human/wardrobe/runtime/fitter';
import { vertexNormals } from '../../../../human/wardrobe/runtime/cloth';
import { readLod, validateManifest, writeLod } from '../../../../human/wardrobe/format';
import type { AgeBand } from '../../../../human/wardrobe/format/types';
import * as P from '../../../../human/wardrobe/import/pipeline';
import * as RD from '../../../../human/wardrobe/import/read';
import { tryOn, type QaBody, type QaEnv, type QaReport } from '../../../../human/wardrobe/import/qa';
import { alignShoes } from '../../../../../tools/human/wardrobe/footwear.mjs';
import { Body as MakeBody } from '../../../../human/wardrobe/bespoke/body';
import { asCloth, hangSlitOf, layerOf, makeEditorLevel, PREVIEW_SHARE, PREVIEW_SLACK, tuckOf } from '../../../../human/wardrobe/bespoke/make';
import { partLooks } from '../../../../human/wardrobe/bespoke/parts';
import { categorySpec } from '../../../../human/wardrobe/format/registry';
import { categoryOf, checkRecipe, recipeRef, sexOfLine } from '../../../../human/wardrobe/bespoke/recipe';
import { detailOf } from '../../../../human/wardrobe/bespoke/look';
import type { ImportForm, ImportReply, ImportRequest, Shot } from './protocol';

// (remesh's Keep UVs, for the parts made finer than their shape needs: a hood's bag, reduce.ts)
const ready = Promise.all([init(), initRemesh().then(() => setRemesher(() => new Remesher()))]);
const post = (r: ImportReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);
let queue: Promise<void> = Promise.resolve();
/** P3.4: the Make section's last made garment (its look is made after it is worn) */
let lastMade: { r: ReturnType<typeof checkRecipe>; built: ReturnType<typeof makeEditorLevel>['built']; body: MakeBody } | null = null;
/** P3.4: the Make section's last scale a block was made at, by block, band and line */
const scaleHints = new Map<string, number>();
/** the band and sex both Humans were last baked at by context() (cleared by any other bake): a remake bakes again only
 *  when it changed */
let bakedAt = '';
/** P3.4: the maker's body by band and sex (its grid built once) */
const makeBodies = new Map<string, MakeBody>();

interface Env {
  H: js.Human; HL: js.Human; W: js.WardrobeBody; R: js.WardrobeRig;
  contract: ContractJson; labels: Uint8Array; tri: Uint32Array; n: number;
  base: Float32Array; regions: string[]; bodyTriangles: number[]; bundleVersion: string; makehumanLift: number; headBones: [number, number];
  refs: Map<string, Body>;
}
/** a body of base vertices with what the clearance reads (lib.mjs body()) */
type Body = { label?: string; pos: Float32Array; landmarks: Record<string, number[]>; tri: Uint32Array; normals: Float32Array; index: TriIndex };
let env: Env | null = null;
/** the garment in hand: the file read, the form, the steps' state */
let job: {
  model: RD.Model; files: string[]; mhclo?: string; makehuman: boolean; form?: ImportForm; band?: AgeBand; opts?: P.ImportOptions; ctx?: P.ImportContext;
  cloth?: P.Cloth; report?: P.Report; detect?: P.DetectReport; imported?: P.Imported; qa?: QaReport;
} | null = null;

const BAND_ORDER: AgeBand[] = ['infant', 'child', 'teen', 'adult'];
const dnaOf = (members: string) => `{"schemaVersion":1,"body":{${members}}}`;
/** a reference's body members (`"age":30,"sex":0.5`; at another sex, Bespoke D5's lines) */
const membersOf = (band: AgeBand, sex = 0.5) => /"body":\{(.*)\}\}$/.exec(referenceDna(band, sex))![1];

function bake(h: js.Human, members: string): void {
  bakedAt = '';
  const r = JSON.parse(h.set_dna(dnaOf(members))) as { ok: boolean };
  if (!r.ok) throw new Error(`the DNA ${members} was refused: ${JSON.stringify(r)}`);
  h.bake();
}
const landmarksOf = (pos: ArrayLike<number>) => {
  const lm: Record<string, number[]> = {};
  for (const name of LANDMARKS) { const p = env!.contract.landmarks[name]; if (p) lm[name] = landmarkAt(p, pos); }
  return lm;
};
/** a body of base vertices with what the clearance reads */
function bodyAt(pos: Float32Array, label?: string): Body {
  const e = env!;
  return { label, pos, landmarks: landmarksOf(pos), tri: e.tri, normals: vertexNormals(pos, e.tri), index: new TriIndex(pos, e.tri) };
}
/** a band's reference at a sex, or a wearer's body (`members`: its DNA's body members, the Make section's) */
function reference(band: AgeBand, sex = 0.5, members?: string) {
  const e = env!, k = members ?? `${band}@${sex}`;
  let r = e.refs.get(k);
  if (!r) {
    bake(e.H, members ?? membersOf(band, sex));
    r = bodyAt(js.wardrobe_body_morphed(e.H, e.n), members ? 'the wearer' : `ref ${band}${sex === 0.5 ? '' : ` sex ${sex}`}`);
    // (the wearers' bodies bounded: each body edit is a new one; the bands' references are kept)
    if (members) {
      const worn = [...e.refs.keys()].filter((x) => !/^\w+@/.test(x));
      for (const x of worn.slice(0, Math.max(0, worn.length - 3))) e.refs.delete(x);
    }
    e.refs.set(k, r);
  }
  return r;
}
/** H baked at a DNA's members, its street and pose prepared: the street rest (import_ctx.mjs bakeAt) */
function bakeAt(h: js.Human, members: string): Float32Array {
  bake(h, members);
  h.bake_street();
  h.prepare_pose();
  return js.wardrobe_body_street_rest(h);
}
/** each point's signed distance to a body's skin (lib.mjs clearance) */
function clearance(Pp: Float32Array, b: QaBody): Float32Array {
  const body = b as Body;
  const n = Pp.length / 3, out = new Float32Array(n), w = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const p = [Pp[3 * v], Pp[3 * v + 1], Pp[3 * v + 2]];
    const t = body.index.closest(p, w, 12);
    if (t < 0) { out[v] = Infinity; continue; }
    const q = [0, 0, 0], nq = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const c = body.tri[t + k]; for (let j = 0; j < 3; j++) { q[j] += w[k] * body.pos[3 * c + j]; nq[j] += w[k] * body.normals[3 * c + j]; } }
    const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    out[v] = Math.hypot(d[0], d[1], d[2]) * (d[0] * nq[0] + d[1] * nq[1] + d[2] * nq[2] < 0 ? -1 : 1);
  }
  return out;
}

/** a band's import context (import_ctx.mjs context): the Humans baked at its reference (at a sex: the reference's
 *  own, recorded in the manifest's authoredOn so the fit starts from it), or at a wearer's body (`members`, the Make
 *  section's: its DNA recorded instead), the body set to it */
function context(band: AgeBand, id: number, sex = 0.5, members?: string): P.ImportContext {
  const e = env!, ref = reference(band, sex, members), key = members ?? `${band}@${sex}`;
  if (bakedAt !== key) {
    bakeAt(e.H, members ?? membersOf(band, sex));
    bakeAt(e.HL, members ?? membersOf(band, sex));
    bakedAt = key;
  }
  e.W.set(ref.pos);
  const imp: P.ImportBody = { band, pos: ref.pos, tri: e.tri, region: e.labels, landmarks: ref.landmarks, ...(members ? { dna: dnaOf(members) } : { sex }) };
  return {
    js, H: e.H, HL: e.HL, W: e.W, R: e.R, ref: imp, headBones: e.headBones, base: e.base, regions: e.regions, bodyTriangles: e.bodyTriangles,
    bundleVersion: e.bundleVersion, makehumanLift: e.makehumanLift, alignShoes: (model) => alignShoes(model, ref),
    progress: (p) => post({ id, type: 'progress', stage: p.stage, note: p.note }),
  };
}

const stop = (report: P.Report) => {
  const e = report.issues.filter((i) => i.level === 'error');
  if (e.length) { const err = new Error(e.map((x) => x.message).join('; ')) as Error & { report?: P.Report }; err.report = report; throw err; }
};

async function handle(m: ImportRequest): Promise<void> {
  await ready;
  const t0 = performance.now();
  if (m.type === 'load') {
    const p = await fetchPack(m.packUrl);
    const folder = new URL(m.packUrl, self.location.href);
    const get = async (f: string) => { const r = await fetch(new URL(f, folder)); if (!r.ok) throw new Error(`the pack: ${f}: HTTP ${r.status}`); return r; };
    const [cage, contractJson, contractBin] = await Promise.all([
      get('cage.bin').then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)),
      get('contract.json').then((r) => r.json() as Promise<ContractJson>),
      get('contract.bin').then((r) => r.arrayBuffer()),
    ]);
    const human = JSON.parse(p.manifest) as { version: number; base: { check: number; liftM: number } };
    const make = () => { const h = new js.Human(p.manifest, p.calibration, p.measures, p.base, p.bundles, p.offsets); h.load_rig(p.rig.json, p.rig.joints, p.rig.weights); return h; };
    const H = make(), HL = make();
    HL.load_face(p.face.json, p.face.parts, p.face.slots);
    const levels = p.levels ? (JSON.parse(HL.load_levels(p.levels)) as unknown[]) : [];
    const W = new js.WardrobeBody(p.base, cage), R = new js.WardrobeRig(p.rig.json, p.rig.weights);
    const tri = W.triangles();
    let n = 0;
    for (const v of tri) if (v >= n) n = v + 1;
    const rig = JSON.parse(p.rig.json) as { bones: { name: string }[]; street: { bones: string[] } };
    const contract = readContractBin(contractBin, contractJson);
    const base = readBase(p.base.buffer.slice(p.base.byteOffset, p.base.byteOffset + p.base.byteLength) as ArrayBuffer);
    env = {
      H, HL, W, R, contract: contractJson, labels: contract.labels, tri, n, base: base.pos, regions: contractJson.regions,
      bodyTriangles: [HL.index_count() / 3, ...levels.map((_, i) => HL.level_index(i).length / 3)],
      bundleVersion: `human.json v${human.version}, base ${human.base.check}`, makehumanLift: human.base.liftM,
      headBones: [rig.bones.findIndex((b) => b.name === 'head'), rig.street.bones.indexOf('head')], refs: new Map(),
    };
    post({ id: m.id, type: 'load', tri: tri.slice(), ms: performance.now() - t0 });
    return;
  }
  if (!env) throw new Error('the importer is not loaded');
  if (m.type === 'make') {
    // Bespoke P3.4: the Make section's remake (lib.mjs previewGarment's steps, here in the worker)
    const t = [performance.now()];
    // (made on the wearer's own body when the request gives it: the line picks the cut, not the body)
    const r = checkRecipe(m.recipe), sex = sexOfLine(r.line);
    const ctx = context(m.band, m.id, sex, m.body);
    const bodyKey = m.body ?? `${m.band}@${sex}`;
    let body = makeBodies.get(bodyKey);
    if (!body || body.pos !== ctx.ref.pos) {
      // (the wearers' bodies bounded, their native grids freed: each body edit makes a new one)
      if (m.body) {
        const worn = [...makeBodies.keys()].filter((x) => !/^\w+@/.test(x));
        for (const x of worn.slice(0, Math.max(0, worn.length - 2))) { (makeBodies.get(x)?.native as { free?: () => void } | null | undefined)?.free?.(); makeBodies.delete(x); }
      }
      const wearerSex = m.body ? (JSON.parse(`{${m.body}}`) as { sex?: number }).sex ?? 0.5 : sex;
      makeBodies.set(bodyKey, (body = new MakeBody({ band: m.band, sex: wearerSex, pos: ctx.ref.pos, tri: ctx.ref.tri, region: ctx.ref.region, landmarks: ctx.ref.landmarks })));
      // (the push-out's query in Rust: the same answers, wasm bespoke.rs)
      const g = body.gridArrays();
      body.native = new js.BespokeGrid(g.pos, g.normal, g.region, g.start, g.items, g.lo, g.dims);
    }
    t.push(performance.now());
    // (at the last remake's scale for this block and band, again sparser only when that is 10 % over the budget: the
    // preview's slack, so a slider's step that adds a few rings is shown at once; the pack is made to the budget)
    const hintKey = `${r.block}@${m.band}@${r.line}`;
    const budget = PREVIEW_SHARE * categorySpec(categoryOf(r)).budget;
    const made = makeEditorLevel(r, body, budget, scaleHints.get(hintKey) ?? 1.4, PREVIEW_SLACK);
    // (the next remake aimed at the budget: one made well under it is denser next time, without a make more now)
    scaleHints.set(hintKey, made.scale * Math.min(1, Math.sqrt((made.built.cloth ?? made.built.tri.length / 3) / (0.92 * budget))));
    const b0 = made.built;
    t.push(performance.now());
    const L = asCloth(r, [b0]);
    const report: P.Report = {
      file: { format: 'bespoke', vertices: L.cloth.pos.length / 3, triangles: L.cloth.tri.length / 3, materials: L.cloth.materials.length, uvs: true, warnings: [] },
      frame: { unit: 1, unitName: 'm', up: '+Y', yawDeg: 0, chosen: 'bespoke', makehuman: false },
      cloth: { vertices: L.cloth.pos.length / 3, triangles: L.cloth.tri.length / 3, welded: 0, degenerate: 0, duplicate: 0, open: 0, nonManifold: 0, inconsistent: 0, pieces: 1 },
      budget: { triangles: b0.tri.length / 3, budget: 0, over: false }, issues: [], ms: {},
    } as P.Report;
    const imp = P.compute(L.cloth, L.detect, {
      category: categoryOf(r), bands: [m.band], template: L.template, id: `made/${r.id}`, name: r.name, licence: 'CC0-1.0', author: 'adam',
      source: 'Bespoke (the editor\'s Make section)', align: 'none', made: L.made, preview: true, own: !!m.motion, line: r.line, recipe: recipeRef(r) as unknown as P.ImportOptions['recipe'], hangSlit: hangSlitOf(r, body),
      defaultTucked: tuckOf(r), layer: layerOf(r),
    }, ctx, report);
    t.push(performance.now());
    const man = imp.manifest, main = man.materials[0];
    if (m.fabric) {
      main.uvScale = 1;
      main.fabric = { name: m.fabric.name, tileM: m.fabric.tileM, ...(r.fabricScale !== undefined && r.fabricScale !== 1 ? { scale: r.fabricScale } : {}), ...(m.fabric.colour && r.fabricColours?.length ? { colours: r.fabricColours } : {}) };
      if (m.fabric.colour) { main.baseColor = [1, 1, 1]; for (const sl of man.tintSlots) if (sl.materialIndex === 0) sl.default = [1, 1, 1]; }
    }
    // (a part in a look of its own: in its own fabric, else in the garment's; a fabric in its own colours drawn untinted
    // unless the part has a tint)
    man.materials.forEach((mt, k) => {
      if (!mt.name.startsWith('cloth.')) return;
      const slot = mt.name.slice(6), pf = m.partFabrics?.[slot], part = partLooks(r.parts).find((l) => l.slot === slot)?.part, tinted = !!part?.tint;
      if (pf) {
        mt.uvScale = 1;
        mt.fabric = { name: pf.name, tileM: pf.tileM, ...(pf.scale !== undefined && pf.scale !== 1 ? { scale: pf.scale } : {}), ...(pf.colour && part?.fabricColours?.length ? { colours: part.fabricColours } : {}) };
        if (pf.colour && !tinted) { mt.baseColor = [1, 1, 1]; for (const sl of man.tintSlots) if (sl.materialIndex === k) sl.default = [1, 1, 1]; }
      } else if (main.fabric) { mt.uvScale = 1; mt.fabric = { ...main.fabric }; }
    });
    imp.editor?.free();
    const lod = imp.levels[0].bytes;
    const ms = { reference: t[1] - t[0], make: t[2] - t[1], compute: t[3] - t[2], total: t[3] - t[0] };
    const issues = imp.report.issues.map((i) => `${i.level}: ${i.message}`);
    const own = imp.report.own?.[0];
    if (m.look) {
      // (the look with it: the Make section's last made garment left as it was)
      const d = detailOf(r, b0, body);
      const detail = { file: 'detail.png', size: d.size, pxPerM: d.pxPerM, islands: d.islands, regions: d.regions, ...(d.thread ? { thread: d.thread } : {}), ...(d.stitches ? { stitches: true } : {}) };
      man.detail = detail;
      post({ id: m.id, type: 'make', manifest: man, lod, issues, ms, handles: made.built.handles, ...(own ? { own } : {}), look: { detail, rgba: d.rgba } }, [lod.buffer, d.rgba.buffer]);
      return;
    }
    lastMade = { r, built: b0, body };
    post({ id: m.id, type: 'make', manifest: man, lod, issues, ms, handles: made.built.handles, ...(own ? { own } : {}) }, [lod.buffer]);
    return;
  }
  if (m.type === 'look') {
    if (!lastMade) throw new Error('nothing made');
    const t0 = performance.now(), d = detailOf(lastMade.r, lastMade.built, lastMade.body);
    const detail = { file: 'detail.png', size: d.size, pxPerM: d.pxPerM, islands: d.islands, regions: d.regions, ...(d.thread ? { thread: d.thread } : {}), ...(d.stitches ? { stitches: true } : {}) };
    post({ id: m.id, type: 'look', detail, rgba: d.rgba, ms: performance.now() - t0 }, [d.rgba.buffer]);
    return;
  }
  if (m.type === 'open') {
    job?.imported?.editor?.free();
    const read = RD.readModel(m.name, m.bytes, m.beside, m.member);
    // a MakeHuman asset (a .mhclo with it) is in MakeHuman's own frame: decimetres, lifted (ADR-0024)
    const mh = Object.keys(m.beside).find((f) => f.toLowerCase().endsWith('.mhclo'));
    job = { model: read.model, files: read.files, mhclo: mh ? new TextDecoder().decode(m.beside[mh]) : undefined,
      makehuman: !!mh || read.files.some((f) => f.toLowerCase().endsWith('.mhclo')) };
    const members = m.name.toLowerCase().endsWith('.zip') ? RD.modelMembers(RD.readZip(m.bytes)) : [];
    post({ id: m.id, type: 'open', members, member: read.member, files: read.files, vertices: read.model.pos.length / 3, triangles: read.model.tri.length / 3,
      materials: read.model.materials.length, format: m.name.split('.').pop()!.toLowerCase() });
    return;
  }
  if (!job) throw new Error('no garment file opened');
  if (m.type === 'detect') {
    const f = m.form;
    job.imported?.editor?.free();
    job.imported = undefined; job.qa = undefined;
    const band = [...f.bands].sort((a, b) => BAND_ORDER.indexOf(b) - BAND_ORDER.indexOf(a))[0];
    const ctx = context(band, m.id);
    const opts: P.ImportOptions = {
      category: f.category ?? undefined, bands: f.bands, layer: f.layer, template: f.template, id: f.id, name: f.name,
      licence: f.licence, author: f.author, source: f.source, url: f.url, align: f.align, pushOut: f.pushOut,
      tuckable: f.tuckable, defaultTucked: f.defaultTucked, toeStiffness: f.toeStiffness,
      frame: job.makehuman ? 'makehuman' : undefined, mhclo: job.mhclo,
    };
    const model = f.pick !== undefined ? RD.pick(job.model, { pick: f.pick }) : job.model;
    // pipeline.ts importGarment's first steps, kept for the UI's confirmation
    const p = P.prepare(model, opts, ctx);
    const report = p.report;
    const suggested = P.suggestCategory(p.cloth, ctx);
    const category = opts.category ?? suggested[0].category;
    if (!opts.category) report.issues.push({ level: 'warn', message: `no category given: ${category} suggested (${suggested.slice(0, 3).map((s) => `${s.category} ${(s.share * 100).toFixed(0)} %`).join(', ')})` });
    report.detect = { category, suggested, openings: [], unmatchedLoops: 0, rigid: [], tintSlots: [] };
    stop(report);
    ctx.progress?.({ stage: 'align', done: 0, of: 1 });
    let cloth = P.align(model, p.cloth, category, opts, ctx, report);
    stop(report);
    ctx.progress?.({ stage: 'detect', done: 0, of: 1 });
    const d = P.detect(cloth, category, opts, ctx, report);
    stop(report);
    cloth = { ...cloth };
    Object.assign(job, { form: f, band, opts: { ...opts, category }, ctx, cloth, report, detect: d });
    post({
      id: m.id, type: 'detect', report,
      detect: {
        category, suggested, unmatchedLoops: d.unmatchedLoops, rigid: d.rigid, tintSlots: d.tintSlots,
        openings: d.openings.map((o) => ({ name: o.name, vertices: o.loop.length, landmark: o.landmark, through: o.through })),
      },
      cloth: { pos: cloth.pos.slice(), tri: cloth.tri.slice(), group: cloth.group.slice() }, body: reference(band).pos.slice(), ms: performance.now() - t0,
    });
    return;
  }
  if (m.type === 'compute') {
    const { ctx, opts, report, detect: d } = job;
    let cloth = job.cloth;
    if (!ctx || !opts || !report || !d || !cloth) throw new Error('detect the garment first');
    // the painted rigid groups (the UI's): the cloth's groups and the list as painted
    if (m.group && m.group.length === cloth.group.length) {
      cloth = { ...cloth, group: m.group.slice() };
      if (m.rigid) d.rigid = m.rigid;
    }
    // (the context again: the try-on leaves the Humans at its last target)
    const again = context(job.band!, m.id);
    Object.assign(ctx, { ref: again.ref, progress: again.progress });
    ctx.progress?.({ stage: 'settle', done: 0, of: 1 });
    cloth = P.settle(cloth, d, opts.category!, opts, ctx, report);
    job.imported?.editor?.free();
    const imp = P.compute(cloth, d, opts, ctx, report);
    job.imported = imp;
    job.qa = undefined;
    post({ id: m.id, type: 'compute', manifest: imp.manifest, report: imp.report, ms: performance.now() - t0,
      levels: imp.levels.map((l) => ({ level: l.level, triangles: l.triangleCount, vertices: l.vertexCount, bytes: l.bytes.byteLength })) });
    return;
  }
  if (m.type === 'tryon') {
    const imp = job.imported;
    if (!imp) throw new Error('compute the garment first');
    const e = env;
    const shots: Shot[] = [];
    const qenv: QaEnv = {
      js, H: e.H, W: e.W,
      reference: (band, sex) => reference(band, sex),
      target: (label, members) => { bake(e.H, members); return bodyAt(js.wardrobe_body_morphed(e.H, e.n), label); },
      bakeAt: (members) => bakeAt(e.H, members),
      clearance,
      restore: (band, sex) => { context(band, m.id, sex); },
    };
    const qa = tryOn(imp, qenv, {
      band: job.band,
      shot: (s) => shots.push({ label: s.label, body: s.body.pos.slice(), P: s.P.slice(), tri: s.tri.slice(), views: !!s.views }),
      progress: (label, done, of) => post({ id: m.id, type: 'progress', stage: 'try on', note: `${label} (${done + 1} of ${of})` }),
    });
    job.qa = qa;
    post({ id: m.id, type: 'tryon', qa, shots, ms: performance.now() - t0 }, shots.flatMap((s) => [s.body.buffer, s.P.buffer, s.tri.buffer]));
    return;
  }
  if (m.type === 'package') {
    const imp = job.imported, qa = job.qa;
    if (!imp || !qa) throw new Error('try the garment on first: the package carries its QA');
    if (qa.status === 'fail' && !m.force) throw new Error(`the QA failed: ${qa.issues.filter((i) => i.level === 'error').map((i) => i.message).join('; ')}`);
    // import_pack.mjs's checks: both readers take the manifest, and every level reads back byte-equal through both
    const problems: string[] = validateManifest(imp.manifest).map((i) => `manifest.ts: ${i.field}: ${i.message}`);
    const rc = js.wardrobe_manifest_check(JSON.stringify(imp.manifest));
    if (!rc.startsWith('ok ')) problems.push(`format.rs: ${rc}`);
    const eq = (a: Uint8Array, b: Uint8Array) => a.byteLength === b.byteLength && a.every((x, i) => x === b[i]);
    for (const l of imp.levels) {
      const lod = readLod(l.bytes.buffer.slice(l.bytes.byteOffset, l.bytes.byteOffset + l.bytes.byteLength) as ArrayBuffer);
      if (!eq(writeLod(lod), l.bytes)) problems.push(`${l.level}: lod.ts writes it back differently`);
      if (!eq(js.wardrobe_lod_roundtrip(l.bytes), l.bytes)) problems.push(`${l.level}: format.rs writes it back differently`);
    }
    if (problems.length) throw new Error(`the garment doesn't read back: ${problems.join('; ')}`);
    const man = structuredClone(imp.manifest);
    const files: Record<string, string> = {};
    const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
    const safe = (name: string) => name.split('/').pop()!.replace(/[^A-Za-z0-9._-]/g, '_');
    const named = new Map<string, string>();
    for (const mat of man.materials) for (const k of ['map', 'normalMap', 'roughnessMap'] as const) {
      const src = mat[k];
      if (!src) continue;
      const bytes = imp.cloth.textures[src];
      if (!bytes) { delete mat[k]; continue; }
      const name = named.get(src) ?? safe(src);
      if (!named.has(src)) { named.set(src, name); files[name] = b64(bytes); }
      mat[k] = name;
    }
    man.lods.forEach((l, i) => { files[l.file] = b64(imp.levels[i].bytes); });
    const r = await fetch(new URL('/__garment', self.location.href), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ manifest: man, qa, files }) });
    if (!r.ok) throw new Error(`the sandbox refused the package: ${await r.text()}`);
    post({ id: m.id, type: 'package', id2: man.id, files: ['garment.json', ...Object.keys(files)] });
  }
}

self.onmessage = (ev: MessageEvent<ImportRequest>) => {
  const m = ev.data;
  queue = queue.then(() => handle(m)).catch((e: unknown) => post({ id: m.id, type: 'error', message: e instanceof Error ? e.message : String(e), report: (e as { report?: P.Report }).report }));
};
