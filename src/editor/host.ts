// The seam between the game and its editor. main.ts builds one `EditorHost` once the city is flyable and hands it to
// the editor (src/editor/boot.tsx, loaded only then, as its own chunk); the editor reaches the game through nothing
// else. Systems that load later (the sea, street life, the vegetation) are getters that answer null until they exist.
// Map coordinates are local metres, x east and y north; three.js coordinates are X east, Y up, Z = -north.
import type { Clouds } from '../systems/clouds';
import type { Skies } from '../systems/sky';
import type { Weathers } from '../systems/weather';
import type { WasteBins } from '../render/wasteBins';
import type { Trade } from '../render/trade';
import type { BedShape } from '../render/water/seaBed';
import type { GrassBlades } from '../render/grass';
import type { Vegetation } from '../render/vegetation';
import type { CameraView, GameMode } from '../game/game';
import type * as THREE from 'three';
import type { FreeCamera } from '../camera/freecam';
import type { MouseNav } from '../camera/mouseNav';
import type { Quality } from '../core/quality';
import type { Bookmark, Landmark, Manifest, Place } from '../data/manifest';
import type { FurnEdit, WorldEdits } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { Frame } from '../geo/frame';
import type { StreetLife } from '../npc/life';
import type { GpuSea } from '../render/gpuocean';
import type { HeroMaterials } from '../render/heroMaterial';
import type { RoadUniforms } from '../render/roadMaterial';
import type { Lighting } from '../render/lighting';
import type { SharedUniforms } from '../render/materials';
import type { Sky } from '../render/sky';
import type { TerrainRenderer, TerrainMode } from '../render/terrain';
import type { Ocean } from '../render/water/ocean';
import type { DrawnRoads } from '../roads/drawn';
import type { PlacedAssets } from '../render/placedAssets';
import type { SeaLife } from '../render/seaLife';
import type { Weather } from '../render/weather';
import type { GroundPaint } from '../render/groundPaint';
import type { TurfMap } from '../render/turfMap';
import type { PowerLines } from '../render/powerLines';
import type { CityRail } from '../rail/city';
import type { Tunnels } from '../render/tunnels';
import type { Fx } from '../render/fx';
import type { Ambience } from '../sound/ambience';
import type { SculptAtlas } from '../render/sculptAtlas';
import type { EditStore } from '../roads/edits';
import type { Structures } from '../roads/structures';
import type { AreaEdit } from '../roads/types';
import type { SurfacePatches, WayIndex } from '../roads/ways';
import type { Streaming } from '../stream/streaming';
import type { CityLayer, CityLayerStats } from '../stream/cityLayers';
import type { Labels } from '../ui/labels';
import type { PerfOverlay } from '../ui/perf';
import type { FrameHold } from '../core/frameHold';
import type { GenPool } from '../workers/pool';
import type { PlacedPoles } from '../traffic/placedPoles';
import type { Flags } from '../render/flags/flags';
import type { RoadSigns } from '../render/signs/signs';
import type { Props } from '../render/props';
import type { Gates } from '../render/gates';
import type { Signals } from '../traffic/signals';
import type { HeadEdits } from '../traffic/headEdits';
import type { CityMall } from '../mall/city';
import type { CityHome } from '../home/city';
import type { CityJets } from '../airport/cityJets';
import type { LandmarkFlags } from '../render/flags/landmarkFlags';
import type { BarLights } from '../render/lights/bars';
import type { GameLights } from '../render/lights/gameLights';
import type { LocalLights } from '../render/lights';

/** what the status bar shows about the flight, read twice a second */
export interface FlightReadout {
  agl: number;
  speed: number;
  fps: number;
  buildings: number;
  totalBuildings: number;
  lat: number;
  lon: number;
  /** the place under the camera, as the HUD names it */
  place: string;
  area: string;
  detail: string[];
  /** why the sea or street life is not what the quality asks for ('' when it is) */
  notes: string[];
}

