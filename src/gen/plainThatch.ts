// The plain shells of Low and Medium (src/gen/buildings.ts) with the houses the editor gave thatch (runs in the
// generation workers): those are the Rust kernel's, the thick straw shell the other presets draw from afar
// (wasm/accra-gen thatch_shell.rs), joined to the chunk's mesh so they cost no draw of their own; every other building
// is the plain shell it always was. A chunk with no thatch goes straight through and needs no kernel of theirs.
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { HeroSpec } from '../hero/types';
import type { TerrainSampler } from './terrainSampler';
import { buildChunkMesh, type ChunkMesh, type OpenShells } from './buildings';
import { needBuildingKernel, plainThatchShells, wantsThatch } from './buildingsM5';
import { mergeMeshes } from './placedBuildings';
import { editedPack, type ChunkBuildingEdits } from './worldEdits';

/** `specs`: the settings of the chunk's changed buildings (the edits', or the placed buildings'); `ed`: the editor's edits
 *  of the pack's buildings; `ready`: awaited before the kernel is made (it shares its wasm module with other kernels);
 *  `opens`: the chunk's buildings open at the ground (Quality.openNear) */
export async function buildPlainChunk(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, skip?: Set<number>,
  specs?: Map<number, HeroSpec>, ed?: ChunkBuildingEdits | null, ready?: Promise<unknown>, opens?: OpenShells | null): Promise<ChunkMesh | null> {
  const pack = ed ? editedPack(p, s, centre, ed) : p;
  const straw = new Map<number, HeroSpec>();
  if (specs) for (const [b, o] of specs) if (wantsThatch(o.procedural) && !skip?.has(b)) straw.set(b, o);
  if (!straw.size) return buildChunkMesh(pack, s, centre, terrain, skip, opens);
  await ready;
  await needBuildingKernel();
  const roofs = plainThatchShells(ed ? editedPack(p, s, centre, ed, false) : p, s, centre, terrain, straw, ed);
  return mergeMeshes(buildChunkMesh(pack, s, centre, terrain, roofs ? new Set([...(skip ?? []), ...straw.keys()]) : skip, opens), roofs);
}
