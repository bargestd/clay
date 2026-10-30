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
  /** a railway's ballast: grey gravel stones (texture layer 10: Poly Haven gravel_stones) */ ballast: 15 } as const;
/** the texture-array layer a surface layer samples (the procedural ones draw on a scan) */
export const TEX_LAYER: Record<number, number> = { 9: 3, 10: 8, 11: 6, 12: 4, 13: 9, 14: 8, 15: 10 };
/** decal kinds, read by the decal shader (src/render/roadMaterial.ts) */
export const DK = { dash: 1, solid: 2, laneDash: 3, edge: 4, stop: 5, zebra: 6, rut: 7, dust: 8, patch: 9, pothole: 10, oil: 11, grate: 12, manhole: 13, arrow: 14, puddle: 15 } as const;
/** road surfaces sit this far above the terrain; decals this far above their surface (m) */
export const ROAD_Y = 0.05, DECAL_Y = 0.02;
export type Rgb = [number, number, number];
