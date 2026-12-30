// The modelled track's picker in Rust (wasm/accra-ground track.rs) against the TypeScript it replaced: both workers whole
// (src/workers/track.worker.ts) on the city's own ground and track, the same camera's way and road beds sent to each, every
// array compared bit for bit; then the picks timed in turn.
//   node tools/rail/pickcheck.mjs <folder with the old src/ files; what is not in it is taken from here>
import { rolldown } from 'rolldown';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const ROOT = resolve(new URL('../..', import.meta.url).pathname), OLD = resolve(process.argv[2]), DATA = join(ROOT, 'public/data/v1'), tmp = mkdtempSync(join(tmpdir(), 'pickcheck-'));
globalThis.fetch = async (u) => { const p = String(u).replace(/^file:\/\//, '').split('?')[0], f = existsSync(p) ? p : join(ROOT, 'public', p); return existsSync(f) ? new Response(readFileSync(f), { headers: { 'content-type': f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } }) : new Response(null, { status: 404 }); };
/** a file of the old tree, else this one's */
const at = (root, p) => { for (const e of ['', '.ts', '.js']) for (const r of [root, ROOT]) { const f = join(r, p) + e; if (existsSync(f) && /\.\w+$/.test(f)) return f; } return null; };
async function worker(file, root, tag) {
  const b = await rolldown({ input: at(root, file), logLevel: 'silent', transform: { define: { __EDITOR__: 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false' } }, plugins: [{ name: 'trees',
    resolveId: (id, from) => { if (!from || !id.startsWith('.')) return null; const full = resolve(dirname(from), id.replace(/\?url$/, '')), r = full.startsWith(OLD) ? OLD : ROOT, f = at(root, full.slice(r.length)); return id.endsWith('?url') ? '\0url:' + f : f; },
    load: (id) => (id.startsWith('\0url:') ? `export default ${JSON.stringify(id.slice(5))}` : null),
    transform: (code, id) => (code.includes("_bg.wasm', import.meta.url)") ? code.replace(/new URL\('([^']+_bg\.wasm)', import\.meta\.url\)/g, (_, f) => JSON.stringify(join(dirname(id), f))) : null) }] });
  const { output } = await b.write({ dir: join(tmp, tag), format: 'esm', entryFileNames: 'main.mjs' }), got = [], scope = { postMessage: (m) => got.push(m) };
  globalThis.self = scope; await import(join(tmp, tag, output[0].fileName));
  return { got, send: (m) => scope.onmessage({ data: m }) };
}
const same = (a, b, what, n = a?.length) => { if (!a !== !b) throw new Error(`${what}: one has none`); if (!a) return 0; const x = new Uint32Array(a.buffer, a.byteOffset, n), y = new Uint32Array(b.buffer, b.byteOffset, n); for (let i = 0; i < n; i++) if (x[i] !== y[i] && !(Object.is(a[i], b[i]))) throw new Error(`${what} at ${i}: ${a[i]} was, ${b[i]} is`); return n; };
try {
  const manifest = JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')), w = await worker('src/workers/world.worker.ts', ROOT, 'world');
  await w.send({ type: 'init', dataRoot: '/data/v1/', files: manifest.files ?? { overview: 'overview.bin', terrain: 'terrain.bin', ground: 'ground.bin' }, nightFar: 64, grade: true });
  for (let k = 0; k < 600 && !w.got.some((m) => m.type === 'terrain'); k++) await new Promise((r) => { setTimeout(r, 50); });
  const terrain = w.got.find((m) => m.type === 'terrain').data, file = JSON.parse(readFileSync(join(DATA, 'rail/track.json'), 'utf8')), D = terrain.detail.bounds;
  const sides = [await worker('src/workers/track.worker.ts', OLD, 'old'), await worker('src/workers/track.worker.ts', ROOT, 'new')], took = [[], []], first = [0, 0];
  for (const [k, s] of sides.entries()) { const t = performance.now(); await s.send({ type: 'init', url: '', file, terrain: structuredClone(terrain), near: 45, mid: 140, far: 600, stones: 60, crossings: '/data/v1/rail/crossings.json' }); first[k] = performance.now() - t; const r = s.got.pop(); if (r.type !== 'ready') throw new Error(JSON.stringify(r)); console.log(['old', 'new'][k], r.rows, 'rows, ready in', first[k].toFixed(0), 'ms'); }
  // along every line, by hops, at the driver's height and from the air; every few, a road's ground laid flat (or taken up) under what was sent
  let seed = 7, picks = 0, floats = 0, rows = 0, again = 0; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, back = [[], []];
  const both = async (m) => { for (const [k, s] of sides.entries()) { const g = structuredClone(m); if (m.type === 'cam') g.back = back[k]; const t = performance.now(); await s.send(g); if (m.type === 'cam') took[k].push(performance.now() - t); } const [a, b] = sides.map((s) => s.got.splice(0)); if (a.length !== b.length) throw new Error(`${m.type}: ${a.length} answers, ${b.length}`); return a.map((x, i) => [x, b[i]]); };
  const check = (a, b) => {
    if (a.type !== b.type || String(a.rows) !== String(b.rows)) throw new Error(`rows ${a.rows} | ${b.rows}`);
    if (a.type === 'pick') { if (String(a.counts) !== String(b.counts)) throw new Error(`counts ${a.counts} | ${b.counts}`); a.bufs.forEach((x, i) => { floats += same(x, b.bufs[i], `batch ${i}`, a.counts[(i / 3) | 0] * 4); }); back[0] = a.bufs; back[1] = b.bufs; picks++; } else again += a.rows.length;
    floats += same(a.data, b.data, 'samples') + same(a.feet, b.feet, 'feet'); rows += a.type === 'pick' ? a.rows.length : 0;
  };
  for (const l of file.lines) { let x = l.x0, y = l.y0; for (let i = 0; i < l.dx.length; i++) { x += l.dx[i] / 100; y += l.dy[i] / 100; if (i % 90) continue; const agl = rnd() < 0.8 ? 3 : 150 * rnd();
    for (const [a, b] of await both({ type: 'cam', x: x + 40 * rnd() - 20, y: y + 40 * rnd() - 20, z: 20 + 60 * rnd(), agl })) check(a, b);
    if (rnd() < 0.12) { const ci = Math.floor((x - D[0]) / 500), cj = Math.floor((y - D[1]) / 500); if (ci < 0 || cj < 0 || x > D[2] || y > D[3]) continue; const tile = rnd() < 0.25 ? null : Float32Array.from({ length: 4096 }, (_, q) => (q < 64 || q % 64 === 0 ? 0 : 0.8 * rnd() - 0.4)); for (const [a, b] of await both({ type: 'bed', ci, cj, tile })) check(a, b); } } }
  console.log(`the same, bit for bit: ${picks} picks, ${rows} rows filled, ${again} again on changed ground, ${(floats / 1e6).toFixed(1)} million numbers`);
  const mid = (a) => a.toSorted((x, y) => x - y)[a.length >> 1], most = (a) => a.toSorted((x, y) => x - y)[(a.length * 0.99) | 0];
  console.log(`first time round, a pick: ${took.map((t) => `${mid(t).toFixed(3)} ms (99 %: ${most(t).toFixed(2)})`).join(' -> ')}`); took[0] = []; took[1] = [];
  for (let k = 0; k < 600; k++) { const l = file.lines[(k * 7) % file.lines.length]; for (const [a, b] of await both({ type: 'cam', x: l.x0, y: l.y0, z: 30, agl: 3 })) { back[0] = a.bufs; back[1] = b.bufs; } }
  took[0].splice(0, 100); took[1].splice(0, 100); console.log(`rows all filled, a pick: ${took.map((t) => `${mid(t).toFixed(3)} ms`).join(' -> ')}`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
