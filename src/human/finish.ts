// A pose finished in its person's body worker (worker.ts 'finish'), so the page's main thread only draws it (Kobina,
// 7 Dec 2026: "distributing rendering and moving things off main thread"). Measured on 19 people in the street-life
// playground, the main thread was busy all the time, 26 ms a frame, two thirds of it here after each pose: the base
// layer's shape (37 %), the placed shoes' press (22 %), the skin's bounds (8 %) (docs/perf/2026-12-07-street19-diag.json).
// It runs the same functions the page runs (shoe.ts shoeMaps and pressFeet, baseLayer.ts shapeOver, three's bounds'
// rule), on the same posed skin, so the pose drawn is the same; a person of the crowd asks for it (spawn.ts), the window
// never does. Each setup carries its version, and each pose says which it was finished with: a pose finished with an
// older one (in flight while the outfit changed) is done again on the page, or drawn as it came where that cannot be
// undone (figure.ts drawPosed, shoes/placed.ts drawn).
import { BaseLayerShape, shapeOver, type LayerShapeSetup } from './baseLayer';
import type { Finished } from './protocol';
import { pressFeet, shoeMaps, type ShoePress } from './wardrobe/shoes/shoe';

export class PoseFinisher {
  /** a 'finish' came: the poses are finished from now on */
  asked = false;
  private shoes: ShoePress | null = null;
  private shoesKey = -1;
  private layer: LayerShapeSetup | null = null;
  private layerKey = -1;
  private shape: BaseLayerShape | null = null;

  set(shoes: ShoePress | null, shoesKey: number, layer: LayerShapeSetup | null, layerKey: number): void {
    this.asked = true;
    this.shoes = shoes;
    this.shoesKey = shoesKey;
    // (the shape's making, its neighbours and its edge, once a setup)
    if (layer !== this.layer || layerKey !== this.layerKey) {
      // (made as the figure makes it, buildBaseLayer: its iso the default)
      this.shape = layer ? new BaseLayerShape({ src: layer.src }, layer.layer, layer.vertices, layer.field, layer.exposed) : null;
    }
    this.layer = layer;
    this.layerKey = layerKey;
  }

  /** the pose's skin (`position`, pressed in place), and what the page draws with it */
  finish(position: Float32Array, normal: Float32Array, street: Float32Array, bones: Float32Array): Finished {
    const t0 = performance.now();
    let shoeHide: Uint32Array | null = null;
    const d = this.shoes;
    if (d) {
      const { F, W, V } = shoeMaps(d, street, bones);
      shoeHide = pressFeet(position, d, F, W, V);
    }
    let shape: Finished['shape'] = null;
    const L = this.layer, s = this.shape;
    if (L && s) {
      const n = 3 * L.vertices, out = L.outside ? { pos: new Float32Array(n), nrm: new Float32Array(n) } : undefined;
      shape = { pos: new Float32Array(n), nrm: new Float32Array(n), outPos: out?.pos ?? null, outNrm: out?.nrm ?? null };
      shapeOver(s, position, normal, shape.pos, shape.nrm, L.offset, out, L.outer);
    }
    return { shoes: d ? this.shoesKey : -1, shoeHide, layer: this.layerKey, shape, bounds: bounds(position), ms: performance.now() - t0 };
  }
}

/** three's computeBoundingBox and computeBoundingSphere on these positions: the box's min and max, and the sphere at
 *  the box's centre reaching the farthest point */
export function bounds(p: Float32Array): Float64Array {
  const o = new Float64Array(10);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z;
    if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  let r2 = 0;
  for (let i = 0; i < p.length; i += 3) {
    const dx = p[i] - cx, dy = p[i + 1] - cy, dz = p[i + 2] - cz, d = dx * dx + dy * dy + dz * dz;
    if (d > r2) r2 = d;
  }
  o.set([x0, y0, z0, x1, y1, z1, cx, cy, cz, Math.sqrt(r2)]);
  return o;
}
