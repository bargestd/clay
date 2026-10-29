// Models from Sketchfab and the 3D Warehouse into game-ready glTF: cleaned, in metres, standing at the origin, with
// levels of detail, a picture of each, and its credits (tools/models/convert.py does the work in Blender).
//   node tools/models/convert.mjs <files, folders or zips...> [--out=models/converted] [--lods=15000,4000,1000]
//     [--tex=1024] [--length=4.4] [--turn=180] [--name=slug] [--weld=0.0005] [--fix-normals=auto|on|off] [--jobs=2]
//     [--ref=1] (also <slug>-ref.glb: the cleaned car before any level of detail, for blender/cars/fit_car.py; 0 = not)
// Reads .glb, .gltf, .fbx, .obj, .dae and .blend (and a .zip, .kmz or .rar holding one, and a COLLADA file however it is
// named); inside an archive it prefers glTF, then Blender, FBX, COLLADA and OBJ.
// SketchUp's own .skp cannot be read here (its format is closed; this Mac's SketchUp 2023 neither opens 2024+ files
// nor runs unattended): it says so and points at the model's COLLADA download on the 3D Warehouse.
// Writes <out>/<slug>/<slug>.glb, <slug>-lod1.glb, ..., <slug>-sheet.jpg, report.json, and <out>/index.json.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const inputs = argv.filter((a) => !a.startsWith('--'));
const out = resolve(ROOT, opt('out', 'models/converted'));
const BLENDER = opt('blender', '/Applications/Blender.app/Contents/MacOS/Blender');
const READS = new Set(['.glb', '.gltf', '.fbx', '.obj', '.dae', '.blend']);
if (!inputs.length) {
  console.log('usage: node tools/models/convert.mjs <files, folders or zips...> [--out=] [--lods=15000,4000,1000] [--tex=1024] [--length=] [--turn=] [--name=]');
  process.exit(1);
}
if (!existsSync(BLENDER)) { console.error(`no Blender at ${BLENDER} (--blender=path)`); process.exit(1); }

/** a file's first bytes */
function head(p, n = 2048) {
  const fd = openSync(p, 'r'), b = Buffer.alloc(n);
  const k = readSync(fd, b, 0, n, 0);
  closeSync(fd);
  return b.subarray(0, k);
}
const slug = (s) => s.replace(/\+/g, ' ').replace(/\(\d+\)/g, '').replace(/\.[a-z0-9]+$/i, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** the model to read from an input: [path, name] or a reason it cannot be read */
function resolveInput(p) {
  const e = extname(p).toLowerCase(), name = opt('name', '') || slug(basename(p));
  const h = head(p);
  if (e === '.skp') {
    const v = h.toString('latin1').replace(/\0/g, '').match(/\{(\d+)\.\d+\.\d+\}/);
    return { skip: `SketchUp ${v ? '20' + v[1] : ''} file: SketchUp's format cannot be read here. Download the same model's "Collada File" from the 3D Warehouse (or open it in SketchUp ${v ? '20' + v[1] : ''} and export COLLADA or FBX), then convert that` };
  }
  const zip = h.subarray(0, 2).toString() === 'PK', rar = h.subarray(0, 4).toString() === 'Rar!';
  if (zip || rar) {
    const dir = join(out, '_src', name);
    mkdirSync(dir, { recursive: true });
    // (a RAR through macOS's own bsdtar)
    if (zip) execFileSync('unzip', ['-o', '-q', p, '-d', dir]);
    else execFileSync('bsdtar', ['-xf', p, '-C', dir]);
    const all = [];
    const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else all.push(q); } };
    walk(dir);
    const pick = ['.glb', '.gltf', '.blend', '.fbx', '.dae', '.obj'].map((x) => all.filter((f) => extname(f).toLowerCase() === x && !basename(f).startsWith('._')).sort((a, b) => statSync(b).size - statSync(a).size)[0]).find(Boolean);
    return pick ? { path: pick, name } : { skip: `${zip ? 'zip' : 'rar'} with no model in it` };
  }
  const text = h.toString('utf8');
  if (/<COLLADA/i.test(text)) {
    if (e === '.dae') return { path: p, name };
    // (a COLLADA file under another name: the 3D Warehouse's download saved as .zip)
    const dir = join(out, '_src', name);
    mkdirSync(dir, { recursive: true });
    const q = join(dir, `${name}.dae`);
    execFileSync('cp', [p, q]);
    return { path: q, name };
  }
  if (READS.has(e)) return { path: p, name };
  return { skip: `not a model this reads (${e || 'no extension'})` };
}

