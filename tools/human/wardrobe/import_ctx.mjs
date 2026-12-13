// The importer's context in Node (Phase H, ADR-0024): the wasm, the pack's bodies and the shared TypeScript
// (src/human/wardrobe/import: the readers and the pipeline), for tools/human/wardrobe/import.mjs, import_qa.mjs and the
// Phase H check. A band's context is made once and kept: its Human baked at the band's reference, the levels' Human,
// the body, the rig.
import '../ts_hooks.mjs';
import { readFileSync } from 'node:fs';
import { here, clay } from '../../clay.mjs';
import { PACK, references, referenceAt, bodies, body, TRI, REGION, BASE_POS } from './lib.mjs';
import { alignShoes } from './footwear.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
export const js = await import(url('src/wasm/human/accra_human.js'));
const wasm = js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
/** the pipeline (src/human/wardrobe/import/pipeline.ts) */
export const P = await import(url('src/human/wardrobe/import/pipeline.ts'));
// (remesh's Keep UVs, for a file remeshed lighter before it is imported (ImportOptions.remesh, lighten.ts) and the
// bespoke parts made finer than their shape needs (reduce.ts); its wasm as the editor's worker has it)
const REMESH = await import(url('src/wasm/remesh/remesh_core.js'));
REMESH.initSync({ module: readFileSync(here('src/wasm/remesh/remesh_core_bg.wasm')) });
(await import(url('src/human/wardrobe/bespoke/reduce.ts'))).setRemesher(() => new REMESH.Remesher());
/** the readers (src/human/wardrobe/import/read.ts) */
export const RD = await import(url('src/human/wardrobe/import/read.ts'));
/** the format (src/human/wardrobe/format) */
export const F = await import(url('src/human/wardrobe/format/index.ts'));

const read = (f) => readFileSync(`${PACK}/${f}`);
const text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const manifest = text('human.json');
const HUMAN = JSON.parse(manifest);
const parts = HUMAN.bundles.map((b) => read(b.file));
const offsets = [0];
for (const p of parts) offsets.push(offsets.at(-1) + p.length);
const rigJson = text('rig.json');
const newHuman = () => new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));

/** the reference bodies' DNA (wasm/accra-human/examples/wardrobe_bodies.rs: sex 0.5, the rest at their defaults) */
export const REFERENCE_DNA = { infant: '"age":1,"sex":0.5', child: '"age":6,"sex":0.5', teen: '"age":14,"sex":0.5', adult: '"age":30,"sex":0.5' };
/** a reference's DNA at a sex (Bespoke D5: 0 and 1 for the women's and men's lines, wardrobe_bodies.rs's) */
export const referenceDna = (band, sex = 0.5) => (sex === 0.5 ? REFERENCE_DNA[band] : REFERENCE_DNA[band].replace('"sex":0.5', `"sex":${sex}`));
/** a band's reference body at a sex (lib.mjs referenceAt) */
export const refAt = (band, sex = 0.5) => (sex === 0.5 ? REFS[band] : referenceAt(band, sex));
/** the pack the garments are authored against (manifest authoredOn.bodyBundleVersion) */
export const BUNDLE_VERSION = `human.json v${HUMAN.version}, base ${HUMAN.base.check}`;
export const MAKEHUMAN_LIFT = HUMAN.base.liftM;
export const REGIONS = Object.keys(REGION);

/** the body's (H) and the levels' (HL) Humans, the body, the rig: one set, rebaked when the band changes */
export const H = newHuman();
H.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
export const HL = newHuman();
HL.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
HL.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
const LEVELS = JSON.parse(HL.load_levels(read('levels.bin')));
const RIG = JSON.parse(rigJson);
/** the head bone's full-rig and street ids (a placed garment's skin) */
export const HEAD_BONES = [RIG.bones.findIndex((b) => b.name === 'head'), RIG.street.bones.indexOf('head')];
export const W = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
export const R = new js.WardrobeRig(rigJson, read('rig-weights.bin'));
/** Bespoke D6 (ADR-0034): the game's clips (Clay's people pack, read in place), each sampled at `moments` where the
 *  legs or the hips move (a thigh past `thigh`° from the rest, a knee past `knee`°, the pelvis tipped past `pitch`°),
 *  near frames merged (their leg angles the same to `round`°): a hang's push-out's poses (pipeline.ts ctx.motion) */
