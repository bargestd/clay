// node tools/sea/rivercheck.mjs [worlds, 60] [--bench]: what is in a river besides its water, laid out in Rust (wasm/accra-sea/src/river_life.rs)
// against the TypeScript it replaced (src/render/fountain/riverLife.ts as committed before the port), over rivers built by the fountain's own
// build: straight and winding, narrow and wide, banks with handles moved, two nodes on one spot, every setting high, low, off and hidden, each kind
// of fish and of reed, the caps of each preset. The rocks, every plant and every fish: to the bit. --bench: the same worlds timed both ways.
import { rolldown } from 'rolldown';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, COMMIT = 'b5d1f4cc', WORLDS = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a))) || 60, BENCH = process.argv.includes('--bench');
const out = mkdtempSync(join(tmpdir(), 'rivercheck-'));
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
    // (changed since: no shoal's fish swim over the water, nor with its belly in the bed, 25 Dec 2026)
    if (id.endsWith('/seaLayout.ts')) { const a = 'oy * Math.min(ext * flat, bob + 0.3)'; if (code.split(a).length !== 2) throw new Error(`seaLayout.ts: ${a}`); code = code.replace(a, () => 'Math.min(Math.max(oy * Math.min(ext * flat, bob + 0.3), bedMax + 0.02 + 0.15 + 0.2 * len + bob - cy), w.level - (w.kind ? 0.1 : 0.35) - 0.15 - 0.2 * len - bob - cy)'); }
    return { code, moduleType: 'ts' };
  },
};
const CODE = "export * from './render/fountain/riverLife';\nexport { build, BUILD_QUALITY } from './render/fountain/vendor/river/build';\nexport { RIVER_DEFAULTS } from './data/rivers';\nexport { FISH } from './render/seaLife/species';";
const made = async (name, plugins) => {
  const at = join(ROOT, 'src', 'rivercheck.ts');
  const b = await rolldown({ input: at, platform: 'node', logLevel: 'silent', transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"', __EDITOR__: 'true' } }, plugins: [{ name: 'entry', resolveId: (id) => (id === at ? id : null), load: (id) => (id === at ? CODE : null) }, ...plugins] });
  await b.write({ file: join(out, `${name}.mjs`), format: 'esm', codeSplitting: false });
  return import(join(out, `${name}.mjs`));
};
let bad = 0, numbers = 0;
const same = (what, a, b) => {
  if (a.length !== b.length) { if (++bad < 12) console.log(`DIFFERS ${what}: ${a.length} / ${b.length} numbers`); return; }
  numbers += a.length;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) { if (++bad < 12) console.log(`DIFFERS ${what}, number ${i}: ${a[i]} / ${b[i]}`); return; }
};
/** a fish's last number as it is put now: species + 64 x role (it was + 16 x) */
const asNow = (r) => { const a = r.slice(); for (let o = 15; o < a.length; o += 16) a[o] = (a[o] % 16) + 64 * Math.floor(a[o] / 16); return a; };
try {
  const [was, now] = await Promise.all([made('was', [old]), made('now', [])]);
  await now.riverLifeReady(readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm')));
  for (const id of was.LIFE_FISH) { const a = was.FISH.find((f) => f.id === id), b = now.FISH.find((f) => f.id === id); for (const k of ['len', 'spacing', 'speed', 'wander', 'over', 'group', 'water', 'habit']) if (`${a[k]}` !== `${b[k]}`) { bad++; console.log(`${id}: its ${k} was changed since: ${a[k]} / ${b[k]}`); } }
  let seed = 20261225;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), pick = (a) => a[Math.floor(rnd() * a.length)], within = (a, b) => a + (b - a) * rnd();
  const CAPS = [{ range: 60, cap: 200, fishCap: 6 }, { range: 90, cap: 6000, fishCap: 160 }, { range: 140, cap: 40000, fishCap: 400 }];
  const n = { rocks: 0, plants: 0, cells: 0, fish: 0, groups: 0 }, ms = { was: [], now: [] };
  for (let w = 0; w < WORLDS; w++) {
    const wide = pick([1.2, 3, 7, 14]), rivers = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, r) => {
      let x = within(-30, 30), z = -110 + r * 20, turn = within(-0.8, 0.8);
      const nodes = Array.from({ length: pick([1, 2, 3, 6, 11]) }, (_, k) => {
        if (k && rnd() > 0.06) { turn += within(-0.7, 0.7); x += Math.sin(turn) * within(6, 34); z += Math.max(3, Math.cos(turn) * within(6, 34)); }
        return { x, z, wl: wide * within(0.6, 1.5), wr: wide * within(0.6, 1.5), depth: within(0.3, 3.5), ...(rnd() < 0.25 ? { al: within(-9, 9) } : {}), ...(rnd() < 0.25 ? { ar: within(-9, 9) } : {}) };
      });
      const lot = (hi) => pick([0, hi * 0.1, hi * 0.4, hi]), shown = () => rnd() > 0.08;
      return { id: `r-${w}-${r}é`, name: 'River', nodes, settings: { ...now.RIVER_DEFAULTS, rocks: lot(30), rockSize: within(0.3, 2), rockOut: rnd(), weed: lot(160), weedSize: within(0.5, 2), reeds: lot(400), reedKind: pick(['reeds', 'papyrus', 'mixed']),
        reedSize: within(1, 3.5), lilies: lot(60), lilyFlowers: rnd(), fish: lot(20), fishKind: pick(['mixed', 'mixed', 'tilapia', 'catfish', 'mudfish']), flow: within(0.2, 2), showRocks: shown(), showWeed: shown(), showReeds: shown(), showLilies: shown(), showFish: shown() } };
    });
    const world = { rivers, rocks: [{ id: 'own', x: 0, z: 0, r: 1, h: 1 }] }, q = pick(CAPS);
    const flat = (l) => l.flatMap((r) => [r.x, r.z, r.r, r.h]);
    let t = performance.now();
    const a = was.riverRocks(world);
    let ta = performance.now() - t;
    t = performance.now();
    const k = now.lifeOf(world);
    let tb = performance.now() - t;
    same(`world ${w}: the rocks`, flat(a), flat(k.rocks));
    if (`${a.map((r) => r.id)}` !== `${k.rocks.map((r) => r.id)}`) { bad++; console.log(`world ${w}: the rocks' names`); }
    const b = now.build({ rivers, rocks: k.rocks }, now.BUILD_QUALITY.low);
    t = performance.now();
    const la = was.riverLife({ rivers, rocks: a }, b, q);
    ta += performance.now() - t; t = performance.now();
    const lb = k.life(b, q);
    tb += performance.now() - t;
    k.free();
    // (the first few warm both up)
    if (w >= 5) { ms.was.push(ta); ms.now.push(tb); }
    same(`world ${w}: how many`, [la.plants, la.groups, la.cells.length, la.fish.length], [lb.plants, lb.groups, lb.cells.length, lb.fish.length]);
    la.cells.forEach((c, i) => { const d = lb.cells[i]; if (!d) return; same(`world ${w}, cell ${i}`, [c.kind, c.x, c.z], [d.kind, d.x, d.z]); same(`world ${w}, cell ${i}'s plants`, c.inst, d.inst); });
    la.fish.forEach((c, i) => { const d = lb.fish[i]; if (!d) return; same(`world ${w}, the ${was.FISH[c.sp].id}`, [c.sp, ...asNow(c.inst)], [d.sp, ...d.inst]); n.fish += c.inst.length / 16; });
    n.rocks += a.length; n.plants += la.plants; n.cells += la.cells.length; n.groups += la.groups;
  }
  console.log(`${WORLDS} worlds: ${n.rocks} rocks, ${n.plants} plants in ${n.cells} cells, ${n.fish} fish in ${n.groups} groups, ${numbers.toLocaleString('en')} numbers: ${bad ? `${bad} DIFFER` : 'the same to the bit'}`);
  if (BENCH) { const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1]; console.log(`a world: TypeScript ${mean(ms.was).toFixed(3)} ms (median ${mid(ms.was).toFixed(3)}), Rust ${mean(ms.now).toFixed(3)} ms (median ${mid(ms.now).toFixed(3)})`); }
} finally { rmSync(out, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
