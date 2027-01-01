// The packs a project can turn on (Settings, Packs): the engine's larger systems, each fetched by the editor and by the game only where it is
// on, and carried by an exported game only where it is on and used (wasm/clay-host/src/export.rs has the same names). What a pack draws:
// src/player/packs/<id>.ts, for the editor and the game alike; its rows, tools and panes: src/editor/blank/packs.ts.
export type PackId = 'sky' | 'water' | 'plants' | 'cars' | 'people';
export interface Pack { id: PackId; name: string; about: string }
export const PACKS: readonly Pack[] = [
  { id: 'sky', name: 'Sky and weather', about: 'Clouds, stars and a moon, light that follows the hour, rain, dust, wind and lightning. Clouds and soft shadows are drawn on High and Ultra; Low and Medium have the weather under a plain sky.' },
  { id: 'water', name: 'Water', about: 'Lakes, rivers, fountains and pools, and a sea round the floor. High and Ultra have moving currents, jets and waves; Low and Medium draw the same water still, and fountains as filled basins.' },
  { id: 'plants', name: 'Trees and plants', about: 'Trees, palms and shrubs to place or paint, and trees of your own made with Eden Tree. Near ones have every leaf and move in the wind; on Low they are simple shapes.' },
  { id: 'cars', name: 'Cars', about: 'Cars to place, and roads you draw for traffic to drive: it keeps its lanes, gives way where roads cross and goes round what is parked. Roads have asphalt, kerbs, footways, lane lines and proper junctions, each yours to change. Nobody is seen at the wheel.' },
  { id: 'people', name: 'People', about: 'People to place, standing, sitting or dancing, and paths you draw for people to walk: they keep to their side, go round each other and never walk into anyone. Make your own, with their clothes, in Adam.' },
];
export type Packs = Partial<Record<PackId, object>>;
/** the ones that are on: one this Clay does not know is left alone, and out */
export const packsOf = (p: { packs?: Packs }): Set<PackId> => new Set(PACKS.filter((k) => p.packs && Object.hasOwn(p.packs, k.id)).map((k) => k.id));
