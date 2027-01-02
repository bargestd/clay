// The pictures fire and smoke are drawn with (src/game/blaze.ts, docs/research/vehicle-fire): three small fluids worked out once by tools/fire/bake (Rust) and packed here.
//   node tools/fire/build.mjs [--out=<folder for what is between>] [--only=pack] [--n=256]
// Writes public/fx/fire_a.ktx2, fire_b.ktx2 (light from six sides, how thick, how hot), fire_v.ktx2 (which way the gas went to the next picture), the first two again at half their size
// (Low, Medium), and fire.json (the time, the width and the height each picture stands for). The ball at --n=256 takes about ten minutes and 3 GB; the rest two.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const mid = arg('out', join(tmpdir(), 'firebake')), target = process.env.CARGO_TARGET_DIR ?? join(mid, 'target'), to = join(ROOT, 'public/fx'), crate = join(ROOT, 'tools/fire/bake');
mkdirSync(mid, { recursive: true }); mkdirSync(to, { recursive: true });
const run = (cmd, a, o = {}) => execFileSync(cmd, a, { stdio: ['ignore', 'pipe', 'inherit'], ...o });
run('cargo', ['build', '--release', '-j', '4'], { cwd: crate, env: { ...process.env, CARGO_TARGET_DIR: target } });
const bake = join(target, 'release/firebake');
if (arg('only', '') !== 'pack') for (const a of [['flame', mid, '--n=128', '--px=128'], ['puff', mid, '--n=128', '--px=128'], ['ball', mid, `--n=${arg('n', 256)}`, '--px=256']]) console.log(String(run(bake, a)).trim());
run(bake, ['pack', mid]); run(bake, ['pack', mid, '--half']);
const ktx = (out, pngs, o) => { run(join(ROOT, 'pipeline/cache/tools/basis_universal/bin/basisu'), ['-ktx2', '-tex_type', '2darray', '-mipmap', '-linear', ...o, '-output_file', join(to, out), ...pngs.map((p) => join(mid, p))]); console.log(out, `${(statSync(join(to, out)).size / 1e6).toFixed(2)} MB`); };
// (ETC1S at 150: at 90 its blocks showed with the camera inside the smoke; 255 is no better to the eye, UASTC is 10 MB)
for (const s of ['a', 'b']) { ktx(`fire_${s}.ktx2`, [`sheet_${s}0.png`, `sheet_${s}1.png`], ['-etc1s', '-q', '150', '-comp_level', '2']); ktx(`fire_${s}_half.ktx2`, [`sheet_${s}0_half.png`, `sheet_${s}1_half.png`], ['-etc1s', '-q', '150', '-comp_level', '2']); }
// (a way in two numbers: a block's two ends must be able to lie anywhere, so this one is UASTC)
ktx('fire_v.ktx2', ['sheet_v0.png', 'sheet_v1.png'], ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3', '-ktx2_zstandard_level', '18']);
const books = ['ball', 'puff', 'flame'].map((b) => JSON.parse(readFileSync(join(mid, `${b}.json`), 'utf8')));
writeFileSync(join(to, 'fire.json'), JSON.stringify({ reach: books[0].reach, books: books.flatMap((b) => [...b.time, ...b.wide, ...b.up]).map((v) => +v.toFixed(4)) }));
if (!arg('out', '')) rmSync(mid, { recursive: true, force: true });
