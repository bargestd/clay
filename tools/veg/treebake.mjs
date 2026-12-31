// The game's trees (Kobina, 11 Dec 2026: "now let's get them in the game. I want to see the tree as I see them in the
// playground. all eden trees as well as the ones from ez tree"; "small, medium and large ... should control height too";
// "time to remove spiderbench trees from playground and game"). Every kind in tools/veg/plants/kinds.json at every size
// it has (extra small to extra large, tools/veg/plantsizes.py), grown by Eden Tree (wasm/accra-trees eden.rs) from the
// playground's presets, the colour kind once a size and worn in each of its ten looks, the bushes, and the palms
// (palm.rs); their twig cells the playground's photo leaves (tools/veg/gametwigs.py) and their barks its scans:
// (new names, so a page of another session's on the old files keeps working until this is live)
//   public/veg/eden.bin             every geometry, each part of all of them merged into one buffer (meta.ranges)
//   public/veg/eden_twigs_col.webp  the twig atlas, 4096 x 2048: the photo's colour (sRGB) and coverage
//   public/veg/eden_twigs_nrm.webp  its slopes (R G), the light through each leaf (B), a byte a leaflet (A)
//   public/veg/eden_bark_col.webp, eden_bark_nrm.webp   the scanned barks, a strip of 512 px layers
//   src/veg/eden.gen.ts            the geometries' measures, the models (a geometry in a look), the kinds and their
//                                   sizes in metres, and the pools the city's trees are dealt from
// A size's height: its preset grown to its skeleton, measured as the playground measures it (treebake --heights), times
// the kind's metres a unit (its `large` over its large preset's height): the sizes stand as tall as they do there.
// Then tools/veg/impbake.mjs for the impostors.
//   node tools/veg/treebake.mjs [--cards]     (--cards: only the playground's flowering cards, tools/veg/cards)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fill, flat } from './plantopts.ts';
import { kitBark2, kitBlocks, kitLeaf, PALM_KITS, palmOpts, prepareKits } from './kits/kits.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const CRATE = join(ROOT, 'wasm/accra-trees');
const OUT = join(ROOT, 'public/veg');
const KINDS = JSON.parse(readFileSync(join(ROOT, 'tools/veg/plants/kinds.json'), 'utf8'));
const SIZES = KINDS.sizes;                 // xsmall .. xlarge
const preset = (name) => fill(JSON.parse(readFileSync(join(ROOT, `tools/veg/plants/presets/${name}.json`), 'utf8')));
const leafSet = (o) => o.leaves.set ?? `ez:${o.leaves.type}`;
const barkSet = (o) => o.bark.set ?? `ez:${o.bark.type}`;
/** sRGB 0xRRGGBB to linear [r, g, b] */
const lin = (hex) => [16, 8, 0].map((s) => +(((((hex ?? 0xffffff) >> s) & 255) / 255) ** 2.2).toFixed(4));

