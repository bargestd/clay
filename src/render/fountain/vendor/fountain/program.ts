// A fountain's program as a texture: one row a channel, PROG_W samples over the loop, RGBA half floats: the pump's
// speed (0..1), the light (0..1), a hue and how much of it. Made once when the fountains are set; the shaders read it
// at each parcel's own launch time with linear filtering, so nothing about the show is computed on the CPU a frame.
import * as THREE from 'three';
import type { Program } from './spec';

export const PROG_W = 1920;

/** every fountain's channels, one after the other; returns the texture and each program's first row */
export function programTexture(programs: Program[]): { tex: THREE.DataTexture; first: number[]; rows: number } {
  const rows = Math.max(1, programs.reduce((n, p) => n + p.channels.length, 0));
  const data = new Uint16Array(PROG_W * rows * 4);
  const first: number[] = [];
  let row = 0;
  const half = THREE.DataUtils.toHalfFloat;
  for (const p of programs) {
    first.push(row);
    const len = Math.min(64, Math.max(1, p.length));
    for (const ch of p.channels) {
      // the pump answers slowly (a first-order lag), run over two loops so the start joins the end
      const lag = ch.lag ?? 0.6, dt = len / PROG_W, k = lag > 0 ? 1 - Math.exp(-dt / lag) : 1;
      let s = ch.speed(0);
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < PROG_W; i++) {
        const t = i * dt;
        s += (Math.min(1, Math.max(0, ch.speed(t))) - s) * k;
        if (pass === 0) continue;
        const o = (row * PROG_W + i) * 4;
        data[o] = half(s);
        data[o + 1] = half(Math.min(1, Math.max(0, ch.light ? ch.light(t) : 1)));
        const h = ch.hue ? ch.hue(t) : -1;
        data[o + 2] = half(h >= 0 ? h - Math.floor(h) : 0);
        data[o + 3] = half(h >= 0 ? 1 : 0);
      }
      row++;
    }
  }
  const tex = new THREE.DataTexture(data, PROG_W, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { tex, first, rows };
}

/** the pump's speed for a channel at time t on the CPU (the pools' landing zones), the same lag as the texture */
export class ProgramReader {
  private readonly rows: Float32Array[] = [];
  constructor(programs: Program[]) {
    for (const p of programs) {
      const len = Math.min(64, Math.max(1, p.length));
      for (const ch of p.channels) {
        const lag = ch.lag ?? 0.6, dt = len / PROG_W, k = lag > 0 ? 1 - Math.exp(-dt / lag) : 1;
        const out = new Float32Array(PROG_W);
        let s = ch.speed(0);
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < PROG_W; i++) {
          s += (Math.min(1, Math.max(0, ch.speed(i * dt))) - s) * k;
          if (pass) out[i] = s;
        }
        this.rows.push(out);
      }
    }
  }
  speed(row: number, len: number, t: number): number {
    const r = this.rows[row];
    if (!r) return 0;
    const x = (((t / len) % 1) + 1) % 1 * PROG_W, i = Math.floor(x), f = x - i;
    return r[i % PROG_W] * (1 - f) + r[(i + 1) % PROG_W] * f;
  }
}
