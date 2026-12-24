// The wardrobe worker (Phase I's editor, Phase J1's runtime; ADR-0025): one wasm instance with its own Human, the
// body and the rig, a Fitter over them (fitter.ts), and the garments read from the library as they are asked for.
// Requests run one at a time, in the order sent (protocol.ts). The fitted arrays are transferred; the worker keeps
// nothing of them but the last fit, for posing.
// Adam's pool (src/human/pool.ts, 13 Dec 2026): one worker holds many people's fits, each a `slot` (0 when a request
// names none: the window's). The pack, the cage, the contract and the rig are read once a worker (its first 'load');
// each slot's two Humans and its body are forks of the worker's (Human::fork, WardrobeBody::fork: nothing read or
// built again), the garments' levels one cache for all.
import { slotQueue } from '../../slotQueue';
import init, * as js from '../../../wasm/human/accra_human.js';
import { followSimd, HUMAN_WASM_URL } from '../../simdPick';
import { fetchPack } from '../../pack';
import { readContractBin, type ContractJson } from '../../contract';
import { readLod } from '../format/lod';
import type { GarmentLevel, GarmentManifest } from '../format/types';
import { B } from '../../../npc/pose';
import { Fitter, ReadyStore, newLevels, type GarmentData } from './fitter';
import { wrinkleField, wrinkleRest, type WrinkleRest } from '../look/wrinkleField';
import type { PosedGarment, WardrobeReply, WardrobeRequest } from './protocol';

/** the garment levels by number (HGLD's `level`, GarmentLevel) */
const GARMENT_LEVELS: GarmentLevel[] = ['editor', 'close', 'near', 'middle', 'far'];
/** the wasm started once: from the module the kit compiled and sent with 'load' (one compile for every pooled worker,
 *  Adam 13 Dec 2026), or fetched and compiled here when none comes (the SIMD build or the scalar one, simdPick.ts); the
 *  page's `?simd` followed once it has started */
let ready: ReturnType<typeof init> | null = null;
const start = (module?: WebAssembly.Module) =>
  (ready ??= followSimd(module ? init({ module_or_path: module }) : init({ module_or_path: HUMAN_WASM_URL }), js.set_simd));
let garmentsUrl = '';
const garments = new Map<string, Promise<GarmentData>>();
/** the street's ?remesh=0: the garments' street levels as they were before Kobina's remesh made them again (each
 *  level's `was`, tools/human/wardrobe/remesh_levels.mjs; Adam at scale, items 3 and 4, 14 Dec 2026), for the A/B */
let remeshOff = false;
/** the manifest as the street asked for it: with ?remesh=0 each level made again read as it was (its own file, counts,
 *  groups and openings), so whatever reads the manifest reads the level drawn */
const levelsAsAsked = (m: GarmentManifest): GarmentManifest => (remeshOff ? { ...m, lods: m.lods.map((l) => (l.was ? { level: l.level, ...l.was } : l)) } : m);
/** the worker's own, read once (the first 'load'): the pack's two Humans, the body, the rig, the contract */
let base: { packUrl: string; h: js.Human; hr: js.Human; W: js.WardrobeBody; R: js.WardrobeRig; contract: ContractJson; n: number; field: Float32Array; iso: number; offset: number } | null = null;
/** a person's fit: its Fitter, and its last fit's garments as fitted (render positions, UVs, index) and their triangles'
 *  rest for the wrinkles, made at the first pose that asks */
interface Slot { fitter: Fitter; fitRest: FitRest[]; own: js.Human[]; W: js.WardrobeBody;
  /** the rests of the fits set aside for switches ('fit' `stage`), by the switch's number: made the slot's at the take */
  stagedRest: Map<number, FitRest[]> }
/** a fitted garment's rest for its wrinkles: wrinkleField.ts's (`rest`, the A/B's) or its Rust port's (`rs`), made at
 *  its first pose asking */
interface FitRest { positions: Float32Array; uvs: Float32Array; index: ArrayLike<number>; rest: WrinkleRest | null; rs: js.WrinkleRest | null }
const freeRests = (sl: Slot) => { for (const f of sl.fitRest) f.rs?.free(); sl.fitRest = []; };
const slots = new Map<number, Slot>();
/** the garments made ready, once for all the worker's people: each slot's Fitter forks them (fitter.ts ReadyStore) */
const store = new ReadyStore();
/** the sums' scratch, the worker's */
let wsum = new Float32Array(0);

