// A hand-built model's near parts packed a bar at a time, and the model without them (wasm/accra-gen nearkit.rs and
// examples/nearpack.rs, 22 Dec 2026):
//
//   node tools/hero/nearpack.mjs labadi laboma          packs the trial builds in pipeline/cache/barkit/out/ into
//                                                       pipeline/cache/barkit/packed/, nothing live touched
//   node tools/hero/nearpack.mjs labadi laboma --live   and puts them where the game reads them
//
// What goes live, in public/data/v1/landmarks/:
//   <id>.glb            the model without its near parts, but for those so large and plain that they are seen from
//                       anywhere (a name board, a wall): what everyone near the beach downloads. It, -low and -col are
//                       zipped (gzip; src/data/unzip.ts reads them, tools/models/unzip.mjs in the tools)
//   near/<id>.<bar>.bin a bar's fittings (gzip), fetched when somebody comes near it (src/render/nearKits.ts)
//   near/index.json     the bars of every model packed so: where each is, its size, its file
// The complete model, near parts and all, goes to models/model-full/v1/landmarks/<id>.glb, which the model editor opens
// and saves to (tools/vite.world.ts /__model, src/editor/model/ModelEditor.tsx); it is never shipped. `--from=<file>`
// packs another build than the trial one (the editor's Save: the complete one with the edits laid over it), and leaves
// -low and -col as they are; `--root=<folder>` another copy of the data than public/data/v1.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { rolldown } from 'rolldown';

const ROOT = new URL('../..', import.meta.url).pathname;
const args = process.argv.slice(2), sites = args.filter((a) => !a.startsWith('--')).map((s) => s.replace(/-beach$/, ''));
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const live = args.includes('--live'), quiet = args.includes('--quiet'), from = opt('from') && resolve(opt('from')), data = opt('root') ?? 'v1';
if (!sites.length || (from && sites.length > 1) || !/^[A-Za-z0-9_-]+$/.test(data)) { console.error('node tools/hero/nearpack.mjs <site>… [--live] [--from=<complete.glb>] [--root=<data folder>] [--quiet] [--table]'); process.exit(2); }
const V1 = join(ROOT, `public/data/${data}/landmarks`), FULL = join(ROOT, `models/model-full/${data}/landmarks`);
// (a save from the editor may come while a build is being packed: each packs in a folder of its own)
const OUT = join(ROOT, from ? `pipeline/cache/barkit/packed-${process.pid}` : 'pipeline/cache/barkit/packed');

// (what went wrong in one line, for the editor's Save)
process.on('uncaughtException', (e) => {
  console.error(quiet ? (e.stderr?.split('\n').filter((l) => l.trim() && !/^(thread|note:)/.test(l)).join(' ') || e.message) : e.stack);
  process.exit(1);
});

// the looks as the game reads them, and the registry: the game's own TypeScript
const dir = mkdtempSync(join(tmpdir(), 'nearpack-'));
process.on('exit', () => { rmSync(dir, { recursive: true, force: true }); if (from) rmSync(OUT, { recursive: true, force: true }); });
writeFileSync(join(dir, 'in.ts'), `export { parseLook, FIN } from '${ROOT}src/gen/landmark.ts'; export { BAR0, BAR_SCANS, BAR_MIRROR } from '${ROOT}src/surface/bar.ts'; export { LANDMARKS } from '${ROOT}src/hero/landmarks.gen.ts';`);
const b = await rolldown({ input: join(dir, 'in.ts'), platform: 'node', logLevel: 'silent' });
await b.write({ file: join(dir, 'in.mjs'), format: 'esm', codeSplitting: false });
const { parseLook, FIN, BAR0, BAR_MIRROR, LANDMARKS } = await import(join(dir, 'in.mjs'));

/** nearkit.rs' flags: SCAN (a repeated part's own place along the grain, and shade: heroMaterial.ts INSTANCED_WORLD draws
 *  it so up to BAR0 + 10), TEX (its texture coordinates count) */
