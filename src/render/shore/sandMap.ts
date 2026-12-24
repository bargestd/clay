// The sand patches (src/shore/settings.ts) as the ground's shader reads them: how far a point is from the nearest
// outline, how sharp that edge is, which patches lie either side, and each patch's settings. As the grass patches' turf
// map (src/render/turfMap.ts, whose shader reader and whose rasteriser this uses): three squares round the camera, texels
// of 0.25, 1 and 8 m, drawn in Rust in the shore's worker when the camera has gone an eighth of a square from the
// middle or a patch changed, never on the page's thread.
//
// It lies in the ground classes' texture, in the room the turf map's rows leave at their right where there is some (none
// taken then), else in rows of its own. 256 texels a side: the three squares and the settings are 0.8 MB of texels.
// Cost: with no patch, nothing (no worker, no message, not in the shader). With one: a frame, three comparisons; a
// redraw, an upload of 256 kB; a pixel, one fetch, five by an outline, three more in a patch.
//
// A wrack line (src/shore/lines.ts) is a slot of the same map, laid over the patches: its outline is made in Rust from its
// line and its width, and the shader lays its weed and shells across it (sandGlsl.ts sandPatch), the sand under it left as it is.
import * as THREE from 'three';
import { sandSet, sandWindow } from '../../shore/client';
import { SAND_PATCH_MOST, patchRow, wrackRow, type SandKindRec, type SandPatchRec } from '../../shore/settings';
import { wrackRuns, type WrackRec } from '../../shore/lines';
import type { GroundPaint } from '../groundPaint';
import { sandU, setSandKinds } from './sandGlsl';

// (a row of the table eight texels, of which five are used: sixteen bytes, right under any unpacking)
const N = 256, ROW = 8;
const LEVELS = [{ s: 0.25, band: 4, at: sandU.uSmA, o: sandU.uSmOA }, { s: 1, band: 16, at: sandU.uSmB, o: sandU.uSmOB }, { s: 8, band: 64, at: sandU.uSmC, o: sandU.uSmOC }];

/** where the map's four blocks (each 2 N by N texels) go in a class texture `w` wide whose turf map (`turf` rows, `tn`
 *  texels a level) lies under its `h` rows, and the rows to add for them */
export function sandPlaces(w: number, h: number, turf: number, tn: number): { at: [number, number][]; rows: number } {
  const at: [number, number][] = [], per = tn > 0 ? Math.max(1, Math.floor(w / (2 * tn))) : 0;
  // (the turf map's last row of blocks: four blocks, 2 tn wide, per side by side)
  const x0 = turf > 0 ? (((4 - 1) % per) + 1) * 2 * tn : 0, y0 = h + turf - (turf > 0 ? Math.max(tn, 256) : 0);
  if (turf > 0) for (let y = y0; y + N <= h + turf; y += N) for (let x = x0; x + 2 * N <= w; x += 2 * N) if (at.length < 4) at.push([x, y]);
  if (at.length === 4) return { at, rows: 0 };
  const side = Math.max(1, Math.floor(w / (2 * N)));
  return { at: [0, 1, 2, 3].map((k) => [(k % side) * 2 * N, h + turf + Math.floor(k / side) * N]), rows: Math.ceil(4 / side) * N };
}

