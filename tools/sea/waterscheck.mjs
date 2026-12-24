// node tools/sea/waterscheck.mjs [--bench]: the water worker's maps in Rust (wasm/accra-ground waters.rs) against the TypeScript
// they were in until 24 Dec 2026 (src/render/water/water.worker.ts of that day's last commit), over the real ground: the sea's
// extent, its default and a drawn one; the sheltered water; the coast field; the bed with the surf's shelf and as the editor
// shapes it; the inland water with the pipeline's bodies, levels of the editor's and bodies with a look of their own. Each asked of
// the worker as the page asks it, each number of each answer compared to the bit.
// One thing may differ, and is counted by itself: a number just under a power of two, which the old toHalf could make half of
// itself (the carry out of its mantissa was lost). --bench: the time of each, both ways, after the check.
import { rolldown } from 'rolldown';
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, COMMIT = 'b5d1f4cc', BENCH = process.argv.includes('--bench');
const out = mkdtempSync(join(tmpdir(), 'waterscheck-'));
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const has = (p) => { try { git('cat-file', '-e', `${COMMIT}:${relative(ROOT, p)}`); return true; } catch { return false; } };
// (the old worker as it was, with the modules built today: what it asks of the sea's has not changed)
const old = {
  name: 'old', resolveId(id, from) {
    if (!from || !id.startsWith('.')) return null;
    const base = join(dirname(from.replace('\0old:', '')), id);
    if (base.includes('/src/wasm/')) return base;
    for (const p of [base, `${base}.ts`, `${base}.js`]) if (has(p)) return `\0old:${p}`;
    return null;
  },
  load(id) { return id.startsWith('\0old:') ? { code: git('show', `${COMMIT}:${relative(ROOT, id.slice(5))}`), moduleType: id.endsWith('.js') ? 'js' : 'ts' } : null; },
};
const build = async (name, plugins) => {
  const b = await rolldown({ input: join(ROOT, 'src/render/water/water.worker.ts'), platform: 'node', logLevel: 'silent', plugins });
  await b.write({ file: join(out, `${name}.mjs`), format: 'esm', codeSplitting: false });
};
const entry = { name: 'entry', resolveId: (id, from) => (from ? null : `\0old:${id}`) };
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
let bad = 0;
try {
  const { terrain: T, manifest } = await terrainOf(vite, ROOT);
  const { fetchContainer } = await vite.ssrLoadModule('/src/data/container.ts');
  const { container: G } = await fetchContainer('/data/v1/' + (manifest.files?.ground ?? 'ground.bin')), info = G.meta.grids.ground;
  // (a bundle asks for a module's wasm beside itself)
  const files = globalThis.fetch;
  globalThis.fetch = (u) => { const m = /accra_(sea|ground)_bg\.wasm/.exec(String(u)); return m ? Promise.resolve(new Response(readFileSync(join(ROOT, 'src/wasm', m[1], m[0])), { headers: { 'content-type': 'application/wasm' } })) : files(u); };
  await Promise.all([build('was', [entry, old]), build('now', [])]);
  // (a worker's module, its answers one at a time)
  const worker = async (name) => {
    let got = null;
    globalThis.self = { postMessage: (m) => got(m) };
    await import(join(out, `${name}.mjs`));
    const scope = globalThis.self;
    return (m) => new Promise((r, no) => { got = r; globalThis.self = scope; Promise.resolve(scope.onmessage({ data: m })).catch(no); });
  };
  const was = await worker('was'), now = await worker('now');
  // the old toHalf's lost carry: `a` (old) is `b` (new) with its lowest exponent bit's worth gone
  const carried = (a, b) => (b & 0x3ff) === 0 && a === b - 0x400;
  const compare = (path, a, b, tell) => {
    if (ArrayBuffer.isView(a)) {
      if (a.constructor !== b?.constructor || a.length !== b.length) { tell(`${path}: ${a.constructor.name} ${a.length} and ${b?.constructor?.name} ${b?.length}`); return; }
      let d = 0, c = 0, worst = 0, at = -1;
      const halves = a instanceof Uint16Array;
      for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i]) && a[i] !== b[i]) { if (halves && carried(a[i], b[i])) c++; else { d++; if (at < 0) at = i; worst = Math.max(worst, Math.abs(a[i] - b[i])); } }
      n += a.length; lost += c;
      if (d) tell(`${path}: ${d} of ${a.length} differ, the first at ${at} (${a[at]} and ${b[at]}), by ${worst} at most`);
    } else if (Array.isArray(a) || (a && typeof a === 'object')) {
      const k = new Set([...Object.keys(a), ...Object.keys(b ?? {})]);
      for (const q of k) if (q !== 'ms') compare(`${path}.${q}`, a[q], b?.[q], tell);
    } else { n++; if (!Object.is(a, b) && a !== b) tell(`${path}: ${a} and ${b}`); }
  };
  let n = 0, lost = 0;
  const g = (h) => ({ data: h.data, w: h.w, h: h.h, bounds: h.bounds, res: h.res }), base = { detail: g(T.detail), ring: g(T.ring), hOffset: T.hOffset, hStep: T.hStep };
  // (the beaches as the surf page first lays them)
  const { SeaShape } = await vite.ssrLoadModule('/src/sea/shape.ts'), { coastDistance } = await vite.ssrLoadModule('/src/render/gpuocean/coastField.ts');
  const beach = new SeaShape(JSON.parse(readFileSync(join(ROOT, 'src/playground/surfFirst.json'), 'utf8')), (x, y) => -coastDistance(T.coast, x, -y)).row;
  const drawn = [[-30000, -39000], [38000, -39000], [38500, 2000.5], [9000, -5200], [1000, -7300.25], [-6000, -9000], [-31000, -14000]];
  const db = T.detail.bounds, classes = G.u8('ground').slice(), inl = { inland: true, classes, w: info.shape[1], h: info.shape[0], bounds: db, res: (db[2] - db[0]) / info.shape[1], detail: base.detail, hOffset: T.hOffset, hStep: T.hStep, coast: T.coast, bodies: T.water ?? [] };
  const few = (T.water ?? []).filter((b) => b.area_m2 > 2e4), P = (b, r) => [[b.x - r, b.y - r], [b.x + r, b.y - 0.7 * r], [b.x + 0.8 * r, b.y + r], [b.x - r, b.y + 0.9 * r]];
  const cases = {
    'the extent, its default': { sea: true, ...base, seaRing: null, beds: false },
    'the extent drawn, with beds': { sea: true, ...base, seaRing: drawn, beds: true },
    'the live sea at load': { ...base, coast: T.coast, seaRing: null, surf: false },
    'the bed shaped': { seabed: true, ...base, seaRing: null, shape: { depth: 40, edge: 120, falloff: 900, taper: 0.3 } },
    'the bed shaped the other way, a drawn extent': { seabed: true, ...base, seaRing: drawn, shape: { depth: 160, edge: 0, falloff: 4000, taper: 0.85 } },
    'the surf\'s shelf': { seabed: true, ...base, seaRing: null, shape: null, surf: { coast: T.coast, beach, near: true } },
    'the surf\'s shelf under a shaped bed': { seabed: true, ...base, seaRing: null, shape: { depth: 60, edge: 200, falloff: 1500, taper: 0.5 }, surf: { coast: T.coast, beach } },
    'inland water': inl,
    'inland water with the editor\'s': { ...inl, levels: few.slice(0, 5).map((b, k) => ({ x: b.x, y: b.y, level: 3 + k * 1.3 })), custom: few.slice(2, 9).map((b, k) => ({ slot: 4 + k, pts: P(b, 150 + 90 * k), river: k % 3 === 0, width: 30 + 9 * k,
      ...(k % 2 ? { more: [P(b, 60)], lines: [{ pts: P(b, 300), width: 14 }] } : {}) })) },
    'inland water, no coast and no bodies': { ...inl, coast: undefined, bodies: [] },
  };
  console.log(`classes ${inl.w} x ${inl.h}, ${inl.bodies.length} bodies, the beaches' row ${beach.length} numbers`);
  for (const [what, m] of Object.entries(cases)) {
    n = lost = 0;
    const said = [], a = await was(m), b = await now(m);
    compare('', a, b, (t) => said.push(t));
    if (said.length) bad++;
    console.log(`${said.length ? 'DIFFERS' : 'the same'}  ${what}: ${n} numbers${lost ? `, ${lost} of them mended carries` : ''}${said.map((t) => `\n    ${t}`).join('')}`);
  }
  if (BENCH) for (const [what, m] of Object.entries(cases)) {
    const t = { was: [], now: [] };
    for (let k = 0; k < 3; k++) for (const [q, f] of [['was', was], ['now', now]]) { const t0 = performance.now(); await f(m); t[q].push(performance.now() - t0); }
    const mid = (v) => v.sort((a, b) => a - b)[1].toFixed(0);
    console.log(`${what}: ${mid(t.was)} -> ${mid(t.now)} ms`);
  }
} finally { await vite.close(); rmSync(out, { recursive: true, force: true }); }
console.log(bad ? `${bad} cases differ` : 'all the same');
process.exit(bad ? 1 : 0);