/** `?clothes=ts` (the last 'load's): the levels' checks in TypeScript, as the slots' fitting (fitter.ts `ts`) */
let tsMode = false;
/** readLod's checks: in Rust (clothfit.rs), or in TypeScript with `?clothes=ts` */
const lodCheck = () => (tsMode ? undefined : js.wardrobe_lod_check);

const post = (r: WardrobeReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

/** a garment's manifest and a level of it (the editor's, 0), from the library (once a garment and level) */
function garment(id: string, level = 0): Promise<GarmentData> {
  const key = `${id}#${level}`;
  let g = garments.get(key);
  if (!g) {
    g = (async () => {
      const base = new URL(`${id}/`, garmentsUrl);
      const r = await fetch(new URL('garment.json', base));
      if (!r.ok) throw new Error(`${id}: garment.json: HTTP ${r.status}`);
      const manifest = levelsAsAsked((await r.json()) as GarmentManifest);
      const l = manifest.lods.find((x) => x.level === GARMENT_LEVELS[level]);
      if (!l) throw new Error(`${id}: no level ${level}`);
      const lr = await fetch(new URL(l.file, base));
      if (!lr.ok) throw new Error(`${id}: ${l.file}: HTTP ${lr.status}`);
      const lod = readLod(await lr.arrayBuffer(), lodCheck());
      // (placed glasses at another level: the editor level's anchors, where each level is placed from; fitter.ts)
      if (level && manifest.eyewear) {
        const e = manifest.eyewear, P = (await garment(id, 0)).lod.positions;
        const anchors = new Float32Array(15);
        [e.bridgeAnchor, e.hingeL, e.hingeR, e.templeTipL, e.templeTipR].forEach((r, k) => anchors.set(P.subarray(3 * r, 3 * r + 3), 3 * k));
        return { manifest, lod, level, anchors };
      }
      return { manifest, lod, level };
    })();
    g.catch(() => garments.delete(key));
    garments.set(key, g);
  }
  return g;
}

async function handle(m: WardrobeRequest & { slot?: number; module?: WebAssembly.Module }): Promise<void> {
  await start(m.module);
  const t0 = performance.now();
  const id = m.slot ?? 0;
  if (m.type === 'drop') {
    const sl = slots.get(id);
    if (sl) { freeRests(sl); sl.fitter.dispose(); for (const x of sl.own) x.free(); sl.W.free(); slots.delete(id); }
    post({ id: m.id, type: 'drop' });
    return;
  }
  if (m.type === 'load') {
    tsMode = !!m.ts;
    // (the stack's fit over the coarse levels, this worker's fits from now: both on unless the street asked otherwise;
    // Adam at scale, item 8b, 14 Dec 2026)
    js.wardrobe_set_clearance(m.clearance ?? 3);
    // (a hang's hold off the legs at the editor and close levels, this worker's reposes and poses from now: on unless
    // the street asked otherwise; 14 Dec 2026)
    js.wardrobe_set_leg_hold(m.legHold === false ? 0 : 1);
    // (a hang's folds untangled after its skinning at the same levels: on unless the street asked otherwise)
    js.wardrobe_set_untangle(m.untangle === false ? 0 : 1);
    // (then a hang's inner face carried by its outer face at the same levels: on unless the street asked otherwise)
    js.wardrobe_set_shell(m.shell === false ? 0 : 1);
    remeshOff = m.remesh === false;
    if (!base || base.packUrl !== m.packUrl) {
      const p = await fetchPack(m.packUrl);
      const folder = new URL(m.packUrl, self.location.href);
      const bytes = async (f: string) => { const r = await fetch(new URL(f, folder)); if (!r.ok) throw new Error(`the pack: ${f}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
      const [cage, contract, contractBin] = await Promise.all([bytes('cage.bin'), fetch(new URL('contract.json', folder)).then((r) => r.json() as Promise<ContractJson>), bytes('contract.bin')]);
      const { baseLayer: field } = readContractBin(contractBin.buffer as ArrayBuffer, contract);
      // two Humans: the character's with the face loaded, as the editor's is (the face's presets and sculpt shape the
      // neck and the shoulders), and the references' without it, as the pack baked them (fitter.ts). One pack between
      // them: the character's is a fork of the references' that loads its own face (fork_for_face; 13 Dec 2026, two
      // whole packs were 58 MB of each clothes worker's 224)
      const hr = new js.Human(p.manifest, p.calibration, p.measures, p.base, p.bundles, p.offsets);
      hr.load_rig(p.rig.json, p.rig.joints, p.rig.weights);
      const h = hr.fork_for_face();
      h.load_face(p.face.json, p.face.parts, p.face.slots);
      // (the street's levels: a garment's hide is made over them, fitter.ts hideOf)
      if (p.levels) h.load_levels(p.levels);
      const W = new js.WardrobeBody(p.base, cage);
      const R = new js.WardrobeRig(p.rig.json, p.rig.weights);
      // (the base's vertices: the most a base triangle names, plus one; clothfit.rs wardrobe_body_vertices)
      let n = 0;
      if (tsMode) for (const v of W.triangles()) { if (v >= n) n = v + 1; }
      else n = js.wardrobe_body_vertices(W);
      base = { packUrl: m.packUrl, h, hr, W, R, contract, n, field, iso: contract.baseLayer.iso, offset: contract.baseLayer.offset };
    }
    const b = base;
    const old = slots.get(id);
    if (old) { freeRests(old); old.fitter.dispose(); for (const x of old.own) x.free(); old.W.free(); }
    const h = b.h.fork(), hr = b.hr.fork(), W = b.W.fork();
    const fitter = new Fitter(js, h, W, b.R, b.contract, b.n, B.head, hr, { field: b.field, iso: b.iso, offset: b.offset }, store, tsMode);
    slots.set(id, { fitter, fitRest: [], own: [h, hr], W, stagedRest: new Map() });
    garmentsUrl = new URL(m.garmentsUrl, self.location.href).href;
    post({ id: m.id, type: 'load', ms: performance.now() - t0 });
    return;
  }
  const sl = slots.get(id);
  if (!sl) throw new Error('the wardrobe is not loaded');
  const fitter = sl.fitter;
  if (m.type === 'levels') {
    base!.h.load_levels(m.bytes);
    sl.own[0].load_levels(m.bytes);
    newLevels();
    post({ id: m.id, type: 'levels', ms: performance.now() - t0 });
    return;
  }
  if (m.type === 'fit') {
    const data = await Promise.all(m.items.map((it) => garment(it.id, m.level ?? 0)));
    // (a switch's fit: the one posed held through it, and it set aside for the switch's first pose, Fitter.stage)
    const stage = m.stage;
    if (stage !== undefined) fitter.hold();
    let r: ReturnType<typeof fitter.fit>;
    try {
      r = fitter.fit(m.dna, m.items.map((it, i) => ({ garment: data[i], slot: it.slot, tucked: it.tucked, rings: it.rings, drape: it.drape })), { measure: m.measure ?? true, quickHide: m.quickHide ?? false });
    } catch (e) { if (stage !== undefined) fitter.restore(); throw e; }
    const t: Transferable[] = [r.hidden.buffer];
    // (the strain and the distance are the cache's (J1): sent as copies, as the level's own arrays are, the index, the
    // uvs, the rigid groups and the tuck; the positions and normals are this fit's own, transferred)
    const garmentsOut = r.garments.map((g) => ({ ...g, strain: g.strain.slice(), distance: g.distance.slice() }));
    // (kept for the wrinkles: the positions are sent)
    const rests: FitRest[] = r.garments.map((g) => ({ positions: g.positions.slice(), uvs: g.uvs, index: g.index, rest: null, rs: null }));
    for (const g of garmentsOut) t.push(g.positions.buffer, g.normals.buffer, g.strain.buffer, g.distance.buffer);
    // (the hat's inside for the hair: one that can't be had leaves the hair as grown, not the fit unanswered; K4)
    let hat: ReturnType<typeof fitter.hatVolume> = null;
    try { hat = fitter.hatVolume(); } catch (e) { r.issues.push(`the hat's inside for the hair: ${e instanceof Error ? e.message : String(e)}`); }
    if (stage === undefined) { freeRests(sl); sl.fitRest = rests; }
    else {
      fitter.stage(stage);
      // (as the fitter keeps them: the newest two; a rest set aside is never posed before its take, so has no Rust rest)
      sl.stagedRest.set(stage, rests);
      for (const k of sl.stagedRest.keys()) { if (sl.stagedRest.size <= 2) break; sl.stagedRest.delete(k); }
    }
    post({ id: m.id, type: 'fit', garments: garmentsOut, hidden: r.hidden, issues: r.issues, ms: r.ms, fitted: r.fitted, reused: r.reused, hat }, t);
    return;
  }
  if (m.type === 'warm') {
    // (each level as a fit would make it, kept by the fitter's cache; a level that cannot be is left to its own fit)
    // (the fit posed now held through them: a warm may come after a switch's fit; `keep`, the levels whose garments
    // stay made ready, the rest let go: Adam at scale, 13 Dec 2026)
    const issues: string[] = [];
    fitter.hold();
    try {
      for (const level of m.levels) {
        try {
          const data = await Promise.all(m.items.map((it) => garment(it.id, level)));
          fitter.fit(m.dna, m.items.map((it, i) => ({ garment: data[i], slot: it.slot, tucked: it.tucked, rings: it.rings, drape: it.drape })), { measure: m.measure ?? true });
        } catch (e) { issues.push(`level ${level}: ${e instanceof Error ? e.message : String(e)}`); }
      }
    } finally { fitter.restore(); }
    if (m.keep) fitter.keepLevels(m.keep);
    post({ id: m.id, type: 'warm', ms: performance.now() - t0, issues });
    return;
  }
  if (m.type === 'put') {
    for (const id of m.drop ?? []) for (const k of [...garments.keys()]) if (k.startsWith(`${id}#`)) garments.delete(k);
    const lod = readLod(m.lod.buffer.slice(m.lod.byteOffset, m.lod.byteOffset + m.lod.byteLength) as ArrayBuffer, lodCheck());
    garments.set(`${m.garment}#0`, Promise.resolve({ manifest: m.manifest, lod, level: 0 }));
    post({ id: m.id, type: 'put', ms: performance.now() - t0 });
    return;
  }
  if (m.type === 'stance') {
    post({ id: m.id, type: 'stance', stance: fitter.stance(), ms: performance.now() - t0 });
    return;
  }
  if (m.type === 'skinned') {
    const g = fitter.skinned(m.level);
    const t: Transferable[] = g.flatMap((x) => [x.position.buffer, x.normal.buffer, x.skinIndex.buffer, x.skinWeight.buffer, ...x.morphs.flatMap((k) => [k.index.buffer, k.delta.buffer])]);
    post({ id: m.id, type: 'skinned', garments: g, ms: performance.now() - t0 }, t);
    return;
  }
  if (m.type === 'pose') {
    // (a switch's first pose: its fit set aside made the one posed, with its rests for the wrinkles)
    if (m.take !== undefined) {
      if (!fitter.take(m.take)) throw new Error(`the switch's fit ${m.take} is not here (a newer one set aside in its place)`);
      const rests = sl.stagedRest.get(m.take);
      if (rests) {
        freeRests(sl);
        sl.fitRest = rests;
        for (const k of [...sl.stagedRest.keys()]) { sl.stagedRest.delete(k); if (k === m.take) break; }
      }
    }
    const g: PosedGarment[] = fitter.pose(m.street, m.skin, m.extra, m.ts);
    const t: Transferable[] = g.flatMap((x) => [x.positions.buffer, x.normals.buffer]);
    if (m.wrinkles) g.forEach((x, i) => {
      const f = sl.fitRest[i];
      if (!m.wrinkles![i] || !f || f.positions.length !== x.positions.length) return;
      // (in Rust from the pose it made, clothrender.rs; in TypeScript for the A/B, or a pose made there: glasses)
      const rs = m.ts ? null : fitter.wrinkle(i, (f.rs ??= new js.WrinkleRest(f.positions, f.uvs, Uint32Array.from(f.index))));
      if (rs) { x.wrinkle = rs; x.wrinkleUvScale = f.rs!.uv_scale(); t.push(x.wrinkle.buffer); return; }
      f.rest ??= wrinkleRest(f.positions, f.uvs, f.index);
      const nv = x.positions.length / 3;
      if (wsum.length < nv) wsum = new Float32Array(nv);
      x.wrinkle = new Float32Array(3 * nv);
      wrinkleField(f.rest, x.positions, f.index, x.wrinkle, wsum.subarray(0, nv));
      x.wrinkleUvScale = f.rest.uvScale;
      t.push(x.wrinkle.buffer);
    });
    post({ id: m.id, type: 'pose', garments: g, ms: performance.now() - t0 }, t);
  }
}

// (each person's requests in its own lane, the making of someone ahead of the poses: slotQueue.ts)
const ask = slotQueue<WardrobeRequest & { slot?: number }>(handle, (m, e) => post({ id: m.id, type: 'error', message: e instanceof Error ? e.message : String(e) }), new Set(['pose']));
self.onmessage = (ev: MessageEvent<WardrobeRequest>) => ask(ev.data);
