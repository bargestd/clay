// M0 A/B: TypeScript vs Rust/wasm building extrusion on the same chunks, in a worker (where generation really runs).
import init, * as gen from '../wasm/pkg/accra_gen.js';
import wasmUrl from '../wasm/pkg/accra_gen_bg.wasm?url';
import { fetchContainer } from '../data/container';
import { decodePack, type DecodedPack } from '../data/pack';
import { useGround } from '../gen/groundKernel';
import { extrudeTs } from '../gen/kernelTs';
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import type { Bounds } from '../geo/frame';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;

interface Msg { dataRoot: string; files: string[]; terrain: TerrainData; detail: Bounds; chunk: number; runs: number }

interface Slice { ox: number; oy: number; rings: Uint8Array; ringLen: Uint16Array; verts: Int32Array; h: Uint16Array; n: number }

function slices(p: DecodedPack, detail: Bounds, chunk: number): Slice[] {
  const out: Slice[] = [];
  for (const c of p.chunks) {
    const r0 = p.ringFirst[c.first];
    const r1 = c.first + c.count < p.rings.length ? p.ringFirst[c.first + c.count] : p.ringLen.length;
    const v0 = p.ringVert[r0];
    const v1 = r1 < p.ringLen.length ? p.ringVert[r1] : p.verts.length / 2;
    out.push({
      ox: detail[0] + (c.ci + 0.5) * chunk, oy: detail[1] + (c.cj + 0.5) * chunk,
      rings: p.rings.subarray(c.first, c.first + c.count), ringLen: p.ringLen.subarray(r0, r1),
      verts: p.verts.subarray(v0 * 2, v1 * 2), h: p.h.subarray(c.first, c.first + c.count), n: c.count,
    });
  }
  return out;
}

scope.onmessage = async (e: MessageEvent) => {
  const m = e.data as Msg;
  useGround(gen, (await init({ module_or_path: wasmUrl })).memory);
  const terrain = new TerrainSampler(m.terrain);
  const d = m.terrain.detail, r = m.terrain.ring;
  const ex = new gen.Extruder(d.data, d.w, d.h, new Float64Array(d.bounds), d.res, r.data, r.w, r.h, new Float64Array(r.bounds), r.res,
    m.terrain.hOffset, m.terrain.hStep);
  const all: Slice[] = [];
  let quant = 0.05;
  for (const f of m.files) {
    const { container, bytes } = await fetchContainer(m.dataRoot + f);
    const p = decodePack(container, bytes);
    quant = p.quant;
    all.push(...slices(p, m.detail, m.chunk));
  }
  const buildings = all.reduce((s, x) => s + x.n, 0);
  const timeTs = () => {
    const t = performance.now(); let v = 0, i = 0;
    for (const s of all) { const o = extrudeTs(s.rings, s.ringLen, s.verts, s.h, s.ox, s.oy, quant, terrain); v += o.vertexCount; i += o.indexCount; }
    return { ms: performance.now() - t, v, i };
  };
  const timeWasm = (copyOut: boolean) => {
    const t = performance.now(); let v = 0, i = 0;
    for (const s of all) {
      v += ex.extrude(s.rings, s.ringLen, s.verts, s.h, s.ox, s.oy, quant);
      i += ex.index_count();
      if (copyOut) { ex.positions(); ex.uvs(); ex.indices(); }
    }
    return { ms: performance.now() - t, v, i };
  };
  timeTs(); timeWasm(true);   // warm-up (JIT, wasm tier-up)
  const ts: number[] = [], wa: number[] = [], wc: number[] = [];
  let check = { ts: { v: 0, i: 0 }, wasm: { v: 0, i: 0 } };
  for (let k = 0; k < m.runs; k++) {
    const a = timeTs(); ts.push(a.ms);
    const b = timeWasm(false); wa.push(b.ms);
    const c = timeWasm(true); wc.push(c.ms);
    check = { ts: { v: a.v, i: a.i }, wasm: { v: b.v, i: b.i } };
  }
  const best = (x: number[]) => Math.min(...x);
  scope.postMessage({
    buildings, chunks: all.length, runs: m.runs,
    tsUsPerBuilding: (best(ts) * 1000) / buildings,
    wasmUsPerBuilding: (best(wa) * 1000) / buildings,
    wasmWithCopyUsPerBuilding: (best(wc) * 1000) / buildings,
    identicalCounts: check.ts.v === check.wasm.v && check.ts.i === check.wasm.i, check,
  });
};
