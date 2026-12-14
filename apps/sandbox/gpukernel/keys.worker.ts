// The correctives' kernel bench (Adam at scale, plan item 5, 14 Dec 2026): in one worker, the body's wasm and its pack
// read as the body worker reads them, and for each DNA the street bake then prepare_pose two ways, alternated: in Rust
// (as the body worker does it today) and with the keys' skinning on this worker's own WebGPU device (keysKernel.ts).
// The two shapes compared entry by entry. Then, asked, a load: one person's prepare every `gapMs` by one way or the
// other for `ms`, while the page that spawned this draws its frames (the driver times them).
//   { type: 'bench', wasm, js, pack, dnas, reps, cpuWasm?, cpuJs? }  -> { cpu, gpu, checks }
//   cpuWasm/cpuJs: the module the Rust way is timed on (the shipped src/wasm/human, say), its own Human beside the
//   kernel's; the shapes are compared on the kernel's module, whose prepare_pose is the same code
//   { type: 'load', wasm, js, pack, dnas, way: 'cpu' | 'gpu' | 'none', gapMs } -> { ready: way } at once, then the jobs
//     run in the background until the next 'load' (which answers the last's { jobs, times } with its ready)
import { fetchPack } from '../../../src/human/pack';
import { GpuKeys, type KeysHuman } from './keysKernel';

interface Wasm { default: (o: { module_or_path: string }) => Promise<{ memory: WebAssembly.Memory }>; Human: new (...a: unknown[]) => HumanLike }
type HumanLike = KeysHuman & { set_dna(t: string): string; bake_street(): number; prepare_pose(): string; key_shapes(): Float32Array; load_face(...a: unknown[]): void; load_rig(...a: unknown[]): void; load_expressions(...a: unknown[]): string; vertex_count(): number };

const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
const sum3 = (s: { p50: number; p90: number; max: number }) => s;
const stats = (a: number[]) => sum3({ p50: pct(a, 0.5), p90: pct(a, 0.9), max: pct(a, 1) });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let human: HumanLike | null = null, cpuHuman: HumanLike | null = null, memory: WebAssembly.Memory | null = null, gpu: GpuKeys | null = null, openMs = 0;

async function load(js: string, wasm: string, pack: string): Promise<{ h: HumanLike; memory: WebAssembly.Memory }> {
  const W = (await import(/* @vite-ignore */ js)) as Wasm;
  const mem = (await W.default({ module_or_path: wasm })).memory;
  const p = await fetchPack(pack);
  const h = new W.Human(p.manifest, p.calibration, p.measures, p.base, p.bundles, p.offsets);
  h.load_face(p.face.json, p.face.parts, p.face.slots);
  h.load_rig(p.rig.json, p.rig.joints, p.rig.weights);
  h.load_expressions(p.expressions.json, p.expressions.shapes);
  return { h, memory: mem };
}

async function start(m: { wasm: string; js: string; pack: string; cpuWasm?: string; cpuJs?: string }): Promise<void> {
  if (human) return;
  const a = await load(m.js, m.wasm, m.pack);
  human = a.h; memory = a.memory;
  cpuHuman = m.cpuJs && m.cpuWasm ? (await load(m.cpuJs, m.cpuWasm, m.pack)).h : human;
}

/** the two shapes, each [key, vertex, dx, dy, dz] rising by key then vertex: how far apart (m) */
function compare(a: Float32Array, b: Float32Array, n: number) {
  let i = 0, j = 0, both = 0, onlyA = 0, onlyB = 0, worst = 0, onlyAMost = 0, onlyBMost = 0;
  const perVertex = new Float64Array(n);
  const len = (x: Float32Array, o: number) => Math.hypot(x[o + 2], x[o + 3], x[o + 4]);
  while (i < a.length || j < b.length) {
    const ka = i < a.length ? a[i] * 1e6 + a[i + 1] : Infinity, kb = j < b.length ? b[j] * 1e6 + b[j + 1] : Infinity;
    if (ka === kb) {
      const d = Math.hypot(a[i + 2] - b[j + 2], a[i + 3] - b[j + 3], a[i + 4] - b[j + 4]);
      worst = Math.max(worst, d); perVertex[a[i + 1]] += d; both++; i += 5; j += 5;
    } else if (ka < kb) { const d = len(a, i); onlyAMost = Math.max(onlyAMost, d); perVertex[a[i + 1]] += d; onlyA++; i += 5; }
    else { const d = len(b, j); onlyBMost = Math.max(onlyBMost, d); perVertex[b[j + 1]] += d; onlyB++; j += 5; }
  }
  let allKeys = 0;
  for (let v = 0; v < n; v++) allKeys = Math.max(allKeys, perVertex[v]);
  const mm = (x: number) => +(x * 1000).toFixed(5);
  return { both, onlyCpu: onlyA, onlyGpu: onlyB, worstMm: mm(worst), onlyCpuMostMm: mm(onlyAMost), onlyGpuMostMm: mm(onlyBMost), everyKeyOnMm: mm(allKeys) };
}

