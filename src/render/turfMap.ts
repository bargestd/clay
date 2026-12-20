// The turf map (20 Dec 2026, Kobina: "currently all grass have nice blending edges that looks really great for natural
// unattended grass but not kempt lawns. I want to be able to select one or more nodes and define which kind of edge
// should be there"): the grass patches (src/grass/settings.ts GrassPatchIn) as the ground's shader (terrain.ts), the
// blades and their field (grass.ts) read them: how far a point is from the nearest outline, how sharp that edge is, which
// patches lie either side, and each patch's withering, mowing and season. The ground classes are cells of 10 m with
// blended, wandering borders: right for grass that grew, too coarse for a lawn's edge.
//
// Three squares round the camera, each finer within the next: texels of 0.25 m, 1.5 m and 10 m. The grass worker draws
// them in Rust from the outlines (wasm/accra-grass turf.rs) when the camera has gone an eighth of a square from its
// middle or a patch changed. They lie in spare rows of the ground classes' texture (groundPaint.ts): the terrain's shader
// has no sampler left for one of its own. The blades read a copy in a texture of their own (3 MB, made with the first
// sharp edge): reading the classes' texture from their vertices cost Ultra 3 ms a frame.
//
// Cost (perf-gate): with no patch that needs it (settings.ts mapNeeded) nothing: no message, and not in the shaders. With
// patches, a frame: three comparisons. A redraw: the worker's 1 to 4 ms and an upload of one square (1 MB at 512 texels).
// Pixels: in a square, one fetch; by an outline, five; in a patch, its settings' three to seven. Texels a side:
// Quality.grassTurf.
import * as THREE from 'three';
import { grassTurf, grassTurfSet } from '../grass/client';
import { PATCH_CAP, edgeLevel, grassOf, mapNeeded, sharpPatch, witherOf, type GrassPatchIn, type GrassRec } from '../grass/settings';
import type { GroundPaint } from './groundPaint';
import { grassDry, turfTexture, turfU } from './grassGlsl';
import { memory } from '../stream/memory';

/** a texel of each level (m), and how far either side of an outline its distances reach (m) */
const LEVELS = [{ s: 0.25, band: 4, at: turfU.uTfA, o: turfU.uTfOA }, { s: 1.5, band: 24, at: turfU.uTfB, o: turfU.uTfOB }, { s: 10, band: 80, at: turfU.uTfC, o: turfU.uTfOC }];
/** a patch's settings: texels of two bytes (turfLook) */
const ROW = 8;

/** the blocks' places (texels): the levels, each twice its width (distances, then patches), and the settings' rows, as
 *  many side by side as the grid is wide */
const perRow = (w: number, n: number) => Math.max(1, Math.floor(w / (2 * n)));
/** the rows the map needs in a class texture `w` texels wide, at `n` texels a level (Quality.grassTurf) */
export const turfRows = (w: number, n: number): number => (n > 0 && w >= 2 * n ? Math.ceil(4 / perRow(w, n)) * Math.max(n, 256) : 0);

/** the withering of the grass in no patch, on every preset: All grass's, and the roads' grass's (null: All grass's) */
export function setGrassDry(all: GrassRec, road: GrassRec | null): void {
  const was = allDry;
  allDry = all.wither.amount > 0;
  const a = witherOf(all).dry;
  grassDry.uGDry.value.fromArray(a);
  grassDry.uGWilt.value.fromArray(witherOf(all).wilt);
  grassDry.uGDryR.value.fromArray(road ? witherOf(road).dry : a);
  if (was !== allDry) map?.again();
}
/** whether All grass is withered (a patch that is not then differs from it), and the map there is */
let allDry = false;
let map: TurfMap | null = null;

