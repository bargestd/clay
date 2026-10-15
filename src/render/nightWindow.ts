// The night light around the camera (15 Oct 2026, when the east made the city 58 x 34 km): layer 0 of an array texture
// of `n` x `n` pixels of `px` metres, read by world position modulo its size (it wraps), so as the camera moves only
// the strips it uncovers are painted (by the world worker, src/gen/nightPainter.ts) and sent up, one a frame, each at
// most an eighth of the layer. Layer 1 is the whole detail domain, coarse, for where the window does not reach (the
// shader: materials.ts STREETLIGHT_GLSL; one sampler, as the terrain's fragment shader has no unit to spare). It costs
// the preset's window whatever the size of the city, and the window is painted only at night.
import * as THREE from 'three';
import type { NightPixels } from '../gen/nightPainter';
import type { NightRect } from '../workers/protocol';

type Rect = [number, number, number, number];      // x0, y0, x1, y1 (local metres)

const NONE: Rect = [1, 1, 0, 0];

function intersect(a: Rect, b: Rect): Rect | null {
  const r: Rect = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return r[0] < r[2] && r[1] < r[3] ? r : null;
}

/** `a` less `b` (which lies inside it, or is null) as up to four rectangles */
function minus(a: Rect, b: Rect | null): Rect[] {
  if (!b) return [a];
  const out: Rect[] = [];
  if (b[0] > a[0]) out.push([a[0], a[1], b[0], a[3]]);
  if (b[2] < a[2]) out.push([b[2], a[1], a[2], a[3]]);
  if (b[1] > a[1]) out.push([b[0], a[1], b[2], b[1]]);
  if (b[3] < a[3]) out.push([b[0], b[3], b[2], a[3]]);
  return out;
}

export class NightWindow {
  readonly texture: THREE.DataArrayTexture;
  /** the window's size (m) */
  readonly size: number;
  /** how far the window moves at a time (m): an eighth of it, on whole pixels */
  private readonly step: number;
  /** the window all painted, and the one being painted */
  private cur: Rect | null = null;
  private target: Rect | null = null;
  private readonly asked = new Map<number, { i: number; j: number }>();
  private readonly queue: { img: NightPixels; i: number; j: number }[] = [];
  private nextId = 1;
  // (one source texture and one position, refilled for each strip: nothing is made a frame; a data texture, so the
  // copy is texSubImage3D from bytes)
  private readonly src = new THREE.DataTexture(null, 1, 1);
  private readonly at = new THREE.Vector3();

  /** `win`: the uniform that tells the shader where the window is painted */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly n: number, private readonly px: number,
    private readonly ask: (r: NightRect) => void, private readonly win: THREE.Vector4) {
    this.size = n * px;
    this.step = Math.round(n / 8) * px;
    const t = new THREE.DataArrayTexture(null, n, n, 2);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.generateMipmaps = true;
    t.flipY = false;
    t.source.dataReady = false;           // allocated empty (texStorage3D), filled by copies
    t.needsUpdate = true;                 // (three allocates a texture only once its version is past 0)
    renderer.initTexture(t);
    this.texture = t;
    win.set(...NONE);
  }

  /** GPU bytes, both layers with their mips */
  get gpuBytes(): number { return Math.round((this.n * this.n * 4 * 2 * 4) / 3); }

  /** the coarse layer (the whole domain, n x n) */
  setFar(img: NightPixels): void {
    this.upload(img, 0, 0, 1);
  }

  private upload(img: NightPixels, i: number, j: number, layer: number): void {
    this.src.image = { data: img.data, width: img.w, height: img.h } as unknown as typeof this.src.image;
    this.at.set(i, j, layer);
    this.renderer.copyTextureToTexture(this.src, this.texture, null, this.at);       // (and the mips)
  }

  /** Every frame at night: send one painted strip up; once the window is all painted and the camera has moved a step,
   *  ask for the strips the next window uncovers. */
  update(x: number, y: number): void {
    const q = this.queue.shift();
    if (q) {
      this.upload(q.img, q.i, q.j, 0);
      if (!this.asked.size && !this.queue.length && this.target) { this.cur = this.target; this.win.set(...this.cur); }
      return;
    }
    if (this.asked.size) return;
    const s = this.size, st = this.step;
    const x0 = Math.round((x - s / 2) / st) * st, y0 = Math.round((y - s / 2) / st) * st;
    const c = this.cur;
    if (c && Math.abs(c[0] - x0) < 1e-3 && Math.abs(c[1] - y0) < 1e-3) return;
    const next: Rect = [x0, y0, x0 + s, y0 + s];
    // while the new strips are painted, what the old window and the new share is what the shader may read
    const keep = c ? intersect(c, next) : null;
    this.win.set(...(keep ?? NONE));
    this.target = next;
    for (const r of minus(next, keep)) this.request(r);
  }

  /** a strip painted by the world worker */
  onRect(id: number, img: NightPixels): void {
    const a = this.asked.get(id);
    if (!a) return;
    this.asked.delete(id);
    this.queue.push({ img, i: a.i, j: a.j });
  }

  /** Ask for a rectangle in pieces that do not cross the texture's edges (it wraps) and hold at most an eighth of it. */
  private request(r: Rect): void {
    const { n, px } = this;
    const mod = (v: number) => ((v % n) + n) % n;
    const I0 = Math.round(r[0] / px), I1 = Math.round(r[2] / px);
    const J0 = Math.round(-r[3] / px), J1 = Math.round(-r[1] / px);          // rows run south from the north edge
    for (let I = I0; I < I1;) {
      const w = Math.min(I1 - I, n - mod(I));
      const rows = Math.max(1, Math.floor((n * n) / 8 / w));
      for (let J = J0; J < J1;) {
        const h = Math.min(J1 - J, n - mod(J), rows);
        const id = this.nextId++;
        this.asked.set(id, { i: mod(I), j: mod(J) });
        this.ask({ type: 'nightRect', id, x0: I * px, y1: -J * px, w, h, px });
        J += h;
      }
      I += w;
    }
  }
}
