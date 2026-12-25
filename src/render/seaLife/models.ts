// The models of what grows under the water (species.ts) and in the rivers, made once in the place worker, in Rust, and handed over here: each
// plant kind at three levels of detail (wasm/accra-sea/src/seamodels.rs, in TypeScript here until 25 Dec 2026, the same to the bit:
// tools/sea/modelcheck.mjs), the four rocks (reefrock.rs, since 23 Dec 2026). The fish are kitFish.ts's.
// One model a kind, drawn instanced: a placement is its position, turn, size, stretch, phase and colour (species.ts SEA_INST). In metres, Y up,
// a plant standing on y = 0 at unit height (its size scales it), a rock formation a unit long.
import init, { ReefRock, SeaModel } from '../../wasm/sea/accra_sea.js';
import { PLANT_INDEX, PLANTS } from './species';

export interface SeaMesh {
  /** position, normal (bytes), colour (bytes, multiplied by the placement's), and four bytes: how far the surge moves it (0 at the root to 1 at a
   *  tip), the phase of its own blade or branch, its roughness, its metalness */
  pos: Float32Array; nrm: Int8Array; col: Uint8Array; ext: Uint8Array; idx: Uint16Array;
  /** triangles; the box's top (m, at unit size) for the bounds */
  tris: number; top: number;
}
/** every plant kind's levels ([kind][level]) */
export interface SeaModels { plants: SeaMesh[][]; bytes: number }

/** the plants by seamodels.rs's numbers (the last four are the rivers' own) */
const GROWS = ['seagrass', 'sargassum', 'ulva', 'seafan', 'seawhip', 'sponge', 'tapegrass', 'spongeLobe', 'reeds', 'papyrus', 'lily', 'lilyFlower'];

const taken = (m: SeaModel): SeaMesh => {
  const idx = m.idx(), g = { pos: m.pos(), nrm: m.nrm(), col: m.col(), ext: m.ext(), idx, tris: idx.length / 3, top: m.top() };
  m.free();
  return g;
};
/** a plant at a level, its surge its kind's `sway` */
const plantModel = (id: string, lod: number, sway: number): SeaMesh => taken(SeaModel.plant(GROWS.indexOf(id), lod, sway));

// ------------------------------------------------------------------ the rocks

/** the four of them, by reefrock.rs's numbers: the loose rock, then the formations */
const ROCKS = ['rock', 'outcrop', 'ledge', 'boulders'];
/** the top of each rock formation (its highest surface over a grid across its footprint, at unit size, before its
 *  turn), for the plants that grow on it (src/gen/place/seaAmbient.ts): from the near level's mesh */
export interface TopField { n: number; x0: number; step: number; h: Float32Array }
let tops: Record<string, TopField> | null = null;
/** (each is put in when its rock is made, `rockLevels`; until then it is far down everywhere, and nothing grows there) */
export const formationTops = (): Record<string, TopField> =>
  (tops ??= Object.fromEntries(ROCKS.slice(1).map((id) => [id, { n: 64, x0: -0.65, step: 1.3 / 63, h: new Float32Array(64 * 64).fill(-1e9) }])));

/** a rock's three levels, a step at a time: this worker rides the hulls on the waves as well (src/gen/place/buoy.ts), so after every few
 *  milliseconds of a rock it gets back to its other jobs */
async function rockLevels(id: string): Promise<SeaMesh[]> {
  const r = new ReefRock(ROCKS.indexOf(id));
  for (let t = performance.now(); r.step(4000);) {
    if (performance.now() - t < 6) continue;
    await new Promise((on) => setTimeout(on, 0));
    t = performance.now();
  }
  const levels = [0, 1, 2].map((l): SeaMesh => {
    const idx = r.indices(l);
    return { pos: r.places(l), nrm: r.normals(l), col: r.colours(l), ext: r.ext(l), idx, tris: idx.length / 3, top: r.top(l) };
  });
  if (id !== 'rock') formationTops()[id].h = r.tops();
  r.free();
  return levels;
}

/** every model, once (the place worker's `sealifeModels`); `grows` false: none (there are fish alone) */
export async function seaModels(grows = true): Promise<SeaModels> {
  await init();
  const plants: SeaMesh[][] = [];
  if (grows) for (const p of PLANTS) plants.push(ROCKS.includes(p.id) ? await rockLevels(p.id) : [0, 1, 2].map((lod) => plantModel(p.id, lod, p.sway)));
  let bytes = 0;
  for (const g of plants.flat()) bytes += g.pos.byteLength + g.nrm.byteLength + g.col.byteLength + g.ext.byteLength + g.idx.byteLength;
  return { plants, bytes };
}

/** what the rivers draw (src/render/fountain/riverLifeDraw.ts): of the plants asked for, the sea's at their middle level and the rivers' own at
 *  their one */
export interface RiverModels { plants: SeaMesh[] }
/** how much the sway moves each of the rivers' own (Sea Life's kinds' `sway`) */
const SWAY: Record<string, number> = { reeds: 0.5, papyrus: 0.45, lily: 0.15, lilyFlower: 0.15 };
export async function riverModels(plants: readonly string[]): Promise<RiverModels> {
  await init();
  return {
    plants: plants.map((id) => (id in SWAY ? plantModel(id, 0, SWAY[id]) : plantModel(id, 1, PLANTS[PLANT_INDEX[id]].sway))),
  };
}

/** the arrays of models, to transfer */
export const modelArrays = (all: SeaMesh[]): ArrayBuffer[] => all.flatMap((g) => [g.pos.buffer, g.nrm.buffer, g.col.buffer, g.ext.buffer, g.idx.buffer]) as ArrayBuffer[];
