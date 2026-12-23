// The eye getting used to the shade under the beach bars' roofs (Kobina, 22 Dec 2026: the bars built up to be used). The
// picture has one exposure, set for the city in the sun, and in it a bar in its own shade read as a cellar; an eye that
// steps in opens up within a second or two, the sand outside going bright behind it. So by day the exposure is up to
// `Quality.eye` times the city's where the camera is under such a roof, eased over time: one number in the grade that is
// there anyway. Where that is comes with the landmark, two bytes a cell of 1.6 m (public/data/v1/landmarks/<id>.shade.bin,
// pipeline/accra_pipeline/beach.py write_shade), read at the camera alone.
const HAVE = /-beach$/;
interface Shade { x0: number; y0: number; step: number; w: number; h: number; base: number; deep: Uint8Array; top: Uint8Array }

export class Eye {
  /** what the exposure is multiplied by */
  k = 1;
  private readonly maps = new Map<string, Shade | null>();
  private readonly live: string[] = [];
  private x = Infinity;
  private y = Infinity;
  constructor(private readonly dataRoot: string, private readonly most: number) {}

  attach(id: string): void {
    if (!HAVE.test(id) || this.live.includes(id)) return;
    this.live.push(id);
    if (this.maps.has(id)) return;
    this.maps.set(id, null);
    void fetch(`${this.dataRoot}landmarks/${id}.shade.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
      if (!b) return;
      const [x0, y0, step, w, h, base] = new Float32Array(b, 0, 6);
      this.maps.set(id, { x0, y0, step, w, h, base, deep: new Uint8Array(b, 24, w * h), top: new Uint8Array(b, 24 + w * h, w * h) });
    }).catch(() => {});
  }

  detach(id: string): void { const i = this.live.indexOf(id); if (i >= 0) this.live.splice(i, 1); }

  /** how deep in a roof's shade a place is, 0 to 1: nothing over the roofs or off the map */
  private at(m: Shade, x: number, y: number, z: number): number {
    const u = (x - m.x0) / m.step - 0.5, v = (y - m.y0) / m.step - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= m.w - 1 || j >= m.h - 1) return 0;
    const a = j * m.w + i, s = u - i, t = v - j, d = m.deep;
    if (z >= m.base + m.top[a + (s > 0.5 ? 1 : 0) + (t > 0.5 ? m.w : 0)] / 10) return 0;
    return ((d[a] * (1 - s) + d[a + 1] * s) * (1 - t) + (d[a + m.w] * (1 - s) + d[a + m.w + 1] * s) * t) / 255;
  }

  /** a frame: the camera's place and the way it looks (metres east, north, up), the seconds since the last. Half by where it
   *  is and half by what is before it, 3 to 10 m off: from the sand a bar opens up as one walks up to it, and from inside
   *  the beach is not blown out */
  update(x: number, y: number, z: number, fx: number, fy: number, fz: number, dt: number, day: boolean): number {
    let want = 1;
    if (day) for (let n = 0; n < this.live.length; n++) {
      const m = this.maps.get(this.live[n]);
      if (!m) continue;
      const k = 0.5 * this.at(m, x, y, z) + (this.at(m, x + fx * 3, y + fy * 3, z + fz * 3) + this.at(m, x + fx * 6, y + fy * 6, z + fz * 6) + this.at(m, x + fx * 10, y + fy * 10, z + fz * 10)) / 6;
      if (k > 0) want = 1 + (this.most - 1) * k;
    }
    // (opening up takes longer than closing; a jump of the camera is there at once)
    const jump = Math.abs(x - this.x) + Math.abs(y - this.y) > 15;
    this.x = x; this.y = y;
    this.k = jump ? want : this.k + (want - this.k) * (1 - Math.exp(-dt / (want > this.k ? 0.9 : 0.45)));
    return this.k;
  }
}
