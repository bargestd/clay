// The editor's lines drawn thick and bright enough to see over any part of the city (a WebGL line is one pixel, whatever
// its width): three's screen-space lines (LineSegments2, a quad a segment), a bright line over a darker, wider halo,
// both over everything (no depth test). For the selection's box, the brush's ring, an outline being drawn, a sound's
// reach. Their points are written into the one buffer made at the start (no allocation as the pointer moves).
// The editor only: nothing of it exists in play.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { viewRect } from '../ui/viewport';

/** the editor's colours for what it draws on the city */
export const EDITOR_LINE = { select: 0xffd21a, brush: 0xffd21a, draw: 0x3fd0ff, reach: 0xffd21a, core: 0x9dff8a } as const;

export class FatLine {
  readonly group = new THREE.Group();
  private readonly geo = new LineSegmentsGeometry();
  private readonly buf: Float32Array;
  private readonly mats: LineMaterial[];
  private n = 0;

  /** `max` segments at most; `width` the bright line's in CSS pixels (its halo is that and 3 more) */
  constructor(private readonly max: number, color: number, width = 3, name = 'editor_line') {
    this.buf = new Float32Array(max * 6);
    this.geo.setPositions(this.buf);
    this.geo.instanceCount = 0;
    this.mats = [
      new LineMaterial({ color: 0x000000, linewidth: width + 3, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }),
      new LineMaterial({ color, linewidth: width, transparent: true, depthTest: false, depthWrite: false }),
    ];
    this.mats.forEach((m, i) => {
      const l = new LineSegments2(this.geo, m);
      l.frustumCulled = false;
      l.renderOrder = 999 + i;
      l.raycast = () => {};
      // (its width is in pixels of the view it is drawn into: the editor's viewport)
      l.onBeforeRender = () => { m.resolution.set(viewRect.w || 1, viewRect.h || 1); };
      this.group.add(l);
    });
    this.group.name = name;
    this.group.visible = false;
  }

  set color(c: number) { this.mats[1].color.setHex(c); }
  get visible(): boolean { return this.group.visible; }
  set visible(v: boolean) { this.group.visible = v && this.n > 0; }

  /** the segments' end points, 6 numbers a segment (x y z x y z), `count` of them */
  segments(p: ArrayLike<number>, count: number): void {
    this.n = Math.min(count, this.max);
    for (let i = 0; i < this.n * 6; i++) this.buf[i] = p[i];
    this.done();
  }

  /** a line through `count` points (x y z each), closed back to the first if `closed` */
  through(p: ArrayLike<number>, count: number, closed: boolean): void {
    const segs = Math.min(closed ? count : count - 1, this.max);
    for (let s = 0; s < segs; s++) {
      const a = s * 3, b = ((s + 1) % count) * 3;
      this.buf.set([p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2]], s * 6);
    }
    this.n = Math.max(0, segs);
    this.done();
  }

  /** a box's twelve edges */
  box(b: THREE.Box3): void {
    const x = [b.min.x, b.max.x], y = [b.min.y, b.max.y], z = [b.min.z, b.max.z];
    let k = 0;
    const seg = (i0: number, j0: number, k0: number, i1: number, j1: number, k1: number) => {
      this.buf[k++] = x[i0]; this.buf[k++] = y[j0]; this.buf[k++] = z[k0];
      this.buf[k++] = x[i1]; this.buf[k++] = y[j1]; this.buf[k++] = z[k1];
    };
    for (const j of [0, 1]) for (const kk of [0, 1]) seg(0, j, kk, 1, j, kk);
    for (const i of [0, 1]) for (const kk of [0, 1]) seg(i, 0, kk, i, 1, kk);
    for (const i of [0, 1]) for (const j of [0, 1]) seg(i, j, 0, i, j, 1);
    this.n = 12;
    this.done();
  }

  private done(): void {
    const attr = this.geo.attributes.instanceStart as THREE.InterleavedBufferAttribute;
    attr.data.needsUpdate = true;
    this.geo.instanceCount = this.n;
    if (!this.n) this.group.visible = false;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.geo.dispose();
    for (const m of this.mats) m.dispose();
  }
}
