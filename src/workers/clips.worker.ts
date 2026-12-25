// The people's clips made into the rows their shader reads, once at load (src/npc/clips.ts starts this worker and ends it when
// they are back; wasm/accra-clips does the work: 15 ms for 78 clips in 13 bodies).
import init, { Clips } from '../wasm/clips/accra_clips.js';
import type { ClipRows } from '../npc/clips';
import type { WorkerScope } from './protocol';

export interface ClipRowsAsk { url: string; sets: number; low: boolean; band: number }
export type ClipRowsAnswer = Omit<ClipRows, 'meta'>;

const scope = self as unknown as WorkerScope;
scope.onmessage = async (e: MessageEvent<ClipRowsAsk>) => {
  try {
    const { url, sets, low, band } = e.data;
    const [wasm, res] = await Promise.all([init(), fetch(url)]);
    if (!res.ok) throw new Error(`clips.bin: HTTP ${res.status}`);
    const file = new Uint8Array(await res.arrayBuffer());
    const c = new Clips(file, sets, low, band), rows = c.rows(), frames = rows + c.legs(), height = c.band(), bandW = c.width();
    const texels = new Uint16Array(wasm.memory.buffer, c.texels_at(), c.texels_len()).slice();
    const a: ClipRowsAnswer = { texels, width: texels.length / 4 / height, height, bandW, frames, legsAt: rows, table: Float32Array.from(c.table()), seats: c.seats(), looks: c.looks(), download: file.length };
    c.free();
    scope.postMessage(a, [texels.buffer, a.table.buffer, a.seats.buffer, a.looks.buffer]);
  } catch (err) { scope.postMessage({ error: err instanceof Error ? err.message : String(err) }); }
};
