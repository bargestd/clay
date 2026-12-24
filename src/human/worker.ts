// The accra-human worker: one wasm instance, initialised once, and one Human made from the pack on 'load' (Clay's
// worker pattern, src/workers/grass.worker.ts). Then DNAs in, bakes out: the worker validates the DNA, bakes it into
// the Human's own buffers (allocated once), and copies them out of wasm memory to hand over (transferred; the
// worker's own stay for the next bake). Requests run one at a time, in the order sent (protocol.ts).
import { slotQueue } from './slotQueue';
import init, { Human, PoseFinish, far_fit as farFitOf, far_normals as farNormalsOf, set_simd } from '../wasm/human/accra_human.js';
import { followSimd, HUMAN_WASM_URL } from './simdPick';
import { lazyKeysOn } from './lazyKeys';
import { PoseFinisher } from './finish';
import { PoseFinisherWasm } from './finishWasm';
import { formMemo, formMemoDrop, formTransfer, makeForm, type FormBody, type FormLevel } from './layerForm';
import { loadFigure } from './figureWasm';
import { renderIndex } from './levels';
import type { LayerShapeSetup } from './baseLayer';
import { fetchPack } from './pack';
import { SKINS } from './protocol';
import type { DnaInput, DnaRefused, DnaReport, ExprCarry, HumanReply, HumanRequest, LevelBake, LevelTopology, Posed, Topology } from './protocol';

/** the wasm started once: from the module the kit compiled and sent with 'load' (one compile for every pooled worker,
 *  Adam 13 Dec 2026), or fetched and compiled here when none comes (the SIMD build or the scalar one, simdPick.ts); the
 *  page's `?simd` followed once it has started */
let ready: ReturnType<typeof init> | null = null;
const start = (module?: WebAssembly.Module) =>
  (ready ??= followSimd(module ? init({ module_or_path: module }) : init({ module_or_path: HUMAN_WASM_URL }), set_simd));
let memory: WebAssembly.Memory | null = null;
/** the pack's Human, read once (the first 'load'): every slot's is forked from it */
let packHuman: Human | null = null;
let packUrl: string | null = null;
/** the topology answered for the pack (its arrays sent once, by the load that read it) */
let packInfo: { fullBones: string[]; toeHeads: number[][]; levelUv: boolean[]; formLevels: FormLevel[];
  /** the far level's vertices (each a render vertex) and its triangles over them: the shared far body's ('farFit') */
  far: { render: Uint32Array; index: Uint32Array } | null } | null = null;
/** the variants' street rests at the far level's vertices, by their DNA's text, made once a worker ('farFit') */
const farRests = new Map<string, Float32Array>();

/** one person's state in this worker (all of this file's own before the pool) */
class Slot {
  human: Human | null = null;
  /** the DNA text set last, and its report: a repeat (a bake after an affected set, say) isn't validated again */
  lastText: string | null = null;
  lastReport: DnaReport | null = null;
  /** the DNA text the full rig was made for (prepare_pose); a street bake drops it */
  prepared: string | null = null;
  /** the extra turns the full rig holds (none: the identity's) */
  extraOn = false;
  /** each pose's shoes, base layer and bounds, made here when asked ('finish': a crowd's person): in Rust (finish.rs,
   *  finishWasm.ts; Kobina, 13 Dec 2026: "rust/wasm from TS is very important to me"), or finish.ts when the 'finish'
   *  says `ts` (the A/B's: the same answer to the byte) */
  finisher: PoseFinisher | PoseFinisherWasm = new PoseFinisherWasm({ PoseFinish }, () => memory!);
  /** a switch's layer made here ('form', layerForm.ts): the body it is made on, the hems made last, and the last two
   *  forms' shape setups ('finish' names one) */
  formBody: FormBody | null = null;
  formHems = formMemo();
  readonly formSetups: { seq: number; setup: LayerShapeSetup | null }[] = [];
  rigHash = 0;
}
const slots = new Map<number, Slot>();
const post = (r: HumanReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);
const f32 = (ptr: number, n: number) => new Float32Array(memory!.buffer, ptr, n).slice();
const u32 = (ptr: number, n: number) => new Uint32Array(memory!.buffer, ptr, n).slice();

