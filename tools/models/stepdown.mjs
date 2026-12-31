// How few triangles a model from outside can do with (CLAUDE.md, "Every model from outside goes through the remesher",
// Kobina, 23 Dec 2026: "with tris and incrementally remeshing to see how much we can reduce tri count without messing up
// looks"). His remesher's core as it is built for the editor (src/wasm/remesh), in triangles: the count is brought down a
// step at a time, every step made from the source itself, and each step's pictures laid beside the source's from the same
// sides and as large as it is seen at its nearest, with how far they are apart.
//
//   node tools/models/stepdown.mjs <dir> <name> [options]
//
//   --steps=2600,1800,1200   the counts tried (left out: a quarter off each time, down to --least, 60)
//   --px=1024                its picture's side (a list: one for each step)
//   --at=2.5                 the nearest it is seen from (m), which the sheet's pictures are drawn for
//   --views=front,side       which sides (stepsheet.py VIEWS; left out: five of them)
//   --crease=40 --angle=50   his remesher's own two angles     --no-sheet      the levels alone
//
// <dir>/<name>_src.bin and its pictures are tools/models/source.py's. Out, a step: <name>_<count>.bin ("ACM1": positions,
// normals, uvs, indices) and <name>_<count>_{color,normal,orm}.rgba (and _mask, where
// the source has one); and <name>_steps.jpg, <name>_steps.json.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(import.meta.url), ROOT = new URL('../../', import.meta.url);
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const [dir, name, one, onePx] = args.filter((a) => !a.startsWith('--'));
const crease = +(opt.crease ?? 40), angle = +(opt.angle ?? 50);

/** one step: from the source to `count` triangles, new uvs, its look baked into a picture `px` wide */
async function step(count, px) {
  const { default: init, Remesher } = await import(new URL('src/wasm/remesh/remesh_core.js', ROOT));
  await init({ module_or_path: readFileSync(new URL('src/wasm/remesh/remesh_core_bg.wasm', ROOT)) });
  const b = readFileSync(`${dir}/${name}_src.bin`), about = JSON.parse(readFileSync(`${dir}/${name}_src.json`, 'utf8')), nv = b.readUInt32LE(4), nt = b.readUInt32LE(8), none = new Float32Array(0);
  let o = 12;
  const take = (T, n) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
  const pos = take(Float32Array, nv * 3), uv = take(Float32Array, nv * 2), idx = take(Uint32Array, nt * 3), mat = take(Uint32Array, nt);
  const R = new Remesher();
  R.clear_materials();
  about.materials.forEach((m, k) => {
    const [base, nrm, orm] = ['albedo', 'normal', 'orm'].map((t) => R.add_texture(m[t][0], m[t][1], readFileSync(`${dir}/${name}_${t}${k}.rgba`), false, 0, 0, 0, 0, 1, 1));
    // (a fourth picture, `mask`, where there is one: what else its maker wants to know of each spot, carried in the place of light)
    const mask = m.mask ? R.add_texture(m.mask[0], m.mask[1], readFileSync(`${dir}/${name}_mask${k}.rgba`), false, 0, 0, 0, 0, 1, 1) : -1, on = m.mask ? 1 : 0;
    // (base rgba, metal, rough, emissive, normal's scale; the base, rough, normal, emissive and occlusion pictures; alpha mode, cutoff; the metal picture)
    R.add_material(new Float32Array([1, 1, 1, 1, 1, 1, on, on, on, 1, base, orm, nrm, mask, orm, 2, 0.5, orm]));
  });
  // (its own normals, where the file had them: they come out in the baked normal picture)
  const own = `${dir}/${name}_nrm.bin`, nrm = existsSync(own) ? readFileSync(own) : null;
  R.set_geometry(pos, nrm && nrm.length === nv * 12 ? new Float32Array(nrm.buffer.slice(nrm.byteOffset, nrm.byteOffset + nrm.length)) : none, uv, none, idx, mat);
  R.prepare();
  const dec = JSON.parse(R.decimate(count, crease)), un = JSON.parse(R.unwrap(angle, crease, 4 / px));
  R.bake_begin(px, 4, 1.5);
  while (R.bake_step(64) < 1);
  R.bake_finish(Math.max(4, Math.round(px / 128)));
  const tag = `${dir}/${name}_${count}`;
  for (const [k, d] of [['color', R.take_color()], ['normal', R.take_normal()], ['orm', R.take_orm()], ...(about.materials[0].mask ? [['mask', R.take_emissive()]] : [])]) writeFileSync(`${tag}_${k}.rgba`, d);
  const p = R.positions(), n = R.normals(), t = R.uvs(), i = R.indices(), h = Buffer.alloc(12);
  h.write('ACM1'); h.writeUInt32LE(p.length / 3, 4); h.writeUInt32LE(i.length, 8);
  writeFileSync(`${tag}.bin`, Buffer.concat([h, ...[p, n, t, i].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))]));
  return { count, triangles: i.length / 3, vertices: p.length / 3, px, off: +(1000 * dec.deviation).toFixed(2), most: +(1000 * dec.deviationMax).toFixed(1), open: dec.openEdges, holes: dec.holesFilled, charts: un.charts, fill: +un.fill.toFixed(2) };
}

if (one) { console.log(JSON.stringify(await step(+one, +onePx))); process.exit(0); }

const run = (file, a) => new Promise((ok, no) => execFile(file, a, { maxBuffer: 1 << 26, timeout: 100_000 }, (e, out, err) => (e ? no(new Error(`${file} ${a.join(' ')}\n${out.slice(-2000)}${err.slice(-3000)}`)) : ok(out))));
const src = JSON.parse(readFileSync(`${dir}/${name}_src.json`, 'utf8'));
let steps = opt.steps ? String(opt.steps).split(',').map(Number) : [];
if (!steps.length) for (let c = src.triangles * 0.75; c >= +(opt.least ?? 60); c *= 0.75) steps.push(Math.round(c));
const px = String(opt.px ?? 512).split(',').map(Number), todo = steps.map((c, i) => [c, px[Math.min(i, px.length - 1)]]), done = [];
// (four at a time)
await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = todo.shift());) done.push(JSON.parse(await run(process.execPath, [HERE, dir, name, ...j.map(String), `--crease=${crease}`, `--angle=${angle}`]))); }));
done.sort((a, b) => b.count - a.count);
if (!opt['no-sheet']) {
  const blender = ['/Applications/Blender.app/Contents/MacOS/Blender', 'blender'].find((f) => f === 'blender' || existsSync(f)), sheet = fileURLToPath(new URL('stepsheet.py', import.meta.url)), at = String(opt.at ?? 2.5);
  await run(blender, ['-b', '--threads', '4', '-P', sheet, '--', dir, name, at, String(opt.views ?? ''), ...steps.map(String)]);
  const far = JSON.parse(await run('uv', ['run', '--no-project', '--with', 'numpy', '--with', 'pillow', 'python', sheet, dir, name, at, String(opt.views ?? ''), ...steps.map(String)]));
  for (const d of done) Object.assign(d, far[d.count]);
}
writeFileSync(`${dir}/${name}_steps.json`, JSON.stringify({ source: src.triangles, steps: done }, null, 1));
console.log(`${name}: ${src.triangles} triangles as it came`);
console.table(done);
