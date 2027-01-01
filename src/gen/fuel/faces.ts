// A chunk's fuel stations as High and Ultra draw them, among its authored buildings' faces (runs in the generation workers): made whole by wasm/accra-gen fuelfaces.rs
// from the layout in wasm/accra-fuel, handed to the three streams in one copy each.
import { stationRows } from '../../fuel/row';
import type { StationRow } from '../../fuel/types';
import { StationFaces, station_things } from '../../wasm/pkg/accra_gen.js';
import type { Stream } from '../hero/out';
import { kernelMemory } from '../roadKernel';
import type { TerrainSampler } from '../terrainSampler';

let kernel: StationFaces | null = null;
/** numbers a stream is told by (fuelfaces.rs SPAN) */
const SPAN = 11;
/** `x`, `y`: the chunk's middle (the city's metres), which the streams are about */
export function stationFaces(list: readonly StationRow[], terrain: TerrainSampler, x: number, y: number, op: Stream, dt: Stream, gl: Stream): void {
  const at = (kernel ??= new StationFaces()).lay(terrain.k, stationRows(list), x, y), M = kernelMemory(), spans = new Uint32Array(M, at, 3 * SPAN);
  [op, dt, gl].forEach((s, k) => s.take(M, spans.subarray(k * SPAN, (k + 1) * SPAN)));
}

/** what stands on their forecourts (the pumps, the bins, the oil), for the page's copies (src/fuel/forecourt.ts) */
export const stationThings = (list: readonly StationRow[], terrain: TerrainSampler): Float32Array | undefined => (list.length ? station_things(terrain.k, stationRows(list)) : undefined);
