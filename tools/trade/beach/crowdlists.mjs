// The stands round somebody who walks a line, as the page gives them to the simulation (src/render/trade.ts crowd: every
// 20 m), for the walk itself in wasm/accra-sim/examples/seatcheck.rs: are the seats ahead taken before one gets there?
//   node tools/trade/beach/crowdlists.mjs <out.bin> <hour> <reach m> <x,y;x,y;...> [jumps]     jumps: only the places given,
//                                                       each looked at from where one stands (x,y,heading in degrees)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../..', import.meta.url).pathname, [out, hour, reach, line] = process.argv.slice(2);
const buf = readFileSync(join(ROOT, 'public/textures/trade.bin')), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), u = new DataView(ab);
const [nm, nr, np, nc] = [4, 8, 12, 16].map((o) => u.getUint32(o, true));
let o = 20 + nm * 16;
const floats = (n) => { const f = new Float32Array(ab, o, n); o += n * 4; return f; };
const recipes = floats(nr * 32), pieces = floats(np * 20), colours = floats(nc), K = JSON.parse(readFileSync(join(ROOT, 'src/render/tradeKinds.json'), 'utf8')).kinds;
// (src/render/trade.ts PEOPLE)
const src = readFileSync(join(ROOT, 'src/render/trade.ts'), 'utf8'), ACTS = eval(src.match(/ACTS = (\[[^\]]*\])/)[1]);
const people = new Float32Array(K.flatMap((r) => {
  const s = r.seller, c = r.customers ?? [], at = s?.at ?? [0, 0, 0];
  return [...at, s ? (s.pose === 'sit' ? 1 : 0) : -1, Math.min(4, c.length), ...Array.from({ length: 4 }, (_, i) => (c[i] ?? [0, 0]).slice(0, 2)).flat(),
    ...Array.from({ length: 4 }, (_, i) => (c[i]?.[2] ? Math.max(0, ACTS.indexOf(c[i][2])) * 1000 + (((c[i][3] ?? 0) % 360) + 360) % 360 : 0))];
}));
const m = await import(join(ROOT, 'src/wasm/trade/accra_trade.js')), w = m.initSync({ module: readFileSync(join(ROOT, 'src/wasm/trade/accra_trade_bg.wasm')) });
const t = new m.Trade(nm, recipes, pieces, colours);
t.set_people(people);
t.set_seats(new Float32Array(K.flatMap((r, i) => (r.seats ?? []).flatMap((q) => [i, ...q]))));
t.set_city_file(new Uint8Array(readFileSync(join(ROOT, 'public/data/v1/stands.bin'))));
// (a flat ground under those that stand on it: where they are is what counts)
const view = new Float32Array(64), flat = () => { for (let n; (n = t.asked());) { new Float64Array(w.memory.buffer, t.heights_ptr(), n * 4).fill(5); t.grounded(); } };
const pts = line.split(';').map((p) => p.split(',').map(Number)), lists = [];
if (process.argv[6] === 'jumps') for (const [x, y, h = 0] of pts) lists.push([x, y, Math.sin((h * Math.PI) / 180), Math.cos((h * Math.PI) / 180)]);
else for (let i = 0; i + 1 < pts.length; i++) {
  const [a, b] = [pts[i], pts[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let s = 0; s < d; s += 20) lists.push([a[0] + ((b[0] - a[0]) * s) / d, a[1] + ((b[1] - a[1]) * s) / d, (b[0] - a[0]) / d, (b[1] - a[1]) / d]);
}
const parts = [new Float32Array([lists.length])];
const F = 47; // (wasm/accra-trade CROWD_F)
let most = 0, seats = 0;
for (const [x, y, dx, dy] of lists) {
  for (let k = 0; k < 6; k++) { t.select(view, x, 8, -y, 45, 140, +reach, +hour); flat(); }
  const c = t.crowd(x, y, +reach, 1024, +hour);
  most = Math.max(most, c.length / F);
  for (let k = 0; k < c.length; k += F) if (c[k + 8] < 0) seats++;
  parts.push(new Float32Array([x, y, dx, dy, c.length / F]), c);
}
const all = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
let at = 0;
for (const p of parts) { all.set(p, at); at += p.length; }
writeFileSync(out, Buffer.from(all.buffer));
console.log(`${lists.length} lists, ${most} stands in the longest, ${Math.round(seats / lists.length)} of them on average with no seller`);
