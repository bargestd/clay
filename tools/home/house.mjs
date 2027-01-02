// The hero's house: its model and light are made in Rust (wasm/accra-home make/, examples/house.rs), here only put together for the page.
//   node tools/home/house.mjs [--rays=128]    -> public/models/home/house.bin, house_light.webp, src/home/house.json
// Again after any change in wasm/accra-home/make. The same steps as the station's (tools/train/station.mjs), his remesher's pass among them (tools/train/thin.mjs).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
const R = new URL('../../', import.meta.url).pathname, dir = `${R}pipeline/cache/home`, rays = (process.argv.find((a) => a.startsWith('--rays=')) ?? '=128').split('=')[1], t0 = Date.now();
for (const d of [dir, `${R}public/models/home`, `${R}src/home`]) mkdirSync(d, { recursive: true });
const bake = (n) => execFileSync('cargo', ['run', '--release', '--quiet', '--example', 'house', '--', dir, n], { cwd: `${R}wasm/accra-home`, stdio: 'inherit' });
bake('0'); execFileSync('node', [`${R}tools/train/thin.mjs`, `${dir}/shapes.bin`, `${dir}/thin.bin`], { stdio: 'inherit' }); bake(rays);
const js = JSON.parse(readFileSync(`${dir}/house.json`)), [w, h] = js.light, inst = [], sets = {}, bin = [readFileSync(`${dir}/house.bin`)]; let at = bin[0].length;
// what stands in it, each its place for the card: a matrix, its colour and its baked light, one kind after another behind the meshes
for (const [id, x, y, z, turn, size, r, g, b, ...l] of js.things) { const c = Math.cos(turn) * size, s = Math.sin(turn) * size, q = Buffer.alloc(72); [c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, z, -y, 1].forEach((v, i) => q.writeFloatLE(v, i * 4)); [r, g, b, 0, ...l, 0].forEach((v, i) => q.writeUInt8(Math.max(0, Math.min(255, Math.round(v))), 64 + i)); inst.push([id, q]); }
// each by itself for the editor, in the order of the card's: its place, its turn (degrees), its size; and if it stops a body: which block, how wide, deep and high; last, what it stands on
const solid = new Map(js.solid.map(([t, ...r]) => [t, r])), all = js.things.map(([id, x, y, z, turn, size], i) => ({ id, x, y, z, row: [x, y, z, +((turn * 180) / Math.PI).toFixed(1), size], s: solid.get(i) ?? null, turn })), stuff = {};
for (const a of all) { const l = stuff[a.id] ??= []; a.key = `${a.id}.${l.length}`; l.push(a.row); }
for (const a of all) { const on = all.find((b) => { if (b === a || !b.s) return false; const [, w, d, high] = b.s, c = Math.cos(b.turn), s = Math.sin(b.turn), dx = a.x - b.x, dy = a.y - b.y; return Math.abs(dx * c + dy * s) < w / 2 && Math.abs(dy * c - dx * s) < d / 2 && a.z > b.z + 0.25 && a.z < b.z + high + 0.06; }); a.row.push(a.s ?? 0, on ? on.key : 0); } js.stuff = stuff; delete js.solid;
inst.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); for (const [k, q] of inst) { (sets[k] ??= [at, 0])[1]++; bin.push(q); at += q.length; } js.sets = sets; delete js.things;
writeFileSync(`${R}src/home/house.json`, `${JSON.stringify(js).replace(/\],"/g, '],\n"')}\n`); writeFileSync(`${R}public/models/home/house.bin`, Buffer.concat(bin));
execFileSync(`${R}pipeline/.venv/bin/python`, ['-I', '-c', 'from PIL import Image; import sys; Image.frombytes("RGB", (int(sys.argv[3]), int(sys.argv[4])), open(sys.argv[1], "rb").read()).save(sys.argv[2], lossless=True, quality=100)', `${dir}/light.rgb`, `${R}public/models/home/house_light.webp`, String(w), String(h)]);
for (const p of ['public/models/home/house.bin', 'public/models/home/house_light.webp', 'src/home/house.json']) console.log(p, (statSync(R + p).size / 1e6).toFixed(2), 'MB'); console.log(((Date.now() - t0) / 1000).toFixed(0), 's');