export class SandMap {
  private readonly table = new Uint8Array(ROW * N * 2);
  private readonly mid = LEVELS.map(() => ({ x: NaN, z: NaN, due: true, busy: false }));
  private slots = 0;
  private version = 0;
  private live = false;
  private sent = '';
  private covers = '';
  /** told the first time there is a patch: the ground's shader takes the map's code in (terrain.ts setSandMap) */
  onNeed: (() => void) | null = null;
  /** told when what the patches cover is another (their squares drawn again after an edit, not as the camera moves): the
   *  grass keeps out from under them (grass.ts groundChanged) */
  onChange: (() => void) | null = null;
  private told = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly gp: GroundPaint, at: [number, number][]) {
    [...LEVELS.map((l) => l.o), sandU.uSmOT].forEach((o, k) => o.value.set(at[k][0], at[k][1]));
    sandU.uSmN.value = N;
  }

  /** the kinds, the patches (a later one lies over an earlier) and the wrack lines over them, as they are now */
  set(kinds: readonly SandKindRec[], list: readonly SandPatchRec[], wracks: readonly WrackRec[] = []): void {
    setSandKinds(kinds);
    const p = list.filter((q) => !q.hidden && q.ring.length >= 3).slice(0, SAND_PATCH_MOST), l = wrackRuns(wracks).slice(0, SAND_PATCH_MOST - p.length), all = p.length + l.length;
    if (all && this.onNeed) { this.onNeed(); this.onNeed = null; }
    this.slots = all;
    if (!all) { const had = this.live; sandU.uSmOn.value = 0; this.live = false; this.sent = ''; for (const m of this.mid) m.x = NaN; if (had) this.onChange?.(); return; }
    this.table.fill(0);
    p.forEach((q, k) => this.table.set(patchRow(q, kinds), (k + 1) * ROW * 2));
    l.forEach((r, k) => this.table.set(wrackRow(r.of), (p.length + k + 1) * ROW * 2));
    this.put(sandU.uSmOT.value.x, sandU.uSmOT.value.y, ROW, N, this.table);
    // (a setting changed and no outline: the squares are as they were, the table alone is new)
    const key = JSON.stringify([p.map((q) => [q.ring, q.edge ?? 0]), l.map((r) => [r.q, r.of.width])]), cover = p.map((q) => q.cover).join();
    if (cover !== this.covers) { this.covers = cover; this.told = -1; if (key === this.sent && this.live) this.tell(); }
    if (key === this.sent) return;
    this.sent = key;
    this.version++;
    const start = new Uint32Array(all + 1), half = new Float32Array(all), of = [...p.map((q) => q.ring), ...l.map((r) => r.q)];
    of.forEach((q, k) => { start[k + 1] = start[k] + q.length; });
    const pts = new Float32Array(start[all] * 2), sharp = new Float32Array(start[all]);
    of.forEach((q, k) => q.forEach(([x, y], i) => { pts[(start[k] + i) * 2] = x; pts[(start[k] + i) * 2 + 1] = -y; }));
    p.forEach((q, k) => { if (q.edge) for (let i = 0; i < q.ring.length; i++) sharp[start[k] + i] = q.edge[i] ?? 0; });
    l.forEach((r, k) => { half[p.length + k] = r.of.width / 2; });
    sandSet(pts, start, sharp, Uint8Array.from(of, (_q, k) => k + 1), half);
    for (const m of this.mid) m.due = true;
  }

  /** a frame: a square whose middle the camera has left, or that a change made old, asked of the worker */
  update(camera: THREE.Vector3): void {
    if (!this.slots) return;
    for (let k = 0; k < LEVELS.length; k++) {
      const m = this.mid[k], far = N * LEVELS[k].s * 0.125;
      if (!m.busy && (m.due || !(Math.abs(camera.x - m.x) < far && Math.abs(camera.z - m.z) < far))) void this.draw(k, camera.x, camera.z);
    }
  }
  /** whether every square is drawn as the patches stand (scripted shots) */
  get settled(): boolean { return !this.slots || (this.live && this.mid.every((m) => !m.busy && !m.due)); }

  private async draw(k: number, cx: number, cz: number): Promise<void> {
    const { s, band, at, o } = LEVELS[k], m = this.mid[k], v = this.version;
    m.busy = true;
    m.due = false;
    const x0 = Math.round(cx / s - N / 2) * s, z0 = Math.round(cz / s - N / 2) * s, d = await sandWindow(x0, z0, s, N, band);
    m.busy = false;
    if (!d?.length) { m.due = true; return; }
    if (v !== this.version) m.due = true;
    if (!this.slots) return;
    this.put(o.value.x, o.value.y, 2 * N, N, d);
    at.value.set(x0, z0, 1 / s, band / 127);
    m.x = x0 + (N * s) / 2; m.z = z0 + (N * s) / 2;
    this.live ||= this.mid.every((q) => q.x === q.x);
    sandU.uSmOn.value = this.live ? 1 : 0;
    if (this.settled) this.tell();
  }
  private tell(): void {
    if (this.told === this.version) return;
    this.told = this.version;
    this.onChange?.();
  }

  private put(x: number, y: number, w: number, h: number, data: Uint8Array): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, st = this.renderer.state, tex = this.gp.texture;
    this.renderer.initTexture(tex);
    const t = (this.renderer.properties.get(tex) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!t) return;
    st.activeTexture(gl.TEXTURE0);
    st.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL]) st.pixelStorei(p, false);
    for (const p of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) st.pixelStorei(p, 0);
    st.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RG_INTEGER, gl.UNSIGNED_BYTE, data);
  }
}