function setDna(s: Slot, h: Human, dna: DnaInput): DnaReport | DnaRefused {
  if (typeof dna === 'string' && dna === s.lastText && s.lastReport) return s.lastReport;
  const r = JSON.parse(typeof dna === 'string' ? h.set_dna(dna) : h.set_dna_binary(dna)) as DnaReport | DnaRefused;
  s.lastText = r.ok && typeof dna === 'string' ? dna : null;
  s.lastReport = r.ok && typeof dna === 'string' ? r : null;
  return r;
}

/** the street's levels (levels.rs): loaded into the Human, then their fixed topology read once */
function levelTopology(h: Human, bytes: Uint8Array, levelUv: boolean[]): LevelTopology[] {
  const info = JSON.parse(h.load_levels(bytes)) as { name: LevelTopology['name']; vertices: number; uv: boolean; influences: number; fold: boolean; groups: LevelTopology['groups'] }[];
  levelUv.length = 0;
  for (const l of info) levelUv.push(l.uv);
  return info.map((l, i) => {
    const uv = h.level_uv(i);
    return { name: l.name, vertices: l.vertices, index: h.level_index(i), uv: l.uv ? uv : null, render: h.level_render(i), groups: l.groups, influences: l.influences, fold: l.fold,
      skin: { index: h.level_skin_index(i), weight: h.level_skin_weight(i) } };
  });
}

/** what the worker itself keeps of the levels: the forms' (layerForm.ts) and the far body's fit */
const levelInfo = (levels: LevelTopology[]) => ({
  formLevels: levels.map((l) => ({ name: l.name, full: renderIndex(l), groups: l.groups })),
  far: ((l) => (l ? { render: l.render.slice(), index: l.index.slice() } : null))(levels.find((l) => l.name === 'far')),
});

/** the pack read into the worker's own Human (once a worker), and its topology for the page */
async function loadPack(url: string): Promise<{ topology: Topology; transfer: Transferable[] }> {
  const p = await fetchPack(url);
  packHuman?.free();
  packHuman = null;
  const h = new Human(p.manifest, p.calibration, p.measures, p.base, p.bundles, p.offsets);
  h.load_face(p.face.json, p.face.parts, p.face.slots);
  h.load_rig(p.rig.json, p.rig.joints, p.rig.weights);
  const ans = JSON.parse(h.load_expressions(p.expressions.json, p.expressions.shapes)) as Pick<Topology['expressions'], 'looks'>;
  const ej = JSON.parse(p.expressions.json) as Omit<Topology['expressions'], 'looks'>;
  const expressions: Topology['expressions'] = {
    shapes: ej.shapes.map(({ name, kind, of, always }) => ({ name, kind, ...(of ? { of } : {}), ...(always ? { always } : {}) })), looks: ans.looks,
    visemes: ej.visemes, presets: ej.presets, limits: ej.limits,
  };
  const rigBones = (JSON.parse(p.rig.json) as { bones: { name: string; head: number }[] }).bones;
  const levelUv: boolean[] = [];
  const n = h.vertex_count(), k = h.influences();
  const street = (JSON.parse(p.rig.json) as { street: { bones: string[]; parent: number[] } }).street;
  const skin = {
    bones: street.bones, parent: street.parent,
    index: new Uint8Array(memory!.buffer, h.skin_index_ptr(), k * n).slice(), weight: f32(h.skin_weight_ptr(), k * n),
    full: { index: h.full_skin_index(), weight: h.full_skin_weight(), bones: rigBones.length, head: rigBones.findIndex((b) => b.name === 'head') },
  };
  const parts = (JSON.parse(p.face.json) as { parts: { id: string; kind: string; texture: string }[] }).parts.map(({ id, kind, texture }) => ({ id, kind, texture }));
  const groups = u32(h.groups_ptr(), 2 * h.group_count());
  const regions = h.face_regions();
  const levels = p.levels ? levelTopology(h, p.levels, levelUv) : undefined;
  packInfo = {
    fullBones: rigBones.map((b) => b.name),
    toeHeads: ['L', 'R'].map((sd) => rigBones.filter((b) => /^toe[1-5]-1\./.test(b.name) && b.name.endsWith(`.${sd}`)).map((b) => b.head)),
    levelUv, ...levelInfo(levels ?? []),
  };
  farRests.clear();
  packHuman = h;
  packUrl = url;
  const topology: Topology = { vertices: n, targets: h.target_count(), uv: f32(h.uv_ptr(), 2 * n), index: u32(h.index_ptr(), h.index_count()), skin, groups, parts, regions, expressions, levels, ...(p.hairMost ? { hairMost: p.hairMost } : {}) };
  const lt = (levels ?? []).flatMap((l) => [l.index.buffer, l.render.buffer, l.skin.index.buffer, l.skin.weight.buffer, ...(l.uv ? [l.uv.buffer] : [])]);
  return { topology, transfer: [topology.uv.buffer, topology.index.buffer, skin.index.buffer, skin.weight.buffer, groups.buffer, regions.buffer, ...lt] };
}

