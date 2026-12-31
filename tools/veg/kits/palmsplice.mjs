#!/usr/bin/env node
// The palms baked alone and put into the game's live tree files, the other trees' bytes left as they are (12 Dec 2026:
// a whole bake would carry other changes of the trees session's into the game with them).
//   node tools/veg/kits/palmsplice.mjs [--out=<dir>]   (default public/veg; src/veg/eden.gen.ts patched only there)
// It runs wasm/accra-trees' treebake on the palms only, dressed in their kits (tools/veg/kits/palmkit.py ->
// tools/veg/kits/<kit>), then:
//   eden.bin              the palms' geometries (the last two, in every part) replaced, their ranges and sizes with them
//   eden_twigs_*.webp     the kits' pictures laid over the palms' atlas blocks (25 and 26 coconut, 27 to 30 royal: its
//                         dying fronds in 29 and 30 since 12 Dec 2026)
//   eden_bark_*.webp      the palms' bark layers (8 and 9) replaced by the kits' barks, and the coconut's second bark
//                         (the Coconut Palm Pack's, 12 Dec 2026) laid on as one more layer after them (10)
//   src/veg/eden.gen.ts   the palms' sizes, their leaves' mean colour, from the kits, and the second bark's layer
// The live files are copied to <scratch>/palmsplice-backup/ first. Then the impostors: tools/veg/impbake.mjs.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { kitBark2, kitBlocks, kitLeaf, PALM_KITS, palmOpts, prepareKits } from './kits.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = resolve(arg('out', join(ROOT, 'public/veg')));
const LIVE = join(ROOT, 'public/veg');
const GEN = join(ROOT, 'src/veg/eden.gen.ts');
// the palms, in the order the bake keeps them (tools/veg/plants/kinds.json keep), their kits, their first atlas block
const PALMS = [{ id: 'palm', species: 10, kit: PALM_KITS.palm, block: 25 }, { id: 'royal', species: 11, kit: PALM_KITS.royal, block: 27 }]
  .map((p) => ({ ...p, n: kitBlocks(p.kit), bark2: kitBark2(p.kit) }));
for (const [i, p] of PALMS.entries()) {
  if (p.block % 8 + p.n > 8 || (PALMS[i + 1] && p.block + p.n > PALMS[i + 1].block) || p.block + p.n > 32) throw new Error(`${p.id}'s kit of ${p.n} blocks does not fit from block ${p.block}`);
}
const PARTS = ['canopy', 'crownMid', 'crownFar', 'trunkMid', 'trunkFar'];
const PER = { pos: 4, nrm: 4, card: 4, uv: 2, leaf: 4, ao: 4 };
const TYPED = { i16: Int16Array, i8: Int8Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array };

// ---- the palms baked alone
const tmp = join(tmpdir(), 'palmsplice');
rmSync(tmp, { recursive: true, force: true });
const inDir = join(tmp, 'in'), bake = join(tmp, 'out');
mkdirSync(join(inDir, 'kits'), { recursive: true });
const blocks = [];
for (const p of PALMS) {
  while (blocks.length < p.block) blocks.push(`${blocks.length} none`);
  blocks.push(`${blocks.length} kit ${p.kit}`);
  for (let i = 1; i < p.n; i++) blocks.push(`${blocks.length} kitpart`);
}
prepareKits(inDir, PALMS.map((p) => p.kit));
writeFileSync(join(inDir, 'blocks.txt'), blocks.join('\n') + '\n');
writeFileSync(join(inDir, 'barks.txt'), [...PALMS.map((p) => `kit ${p.kit}`), ...PALMS.filter((p) => p.bark2).map((p) => `kit ${p.kit} bark2`)].join('\n') + '\n');
// (each with its playground preset's options: tools/veg/plants/palms, tools/veg/palmopts.ts)
const palmLines = await Promise.all(PALMS.map(async (p) => [p.id, p.block, p.species, 0, 0, 'palm', ...(await palmOpts(p.id))].join(' ')));
writeFileSync(join(inDir, 'models.txt'), palmLines.join('\n') + '\n');
const crate = join(ROOT, 'wasm/accra-trees');
execFileSync('cargo', ['build', '--release', '--bin', 'treebake'], { cwd: crate, stdio: 'inherit' });
execFileSync(join(crate, '../target/release/treebake'), [bake, inDir], { stdio: 'inherit' });

// ---- the live files kept
const backup = join(process.env.SCRATCH ?? tmpdir(), 'palmsplice-backup');
mkdirSync(backup, { recursive: true });
for (const f of ['eden.bin', 'eden_twigs_col.webp', 'eden_twigs_nrm.webp', 'eden_bark_col.webp', 'eden_bark_nrm.webp']) {
  if (!existsSync(join(backup, f))) cpSync(join(LIVE, f), join(backup, f));
}
if (!existsSync(join(backup, 'eden.gen.ts'))) cpSync(GEN, join(backup, 'eden.gen.ts'));

