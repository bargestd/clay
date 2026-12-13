// The fabrics made for our own garments, not downloaded: the Ghana police uniform's (Kobina, 28 Nov 2026: "there are
// things I think you can just bring in like the fabrics"). They were generated for the uniform in Blender (the session
// "Ghana police attire 3D model", /Volumes/Arx 1T/police-shadas, scripts/materials.py camo_texture and
// ripstop_textures) and are ours, free: no third-party source.
// - ripstop: a plain weave with a doubled heavy yarn every 6 mm both ways (Kobina's swatch), its tile 4.8 cm: the
//   Blender session's own normal and shading maps, brought in as made. The general-duty and concealed shirts'.
// - camo_ripstop: the blue digital camo (Kobina's photo: royal blue, navy-black, grey-taupe and light grey in small
//   squares, its patches drawn out sideways) printed over that ripstop. The Blender session's camo repeats every 0.9 m;
//   the library draws a tile at 512 to 1024 px, where its 3.5 mm squares were 2 px, so it is made again here by the
//   same recipe (materials.py camo_texture: the same colours, layers, thresholds and patch sizes per metre) on a tile of
//   ten ripstop repeats, 0.48 m, its squares 3.75 mm (128 a tile, 8 px each), and the ripstop's normal and shading
//   tiled under it. The camo outfits' shirts and trousers.
// - webbing: the police belt's black nylon webbing (Kobina's photo, 29 Nov: "the belt photo is for the belt fabric"),
//   a dense weave of fine ribs down its length (0.8 mm apart, each crossed by its picks, every other rib's a half step
//   on), its tile 2 cm: u along the belt, v across it (bespoke/copy.ts lays the webbing's UVs so).
// - ghana_flag_patch: the sleeve's flag, an embroidered patch (Kobina, 29 Nov: "the ghana flag which is embroided, you
//   printed"): red, gold and green bands, red at the top, and the black star, each colour a fill of satin stitches
//   (rows 0.4 mm apart, stitches 3 mm long, their ends staggered), the bands' threads at 20°, the star's at -50°.
//   Its tile is the patch's width, 7.5 cm square, the flag in its top 5 cm (bespoke/copy.ts: the patch's graphic UVs
//   there), drawn in its own colours.
// - hivis_tricot and reflective_tape (11 Dec 2026): the railway flagman's hi-vis vest, its polyester tricot (a warp
//   knit's 0.9 mm wales of V loops, its tile 1.44 cm) and its glass-bead tape (a fine grain, 8 mm tile), each at the
//   roughness Kobina's vest model has (HIVIS). Ours, made here.
// The tiles go to .cache/sources/made-fabrics/download/<id>/ (<id>_{diff,nor_gl,rough}_tile.jpg) and the entries to
// fabrics.json's `made`; tools/human/bespoke/fabric.mjs then makes the library's entries (each greyed for its tint, and
// in its own colours).
//   node tools/human/bespoke/made.mjs [--from <the Blender session's textures>]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { here } from '../../clay.mjs';
import { readPng, pngBytes } from './fabric.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const FROM = arg('--from') ?? '/Volumes/Arx 1T/police-shadas/textures';
export const OUT = here('.cache/sources/made-fabrics/download');
const SOURCES = here('docs/adam/wardrobe/sources/fabrics.json');
export const LICENCE = 'Ours: generated for the Ghana police uniform (28 Nov 2026), no third-party source. Free.';

/** the ripstop's tile (m), as made (materials.py RIP_TILE) */
const RIP_TILE = 0.048;
/** the camo's tile: ten ripstop tiles; its squares, 128 a tile, 8 px each */
const CAMO_REPEATS = 10, CAMO_CELLS = 128, CAMO_PX = 8, CAMO_TILE = RIP_TILE * CAMO_REPEATS;
/** materials.py CAMO_HEX: the four colours, the base first */
const CAMO = { taupe: '#443b42', dark: '#171a2b', blue: '#22308c', light: '#9c9393' };
/** materials.py camo_texture's layers, each over the ones before: its colour, its noise's cut-off (cycles a metre: the
 *  original's N / k over its 0.896 m), the share it covers and the fine noise's weight in it (the fine noise's cut-off
 *  N / 3.2 over 0.896 m, its patches drawn out 1.4 to the main ones' 2.2) */
