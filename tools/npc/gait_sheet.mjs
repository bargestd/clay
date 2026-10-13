// Contact sheets of the pedestrians' locomotion clips, to look at a gait without starting the game: for each clip,
// eight evenly spaced frames from the side (walking to the right) and from the front, as a jointed figure. Limbs are
// drawn at their thickness with the bones over them, the left side blue and the right side red, the torso and the
// pelvis as grey boxes at their width, each foot as its heel, ankle, ball and toe tip so the roll shows, on the
// ground line. A ninth cell traces where the head, hips, hands and ankles go over the whole cycle.
//
//   node tools/npc/gait_sheet.mjs [--dir=/where/the/pngs/go] [--only=walk,run] [--old] [--frames=8]
//                                 [--in=public/data/v1/npc/src] [--spiderbench=/path/to/spiderbench]
//
// It draws what tools/npc/gait_bake.mjs wrote (gait.bin, gait.json). `--old` draws spiderbench's own clips of the
// same names (old_<clip>.png) the same way, to compare. The PNGs go to --dir (default: accra-gait in the system's
// temporary folder). No browser and no image library: a small rasteriser and a PNG writer on node's zlib.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { ROOT, SPIDERBENCH, args, loadRig, footPoints, xf } from './gait_bake.mjs';

// ---- a canvas: straight alpha over white, capsules, discs, convex polygons, a 5 x 7 font

class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Float32Array(w * h * 3).fill(1); }
  blend(x, y, c, a) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const o = (y * this.w + x) * 3, p = this.px;
    p[o] += (c[0] - p[o]) * a; p[o + 1] += (c[1] - p[o + 1]) * a; p[o + 2] += (c[2] - p[o + 2]) * a;
  }
  /** A line with round ends, `r` pixels thick each side. A disc when both ends are the same point. */
  capsule(x0, y0, x1, y1, r, c, a = 1) {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
    for (let y = Math.floor(Math.min(y0, y1) - r - 1); y <= Math.ceil(Math.max(y0, y1) + r + 1); y++) {
      for (let x = Math.floor(Math.min(x0, x1) - r - 1); x <= Math.ceil(Math.max(x0, x1) + r + 1); x++) {
        const t = l2 > 0 ? Math.min(1, Math.max(0, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / l2)) : 0;
        const d = Math.hypot(x + 0.5 - x0 - dx * t, y + 0.5 - y0 - dy * t);
        this.blend(x, y, c, a * Math.min(1, Math.max(0, r - d + 0.5)));
      }
    }
  }
  /** A filled convex polygon, either winding, 3 x 3 samples a pixel. */
  poly(pts, c, a = 1) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, area = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    const s = Math.sign(area) || 1;
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
        let hit = 0;
        for (let k = 0; k < 9; k++) {
          const sx = x + (k % 3 + 0.5) / 3, sy = y + (Math.floor(k / 3) + 0.5) / 3;
          if (pts.every((p, i) => { const q = pts[(i + 1) % pts.length]; return s * ((q[0] - p[0]) * (sy - p[1]) - (q[1] - p[1]) * (sx - p[0])) >= 0; })) hit++;
        }
        this.blend(x, y, c, a * hit / 9);
      }
    }
  }
  rect(x, y, w, h, c, a = 1) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.blend(i, j, c, a); }
  text(s, x, y, c = [0.15, 0.15, 0.17], k = 2) {
    for (const ch of String(s).toUpperCase()) {
      const g = FONT[ch];
      if (g) for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r] >> (4 - q) & 1) this.rect(x + q * k, y + r * k, k, k, c);
      x += 6 * k;
    }
  }
  png() {
    const { w, h, px } = this, raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) for (let i = 0; i < w * 3; i++) raw[y * (w * 3 + 1) + 1 + i] = Math.round(Math.min(1, Math.max(0, px[y * w * 3 + i])) * 255);
    const chunk = (type, data) => {
      const b = Buffer.alloc(12 + data.length);
      b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8);
      b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
      return b;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
  }
}

