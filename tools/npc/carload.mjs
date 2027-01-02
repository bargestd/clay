// The street's vehicles' models made ready in Rust, in a worker (wasm/accra-cars, src/npc/carLevels.ts, src/workers/cars.worker.ts), against the
// TypeScript that did it on the page until 26 Dec 2026: src/npc/assets.ts loadVehicles run whole out of a copy of src/ as it was and out of src/ now, on
// the real packs, with what each preset asks of it, and everything it gives back compared bit for bit: every geometry's arrays, their kinds, its
// corners, its windows', the far models' shares, the sizes, the game's own levels on Low; then where each model's lamps are (src/npc/headlights.ts).
//   git archive <the commit before this went in> src | tar -x -C <folder>; ln -s "$PWD/node_modules" "$PWD/public" <folder>
//   node tools/npc/carload.mjs <folder> [--new=<folder>] [--only=high]
import { createServer } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const roots = { '/old/': resolve(process.argv[2]), '/new/': resolve(arg('new', ROOT)) }, only = arg('only', '');
globalThis.location = { search: '', href: 'http://game/' };
globalThis.fetch = async (u) => {
  const p = String(u).split('?')[0].replace(/^file:\/\//, '').replace('http://game', ''), base = Object.keys(roots).find((b) => p.startsWith(b)), at = base ? p.slice(base.length) : p;
  const file = at.includes('/@fs/') ? at.slice(at.indexOf('@fs') + 3) : base ? join(roots[base], at) : existsSync(p) ? p : join(ROOT, 'public', p);
  if (!existsSync(file)) return new Response(null, { status: 404 });
  return new Response(readFileSync(file), { headers: { 'content-type': file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
};
// a worker here: each tree's own module loaded once (one for both had the old code answer for the new), its messages handed over in turn (what is moved is gone from it, as in a browser)
let loadNow, started = 0; const scopes = new Map();
globalThis.Worker = class {
  constructor(url) { started++; this.up = (async () => { const at = new URL(url).pathname; if (!scopes.has(at)) { const scope = globalThis.self = {}; scopes.set(at, loadNow(at).then(() => scope)); } return scopes.get(at); })(); }
  postMessage(m) { this.up.then((s) => { s.postMessage = (d, move) => this.onmessage?.({ data: structuredClone(d, { transfer: move ?? [] }) }); s.onmessage({ data: structuredClone(m) }); }).catch((e) => this.onerror?.({ message: String(e) })); }
  terminate() {}
};
const servers = [];
async function tree(base) {
  const vite = await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  servers.push(vite);
  return (f) => vite.ssrLoadModule(f);
}

// ---- what is compared: three's objects as what they send to the graphics card
const attr = (a) => a && { kind: a.array.constructor.name, array: a.array, items: a.itemSize, norm: a.normalized };
const geo = (g) => g && { attrs: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, attr(a)])), index: attr(g.index), sphere: [...g.boundingSphere.center.toArray(), g.boundingSphere.radius], count: g.instanceCount, plain: attr(g.userData.plain) };
const plain = (x) => !x || typeof x !== 'object' || ArrayBuffer.isView(x) ? x : x.isBufferGeometry ? geo(x) : x.isTexture ? { data: x.image?.data, w: x.image?.width, h: x.image?.height } : Array.isArray(x) ? x.map(plain) : Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v !== 'function').map(([k, v]) => [k, plain(v)]));
const bad = new Map();
let arrays = 0, values = 0;
function same(p, q, at) {
  const note = (s) => { const k = at.replace(/\d+/g, 'n'); bad.has(k) ? bad.get(k).n++ : bad.set(k, { n: 1, s: `${at}: ${s}` }); };
  if (ArrayBuffer.isView(p) && ArrayBuffer.isView(q)) {
    arrays++; values += p.length;
    if (p.constructor !== q.constructor || p.length !== q.length) return note(`${p.constructor.name} ${p.length} / ${q.constructor.name} ${q.length}`);
    const u = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    if (Buffer.compare(u(p), u(q)) !== 0) { const i = p.findIndex((x, j) => !Object.is(x, q[j])); note(`from ${i} on (${p[i]} / ${q[i]})`); }
    return;
  }
  if (typeof p !== 'object' || !p || !q || typeof q !== 'object') { values++; if (!Object.is(p, q)) note(`${p} / ${q}`); return; }
  for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) same(p[k], q[k], `${at}.${k}`);
}

