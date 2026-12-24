// The street-life simulation's side of signals set while the game runs (wasm/accra-sim/src/placed.rs): where the
// junction near a placed traffic light is and what enters it, and the stop lines and timing given to its approaches.
// The simulation's worker is src/npc/life.ts's; it attaches here once its lane graph is in. Without street life
// nothing answers (probe gives null) and the lights run on their own (src/traffic/placedPoles.ts).
import type { SimRequest } from '../npc/layout';

let worker: Worker | null = null;
const asks = new Map<number, (out: Float32Array | null) => void>();
let next = 1;
const attached: (() => void)[] = [];

/** floats per approach in a probe's answer, after its three of head (kind, junction x, y): directed edge, the stop
 *  line's distance along it, its middle x, y, direction of travel (degrees), width, lanes */
export const PROBE_STRIDE = 7;

export const simSignals = {
  /** the simulation's worker, once its lane graph is in */
  attach(w: Worker): void {
    worker = w;
    for (const f of attached.splice(0)) f();
  },
  get ready(): boolean { return worker !== null; },
  /** `f` when the simulation attaches (now if it has) */
  onAttach(f: () => void): void { if (worker) f(); else attached.push(f); },
  answer(id: number, out: Float32Array): void {
    asks.get(id)?.(out);
    asks.delete(id);
  },
  /** the junction (or road) a light at (x, y) would control: null without the simulation */
  probe(x: number, y: number, reach: number): Promise<Float32Array | null> {
    const w = worker;
    if (!w) return Promise.resolve(null);
    return new Promise((done) => {
      const id = next++;
      asks.set(id, done);
      w.postMessage({ type: 'sigProbe', id, x, y, reach } satisfies SimRequest);
    });
  },
  /** how far over the ground someone standing at each point (x, y pairs) stands: a raised sidewalk's top, else 0
   *  (the simulation's own walk_raise, so a stander placed from the page, the railway's flagman, stands where its
   *  walkers do); null without the simulation */
  raiseAt(xy: Float32Array): Promise<Float32Array | null> {
    const w = worker;
    if (!w) return Promise.resolve(null);
    return new Promise((done) => {
      const id = next++;
      asks.set(id, done);
      w.postMessage({ type: 'raiseAt', id, xy } satisfies SimRequest);
    });
  },
  /** the city's signals' timing as the lights show it (Signals.timingTable), with amber and all-red: given to the
   *  simulation once it attaches (its lane graph has the timing signals.json had when it was made) */
  city(timing: Float32Array, amber: number, allRed: number): void {
    this.onAttach(() => worker!.postMessage({ type: 'sigCity', timing, amber, allRed } satisfies SimRequest));
  },
  set(des: Uint32Array, stops: Float32Array, timing: Float32Array): void {
    worker?.postMessage({ type: 'sigSet', des, stops, timing } satisfies SimRequest);
  },
  clear(des: Uint32Array): void {
    if (des.length) worker?.postMessage({ type: 'sigClear', des } satisfies SimRequest);
  },
  /** the city's own stop lines on these directed edges turned off, or back on (src/traffic/headEdits.ts) */
  off(des: Uint32Array, off: boolean): void {
    if (des.length) worker?.postMessage({ type: 'sigOff', des, off } satisfies SimRequest);
  },
};