export class TurfMap {
  private readonly n: number;
  private readonly table: Uint8Array;
  /** each level's middle as drawn (world x, z; NaN: not yet), and whether it is to be drawn again */
  private readonly mid = LEVELS.map(() => ({ x: NaN, z: NaN, due: true, busy: false, drawn: -1 }));
  private live = false;
  private version = 0;
  private slots = 0;
  private own: THREE.DataTexture | null = null;
  private list: readonly GrassPatchIn[] = [];
  /** the outlines the worker has (their points, where each begins, how sharp): the squares are drawn from these alone */
  private sent: [Float32Array, Uint32Array, Float32Array] | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly gp: GroundPaint, n: number, private readonly db: readonly number[], private readonly blades: boolean) {
    this.n = gp.turfRows > 0 ? n : 0;
    const per = perRow(gp.w, n), step = Math.max(n, 256);
    [...LEVELS.map((l) => l.o), turfU.uTfOT].forEach((o, k) => o.value.set((k % per) * 2 * n, gp.h + Math.floor(k / per) * step));
    turfU.uTfN.value = this.n;
    this.table = new Uint8Array(ROW * 256 * 2);
    map = this;
  }

  /** the patches as they are, seen again (All grass withered, or no longer) */
  again(): void { this.set(this.list); }
  /** told the first time a patch needs the map: the ground's shader takes its code in (terrain.ts setTurf) */
  onNeed: (() => void) | null = null;

  /** the patches now (their slots: their order, as GrassBlades has them) */
  set(list: readonly GrassPatchIn[]): void {
    if (!this.n) return;
    this.list = list;
    const need = mapNeeded(list, allDry);
    if (need && this.onNeed) { this.onNeed(); this.onNeed = null; }
    // (the blades' own copy of the levels, with the first sharp edge: grassGlsl.ts TURF_BLADES_GLSL)
    if (this.blades && !this.own && list.some(sharpPatch)) {
      turfU.uTfMap.value = this.own = turfTexture(2 * this.n, 3 * this.n);
      memory.add('grass', 12 * this.n * this.n);
    }
    const p = list.slice(0, PATCH_CAP), t = this.table, d = this.db;
    t.fill(0);
    let nodes = 0;
    const start = new Uint32Array(p.length + 1);
    p.forEach((q, k) => { nodes += q.ring.length; start[k + 1] = nodes; });
    const pts = new Float32Array(nodes * 2), sharp = new Float32Array(nodes);
    p.forEach((q, k) => {
      let cx = 0, cy = 0;
      q.ring.forEach(([x, y], i) => { const o = start[k] + i; pts[o * 2] = x; pts[o * 2 + 1] = -y; sharp[o] = edgeLevel(q.edge?.[i]); cx += x; cy += y; });
      const o = (k + 1) * ROW * 2, r = grassOf(q.rec);
      t.set(witherOf(r).bytes, o);
      t[o + 8] = sharpPatch(q) ? Math.round(q.cover * 200) : 255;
      t[o + 9] = r.season === null ? 255 : Math.round(r.season * 200);
      const [mx, my] = ringMiddle(cx / q.ring.length, cy / q.ring.length, d);
      t[o + 10] = mx >> 8; t[o + 11] = mx & 255; t[o + 12] = my >> 8; t[o + 13] = my & 255;
    });
    this.slots = need ? p.filter((q) => q.ring.length >= 3).length : 0;
    if (!this.slots) { turfU.uTfOn.value = 0; this.live = false; return; }
    this.put(this.gp.texture, turfU.uTfOT.value.x, turfU.uTfOT.value.y, ROW, 256, t);
    // (a setting changed and no outline: the squares are as they were, the table alone is new)
    const same = (a: ArrayLike<number>, b: ArrayLike<number>) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
    if (this.live && this.sent && same(this.sent[0], pts) && same(this.sent[1], start) && same(this.sent[2], sharp)) return;
    this.version++;
    grassTurfSet(pts, start, sharp, Uint8Array.from(p, (_q, k) => k + 1));
    this.sent = [pts, start, sharp];
    for (const m of this.mid) m.due = true;
  }

  /** a frame: a level whose middle the camera has left, or that a patch's change made old, asked of the worker */
  update(camera: THREE.Vector3): void {
    if (!this.slots) return;
    for (let k = 0; k < LEVELS.length; k++) {
      const m = this.mid[k], far = this.n * LEVELS[k].s * 0.125;
      if (m.busy || (!m.due && Math.abs(camera.x - m.x) < far && Math.abs(camera.z - m.z) < far)) continue;
      void this.draw(k, camera.x, camera.z);
    }
  }

  private async draw(k: number, cx: number, cz: number): Promise<void> {
    const { s, band, at } = LEVELS[k], m = this.mid[k], n = this.n, v = this.version;
    m.busy = true;
    m.due = false;
    // (on the level's own grid, so a texel is the same ground wherever the square lies)
    const x0 = Math.round(cx / s - n / 2) * s, z0 = Math.round(cz / s - n / 2) * s;
    const d = await grassTurf(x0, z0, s, n, band).catch(() => null);
    m.busy = false;
    // (a patch changed meanwhile: shown all the same, so a drag is followed, and drawn again)
    if (!d?.length) { m.due = true; return; }
    if (v !== this.version) m.due = true;
    if (!this.slots) return;
    this.put(this.gp.texture, LEVELS[k].o.value.x, LEVELS[k].o.value.y, 2 * n, n, d);
    if (this.own) this.put(this.own, 0, k * n, 2 * n, n, d);
    at.value.set(x0, z0, 1 / s, band / 127);
    m.x = x0 + (n * s) / 2; m.z = z0 + (n * s) / 2;
    if (!this.live && this.mid.every((q) => q.x === q.x)) { this.live = true; }
    turfU.uTfOn.value = this.live ? 1 : 0;
    // (the blades' field was drawn from the patches as they were: again, once a change)
    if (m.drawn !== v) { m.drawn = v; if (k < 2) this.onChange?.(); }
  }
  /** told when a change of the patches is in the map (the blades' field reads it: src/render/grass.ts groundChanged) */
  onChange: (() => void) | null = null;

  /** a block of two-byte texels into its place in a texture: one call, its bytes alone */
  private put(tex: THREE.Texture, x: number, y: number, w: number, h: number, data: Uint8Array): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.renderer.initTexture(tex);
    const t = (this.renderer.properties.get(tex) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!t) return;
    this.renderer.state.activeTexture(gl.TEXTURE0);
    this.renderer.state.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL]) this.renderer.state.pixelStorei(p, false);
    for (const p of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) this.renderer.state.pixelStorei(p, 0);
    this.renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RG_INTEGER, gl.UNSIGNED_BYTE, data.subarray(0, w * h * 2));
  }
}

/** a ring's middle in the settings' two bytes an axis, over the detail domain, and back (the blades' table takes the
 *  same, so their rings and the ground's have one middle) */
const ringMiddle = (x: number, y: number, d: readonly number[]): [number, number] =>
  [Math.min(65535, Math.max(0, Math.round(((x - d[0]) / (d[2] - d[0])) * 65535))), Math.min(65535, Math.max(0, Math.round(((y - d[1]) / (d[3] - d[1])) * 65535)))];
export function turfMiddle(q: GrassPatchIn, d: readonly number[]): [number, number] {
  let cx = 0, cy = 0;
  for (const [x, y] of q.ring) { cx += x; cy += y; }
  const [a, b] = ringMiddle(cx / q.ring.length, cy / q.ring.length, d);
  return [d[0] + (a / 65535) * (d[2] - d[0]), d[1] + (b / 65535) * (d[3] - d[1])];
}