// ---- the container: the last two geometries of every part replaced
const read = (buf) => {
  const n = buf.readUInt32LE(4), meta = JSON.parse(buf.subarray(8, 8 + n).toString());
  const start = 8 + n + ((8 - ((8 + n) % 8)) % 8);
  const sec = {};
  for (const [k, s] of Object.entries(meta.sections)) {
    const b = buf.subarray(start + s.offset, start + s.offset + s.length);
    sec[k] = { dtype: s.dtype, a: new TYPED[s.dtype](b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) };
  }
  return { meta, sec };
};
const live = read(gunzipSync(readFileSync(join(LIVE, 'eden.bin'))));
const ours = read(readFileSync(join(bake, 'trees.acr')));
const G = live.meta.species.length, first = G - PALMS.length;
if (live.meta.species.slice(first).map((s) => s.name).join() !== PALMS.map((p) => p.id).join()) throw new Error('the live palms are not the last geometries');
const out = {}, ranges = {};
for (const part of PARTS) {
  const r = live.meta.ranges[part], idx = live.sec[`${part}_idx`].a;
  const cut = r[2 * first];
  let base = Infinity;
  for (let i = cut; i < idx.length; i++) base = Math.min(base, idx[i]);
  for (let i = 0; i < cut; i++) if (idx[i] >= base) throw new Error(`${part}: the palms' vertices are not the last`);
  const verts = base + ours.sec[`${part}_pos`].a.length / 4;
  for (const [k, s] of Object.entries(live.sec)) {
    if (!k.startsWith(part + '_')) continue;
    const suf = k.slice(part.length + 1), o = ours.sec[k].a;
    if (suf === 'idx') {
      const T = verts > 65535 ? Uint32Array : Uint16Array, a = new T(cut + o.length);
      a.set(idx.subarray(0, cut));
      for (let i = 0; i < o.length; i++) a[cut + i] = o[i] + base;
      out[k] = { dtype: verts > 65535 ? 'u32' : 'u16', a };
    } else {
      const keep = base * PER[suf], a = new s.a.constructor(keep + o.length);
      a.set(s.a.subarray(0, keep));
      a.set(o, keep);
      out[k] = { dtype: s.dtype, a };
    }
  }
  const ro = ours.meta.ranges[part];
  ranges[part] = [...r.slice(0, 2 * first), ...ro.map((v, i) => (i % 2 ? v : v + cut))];
}
const species = [...live.meta.species.slice(0, first), ...ours.meta.species];
const table = {}, blobs = [];
let off = 0;
for (const k of Object.keys(live.meta.sections)) {
  const b = Buffer.from(out[k].a.buffer, out[k].a.byteOffset, out[k].a.byteLength), pad = (8 - (b.length % 8)) % 8;
  table[k] = { offset: off, length: b.length, dtype: out[k].dtype, count: out[k].a.length };
  blobs.push(b, Buffer.alloc(pad));
  off += b.length + pad;
}
const meta = { ...live.meta, species, ranges, sections: table };
const header = Buffer.from(JSON.stringify(meta)), hpad = (8 - ((8 + header.length) % 8)) % 8, len = Buffer.alloc(4);
len.writeUInt32LE(header.length);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'eden.bin'), gzipSync(Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]), { level: 9 }));