/** the background load: its way, and the times of the jobs it ran since it was set */
let way: 'cpu' | 'gpu' | 'none' = 'none', loadGen = 0;
let loadTimes: number[] = [], running: Promise<void> = Promise.resolve();
async function loadLoop(gen: number, dnas: string[], gapMs: number): Promise<void> {
  let k = 0;
  while (gen === loadGen && way !== 'none') {
    const h = way === 'gpu' ? human! : cpuHuman!;
    h.set_dna(dnas[k++ % dnas.length]);
    h.bake_street();
    const t = performance.now();
    if (way === 'gpu') await gpu!.prepare(h, memory!);
    else h.prepare_pose();
    if (gen === loadGen) loadTimes.push(performance.now() - t);
    await wait(gapMs);
  }
}

self.onmessage = async (ev: MessageEvent<{ type: 'bench' | 'load'; wasm: string; js: string; pack: string; cpuWasm?: string; cpuJs?: string; dnas: string[]; reps?: number; way?: 'cpu' | 'gpu' | 'none'; gapMs?: number }>) => {
  const m = ev.data;
  try {
    await start(m);
    const h = human!;
    if (!gpu && (m.type === 'bench' || m.way === 'gpu')) {
      const t = performance.now();
      gpu = await GpuKeys.open();
      openMs = performance.now() - t;
      if (!gpu) { postMessage({ error: 'no WebGPU device' }); return; }
    }
    if (m.type === 'bench') {
      const cpu: number[] = [], total: number[] = [], parts = { keys: [] as number[], upload: [] as number[], gpu: [] as number[], set: [] as number[] };
      const checks = [];
      let cold: unknown = null;
      for (let r = 0; r < (m.reps ?? 10); r++) {
        const dna = m.dnas[r % m.dnas.length];
        const ok = JSON.parse(h.set_dna(dna));
        if (!ok.ok) throw new Error(`dna ${r}: ${JSON.stringify(ok)}`);
        let a: Float32Array | null = null, b: Float32Array | null = null;
        const c = cpuHuman!, check = r < m.dnas.length;
        if (c !== h) { const okc = JSON.parse(c.set_dna(dna)); if (!okc.ok) throw new Error(`dna ${r} (cpu module): ${JSON.stringify(okc)}`); }
        // (alternated: the CPU first on even rounds, the GPU first on odd)
        for (const way of r % 2 ? ['gpu', 'cpu'] : ['cpu', 'gpu']) {
          if (way === 'cpu') {
            c.bake_street();
            const t = performance.now();
            c.prepare_pose();
            cpu.push(performance.now() - t);
            // (the shapes to check: the kernel module's own prepare_pose, untimed, when it is not the timed one)
            if (check) {
              if (c !== h) { h.bake_street(); h.prepare_pose(); }
              a = h.key_shapes();
            }
          } else {
            h.bake_street();
            const x = await gpu!.prepare(h, memory!);
            if (!cold) cold = { ...x, openMs };
            else { total.push(x.total); parts.keys.push(x.keys); parts.upload.push(x.upload); parts.gpu.push(x.gpu); parts.set.push(x.set); }
            if (check) b = h.key_shapes();
          }
        }
        if (check) checks.push(compare(a!, b!, 65536));
      }
      postMessage({ cpu: { first: +cpu[0].toFixed(2), ...stats(cpu.slice(1)) }, gpu: { cold, total: stats(total), keys: stats(parts.keys), upload: stats(parts.upload), roundTrip: stats(parts.gpu), set: stats(parts.set) }, checks });
      return;
    }
    // (a load beside the page's frames: the last load's numbers answered, the new one started)
    const last = { way, jobs: loadTimes.length, times: stats(loadTimes) };
    loadGen++;
    // (the last load's job in flight finished first: one read-back at a time on the device)
    await running;
    way = m.way ?? 'none';
    loadTimes = [];
    postMessage({ ready: way, last });
    if (way !== 'none') running = loadLoop(loadGen, m.dnas, m.gapMs ?? 100);
  } catch (e) {
    postMessage({ error: e instanceof Error ? `${e.message}\n${e.stack}` : String(e) });
  }
};
