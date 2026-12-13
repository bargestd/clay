// Bespoke's fabrics (PROMPT P3.3): the CC0 fabrics a recipe names (docs/adam/wardrobe/sources/fabrics.json,
// downloaded to .cache/sources by tools/human/sources.py), made into the editor's shared fabric library at
// public/data/v1/npc/fabrics/<name>/: the colour at 512 px (greyed and lifted to FABRIC_MEAN, so the tint slot gives
// the colour, unless the recipe's pattern is the fabric's own: then `<id>.colour`, as photographed), the normal map at
// 512 and the roughness at 256. Each garment's material names its entry and the tile's size in metres; its UVs are in
// metres, so the weave is drawn at its real scale. The street draws none of it.
//   node tools/human/bespoke/fabric.mjs [<source>:<id> …]   (every recipe's fabric with none named)
//   node tools/human/bespoke/fabric.mjs --all              (and every CC0 fabric with a real size: the Make section's list)
//   … --force                                              (made again though there)
//   node tools/human/bespoke/fabric.mjs --swatches         (each library entry's swatch alone, where it has none)
// Binary Cloth's sets (fabrics.json's `binarycloth`, cut into tiles from Kobina's drive by binarycloth.mjs) and the
// fabrics cut from the Sketchfab garments on it (`sketchfab`, sketchfab.mjs) are NOT free and NOT CC0: no licence is
// stated; Kobina added them at their own risk (27 Nov). --all makes them too, and the index marks every entry `cc0` and
// its `licence`, so a list that keeps to free fabrics can leave them out. The fabrics we made (`made`, made.mjs: the
// Ghana police uniform's ripstop and camo, 28 Nov 2026) are ours and free.
// Every fabric is in the library twice (Kobina, 27 Nov: "some fabric don't have their own color options, let's add
// them"): greyed, for its tint, and in its own colours (`<id>.colour`). An entry in its own colours has its palette in
// the index (paletteOf: its main colours, one to PALETTE_MAX, each with its share of the cloth), and the editor gives
// each colour its own picker ("all the fabrics that have multiple colors should list them separately").
// Each entry also has its swatch (swatch.jpg, the picker's: Kobina, 27 Nov, "the fabrics should be in color to make
// it easy to see"): its colour map as photographed, at 512 px, not greyed; an entry kept in its own colours has none,
// its diff.jpg is that. index.json says which have one.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { here } from '../../clay.mjs';
import { fabricSmall } from '../wardrobe/mapLevels.mjs';

export const FABRICS = here('public/data/v1/npc/fabrics');
const SOURCES = here('docs/adam/wardrobe/sources/fabrics.json');
export const DOWNLOAD = { polyhaven: here('.cache/sources/polyhaven-fabrics/download'), ambientcg: here('.cache/sources/ambientcg-fabrics/download'),
  binarycloth: here('.cache/sources/binarycloth-fabrics/download'), sketchfab: here('.cache/sources/sketchfab-fabrics/download'),
  made: here('.cache/sources/made-fabrics/download') };
/** the sources fabrics.json lists, the CC0 ones first */
const SRCS = ['polyhaven', 'ambientcg', 'made', 'binarycloth', 'sketchfab'];
/** an entry's licence as the index says it */
const licenceOf = (e) => (e.cc0 === false ? e.licence ?? 'None stated: not free, not CC0' : 'CC0 1.0');
/** the greyed colour map's mean, linear: the tint times about this (the weave's shading round it) */
export const FABRIC_MEAN = 0.8;
const SIZE = { diff: 512, nor: 512, rough: 256, swatch: 512 };

let sources;
/** a fabric's entry in fabrics.json */
export function fabricSource(ref) {
  sources ??= JSON.parse(readFileSync(SOURCES, 'utf8'));
  const [src, id] = ref.split(':');
  const e = (sources[src] ?? []).find((x) => x.id === id);
  if (!e) throw new Error(`no fabric ${ref} in ${SOURCES}`);
  return { ...e, src };
}

