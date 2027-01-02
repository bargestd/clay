/** Shared editor data models (serializable scene graph). */

export type Vec3 = [number, number, number];

export type EntityKind =
  | 'group'
  | 'terrain'
  /**
   * One authored landmass: a polygon footprint that becomes land, with its own
   * terrain character and an optional shore. See
   * `modules/terrain/landmass/`.
   *
   * Deliberately NOT `'terrain'`. That kind already means two things — the
   * Ground core row and a sculpt layer, told apart only by `sculptLayerOf` —
   * and it sits in four exclusion sets that are correct for those two and wrong
   * for a landmass: it is untransformable (`viewport/gizmoTarget.ts`), unmergeable
   * (`state/mergeEntities.ts`), and skipped by the world exporter
   * (`io/worldContent.ts`). A landmass wants a gizmo and wants exporting, so it
   * is its own kind rather than a fifth exception carved out of an existing one.
   */
  | 'landmass'
  | 'water'
  /**
   * One authored spline river: a drawn centreline whose two banks are shaped
   * independently of it. See `modules/river/`.
   *
   * Deliberately NOT a `water` variant, for the reason the `landmass` comment
   * above gives about `terrain`. A `water` entity is a flat body whose level is
   * its Y and whose shape is one closed ring; a river's surface follows the
   * ground downhill, its outline is two curves keyed by arc length, and it
   * carries topology — where its flow goes. The Water panel authors none of
   * that, and the exporter turns a `water` entity into a `radialBasin`, which
   * is the wrong body kind for a river by construction.
   */
  | 'river'
  | 'vegetation'
  | 'building'
  | 'road'
  | 'settlement'
  /** ACCRA: an area that notices who comes in and goes out (src/editor/modules/triggers.tsx) */
  | 'trigger'
  | 'bridge'
  | 'tunnel'
  | 'asset'
  | 'aquatic'
  /** Accra Flight: a stretch of sea bed grown with plants and fish (src/editor/modules/seaLife.tsx) */
  | 'sealife'
  /** Accra Flight: a named part of the sea, or one kind in it (src/editor/modules/seaParts.tsx) */
  | 'seapart'
  /** Accra Flight: a patch of the beach's sand, and a kind of sand (src/editor/modules/sand.tsx) */
  | 'sandpatch'
  | 'sandkind'
  /** Accra Flight: a line of weed, shells and rubbish on the beach, prints laid by hand, and a print's shape (src/editor/modules/shoreLines.tsx) */
  | 'wrack'
  | 'track'
  | 'printshape'
  /** Accra Flight: a place that throws water up (src/editor/modules/splashPoints.tsx) */
  | 'splashpoint'
  /** Accra Flight: a hole in a placed boat, filed under her (src/editor/modules/hullHoles.tsx) */
  | 'hullhole'
  /** Accra Flight: the sea's things: surf, rip currents, boat runs, water looks, sandbars, beach beds, rock shelves, harbour water,
   *  and the wave styles (src/editor/modules/seaObjects.tsx) */
  | 'surf'
  | 'rip'
  | 'boatrun'
  | 'waterlook'
  | 'seabar'
  | 'seabed'
  | 'rockshelf'
  | 'harbour'
  | 'wavestyle'
  /** Accra Flight: the city's grass, its blades, varieties and the plants in it (src/editor/modules/grass.tsx) */
  | 'grass'
  | 'rock'
  | 'powerline'
  | 'light'
  | 'substation'
  | 'railline'
  | 'railcrossing'
  | 'railthing'
  | 'weather'
  /**
   * The Sky group and the rows inside it that are not already another kind —
   * the root, the stars, the backdrop and the moon. `sun` stays a `light` and
   * `clouds`/`weather` stay `weather`, because a module claims a kind and those
   * two already do; the Sky rows are told apart by **id** instead, through
   * `ui/toolDockTab.ts`'s `ENTITY_ID_TABS`. See `state/coreLayers.ts`.
   */
  | 'sky'
  /**
   * Authored media and annotation, as opposed to terrain and structures. They
   * share nothing but that: a `sound` is an emitter with a radius, `text` is a
   * legible label placed in the world, and `fx` is a particle emitter. Each is
   * its own kind so the Layers tree, the dock tab mapping and the exporter can
   * all tell them apart without inspecting `data`.
   */
  | 'sound'
  | 'text'
  | 'fx'
  /** Accra Flight: a street light or a traffic light placed on its own (src/editor/modules/poles.tsx) */
  | 'pole'
  /** Accra Flight: a flag on its pole (src/editor/modules/flags.tsx) */
  | 'flag'
  /** Accra Flight: a water feature, Kobina's fountain system (src/editor/modules/waterFeatures.tsx) */
  | 'waterfeature'
  /** Accra Flight: a river of Kobina's fountain project's river tool (src/editor/modules/rivers.tsx) */
  | 'river'
  /** Accra Flight: a road sign (src/editor/modules/signs.tsx) */
  | 'sign'
  /** Accra Flight: a bridge as a path of nodes, each with its deck's height and its pier (src/editor/modules/bridgePaths.tsx) */
  | 'bridgepath'
  /**
   * A piece of an opened **game world** — the airport, a city district, a lake,
   * a terrain-shaping op. Its own kind rather than a reuse of `building`/`water`
   * because those kinds are owned by editor modules that render and *export*
   * them their own way: a lake imported from a document must not come back out
   * as a second, editor-authored basin. See `io/worldParts.ts`.
   */
  | 'worldpart'
  /**
   * Accra Flight (src/editor). One 500 m chunk of the game's grid, held in the Layers tree while it is isolated for
   * editing: its buildings and plants hang under it.
   */
  | 'block'
  /** a placed road structure: a footbridge or an interchange kit (src/roads/structures.ts) */
  | 'structure'
  /** an area named by hand: a label, a Fly-to entry and the "where" line inside it */
  | 'area'
  /** one plant of an isolated block, or one placed by hand */
  | 'plant'
  /** a tree somebody made with Eden Tree, in a project (src/editor/modules/ownTrees.tsx) */
  | 'tree'
  /** a car placed in a project (src/editor/modules/ownCars.tsx) */
  | 'car'
  /** somebody placed in a project, and a path people walk (src/editor/modules/ownPeople.tsx) */
  | 'person'
  | 'peoplepath'
  /** a hand-built model (src/hero/landmarks.gen.ts): the airport terminal, the stadium, Jubilee House… */
  | 'landmark'
  /** Accra Flight: a shop of Chale City Mall's, and the mall (src/editor/modules/mallShops.tsx) */
  | 'mallshop'
  /** Accra Flight: an aircraft at the airport (src/editor/modules/jets.tsx) */
  | 'jet'
  /** Accra Flight: the hero's house, its parts and his dock (src/editor/modules/home.tsx) */
  | 'home'
  /** the vehicles, people, dogs and birds round the camera (src/npc) */
  | 'streetlife'
  /** one of the city's streets (a pipeline way), picked with the road surface tool; drawn roads are Clay's `road` */
  | 'street'
  /** Accra Flight: a layer of ground painted with Paint Ground (its ground class, a strength a 10 m cell) */
  | 'paint'
  /** Accra Flight: a compound wall, the city's or one drawn in the editor */
  | 'wall'
  /** Accra Flight: one of the city's roads picked, or a stretch of it changed (baked by the pipeline's roads stage) */
  | 'roadedit'
  /** Accra Flight: a fuel station, its totem or one of its entry and exit signs (src/editor/modules/fuel.tsx) */
  | 'fuel'
  /** Accra Flight: a drain drawn in the editor (src/editor/modules/drains.tsx) */
  | 'drain'
  /** Accra Flight: a hedge drawn in the editor (src/editor/modules/hedges.tsx) */
  | 'hedge'
  /** Accra Flight: a road kerb, the city's or drawn (src/editor/modules/kerbs.tsx) */
  | 'kerb'
  /** Accra Flight: the city's street furniture, traffic lights and junction boards (src/editor/modules/furniture.tsx) */
  | 'furniture'
  | 'citybin'
  | 'citystand'
  /** Accra Flight: a compound gate, the city's or placed (src/editor/modules/gates.tsx) */
  | 'gate'
  /** Accra Flight: a road surface (a pavement, a median, a carriageway, a footpath, a dirt ground), the city's or drawn
   *  (src/editor/modules/surfaces.tsx) */
  | 'surface'
  /** Accra Flight: a dropped kerb (src/editor/modules/drops.tsx) */
  | 'drop'
  /** Accra Flight: a road marking, the city's or drawn (src/editor/modules/markings.tsx) */
  | 'marking'
  /** Accra Flight: a street path vehicles or people follow, a junction of them, a walking spot, one lane's line, a
   *  turn through a junction, an edge of a walking band, a place people cross (src/editor/modules/streetPaths.tsx) */
  | 'streetpath'
  | 'streetnode'
  | 'streetspot'
  | 'streetlane'
  | 'streetturn'
  | 'streetwalk'
  | 'streetcross'
  /** a copy of a prefab (src/editor/modules/prefabs.tsx) */
  | 'prefab'
  /** the game's kinds of camera shake (src/editor/modules/shakes.tsx) */
  | 'shakes';

