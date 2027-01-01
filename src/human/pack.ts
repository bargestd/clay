// The pack loader: the files a Human is made from (wasm/accra-human/src/api.rs, Human::new), fetched from the pack's
// folder (public/data/v1/npc/human/, made by tools/human: import_makehuman.py, calibrate_age.py, measures.py, rig.py,
// face.py, expressions.py, levels.mjs, then render_order.mjs: base.bin's render order). The target bundles are read in
// the manifest's order and laid end to end, with their offsets: one buffer into wasm.

import type { HairBudget } from './levelSpec';

export interface PackFiles {
  manifest: string;
  calibration: string;
  measures: string;
  base: Uint8Array;
  /** every bundle, end to end */
  bundles: Uint8Array;
  /** one more than the bundles: each start, then the end */
  offsets: Uint32Array;
  /** the rig (tools/human/rig.py): rig.json, the joints' deltas, the skin weights */
  rig: { json: string; joints: Uint8Array; weights: Uint8Array };
  /** the face (tools/human/face.py, ADR-0009): face.json, the parts, the slots' moves */
  face: { json: string; parts: Uint8Array; slots: Uint8Array };
  /** the expressions (tools/human/expressions.py, ADR-0010): expressions.json, the shapes */
  expressions: { json: string; shapes: Uint8Array };
  /** the street's levels (tools/human/levels.mjs, ADR-0014): levels.bin; null in a pack made without them */
  levels: Uint8Array | null;
  /** the hair's budgets beside them (levels.json `hair`); null: the code's own (hair/lod.ts) */
  hairMost: HairBudget | null;
}

interface Manifest {
  base: { file: string };
  bundles: { file: string; bytes: number }[];
}

export async function fetchPack(url: string): Promise<PackFiles> {
  const folder = new URL(url, (globalThis as { location?: { href: string } }).location?.href);
  const get = async (file: string): Promise<Response> => {
    const at = new URL(file, folder);
    // (a file too large for what the browser keeps in memory, asked for by several workers at once, fails as it is put there: asked again past it)
    const r = await fetch(at).then(async (x) => (x.ok ? new Response(await x.arrayBuffer(), x) : x)).catch(() => fetch(at, { cache: 'no-store' }));
    if (!r.ok) throw new Error(`the pack: ${at.href}: ${r.status}`);
    return r;
  };
  const manifest = await (await get('human.json')).text();
  const m = JSON.parse(manifest) as Manifest;
  const bytes = (f: string) => get(f).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b));
  const optional = (f: string) => fetch(new URL(f, folder)).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null), () => null);
  const [calibration, measures, base, parts, rigJson, joints, weights, faceJson, faceParts, faceSlots, exprJson, exprShapes, levels, levelsJson] = await Promise.all([
    get('calibration.json').then((r) => r.text()),
    get('measures.json').then((r) => r.text()),
    get(m.base.file).then((r) => r.arrayBuffer()),
    Promise.all(m.bundles.map((b) => get(b.file).then((r) => r.arrayBuffer()))),
    get('rig.json').then((r) => r.text()),
    bytes('rig-joints.htgt'),
    bytes('rig-weights.bin'),
    get('face.json').then((r) => r.text()),
    bytes('face-parts.bin'),
    bytes('face-parts.htgt'),
    get('expressions.json').then((r) => r.text()),
    bytes('expressions.htgt'),
    optional('levels.bin'),
    optional('levels.json'),
  ]);
  const offsets = new Uint32Array(parts.length + 1);
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].byteLength !== m.bundles[i].bytes) throw new Error(`the pack: ${m.bundles[i].file} is ${parts[i].byteLength} bytes, the manifest says ${m.bundles[i].bytes}`);
    offsets[i + 1] = offsets[i] + parts[i].byteLength;
  }
  const bundles = new Uint8Array(offsets[parts.length]);
  for (let i = 0; i < parts.length; i++) bundles.set(new Uint8Array(parts[i]), offsets[i]);
  return { manifest, calibration, measures, base: new Uint8Array(base), bundles, offsets, rig: { json: rigJson, joints, weights }, face: { json: faceJson, parts: faceParts, slots: faceSlots }, expressions: { json: exprJson, shapes: exprShapes }, levels,
    hairMost: levelsJson ? (JSON.parse(new TextDecoder().decode(levelsJson)) as { hair?: HairBudget }).hair ?? null : null };
}
