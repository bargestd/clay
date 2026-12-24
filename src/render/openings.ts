// The buildings' openings records on the GPU (Quality.openings; src/gen/openings.ts): every attached chunk's records in
// rows of one texture, and a 16 x 16 page table saying where each chunk's rows start. A wall finds its record by the tag
// the kernel put on its vertices (the chunk's ci & 15, cj & 15 and the building's index in it): the facade shader
// (src/render/openingsGlsl.ts) reads the page, then the record. No draw binds anything of its own: one material.
//
// Rows are taken when a chunk's buildings attach and given back when they go; a chunk's rows are sent once (a range a
// row, three's partial upload). Two chunks 16 apart cannot both be loaded (the buildings' reach is under 3.5 km: 7
// chunks each way), so the page table's 16 x 16 never holds two.
import * as THREE from 'three';
import { OPEN_PER_ROW, OPEN_W } from '../gen/openings';
import { memory } from '../stream/memory';

const ROW_TEXELS = OPEN_W * OPEN_PER_ROW;

export interface OpenSlot { page: number; row: number; rows: number; n: number }

/** the facade shader's uniforms for the records (createBuildingMaterial's look.openU) */
export type OpeningsUniforms = { uOpenRec: { value: THREE.DataTexture | null }; uOpenPage: { value: THREE.DataTexture | null }; uOpenOn: { value: number } };
/** uOpenOn: 0 draws every building as without the openings, on the same programs (tools/looks/openprof.mjs's A/B) */
export const OPEN_LIVE = { uOpenOn: { value: 1 } };

export class OpeningsStore {
  readonly uniforms: OpeningsUniforms = { uOpenRec: { value: null }, uOpenPage: { value: null }, uOpenOn: OPEN_LIVE.uOpenOn };
  private rec!: THREE.DataTexture;
  private page: THREE.DataTexture;
  private used: Uint8Array;
  /** the slot holding each page now */
  private pages: (OpenSlot | null)[] = new Array(256).fill(null);
  private bytes = 0;
  private fresh = true;
  /** rows in use, buildings held (for the overlay and the tools) */
  stats = { rows: 0, buildings: 0, chunks: 0, capacity: 0 };

  constructor(rows = 256) {
    this.page = new THREE.DataTexture(new Uint8Array(16 * 16 * 4), 16, 16, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.page.needsUpdate = true;
    this.uniforms.uOpenPage.value = this.page;
    this.used = new Uint8Array(0);
    this.alloc(rows);
  }

  private alloc(rows: number): void {
    const old = this.rec;
    const data = new Uint8Array(ROW_TEXELS * rows * 4);
    if (old) data.set((old.image.data as Uint8Array).subarray(0, Math.min(data.length, old.image.data!.length)));
    const t = new THREE.DataTexture(data, ROW_TEXELS, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.needsUpdate = true;
    // (until its first upload, which sends it whole, no ranges: a range would send only itself)
    this.fresh = true;
    t.onUpdate = () => { this.fresh = false; };
    this.rec = t;
    this.uniforms.uOpenRec.value = t;
    const u = new Uint8Array(rows);
    u.set(this.used.subarray(0, Math.min(rows, this.used.length)));
    this.used = u;
    if (old) old.dispose();
    memory.remove('openings', this.bytes);
    this.bytes = data.length + 16 * 16 * 4;
    memory.add('openings', this.bytes);
    this.stats.capacity = rows * OPEN_PER_ROW;
  }

  /** a chunk's records (OPEN_W texels a building, as the worker wrote them) into rows of their own; its page told */
  attach(ci: number, cj: number, rec: Uint8Array): OpenSlot | null {
    const n = rec.length / (OPEN_W * 4);
    if (!n) return null;
    const rows = Math.ceil(n / OPEN_PER_ROW);
    let row = this.find(rows);
    if (row < 0) {
      this.alloc(Math.min(4096, Math.max(this.used.length * 2, this.used.length + rows)));
      row = this.find(rows);
      if (row < 0) return null;
    }
    this.used.fill(1, row, row + rows);
    const data = this.rec.image.data as Uint8Array;
    data.set(rec, row * ROW_TEXELS * 4);
    // (a range a row: three sends a row at most in one call)
    for (let k = 0; k < rows && !this.fresh; k++) {
      const texels = k < rows - 1 ? ROW_TEXELS : (n - k * OPEN_PER_ROW) * OPEN_W;
      this.rec.addUpdateRange((row + k) * ROW_TEXELS * 4, texels * 4);
    }
    this.rec.needsUpdate = true;
    const page = (ci & 15) + 16 * (cj & 15);
    const old = this.pages[page];
    if (old) this.free(old);
    const slot: OpenSlot = { page, row, rows, n };
    this.pages[page] = slot;
    const p = this.page.image.data as Uint8Array, o = page * 4;
    p[o] = row & 255; p[o + 1] = row >> 8; p[o + 2] = n & 255; p[o + 3] = (n >> 8) | 128;
    this.page.needsUpdate = true;
    this.stats.chunks++; this.stats.rows += rows; this.stats.buildings += n;
    return slot;
  }

  /** a chunk's records gone (a slot replaced since by the same page's next is left alone: it was freed then) */
  detach(slot: OpenSlot | null | undefined): void {
    if (!slot || this.pages[slot.page] !== slot) return;
    this.free(slot);
    this.pages[slot.page] = null;
    const p = this.page.image.data as Uint8Array;
    p.fill(0, slot.page * 4, slot.page * 4 + 4);
    this.page.needsUpdate = true;
  }

  private free(s: OpenSlot): void {
    this.used.fill(0, s.row, s.row + s.rows);
    this.stats.chunks--; this.stats.rows -= s.rows; this.stats.buildings -= s.n;
  }

  private find(rows: number): number {
    const u = this.used;
    for (let r = 0, run = 0; r < u.length; r++) {
      run = u[r] ? 0 : run + 1;
      if (run === rows) return r - rows + 1;
    }
    return -1;
  }
}
