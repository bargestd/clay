// Every chunk of the city's plants made both ways, compared byte for byte: src/gen/vegetation.ts buildVegChunk (the
// TypeScript, the reference) against buildVegChunkRs (wasm/accra-veg plants.rs, what the generation workers run since
// 12 Dec 2026). Run in a page of the game's dev or look server:
//   const C = await import('/tools/veg/dealcheck.ts'); window.job = C.dealCheck().then((r) => (window.res = r));
// A ground that is a function of every bit of the place it is asked for stands in for the terrain, so a place off by
// one bit shows as a different height. Also timed: the TypeScript and the Rust over the same chunks, warm.
import { buildVegChunk, buildVegChunkRs, decodeVeg, type VegChunk, type VegPack } from '../../src/gen/vegetation';
import { fetchContainer } from '../../src/data/container';
import { plantsKit } from '../../src/veg/dealTables';

const ground = { heightAt: (x: number, y: number) => Math.sin(x * 0.0137) * 3 + Math.cos(y * 0.0219) * 2 + x * 1e-4 };

function same(a: VegChunk | null, b: VegChunk | null): string | null {
  if (!a || !b) return a === b ? null : `one is empty (${a?.n ?? 0} / ${b?.n ?? 0})`;
  if (a.n !== b.n) return `n ${a.n} / ${b.n}`;
  const bi = (x: ArrayBufferView) => new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  for (const [k, x, y] of [['inst', a.inst, b.inst], ['prm', a.prm, b.prm], ['cells', a.cells, b.cells]] as const) {
    const p = bi(x), q = bi(y);
    if (p.length !== q.length) return `${k} length`;
    for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return `${k} byte ${i}`;
  }
  return null;
}

export async function dealCheck(opts: { densities?: number[]; only?: number[] } = {}): Promise<Record<string, unknown>> {
  const kit = await plantsKit();
  const man = await (await fetch('/data/v1/manifest.json')).json() as { frame: { detail: number[] } };
  const [dx, dy] = man.frame.detail;
  const packs: VegPack[] = [];
  for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
    const url = `/data/v1/veg/v_${i}_${j}.bin`;
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok || !(head.headers.get('content-type') ?? '').includes('octet')) continue;
    try { const { container, bytes } = await fetchContainer(url); packs.push(decodeVeg(container, bytes)); } catch { /* not a pack */ }
  }
  const out: Record<string, unknown> = { packs: packs.length };
  let chunks = 0, plants = 0, bad = 0;
  const firstBad: string[] = [];
  const runs = [...(opts.densities ?? [1, 0.6, 0.25]).map((d) => [d, -1]), ...(opts.only ?? [3, 41 + 6 * 128, 113]).map((o) => [1, o])];
  for (const [density, only] of runs) {
    for (const p of packs) for (const [key] of p.chunks) {
      const c: [number, number] = [dx + ((key >> 12) + 0.5) * 500, dy + ((key & 4095) + 0.5) * 500];
      const a = buildVegChunk(p, key, c, 500, ground, density, only), b = buildVegChunkRs(kit, p, key, c, 500, ground, density, only);
      const why = same(a, b);
      chunks++; plants += a?.n ?? 0;
      if (why) { bad++; if (firstBad.length < 8) firstBad.push(`chunk ${key >> 12},${key & 4095} density ${density} only ${only}: ${why}`); }
    }
  }
  Object.assign(out, { chunks, plants, bad, firstBad });
  // the time, warm (each twice first), the same chunks both ways, interleaved
  const keys = packs.flatMap((p) => [...p.chunks.keys()].map((k) => [p, k] as const));
  const time = (rs: boolean) => {
    const t0 = performance.now();
    for (const [p, key] of keys) {
      const c: [number, number] = [dx + ((key >> 12) + 0.5) * 500, dy + ((key & 4095) + 0.5) * 500];
      if (rs) buildVegChunkRs(kit, p, key, c, 500, ground, 1); else buildVegChunk(p, key, c, 500, ground, 1);
    }
    return performance.now() - t0;
  };
  time(false); time(true); time(false); time(true);
  const ts: number[] = [], rs: number[] = [];
  for (let r = 0; r < 3; r++) { ts.push(time(false)); rs.push(time(true)); }
  ts.sort((a, b) => a - b); rs.sort((a, b) => a - b);
  let n1 = 0;
  for (const [p, key] of keys) n1 += p.chunks.get(key)![1];
  out.timing = { chunks: keys.length, placements: n1, tsMs: +ts[1].toFixed(1), rsMs: +rs[1].toFixed(1), tsUsPerPlant: +((ts[1] * 1000) / n1).toFixed(3), rsUsPerPlant: +((rs[1] * 1000) / n1).toFixed(3) };
  return out;
}

/** The city's colours as the game deals them (Rust), over every pack one at a time: of the trees (not shrubs, bananas
 *  or palms), the share in the colour kind by look, and of the rest (green) the share whose tone shows its flowers. */
export async function cityShares(): Promise<Record<string, unknown>> {
  const { VEG_TREE_KINDS, VEG_TREE_MODELS } = await import('../../src/veg/eden.gen');
  const kit = await plantsKit();
  const man = await (await fetch('/data/v1/manifest.json')).json() as { frame: { detail: number[] } };
  const [dx, dy] = man.frame.detail;
  const colour = VEG_TREE_KINDS.findIndex((k) => k.id === 'colour');
  // (the colour kind's look rows, in order: tools/veg/plants/kinds.json)
  const names = ['red', 'pink', 'white', 'orange', 'purple', 'yellow', 'red_maple', 'copper', 'bougainvillea', 'green_and_yellow'];
  const byLook = new Float64Array(names.length);
  let packs = 0, trees = 0, green = 0, flowering = 0;
  for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
    const url = `/data/v1/veg/v_${i}_${j}.bin`;
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok || !(head.headers.get('content-type') ?? '').includes('octet')) continue;
    const { container, bytes } = await fetchContainer(url);
    const p = decodeVeg(container, bytes);
    packs++;
    for (const [key] of p.chunks) {
      const c: [number, number] = [dx + ((key >> 12) + 0.5) * 500, dy + ((key & 4095) + 0.5) * 500];
      const v = buildVegChunkRs(kit, p, key, c, 500, ground, 1);
      if (!v) continue;
      for (let k = 0; k < v.n; k++) {
        const sp = v.prm[k * 4 + 1] & 7, tone = (v.prm[k * 4 + 1] >> 3) & 7;
        if (sp >= 5) continue;
        const m = VEG_TREE_MODELS[Math.floor(v.inst[k * 4 + 3] / 32)];
        trees++;
        if (m.kind === colour) { byLook[m.look]++; continue; }
        green++;
        if (m.flower > 0 && tone > 3) flowering++;
      }
    }
  }
  const pc = (x: number, of: number) => +((100 * x) / of).toFixed(2);
  const looks: Record<string, number> = {};
  names.forEach((n, l) => (looks[n] = pc(byLook[l], trees)));
  const white = byLook[names.indexOf('white')], yellow = byLook[names.indexOf('green_and_yellow')];
  return { packs, trees, greenPct: pc(green, trees), greenFloweringPct: pc(flowering, green), whiteGreenPct: pc(white, trees), yellowGreenPct: pc(yellow, trees),
    colouredPct: pc(trees - green - white - yellow, trees), looks };
}