const tmp = mkdtempSync(join(tmpdir(), 'treebake-'));
try {
  execFileSync('cargo', ['build', '--release', '--quiet', '--bin', 'treebake'], { cwd: CRATE, stdio: 'inherit' });
  const BIN = join(CRATE, '../target/release/treebake');
  const dir = join(tmp, 'in');
  execFileSync('mkdir', ['-p', dir]);

  // ---- the kinds' sizes: each preset's height as grown, and in metres
  const kinds = KINDS.kinds.map((k) => {
    const sizes = k.one ? [k.preset] : SIZES.map((z) => `${k.preset}_${z}`);
    return { ...k, presets: sizes.map((n) => { try { return { name: n, o: preset(n) }; } catch { return null; } }) };
  });
  const all = kinds.flatMap((k) => k.presets.filter(Boolean));
  writeFileSync(join(tmp, 'heights.txt'), all.map((p) => Array.from(flat(p.o)).join(' ')).join('\n') + '\n');
  const hs = execFileSync(BIN, ['--heights', join(tmp, 'heights.txt')]).toString().trim().split('\n').map(Number);
  all.forEach((p, i) => { p.units = hs[i]; });
  for (const k of kinds) {
    const ref = k.one ? k.presets[0] : k.presets[SIZES.indexOf('large')];
    k.mpu = k.large / ref.units;
    k.metres = k.presets.map((p) => (p ? +(p.units * k.mpu).toFixed(3) : 0));
  }

  // ---- the atlas blocks: a kind's own leaves (the colour kind: a block a look, one outline for all), then the palms
  const blocks = [], spec = [];
  const leafBlock = (name, o, flower) => {
    const lv = o.leaves;
    blocks.push(`${blocks.length} photo ${name} ${flower ? 1 : 0} ${name.startsWith('colour_') ? 0 : -1}`);
    spec.push({ name, leaf: leafSet(o), tint: lv.tint, angle: lv.angle, count: lv.count, start: lv.start, size: lv.size, var: lv.sizeVariance,
      twig: o.branch.length[o.branch.levels], ...(flower ? { flower: flower[0], heads: flower[1], bloom: flower[2] } : {}) });
    return blocks.length - 1;
  };
  for (const k of kinds) {
    const large = (k.one ? k.presets[0] : k.presets[SIZES.indexOf('large')]).o;
    if (k.looks) k.blocks = k.looks.map((look) => leafBlock(`colour_${look}`, preset(`accra_colour_${look}_large`), null));
    else k.blocks = [leafBlock(k.id, large, k.flower)];
  }
  // (a palm's kit, its pictures from a downloaded model (tools/veg/kits/palmkit.py), over two blocks or more side by side
  // in a row: the royal's four since 12 Dec 2026, its dying fronds in the last two, the palms session)
  for (const p of KINDS.keep) {
    p.kit = PALM_KITS[p.id];
    const n = kitBlocks(p.kit);
    while (blocks.length % 8 + n > 8) blocks.push(`${blocks.length} none`);
    p.block = blocks.length;
    blocks.push(`${blocks.length} kit ${p.kit}`);
    for (let i = 1; i < n; i++) blocks.push(`${blocks.length} kitpart`);
  }
  if (blocks.length > 32) throw new Error(`${blocks.length} atlas blocks: 32 fit`);

  // ---- the barks: a layer a scan (a kind's bark tint is the shader's, by model), then the palms' painted ones
  const barks = [...new Set(kinds.flatMap((k) => k.presets.filter(Boolean).map((p) => barkSet(p.o))))];
  const barkName = (set) => set.replace(/^\w+:/, '').replace(/\W/g, '_');
  for (const p of KINDS.keep) p.barkLayer = barks.length + KINDS.keep.indexOf(p);
  // (a palm's second bark, the coconut's from the Coconut Palm Pack (12 Dec 2026, the palms session): after the palms'
  // own, its layer and the scale its picture is read at up the stem in the model table, src/render/vegetation.ts)
  const bark2 = KINDS.keep.filter((p) => kitBark2(p.kit));
  for (const p of bark2) p.bark2 = [barks.length + KINDS.keep.length + bark2.indexOf(p), kitBark2(p.kit).vscale];

  // (the twig cards; it prints each block's stem share, which the crate sizes the cards by. Eight minutes of Python:
  // kept in the system's temporary folder under a hash of what they are made from, and used again while that holds)
  const cards = process.argv.includes('--cards');
  const twigSpec = JSON.stringify({ blocks: spec, barks: barks.map((b) => ({ name: barkName(b), bark: b })) });
  const cache = join(tmpdir(), 'treebake-cache', createHash('sha1').update(twigSpec).update(readFileSync(join(ROOT, 'tools/veg/gametwigs.py'))).digest('hex'));
  let share;
  if (!cards && existsSync(join(cache, 'share.json'))) {
    cpSync(cache, dir, { recursive: true });
    share = JSON.parse(readFileSync(join(cache, 'share.json'), 'utf8'));
    console.log(`treebake: the twig cells from ${cache}`);
  } else {
    const gt = execFileSync('python3', [join(ROOT, 'tools/veg/gametwigs.py'), dir, twigSpec],
      { stdio: ['ignore', 'pipe', 'inherit'], env: cards ? { ...process.env, GAMETWIGS_CARDS: '1' } : process.env, maxBuffer: 1 << 26 });
    if (cards) { console.log('treebake --cards: the playground\'s flowering cards written'); process.exit(0); }
    share = JSON.parse(gt.toString().trim().split('\n').pop());
    writeFileSync(join(dir, 'share.json'), JSON.stringify(share));
    rmSync(cache, { recursive: true, force: true });
    cpSync(dir, cache, { recursive: true });
  }
  writeFileSync(join(dir, 'blocks.txt'), blocks.join('\n') + '\n');
  writeFileSync(join(dir, 'barks.txt'), [...barks.map(barkName), ...KINDS.keep.map((p) => `kit ${p.kit}`), ...bark2.map((p) => `kit ${p.kit} bark2`)].join('\n') + '\n');
  prepareKits(dir, KINDS.keep.map((p) => p.kit));

  // ---- the geometries, and the models (a geometry worn in a look)
  const geos = [], models = [];
  const lines = [];
  for (const [ki, k] of kinds.entries()) {
    k.geo = [];
    k.presets.forEach((p, zi) => {
      if (!p) { k.geo.push(-1); return; }
      const key = k.one ? k.id : `${k.id}_${SIZES[zi]}`;
      const blockName = k.looks ? `colour_${k.looks[0]}` : k.id;
      lines.push([key, k.blocks[0], k.donor, k.metres[zi], share[blockName], 'eden', ...flat(p.o)].join(' '));
      k.geo.push(geos.length);
      geos.push({ key, kind: ki, size: k.one ? -1 : zi, bark: barks.indexOf(barkSet(p.o)), barkTint: lin(p.o.bark.tint) });
    });
  }
  for (const p of KINDS.keep) {
    lines.push([p.id, p.block, p.species, 0, 0, 'palm', ...(await palmOpts(p.id))].join(' '));
    p.geo = geos.length;
    geos.push({ key: p.id, kind: -1, size: -1, bark: p.barkLayer, barkTint: [1, 1, 1] });
  }
  writeFileSync(join(dir, 'models.txt'), lines.join('\n') + '\n');
  const log = execFileSync(BIN, [tmp, dir], { maxBuffer: 1 << 26 }).toString();
  process.stdout.write(log);

  // (the models: each kind's sizes; the colour kind's sizes in every look, its uv moved to the look's block)
  const blockUv = (b, base) => [((b % 8) - (base % 8)) * 2 * 256 / 4096, (Math.floor(b / 8) - Math.floor(base / 8)) * 2 * 256 / 2048];
  for (const [ki, k] of kinds.entries()) {
    k.models = [];
    for (const [li, look] of (k.looks ?? [null]).entries()) {
      const row = [];
      k.geo.forEach((g, zi) => {
        if (g < 0) { row.push(-1); return; }
        row.push(models.length);
        const G = geos[g];
        models.push({ name: look ? `${k.id}_${look}_${SIZES[zi]}` : G.key, geo: g, kind: ki, size: G.size, look: li,
          uv: blockUv(k.blocks[li], k.blocks[0]), block: k.blocks[li], bark: G.bark, barkTint: G.barkTint,
          flower: !look && k.flower ? k.flower[3] : 0, bloom: !look && k.flower ? k.flower[2] : [0, 0, 0], fruit: k.fruit ?? [0, 0, 0, 0] });
      });
      k.models.push(row);
    }
  }
  for (const p of KINDS.keep) {
    p.model = models.length;
    models.push({ name: p.id, geo: p.geo, kind: -1, size: -1, look: 0, uv: [0, 0], block: p.block, bark: geos[p.geo].bark, barkTint: geos[p.geo].barkTint, flower: 0, bloom: [0, 0, 0],
      fruit: [0, 0, 0, 0], bark2: p.bark2 });
  }
  if (models.length > 120) throw new Error(`${models.length} models: the instance record keeps 7 bits`);

  // ---- textures (PIL): the atlas lossy with its alpha exact, the barks lossy
  const sizes = JSON.parse(readFileSync(join(tmp, 'sizes.json'), 'utf8'));
  const py = `
import sys
from PIL import Image
t, (aw, ah), (bw, bh) = sys.argv[1], (${sizes.atlas[0]}, ${sizes.atlas[1]}), (${sizes.bark[0]}, ${sizes.bark[1]})
o = sys.argv[2]
Image.frombytes('RGBA', (aw, ah), open(t + '/twigs_col.rgba', 'rb').read()).save(o + '/eden_twigs_col.webp', quality=92, alpha_quality=100, method=6, exact=True)
Image.frombytes('RGBA', (aw, ah), open(t + '/twigs_nrm.rgba', 'rb').read()).save(o + '/eden_twigs_nrm.webp', quality=90, alpha_quality=100, method=6, exact=True)
Image.frombytes('RGBA', (bw, bh), open(t + '/bark_col.rgba', 'rb').read()).convert('RGB').save(o + '/eden_bark_col.webp', quality=92, method=6)
Image.frombytes('RGBA', (bw, bh), open(t + '/bark_nrm.rgba', 'rb').read()).convert('RGB').save(o + '/eden_bark_nrm.webp', quality=90, method=6)
# each block's leaves' mean colour (linear), over its two twigs and its clump where they cover: the far trees' tone
import json, numpy as np
a = np.frombuffer(open(t + '/twigs_col.rgba', 'rb').read(), dtype=np.uint8).reshape(ah, aw, 4).astype(np.float64) / 255.0
lin = np.where(a[..., :3] <= 0.04045, a[..., :3] / 12.92, ((a[..., :3] + 0.055) / 1.055) ** 2.4)
out = []
# (a block is 2 x 2 cells from the atlas's bottom left, as its uv runs: first twig, second twig, clump above the first;
# the image's rows run from the top)
for b in range(${blocks.length}):
    x0, y1 = (b % 8) * 512, ah - (b // 8) * 512
    cells = [(x0, y1 - 256), (x0 + 256, y1 - 256), (x0, y1 - 512)]
    w = sum(((a[y:y + 256, x:x + 256, 3] > 0.5)).sum() for x, y in cells)
    c = sum((lin[y:y + 256, x:x + 256] * (a[y:y + 256, x:x + 256, 3:4] > 0.5)).sum(axis=(0, 1)) for x, y in cells)
    out.append([round(float(v), 4) for v in (c / max(w, 1))])
open(t + '/leafmean.json', 'w').write(json.dumps(out))
`;
  execFileSync('uv', ['run', '--no-project', '--with', 'pillow>=11.3', '--with', 'numpy', 'python', '-I', '-c', py, tmp, OUT], { stdio: 'inherit' });
  const leafMean = JSON.parse(readFileSync(join(tmp, 'leafmean.json'), 'utf8'));
  for (const m of models) m.leaf = leafMean[m.block] ?? [0.05, 0.08, 0.03];
  // (a palm's, its kit's: over its live fronds)
  for (const p of KINDS.keep) models[p.model].leaf = kitLeaf(p.kit);

  // ---- the container: the geometries (the ACR1 container, as src/data/container.ts reads it)
  const read = (buf) => {
    const n = buf.readUInt32LE(4), meta = JSON.parse(buf.subarray(8, 8 + n).toString());
    const start = 8 + n + ((8 - ((8 + n) % 8)) % 8);
    const sec = {};
    for (const [k, s] of Object.entries(meta.sections)) sec[k] = { ...s, bytes: buf.subarray(start + s.offset, start + s.offset + s.length) };
    return { meta, sec };
  };
  const ours = read(readFileSync(join(tmp, 'trees.acr')));
  const species = ours.meta.species;
  if (species.map((s) => s.name).join() !== geos.map((g) => g.key).join()) throw new Error('geometries out of order');
  const secs = Object.entries(ours.sec);
  const table = {}, blobs = [];
  let off = 0;
  for (const [k, s] of secs) {
    const pad = (8 - (s.bytes.length % 8)) % 8;
    table[k] = { offset: off, length: s.bytes.length, dtype: s.dtype, count: s.count };
    blobs.push(Buffer.from(s.bytes), Buffer.alloc(pad));
    off += s.bytes.length + pad;
  }
  const meta = { kind: 'vegmodels', version: 4, unit: 1024, source: 'wasm/accra-trees', species, ranges: ours.meta.ranges, trunksOut: true, sections: table };
  const header = Buffer.from(JSON.stringify(meta)), hpad = (8 - ((8 + header.length) % 8)) % 8, len = Buffer.alloc(4);
  len.writeUInt32LE(header.length);
  const raw = Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]);
  writeFileSync(join(OUT, 'eden.bin'), gzipSync(raw, { level: 9 }));

  // ---- the tables
  const n3 = (a) => `[${a.map((v) => +(+v).toFixed(4)).join(', ')}]`;
  const trunk = (s) => s.trunk ?? Math.round(Math.max(0.25 * s.height, s.crown.centre[1] - s.crown.radii[1]) * 1000) / 1000;
  const pools = {};
  for (const [sp, groups] of Object.entries(KINDS.pools)) {
    pools[sp] = {};
    for (const [g, list] of Object.entries(groups)) pools[sp][g] = list.map(([e, w]) => {
      const [id, look] = e.split(':'), ki = kinds.findIndex((k) => k.id === id);
      if (ki >= 0) return [ki, look ? kinds[ki].looks.indexOf(look) : 0, w];
      const keep = KINDS.keep.find((p) => p.id === id);
      if (!keep) throw new Error(`pool ${sp}.${g}: ${e}?`);
      return [-1 - KINDS.keep.indexOf(keep), 0, w];
    });
  }
  const ts = `// Generated by tools/veg/treebake.mjs from tools/veg/plants/kinds.json and the playground's presets. Do not edit by hand.
// The game's trees: every geometry (a kind at a size, grown by Eden Tree; the palms), the models drawn (a geometry worn in
// a look: the colour kind's ten looks share its geometry, their uv moved to their own block of the twig atlas), the
// kinds with their sizes' heights in metres, and the pools the city's trees are dealt from (src/gen/vegetation.ts).

/** each geometry's measures (metres at scale 1): its top, its clear trunk, its crown as an ellipsoid */
export const VEG_TREE_GEO: readonly { name: string; height: number; trunk: number; centre: readonly [number, number, number]; radii: readonly [number, number, number] }[] = [
${species.map((s) => `  { name: '${s.name}', height: ${s.height}, trunk: ${trunk(s)}, centre: ${n3(s.crown.centre)}, radii: ${n3(s.crown.radii)} },`).join('\n')}
];
/** the models, by id (a placement's model: the top bits of its record's scale, src/render/vegetation.ts): its geometry,
 *  kind (-1 a palm), size (0 extra small .. 4 extra large; -1 one size), look, its twigs' uv moved by \`uv\`, its bark
 *  layer and tint (linear), the share of its near twigs in flower when it flowers and their colour (linear), its fruit
 *  (colour, the share of trees showing it), and its leaves' mean colour (linear: the far trees' tone) */
export const VEG_TREE_MODELS: readonly { name: string; geo: number; kind: number; size: number; look: number; uv: readonly [number, number]; bark: number;
  barkTint: readonly [number, number, number]; flower: number; bloom: readonly [number, number, number]; fruit: readonly [number, number, number, number]; leaf: readonly [number, number, number];
  /** a second bark some of its trees wear (a palm's: its layer, the scale its picture is read at up the stem) */
  bark2?: readonly [number, number] }[] = [
${models.map((m) => `  { name: '${m.name}', geo: ${m.geo}, kind: ${m.kind}, size: ${m.size}, look: ${m.look}, uv: ${n3(m.uv)}, bark: ${m.bark}, barkTint: ${n3(m.barkTint)}, flower: ${m.flower}, bloom: ${n3(m.bloom)}, fruit: ${n3(m.fruit)}, leaf: ${n3(m.leaf)}${m.bark2 ? `, bark2: ${n3(m.bark2)}` : ''} },`).join('\n')}
];
export const VEG_TREE_SIZES = ${JSON.stringify(SIZES)} as const;
/** the kinds: each size's height (m; 0 where it has none) and its model id by look and size (-1 none) */
export const VEG_TREE_KINDS: readonly { id: string; label: string; metres: readonly number[]; models: readonly (readonly number[])[] }[] = [
${kinds.map((k) => `  { id: '${k.id}', label: '${k.label}', metres: [${k.metres.join(', ')}], models: [${k.models.map((r) => `[${r.join(', ')}]`).join(', ')}] },`).join('\n')}
];
/** the palms, kept as they are: their model ids, by the placement's species (6 coconut, 7 royal) */
export const VEG_TREE_PALMS = { 6: ${KINDS.keep.find((p) => p.id === 'palm').model}, 7: ${KINDS.keep.find((p) => p.id === 'royal').model} } as const;
/** the pools, by the pipeline's species (src/veg/species.ts VEG_SPECIES; '*' any) and colour group (green: tones 0 to 3;
 *  yellow 4, pink 5, white 6, red 7): [kind (a negative one: a palm), look, weight] */
export const VEG_TREE_POOLS: Record<string, Record<string, readonly (readonly [number, number, number])[]>> = ${JSON.stringify(pools)};
`;
  writeFileSync(join(ROOT, 'src/veg/eden.gen.ts'), ts);
  const kb = (f) => (readFileSync(join(OUT, f)).length / 1024).toFixed(0);
  console.log(`${geos.length} geometries, ${models.length} models, ${blocks.length} atlas blocks, ${barks.length} barks`);
  console.log(`eden.bin ${kb('eden.bin')} kB (${(raw.length / 1024).toFixed(0)} raw); twigs ${kb('eden_twigs_col.webp')} + ${kb('eden_twigs_nrm.webp')} kB; bark ${kb('eden_bark_col.webp')} + ${kb('eden_bark_nrm.webp')} kB`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
