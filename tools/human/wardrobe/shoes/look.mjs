// The shoes' colours for the fit's pictures (fit.mjs): each triangle coloured from its material's map at its middle
// (a copy of each map made small with macOS's sips into .cache/human/shoe-maps, read with Node's own zlib), else its
// material's colour. The pictures are the checks' (lib.mjs render: flat, one colour a triangle); the editor draws the
// maps themselves.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { here } from '../../../clay.mjs';

const CACHE = here('.cache/human/shoe-maps');

/** a PNG's pixels as RGB (8 or 16 bits, grey, RGB, palette, with or without alpha; not interlaced) */
export function readPng(buf) {
  let o = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0, pal = null;
  const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), kind = buf.toString('latin1', o + 4, o + 8), data = buf.subarray(o + 8, o + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (kind === 'PLTE') pal = data;
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    o += 12 + len;
  }
  if (interlace) throw new Error('an interlaced PNG');
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], bpp = Math.max(1, (ch * depth) / 8), stride = Math.ceil((w * ch * depth) / 8);
  const raw = inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h * 3), line = new Uint8Array(stride), prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let p = src[i];
      if (f === 1) p += a; else if (f === 2) p += b; else if (f === 3) p += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = p & 255;
    }
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 3, sample = (k) => (depth === 16 ? line[(x * ch + k) * 2] : depth === 8 ? line[x * ch + k] : (line[(x * depth) >> 3] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1));
      if (type === 3) { const i = sample(0); px[at] = pal[3 * i]; px[at + 1] = pal[3 * i + 1]; px[at + 2] = pal[3 * i + 2]; }
      else if (ch <= 2) { const g = depth < 8 ? (sample(0) * 255) / ((1 << depth) - 1) : sample(0); px[at] = px[at + 1] = px[at + 2] = g; }
      else { px[at] = sample(0); px[at + 1] = sample(1); px[at + 2] = sample(2); }
    }
    prev.set(line);
  }
  return { w, h, px };
}

const maps = new Map();
/** a map file made small (the longest side 256) and read; null when it cannot be */
export function smallMap(file) {
  if (maps.has(file)) return maps.get(file);
  let m = null;
  try {
    mkdirSync(CACHE, { recursive: true });
    const out = `${CACHE}/${file.replace(/[^\w.-]+/g, '_')}.png`;
    if (!existsSync(out) || statSync(out).mtimeMs < statSync(file).mtimeMs) execFileSync('sips', ['-s', 'format', 'png', '-Z', '256', file, '--out', out], { stdio: 'ignore' });
    m = readPng(readFileSync(out));
  } catch { m = null; }
  maps.set(file, m);
  return m;
}

/** each triangle's colour (Uint8Array, 3 a triangle) of a packed shoe side: its material's map (a look's over it) at
 *  the triangle's middle UV (OBJ's: v up), else the material's colour */
export function triangleColours(dir, manifest, side, look = manifest.looks[0]) {
  const nt = side.index.length / 3, out = new Uint8Array(3 * nt);
  const byMat = manifest.materials.map((mt, i) => {
    const f = look?.maps?.[String(i)] ?? mt.map;
    return { map: f ? smallMap(`${dir}/${f}`) : null, color: mt.color.map((c) => Math.round(255 * Math.pow(c, 1 / 2.2))) };
  });
  for (const g of side.data.groups) {
    const { map, color } = byMat[g.material] ?? { map: null, color: [200, 200, 200] };
    for (let t = g.first; t < g.first + g.count; t++) {
      if (!map) { out.set(color, 3 * t); continue; }
      let u = 0, v = 0;
      for (let k = 0; k < 3; k++) { const i = side.index[3 * t + k]; u += side.uv[2 * i] / 3; v += side.uv[2 * i + 1] / 3; }
      u -= Math.floor(u); v -= Math.floor(v);
      const x = Math.min(map.w - 1, Math.floor(u * map.w)), y = Math.min(map.h - 1, Math.floor((1 - v) * map.h)), at = (y * map.w + x) * 3;
      out[3 * t] = map.px[at]; out[3 * t + 1] = map.px[at + 1]; out[3 * t + 2] = map.px[at + 2];
    }
  }
  return out;
}