const LAYERS = [['dark', 256 / 11 / 0.896, 0.42, 0.5], ['blue', 256 / 10 / 0.896, 0.36, 0.5], ['light', 256 / 8.5 / 0.896, 0.15, 0.6]];
const FINE = 256 / 3.2 / 0.896, ANISO = 2.2, FINE_ANISO = 1.4;

/** the webbing's tile, its ribs' spacing across it and its picks' along it (m) */
const WEB_TILE = 0.02, WEB_RIB = 0.0008, WEB_PICK = 0.0005;
/** the flag patch: its width and height (m), its satin's rows and stitches, the flag's colours (sRGB) */
const FLAG_W = 0.075, FLAG_H = 0.05, STITCH_ROW = 0.0004, STITCH_LEN = 0.003;
/** the hi-vis vest's (the railway flagman's, 11 Dec 2026): its tricot's tile, wales and courses (m; a 28-gauge warp
 *  knit's face, 0.9 mm wales), and the roughness of its cloth and its tape, as Kobina's vest model has them ("High
 *  visibilty vest 1", Issa, Sketchfab, CC BY 4.0, on his drive: its metallicRoughness map's green, 0.60 on the cloth and
 *  0.32 on the tape). Only the values are taken from it: the tiles are made here */
const HIVIS = { tile: 0.0144, wale: 0.0009, course: 0.0006, rough: 0.6, tapeRough: 0.32,
  via: 'the railway flagman\'s hi-vis vest (its roughness from Kobina\'s vest model, "High visibilty vest 1" by Issa, Sketchfab, CC BY 4.0; the tile made here)' };
/** the tape's tile and its beads' grain (m: glass-bead tape's beads are about 60 µm, drawn as clusters of them) */
const TAPE_TILE = 0.008, TAPE_BEAD = 0.00025;
const LICENCE_HIVIS = 'Ours: generated for the railway flagman\'s vest (11 Dec 2026), no third-party source. Free.';
const FLAG = { red: [0.808, 0.067, 0.149], gold: [0.988, 0.82, 0.086], green: [0, 0.42, 0.247], black: [0.02, 0.02, 0.02] };

/** a seeded generator (mulberry32) and its normal deviates */
function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { u, n: () => Math.sqrt(-2 * Math.log(Math.max(1e-12, u()))) * Math.cos(2 * Math.PI * u()) };
}

/** materials.py _periodic_field: white noise on an N × N torus filtered by exp(-(|k|/k0)²), |k| with its x scaled by
 *  `aniso` (the patches drawn out along x), to unit variance. Summed mode by mode (each a random amplitude and phase:
 *  the same field as the filtered white noise), the modes past 3 k0 left out */
function periodicField(N, k0, aniso, R) {
  const f = new Float64Array(N * N), K = Math.ceil(3 * k0), cx = new Float64Array(N), sx = new Float64Array(N), cy = new Float64Array(N), sy = new Float64Array(N);
  for (let ky = -K; ky <= K; ky++) for (let kx = 0; kx <= Math.ceil(3 * k0 / aniso); kx++) {
    if (kx === 0 && ky <= 0) continue;
    const w = Math.exp(-(((kx * aniso) ** 2 + ky ** 2) / (k0 * k0)));
    if (w < 1e-4) continue;
    const amp = w * R.n(), ph = 2 * Math.PI * R.u();
    for (let i = 0; i < N; i++) { const a = (2 * Math.PI * kx * i) / N + ph, b = (2 * Math.PI * ky * i) / N; cx[i] = Math.cos(a); sx[i] = Math.sin(a); cy[i] = Math.cos(b); sy[i] = Math.sin(b); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[y * N + x] += amp * (cx[x] * cy[y] - sx[x] * sy[y]);
  }
  let m = 0, v = 0;
  for (const x of f) m += x;
  m /= f.length;
  for (const x of f) v += (x - m) ** 2;
  const sd = Math.sqrt(v / f.length) || 1;
  return f.map((x) => (x - m) / sd);
}

/** the value a share of a field's values lie under */
function quantile(f, q) { const s = Float64Array.from(f).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** materials.py camo_texture on CAMO_CELLS squares a tile: each square's colour (sRGB 0..1) */
function camoCells(seed = 11) {
  const N = CAMO_CELLS, R = rng(seed), out = Array.from({ length: N * N }, () => hex(CAMO.taupe));
  for (const [name, perM, frac, fine] of LAYERS) {
    const a = periodicField(N, perM * CAMO_TILE, ANISO, R), b = periodicField(N, FINE * CAMO_TILE, FINE_ANISO, R);
    const f = a.map((x, i) => x + fine * b[i]), cut = quantile(f, 1 - frac), c = hex(CAMO[name]);
    f.forEach((x, i) => { if (x > cut) out[i] = c; });
  }
  // (a square's print a little uneven)
  return out.map((c) => { const k = 1 + 0.008 * R.n(); return c.map((x) => Math.min(1, x * k)); });
}

/** a channel of a tileable map sampled at (u, v) in tiles, bilinear, wrapped */
function sample(img, c, u, v) {
  const { w, h, ch, px } = img, x = (((u % 1) + 1) % 1) * w - 0.5, y = (((v % 1) + 1) % 1) * h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (i, j) => px[(((j + h) % h) * w + ((i + w) % w)) * ch + Math.min(c, ch - 1)];
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

/** an image saved as a JPEG (sips), RGB bytes */
function jpeg(file, w, h, rgb, tmp, q = 92) {
  writeFileSync(`${tmp}/o.png`, pngBytes(w, h, rgb, 3));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), `${tmp}/o.png`, '--out', file], { stdio: 'ignore' });
}