export interface EditorHost {
  /** the placed lights and those models carry (src/render/lights/gameLights.ts); the system that draws them (none: Quality.lights and lightsGlow 0) */
  readonly lights: GameLights;
  readonly localLights: LocalLights | null;
  /** Chale City Mall's inside, once its code is in (src/mall/city.ts; Quality.mall 0: none) */
  mall(): CityMall | null;
  /** the hero's house and his dock, once their code is in (src/home/city.ts) */
  home(): CityHome | null;
  /** the aircraft at the airport, once their code is in (src/airport/cityJets.ts; Quality.jets 0: none) */
  jets(): CityJets | null;
  /** the surface nearest a place, and the way it faces (src/render/picker.ts) */
  around(at: THREE.Vector3, within: number, also?: readonly THREE.Object3D[]): { point: THREE.Vector3; normal: THREE.Vector3 } | null;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  /** drawn over the finished frame (after the sea's composite and the grade), with no depth, while it is visible (the
   *  editor shows it while editing): the editor's gizmo, selection box, brush ring, outlines and handles, which must
   *  show over the water and under it */
  readonly overlay: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  readonly q: Quality;
  readonly frame: Frame;
  readonly manifest: Manifest;
  readonly terrain: TerrainSampler;
  readonly cam: FreeCamera;
  readonly nav: MouseNav;
  readonly pool: GenPool;
  readonly streaming: Streaming;
  readonly structures: Structures;
  readonly cityEdits: EditStore;
  readonly worldEdits: WorldEdits;
  /** the roads drawn in the editor, as the game draws them (src/roads/drawn.ts) */
  readonly drawnRoads: DrawnRoads;
  /** the assets placed in the editor, as the game draws them (src/render/placedAssets.ts), made the first time asked */
  placedAssets(): Promise<PlacedAssets>;
  /** what lives under the water in the Sea life areas (src/render/seaLife), made the first time asked */
  seaLife(): Promise<SeaLife>;
  /** the water features (Kobina's fountain system, src/render/fountain), made the first time asked; null where the
   *  quality draws none (Quality.fountains) */
  fountains(): Promise<import('../render/fountain').Fountains | null>;
  /** the rivers of the fountain project's river tool (src/render/fountain/rivers.ts), made the first time asked */
  rivers(): Promise<import('../render/fountain/rivers').Rivers | null>;
  /** the ground classes with the editor's painting in them (src/render/groundPaint.ts), made the first time asked;
   *  null until the classes are in */
  groundPaint(): Promise<GroundPaint | null>;
  /** the pipeline's ground class byte at local (x, y) (low nibble the class, high nibble the building cover), null
   *  until the classes have loaded or outside them */
  groundClassAt(x: number, y: number): number | null;
  /** the same bytes as a grid (10 m cells, rows north to south from its north edge y1, columns east from x0), for a
   *  batch read in wasm (src/editor/grassPatches.ts patchFill); not a copy, never written */
  groundClassGrid(): { classes: Uint8Array; w: number; h: number; x0: number; y1: number } | null;
  /** what is laid on the beach (src/render/shore/beach.ts): the sand's kinds and patches, wrack lines, tracks and prints;
   *  null where the quality has no sand kinds (Quality.sandKinds) */
  beach(): import('../render/shore/beach').Beach | null;
  /** the boats that take on water (src/render/shore/boats.ts); null where the quality has none (Quality.floodBodies), or before an
   *  asset is placed */
  floods(): import('../render/shore/boats').Floods | null;
  /** the power lines placed in the editor, as the game draws them (src/render/powerLines.ts), made the first time asked */
  powerLines(): Promise<PowerLines>;
  /** the railway (src/rail/city.ts): once it is in, or null where this quality has none; and as it is now */
  rail(): Promise<CityRail | null>;
  railNow(): CityRail | null;
  /** the tunnels placed in the editor, as the game draws them (src/render/tunnels.ts), made the first time asked */
  tunnels(): Promise<Tunnels>;
  /** the weather (src/render/weather.ts: rain, wet, harmattan dust, lightning), made the first time asked */
  weather(): Weather;
  /** the clouds in use and those there are to pick from, where the world's sky has a door for them (src/systems/clouds); null: none (the city as yet) */
  clouds?(): Clouds | null;
  /** the systems a project can have its own of in place of ours, by the row that says which (src/systems) */
  doors?(): { sky: Skies['door']; clouds: Clouds['door']; weather: Weathers['door'] };
  skies?(): Skies; weathers?(): Weathers;
  /** how hard it rains, whoever's weather it is; none: the city's own (world.rain) */
  rain?(): number;
  /** the ground changed under these blocks ("ci,cj"): the fallen leaves lie on it again (src/render/leaves.ts) */
  leavesGround(keys: Iterable<string>): void;
  /** whether a plant at (x, z) (world, three's axes) sheds leaves from the generation's own bed (src/render/leaves.ts bedAt) */
  leavesAt(x: number, z: number): boolean;
  /** the effects placed in the editor (src/render/fx.ts: smoke, fire, dust, spray, steam), made the first time asked */
  fx(): Promise<Fx>;
  /** the street lights and traffic lights placed in the editor (src/traffic/placedPoles.ts): set it the list on a change */
  poles: PlacedPoles;
  /** the flags (src/render/flags; Quality.flags 0: none): the editor's placed ones as a group, and the landmarks' */
  flags: Flags | null;
  /** the road signs (src/render/signs; Quality.roadSigns 0: none): the editor's placed ones as a group */
  signs: RoadSigns | null;
  /** the city's street furniture as drawn (src/render/props.ts), its signals (null until signals.json is in) and their
   *  heads as the editor changed them (src/traffic/headEdits.ts), and its junction boards made again with the editor's
   *  changes (src/render/signs/roadside.ts) */
  streetBits: { props: Props; gates: Gates | null; signals(): Signals | null; heads(): HeadEdits | null; setBoards(edits: Record<string, FurnEdit> | undefined): void;
    /** the city's own bins and dumpsters (src/editor/modules/cityBins.tsx); null with Quality.wasteBins 0 */
    bins: WasteBins | null;
    /** the selling points (src/editor/modules/cityStands.tsx); null with Quality.trade 0 */
    trade: Trade | null };
  landmarkFlags: LandmarkFlags | null;
  barLights: BarLights | null;
  /** the ambient sound (src/sound/ambience.ts: the sounds placed and the weather's); null with Quality.sounds 0 */
  ambience: Ambience | null;
  /** the sculpting's texture on the terrain (src/render/sculptAtlas.ts), made the first time it is asked for (the
   *  sampler's `terrain.sculpt` with it); null until the terrain renderer is up */
  sculptAtlas(): SculptAtlas | null;
  /** resolves when public/edits/world.json has been read */
  readonly worldLoaded: Promise<void>;
  readonly ways: WayIndex;
  readonly patches: SurfacePatches;
  readonly labels: Labels;
  readonly perf: PerfOverlay;
  /** the render scale that holds the screen's rate (src/core/frameHold.ts): its switch and what it is doing */
  readonly frameHold: FrameHold;
  readonly sky: Sky;
  /** uniforms every city material shares: the haze distance, the night, the grass's season */
  readonly shared: SharedUniforms;
  readonly lighting: Lighting | null;
  readonly places: Place[];
  readonly bookmarks: Bookmark[];
  readonly landmarks: Landmark[];
  /** the hand-built models' materials (src/render/heroMaterial.ts: solid, mirror glass, clear glass): the model editor
   *  draws a model in hand with them, so it is seen as the game draws it (src/editor/model/world.ts) */
  readonly landmarkMats: HeroMaterials;
  /** the roads' shared uniforms (src/render/roadMaterial.ts): the Road cracks row sets its cracks' (roadCracks.ts) */
  readonly roadUniforms: RoadUniforms;
  readonly dataRoot: string;
  terrainR(): TerrainRenderer | null;
  gpuSea(): GpuSea | null;
  /** the sea bed shaped (the Sea's Properties, Sea bed; null: the pipeline's), made in the water worker and handed to
   *  the terrain, gpuocean and the place worker (src/render/water/seaBed.ts) */
  shapeSeaBed(shape: BedShape | null): Promise<void>;
  /** the sea's things in force (src/sea/shape.ts), where the quality has them (Quality.surf); null: it has none */
  seaShape?(): import('../sea/shape').SeaShape | null;
  /** the hour of the day the game has now (0 to 24), for the tide */
  hour?(): number;
  /** inland water's flat surface where gpuocean does not draw it (Low, Medium: src/render/water/inlandSurface.ts):
   *  made again from these outlines and levels, and shown or hidden; `bed`: the terrain draws the beds, not its painted
   *  water (some water is hidden); nothing where there is no such surface */
  inlandWater(o: { rings?: { ring: [number, number][]; level: number }[]; shown?: boolean; bed?: boolean }): void;
  ocean(): Ocean | null;
  /** the sea plane (drawn when neither gpuocean nor the GLSL ocean is) */
  seaPlane(): THREE.Mesh;
  /** the grass patches' map on the ground (src/render/turfMap.ts), once the painted ground is made */
  turf(): TurfMap | null;
  /** the grass blades and the plants in the grass (src/render/grass.ts), once made (High and Ultra) */
  grass(): GrassBlades | null;
  life(): StreetLife | null;
  /** the trees and shrubs (src/render/vegetation.ts), once their models are in */
  veg(): Vegetation | null;
  /** the world point under a client pixel (three.js coordinates), or null for sky */
  pick(clientX: number, clientY: number): THREE.Vector3 | null;
  /** fly to local (x, y), looking from `back` metres away and `agl` up */
  flyTo(x: number, y: number, agl?: number, back?: number): void;
  /** fly to a bookmark's own overview */
  flyToBookmark(id: string): void;
  /** fly to train `i` (src/rail/city.ts), beside the track where it will be when the camera arrives; false while the
   *  trains are not loaded (Quality.trains 0) */
  flyToTrain(i: number): boolean;
  /** the canvas was moved or resized by the editor's layout */
  resize(): void;
  night(): boolean;
  setNight(on: boolean): void;
  labelsOn(): boolean;
  /** labels on or off, and which kinds (bits of LABEL_KINDS, src/ui/labels.ts); remembered in this browser */
  setLabels(on: boolean, kinds?: number): void;
  /** reload at a new setting where the camera is now (quality preset, trees) */
  reloadHere(set: (u: URL) => void): void;
  /** debug: terrain exaggeration, curvature, LOD mode, wireframe and the scene layers (main.ts setTerrain) */
  setTerrain(o: { exag?: number; curve?: boolean; mode?: TerrainMode; wire?: boolean; layers?: Record<string, boolean>; terrainVisible?: boolean; seaVisible?: boolean }): void;
  readout(): FlightReadout;
  /** named areas changed: the labels, the where line and search follow */
  onAreas(areas: AreaEdit[]): void;
  /** called every frame while the editor is mounted (it must stay cheap: a few uniforms, no allocation) */
  setFrameHook(fn: ((dt: number) => void) | null): void;
  /** the game held still while a window covers the whole view (the editor's modals: src/editor/hold.ts): `why` names
   *  who holds it, and it draws and moves nothing until every hold is let go (main.ts) */
  hold(why: string, on: boolean): void;
  /** a page that shows one of the editor's windows alone (playground/interiors.html's vehicles) saves what that window changes, and nothing else, itself */
  saveAlone?(): Promise<void>;
  /** while held: draw `frames` more frames (a window that shows the game's own picture asks as its view changes) */
  holdDraw(frames: number): void;
  /** one of the city's own layers (buildings, roads, street detail, trees, walls, power lines, signals) shown or hidden
   *  as a whole, what is loaded and what streams in later (src/stream/cityLayers.ts); nothing a frame either way */
  cityLayer(name: CityLayer, shown: boolean): void;
  /** what a city layer holds now: chunks loaded, their triangles and things, its props */
  cityLayerStats(name: CityLayer): CityLayerStats;
  /** whose camera the view is (src/game/game.ts CameraView): the game's, following the player, or the editor's, flying
   *  free while the game runs on with its keys off; `get` is null while the game is not running. `on` is one
   *  function for the page's life (a React store's subscribe), told of a change of camera and of the game starting or
   *  stopping */
  readonly gameCamera: { get(): CameraView | null; set(v: CameraView): void; on(f: () => void): () => void };
  /** play (the toolbar's Play): the game started, the player on foot at the road nearest where the camera looks, with
   *  the game's camera; already running, the game's camera back on the player */
  play(): void;
  /** the running game's own page half, with its kit (src/game/kit: saved games, shapes, areas, tables, panels, graphs
   *  watched); null on a page without the game */
  game(): GameMode | null;
}

let current: EditorHost | null = null;

export function setHost(h: EditorHost): void { current = h; }

/** the game, as the editor sees it (set before the editor mounts) */
export function host(): EditorHost {
  if (!current) throw new Error('editor: no host');
  return current;
}

/** the host when there is one (a test or a page without the game has none) */
export function maybeHost(): EditorHost | null { return current; }