export interface EntityBase {
  id: string;
  name: string;
  kind: EntityKind;
  parentId: string | null;
  visible: boolean;
  locked: boolean;
  position: Vec3;
  rotation: Vec3; // euler radians
  scale: Vec3;
  /** Module-specific payload. Typed per-kind in module code. */
  data: Record<string, unknown>;
}

export type ToolId =
  | 'select'
  | 'move'
  | 'rotate'
  | 'scale'
  /**
   * Scrubby zoom. A *tool* rather than a `cameraMode`, because unlike orbit and
   * pan it owns a drag of its own instead of handing one to `OrbitControls` —
   * see `viewport/navigation.ts`, whose rule is "only the dedicated camera tools
   * navigate; every other tool owns its drags".
   */
  | 'zoom'
  | 'sculpt.raise'
  /** Accra Flight: Raise, stopping where the ground meets the road above it (src/gen/place/deckCeiling.ts) */
  | 'sculpt.toRoad'
  | 'sculpt.lower'
  | 'sculpt.flatten'
  | 'sculpt.smooth'
  | 'sculpt.noise'
  | 'sculpt.erosion'
  | 'paint.texture'
  | 'paint.vegetation'
  | 'paint.rock'
  | 'place.building'
  | 'place.vegetation'
  | 'place.bridge'
  | 'place.tunnel'
  | 'place.water'
  | 'place.aquatic'
  /** Accra Flight: draw a Sea life area (plants on the bed, shoals over it) */
  | 'place.sealife'
  /** Accra Flight: draw a patch of sand on the beach (src/editor/modules/sand.tsx) */
  | 'sand.draw'
  /** Accra Flight: draw a wrack line, a track of prints (src/editor/modules/shoreLines.tsx) */
  | 'wrack.draw'
  | 'track.draw'
  /** Accra Flight: a splash point where you click (src/editor/modules/splashPoints.tsx) */
  | 'place.splash'
  /** Accra Flight: a hole in the hull you click (src/editor/modules/hullHoles.tsx) */
  | 'place.hullhole'
  /** Accra Flight: draw the sea's things (src/editor/modules/seaObjects.tsx) */
  | 'surf.draw'
  | 'rip.draw'
  | 'boatrun.draw'
  | 'waterlook.draw'
  | 'seabar.draw'
  | 'seabed.draw'
  | 'rockshelf.draw'
  | 'harbour.draw'
  /** Accra Flight: a water feature (src/editor/modules/waterFeatures.tsx): placed, or a water wall drawn along its foot */
  | 'place.waterfeature'
  /** a car where you click, and a road for cars, in a project (src/editor/modules/ownCars.tsx) */
  | 'place.car'
  | 'carroad.draw'
  /** somebody where you click, and a path for people, in a project (src/editor/modules/ownPeople.tsx) */
  | 'place.person'
  | 'peoplepath.draw'
  | 'place.rock'
  /** Drop a landmass, shaped by whatever the Terrain tab is currently set to. */
  | 'place.ground'
  | 'place.powerline'
  | 'road.edit'
  | 'spline.road'
  /** Edit a river: centreline nodes, bank handles, the free-form outline ring. */
  | 'river.edit'
  /** Draw a river's centreline freehand, or click its nodes out one by one. */
  | 'spline.river'
  /** Draw a landmass's coastline freehand. */
  | 'shape.ground'
  | 'place.sound'
  | 'place.text'
  /** Accra Flight: a light of any kind where you click (src/editor/modules/lights.tsx) */
  | 'place.light'
  | 'place.substation'
  | 'place.rail'
  | 'rail.draw'
  | 'place.fx'
  /** Accra Flight: a street light, a traffic light where you click (src/editor/modules/poles.tsx) */
  | 'place.streetlight'
  | 'place.signal'
  /** Accra Flight: a flag where you click (src/editor/modules/flags.tsx) */
  | 'place.flag'
  /** Accra Flight: a road sign where you click (src/editor/modules/signs.tsx) */
  | 'place.sign'
  /** Accra Flight: pick grid blocks (click, Ctrl/⌘-click, Shift-click a range, Ctrl/⌘-drag a rectangle) to isolate them for editing */
  | 'blocks'
  /** Accra Flight: place a plant of the chosen species where you click */
  | 'place.plant'
  /** Accra Flight: paint plants with a brush (Shift takes them out) */
  | 'paint.plant'
  /** Accra Flight: a new footbridge where you click */
  | 'place.structure'
  /** Accra Flight: the asset armed in the Assets panel (Clay's library) where you click */
  | 'place.asset'
  /** Accra Flight: click out the corners of an area to name */
  | 'area.draw'
  /** Accra Flight: click along the ground to lay a compound wall */
  | 'wall.draw'
  /** Accra Flight: click along the ground to lay a drain, or a hedge */
  | 'drain.draw'
  /** Accra Flight: click along the ground to lay a bridge (src/editor/modules/bridgePaths.tsx) */
  | 'bridge.draw'
  | 'hedge.draw'
  /** Accra Flight: draw a kerb along the ground (src/editor/modules/kerbs.tsx) */
  | 'kerb.draw'
  /** Accra Flight: draw a street path for vehicles, one for people only, or walking spots (src/editor/modules/streetPaths.tsx) */
  | 'streetpath.draw'
  | 'walkpath.draw'
  | 'walkspot.draw'
  /** Accra Flight: place a gate in a wall (src/editor/modules/gates.tsx) */
  | 'place.gate'
  /** Accra Flight: draw a flat road surface, or a raised pavement (src/editor/modules/surfaces.tsx) */
  | 'surface.draw'
  | 'pavement.draw'
  /** Accra Flight: put a dropped kerb on a kerb (src/editor/modules/drops.tsx) */
  | 'place.drop'
  /** Accra Flight: draw a road marking along the road, or a hatched area's outline (src/editor/modules/markings.tsx) */
  | 'marking.draw'
  /** Accra Flight: click out the corners of a car park (Clay's, its bays laid out inside: src/editor/modules/carParks.ts) */
  | 'carpark.draw'
  /** Accra Flight: a settlement's outline (src/editor/modules/settlements.tsx) */
  | 'place.settlement'
  /** ACCRA: a trigger area's outline (src/editor/modules/triggers.tsx) */
  | 'place.trigger'
  /** Accra Flight: click a street to see and set its surface */
  | 'road.surface'
  /** Accra Flight: the ground selection the brushes keep to (src/editor/selection.tsx): a rectangle, an ellipse, a polygon */
  | 'mask.rect'
  | 'mask.ellipse'
  | 'mask.poly';

