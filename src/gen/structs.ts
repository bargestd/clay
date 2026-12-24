// The glue to wasm/accra-structs (Rust): the authored buildings' concrete walls (generation workers) and the
// footbridges (structures worker). Loaded by the worker that first needs it, never by the page.
import init, { footbridge, wall_faces, type ConcOut } from '../wasm/structs/accra_structs.js';
import type { ConcMesh } from './roads';
import type { HeroFaces } from './hero/out';

let ready = false;
let loading: Promise<boolean> | null = null;

/** loads the module once; true when it is ready. `wasm` is for tools outside a page (the module's bytes) */
export function initStructs(wasm?: BufferSource): Promise<boolean> {
  return loading ??= init(wasm ? { module_or_path: wasm } : undefined).then(() => (ready = true))
    .catch((e: unknown) => { console.error('structs kernel', e); return false; });
}
export const structsReady = (): boolean => ready;

/** a concrete mesh out of the module (each array moved out once), or null when it holds nothing */
export function concOut(o: ConcOut): ConcMesh | null {
  const indices = o.indices();
  const m: ConcMesh = { positions: o.positions(), colors: o.colors(), lookA: o.look_a(), lookB: o.look_b(), lookC: o.look_c(), heights: o.heights(),
    along: o.along(), indices, bounds: new Float32Array(o.bounds()) };
  o.free();
  return indices.length ? m : null;
}

/** the authored buildings' concrete walls: `f` their faces about (ox, oz), each with its building's number in its
 *  extra bytes; `site` the buildings' ground heights, `looks` twelve bytes each */
export function wallFaces(f: HeroFaces, site: number[], looks: Uint8Array, ox: number, oz: number): ConcMesh | null {
  const n = f.count, flags = new Uint8Array(n), who = new Uint16Array(n);
  for (let i = 0; i < n; i++) { flags[i] = f.colors[i * 4 + 3]; who[i] = f.extra[i * 4] | (f.extra[i * 4 + 1] << 8); }
  return concOut(wall_faces(f.a, f.b, f.c, f.d, flags, who, Float32Array.from(site), looks, ox, oz));
}

export interface SteelMesh { positions: Float32Array; normals: Int8Array; colors: Uint8Array; indices: Uint32Array }
/** the rails' see-through panels: `places` is metres along, metres up and the kind (0 bars, 1 welded mesh) */
export interface RailMesh { positions: Float32Array; normals: Int8Array; colors: Uint8Array; places: Float32Array; indices: Uint32Array }
/** concrete in the road material's vertices (the presets without the concrete program) */
export interface PlainMesh { positions: Float32Array; colors: Uint8Array; layers: Uint8Array; indices: Uint32Array }
export interface FootbridgeMeshes { z0: number; tris: number; conc: ConcMesh | null; solid: PlainMesh | null; paint: SteelMesh | null; fence: RailMesh | null }

/** a footbridge's meshes (wasm/accra-structs footbridge.rs; `a` in the order of its arguments). `look`: its concrete's
 *  twelve bytes for the concrete program, or null for the road material's plain concrete in texture layer `layer` */
export function footbridgeMeshes(a: Parameters<typeof footbridge>, look: Uint8Array | null, layer: number): FootbridgeMeshes {
  const o = footbridge(...a);
  const tris = o.tris(), z0 = o.z0;
  const conc = look ? concOut(o.conc(look)) : null;
  let solid: PlainMesh | null = null;
  if (!look) { o.lay_plain(layer); solid = { positions: o.plain_positions(), colors: o.plain_colors(), layers: o.plain_layers(), indices: o.plain_indices() }; }
  const paint: SteelMesh = { positions: o.steel_positions(), normals: o.steel_normals(), colors: o.steel_colors(), indices: o.steel_indices() };
  const fence: RailMesh = { positions: o.rail_positions(), normals: o.rail_normals(), colors: o.rail_colors(), places: o.rail_places(), indices: o.rail_indices() };
  o.free();
  return { z0, tris, conc, solid, paint: paint.indices.length ? paint : null, fence: fence.indices.length ? fence : null };
}
