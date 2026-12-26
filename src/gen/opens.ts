// The buildings open at the ground as Low and Medium draw them (runs in the generation workers; the kernel is
// wasm/accra-gen/src/shells.rs, the layer src/stream/openLayer.ts). There every building is a closed block, and these are
// solid as they are built (src/gen/solids.ts), so near the camera they are drawn open too (Kobina, 25 Dec 2026: "Near the
// player"; Quality.openNear): their solids, in the colours tools/solids found on their models. Only the numbers go over from
// here: the generated table, the editor's changes, a fuel station's colours from its brand.
import type { DecodedPack, ChunkSlice } from '../data/pack';
import { liveryOf } from '../fuel/brands';
import type { Blade, Hex, StationRow } from '../fuel/types';
import { buildChunkMesh, type ChunkMesh, type OpenShells } from './buildings';
import { OPENS, OPEN_SITES } from './opens.gen';
import { stationRows } from './solids';
import type { TerrainSampler } from './terrainSampler';
import type { ChunkBuildingEdits } from './worldEdits';

let sites: Set<number> | null = null;
/** a chunk with something drawn open near the camera (its key: column * 4096 + row) */
export function opensNear(ci: number, cj: number): boolean {
  if (!sites) { sites = new Set(); for (let k = 0; k < OPEN_SITES.length; k += 6) sites.add(OPEN_SITES[k] * 4096 + OPEN_SITES[k + 1]); }
  return sites.has(ci * 4096 + cj);
}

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
  return buildChunkMesh(p, s, centre, terrain, skip, { ...opens, near: { file, paint, stations: stations.length ? [stationRows(stations), stationPaint(stations)] : null } });
}

const rgb = (h: Hex): number => parseInt(h.slice(1), 16);
/** a blade sign's: its field, the line, the face beyond, its trim and foot, the line's width, the swoosh */
const bladePaint = (b: Blade): number[] => [rgb(b.field), rgb(b.line), rgb(b.face), rgb(b.trim), rgb(b.base), b.lw, b.swoosh.length, ...b.swoosh.flat()];

/** the stations' colours, in the order stations.rs `Own` names them and shells.rs `Draw` reads them: from the brand's livery
 *  as src/gen/fuel/kit.ts paints with it */
function stationPaint(list: readonly StationRow[]): Float64Array {
  const out: number[] = [];
  for (const s of list) {
    const lv = liveryOf(s.b, s.id), cn = lv.canopy, il = lv.island, d = lv.dispenser, t = lv.totem, col = lv.column;
    out.push(...[cn.soffit, cn.roof, col.c, col.base ?? col.c, il.kerb, il.top ?? il.kerb, il.frame?.c ?? il.kerb, il.frame?.cap ?? il.kerb, il.guards ?? il.kerb,
      il.cabinet ?? il.kerb, il.hoops ?? il.kerb, d.body, d.top, d.base, t.body, t.post ?? ('#9ea2a6' as Hex), '#8d8a84' as Hex].map(rgb));
    const bands = cn.arch ? [{ k: 1, c: cn.arch.c }] : cn.bands, edge = t.edge?.c ?? [];
    out.push(bands.length, ...bands.flatMap((b) => [b.k, rgb(b.c)]), t.panels.length, ...t.panels.flatMap((p) => [p.h, rgb(p.c)]), edge.length, ...edge.map(rgb));
    if (s.e && lv.signs) for (const e of s.e) out.push(...bladePaint(e[3] ? lv.signs.exit : lv.signs.entry));
    if (s.t && t.kind === 'blade' && t.blade) out.push(...bladePaint(t.blade));
  }
  return Float64Array.from(out);
}
