// The buildings open at the ground as Low and Medium draw them (runs in the generation workers; the kernel is
// wasm/accra-gen/src/shells.rs, the layer src/stream/openLayer.ts). There every building is a closed block, and these are
// solid as they are built (src/gen/solids.ts), so near the camera they are drawn open too (Kobina, 25 Dec 2026: "Near the
// player"; Quality.openNear): their solids, in the colours tools/solids found on their models. Only the numbers go over from
// here: the generated table, the editor's changes, the fuel stations' rows.
import type { DecodedPack, ChunkSlice } from '../data/pack';
import { stationRows } from '../fuel/row';
import { stationThings } from './fuel/faces';
import type { StationRow } from '../fuel/types';
import { buildChunkMesh, type ChunkMesh, type OpenShells } from './buildings';
import { OPENS } from './opens.gen';
import { opensNear } from './openSites';
import type { TerrainSampler } from './terrainSampler';
import type { ChunkBuildingEdits } from './worldEdits';

/** a chunk's open buildings for its shells; `under`: the footprints under a fuel station's canopy (null: it has neither) */
export function openShells(ci: number, cj: number, under: ReadonlySet<number> | undefined, edits: ChunkBuildingEdits | null): OpenShells | null {
  return opensNear(ci, cj) ? { rows: Float64Array.from(OPENS[`${ci}_${cj}`] ?? []), under, edits } : null;
}

/** the colours of a chunk's open buildings' solids, a number a triangle (0: solid and not drawn), then the layers each lies on (paint.rs; null: it has none; the browser's cache keeps it) */
export async function opensPaint(ci: number, cj: number, url: (f: string) => string): Promise<Uint16Array | null> {
  if (!OPENS[`${ci}_${cj}`]) return null;
  const b = await fetch(url(`solids/${ci}_${cj}.rgb`)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  return b && new Uint16Array(b);
}

/** a chunk's near mesh: its open buildings and the fuel stations whose canopies stand in it */
export function buildOpenMesh(p: DecodedPack | null, s: Pick<ChunkSlice, 'ci' | 'cj' | 'first' | 'count'>, centre: [number, number], terrain: TerrainSampler, skip: ReadonlySet<number> | undefined, opens: OpenShells,
  file: Uint8Array | null, paint: Uint16Array | null, stations: readonly StationRow[]): ChunkMesh | null {
  const m = buildChunkMesh(p, s, centre, terrain, skip, { ...opens, near: { file, paint, stations: stations.length ? stationRows(stations) : null } });
  if (m) m.things = stationThings(stations, terrain); return m;
}
