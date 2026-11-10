// The page's side of the grass worker (src/workers/grass.worker.ts): one worker, made the first time it is asked.
import type { BladeShape, BladeTile } from './blades';
import type { PlantMesh } from './plants';

export interface TileSpec { n: number; size: number; shape: BladeShape; seed: number }
type Req =
  | { type: 'tiles'; specs: TileSpec[] }
  | { type: 'plants' }
  | { type: 'noise' }
  | { type: 'classes'; classes: Uint8Array; w: number; h: number; x0: number; y1: number; grows: number; full: number }
  /** which ground classes grow grass, and which grow it full (a bit a class), the classes kept */
  | { type: 'grows'; grows: number; full: number }
  | { type: 'mesh'; mesh: number; pos: Float32Array; index: Uint32Array | null; layer: Uint8Array | null; col: Uint8Array | null; m: Float32Array }
  | { type: 'unmesh'; mesh: number }
  /** cam: x, y, z (world), the ground's height under it, the blades' reach, the near plants' reach, the plants' reach,
   *  the reach under trees; vp, pvp: the view
   *  projections to cull blades and plants with (padded); rings: per ring tile, half, the ring within (-1), and the
   *  distances its second and third parts begin at; cap: most tiles a part; kinds: per plant kind its plants a m², patch size, tallest, fill; pcap: most
   *  plants a kind and model */
  | { type: 'frame'; cam: Float32Array; vp: Float32Array; pvp: Float32Array; rings: Float32Array; cap: number; kinds: Float32Array; pcap: number };
export type GrassRequest = Req & { id: number };
export type GrassReply =
  | { id: number; type: 'tiles'; tiles: BladeTile[] }
  | { id: number; type: 'plants'; plants: PlantMesh[][] }
  | { id: number; type: 'noise'; noise: Uint8Array }
  /** tiles: per ring, part and ground (full, thin) its tiles (i, j pairs); info: per ring its six lists' counts and its
   *  square's corner (x0, z0); plants: per kind
   *  and model (near, far) its plants (x, z from origin, two seeds); origin: the plants' (world x, z) */
  | { id: number; type: 'frame'; tiles: Uint16Array[]; info: Float32Array; plants: Float32Array[]; origin: [number, number] }
  | { id: number; type: 'error'; message: string };

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (r: GrassReply) => void>();

function w(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/grass.worker.ts', import.meta.url), { type: 'module', name: 'grass' });
    worker.onmessage = (ev: MessageEvent<GrassReply>) => { const f = waiting.get(ev.data.id); waiting.delete(ev.data.id); f?.(ev.data); };
  }
  return worker;
}

function call(req: Req, transfer: Transferable[] = []): Promise<GrassReply> {
  const id = ++seq;
  return new Promise((res, rej) => {
    waiting.set(id, (r) => (r.type === 'error' ? rej(new Error(`grass worker: ${r.message}`)) : res(r)));
    w().postMessage({ ...req, id }, transfer);
  });
}

/** a message with no answer */
function tell(req: Req, transfer: Transferable[] = []): void {
  const id = ++seq;
  waiting.set(id, (r) => { if (r.type === 'error') console.warn('grass worker:', r.message); });
  w().postMessage({ ...req, id }, transfer);
}

/** the blades' tiles for these rings */
export async function grassTiles(specs: TileSpec[]): Promise<BladeTile[]> {
  const r = await call({ type: 'tiles', specs });
  return r.type === 'tiles' ? r.tiles : [];
}

/** each plant kind's models, near and far (src/grass/settings.ts PLANT_KINDS' order) */
export async function grassPlantMeshes(): Promise<PlantMesh[][]> {
  const r = await call({ type: 'plants' });
  return r.type === 'plants' ? r.plants : [];
}

/** the blades' noise texture's texels (src/grass/noise.ts) */
export async function grassNoise(): Promise<Uint8Array> {
  const r = await call({ type: 'noise' });
  return r.type === 'noise' ? r.noise : new Uint8Array(0);
}

/** the ground classes (a byte a 10 m cell; rows north to south from y1, the domain's west edge x0), which of them grow
 *  grass and which grow it full (a bit a class: src/grass/settings.ts growsMask) */
export function grassClasses(classes: Uint8Array, w0: number, h: number, x0: number, y1: number, grows: number, full: number): void {
  const c = classes.slice();
  tell({ type: 'classes', classes: c, w: w0, h, x0, y1, grows, full }, [c.buffer]);
}
/** other classes grow grass (the classes sent last are kept in the worker) */
export function grassGrows(grows: number, full: number): void { tell({ type: 'grows', grows, full }); }

/** a mesh that may bring grass (a road's grass layer, a landmark's lawn): copies of its arrays */
export function grassMesh(mesh: number, pos: Float32Array, index: Uint32Array | null, layer: Uint8Array | null, col: Uint8Array | null, m: ArrayLike<number>): void {
  const p = pos.slice(), i = index ? index.slice() : null, l = layer ? layer.slice() : null, c = col ? col.slice() : null, mm = Float32Array.from(m);
  tell({ type: 'mesh', mesh, pos: p, index: i, layer: l, col: c, m: mm }, [p.buffer, ...(i ? [i.buffer] : []), ...(l ? [l.buffer] : []), ...(c ? [c.buffer] : [])]);
}
export function grassUnmesh(mesh: number): void { tell({ type: 'unmesh', mesh }); }

/** a frame's culling: the lists the next frame draws */
export async function grassFrame(f: Omit<Extract<Req, { type: 'frame' }>, 'type'>): Promise<Extract<GrassReply, { type: 'frame' }> | null> {
  const r = await call({ type: 'frame', ...f });
  return r.type === 'frame' ? r : null;
}
