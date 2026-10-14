// The plants extension's worker (src/editor/ext/plants): a block's plants read out of the vegetation packs for the
// Layers rows and for picking, so the main thread never decodes a pack: their place in the chunk's 12-bit grid (what
// their yaw and tone are hashed from), species and classes. A few packs are kept (an LRU). Split from
// src/workers/editor.worker.ts because it stands on the vegetation's own code (src/gen/vegetation.ts).
import { fetchContainer } from '../data/container';
import { decodeVeg, type VegPack } from '../gen/vegetation';
import { VEG_Q } from '../veg/species';

export interface PlantsRequest { type: 'plants'; id: number; dataRoot: string; file: string; ci: number; cj: number; centre: [number, number]; size: number }

/** a block's plants, as columns */
export interface BlockPlants {
  n: number;
  /** place in the chunk's grid (0 .. 4095) */
  qx: Uint16Array; qy: Uint16Array;
  /** local metres */
  x: Float32Array; y: Float32Array;
  /** species, size class (0-31), width class (0-7), height class (0-3), tone (0-7) */
  sp: Uint8Array; k: Uint8Array; w: Uint8Array; hc: Uint8Array; tone: Uint8Array;
}

export type PlantsResponse =
  | { type: 'plants'; id: number; data: BlockPlants | null; ms: number }
  | { type: 'error'; id: number; message: string };

const MAX = 6;
const vegs = new Map<string, Promise<VegPack>>();

function lru<T>(m: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
  const hit = m.get(key);
  if (hit) { m.delete(key); m.set(key, hit); return hit; }
  const p = make();
  p.catch(() => m.delete(key));
  m.set(key, p);
  while (m.size > MAX) m.delete(m.keys().next().value as string);
  return p;
}

async function plants(m: PlantsRequest): Promise<BlockPlants | null> {
  const v = await lru(vegs, m.file, () => fetchContainer(m.dataRoot + m.file).then(({ container, bytes }) => decodeVeg(container, bytes)));
  const e = v.chunks.get(m.ci * 4096 + m.cj);
  if (!e || !e[1]) return null;
  const [start, n] = e;
  const step = m.size / VEG_Q, half = m.size / 2, [ox, oy] = m.centre;
  const out: BlockPlants = {
    n, qx: new Uint16Array(n), qy: new Uint16Array(n), x: new Float32Array(n), y: new Float32Array(n),
    sp: new Uint8Array(n), k: new Uint8Array(n), w: new Uint8Array(n), hc: new Uint8Array(n), tone: new Uint8Array(n),
  };
  for (let i = 0; i < n; i++) {
    const j = start + i, a = v.a[j], b = v.b[j];
    out.qx[i] = v.x[j]; out.qy[i] = v.y[j];
    out.x[i] = ox + (v.x[j] + 0.5) * step - half; out.y[i] = oy + (v.y[j] + 0.5) * step - half;
    out.sp[i] = a >> 5; out.k[i] = a & 31; out.tone[i] = b & 7; out.hc[i] = (b >> 3) & 3; out.w[i] = b >> 5;
  }
  return out;
}

const post = (r: PlantsResponse, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

self.onmessage = (e: MessageEvent<PlantsRequest>) => {
  const m = e.data, t0 = performance.now();
  plants(m).then((data) => post({ type: 'plants', id: m.id, data, ms: performance.now() - t0 },
    data ? [data.qx.buffer, data.qy.buffer, data.x.buffer, data.y.buffer, data.sp.buffer, data.k.buffer, data.w.buffer, data.hc.buffer, data.tone.buffer] : []))
    .catch((err: unknown) => post({ type: 'error', id: m.id, message: String(err) }));
};