async function handle(m: HumanRequest & { slot?: number; light?: boolean; module?: WebAssembly.Module }): Promise<void> {
  memory = (await start(m.module)).memory;
  const id = m.slot ?? 0;
  if (m.type === 'drop') {
    // (a pooled person gone: its Human freed, the pack's kept for the next)
    const s = slots.get(id);
    if (s?.human && s.human !== packHuman) s.human.free();
    if (s?.finisher instanceof PoseFinisherWasm) s.finisher.dispose();
    if (s) formMemoDrop(s.formHems);
    slots.delete(id);
    post({ id: m.id, type: 'drop' });
    return;
  }
  if (m.type === 'load') {
    const t0 = performance.now();
    // (the pack read once a worker; a slot loading the same pack again is a fork of it, its topology not sent again
    // when the asker says it has it (`light`))
    let topo: Awaited<ReturnType<typeof loadPack>> | null = null;
    void loadFigure();
    if (!packHuman || packUrl !== m.url || !m.light) topo = await loadPack(m.url);
    const old = slots.get(id);
    if (old?.human && old.human !== packHuman) old.human.free();
    const s = new Slot();
    s.human = packHuman!.fork();
    slots.set(id, s);
    if (topo) post({ id: m.id, type: 'load', topology: topo.topology, ms: performance.now() - t0 }, topo.transfer);
    else post({ id: m.id, type: 'load', topology: null as unknown as Topology, ms: performance.now() - t0 });
    return;
  }
  const s = slots.get(id);
  if (!s?.human || !packInfo) throw new Error("the Human isn't made yet: send 'load' first");
  const P = packInfo;
  if (m.type === 'recut') {
    const t0 = performance.now();
    const bytes = packHuman!.cut_levels(m.spec), uv: boolean[] = [];
    // (the pack's Human too: a person forked from it later has these levels)
    if (s.human !== packHuman) packHuman!.load_levels(bytes);
    const levels = levelTopology(s.human, bytes, uv);
    Object.assign(P, { levelUv: uv, ...levelInfo(levels) });
    farRests.clear();
    post({ id: m.id, type: 'recut', levels, bytes, ms: performance.now() - t0 });
    return;
  }
  if (m.type === 'finish') {
    const layer = m.form === undefined ? m.layer : (s.formSetups.find((x) => x.seq === m.form)?.setup ?? null);
    if (!!m.ts !== s.finisher instanceof PoseFinisher) {
      if (s.finisher instanceof PoseFinisherWasm) s.finisher.dispose();
      s.finisher = m.ts ? new PoseFinisher() : new PoseFinisherWasm({ PoseFinish }, () => memory!);
    }
    s.finisher.set(m.shoes, m.shoesKey, layer, m.layerKey);
    post({ id: m.id, type: 'finish' });
    return;
  }
  if (m.type === 'form') {
    // (the form's kernel in Rust, figureWasm.ts: in at the first form, fetched while the pack was read)
    await loadFigure();
    if (m.body) { formMemoDrop(s.formHems); s.formBody = m.body; s.formHems = formMemo(); }
    if (!s.formBody) throw new Error("no body for the form: send it with the first 'form'");
    const f = makeForm(s.formBody, m.ask, P.formLevels, s.formHems), st = f.setup;
    // (the setup kept here, its own arrays: the form's go to the page)
    s.formSetups.push({ seq: m.seq, setup: st && { ...st, layer: st.layer.slice(), field: st.field.slice(), exposed: st.exposed.slice() } });
    if (s.formSetups.length > 2) s.formSetups.shift();
    f.setup = null;
    post({ id: m.id, type: 'form', form: f }, formTransfer(f));
    return;
  }
  const h = s.human;
  const t0 = performance.now();
  const report = setDna(s, h, m.dna);
  if (!report.ok) {
    post({ id: m.id, type: 'refused', report });
    return;
  }
  switch (m.type) {
    case 'bake': {
      const streetPose = m.pose === 'street';
      if (streetPose) s.prepared = null;
      const hash = (streetPose ? h.bake_street() : h.bake()) >>> 0;
      const n = h.vertex_count();
      const position = f32(h.position_ptr(), 3 * n);
      let normal = f32(h.normal_ptr(), 3 * n), tangent = f32(h.tangent_ptr(), 4 * n);
      const measures = streetPose ? h.measure_weights() : h.measure();
      const street = streetPose ? f32(h.street_ptr(), 3 * 48) : undefined;
      const landmarks = streetPose ? undefined : h.landmark_positions();
      let expr: ExprCarry | undefined;
      if (m.expr && !streetPose) {
        const t1 = performance.now();
        const a = JSON.parse(h.expressions()) as { entries: number; most: number; scale: number; eyes: number[]; blinkGain: [number, number];
          sealTable: { rows: number; cols: number; stepDeg: [number, number]; stride: number } };
        if (a.sealTable.stride !== 3) throw new Error(`expressions: the seal's stride is ${a.sealTable.stride}; the stage reads 3`);
        expr = { offsets: f32(h.expr_offsets_ptr(), 2 * n), entries: f32(h.expr_entries_ptr(), h.expr_entry_floats()), eyeFlags: h.eye_flags(), eyes: a.eyes,
          seal: f32(h.expr_seal_ptr(), 3 * n), sealTable: f32(h.expr_seal_table_ptr(), h.expr_seal_table_len()),
          sealDims: { rows: a.sealTable.rows, cols: a.sealTable.cols, stepDeg: a.sealTable.stepDeg }, blinkGain: a.blinkGain,
          scale: a.scale, most: a.most, ms: performance.now() - t1 };
        // the normals and tangents as the seal leaves the lids at rest (the margin set on the eyeball): the stage
        // seals the positions itself, and its lists change the normals from these
        h.pose_expression(new Float32Array(0));
        normal = f32(h.normal_ptr(), 3 * n);
        tangent = f32(h.tangent_ptr(), 4 * n);
        // (the carry read out, let go: 13 MB a person the worker never reads again, so its next person's carry is
        // made in the same memory; a wasm memory never shrinks, and kept it grew the worker by that a person)
        h.drop_carry();
      }
      let levels: LevelBake[] | undefined, levelsMs: number | undefined;
      if (m.levels && h.level_count()) {
        const t1 = performance.now();
        h.bake_levels(false);
        levels = [];
        for (let l = 0; l < h.level_count(); l++) {
          const k = h.level_vertex_count(l), tp = h.level_tangent_ptr(l);
          levels.push({ position: f32(h.level_position_ptr(l), 3 * k), normal: f32(h.level_normal_ptr(l), 3 * k), tangent: P.levelUv[l] && tp ? f32(tp, 4 * k) : null });
        }
        levelsMs = performance.now() - t1;
      }
      const bake = { hash, position, normal, tangent, measures, street, landmarks, expr, levels, levelsMs, ms: performance.now() - t0 };
      const lb = (levels ?? []).flatMap((l) => [l.position.buffer, l.normal.buffer, ...(l.tangent ? [l.tangent.buffer] : [])]);
      post({ id: m.id, type: 'bake', report, bake }, [position.buffer, normal.buffer, tangent.buffer, measures.buffer, ...(street ? [street.buffer] : []), ...(landmarks ? [landmarks.buffer] : []), ...(expr ? [expr.offsets.buffer, expr.entries.buffer, expr.eyeFlags.buffer, expr.seal.buffer, expr.sealTable.buffer] : []), ...lb]);
      break;
    }
    case 'affected': {
      const n = h.affected(m.param);
      if (n < 0) throw new Error(`affected: no parameter ${m.param}`);
      const affected = {
        ids: u32(h.affected_ids_ptr(), n), weights: f32(h.affected_weights_ptr(), n), rates: f32(h.affected_rates_ptr(), n),
        scale: h.affected_scale(), scaleRate: h.affected_scale_rate(),
      };
      post({ id: m.id, type: 'affected', report, affected }, [affected.ids.buffer, affected.weights.buffer, affected.rates.buffer]);
      break;
    }
    case 'solve':
      post({ id: m.id, type: 'solve', report, solve: JSON.parse(h.solve()) });
      break;
    case 'encode': {
      const bytes = h.encode();
      post({ id: m.id, type: 'encode', report, bytes }, [bytes.buffer]);
      break;
    }
    case 'canonical':
      post({ id: m.id, type: 'canonical', report, dna: h.dna() });
      break;
    case 'live': {
      const hash = h.live(m.param, m.up, m.down) >>> 0;
      const n = h.vertex_count();
      const live = { hash, position: f32(h.position_ptr(), 3 * n), normal: f32(h.normal_ptr(), 3 * n), slopes: f32(h.live_ptr(), 12 * n), ms: performance.now() - t0 };
      post({ id: m.id, type: 'live', report, live }, [live.position.buffer, live.normal.buffer, live.slopes.buffer]);
      break;
    }
    case 'rig': {
      prepare(s, h, m.dna, true);
      const joints = f32(h.joints_ptr(), 3 * h.joint_count()), toes = new Float32Array(6);
      P.toeHeads.forEach((hs, k) => { for (const j of hs) for (let c = 0; c < 3; c++) toes[3 * k + c] += joints[3 * j + c] / hs.length; });
      const rig = { hash: s.rigHash, street: f32(h.street_ptr(), 3 * 48), fromRest: h.street_from_rest(), bones: P.fullBones, toes, ms: performance.now() - t0 };
      post({ id: m.id, type: 'rig', report, rig }, [rig.street.buffer, rig.fromRest.buffer, rig.toes.buffer]);
      break;
    }
    case 'farFit': {
      // (the shared far body, farbody.rs: the person's street rest and each variant's at the far level's vertices, the
      // variants' made once a worker; the slot's own DNA set again after, its rig made again at its next pose)
      const far = P.far;
      if (!far) throw new Error('farFit: the pack has no far level');
      const gather = (): Float32Array => {
        const all = new Float32Array(memory!.buffer, h.position_ptr(), 3 * h.vertex_count()), r = far.render, o = new Float32Array(3 * r.length);
        for (let i = 0; i < r.length; i++) { const v = 3 * r[i]; o[3 * i] = all[v]; o[3 * i + 1] = all[v + 1]; o[3 * i + 2] = all[v + 2]; }
        return o;
      };
      prepare(s, h, m.dna, true);
      const own = gather(), fits = new Float32Array(4 * m.variants.length);
      let best = -1;
      for (let k = 0; k < m.variants.length; k++) {
        const text = m.variants[k];
        let rest = farRests.get(text);
        if (!rest) {
          const vr = setDna(s, h, text);
          if (!vr.ok) { fits.set([1, Infinity, Infinity, Infinity], 4 * k); continue; }
          prepare(s, h, text, true);
          rest = gather();
          farRests.set(text, rest);
        }
        fits.set(farFitOf(own, rest), 4 * k);
        if (best < 0 || fits[4 * k + 2] < fits[4 * best + 2]) best = k;
      }
      if (s.lastText !== m.dna) { setDna(s, h, m.dna); s.prepared = null; }
      const position = best >= 0 ? farRests.get(m.variants[best])!.slice() : null;
      const normal = position ? new Float32Array(farNormalsOf(position, far.index)) : null;
      const ownNormal = new Float32Array(farNormalsOf(own, far.index));
      post({ id: m.id, type: 'farFit', report, best, fits, position, normal, own, ownNormal, ms: performance.now() - t0 },
        [fits.buffer, own.buffer, ownNormal.buffer, ...(position ? [position.buffer] : []), ...(normal ? [normal.buffer] : [])]);
      break;
    }
    case 'streetRest': {
      // (made again: a bake of the body's rest since the last made it would have left its own there)
      prepare(s, h, m.dna, true);
      const n = h.vertex_count(), position = f32(h.position_ptr(), 3 * n), normal = f32(h.normal_ptr(), 3 * n);
      post({ id: m.id, type: 'streetRest', report, position, normal, ms: performance.now() - t0 }, [position.buffer, normal.buffer]);
      break;
    }
    case 'bones': {
      // (the full rig's bones alone: the body skinned on the GPU, gpuSkin.ts FullPalette)
      prepare(s, h, m.dna);
      if (m.extra?.length) { h.pose_extra(m.extra); s.extraOn = true; }
      else if (s.extraOn) { h.pose_extra(new Float32Array(0)); s.extraOn = false; }
      h.pose_bones(m.street);
      const bones = f32(h.pose_bones_ptr(), 12 * P.fullBones.length), hairHead = h.pose_hair_head();
      post({ id: m.id, type: 'bones', report, bones, hairHead, ms: performance.now() - t0 }, [bones.buffer, hairHead.buffer]);
      break;
    }
    case 'restPress': {
      // (the shoes' press at their still pose, as a pose's (finish.ts, finish.rs), on a finisher of its own made for it
      // and freed (a crowd's set-ups left as they are); the moves taken back to the rest the GPU skins)
      prepare(s, h, m.dna);
      if (m.extra?.length) { h.pose_extra(m.extra); s.extraOn = true; }
      else if (s.extraOn) { h.pose_extra(new Float32Array(0)); s.extraOn = false; }
      h.pose(m.street, SKINS.indexOf('full'));
      const n = h.vertex_count(), nb = 12 * P.fullBones.length;
      const before = f32(h.posed_position_ptr(), 3 * n), after = before.slice(), normal = f32(h.posed_normal_ptr(), 3 * n), bones = f32(h.pose_bones_ptr(), nb);
      const fr = s.finisher instanceof PoseFinisher ? new PoseFinisher() : new PoseFinisherWasm({ PoseFinish }, () => memory!);
      fr.set(m.shoes, 0, null, -1);
      const fin = fr.finish(after, normal, m.street, bones);
      if (fr instanceof PoseFinisherWasm) fr.dispose();
      // (kept as the vertices moved and their moves: the page holds them while the person is near)
      const all = h.unskin_moves(before, after), hide = fin.shoeHide;
      let k = 0;
      for (let v = 0; v < n; v++) if (all[3 * v] || all[3 * v + 1] || all[3 * v + 2]) k++;
      const moved = new Uint32Array(k), moves = new Float32Array(3 * k);
      k = 0;
      for (let v = 0; v < n; v++) if (all[3 * v] || all[3 * v + 1] || all[3 * v + 2]) { moved[k] = v; moves.set(all.subarray(3 * v, 3 * v + 3), 3 * k); k++; }
      post({ id: m.id, type: 'restPress', report, moved, moves, hide, ms: performance.now() - t0 }, [moved.buffer, moves.buffer, ...(hide ? [hide.buffer] : [])]);
      break;
    }
    case 'pose': {
      const prepareMs = prepare(s, h, m.dna);
      if (m.extra?.length) { h.pose_extra(m.extra); s.extraOn = true; }
      else if (s.extraOn) { h.pose_extra(new Float32Array(0)); s.extraOn = false; }
      const hash = h.pose(m.street, SKINS.indexOf(m.skin ?? 'corrected')) >>> 0;
      const n = h.vertex_count(), nb = 12 * P.fullBones.length, fr = s.finisher;
      // (the shoes' press, the layer's shape and the bounds, when a crowd's person asked: in Rust, read where the Human
      // left the pose in the same memory, only the pressed skin copied out; finish.ts given copies, for the A/B)
      const rs = fr.asked && fr instanceof PoseFinisherWasm ? fr.finishFrom(n, h.posed_position_ptr(), h.posed_normal_ptr(), h.pose_bones_ptr(), nb, m.street) : null;
      const posed: Posed = { hash, position: rs ? rs.position : f32(h.posed_position_ptr(), 3 * n), normal: f32(h.posed_normal_ptr(), 3 * n), bones: f32(h.pose_bones_ptr(), nb), ms: 0, prepareMs };
      // (the hair's own map where the full rig skins the scalp: its head, not the street's)
      if ((m.skin ?? 'corrected') !== 'street') posed.hairHead = h.pose_hair_head();
      const fin = rs ? (posed.finished = rs.finished) : fr.asked ? (posed.finished = fr.finish(posed.position, posed.normal, m.street, posed.bones)) : null;
      posed.ms = performance.now() - t0;
      const sh = fin?.shape, more = sh ? [sh.pos.buffer, sh.nrm.buffer, ...(sh.outPos ? [sh.outPos.buffer, sh.outNrm!.buffer] : [])] : [];
      post({ id: m.id, type: 'pose', report, posed }, [posed.position.buffer, posed.normal.buffer, posed.bones.buffer, ...(posed.hairHead ? [posed.hairHead.buffer] : []), ...more, ...(fin?.shoeHide ? [fin.shoeHide.buffer] : [])]);
      break;
    }
  }
}

/** the DNA's street bake and full rig, made unless they are this DNA's already (again: made anew); how long. The rig
 *  alone: its correctives are made by the first corrected pose (lazyKeys.ts; `?lazykeys=0`: here, as before) */
function prepare(s: Slot, h: Human, dna: DnaInput, again = false): number | undefined {
  const key = typeof dna === 'string' ? dna : null;
  if (!again && key !== null && key === s.prepared) return undefined;
  const t1 = performance.now();
  s.rigHash = h.bake_street() >>> 0;
  if (lazyKeysOn()) h.prepare_rig();
  else h.prepare_pose();
  s.prepared = key;
  s.extraOn = false;
  return performance.now() - t1;
}

// (each person's requests in its own lane, the making of someone ahead of the poses: slotQueue.ts)
const ask = slotQueue<HumanRequest & { slot?: number }>(handle, (m, e) => {
  post({ id: m.id, type: 'error', message: e instanceof Error ? e.message : String(e) });
}, new Set(['pose', 'bones']));
self.onmessage = (ev: MessageEvent<HumanRequest>) => ask(ev.data);