export const MOTION = { moments: 12, thigh: 15, knee: 25, pitch: 10, round: 5 };
const tsUrl = (p) => import(url(p));
const { streetMatrices } = await tsUrl('src/human/rig/ik.ts');
const MOTION_POSES = await (async () => {
  const root = clay('public/data/v1/npc/'), realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const f = String(u).replace(/^.*\/v1\/npc\//, root), buf = readFileSync(f);
    const range = o?.headers?.Range && /bytes=(\d+)-(\d+)/.exec(o.headers.Range);
    const b = range ? buf.subarray(+range[1], +range[2] + 1) : buf;
    return { status: range ? 206 : 200, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  };
  try {
    const { loadClips } = await tsUrl('src/human/rig/clips.ts');
    const clips = await loadClips('/data/v1/npc/'), seen = new Set(), out = [];
    const t = (p, b) => p.t[b] ?? [0, 0, 0];
    for (const c of clips.clips) for (let i = 0; i < MOTION.moments; i++) {
      const p = clips.poseAt(c, (((i + 0.5) / MOTION.moments) * c.len) / clips.fps, false);
      const legs = ['thighL', 'thighR', 'shinL', 'shinR'].map((b) => t(p, b));
      const moves = legs.slice(0, 2).some((a) => Math.hypot(a[0], a[2]) > MOTION.thigh) || legs.slice(2).some((a) => Math.abs(a[0]) > MOTION.knee) || Math.abs(t(p, 'hips')[0]) > MOTION.pitch;
      const key = [...legs, t(p, 'hips')].flat().map((x) => Math.round(x / MOTION.round)).join(',');
      if (moves && !seen.has(key)) { seen.add(key); out.push(p); }
    }
    return out;
  } finally { globalThis.fetch = realFetch; }
})();
/** the motion's poses as street matrices on H as it is baked now (its street rest) */
const motion = () => {
  const rest48 = new Float32Array(wasm.memory.buffer, H.street_ptr(), 3 * 48).slice();
  return MOTION_POSES.map((p) => streetMatrices(rest48, p).subarray(0, 12 * 18).slice());
};

/** the body's triangles at each level: the editor's render triangles, then the street's close, near, middle and far */
export const BODY_TRIANGLES = [HL.index_count() / 3, ...LEVELS.map((_, i) => HL.level_index(i).length / 3)];

export const REFS = references();
const ALL = bodies();
export const bodyOf = (label) => { const b = ALL.find((x) => x.label === label); if (!b) throw new Error(`no body ${label}`); return b.pos; };

const maxAbs = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
/** a Human baked at a DNA (the body's fields as JSON members), its street and pose prepared; checked against `pos` */
export function bakeAt(human, dna, pos) {
  const r = JSON.parse(human.set_dna(`{"schemaVersion":1,"body":{${dna}}}`));
  if (!r.ok) throw new Error(`${dna}: ${JSON.stringify(r)}`);
  human.bake();
  if (pos) {
    const d = maxAbs(js.wardrobe_body_morphed(human, pos.length / 3), pos);
    if (d > 1e-6) throw new Error(`${dna}: the Human's bake is ${d} m off wardrobe-bodies.bin`);
  }
  human.bake_street();
  human.prepare_pose();
  return js.wardrobe_body_street_rest(human);
}

/** a Human's body at a DNA as wardrobe-bodies.bin holds one: baked, before its street rest */
function morphedAt(human, dna) {
  const r = JSON.parse(human.set_dna(`{"schemaVersion":1,"body":{${dna}}}`));
  if (!r.ok) throw new Error(`${dna}: ${JSON.stringify(r)}`);
  human.bake();
  return js.wardrobe_body_morphed(human, BASE_POS.length / 3).slice();
}

const lmJson = (b) => Object.fromEntries(Object.entries(b.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)]));

