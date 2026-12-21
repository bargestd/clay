// The editor's plant edits both ways, compared byte for byte: the TypeScript (tools/veg/editPlantsTs.ts, the reference)
// and the Rust the generation workers run (wasm/accra-veg edits.rs), over real chunks with edits of every kind made at
// random; then both timed.  node tools/veg/editcheck.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import init from '../../src/wasm/veg/accra_veg.js';
import { Container } from '../../src/data/container';
import { buildVegChunkRs, decodeVeg, type VegChunk } from '../../src/gen/vegetation';
import { applyPlantEdits, editPlants as editPlantsRs, LEAF_BED, roadSurfaces, type BlockPlants } from '../../src/gen/worldEditsPlants';
import { decodePack, type DecodedPack } from '../../src/data/pack';
import { plantsKit } from '../../src/veg/dealTables';
import { editPlants, setEdits } from './editPlantsTs';

const ground = { heightAt: (x: number, y: number) => Math.sin(x * 0.0137) * 3 + Math.cos(y * 0.0219) * 2 + x * 1e-4 };
let seed = 12345;
const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), I = (n: number) => Math.floor(R() * n), opt = <T,>(v: T): T | undefined => (R() < 0.5 ? v : undefined);
const same = (a: VegChunk | null, b: VegChunk | null): string | null => {
  if (!a || !b) return a === b ? null : 'one is empty';
  if (a.n !== b.n) return `n ${a.n} / ${b.n}`;
  for (const k of ['inst', 'prm', 'cells'] as const) { const p = new Uint8Array(a[k].buffer, a[k].byteOffset, a[k].byteLength), q = new Uint8Array(b[k].buffer, b[k].byteOffset, b[k].byteLength); if (p.length !== q.length) return `${k} length`; for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return `${k} byte ${i}`; }
  return null;
};
function edits(v: VegChunk | null, c: [number, number], leaves: boolean): BlockPlants {
  const step = 500 / 4096, L = () => (leaves && R() < 0.6 ? { ground: R(), fall: R() * 60, leaf: opt(I(8)) } : undefined);
  const removed = v ? Array.from({ length: I(Math.min(60, v.n)) }, () => { const o = I(v.n) * 4; return `${Math.round((v.inst[o] + 250) / step - 0.5)},${Math.round((-v.inst[o + 2] + 250) / step - 0.5)}`; }) : [];
  const added = Array.from({ length: I(80) }, (_, i) => ({ id: R() < 0.5 ? `${I(4096)},${I(4096)}` : `p${i}`, x: c[0] + (R() - 0.5) * 504, y: c[1] + (R() - 0.5) * 504, sp: I(8), k: I(32), w: opt(I(8)), h: opt(I(4)), tone: opt(I(8)), bend: opt(I(18) - 1), yaw: opt(R() * 720 - 360), kind: opt(I(32)), leaves: L() }));
  const areas = Array.from({ length: I(3) }, (_, i) => { const m = new Uint8Array(1250); for (let j = 0; j < 1250; j++) m[j] = I(256) | I(256); return { id: `a${i}`, mask: btoa(String.fromCharCode(...m)), mix: Array.from({ length: 1 + I(8) }, () => Math.max(0, R() - 0.3)), density: 10 + R() * 900, k: [I(32), I(32)] as [number, number], seed: I(2 ** 31), clear: R() < 0.3, leaves: L() }; });
  return { removed, added, areas };
}
export async function run(root: string): Promise<void> {
  await init({ module_or_path: readFileSync(`${root}src/wasm/veg/accra_veg_bg.wasm`) });
  const kit = await plantsKit();
  const man = JSON.parse(readFileSync(`${root}public/data/v1/manifest.json`, 'utf8')) as { frame: { detail: number[] } }, [dx, dy] = man.frame.detail;
  const dir = `${root}public/data/v1/veg/`, files = readdirSync(dir).filter((f) => f.endsWith('.bin')).filter((_, i) => i % 12 === 0);
  let n = 0, bad = 0, plants = 0, beds = 0, tTs = 0, tRs = 0;
  for (const f of files) {
    const b = gunzipSync(readFileSync(dir + f)), pack = decodeVeg(new Container(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), b.length);
    for (const key of pack.chunks.keys()) for (const density of [1, 0.5]) {
      const c: [number, number] = [dx + ((key >> 12) + 0.5) * 500, dy + ((key & 4095) + 0.5) * 500], v = buildVegChunkRs(kit, pack, key, c, 500, ground, density), e = edits(v, c, true);
      setEdits(e as never);
      const t0 = performance.now(), a = editPlants(v, key, c, 500, ground, density), t1 = performance.now(), r = applyPlantEdits(kit, v, e, key, c, 500, ground, density), t2 = performance.now(), why = same(a, r);
      tTs += t1 - t0; tRs += t2 - t1; n++; plants += a?.n ?? 0;
      if (why) { if (bad++ < 5) console.log(`chunk ${key} density ${density}: ${why}`); }
      if (r?.beds) for (let i = 0; i < r.beds.length; i += LEAF_BED) { const q = r.beds.subarray(i, i + LEAF_BED), o = q[15] * 4; beds++; if (q[0] !== r.inst[o] || q[2] !== r.inst[o + 1] || q[1] !== r.inst[o + 2] || !(q[3] > 0.05 && q[3] < 60 && q[5] > q[4] && q[5] < 120)) { if (bad++ < 5) console.log('bed', [...q]); } }
    }
  }
  // the road-side trees' default leaves (Quality.leafTrees) on the chunks as the pack has them, no edits: how many beds a
  // chunk, how long the pass (the road surfaces filled and the trees tested), every bed under a tree that stands there
  { let dn = 0, dmax = 0, dt = 0, dbad = 0, dc = 0, trees = 0;
    const rpacks = new Map<string, DecodedPack | null>(), rpack = (ci: number, cj: number): DecodedPack | null => {
      const f = `${root}public/data/v1/packs/r_${ci >> 2}_${cj >> 2}.bin`;
      if (!rpacks.has(f)) { let p: DecodedPack | null = null; try { let b = readFileSync(f); if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b); p = decodePack(new Container(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), b.length); } catch { p = null; } rpacks.set(f, p); }
      return rpacks.get(f) ?? null;
    };
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.bin'))) {
      const b = gunzipSync(readFileSync(dir + f)), pack = decodeVeg(new Container(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), b.length);
      for (const key of pack.chunks.keys()) {
        const c: [number, number] = [dx + ((key >> 12) + 0.5) * 500, dy + ((key & 4095) + 0.5) * 500], v = buildVegChunkRs(kit, pack, key, c, 500, ground, 1);
        const ci = key >> 12, cj = key & 4095, rp = rpack(ci, cj), sl = rp?.roads ? rp.chunks.find((x) => x.ci === ci && x.cj === cj) : null;
        const roads = rp?.roads && sl ? roadSurfaces(rp.roads, sl.surf.first, sl.surf.count, rp.quant) : null;
        if (v) for (let i = 0; i < v.n; i++) { const sp = v.prm[i * 4 + 1] & 7; if (sp < 5) trees++; }
        const t0 = performance.now(), r = editPlantsRs(kit, v, key, c, 500, ground, 1, roads); dt += performance.now() - t0; dc++;
        const k = r?.beds ? r.beds.length / LEAF_BED : 0; dn += k; dmax = Math.max(dmax, k);
        if (r?.beds) for (let i = 0; i < r.beds.length; i += LEAF_BED) { const q = r.beds.subarray(i, i + LEAF_BED), o = q[15] * 4, sp = r.prm[o + 1] & 7; if (q[0] !== r.inst[o] || q[1] !== r.inst[o + 2] || sp >= 5 || !(q[3] > 0.05 && q[3] < 60)) dbad++; }
      }
    }
    console.log(`default leaves: ${dc} chunks, ${dn} road-side trees of ${trees} (most ${dmax} a chunk), ${dbad} wrong; ${(dt / dc).toFixed(3)} ms a chunk with the copy out`); if (dbad) process.exitCode = 1; }
  console.log(`${n} chunks, ${plants} plants, ${beds} beds: ${bad} differ. TypeScript ${(tTs / n).toFixed(3)} ms a chunk, Rust ${(tRs / n).toFixed(3)} ms`);
  if (bad) process.exitCode = 1;
}
