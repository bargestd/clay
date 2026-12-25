// A fish drawn without a graphics chip, for the step sheets (so that no test page is open for them): from the side, from above, or
// anywhere, with its picture, its see-through edges cut, one light. Orthographic, four samples a pixel.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

/** `mesh`: position, normal, uv, index; `pic`: { data (rgba), w, h }; `view`: yaw and pitch (radians; 0, 0: its left side, nose to the
 *  right); `px`: how many pixels its length `len` is. An rgba picture `w` x `h` with `back` behind it */
export function draw(mesh, pic, { yaw = 0, pitch = 0, px, len, w, h, back = [58, 92, 104], ss = 2, cull = false }) {
  const W = w * ss, H = h * ss, z = new Float32Array(W * H).fill(-1e9), rgb = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = (back[c] / 255) ** 2.2;
  const k = (px * ss) / len, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), n = mesh.position.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  const turn = (a, o, i) => { const x = a[i * 3], y = a[i * 3 + 1], q = a[i * 3 + 2], x1 = x * cy + q * sy, z1 = -x * sy + q * cy; o[i * 3] = x1; o[i * 3 + 1] = y * cp - z1 * sp; o[i * 3 + 2] = y * sp + z1 * cp; };
  for (let i = 0; i < n; i++) { turn(mesh.position, P, i); turn(mesh.normal, N, i); P[i * 3] = P[i * 3] * k + W / 2; P[i * 3 + 1] = H / 2 - P[i * 3 + 1] * k; }
  // the picture's halves, each half the one before: the one whose texels are about a sample wide
  const mips = [pic]; while (mips[mips.length - 1].w > 8) { const a = mips[mips.length - 1], b = { w: a.w >> 1, h: a.h >> 1 }; b.data = new Uint8Array(b.w * b.h * 4); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const s = [0, 0, 0, 0]; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = ((y * 2 + j) * a.w + x * 2 + i) * 4, al = a.data[q + 3] + 1; for (let c = 0; c < 3; c++) s[c] += a.data[q + c] * al; s[3] += al; } const q = (y * b.w + x) * 4; for (let c = 0; c < 3; c++) b.data[q + c] = s[c] / s[3]; b.data[q + 3] = s[3] / 4 - 1; } mips.push(b); }
  const L = [0.35, 0.8, 0.5], ix = mesh.index;
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], qx = P[c * 3], qy = P[c * 3 + 1], area = (bx - ax) * (qy - ay) - (qx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9 || (cull && area > 0)) continue;
    const uv = mesh.uv, ua = Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1])) * pic.w * pic.h, m = mips[Math.max(0, Math.min(mips.length - 1, Math.round(0.5 * Math.log2(Math.max(1e-6, ua / Math.abs(area))))))];
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, qy))); y <= Math.min(H - 1, Math.ceil(Math.max(ay, by, qy))); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, qx))); x <= Math.min(W - 1, Math.ceil(Math.max(ax, bx, qx))); x++) {
      const X = x + 0.5, Y = y + 0.5, wb = ((X - ax) * (qy - ay) - (qx - ax) * (Y - ay)) / area, wc = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / area, wa = 1 - wb - wc;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const d = wa * P[a * 3 + 2] + wb * P[b * 3 + 2] + wc * P[c * 3 + 2], o = y * W + x;
      if (d <= z[o]) continue;
      const u = wa * uv[a * 2] + wb * uv[b * 2] + wc * uv[c * 2], v = wa * uv[a * 2 + 1] + wb * uv[b * 2 + 1] + wc * uv[c * 2 + 1], q = (Math.min(m.h - 1, Math.max(0, Math.floor(v * m.h))) * m.w + Math.min(m.w - 1, Math.max(0, Math.floor(u * m.w)))) * 4;
      if (m.data[q + 3] < 110) continue;
      z[o] = d;
      let nx = wa * N[a * 3] + wb * N[b * 3] + wc * N[c * 3], ny = wa * N[a * 3 + 1] + wb * N[b * 3 + 1] + wc * N[c * 3 + 1], nz = wa * N[a * 3 + 2] + wb * N[b * 3 + 2] + wc * N[c * 3 + 2]; const nl = (Math.hypot(nx, ny, nz) || 1) * (nz < 0 ? -1 : 1); nx /= nl; ny /= nl; nz /= nl;
      const lit = 0.45 + 0.75 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      for (let e = 0; e < 3; e++) rgb[o * 3 + e] = (m.data[q + e] / 255) ** 2.2 * lit;
    }
  }
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += rgb[((y * ss + j) * W + x * ss + i) * 3 + c]; out[(y * w + x) * 4 + c] = Math.min(255, 255 * (s / (ss * ss)) ** (1 / 2.2)); } out[(y * w + x) * 4 + 3] = 255; }
  return { data: out, w, h };
}
/** pictures laid on a sheet: [{ pic, x, y, times }], `times`: how many times larger each pixel is shown */
export function sheet(w, h, list, back = [24, 28, 32]) {
  const d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) d.set([...back, 255], i * 4);
  for (const { pic, x, y, times = 1 } of list) for (let j = 0; j < pic.h * times; j++) for (let i = 0; i < pic.w * times; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = (Math.floor(j / times) * pic.w + Math.floor(i / times)) * 4; d.set(pic.data.subarray(q, q + 4), (Y * w + X) * 4); }
  return { data: d, w, h };
}
const crcT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function png(file, { data, w, h }) {
  const raw = Buffer.alloc(h * (w * 4 + 1)); for (let y = 0; y < h; y++) Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}