/** a band's import context (pipeline.ts ImportContext), the Humans baked at its reference (at `sex`: Bespoke's lines) */
export function context(band, progress, sex = 0.5, { baked = false } = {}) {
  const ref = refAt(band, sex);
  if (!ref) throw new Error(`no band ${band}`);
  // Bespoke D6 (ADR-0034): a hang is draped on its band's fullest figure of the line and pushed out of each figure,
  // H baked there for it and back at the reference after it (a figure wardrobe-bodies.bin doesn't hold baked here)
  let morphed = false;
  const figure = (f) => {
    const pos = ALL.find((x) => x.label === f.label)?.pos ?? ((morphed = true), morphedAt(H, f.dna));
    return { label: f.label, pos, bake: () => bakeAt(H, f.dna, pos), unbake: () => { bakeAt(H, referenceDna(band, sex), ref.pos); } };
  };
  const figures = (FIGURES[band]?.(sex) ?? []).map(figure);
  // ADR-0030 (amended 28 Nov): a bare armhole pushed out of its band's arm figures too
  const armFigures = (ARM_FIGURES[band]?.(sex) ?? []).map(figure);
  // (`baked`: H and HL are at this band's reference already, as the editor's importer worker keeps them: it bakes again
  // only when the band, sex or body changed, so a slider's remake does not; Bespoke check 3's timed remakes. A figure
  // morphed here left H at its own body: baked again then)
  if (!baked || morphed) {
    bakeAt(H, referenceDna(band, sex), ref.pos);
    bakeAt(HL, referenceDna(band, sex));
  }
  W.set(ref.pos);
  const imp = { band, sex, pos: ref.pos, tri: TRI, region: ref.labels, landmarks: lmJson(ref) };
  return {
    js, H, HL, W, R, ref: imp, headBones: HEAD_BONES, base: BASE_POS, regions: REGIONS, bodyTriangles: BODY_TRIANGLES, bundleVersion: BUNDLE_VERSION, makehumanLift: MAKEHUMAN_LIFT,
    ...(figures.length ? { figures } : {}),
    ...(armFigures.length ? { armFigures } : {}),
    motion,
    // the shoes' alignment (footwear.mjs) wants lib.mjs's body (its closest-point index)
    alignShoes: (model) => alignShoes(model, ref),
    progress,
  };
}

/** Bespoke D6 (ADR-0034): each band's figures of a line (sex 0 or 1) a hang is fitted on besides the reference: the
 *  matrix's heaviest body there first (draped on it, a hang falls no further onto any body's thighs than to its skin;
 *  the reference's lap is left a little over its own), then its muscular one (the thighs fullest at the front). The
 *  teen's matrix holds its reference alone, and draped on her own thighs a full length's back panel stood in front of
 *  her trailing foot in most walks: a heavy and a muscular girl of her age, baked from their DNA */
export const FIGURES = {
  teen: (sex) => (sex === 0 || sex === 1 ? [
    { label: `teen heavy ${sex ? 'M' : 'F'}`, dna: `"age":14,"sex":${sex},"weight":1,"bodyFat":0.9` },
    { label: `teen muscular ${sex ? 'M' : 'F'}`, dna: `"age":14,"sex":${sex},"muscle":1,"weight":0.6` },
  ] : undefined),
  adult: (sex) => (sex === 0 || sex === 1 ? [
    { label: `adult heavy ${sex ? 'M' : 'F'}`, dna: `"age":30,"sex":${sex},"weight":1,"bodyFat":0.9` },
    { label: `adult muscular ${sex ? 'M' : 'F'}`, dna: `"age":30,"sex":${sex},"muscle":1,"weight":0.6` },
  ] : undefined),
};

/** ADR-0030 (amended 28 Nov): each band's figures of a line a bare armhole (pipeline.ts bareArmholes; a tank's, a
 *  vest's) is pushed out of besides the reference: the matrix's thin woman, whose skin before and behind the armpit
 *  rises furthest through the cloth with the arms up. Pushed off the average woman alone, a women's tank left 2.32 % of
 *  itself 1-3 mm inside her there, 0.14 % on the average woman; pushed off her too, 0.94 % */
export const ARM_FIGURES = {
  adult: (sex) => (sex === 0 ? [{ label: 'adult thin F', dna: '"age":30,"sex":0,"weight":0.1' }] : undefined),
};

/** a body of the pack by its wardrobe-bodies.bin label, as lib.mjs body() */
export const bodyByLabel = (label) => body(bodyOf(label), { label });