const G = (s) => s.split(' ').map((r) => parseInt(r, 2));
const FONT = {
  A: G('01110 10001 10001 11111 10001 10001 10001'), B: G('11110 10001 10001 11110 10001 10001 11110'), C: G('01110 10001 10000 10000 10000 10001 01110'),
  D: G('11110 10001 10001 10001 10001 10001 11110'), E: G('11111 10000 10000 11110 10000 10000 11111'), F: G('11111 10000 10000 11110 10000 10000 10000'),
  G: G('01110 10001 10000 10111 10001 10001 01111'), H: G('10001 10001 10001 11111 10001 10001 10001'), I: G('01110 00100 00100 00100 00100 00100 01110'),
  J: G('00111 00010 00010 00010 00010 10010 01100'), K: G('10001 10010 10100 11000 10100 10010 10001'), L: G('10000 10000 10000 10000 10000 10000 11111'),
  M: G('10001 11011 10101 10101 10001 10001 10001'), N: G('10001 11001 10101 10011 10001 10001 10001'), O: G('01110 10001 10001 10001 10001 10001 01110'),
  P: G('11110 10001 10001 11110 10000 10000 10000'), Q: G('01110 10001 10001 10001 10101 10010 01101'), R: G('11110 10001 10001 11110 10100 10010 10001'),
  S: G('01111 10000 10000 01110 00001 00001 11110'), T: G('11111 00100 00100 00100 00100 00100 00100'), U: G('10001 10001 10001 10001 10001 10001 01110'),
  V: G('10001 10001 10001 10001 10001 01010 00100'), W: G('10001 10001 10001 10101 10101 11011 10001'), X: G('10001 10001 01010 00100 01010 10001 10001'),
  Y: G('10001 10001 01010 00100 00100 00100 00100'), Z: G('11111 00001 00010 00100 01000 10000 11111'),
  0: G('01110 10001 10011 10101 11001 10001 01110'), 1: G('00100 01100 00100 00100 00100 00100 01110'), 2: G('01110 10001 00001 00010 00100 01000 11111'),
  3: G('11110 00001 00001 01110 00001 00001 11110'), 4: G('00010 00110 01010 10010 11111 00010 00010'), 5: G('11111 10000 11110 00001 00001 10001 01110'),
  6: G('00110 01000 10000 11110 10001 10001 01110'), 7: G('11111 00001 00010 00100 01000 01000 01000'), 8: G('01110 10001 10001 01110 10001 10001 01110'),
  9: G('01110 10001 10001 01111 00001 00010 01100'), '.': G('00000 00000 00000 00000 00000 01100 01100'), '-': G('00000 00000 00000 11111 00000 00000 00000'),
  '/': G('00001 00001 00010 00100 01000 10000 10000'), ':': G('00000 01100 01100 00000 01100 01100 00000'), '=': G('00000 00000 11111 00000 11111 00000 00000'),
  '%': G('11000 11001 00010 00100 01000 10011 00011'), ',': G('00000 00000 00000 00000 01100 00100 01000'),
};

// ---- the figure

const BLUE = [0.13, 0.38, 0.85], RED = [0.86, 0.22, 0.16], INK = [0.16, 0.16, 0.18], GREY = [0.55, 0.57, 0.6], GROUND = [0.35, 0.3, 0.22];
const PPM = 140;                                                  // pixels a metre
const CELL = { side: 205, h: 312, top: 26, foot: 22, trace: 330 };  // 8 frames and the paths fit 2000 px

/**
 * Draws one frame. `m` holds the frame's nb x 12 floats at offset `o`; (cx, gy) is where the model's origin stands
 * on the ground in the picture; `front` looks at the walker's face (its left on our right), else from its right
 * side with forward to the right.
 */
