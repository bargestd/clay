// The models of what grows (plants, the rivers' plants): the TypeScript that made them until 25 Dec 2026 (taken from git
// at COMMIT) against the Rust that does now (wasm/accra-sea/src/seamodels.rs), number for number, and how long each takes to make them all.
//   node tools/sea/modelcheck.mjs [--bench]
import { rolldown } from 'rolldown';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, COMMIT = 'b5d1f4cc', BENCH = process.argv.includes('--bench');
const out = mkdtempSync(join(tmpdir(), 'modelcheck-'));
const has = (p) => { try { execFileSync('git', ['cat-file', '-e', `${COMMIT}:${relative(ROOT, p)}`], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; } };
const old = {
  name: 'old', resolveId(id, from) {
    if (!from || !id.startsWith('.')) return null;
    const base = join(dirname(from.replace('\0old:', '')), id);
    for (const p of [base, `${base}.ts`, join(base, 'index.ts')]) if (p.startsWith(join(ROOT, 'src')) && has(p)) return `\0old:${p}`;
    return null;
  },
  load(id) {
    if (!id.startsWith('\0old:')) return null;
    let code = execFileSync('git', ['show', `${COMMIT}:${relative(ROOT, id.slice(5))}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
    // (its makers, which it kept to itself)
    if (id.endsWith('/seaLife/models.ts')) code += '\nexport { PLANT_MAKERS };';
    return { code, moduleType: id.endsWith('.js') ? 'js' : 'ts' };
  },
};
const build = async (name, plugins, code) => {
  const at = join(ROOT, 'src', 'modelcheck.ts');
  const b = await rolldown({ input: at, platform: 'node', logLevel: 'silent', transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"', __EDITOR__: 'true' } }, plugins: [{ name: 'entry', resolveId: (id) => (id === at ? id : null), load: (id) => (id === at ? { code, moduleType: 'ts' } : null) }, ...plugins] });
  await b.write({ file: join(out, `${name}.mjs`), format: 'esm', codeSplitting: false });
  return import(join(out, `${name}.mjs`));
};
let bad = 0, numbers = 0, models = 0, tris = 0;
try {
  const was = await build('was', [old], "export * from './render/seaLife/models';\nexport { riverPlantModels, RIVER_PLANTS } from './render/fountain/riverModels';\nexport { PLANTS } from './render/seaLife/species';");
  const { SeaModel, default: init } = await import(join(ROOT, 'src/wasm/sea/accra_sea.js'));
  await init({ module_or_path: readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm')) });
  const GROWS = ['seagrass', 'sargassum', 'ulva', 'seafan', 'seawhip', 'sponge', 'tapegrass', 'spongeLobe'];
  const sway = (id) => was.PLANTS.find((p) => p.id === id).sway;
  const same = (what, a, m) => {
    models++; tris += a.tris;
    if (!Object.is(a.top, m.top())) { bad++; console.log(`DIFFERS ${what}: top ${a.top} / ${m.top()}`); }
    for (const k of ['pos', 'nrm', 'col', 'ext', 'idx']) {
      const x = a[k] ?? [], y = m[k]();
      numbers += x.length;
      let at = x.length === y.length ? -1 : 0, many = 0;
      for (let i = 0; i < Math.min(x.length, y.length); i++) if (!Object.is(x[i], y[i])) { if (!many++) at = i; }
      if (at >= 0) { bad++; console.log(`DIFFERS ${what} ${k}: ${x.length} / ${y.length} numbers, ${many} of them other, the first ${at}: ${x[at]} / ${y[at]}`); }
    }
    m.free();
  };
  const theirs = (id, lod) => { const g = was.PLANT_MAKERS[id](lod).done(), s = sway(id); for (let v = 0; v < g.ext.length; v += 4) g.ext[v] = Math.round(g.ext[v] * s); return g; };
  GROWS.forEach((id, k) => { for (const lod of [0, 1, 2]) same(`${id} ${lod}`, theirs(id, lod), SeaModel.plant(k, lod, sway(id))); });
  was.riverPlantModels().forEach((g, k) => same(was.RIVER_PLANTS[k], g, SeaModel.plant(8 + k, 0, [0.5, 0.45, 0.15, 0.15][k])));
  console.log(`${models} models, ${tris} triangles, ${numbers} numbers: ${bad ? `${bad} DIFFER` : 'the same to the bit'}`);
  if (BENCH) {
    const read = (m) => { m.pos(); m.nrm(); m.col(); m.ext(); m.idx(); m.free(); };
    const all = {
      TypeScript: () => { for (const id of GROWS) for (const l of [0, 1, 2]) theirs(id, l); was.riverPlantModels(); },
      Rust: () => { for (let k = 0; k < 12; k++) for (const l of k < 8 ? [0, 1, 2] : [0]) read(SeaModel.plant(k, l, 0.5)); },
    };
    // (made once a session: what the first time costs counts, then the middle one of forty)
    for (const [name, make] of Object.entries(all)) { const ms = Array.from({ length: 40 }, () => { const t = performance.now(); make(); return performance.now() - t; }), first = ms[0]; ms.sort((a, b) => a - b); console.log(`  ${name.padEnd(10)} all of them: ${ms[20].toFixed(2)} ms (the first, already warm from the check, ${first.toFixed(2)})`); }
  }
} finally { rmSync(out, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