const quiet = console.warn;
try {
  const was = await tree('/old/'), now = await tree('/new/');
  loadNow = (f) => now(f);
  const A = await was('/src/npc/assets.ts'), B = await now('/src/npc/assets.ts'), HA = await was('/src/npc/headlights.ts'), HB = await now('/src/npc/headlights.ts');
  const { getQuality } = await now('/src/core/quality.ts');
  console.warn = () => {};   // (no pictures here: the atlas is missing in both)
  const pack = JSON.parse(readFileSync(join(ROOT, 'public/data/v1/npc/vehicles.json'), 'utf8')), car = pack.models.find((x) => x.role === 'sedan' && x.name !== 'sedan' && !x.off)?.name;
  const runs = [['low', true, ''], ['low', false, ''], ['medium', true, ''], ['high', true, ''], ['ultra', true, ''], ['high', true, '?vehab=1'], ['high', true, `?car=${car}`], ...(pack.near_o ? [['ultra', false, '', true]] : []), ['high', false, '?carlod=full']];
  for (const [name, game, search, outer] of runs) {   // (`outer`: Quality.lifeCarOuter, 0 on every preset)
    if (only && only !== name) continue;
    const q = getQuality(new URLSearchParams(`q=${name}`)), ask = ['/data/v1/npc/', q.lifeDetail, q.lifeArt, q.lifeGlass > 0 && q.lifeGloss > 0 && q.lifeDetail >= 2, q.lifeCars, outer || q.lifeCarOuter > 0, q.lifePolice, q.lifeMotos, game, q.beachRides > 0];
    globalThis.location.search = search;
    const a = await A.loadVehicles(...ask), b = await B.loadVehicles(...ask), n0 = arrays, v0 = values, f0 = bad.size;
    const { lamps, farOf, ...rest } = plain(b);
    same(plain({ ...a, farOf: undefined, lamps: undefined }), { ...rest, farOf: undefined, lamps: undefined }, name);
    if (a.lamps) same(a.lamps, b.lamps, `${name} lamps of each model`);   // (from 26 Dec 2026 on)
    // (new with Quality.lifeCull: where each role's own triangles are in the far model of all of them: whole, and its own only)
    const ix = b.far.index.array, pm = b.far.getAttribute('aPM').array;
    let at = 0;
    for (let r = 0; r < farOf.length / 2; r++) {
      const [first, n] = [farOf[r * 2], farOf[r * 2 + 1]];
      if (first !== at || !ix.subarray(first, first + n).every((v) => pm[v * 2 + 1] === r)) bad.set(`${name} farOf`, { n: 1, s: `${name}: role ${r}'s far triangles are not at ${first}, ${n} long` });
      at = first + n;
    }
    if (at !== ix.length) bad.set(`${name} farOf's end`, { n: 1, s: `${name}: the roles' far triangles end at ${at} of ${ix.length}` });
    // (Low keeps the middle levels' arrays, 21 bytes a vertex, where it kept their packed bytes, 20)
    const kept = a.kept(), keeps = b.kept();
    if (Math.abs(keeps - kept) > kept * 0.08) bad.set(`${name} kept`, { n: 1, s: `${name} kept ${kept} / ${keeps}` });
    // the game's own level of every model
    let own = 0;
    for (let m = 0; m < a.names.length; m++) { const [g, h] = [a.game(m), b.game(m)]; same(geo(g), geo(h), `${name} game ${m}`); own += !!g; }
    // the lamps, as the lights at night have them
    const lq = { lifeHeadlights: 80, lifeHeadlightMax: 8, lifeBeams: 2, lifeHeadlightRes: 1, lightsMergeAt: 25 }, sink = () => ({ enabled: true, reserveDynamic: (k) => new Float32Array(k * 16), commitDynamic() {} });
    await HA.Headlights.create(a, lq, sink(), null); await HB.Headlights.create(b, lq, sink(), null);
    same(HA.headlightLamps(), HB.headlightLamps(), `${name} lamps`);
    const count = (l) => l.filter(Boolean).length, found = a.names.reduce((s, _, m) => s + (lamps[m * 11] & 1), 0);
    console.log(`${name}${game ? '' : ' without the game'}${outer ? ' with the outer level' : ''}${search ? ` ${search}` : ''}: near ${count(a.near)}, windows ${count(a.glass)}, outer ${count(a.outer)}, middle ${count(a.mid)}, the game's ${own}; head lamps found on ${found}; ${arrays - n0} arrays, ${((values - v0) / 1e6).toFixed(1)} M values; kept for the game ${(kept / 1e6).toFixed(2)} / ${(keeps / 1e6).toFixed(2)} MB${bad.size > f0 ? '; NOT THE SAME' : ''}`);
  }
} finally { console.warn = quiet; for (const s of servers) await s.close(); }
for (const [, { n, s }] of bad) console.log(`  ${s}${n > 1 ? ` (and ${n - 1} more like it)` : ''}`);
console.log(bad.size ? `${bad.size} kinds of fault` : `the same bits: ${arrays} arrays, ${(values / 1e6).toFixed(1)} M values, ${started} workers`);
process.exit(bad.size ? 1 : 0);