function figure(cv, rig, foot, m, o, cx, gy, front) {
  const I = rig.index, B = rig.bones;
  const P = (p) => (front ? [cx + p[0] * PPM, gy - p[1] * PPM, p[2]] : [cx + p[2] * PPM, gy - p[1] * PPM, -p[0]]);    // the third is nearness
  const J = (name) => P(xf(m, o + I[name] * 12, B[I[name]].head));
  const at = (name, off) => P(xf(m, o + I[name] * 12, [B[I[name]].head[0] + off[0], B[I[name]].head[1] + off[1], B[I[name]].head[2] + off[2]]));
  const things = [];                                              // sorted far to near
  const limb = (a, b, r, c, bone = true) => things.push({ z: (a[2] + b[2]) / 2, draw: () => {
    cv.capsule(a[0], a[1], b[0], b[1], r * PPM, c, 0.28);
    if (bone) { cv.capsule(a[0], a[1], b[0], b[1], 1.6, c); cv.capsule(a[0], a[1], a[0], a[1], 3, c); cv.capsule(b[0], b[1], b[0], b[1], 3, c); }
  } });
  for (const S of ['L', 'R']) {
    const c = S === 'L' ? BLUE : RED, sx = S === 'L' ? 1 : -1;
    const hip = J('thigh' + S), knee = J('shin' + S), ank = J('foot' + S);
    limb(hip, knee, 0.07, c); limb(knee, ank, 0.05, c);
    const heel = at('foot' + S, foot.heel), ball = at('foot' + S, foot.ball), toe = at('foot' + S, foot.toe);
    things.push({ z: ank[2] + 0.001, draw: () => {
      if (front) {
        const w = 0.045 * PPM;                                    // a sole 9 cm wide, seen end on
        cv.poly([[heel[0] - w, heel[1]], [heel[0] + w, heel[1]], [ank[0] + w * 0.7, ank[1]], [ank[0] - w * 0.7, ank[1]]], c, 0.35);
        cv.poly([[toe[0] - w, toe[1]], [toe[0] + w, toe[1]], [ank[0] + w * 0.7, ank[1]], [ank[0] - w * 0.7, ank[1]]], c, 0.35);
      } else {
        cv.poly([heel, ank, ball].map((p) => [p[0], p[1]]), c, 0.45);
        cv.poly([heel, ball, toe].map((p) => [p[0], p[1]]), c, 0.45);
      }
      for (const [a, b] of [[heel, ank], [ank, ball], [ball, toe], [toe, heel]]) cv.capsule(a[0], a[1], b[0], b[1], 1.1, c);
    } });
    const sh = J('upperArm' + S), el = J('forearm' + S), wr = J('hand' + S), tip = at('hand' + S, [0.012 * sx, -0.16, 0.02]);
    limb(sh, el, 0.042, c); limb(el, wr, 0.034, c); limb(wr, tip, 0.028, c);
  }
  // the pelvis, the waist and the chest at their width and depth, as boxes that turn with their bones
  const box = (name, hw, hd, y0, y1) => {
    const h = front ? hw : hd, k = front ? 0 : 2;
    const c = [[-h, y0], [h, y0], [h, y1], [-h, y1]].map(([s, y]) => { const p = [0, y - B[I[name]].head[1], 0]; p[k] = s; return at(name, p); });
    things.push({ z: 0, draw: () => cv.poly(c.map((p) => [p[0], p[1]]), GREY, 0.3) });
  };
  box('hips', 0.15, 0.1, 0.86, 1.05);
  box('spine', 0.14, 0.095, 1.05, 1.2);
  box('chest', 0.17, 0.105, 1.2, 1.44);
  const spine = ['hips', 'spine', 'chest', 'neck', 'head'].map(J);
  things.push({ z: 0.0005, draw: () => {
    for (let i = 0; i + 1 < spine.length; i++) cv.capsule(spine[i][0], spine[i][1], spine[i + 1][0], spine[i + 1][1], 1.6, INK);
    for (const p of spine) cv.capsule(p[0], p[1], p[0], p[1], 3, INK);
    const skull = at('head', [0, 0.115, 0.02]), crown = at('head', [0, 0.215, 0.02]), nose = at('head', [0, 0.1, 0.125]);
    cv.capsule(skull[0], skull[1], skull[0], skull[1], 0.1 * PPM, INK, 0.22);
    cv.capsule(spine[4][0], spine[4][1], crown[0], crown[1], 1.3, INK);
    cv.capsule(skull[0], skull[1], nose[0], nose[1], 1.3, INK);    // the way the face points
  } });
  things.sort((a, b) => a.z - b.z).forEach((t) => t.draw());
}