const SCAN = 1, TEX = 2, LAST_SCAN = BAR0 + 10;
function look(name) {
  let l = parseLook(name);
  // (clear glass among near parts is drawn as opaque glossy glass: src/gen/landmark.ts)
  if (l.clear) l = { ...l, clear: false, a: FIN.glassy, e: [26, 51, 255, 0] };
  if (l.glass) return { col: [0, 0, 0, 0], pbr: [0, 0, 0, 0], flags: 0, glass: true };
  return { col: [...l.rgb, l.a], pbr: l.e, flags: (l.a >= BAR0 && l.a <= LAST_SCAN ? SCAN : 0) | (l.a >= BAR0 && l.a <= BAR_MIRROR ? TEX : 0), glass: false };
}

const CRATE = join(ROOT, 'wasm/accra-gen'), PACK = join(CRATE, '../target/release/examples/nearpack');
const run = (cmd, a) => execFileSync(cmd, a, { cwd: CRATE, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', quiet ? 'pipe' : 'inherit'] });
// (built when its own sources are newer; a heavy command waits for its turn on the machine)
const built = existsSync(PACK) ? statSync(PACK).mtimeMs : 0;
if (['examples/nearpack.rs', 'src/nearkit.rs', 'Cargo.toml'].some((f) => statSync(join(CRATE, f)).mtimeMs > built)) {
  run('python3', [join(ROOT, 'tools/trade/slot.py'), 'cargo', 'build', '--offline', '-j', '4', '-q', '--release', '--example', 'nearpack']);
}
const bars = JSON.parse(readFileSync(join(ROOT, 'blender/sites/beach-bars.json'), 'utf8')).bars;
const kb = (n) => `${(n / 1024).toFixed(0)} KB`, mb = (n) => `${(n / 1048576).toFixed(2)} MB`;

for (const site of sites) {
  const id = `${site}-beach`, glb = from ?? join(ROOT, `pipeline/cache/barkit/out/${id}.glb`), entry = LANDMARKS.find((l) => l.id === id);
  if (!entry) throw new Error(`no landmark ${id}`);
  const file = readFileSync(glb), json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const mine = bars.filter((x) => x.site === site).map((x) => ({ id: x.id.slice(site.length + 1), kit: x.id.slice(site.length + 1).replace(/-/g, ''), outline: x.outline }));
  const kits = json.nodes.filter((n) => n.name?.startsWith('nearkit_')).map((n) => n.name.slice(8).split('-')[0]);
  const lost = mine.filter((x) => !kits.includes(x.kit)).map((x) => x.id);
  if (lost.length && !quiet) console.log(`${id}: no fittings of their own named after ${lost.join(', ')}`);
  mkdirSync(join(OUT, 'near'), { recursive: true });
  for (const f of readdirSync(join(OUT, 'near'))) if (f.startsWith(`${id}.`)) rmSync(join(OUT, 'near', f));
  writeFileSync(join(OUT, `${id}.job.json`), JSON.stringify({ id, anchor: entry.anchor, materials: (json.materials ?? []).map((m) => look(m.name ?? '')), bars: mine }));
  const said = JSON.parse(run(PACK, [glb, join(OUT, `${id}.job.json`), OUT]));

  // the bars' files, zipped; the list the game reads: what it needs to know of a bar before it fetches it
  const list = [];
  let bytes = 0;
  for (const k of said.bars) {
    const raw = join(OUT, 'near', `${id}.${k.id}.raw`), z = gzipSync(readFileSync(raw), { level: 9 });
    rmSync(raw);
    writeFileSync(join(OUT, 'near', `${id}.${k.id}.bin`), z);
    k.bytes = z.length;
    bytes += z.length;
    list.push({ id: k.id, bounds: k.bounds.map((v) => +v.toFixed(2)), box: k.box, sphere: k.sphere, file: `near/${id}.${k.id}.bin`, tris: k.tris, far: k.far, bytes: k.bytes, gpu: k.gpu });
  }
  writeFileSync(join(OUT, 'near', `${id}.json`), JSON.stringify(list));
  // (zipped, not rounded: the walls and roofs stay to the bit what the script wrote)
  const body = gzipSync(readFileSync(join(OUT, `${id}.glb`)), { level: 9 });
  writeFileSync(join(OUT, `${id}.glb.gz`), body);
  const sorted = [...said.bars].sort((x, y) => y.bytes - x.bytes), worst = {};
  for (const k of said.bars) for (const [n, v] of Object.entries(k.worst)) worst[n] = Math.max(worst[n] ?? 0, v);
  if (!quiet) {
    console.log(`${id}: ${mb(file.length)} -> ${mb(body.length)} (${mb(said.glb)} unzipped) + ${mb(bytes)} in ${list.length} files; the list ${kb(statSync(join(OUT, 'near', `${id}.json`)).size)}`);
    console.log(`  a bar: median ${kb(sorted[sorted.length >> 1].bytes)}, largest ${sorted.slice(0, 3).map((k) => `${k.id} ${kb(k.bytes)} (${k.tris} triangles, ${mb(k.gpu)} on the GPU)`).join(', ')}`);
    console.log(`  showing from afar: ${said.bars.reduce((s, k) => s + k.far, 0)} of ${said.bars.reduce((s, k) => s + k.tris, 0)} triangles`);
    console.log(`  large and plain, left in the model to be seen from anywhere: ${said.stays} triangles`);
    console.log(`  worst rounding: ${worst.pos.toFixed(3)} mm, ${worst.nrm.toFixed(3)} degrees, ${worst.uv.toFixed(2)} texel of 1024 (${worst.uvLong.toFixed(2)} on pieces over 3 repeats long), ${worst.col.toFixed(2)} of 255 in colour`);
  }
  if (args.includes('--table')) console.table(said.bars.map(({ id, bytes, raw, tris, far, verts, gpu, shapes, copies, step }) => ({ id, bytes, raw, tris, far, verts, gpu, shapes, copies, step: +step.toFixed(3) })));

  if (live) {
    // the bars' files first, then the list, then the model without them: whoever loads in between misses nothing
    mkdirSync(join(V1, 'near'), { recursive: true });
    mkdirSync(FULL, { recursive: true });
    const put = (a, b) => { copyFileSync(a, `${b}.tmp`); renameSync(`${b}.tmp`, b); };
    const write = (bytes, b) => { writeFileSync(`${b}.tmp`, bytes); renameSync(`${b}.tmp`, b); };
    if (glb !== join(FULL, `${id}.glb`)) put(glb, join(FULL, `${id}.glb`));
    for (const k of list) put(join(OUT, k.file), join(V1, k.file));
    const index = join(V1, 'near/index.json'), all = existsSync(index) ? JSON.parse(readFileSync(index, 'utf8')) : {};
    write(JSON.stringify({ ...all, [id]: list }), index);
    write(body, join(V1, `${id}.glb`));
    // (a bar that is no more leaves no file)
    const now = new Set(list.map((k) => k.file.slice(5)));
    for (const f of readdirSync(join(V1, 'near'))) if (f.startsWith(`${id}.`) && f.endsWith('.bin') && !now.has(f)) rmSync(join(V1, 'near', f));
    for (const v of ['low', 'col']) {
      const s = join(ROOT, `pipeline/cache/barkit/out/${id}-${v}.glb`);
      if (!from && existsSync(s)) write(gzipSync(readFileSync(s), { level: 9 }), join(V1, `${id}-${v}.glb`));
    }
    if (!quiet) console.log(`  live: public/data/${data}/landmarks/${id}.glb and near/${id}.*; the complete one: models/model-full/${data}/landmarks/${id}.glb`);
  }
}