/** the library entry a recipe's material takes: its name, the tile's size (m), whether the photograph's colour is kept */
export function fabricOf(recipe) {
  if (!recipe.fabric) return null;
  const e = fabricSource(recipe.fabric), colour = recipe.pattern === 'fabric';
  if (!e.sizeM) throw new Error(`the fabric ${recipe.fabric} has no size: its weave can't be drawn at its scale`);
  return { name: `${e.id}${colour ? '.colour' : ''}`, tileM: e.sizeM, colour, source: e };
}

// (a Poly Haven map is <id>_<kind>_2k.jpg; an ambientCG zip's <id>_2K-JPG_<Kind>.jpg)
const mapOf = (maps, kinds) => maps.find((m) => kinds.some((k) => m.includes(`_${k}_`) || m.endsWith(`_${k}.jpg`)));

/** the library entry made, unless it is there (or `force`): its directory */
export function ensureFabric(f, { force = false } = {}) {
  const dir = `${FABRICS}/${f.name}`;
  if (!force && ['diff', 'nor', 'rough'].every((k) => existsSync(`${dir}/${k}.jpg`))) return dir;
  const e = f.source, tmp = `${tmpdir()}/bespoke-fabric-${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  try {
    // (Poly Haven's maps are a folder each; ambientCG's a zip each, its three maps taken out of it)
    let from = `${DOWNLOAD[e.src]}/${e.id}`, maps = e.maps ?? [];
    if (e.zip) {
      const zip = `${DOWNLOAD[e.src]}/${e.zip}`;
      if (!existsSync(zip)) throw new Error(`the fabric ${e.src}:${e.id} isn't downloaded (${zip}): run tools/human/sources.py`);
      maps = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter((m) => m.endsWith('.jpg'));
      from = `${tmp}/zip`;
      const want = [mapOf(maps, ['diff', 'col_01', 'col1', 'Color']), mapOf(maps, ['nor_gl', 'NormalGL']), mapOf(maps, ['rough', 'Roughness'])].filter(Boolean);
      execFileSync('unzip', ['-o', '-j', '-q', zip, ...want, '-d', from], { stdio: 'ignore' });
    }
    const files = { diff: mapOf(maps, ['diff', 'col_01', 'col1', 'Color']), nor: mapOf(maps, ['nor_gl', 'NormalGL']), rough: mapOf(maps, ['rough', 'Roughness']) };
    for (const [k, file] of Object.entries(files)) if (!file || !existsSync(`${from}/${file.split('/').pop()}`)) throw new Error(`the fabric ${e.src}:${e.id} has no ${k} map downloaded (${from}): run tools/human/sources.py`);
    for (const k of Object.keys(files)) files[k] = files[k].split('/').pop();
    mkdirSync(dir, { recursive: true });
    execFileSync('sips', ['-Z', String(SIZE.rough), '-s', 'format', 'jpeg', '-s', 'formatOptions', '88', `${from}/${files.rough}`, '--out', `${dir}/rough.jpg`], { stdio: 'ignore' });
    execFileSync('sips', ['-Z', String(SIZE.nor), '-s', 'format', 'png', `${from}/${files.nor}`, '--out', `${tmp}/n.png`], { stdio: 'ignore' });
    const nor = readPng(readFileSync(`${tmp}/n.png`));
    writeFileSync(`${tmp}/n2.png`, pngBytes(nor.w, nor.h, weaveOnly(nor), 3));
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', `${tmp}/n2.png`, '--out', `${dir}/nor.jpg`], { stdio: 'ignore' });
    // (a fabric drawn larger than its weave, a camo's 0.48 m tile, keeps more of its colour: its `px`)
    const dpx = e.px ?? SIZE.diff;
    if (f.colour) execFileSync('sips', ['-Z', String(dpx), '-s', 'format', 'jpeg', '-s', 'formatOptions', '88', `${from}/${files.diff}`, '--out', `${dir}/diff.jpg`], { stdio: 'ignore' });
    else {
      execFileSync('sips', ['-Z', String(dpx), '-s', 'format', 'png', `${from}/${files.diff}`, '--out', `${tmp}/d.png`], { stdio: 'ignore' });
      const img = readPng(readFileSync(`${tmp}/d.png`));
      writeFileSync(`${tmp}/g.png`, pngBytes(img.w, img.h, grey(img, f.name, !!e.patterned), 3));
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', `${tmp}/g.png`, '--out', `${dir}/diff.jpg`], { stdio: 'ignore' });
    }
    // (the copies the street draws from level 2 on: mapLevels.mjs)
    fabricSmall(dir, true);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  return dir;
}