/** One clip's sheet. `frame(f)` gives [array, offset] of frame f's matrices. */
function sheet(rig, foot, title, n, frame, shots) {
  const sideW = CELL.side, traceW = CELL.trace;
  const W = shots * sideW + traceW, H = CELL.top + CELL.h * 2 + CELL.foot;
  const cv = new Canvas(W, H);
  cv.text(title, 8, 6);
  const gSide = CELL.top + CELL.h - 34, gFront = CELL.top + CELL.h * 2 - 34;
  for (const g of [gSide, gFront]) {
    cv.rect(0, g, W, 1, GROUND);
    for (let y = 0.5; y <= 1.75; y += 0.5) cv.rect(0, Math.round(g - y * PPM), W, 1, [0.9, 0.9, 0.9]);     // every half metre
  }
  for (let k = 0; k < shots; k++) {
    const f = Math.round(k * n / shots) % n, [m, o] = frame(f);
    const cx = k * sideW + sideW / 2;
    cv.rect(k * sideW, CELL.top, 1, CELL.h * 2, [0.88, 0.88, 0.88]);
    cv.text(`F${f}`, k * sideW + 6, CELL.top + 4, GREY, 1);
    figure(cv, rig, foot, m, o, cx - 10, gSide, false);
    figure(cv, rig, foot, m, o, cx, gFront, true);
  }
  // traces over the cycle: side above, front below
  const x0 = shots * sideW;
  cv.rect(x0, CELL.top, 1, CELL.h * 2, [0.6, 0.6, 0.6]);
  cv.text('PATHS', x0 + 6, CELL.top + 4, GREY, 1);
  const I = rig.index, B = rig.bones;
  const tracks = [['head', [0, 0.115, 0.02], INK], ['hips', [0, 0, 0], INK], ['handL', [0, 0, 0], BLUE], ['handR', [0, 0, 0], RED], ['footL', [0, 0, 0], BLUE], ['footR', [0, 0, 0], RED],
    ['footL', foot.toe, BLUE], ['footL', foot.heel, BLUE]];
  for (const [name, off, c] of tracks) {
    const pts = [];
    for (let f = 0; f <= n; f++) { const [m, o] = frame(f % n); pts.push(xf(m, o + I[name] * 12, [B[I[name]].head[0] + off[0], B[I[name]].head[1] + off[1], B[I[name]].head[2] + off[2]])); }
    for (let f = 0; f < n; f++) {
      const a = pts[f], b = pts[f + 1], cxs = x0 + traceW / 2;
      cv.capsule(cxs + a[2] * PPM, gSide - a[1] * PPM, cxs + b[2] * PPM, gSide - b[1] * PPM, 0.7, c, 0.9);
      cv.capsule(cxs + a[0] * PPM, gFront - a[1] * PPM, cxs + b[0] * PPM, gFront - b[1] * PPM, 0.7, c, 0.9);
      cv.capsule(cxs + a[2] * PPM, gSide - a[1] * PPM, cxs + a[2] * PPM, gSide - a[1] * PPM, 1.5, c);
      cv.capsule(cxs + a[0] * PPM, gFront - a[1] * PPM, cxs + a[0] * PPM, gFront - a[1] * PPM, 1.5, c);
    }
  }
  cv.text('SIDE, WALKING RIGHT. BLUE = LEFT, RED = RIGHT. LINES EVERY 0.5 M', 8, H - CELL.foot + 6, GREY, 1);
  cv.text('FRONT: THE WALKER FACES US. PATHS: HEAD, HIPS, WRISTS, ANKLES, LEFT HEEL AND TOE TIP, A DOT A FRAME', 8 + 420, H - CELL.foot + 6, GREY, 1);
  return cv.png();
}

// ---- main

const a = args();
const sb = a.spiderbench ?? SPIDERBENCH;
const dir = path.resolve(a.dir ?? path.join(os.tmpdir(), 'accra-gait'));
const inDir = path.resolve(ROOT, a.in ?? 'public/data/v1/npc/src');
const shots = +(a.frames ?? 8);
const only = a.only ? a.only.split(',') : null;
const rig = loadRig(sb), foot = footPoints(rig);
fs.mkdirSync(dir, { recursive: true });

const meta = JSON.parse(fs.readFileSync(path.join(inDir, 'gait.json'), 'utf8'));
const bin = fs.readFileSync(path.join(inDir, 'gait.bin'));
const data = new Float32Array(bin.length / 4);
for (let i = 0; i < data.length; i++) data[i] = bin.readFloatLE(i * 4);
for (const c of meta.clips) {
  if (only && !only.includes(c.name)) continue;
  const title = `${c.name}  ${c.len} frames  ${c.speed} m/s  stride ${c.stride} m`;
  fs.writeFileSync(path.join(dir, `${c.name}.png`), sheet(rig, foot, title, c.len, (f) => [data, (c.row + f) * meta.nb * 12], shots));
  console.log(path.join(dir, `${c.name}.png`));
  if (a.old && rig.clips[c.name]) {
    const k = rig.clips[c.name];
    const t = `spiderbench ${c.name}  ${k.len} frames  ${(k.stride * 30 / k.len).toFixed(2)} m/s  stride ${k.stride} m`;
    fs.writeFileSync(path.join(dir, `old_${c.name}.png`), sheet(rig, foot, t, k.len, (f) => [rig.old(c.name, f), 0], shots));
    console.log(path.join(dir, `old_${c.name}.png`));
  }
}