/** a map read at `n` px (sips) */
function load(file, n, tmp) {
  execFileSync('sips', ['-z', String(n), String(n), '-s', 'format', 'png', file, '--out', `${tmp}/l.png`], { stdio: 'ignore' });
  return readPng(readFileSync(`${tmp}/l.png`));
}

/** the ripstop's roughness from its shading (the yarns' tops a little smoother than the gaps), 0..255 */
const roughOf = (mod) => Math.round(255 * (0.78 - 0.16 * (mod / 255 - 0.5)));

function make(tmp) {
  const made = [];
  // ripstop, as made: its shading the colour map (greyed and evened by fabric.mjs), its normal, its roughness
  {
    const id = 'ripstop', dir = `${OUT}/${id}`, S = 1024;
    mkdirSync(dir, { recursive: true });
    const mod = load(`${FROM}/ripstop_mod.png`, S, tmp), nor = load(`${FROM}/ripstop_nor.png`, S, tmp);
    const d = new Uint8Array(3 * S * S), n = new Uint8Array(3 * S * S), r = new Uint8Array(3 * S * S);
    for (let i = 0; i < S * S; i++) {
      const m = mod.px[i * mod.ch];
      d.fill(m, 3 * i, 3 * i + 3); r.fill(roughOf(m), 3 * i, 3 * i + 3);
      for (let c = 0; c < 3; c++) n[3 * i + c] = nor.px[i * nor.ch + c];
    }
    jpeg(`${dir}/${id}_diff_tile.jpg`, S, S, d, tmp); jpeg(`${dir}/${id}_nor_gl_tile.jpg`, S, S, n, tmp, 95); jpeg(`${dir}/${id}_rough_tile.jpg`, S, S, r, tmp);
    made.push({ source: 'made-fabrics', id, name: 'Ripstop', kind: 'Ripstop', categories: ['woven', 'ripstop'], tags: ['woven', 'ripstop', 'uniform', 'plain weave'],
      sizeM: [RIP_TILE, RIP_TILE], maps: [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`],
      author: 'Adam (generated)', via: 'the Ghana police uniform (Blender, /Volumes/Arx 1T/police-shadas)', licence: LICENCE, cc0: true });
  }
  // the camo over the ripstop, ten repeats of it a tile
  {
    const id = 'camo_ripstop', dir = `${OUT}/${id}`, S = CAMO_CELLS * CAMO_PX, cells = camoCells();
    mkdirSync(dir, { recursive: true });
    const mod = load(`${FROM}/ripstop_mod.png`, 1024, tmp), nor = load(`${FROM}/ripstop_nor.png`, 1024, tmp);
    const d = new Uint8Array(3 * S * S), n = new Uint8Array(3 * S * S), r = new Uint8Array(3 * S * S);
    const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, u = ((x + 0.5) / S) * CAMO_REPEATS, v = ((y + 0.5) / S) * CAMO_REPEATS;
      const m = sample(mod, 0, u, v), shade = 2 * (m / 255), cell = cells[Math.floor(y / CAMO_PX) * CAMO_CELLS + Math.floor(x / CAMO_PX)];
      // (the weave's shading over the print as the Blender shader did it: the colour times twice the shading map, round 1)
      for (let c = 0; c < 3; c++) d[3 * i + c] = Math.round(255 * toSrgb(Math.min(1, toLin(cell[c]) * (0.6 + 0.4 * shade))));
      for (let c = 0; c < 3; c++) n[3 * i + c] = Math.round(sample(nor, c, u, v));
      r.fill(roughOf(m), 3 * i, 3 * i + 3);
    }
    jpeg(`${dir}/${id}_diff_tile.jpg`, S, S, d, tmp); jpeg(`${dir}/${id}_nor_gl_tile.jpg`, S, S, n, tmp, 95); jpeg(`${dir}/${id}_rough_tile.jpg`, S, S, r, tmp);
    made.push({ source: 'made-fabrics', id, name: 'Blue digital camo, ripstop', kind: 'Camo', categories: ['woven', 'ripstop', 'camo'], tags: ['woven', 'ripstop', 'camo', 'uniform', 'patterned'],
      group: 'pattern', patterned: true, px: 1024, sizeM: [CAMO_TILE, CAMO_TILE], maps: [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`],
      author: 'Adam (generated)', via: 'the Ghana police uniform (Blender, /Volumes/Arx 1T/police-shadas): its camo_texture remade on a 0.48 m tile', licence: LICENCE, cc0: true });
  }
  // the belt's webbing
  {
    const id = 'webbing', dir = `${OUT}/${id}`, S = 512, M = WEB_TILE / S;
    mkdirSync(dir, { recursive: true });
    const hgt = new Float64Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // (x along the belt, y across it: the ribs along x, each its picks along it, every other rib a half pick on)
      const v = (y * M) / WEB_RIB, rib = Math.floor(v), fr = v - rib, across = Math.sin(Math.PI * fr) ** 0.7;
      const pick = 0.5 + 0.5 * Math.cos((2 * Math.PI * x * M) / WEB_PICK + (rib % 2) * Math.PI);
      hgt[y * S + x] = across * (0.75 + 0.25 * pick);
    }
    const d = new Uint8Array(3 * S * S), n = new Uint8Array(3 * S * S), r = new Uint8Array(3 * S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, h = hgt[i], hx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x + S - 1) % S)], hy = hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x];
      d.fill(Math.round(255 * (0.55 + 0.45 * h)), 3 * i, 3 * i + 3);
      const k = 2.2, nx = -k * hx, ny = k * hy, l = Math.hypot(nx, ny, 1);
      n[3 * i] = Math.round(127.5 + 127.5 * (nx / l)); n[3 * i + 1] = Math.round(127.5 + 127.5 * (ny / l)); n[3 * i + 2] = Math.round(127.5 + 127.5 * (1 / l));
      r.fill(Math.round(255 * (0.62 - 0.14 * h)), 3 * i, 3 * i + 3);
    }
    jpeg(`${dir}/${id}_diff_tile.jpg`, S, S, d, tmp); jpeg(`${dir}/${id}_nor_gl_tile.jpg`, S, S, n, tmp, 95); jpeg(`${dir}/${id}_rough_tile.jpg`, S, S, r, tmp);
    made.push({ source: 'made-fabrics', id, name: 'Nylon webbing', kind: 'Webbing', categories: ['woven', 'webbing'], tags: ['woven', 'webbing', 'nylon', 'belt', 'uniform'],
      sizeM: [WEB_TILE, WEB_TILE], maps: [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`],
      author: 'Adam (generated)', via: 'the Ghana police uniform\'s belt (Kobina\'s photo of its webbing)', licence: LICENCE, cc0: true });
  }
  // the flag's embroidered patch
  {
    const id = 'ghana_flag_patch', dir = `${OUT}/${id}`, S = 1024, M = FLAG_W / S, top = Math.round((S * FLAG_H) / FLAG_W);
    mkdirSync(dir, { recursive: true });
    const d = new Uint8Array(3 * S * S), n = new Uint8Array(3 * S * S), r = new Uint8Array(3 * S * S), hgt = new Float64Array(S * S);
    const col = new Array(S * S);
    // (the star: five points round the gold band's middle, its points' radius a third of the band's height... a
    // Ghana flag's star is as high as the gold band, its points up)
    const cx = S / 2, cy = top / 2, Ro = top / 6, Ri = Ro * 0.382;
    const star = Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? Ri : Ro; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
    const inStar = (x, y) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = star[i], [xj, yj] = star[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const R = rng(29);
    const stag = Array.from({ length: 4096 }, () => R.u());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, border = x < S * 0.012 || x >= S * 0.988 || y < S * 0.012 || (y >= top - S * 0.012 && y < top);
      let c = FLAG.black, ang = 20;
      if (y >= top) { c = FLAG.black; }
      else if (border) c = FLAG.black;
      else if (inStar(x + 0.5, y + 0.5)) { c = FLAG.black; ang = -50; }
      else c = y < top / 3 ? FLAG.red : y < (2 * top) / 3 ? FLAG.gold : FLAG.green;
      // (the satin fill: rows across the stitches' way, each stitch's ends staggered along its row)
      const a = (ang * Math.PI) / 180, s = (x * Math.cos(a) + y * Math.sin(a)) * M, t = (-x * Math.sin(a) + y * Math.cos(a)) * M;
      const row = Math.floor(t / STITCH_ROW), fr = t / STITCH_ROW - row, ridge = Math.sin(Math.PI * fr) ** 0.6;
      const ph = s / STITCH_LEN + stag[((row % 4096) + 4096) % 4096], end = ph - Math.floor(ph), dip = Math.min(1, Math.min(end, 1 - end) / 0.06);
      const h = ridge * (0.55 + 0.45 * dip);
      hgt[i] = h; col[i] = c;
    }
    const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, h = hgt[i], c = col[i];
      // (the thread's sheen along its ridge)
      for (let k = 0; k < 3; k++) d[3 * i + k] = Math.round(255 * toSrgb(Math.min(1, toLin(c[k]) * (0.62 + 0.5 * h))));
      const hx = hgt[y * S + Math.min(S - 1, x + 1)] - hgt[y * S + Math.max(0, x - 1)], hy = hgt[Math.min(S - 1, y + 1) * S + x] - hgt[Math.max(0, y - 1) * S + x];
      const k = 1.6, nx = -k * hx, ny = k * hy, l = Math.hypot(nx, ny, 1);
      n[3 * i] = Math.round(127.5 + 127.5 * (nx / l)); n[3 * i + 1] = Math.round(127.5 + 127.5 * (ny / l)); n[3 * i + 2] = Math.round(127.5 + 127.5 * (1 / l));
      r.fill(Math.round(255 * (0.5 - 0.15 * h)), 3 * i, 3 * i + 3);
    }
    jpeg(`${dir}/${id}_diff_tile.jpg`, S, S, d, tmp, 95); jpeg(`${dir}/${id}_nor_gl_tile.jpg`, S, S, n, tmp, 95); jpeg(`${dir}/${id}_rough_tile.jpg`, S, S, r, tmp);
    made.push({ source: 'made-fabrics', id, name: 'Ghana flag patch, embroidered', kind: 'Patch', categories: ['embroidery', 'patch'], tags: ['embroidery', 'patch', 'flag', 'uniform', 'patterned'],
      group: 'pattern', patterned: true, hidden: true, px: S, sizeM: [FLAG_W, FLAG_W], maps: [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`],
      author: 'Adam (generated)', via: 'the Ghana police uniform\'s sleeve flag (Blender: textures/ghana_flag_patch.png, embroidered here)', licence: LICENCE, cc0: true });
  }
  // the hi-vis vest's polyester tricot: a warp knit's wales up the cloth, each a column of V loops, and its roughness
  // Kobina's vest model's (HIVIS: its fabric 0.6)
  {
    const id = 'hivis_tricot', dir = `${OUT}/${id}`, S = 512, M = HIVIS.tile / S, R = rng(5).u;
    mkdirSync(dir, { recursive: true });
    const hgt = new Float64Array(S * S), jit = Float64Array.from({ length: 64 * 64 }, () => R() - 0.5);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // (x across the wales, y up them: in each wale's course a loop's two legs leaning in to its foot, a V)
      const u = (x * M) / HIVIS.wale, w = Math.floor(u), fu = u - w - 0.5;
      const v = (y * M) / HIVIS.course, c = Math.floor(v), fv = v - c;
      const leg = Math.abs(fu) - 0.22 * (1 - fv), side = Math.exp(-((leg / 0.16) ** 2));
      const a = jit[(c % 64) * 64 + (w % 64)];
      hgt[y * S + x] = (0.35 + 0.65 * side) * (0.92 + 0.16 * a) * (0.85 + 0.15 * Math.sin(Math.PI * fv));
    }
    const d = new Uint8Array(3 * S * S), n = new Uint8Array(3 * S * S), r = new Uint8Array(3 * S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, h = hgt[i], hx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x + S - 1) % S)], hy = hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x];
      d.fill(Math.round(255 * (0.78 + 0.22 * h)), 3 * i, 3 * i + 3);
      const k = 1.1, nx = -k * hx, ny = k * hy, l = Math.hypot(nx, ny, 1);
      n[3 * i] = Math.round(127.5 + 127.5 * (nx / l)); n[3 * i + 1] = Math.round(127.5 + 127.5 * (ny / l)); n[3 * i + 2] = Math.round(127.5 + 127.5 * (1 / l));
      r.fill(Math.round(255 * (HIVIS.rough + 0.08 * (0.6 - h))), 3 * i, 3 * i + 3);
    }
    jpeg(`${dir}/${id}_diff_tile.jpg`, S, S, d, tmp); jpeg(`${dir}/${id}_nor_gl_tile.jpg`, S, S, n, tmp, 95); jpeg(`${dir}/${id}_rough_tile.jpg`, S, S, r, tmp);
    made.push({ source: 'made-fabrics', id, name: 'Hi-vis polyester tricot', kind: 'Tricot', categories: ['knit', 'tricot'], tags: ['knit', 'tricot', 'polyester', 'hi-vis', 'workwear'],
      sizeM: [HIVIS.tile, HIVIS.tile], maps: [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`],
      author: 'Adam (generated)', via: HIVIS.via, licence: LICENCE_HIVIS, cc0: true });
  }
  // the vest's retro-reflective tape: glass beads bound on a fabric backing, a fine even grain of them, smoother than the
  // cloth (Kobina's vest model's tape 0.32)
  {
    const id = 'reflective_tape', dir = `${OUT}/${id}`, S = 512, M = TAPE_TILE / S, R = rng(9).u;
    mkdirSync(dir, { recursive: true });
    // (the beads: a grain of cells TAPE_BEAD across, each a dome a little above or below its neighbours)
    const N = Math.round(TAPE_TILE / TAPE_BEAD), lift = Float64Array.from({ length: N * N }, () => R());
    const hgt = new Float64Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x * M) / TAPE_BEAD, v = (y * M) / TAPE_BEAD, cu = Math.floor(u), cv = Math.floor(v);
      const du = u - cu - 0.5, dv = v - cv - 0.5, dome = Math.max(0, 1 - 4 * (du * du + dv * dv));
      hgt[y * S + x] = dome * (0.7 + 0.3 * lift[(cv % N) * N + (cu % N)]);
    }
    const d = new Uint8Array(3 * S * S), n = new Uint8Array(3 * S * S), r = new Uint8Array(3 * S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, h = hgt[i], hx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x + S - 1) % S)], hy = hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x];
      d.fill(Math.round(255 * (0.86 + 0.14 * h)), 3 * i, 3 * i + 3);
      const k = 0.6, nx = -k * hx, ny = k * hy, l = Math.hypot(nx, ny, 1);
      n[3 * i] = Math.round(127.5 + 127.5 * (nx / l)); n[3 * i + 1] = Math.round(127.5 + 127.5 * (ny / l)); n[3 * i + 2] = Math.round(127.5 + 127.5 * (1 / l));
      r.fill(Math.round(255 * (HIVIS.tapeRough + 0.1 * (0.5 - h))), 3 * i, 3 * i + 3);
    }
    jpeg(`${dir}/${id}_diff_tile.jpg`, S, S, d, tmp); jpeg(`${dir}/${id}_nor_gl_tile.jpg`, S, S, n, tmp, 95); jpeg(`${dir}/${id}_rough_tile.jpg`, S, S, r, tmp);
    made.push({ source: 'made-fabrics', id, name: 'Retro-reflective tape', kind: 'Tape', categories: ['tape', 'reflective'], tags: ['tape', 'reflective', 'glass bead', 'hi-vis', 'workwear'],
      sizeM: [TAPE_TILE, TAPE_TILE], maps: [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`],
      author: 'Adam (generated)', via: HIVIS.via, licence: LICENCE_HIVIS, cc0: true });
  }
  return made;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tmp = `${tmpdir()}/made-fabrics-${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  try {
    const made = make(tmp), j = JSON.parse(readFileSync(SOURCES, 'utf8'));
    j.made = made;
    writeFileSync(SOURCES, JSON.stringify(j, null, 1));
    for (const e of made) console.log(`made:${e.id} ${e.sizeM[0]} m: ${OUT}/${e.id}`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