/** the credits a Sketchfab glb carries (asset.extras), and a COLLADA file's authors */
function creditsOf(p) {
  const e = extname(p).toLowerCase();
  try {
    if (e === '.glb') {
      const b = readFileSync(p);
      const len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString());
      const x = j.asset?.extras ?? {};
      return { title: x.title ?? '', author: x.author ?? '', licence: x.license ?? '', source: x.source ?? '' };
    }
    if (e === '.dae') {
      const t = head(p, 8192).toString('utf8');
      const authors = [...t.matchAll(/<author>([^<]+)<\/author>/g)].map((m) => m[1].trim());
      const tool = t.match(/<authoring_tool>([^<]+)</)?.[1] ?? '';
      return { title: '', author: [...new Set(authors)].join(', '), licence: /SketchUp/i.test(tool) ? '3D Warehouse General Model License (Trimble): not CC; check before shipping' : '', source: '' };
    }
  } catch { /* none */ }
  return { title: '', author: '', licence: '', source: '' };
}

/** real lengths (m) of the vehicles common in Accra, by what a file's name says: a model off by more than 8% (other
 *  units, or drawn at another size) is scaled to it. `--length` overrides */
const KNOWN = [
  [/corolla/, 4.63, 'Toyota Corolla (E210)'], [/2008.*yaris/, 3.83, '2008 Toyota Yaris S hatchback'], [/yaris/, 4.14, 'Toyota Yaris'],
  [/tacoma/, 5.29, 'Toyota Tacoma double cab'], [/voxy/, 4.71, 'Toyota Voxy'], [/rav-?4/, 4.6, 'Toyota RAV4'],
  [/tucson|ix35/, 4.41, 'Hyundai ix35 (Tucson)'], [/accent/, 4.37, 'Hyundai Accent'], [/veloster/, 4.24, 'Hyundai Veloster'],
  [/accord/, 4.86, 'Honda Accord (2016)'], [/2022.*civic/, 4.67, 'Honda Civic (2022)'], [/civic/, 4.63, 'Honda Civic (2016)'],
  [/cr-?v.*hybrid/, 4.62, 'Honda CR-V Hybrid (2021)'], [/cr-?v/, 4.53, 'Honda CR-V (2013)'],
  [/sprinter/, 6.94, 'Mercedes Sprinter, long'],
  [/hilux/, 5.33, 'Toyota Hilux double cab'], [/hiace.*commuter|commuter.*hiace|hiace.*h200/, 5.38, 'Toyota HiAce Commuter, long'],
  [/hiace/, 4.84, 'Toyota HiAce'], [/prius/, 4.46, 'Toyota Prius (XW30)'], [/frontier/, 5.22, 'Nissan Frontier crew cab'],
  [/elantra/, 4.53, 'Hyundai Elantra'], [/sonata/, 4.86, 'Hyundai Sonata'], [/camry/, 4.85, 'Toyota Camry'],
  [/g-?class|g-?wagon/, 4.66, 'Mercedes G-Class'], [/c-?300|c-?class/, 4.69, 'Mercedes C-Class'], [/octavia/, 4.67, 'Skoda Octavia'],
  [/defender/, 4.76, 'Land Rover Defender'], [/land-?cruiser/, 4.95, 'Toyota Land Cruiser'],
  [/i30.*(estate|wagon|cw)/, 4.49, 'Hyundai i30 estate'], [/i30/, 4.30, 'Hyundai i30'], [/q7/, 5.05, 'Audi Q7 (2015)'],
  [/cyber-?truck/, 5.68, 'Tesla Cybertruck'],
];

