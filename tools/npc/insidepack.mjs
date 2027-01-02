// The converted cars as the game has them near by: each one's body with its panels as they are designated, mended (wasm/accra-cabin mend.rs), and its designed inside (kit.rs), made once here
// and packed, so nothing of it runs in the game.
//   node tools/npc/insidepack.mjs [vehicle...] [--parts: how many triangles each part takes]     (after pack_models.py and carlod.mjs, designated.py, insideplan.py, and any change of a design, of the kit or of the mending)
// <npc>/cars/<name>.bin: the near level (the body without the cabin it came with, its windows, then its light inside: what the street draws), then what only a car of the game's own needs of it: the
// corners of its lids' backs and of what is in the boot and under the bonnet. <npc>/cars/<name>.in.bin: its full inside. A motorbike, a bicycle and the quad have a file too, their near level as carlod.mjs
// made it. Where each lies is in its record in vehicles.json (`car`), and there what the inside moves is put right: hinges, hip, wheel, the cabin's box (`car.was`: as they were found, which insideplan.py feels from). The code is the page's own (src/npc/bodies.ts, cabin.ts), run here by Vite.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, renameSync, unlinkSync } from 'node:fs';
import { createServer } from 'vite';
const NPC = 'public/data/v1/npc', args = process.argv.slice(2), only = new Set(args.filter((a) => !a.startsWith('--'))), child = args.includes('--part'), t0 = performance.now(), read = (f) => readFileSync(f), buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const at = `${NPC}/vehicles.json`, meta = JSON.parse(read(at));
// (a few at once, each a share of the vehicles; what they made of them is put together here)
if (!child) {
  const INSIDES = JSON.parse(read('src/npc/cabins.json')), all = Object.keys(INSIDES).filter((x) => !only.size || only.has(x)), k = Math.min(4, Math.ceil(all.length / 3)), cars = {}; let kb = [0, 0]; mkdirSync(`${NPC}/cars`, { recursive: true });
  const made = await Promise.all(Array.from({ length: k }, (_, i) => new Promise((ok, no) => { const p = spawn(process.execPath, [process.argv[1], '--part', ...(args.includes('--parts') ? ['--parts'] : []), ...all.filter((_, j) => j % k === i)], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; p.stdout.on('data', (d) => { s += d; }); p.on('close', (c) => (c ? no(new Error(`a share of it failed (${c})`)) : ok(JSON.parse(s)))); })));
  for (const m of made) { Object.assign(cars, m.cars); kb = kb.map((x, i) => x + m.kb[i]); console.log(m.said.join('\n')); }
  const g = read(`${NPC}/${meta.near_g}`), of = new Set();
  for (const m of meta.models) {
    const c = cars[m.name];
    if (c) {
      const was = m.car?.was ?? { box: m.cabin.box, seat: m.cabin.seat, ...(m.grips?.wheel ? { wheel: m.grips.wheel } : {}) }, { panels, box, seat, wheel, ...rest } = c;
      m.car = { ...rest, was }; if (panels) m.panels = panels; m.cabin = { ...m.cabin, box, seat }; m.grips = { ...m.grips, wheel };
    } else if (m.g && !INSIDES[m.name] && (!only.size || only.has(m.name))) {
      const ib = m.g.ni * (m.g.i32 ? 4 : 2); writeFileSync(`${NPC}/cars/${m.name}.bin`, Buffer.concat([g.subarray(m.g.v, m.g.v + m.g.nv * 24), g.subarray(m.g.i, m.g.i + ib)])); kb[0] += m.g.nv * 24 + ib;
      m.car = { body: { ...m.g, v: 0, i: m.g.nv * 24 } };
    }
    if (m.car) of.add(m.name);
  }
  for (const f of readdirSync(`${NPC}/cars`)) if (!of.has(f.replace(/(\.in)?\.bin$/, ''))) unlinkSync(`${NPC}/cars/${f}`);
  writeFileSync(`${at}.tmp`, JSON.stringify(meta)); renameSync(`${at}.tmp`, at); console.log(`${of.size} vehicles: ${(kb[0] / 1e6).toFixed(1)} MB near by, ${(kb[1] / 1e6).toFixed(1)} MB of full insides, ${Math.round((performance.now() - t0) / 1000)} s`); process.exit(0);
}
/** what the game has in hand of a body (wasm/accra-phys lids.rs): the free edge of its bonnet and of its boot, the furthest of each from its hinge (its middle, half its width; null: none that opens),
 *  and its outside mirrors, left and right (the middle, half the size). A corner's panel is in its part's bits 32 and 64 and its shade's lowest, a mirror's in the next (src/editor/carPanels.ts) */
function holdsOf(v, hinges) {
  const at = (k) => [0, 4, 8].map((o) => new DataView(v.buffer, v.byteOffset).getFloat32(k * 24 + o, true)), of = [[], [], [], []], r4 = (x) => +x.toFixed(4);
  for (let k = 0; k < v.length / 24; k++) { const b = v[k * 24 + 15], a = v[k * 24 + 19], c = (b >> 5) & 3; if (b & 128) continue;
    if (c === 1 && (a & 3) === 2) { const p = at(k); of[p[2] > 0 ? 3 : 2].push(p); } else if (c === 3 && !(a & 1)) of[0].push(at(k)); else if (c === 1 && a & 1) of[1].push(at(k)); }
  const hold = [0, 1].map((n) => { const h = hinges?.[4 + n * 2], h2 = hinges?.[5 + n * 2]; if (!of[n].length || !(h?.[4] || h2?.[4])) return null;
    const far = of[n].map((p) => { const q = p[2] > 0 && h2?.[4] ? h2 : h?.[4] ? h : h2, d = p.map((x, j) => x - q[1 + j]), ax = q.slice(5, 8), al = d.reduce((s, x, j) => s + x * ax[j], 0); return [Math.hypot(...d.map((x, j) => x - ax[j] * al)), p]; });
    const most = Math.max(...far.map((x) => x[0])), edge = far.filter((x) => x[0] > most - 0.05).map((x) => x[1]), mid = (j) => edge.reduce((s, p) => s + p[j], 0) / edge.length;
    return [mid(0), mid(1), 0, Math.max(...of[n].map((p) => Math.abs(p[2])))].map(r4); });
  const mirrors = [2, 3].map((n) => { if (!of[n].length) return null; const lo = [0, 1, 2].map((j) => Math.min(...of[n].map((p) => p[j]))), hi = [0, 1, 2].map((j) => Math.max(...of[n].map((p) => p[j]))); return [...lo.map((x, j) => (x + hi[j]) / 2), ...lo.map((x, j) => (hi[j] - x) / 2)].map(r4); });
  // (how wide its body is without them: what it meets things with. The width it has in vehicles.json is over its mirrors, and everything stopped a hand short of its sides)
  let out_ = 0; for (let k = 0; k < v.length / 24; k++) { const b = v[k * 24 + 15], a = v[k * 24 + 19]; if (b & 128 || (((b >> 5) & 3) === 1 && (a & 3) === 2)) continue; out_ = Math.max(out_, Math.abs(at(k)[2])); }
  return { hold, mirrors, wide: r4(out_ * 2) };
}
const out = { cars: {}, kb: [0, 0], said: [] };
const vite = await createServer({ configFile: false, root: process.cwd(), appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, define: { __EDITOR__: 'false' }, optimizeDeps: { noDiscovery: true, include: [] } });
try {
  for (const k of ['cars', 'cabin']) (await vite.ssrLoadModule(`/src/wasm/${k}/accra_${k}.js`)).initSync({ module: read(`src/wasm/${k}/accra_${k}_bg.wasm`) });
  const { insideFile, INSIDE, DESIGNS, boxOf, hipOf, steeringOf } = await vite.ssrLoadModule('/src/npc/cabin.ts'), { mendBody, coversToRoof } = await vite.ssrLoadModule('/src/npc/bodies.ts'), { carKernel } = await vite.ssrLoadModule('/src/npc/carLevels.ts');
  const kernel = await carKernel(), live = meta.models, own = JSON.parse(read(`${NPC}/vehicles0d.json`)), whole = buffer(read(`${NPC}/vehicles0d.bin`));
  for (const [name, mine] of Object.entries(INSIDE)) {
    if (only.size && !only.has(name)) continue;
    const L = own[name], m = live.find((x) => x.name === name); if (!L || !m || !DESIGNS[mine.design]) { out.said.push(`${name}: left out (${!L ? 'not designated' : !m ? 'not in the pack' : `no design ${mine.design}`})`); continue; }
    const r = { ...m, panels: L.panels }, b = await mendBody(r, whole, L), seats = new Uint8Array(read(`src/npc/cabins/${mine.design}.seats.bin`)), [light, full] = [await insideFile(kernel, r, b.buf, b.L, true, mine, seats), await insideFile(kernel, r, b.buf, b.L, false, mine, seats)];
    // (its windows, which the shell leaves out: glass is part 3)
    const body = new Uint8Array(b.buf), all = new Uint32Array(b.buf, b.L.i, b.L.ni), part = (v) => body[v * 24 + 15] & 31, near = Array.from(light.shell), theirs = Array.from(full.shell);
    for (let t = 0; t < all.length; t += 3) if (part(all[t]) === 3) near.push(all[t], all[t + 1], all[t + 2]);
    const same = light.shell.length === theirs.length && theirs.every((x, i) => x === near[i]);
    // (only the vertices something draws: the cabin it came with is out)
    const lists = [near, theirs, Array.from(b.boot), Array.from(b.bonnet)], to = new Int32Array(b.L.nv).fill(-1); let kept = 0; const from = [];
    for (const l of lists) for (let k = 0; k < l.length; k++) { if (to[l[k]] < 0) { to[l[k]] = kept++; from.push(l[k]); } l[k] = to[l[k]]; }
    const verts = new Uint8Array(kept * 24); from.forEach((v, k) => verts.set(body.subarray(v * 24, v * 24 + 24), k * 24)); coversToRoof(verts);
    // (to an eighth of a millimetre: a megabyte less to fetch)
    const fine = (v) => { const u = v.slice(), f = new Float32Array(u.buffer); for (let k = 0; k < f.length; k += 6) for (let j = 0; j < 3; j++) f[k + j] = Math.round(f[k + j] * 8192) / 8192; return u; };
    let chunks = [];
    const rec = { design: mine.design, panels: L.panels, box: boxOf(r, mine), seat: hipOf(r, mine), wheel: steeringOf(r, mine).slice(0, 7) }; let n = 0;
    // (two bytes a corner where they do, padded to four)
    const put = (a) => { const o = n, u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = -u.length & 3; chunks.push(u); if (pad) chunks.push(new Uint8Array(pad)); n += u.length + pad; return o; };
    const corners = (a, nv) => ({ i: put(nv > 65535 ? Uint32Array.from(a) : Uint16Array.from(a)), ni: a.length, ...(nv > 65535 ? { i32: true } : {}) }), inside = (f) => ({ v: put(fine(f.file.subarray(0, f.nv * 24))), nv: f.nv, ...corners(new Uint32Array(f.file.buffer, f.nv * 24, f.ni), f.nv), ni: f.ends[0], ends: f.ends });
    rec.body = { v: put(fine(verts)), nv: kept, oct: true, ...corners(near, kept) };
    Object.assign(rec, holdsOf(verts, L.panels));
    rec.light = inside(light); rec.lids = { boot: corners(lists[2], kept), bonnet: corners(lists[3], kept) };
    writeFileSync(`${NPC}/cars/${name}.bin`, Buffer.concat(chunks)); out.kb[0] += n; const nearBy = n; chunks = []; n = 0;
    // (and the body's corners with it, where the light one covers others: without its windows, which are a draw of their own and the same)
    rec.full = inside(full); if (!same) rec.full.body = corners(theirs, kept);
    writeFileSync(`${NPC}/cars/${name}.in.bin`, Buffer.concat(chunks)); out.kb[1] += n; out.cars[name] = rec;
    out.said.push(`${name.padEnd(30)} ${mine.design} body ${near.length / 3}, light ${light.ends[0] / 3}, full ${full.ends[0] / 3}; ${Math.round(nearBy / 1024)} + ${Math.round(n / 1024)} KB${args.includes('--parts') ? `\n    mended: ${b.tally.split('\n').join(', ')}\n    light: ${light.tally.map((x) => x.join(' ')).join(', ')}\n    full: ${full.tally.map((x) => x.join(' ')).join(', ')}` : ''}`);
  }
  process.stdout.write(JSON.stringify(out));
} finally { await vite.close(); }
process.exit(0);