/** an entry's swatch made, unless it is there (or `force`): its path; none for an entry kept in its own colours */
export function ensureSwatch(f, { force = false } = {}) {
  if (f.colour) return null;
  const out = `${FABRICS}/${f.name}/swatch.jpg`;
  if (!force && existsSync(out)) return out;
  const e = f.source, tmp = `${tmpdir()}/bespoke-swatch-${process.pid}`, colour = ['diff', 'col_01', 'col1', 'Color'];
  mkdirSync(tmp, { recursive: true });
  try {
    let file;
    if (e.zip) {
      const zip = `${DOWNLOAD[e.src]}/${e.zip}`;
      if (!existsSync(zip)) throw new Error(`the fabric ${e.src}:${e.id} isn't downloaded (${zip}): run tools/human/sources.py`);
      const m = mapOf(execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter((x) => x.endsWith('.jpg')), colour);
      if (!m) throw new Error(`the fabric ${e.src}:${e.id} has no colour map in ${zip}`);
      execFileSync('unzip', ['-o', '-j', '-q', zip, m, '-d', tmp], { stdio: 'ignore' });
      file = `${tmp}/${m.split('/').pop()}`;
    } else {
      const m = mapOf(e.maps ?? [], colour);
      file = m && `${DOWNLOAD[e.src]}/${e.id}/${m.split('/').pop()}`;
      if (!file || !existsSync(file)) throw new Error(`the fabric ${e.src}:${e.id} has no colour map downloaded: run tools/human/sources.py`);
    }
    mkdirSync(`${FABRICS}/${f.name}`, { recursive: true });
    execFileSync('sips', ['-Z', String(SIZE.swatch), '-s', 'format', 'jpeg', '-s', 'formatOptions', '82', file, '--out', out], { stdio: 'ignore' });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  return out;
}

/** the library's entries as they are (a directory with its colour map), each with its source */
function libraryEntries() {
  return readdirSync(FABRICS).filter((n) => existsSync(`${FABRICS}/${n}/diff.jpg`)).sort().flatMap((name) => {
    const id = name.replace(/\.colour$/, ''), e = SRCS.map((src) => { try { return fabricSource(`${src}:${id}`); } catch { return null; } }).find(Boolean);
    return e ? [{ name, tileM: e.sizeM, colour: name.endsWith('.colour'), source: e }] : [];
  });
}

/** a tileable normal map's slopes less their blur over NOR_KEEP of the tile (the creases a photographed cloth had, which
 *  would repeat every tile; the folds are the detail atlas's), its depth made up again: RGB bytes */
const NOR_KEEP = 1 / 20;
function weaveOnly(img) {
  const { w, h, ch, px } = img, r = Math.max(2, Math.round(w * NOR_KEEP)), out = new Uint8Array(3 * w * h);
  const slope = [0, 1].map((c) => Float32Array.from({ length: w * h }, (_, i) => px[i * ch + c] / 127.5 - 1));
  const blur = slope.map((s) => boxWrap(s, w, h, r));
  for (let i = 0; i < w * h; i++) {
    const x = slope[0][i] - blur[0][i], y = slope[1][i] - blur[1][i], z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
    out[3 * i] = Math.round(127.5 + 127.5 * x); out[3 * i + 1] = Math.round(127.5 + 127.5 * y); out[3 * i + 2] = Math.round(127.5 + 127.5 * z);
  }
  return out;
}

/** the library's index (index.json beside the entries): each entry's name, the tile's metres, its source and title,
 *  whether it keeps its colours (and then its palette); the editor's Make section offers these */
export function writeIndex() {
  const out = [], tmp = `${tmpdir()}/bespoke-index-${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  try {
    for (const { name, source: e } of libraryEntries()) {
      const colour = name.endsWith('.colour');
      out.push({ name, tileM: e.sizeM, source: `${e.src}:${e.id}`, title: titleOf(e), colour, weave: weaveOf(e),
        ...(existsSync(`${FABRICS}/${name}/swatch.jpg`) ? { swatch: true } : {}), ...(e.group ? { group: e.group } : {}),
        ...(colour ? { palette: paletteOf(`${FABRICS}/${name}/diff.jpg`, tmp) } : {}),
        cc0: e.cc0 !== false, licence: licenceOf(e) });
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  writeFileSync(`${FABRICS}/index.json`, `${JSON.stringify(out, null, 1)}\n`);
  return out;
}

/** a palette's colours at most */
export const PALETTE_MAX = 4;
/** a palette's colours: at least this far apart (sRGB, 0..1 a channel: a plain cloth's shading is one colour) */
const PALETTE_APART = 0.15;
/** a colour kept in a palette only over this share of the cloth (else merged into its nearest), unless it stands
 *  PALETTE_ALONE from every other (a polka dot's dots, 3 % of it) and is over a fifth of it */
const PALETTE_SHARE = 0.03, PALETTE_ALONE = 0.3;
/** a colour dropped as two others' blend (a check's crossings, a print's edges) within this of the line between them */
const PALETTE_BLEND = 0.06;
/** a colour map's palette (Kobina, 27 Nov: "all the fabrics that have multiple colors should list them separately"):
 *  its main colours, k-means in sRGB (near enough even to the eye) over every other texel of its 256 px copy (a polka
 *  dot's dots and a print's lines kept) into eight, then merged: those nearer than PALETTE_APART, the blends of two
 *  others, the specks under PALETTE_SHARE, down to PALETTE_MAX (the editor recolours a blend as its two are). Each sRGB 0..1 with its share, the largest first */
export function paletteOf(file, tmp) {
  execFileSync('sips', ['-Z', '256', '-s', 'format', 'png', file, '--out', `${tmp}/p.png`], { stdio: 'ignore' });
  const im = readPng(readFileSync(`${tmp}/p.png`)), pick = [];
  for (let y = 0; y < im.h; y += 2) for (let x = 0; x < im.w; x += 2) pick.push(y * im.w + x);
  const n = pick.length, X = new Float64Array(3 * n), K = 8;
  pick.forEach((t, i) => { for (let c = 0; c < 3; c++) X[3 * i + c] = im.px[t * im.ch + Math.min(c, im.ch - 1)] / 255; });
  const d2 = (i, C, k) => (X[3 * i] - C[3 * k]) ** 2 + (X[3 * i + 1] - C[3 * k + 1]) ** 2 + (X[3 * i + 2] - C[3 * k + 2]) ** 2;
  // (seeded at the mean, then each next the texel farthest from the seeds: the same palette every time)
  const C = new Float64Array(3 * K);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) C[c] += X[3 * i + c] / n;
  for (let j = 1; j < K; j++) {
    let far = 0, fd = -1;
    for (let i = 0; i < n; i++) { let m = Infinity; for (let q = 0; q < j; q++) m = Math.min(m, d2(i, C, q)); if (m > fd) { fd = m; far = i; } }
    for (let c = 0; c < 3; c++) C[3 * j + c] = X[3 * far + c];
  }
  const N = new Float64Array(K);
  for (let it = 0; it < 20; it++) {
    const S = new Float64Array(3 * K);
    N.fill(0);
    for (let i = 0; i < n; i++) {
      let b = 0, bd = Infinity;
      for (let q = 0; q < K; q++) { const d = d2(i, C, q); if (d < bd) { bd = d; b = q; } }
      N[b]++;
      for (let c = 0; c < 3; c++) S[3 * b + c] += X[3 * i + c];
    }
    for (let q = 0; q < K; q++) if (N[q]) for (let c = 0; c < 3; c++) C[3 * q + c] = S[3 * q + c] / N[q];
  }
  let cols = Array.from({ length: K }, (_, q) => ({ c: [0, 1, 2].map((c) => C[3 * q + c]), share: N[q] / n })).filter((x) => x.share > 0);
  const merge = (a, b) => { a.c = a.c.map((v, c) => (v * a.share + b.c[c] * b.share) / (a.share + b.share)); a.share += b.share; cols = cols.filter((x) => x !== b); };
  const closest = () => {
    let best = null;
    for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const d = dist(cols[i].c, cols[j].c); if (!best || d < best.d) best = { a: cols[i], b: cols[j], d }; }
    return best;
  };
  for (let p = closest(); p && p.d < PALETTE_APART; p = closest()) merge(p.a.share >= p.b.share ? p.a : p.b, p.a.share >= p.b.share ? p.b : p.a);
  // (a blend: on the line between two others and well between them, the smallest first)
  for (let dropped = true; dropped && cols.length > 2;) {
    dropped = false;
    for (const m of [...cols].sort((a, b) => a.share - b.share)) {
      const pair = cols.flatMap((a) => cols.map((b) => [a, b])).find(([a, b]) => a !== b && a !== m && b !== m && (() => {
        const v = a.c.map((x, c) => b.c[c] - x), w = m.c.map((x, c) => x - a.c[c]), L = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, t = (v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / (L || 1);
        return t > 0.15 && t < 0.85 && dist(m.c, a.c.map((x, c) => x + t * v[c])) < PALETTE_BLEND;
      })());
      if (pair) {
        const [a, b] = pair, t = dist(m.c, a.c) / (dist(m.c, a.c) + dist(m.c, b.c));
        a.share += m.share * (1 - t); b.share += m.share * t; cols = cols.filter((x) => x !== m);
        dropped = true;
        break;
      }
    }
  }
  for (;;) {
    const near = (m) => cols.filter((x) => x !== m).reduce((a, x) => (dist(x.c, m.c) < dist(a.c, m.c) ? x : a));
    const small = cols.length < 2 ? null : cols.filter((m) => m.share < PALETTE_SHARE && (m.share < PALETTE_SHARE / 5 || dist(near(m).c, m.c) < PALETTE_ALONE)).sort((a, b) => a.share - b.share)[0];
    if (!small) break;
    merge(near(small), small);
  }
  while (cols.length > PALETTE_MAX) { const p = closest(); merge(p.a.share >= p.b.share ? p.a : p.b, p.a.share >= p.b.share ? p.b : p.a); }
  return cols.sort((a, b) => b.share - a.share).map((x) => ({ rgb: x.c.map((v) => +v.toFixed(3)), share: +x.share.toFixed(3) }));
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// (ambientCG's names are numbers: a few of its tags say what it is; its colour words don't, the colour is greyed)
const PLAIN = /^(\d+\w?|(fabric|leather)\d+\w?|fabric|cloth|textile|material|substance|seamless|pbr|old|new|white|black|grey|gray|blue|red|green|yellow|brown|beige|pink|purple|orange|dark|light)$/;
/** a fabric's name in the Make section's list */
export function titleOf(e) {
  if (e.src !== 'ambientcg') return e.name;
  const kind = e.name.split(' ')[0].toLowerCase(), what = (e.tags ?? []).filter((t) => t.toLowerCase() !== kind && !PLAIN.test(t.toLowerCase())).slice(0, 2);
  return what.length ? `${e.name} (${what.join(', ')})` : e.name;
}

/** a fabric's weave as its tags have it (the folds' and the seams' look, recipe.ts weave) */
export function weaveOf(e) {
  const t = [...(e.tags ?? []), ...(e.categories ?? []), e.category ?? ''].join(' ').toLowerCase();
  return /knit|jersey|melange|fleece|terry/.test(t) ? 'knit' : /stretch|elast/.test(t) ? 'stretch' : 'woven';
}

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** a tileable channel's box blur of radius `r`, wrapped (the tile tiles), along x then y */
function boxWrap(s, w, h, r) {
  const a = new Float32Array(w * h), b = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let acc = 0; for (let k = -r; k <= r; k++) acc += s[y * w + ((k + w) % w)]; for (let x = 0; x < w; x++) { a[y * w + x] = acc / n; acc += s[y * w + ((x + r + 1) % w)] - s[y * w + ((x - r + w) % w)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let k = -r; k <= r; k++) acc += a[((k + h) % h) * w + x]; for (let y = 0; y < h; y++) { b[y * w + x] = acc / n; acc += a[((y + r + 1) % h) * w + x] - a[((y - r + h) % h) * w + x]; } }
  return b;
}

/** the fabrics whose colour map's large shapes are the cloth's own (a jacquard's, a check's, a quilt's, a print's):
 *  kept as photographed. The rest are evened (DIFF_KEEP) */
const PATTERNED = /jacquard|pattern|gingham|check|book|faux_fur|Fabric079|Fabric04[6-9]|Leather03[4-6]/;
/** a plain fabric's colour map less its light and dark patches wider than this share of the tile, to DIFF_FLAT: a
 *  photographed cloth's uneven light, which repeats every tile (Kobina, 25 Nov: a polo's piqué at its real 2 mm drew
 *  bands every 7 cm), the weave's own shading kept */
const DIFF_KEEP = 1 / 24, DIFF_FLAT = 0.85;

/** a colour map greyed (its luminance), evened unless patterned (by its name, or its source's `patterned`), and scaled
 *  so its mean is FABRIC_MEAN, linear: RGB bytes */
function grey(img, name = '', patterned = false) {
  const n = img.w * img.h, L = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const o = i * img.ch;
    L[i] = 0.2126 * toLin(img.px[o] / 255) + 0.7152 * toLin(img.px[o + 1] / 255) + 0.0722 * toLin(img.px[o + 2] / 255);
    sum += L[i];
  }
  if (!patterned && !PATTERNED.test(name)) {
    // (each texel over its neighbourhood's mean: the patches' light gone, DIFF_FLAT of it)
    const mean = sum / n, b = boxWrap(L, img.w, img.h, Math.max(2, Math.round(img.w * DIFF_KEEP)));
    sum = 0;
    for (let i = 0; i < n; i++) { L[i] *= Math.pow(mean / Math.max(1e-4, b[i]), DIFF_FLAT); sum += L[i]; }
  }
  const k = FABRIC_MEAN / (sum / n), out = new Uint8Array(3 * n);
  for (let i = 0; i < n; i++) out.fill(Math.round(255 * toSrgb(Math.min(1, L[i] * k))), 3 * i, 3 * i + 3);
  return out;
}

// ---- PNG, as much of it as sips writes and the atlases need

/** an 8-bit PNG's pixels: { w, h, ch, px } (grey, RGB, grey-alpha or RGBA; not interlaced) */
export function readPng(buf) {
  let o = 8, w = 0, h = 0, ct = 0;
  const idat = [];
  while (o < buf.length) {
    const n = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n);
    if (type === 'IHDR') {
      w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9];
      if (d[8] !== 8 || d[12] !== 0) throw new Error('readPng: 8-bit, not interlaced');
    } else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    o += 12 + n;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct];
  if (!ch) throw new Error(`readPng: colour type ${ct}`);
  const raw = inflateSync(Buffer.concat(idat)), W = w * ch, px = new Uint8Array(W * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (W + 1)], src = raw.subarray(y * (W + 1) + 1, (y + 1) * (W + 1));
    for (let i = 0; i < W; i++) {
      const a = i >= ch ? px[y * W + i - ch] : 0, b = y ? px[(y - 1) * W + i] : 0, c = i >= ch && y ? px[(y - 1) * W + i - ch] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * W + i] = (src[i] + p) & 255;
    }
  }
  return { w, h, ch, px };
}

/** an 8-bit PNG of `ch` channels (1, 3 or 4), each row filtered up or by its left (the smaller) */
export function pngBytes(w, h, px, ch) {
  const W = w * ch, raw = Buffer.alloc((W + 1) * h);
  for (let y = 0; y < h; y++) {
    let sUp = 0, sLeft = 0;
    for (let i = 0; i < W; i++) {
      const v = px[y * W + i], u = (v - (y ? px[(y - 1) * W + i] : 0)) & 255, l = (v - (i >= ch ? px[y * W + i - ch] : 0)) & 255;
      sUp += u < 128 ? u : 256 - u; sLeft += l < 128 ? l : 256 - l;
    }
    const f = sUp <= sLeft ? 2 : 1;
    raw[y * (W + 1)] = f;
    for (let i = 0; i < W; i++) raw[y * (W + 1) + 1 + i] = (px[y * W + i] - (f === 2 ? (y ? px[(y - 1) * W + i] : 0) : i >= ch ? px[y * W + i - ch] : 0)) & 255;
  }
  const chunk = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)) >>> 0, 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = { 1: 0, 3: 2, 4: 6 }[ch];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** every fabric fabrics.json lists with its real size (Kobina's #5, "not enough fabric": "any free one"): the CC0
 *  ones, Binary Cloth's and the Sketchfab garments' (not free: Kobina's "add them anyway", 27 Nov), each greyed and in
 *  its own colours; a set without a size is left out, its weave's scale unknown */
export function everyFabric() {
  sources ??= JSON.parse(readFileSync(SOURCES, 'utf8'));
  return SRCS.flatMap((src) => (sources[src] ?? []).filter((e) => e.sizeM).flatMap((e) => [
    { name: e.id, tileM: e.sizeM, colour: false, source: { ...e, src } },
    { name: `${e.id}.colour`, tileM: e.sizeM, colour: true, source: { ...e, src } },
  ]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = process.argv.includes('--all'), force = process.argv.includes('--force'), refs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (process.argv.includes('--swatches')) {
    const missing = [];
    for (const f of libraryEntries()) {
      try { const p = ensureSwatch(f, { force }); if (p) console.log(`${f.name}: ${p}`); } catch (e) { missing.push(`${f.name} (${e.message})`); }
    }
    if (missing.length) console.log(`no swatch (${missing.length}): ${missing.join('; ')}`);
    console.log(`index: ${writeIndex().length} fabrics`);
    process.exit(missing.length ? 1 : 0);
  }
  const R = here('tools/human/bespoke/recipes');
  const recipes = readdirSync(R).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${R}/${f}`, 'utf8')));
  const want = new Map();
  for (const r of recipes) { const f = fabricOf(r); if (f && (!refs.length || refs.includes(r.fabric))) want.set(f.name, f); }
  if (all) for (const f of everyFabric()) if (!want.has(f.name)) want.set(f.name, f);
  const missing = [];
  for (const f of want.values()) {
    try { console.log(`${f.name}: ${ensureFabric(f, { force: force || refs.length > 0 })}`); ensureSwatch(f, { force: force || refs.length > 0 }); }
    catch (e) { if (!all) throw e; missing.push(`${f.source.src}:${f.source.id}`); }
  }
  if (missing.length) console.log(`not downloaded (${missing.length}): ${missing.join(' ')}`);
  console.log(`index: ${writeIndex().length} fabrics`);
}
