// The food court's clipped figs (Accra Mall's own, from Kobina's video), grown by Eden Tree as the city's are (30 Dec 2026: "pls use eden tree"): its generator (wasm/accra-trees,
// treebake), its photo leaves (tools/veg/gametwigs.py, the ceiba's twig) and a scanned bark. Their form is a preset of their own below: a short trunk that forks into steep limbs. The
// crown is then clipped as the gardeners there clip it: a card that reaches past the shape is pushed back in, none is cut.
//   node tools/mall/trees.mjs     -> public/mall/trees.bin (three trees, each near and mid), trees_twigs.webp, trees_bark.webp, trees_bark_nrm.webp
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fill, flat } from '../veg/plantopts.ts';
const ROOT = new URL('../..', import.meta.url).pathname, CRATE = join(ROOT, 'wasm/accra-trees');
const base = JSON.parse(readFileSync(join(ROOT, 'tools/veg/plants/presets/accra_ceiba_small.json'), 'utf8')), BARK = process.argv.find((a) => a.startsWith('--bark='))?.slice(7) ?? 'ph:bark_platanus';
/** metres to the top of what is grown, before it is clipped */
const TALL = 3.75;
const tree = (seed, limbs) => fill({ ...structuredClone(base), seed, type: 'deciduous',
  branch: { levels: 3, angle: { 1: 31, 2: 38, 3: 46 }, children: { 0: limbs, 1: 7, 2: 6 }, force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.012 },
    gnarliness: { 0: 0.05, 1: 0.13, 2: 0.14, 3: 0.08 }, length: { 0: 8.4, 1: 13.5, 2: 5.6, 3: 3.1 }, radius: { 0: 0.62, 1: 0.6, 2: 0.52, 3: 0.6 }, sections: { 0: 8, 1: 10, 2: 6, 3: 3 },
    segments: { 0: 12, 1: 8, 2: 5, 3: 3 }, start: { 1: 0.62, 2: 0.46, 3: 0.12 }, taper: { 0: 0.45, 1: 0.6, 2: 0.65, 3: 0.7 }, twist: { 0: 0.12, 1: 0.1, 2: 0, 3: 0 } },
  leaves: { ...base.leaves, count: 14, size: 1.7, start: 0.1 }, foot: { flare: 0.35, flareH: 0.8, lobes: 4, lobeAmp: 0.06, lobeSharp: 1.5, roots: 0, rootLen: 1, rootR: 0.2 }, trunk: { clear: 0 } });
const trees = [tree(411, 8), tree(1207, 7), tree(2293, 8)], tmp = mkdtempSync(join(tmpdir(), 'courttrees-')), dir = join(tmp, 'in'); mkdirSync(dir, { recursive: true });
try {
  const o = trees[0], lv = o.leaves, spec = { blocks: [{ name: 'fig', leaf: lv.set, tint: lv.tint, angle: lv.angle, count: lv.count, start: lv.start, size: lv.size, var: lv.sizeVariance, twig: o.branch.length[3] }], barks: [{ name: 'fig', bark: BARK }] };
  execFileSync('cargo', ['build', '--release', '--quiet', '--bin', 'treebake'], { cwd: CRATE, stdio: 'inherit' });
  const share = JSON.parse(execFileSync('python3', [join(ROOT, 'tools/veg/gametwigs.py'), dir, JSON.stringify(spec)], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim().split('\n').pop()).fig;
  writeFileSync(join(dir, 'blocks.txt'), '0 photo fig 0 -1\n'); writeFileSync(join(dir, 'barks.txt'), 'fig\n');
  writeFileSync(join(dir, 'models.txt'), trees.map((t, i) => [`fig${i}`, 0, 0, TALL, share, 'eden', ...flat(t)].join(' ')).join('\n') + '\n');
  process.stdout.write(execFileSync(join(CRATE, '../target/release/treebake'), [tmp, dir]).toString());
  mkdirSync(join(ROOT, 'public/mall'), { recursive: true });
  execFileSync('uv', ['run', '--offline', '--no-project', '--with', 'pillow', '--with', 'numpy', '--with', 'scipy', 'python', '-I', join(ROOT, 'tools/mall/trees.py'), tmp, join(ROOT, 'public/mall')], { stdio: 'inherit' });
} finally { rmSync(tmp, { recursive: true, force: true }); }
