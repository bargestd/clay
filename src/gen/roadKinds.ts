// Shared road enums and heights: texture-array layers (pipeline textures.py LAYERS, roads.py M_*), decal kinds (read by
// the decal shader, src/render/roadMaterial.ts), and how far road surfaces sit above the terrain.

/** texture-array layers (pipeline textures.py LAYERS, roads.py M_*) */
export const L = { asphalt: 0, asphaltWorn: 1, asphaltLight: 2, concrete: 3, concreteOld: 4, pavers: 5, laterite: 6, gravel: 7, concreteClean: 8,
  /** procedural: precast retaining-wall panels on the concrete scan (road shader) */ msePanel: 9,
  /** procedural: precast kerbstones on the concrete scan, with road coordinates (road shader, with road wear) */ kerb: 10,
  /** procedural: grass on a planted median island, the laterite scan's grain in green (road shader; pipeline roads.py M_TURF) */ turf: 11,
  /** procedural: stone pitching (stones laid in mortar) on a railway bank's slopes by its abutments, on the old concrete scan (road shader) */ pitch: 12,
  /** rough laterite: stones and ruts in red earth (texture layer 9: Poly Haven red_laterite_soil_stones) */ lateriteRough: 13,
  /** procedural: blister paving for blind people at a dropped kerb, on the clean concrete scan, the vertex colour its
   *  tint (road shader) */ tactile: 14,
  /** a railway's ballast: grey gravel stones (texture layer 10: Poly Haven gravel_stones) */ ballast: 15,
  /** procedural: grouted riprap on a bridge's retaining wall, on the old concrete scan; the vertex colour its relief,
   *  stone size and tone (road shader) */ riprap: 16,
  /** procedural: timber boards along a railway at a level crossing (src/rail/crossings.ts), on the old concrete scan's
   *  grain; the vertex colour the boards' direction (r: 0..pi), tone and wear (road shader) */ timber: 17 } as const;
/** the texture-array layer a surface layer samples (the procedural ones draw on a scan) */
export const TEX_LAYER: Record<number, number> = { 9: 3, 10: 8, 11: 6, 12: 4, 13: 9, 14: 8, 15: 10, 16: 4, 17: 4 };
/** decal kinds, read by the decal shader (src/render/roadMaterial.ts) */
export const DK = { dash: 1, solid: 2, laneDash: 3, edge: 4, stop: 5, zebra: 6, rut: 7, dust: 8, patch: 9, pothole: 10, oil: 11, grate: 12, manhole: 13, arrow: 14, puddle: 15,
  /** a steel finger joint across a deck (wasm/accra-gen/src/roads/decks.rs): u metres along from its middle, w metres across */
  joint: 16 } as const;
/** road surfaces sit this far above the terrain; decals this far above their surface (m). The roads lie on the ground
 *  as drawn (src/gen/terrainSampler.ts MeshGround), flush: no edge to see under from low down, and the ground the
 *  game's wheels and feet stand on (its heightfield) is the road's surface (Kobina, 5 Nov 2026). They were 5 cm up
 *  before, on a smoother ground than the one drawn: 5 to 15 cm over it. The road material's depth offset keeps them
 *  over the terrain (src/main.ts), the decals' a little more over them (roadMaterial.ts createDecalMaterial). The
 *  paint is 1.2 cm up (2 cm before) so that its lines may follow the ground more loosely than the surfaces (roads.ts
 *  LINE_UNDER): a third fewer triangles in the markings in the hills */
export const ROAD_Y = 0, DECAL_Y = 0.012;
/** a deck from the packs (a bridge the solver lifted, an interchange's bare deck) is drawn this far under the height its
 *  record carries (roads.ts deckOf), and traffic.bin's lanes on it carry that same height: the street life takes it off
 *  (sim.worker.ts), or every car and walker on a deck rides 10 cm over it (measured 14 Nov 2026: +9 to +11 cm on the
 *  Circle's and Alajo's decks, -1 to +1 cm on ground roads) */
export const DECK_DROP = 0.1;
/** a raised sidewalk's top over the road (m): under its kerb's top (KERB_H 0.15 in roads.ts), where a pole, a stop,
 *  a walker stand (src/traffic/signalPoles.ts, wasm/accra-sim ped.rs walk_off) */
export const SIDEWALK_UP = 0.13;
/** a gully grate along a kerb, its length and width (m): the generator lays it (roads.ts), the decal shader draws its
 *  bars to it (roadMaterial.ts gullyGrate; taken from the screen's derivatives, its slots' edges speckled) */
export const GRATE_L = 0.96, GRATE_W = 0.48;
export type Rgb = [number, number, number];

/** a speed ramp as Ghana lays them (wasm/accra-gen/src/roads/ramps.rs): its paved top along the road, each concrete ramp up to
 *  it, how high it stands (m); its look set in the editor changes these (ramps.rs `shape`) */
export const TABLE = { top: 3.0, ramp: 1.5, high: 0.09 } as const;
/** an asphalt hump's (speedHump): its length along the road and its height (m) */
export const HUMP = { len: 1.7, high: 0.095 } as const;

/**
 * Interlocking concrete pavers are drawn procedurally by the road shader (src/render/roadMaterial.ts PAVERS_GLSL); on the
 * pavers layer the vertex colour carries the pattern instead of a tint: r = laying direction (0..255 -> 0..pi, map
 * angle of the long axis), g = the pattern's low two bits * 64 + the scheme (0..15) * 4 + its high two bits (sixteen
 * patterns, sixteen schemes), b = tone. Accra sidewalks (reference pass): 200 x 100 mm pavers in a 90-degree herringbone,
 * faded terracotta or grey, interlocking zig-zag "uni" pavers, plain stretcher bond, often in two colours. (The city's
 * roads' kernel has its own: wasm/accra-gen/src/roads/surf.rs `paver`)
 */
export function paverParams(angle: number, pattern: number, scheme: number, tone: number): Rgb {
  let a = angle % Math.PI;
  if (a < 0) a += Math.PI;
  return [Math.round((a / Math.PI) * 255) % 256, (pattern & 3) * 64 + (scheme & 15) * 4 + ((pattern >> 2) & 3), Math.max(0, Math.min(255, Math.round(tone * 255)))];
}