export interface BrushSettings {
  radius: number;
  strength: number;
  falloff: number; // 0..1, 1 = soft
}

export interface SceneSettings {
  worldSize: number;
  terrainResolution: number;
  seed: number;
}

/** Full serialized project. Bumped `version` drives migrations in io/serialize. */
export interface ProjectFile {
  version: number;
  meta: { name: string; createdAt: string; editor: string };
  settings: SceneSettings;
  entities: EntityBase[];
  /** base64-encoded Float32 heightfield, length = resolution^2 */
  heightfield: string | null;
  /**
   * The terrain before any landmass shaped it, base64 Float32, same length.
   *
   * `heightfield` above is the MASKED result; the mask is re-applied as a
   * difference against this. Without it, reopening a project and touching
   * anything relays the mask against an already-masked field — islands lifted
   * twice, sea floor pushed down twice, no error anywhere.
   *
   * Optional, because every project saved before landmasses existed lacks it
   * and must still open. Absent means "no landmass ever shaped this", and the
   * mask is then skipped entirely.
   */
  groundBase?: string | null;
  /**
   * Sun, sky, cloud and weather, plus the preset ids they were built from.
   *
   * Optional because every project saved before the atmosphere existed lacks
   * it, and those must still open — `parseStoredAtmosphere` turns `undefined`
   * into the default sky rather than failing the load.
   */
  atmosphere?: unknown;
  /** module-owned blobs keyed by module id (splat maps, flow maps, etc.) */
  moduleData: Record<string, unknown>;
}