function run(job) {
  return new Promise((res) => {
    const dir = join(out, job.name);
    const credits = creditsOf(job.path);
    const a = ['-b', '--factory-startup', '--python', join(HERE, 'convert.py'), '--', '--in', job.path, '--out', dir, '--name', job.name,
      '--lods', opt('lods', '15000,4000,1000'), '--tex', opt('tex', '1024'), '--weld', opt('weld', '0.0005'), '--fix-normals', opt('fix-normals', 'auto'),
      '--credits', JSON.stringify(credits), '--symmetry', opt('symmetry', '0'), '--tol', opt('tol', '0.006,0.012,0.025,0.04'), '--ref', opt('ref', '1')];
    if (opt('length', '')) a.push('--length', opt('length', ''));
    else {
      const k = KNOWN.find(([re]) => re.test(job.name));
      if (k) a.push('--expect', String(k[1]), '--expect_label', k[2]);
    }
    if (opt('turn', '')) a.push('--turn', opt('turn', ''));
    const t0 = Date.now();
    const p = spawn(BLENDER, a, { stdio: ['ignore', 'pipe', 'pipe'] });
    let report = null, tail = '';
    p.stdout.on('data', (d) => {
      for (const line of d.toString().split('\n')) {
        if (line.startsWith('REPORT ')) report = JSON.parse(line.slice(7));
        else if (/^\[\s*\d/.test(line)) console.log(`  ${job.name}: ${line}`);
        if (line.trim()) tail = (tail + '\n' + line).slice(-1500);
      }
    });
    p.stderr.on('data', (d) => { tail = (tail + '\n' + d.toString()).slice(-1500); });
    p.on('close', (code) => {
      if (!report) console.error(`  ${job.name}: FAILED (exit ${code})\n${tail}`);
      res({ ...job, credits, seconds: Math.round((Date.now() - t0) / 1000), report, error: report ? undefined : tail.slice(-600) });
    });
  });
}

// ---- the inputs
const files = [];
for (const i of inputs) {
  const p = resolve(i);
  if (!existsSync(p)) { console.error(`no such file: ${i}`); continue; }
  if (statSync(p).isDirectory()) for (const f of readdirSync(p)) { if (!f.startsWith('._') && !statSync(join(p, f)).isDirectory()) files.push(join(p, f)); }
  else files.push(p);
}
mkdirSync(out, { recursive: true });
const jobs = [], skipped = [];
for (const f of files) {
  const r = resolveInput(f);
  if (r.skip) { skipped.push({ file: basename(f), why: r.skip }); console.log(`skip ${basename(f)}: ${r.skip}`); }
  else jobs.push({ file: basename(f), path: r.path, name: r.name });
}
// (two Blenders at a time by default: decimating a million triangles takes a core and a few GB)
const results = [];
const n = Math.max(1, Number(opt('jobs', 2)));
let next = 0;
await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => {
  while (next < jobs.length) {
    const j = jobs[next++];
    console.log(`convert ${j.file} -> ${j.name}`);
    results.push(await run(j));
  }
}));

// ---- the index
const idxPath = join(out, 'index.json');
const old = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : { models: {} };
for (const r of results) {
  old.models[r.name] = r.report
    ? { from: r.file, credits: r.credits, size_m: r.report.size_m, source_triangles: r.report.source?.triangles, files: r.report.files, ref: r.report.ref, warnings: r.report.warnings, sheet: `${r.name}/${r.report.sheet ?? ''}` }
    : { from: r.file, error: r.error };
}
old.skipped = [...(old.skipped ?? []).filter((s) => !skipped.some((k) => k.file === s.file)), ...skipped];
writeFileSync(idxPath, JSON.stringify(old, null, 2));
console.log('\nmodel'.padEnd(34) + 'size (m)'.padEnd(22) + 'source tris'.padEnd(14) + 'levels (tris)');
for (const r of results) {
  if (!r.report) { console.log(`${r.name.padEnd(33)} FAILED`); continue; }
  const s = r.report;
  console.log(`${r.name.padEnd(33)} ${s.size_m.map((x) => x.toFixed(2)).join(' x ').padEnd(21)} ${String(s.source.triangles).padEnd(13)} ${s.files.map((f) => `${f.triangles} (${Math.round(f.bytes / 1024)} kB)`).join(', ')}${s.warnings.length ? '  ! ' + s.warnings.join('; ') : ''}`);
}
console.log(`\n${results.filter((r) => r.report).length} converted, ${results.filter((r) => !r.report).length} failed, ${skipped.length} skipped -> ${out}`);