// ---- the pictures: the kits' blocks and barks over the live ones (the atlas's bytes from its top row; a block i from
// the foot: x (i % 8) * 512, y (i / 8) * 512)
const gen = readFileSync(join(backup, 'eden.gen.ts'), 'utf8');
const barkOf = (id) => +gen.match(new RegExp(`name: '${id}', geo: \\d+, kind: -1, [^\\n]*?bark: (\\d+)`))[1];
const py = `
import sys, json, numpy as np
from PIL import Image
live, bake, out, palms = sys.argv[1], sys.argv[2], sys.argv[3], json.loads(sys.argv[4])
AW, AH, B = 4096, 2048, 512
for kind, q in (('col', 92), ('nrm', 90)):
    a = np.array(Image.open(f'{live}/eden_twigs_{kind}.webp').convert('RGBA'))
    n = np.frombuffer(open(f'{bake}/twigs_{kind}.rgba', 'rb').read(), np.uint8).reshape(AH, AW, 4)
    for p in palms:
        x0, r0 = (p['block'] % 8) * B, AH - (p['block'] // 8) * B - B
        a[r0:r0 + B, x0:x0 + p['n'] * B] = n[r0:r0 + B, x0:x0 + p['n'] * B]
    Image.fromarray(a, 'RGBA').save(f'{out}/eden_twigs_{kind}.webp', quality=q, alpha_quality=100, method=6, exact=True)
    s = np.array(Image.open(f'{live}/eden_bark_{kind}.webp').convert('RGB'))
    n = np.frombuffer(open(f'{bake}/bark_{kind}.rgba', 'rb').read(), np.uint8).reshape(-1, B, 4)
    for k, p in enumerate(palms):
        s[p['bark'] * B:(p['bark'] + 1) * B] = n[k * B:(k + 1) * B, :, :3]
    # (the second barks, after the palms' own in the bake: one more layer each on the live array)
    extra = [n[(len(palms) + j) * B:(len(palms) + j + 1) * B, :, :3] for j, p in enumerate([p for p in palms if p['bark2']])]
    s = np.concatenate([s] + extra, 0)
    Image.fromarray(s, 'RGB').save(f'{out}/eden_bark_{kind}.webp', quality=q, method=6)
`;
// (the royal palm's blocks were empty in the live atlas: they must still be)
const R = PALMS[1], rx = (R.block % 8) * 512, rr = 2048 - Math.floor(R.block / 8) * 512 - 512;
const check = `
import sys, numpy as np
from PIL import Image
a = np.array(Image.open(sys.argv[1]).convert('RGBA'))
print(int(a[${rr}:${rr + 512}, ${rx}:${rx + R.n * 512}, 3].max()))
`;
const uvpy = (code, args) => execFileSync('uv', ['run', '--no-project', '--with', 'pillow>=11.3', '--with', 'numpy', 'python', '-I', '-c', code, ...args], { encoding: 'utf8' });
const busy = +uvpy(check, [join(backup, 'eden_twigs_col.webp')]).trim();
if (busy > 0) throw new Error(`the atlas blocks ${R.block} to ${R.block + R.n - 1} are in use: the royal palm's kit would cover them`);
uvpy(py, [backup, bake, OUT, JSON.stringify(PALMS.map((p) => ({ ...p, bark: barkOf(p.id) })))]);
// (the second barks' layers: after the live array's own)
const layers = +uvpy(`import sys\nfrom PIL import Image\nprint(Image.open(sys.argv[1]).size[1] // 512)`, [join(backup, 'eden_bark_col.webp')]).trim();
PALMS.filter((p) => p.bark2).forEach((p, j) => { p.bark2.layer = layers + j; });

// ---- the tables: the palms' sizes, their leaves' mean (the kit's: its live fronds), no fruit drawn flat
const n3 = (a) => `[${a.map((v) => +(+v).toFixed(4)).join(', ')}]`;
let g = readFileSync(GEN, 'utf8');
for (const p of PALMS) {
  const s = ours.meta.species.find((x) => x.name === p.id);
  const trunk = s.trunk ?? Math.round(Math.max(0.25 * s.height, s.crown.centre[1] - s.crown.radii[1]) * 1000) / 1000;
  const geo = new RegExp(`  \\{ name: '${p.id}', height: [^\\n]*\\n`);
  if (!geo.test(g)) throw new Error(`eden.gen.ts: no geometry ${p.id}`);
  g = g.replace(geo, `  { name: '${p.id}', height: ${s.height}, trunk: ${trunk}, centre: ${n3(s.crown.centre)}, radii: ${n3(s.crown.radii)} },\n`);
  const mod = new RegExp(`(  \\{ name: '${p.id}', geo: \\d+, kind: -1, [^\\n]*?)fruit: \\[[^\\]]*\\], leaf: \\[[^\\]]*\\](?:, bark2: \\[[^\\]]*\\])? \\},\\n`);
  if (!mod.test(g)) throw new Error(`eden.gen.ts: no model ${p.id}`);
  g = g.replace(mod, `$1fruit: [0, 0, 0, 0], leaf: ${n3(kitLeaf(p.kit))}${p.bark2 ? `, bark2: ${n3([p.bark2.layer, p.bark2.vscale])}` : ''} },\n`);
}
// (the models' type with the second bark, as tools/veg/treebake.mjs writes it)
if (!g.includes('bark2?: readonly [number, number]')) {
  const t = 'leaf: readonly [number, number, number] }[] = [';
  if (!g.includes(t)) throw new Error('eden.gen.ts: the models\' type is not as it was');
  g = g.replace(t, 'leaf: readonly [number, number, number];\n  /** a second bark some of its trees wear (a palm\'s: its layer, the scale its picture is read at up the stem) */\n  bark2?: readonly [number, number] }[] = [');
}
if (OUT === LIVE) writeFileSync(GEN, g);
else writeFileSync(join(OUT, 'eden.gen.ts'), g);
for (const p of PALMS) {
  const s = ours.meta.species.find((x) => x.name === p.id);
  console.log(`palmsplice: ${p.id} ${s.height} m, ` + Object.entries(s.parts).map(([k, v]) => `${k} ${v.tris}`).join(', ') + ' tris');
}
console.log(`palmsplice: written to ${OUT}${OUT === LIVE ? ' and src/veg/eden.gen.ts' : ''}; the live files kept in ${backup}`);
