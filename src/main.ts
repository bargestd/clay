import { heroWorldWind } from './npc/hero';
import { wind, windVelocity2 } from './core/wind';
import { grassWindSync } from './render/grassGlsl';
import type { ChunkMesh } from './gen/buildings';
import * as THREE from 'three';
import { LocalLights } from './render/lights';
import { stillMatrices } from './render/stillMatrices';
import { LOW, NIGHT, OUTSIDE, PICTURE, plan, RAIN, SUN, TIME, WET } from './core/frame/plan';
import { drawn } from './core/scene';
import { readShaders } from './core/scene/corners';
import { BarLights } from './render/lights/bars';
import { Eye } from './render/eye';
import { LampFeed } from './render/lights/lamps';
import { GameLights, LANDMARK } from './render/lights/gameLights';
import './style.css';
import './platform/cityBar';
import { getQuality } from './core/quality';
import { Frame } from './geo/frame';
import { standEdits } from './render/gameProps';
import { DATA_ROOT, fetchJson, type Bookmark, type Landmark, type Manifest, type Place } from './data/manifest';
import { initGround } from './gen/groundKernel';
import { MeshGround, RoadBed, TerrainSampler, type TerrainData } from './gen/terrainSampler';
import { GenPool } from './workers/pool';
import type { TerrainMaps, WorldInit, WorldResponse } from './workers/protocol';
import { Streaming, type LayerSpec } from './stream/streaming';
import { LANDMARKS } from './hero/landmarks.gen';
import { bridgeLayer, buildingDetailLayer, buildingLayer, detailLayer, heroDetailLayer, ORDER, roadLayer, roofPartsLayer, wallLayer } from './stream/layers';
import { openLayer } from './stream/openLayer';
import { Forecourts } from './fuel/forecourt';
import { apart as bridgesApart } from './bridges/editing';
import { memory } from './stream/memory';
import { CityLayers } from './stream/cityLayers';
import { FACADE, createBuildingMaterial, setRoofRanges, type SharedUniforms } from './render/materials';
import { OpeningsStore } from './render/openings';
import { createWireMeshMaterial } from './render/wireMesh';
import { NightWindow } from './render/nightWindow';
import { viewCull } from './render/viewCull';
import { occlusion } from './render/occlusion';
import { SeaSeen } from './render/gpuocean/seaSeen';
import { NO_PROBE_LAYER } from './render/lighting/probes';
import { surfaceTops } from './render/surfaceTops';
import { mainCull } from './render/mainCull';
import type { CityHome } from './home/city';
import type { CityMall } from './mall/city';
import type { MallPlay } from './mall/play';
import { BTN } from './game/shared';
import { solidWalls } from './render/solidWalls';
import { createHeroMaterials, heroFaceDepth, loadFuelSigns, loadMurals, loadBar, loadThatch } from './render/heroMaterial';
import { landmarkLayer } from './render/landmarks';
import { nearKitLayer } from './render/nearKits';
import type { NearKitIndex } from './render/nearKitList';
import { NOISE_TEX_BYTES, WEAR_TEX_BYTES } from './render/wearNoise';
import { StreetLife } from './npc/life';
import { SignalHeads } from './traffic/signalHeads';
import { simPaths } from './traffic/simPaths';
import { Signals, type SignalData } from './traffic/signals';
import { applyRoadCracks } from './render/roadCracks';
import { startCrackNet } from './render/crackNet';
import { applyDrainCut, createDecalMaterial, createDrainMaskMaterial, createRoadMaterial, createRoadUniforms, loadRoadTextures, setRoadCanopy, setRoadGrass, updateRoadOrigin } from './render/roadMaterial';
import { createConcreteMaterial } from './surface/material';
import { createDrainCoverMaterial } from './render/drainCover';
import { concMeta, concTextures } from './surface/library';
import { CanopyAtlas } from './render/canopyAtlas';
import { setFade, setFadeReach, setFadeSplat } from './render/fade';
import { rainFrame, setRainWet } from './render/rainWet';
import { castSun } from './npc/materials';
import { setAntiTile } from './render/antiTile';
import { PROP, Props } from './render/props';
import { AD_STAND, DEBRIS, ROADSIGN, STAND, TREE } from './game/shared';
import { barrierDamage } from './game/barriers';
import { rubbleDebris, rubbleWarm } from './render/rubbleDebris';
import { compileAheadFor, warmPrograms, warmSrgbWrites } from './render/warm';
import { FirstDraws } from './render/firstDraws';
import { FracturePiecesDraw, PIECE_VARIANT } from './destruct/pieces';
import { StreetLights } from './render/streetLights';
import { Flags, placedFlags } from './render/flags/flags';
import { RoadSigns, placedSigns } from './render/signs/signs';
import { Shelters } from './render/shelters';
import { Gates } from './render/gates';
import { WallSpikes } from './render/wallSpikes';
import { ShopGates } from './render/shopGates';
import { RoofTanks } from './render/roofTanks';
import { copyStores, fillCopies } from './core/scene/copies';
import { Carports } from './render/carports';
import { AcUnits } from './render/acUnits';
import { WasteBins } from './render/wasteBins';
import { Trade } from './render/trade';
import { HeldDrinks } from './render/heldDrinks';
import { TradeLoads } from './render/tradeLoads';
import { shopLight } from './render/shopLight';
import { loadShopStock } from './render/shopStock';
import type { FallenLeaves } from './render/leaves';
import { AdStands, SHELTER_CAMPAIGNS } from './render/ads/stands';
import { TelecomMasts } from './render/masts';
import { Aerials } from './render/aerials';
import { YardPots, yardPropsSink } from './render/yardPlants';
import { Balconies, balconyForceOf } from './render/balconies';
import { bindParam, getParam, paramValues, setParam } from './game/params';
import './core/faults';
import { ownDay } from './render/dayTime';
import { defineSetting, onSetting, setSetting } from './game/kit/settings';
import { wireKit } from './game/kit/wire';
import { runLoadGraphs } from './game/graphLoad';
import { junctionSigns } from './render/signs/roadside';
import { LandmarkFlags } from './render/flags/landmarkFlags';
import { kitTextures } from './render/kit/material';
import { PlacedPoles } from './traffic/placedPoles';
import { SignalPoles } from './traffic/signalPoles';
import { HeadEdits } from './traffic/headEdits';
import type { Vegetation } from './render/vegetation';
import type { GrassBlades } from './render/grass';
import { grassOf, mapNeeded, patchCells, patchesIn, sharpPatch, type GrassPatchRec } from './grass/settings';
import { vegLayer, type VegIndex } from './veg/layer';
import { EditStore } from './roads/edits';
import { sendRoadLooks } from './roads/sendLooks';
import { withCarried } from './bridges/road';
import { Structures } from './roads/structures';
import { SurfacePatches, WayIndex } from './roads/ways';
import { loadImages, loadKtx2 } from './render/ktx2';
import { TerrainRenderer, type TerrainMode } from './render/terrain';
import { setSandKinds, setSandSparkle, winU } from './render/shore/sandGlsl';
import type { SandMap } from './render/shore/sandMap';
import { Beach, beachNow } from './render/shore/beach';
import { SandNear } from './shore/near';
import { toucher } from './shore/client';
import { Touchers } from './shore/touch';
import { Waders } from './render/shore/waders';
import { Sky } from './render/sky';
import { shaking } from './camera/shake';
import { defineKeys, isKey, taken } from './game/kit/keys';
import { loadAgain, pickQuality, qualitySetting, watchPick } from './core/pick';
import './airport/keys';
import './rail/keys';
import { FreeCamera, type View } from './camera/freecam';
import { MouseNav } from './camera/mouseNav';
import { GameMode } from './game/game';
import { SeaFeed } from './game/seaFeed';
import { Angling } from './game/angling';
import { Held } from './game/held';
import { FIRES } from './game/blaze';
import { CraftLink } from './game/craftLink';
import { Picker } from './render/picker';
import { ALL_LABEL_KINDS, Labels, type NamesData } from './ui/labels';
import { Minimap } from './ui/minimap';
import { Instruments } from './ui/instruments';
import type { ServicesDraw } from './services/draw';
import type { ServicePlaces } from './services/places';
import type { ServicesPlay } from './services/play';
import { Radio } from './sound/radio/radio';
import { streetRadios } from './sound/radio/passing';
import { waypoint } from './ui/waypoint';
import { measureView, viewRect } from './ui/viewport';
import { FrameHold, nativeFrames } from './core/frameHold';
import { WorldEdits, lifeDensity } from './data/worldEdits';
import { loadFaces } from './npc/faces';
import { loadHairLibrary } from './hair/library';
import { loadClothing } from './npc/clothing';
import { setRingEdits } from './npc/heroRings';
import { setHeroWeights } from './npc/heroRig';
import { loadCarEdits } from './npc/carEdits';
import { DrawnRoads, roadEntities } from './roads/drawn';
import type { PlacedAssets } from './render/placedAssets';
import type { SeaLife } from './render/seaLife';
import { Weather } from './render/weather';
import { place, placeClasses, placeHeights, setPlaceInit } from './render/placeWorker';
import type { BedShape } from './render/water/seaBed';
import type { GroundPaint } from './render/groundPaint';
import { TurfMap, setGrassDry, turfRows } from './render/turfMap';
import type { PowerLines } from './render/powerLines';
import { createDrainMaterial, createHedgeMaterial, linesFor, linesLayer } from './render/lines';
import { createHedgeLeafMaterials } from './render/hedgeLeaves';
import type { Tunnels } from './render/tunnels';
import type { Fx } from './render/fx';
import { Ambience, timeOfDayFromSun } from './sound/ambience';
import { SoundMixer } from './sound/mixer';
import { frozen } from './core/freeze';
import { cellsPerBlock, composeSaved } from './gen/groundPaint';
import { SculptField, composeSculpt } from './gen/sculpt';
import { SculptAtlas } from './render/sculptAtlas';
import { BedAtlas } from './render/bedAtlas';
import type { EditorHost } from './editor/host';
import { readLeft, readResume } from './core/resume';
import { HOME } from './home/place';
import type { AreaEdit } from './roads/types';
import { FrameStats, GpuTimer, PerfOverlay } from './ui/perf';
import { BenchFlight, type BenchResult } from './debug/bench';
import type { Lighting } from './render/lighting';
import type { Ocean } from './render/water/ocean';
import { onSeaExtent, seaExtentNow, setSeaRing } from './render/water/seaExtent';
import { applySeaParts, seaShow } from './render/water/seaParts';
import { placePlainSea, plainSea, plainSeaMaterial, plainSeaWeather } from './render/water/plainSea';
import { PlainUnder } from './render/water/plainUnder';
import { PlainFresh } from './render/water/plainFresh';
import { hullUniforms } from './render/water/hullGlsl';
import type { Floats } from './render/water/floats';
import type { BoatRuns } from './render/water/boatRuns';
import type { Floods } from './render/shore/boats';
import type { Shore } from './sea/live';
import { pointIn } from './gen/place/geom';
import type { GpuInland, GpuSea } from './render/gpuocean';
import { LakeLevel, type LakeWater } from './render/gpuocean/lakeThings';

interface AccraApi {
  ready: Promise<void>;
  /** the road materials' uniforms (the measuring tools: tools/streetedit/reliefprof.mjs sets the relief's range live) */
  roadUniforms: ReturnType<typeof createRoadUniforms>;
  flyableMs: number | null;
  /** when the loading screen went: with the city flyable, or later on a machine that had every shader still to make (src/render/firstDraws.ts) */
  openMs: number | null;
  /** the programs drawn a first time so far and how long the page waited for them (tools) */
  firstDraws: { drawn: number; waited: number };
  /** compressed bytes downloaded (main thread + workers) when the loading screen went away */
  flyableBytes: number | null;
  gpu: string;
  goto(id: string, view?: 'overview' | 'low'): boolean;
  /** camera pose of a bookmark view as lat/lon/agl/heading/pitch (the reference viewer's #@ hash format) */
  viewParams(id: string, view?: 'overview' | 'low'): { lat: number; lon: number; agl: number; heading: number; pitch: number } | null;
  idle(timeoutMs?: number): Promise<boolean>;
  stats(): Record<string, unknown>;
  bench(): Promise<BenchResult>;
  /** M0 A/B: TypeScript vs Rust/wasm extrusion on the same packs (runs in a worker) */
  genbench(files?: string[], runs?: number): Promise<Record<string, unknown>>;
  setNight(on: boolean): void;
  /** the local lights (src/render/lights), for measuring and look-dev: on, cap, radius, units */
  lightsDebug(o: { lamps?: number[] | null; on?: boolean; cap?: number; radius?: number; units?: number; wash?: number; corona?: number[]; skip?: string[]; stop?: boolean; reach?: number; perPixel?: number; glare?: number }): void;
  /** the placed lights and those models carry, for an agent (src/render/lights/gameLights.ts): `describe()` says what there is */
  lights: GameLights['agent'];
  /** checking: the local lights' block as the shaders get it (on every preset with lights; null without) */
  lightsBlock(): Uint32Array | null;
  /** the render scale that holds the screen's rate: its switch, a pinned scale for look checks, what it is doing */
  frameHold: FrameHold;
  /** lighting upgrade (High and Ultra; ?light=0|1): shadows, AO, post chain and grade, for look-dev from the harness */
  lighting: Lighting | null;
  /** the sea on High and Ultra, once loaded, for look-dev from the harness: gpuocean on WebGPU (its renderer and the
   *  pass that composites it, and in `inland` the second instance that draws the lagoons, the reservoir and the
   *  rivers); or the GLSL ocean, which is only there when asked for (`?qset=ocean:1`; `ocean:0` keeps the plane).
   *  `seaNote` says why gpuocean is not drawing when the quality asks for it ('' while it is, or is starting) */
  gpuSea: GpuSea | null;
  /** whether the city hides the sea (Quality.seaHide), for the tools */
  seaSeen: SeaSeen | null;
  water: Ocean | null;
  seaNote: string;
  /** roads upgrade: placed structures and the labels, for scripted checks (the toolbox is the editor now) */
  roads?: { structures: Structures; labels: Labels };
  /** the minimap (src/ui/minimap.ts; Quality.minimap), for tools/minimapprof.mjs: its counters, shown or not, redrawn
   *  every frame */
  minimap?: Minimap | null;
  /** the waypoint (src/ui/waypoint.ts): set, cleared and listened to by game logic and scripts; the minimap routes to it */
  waypoint: typeof waypoint;
  /** the editor (src/editor), once its chunk has loaded after the city is flyable (not with `harness` or `ui=0`) */
  editor?: { setOpen(on: boolean): Promise<void>; open: boolean; store?: unknown; host?: EditorHost };
  /** traffic: the signal controllers (src/traffic/signals.ts), once signals.json has loaded */
  traffic?: { signals: Signals };
  /** the road signs (src/render/signs), for scripted checks */
  signs?: RoadSigns | null;
  /** the bus shelters (src/render/shelters.ts; Quality.busShelters 0: the props' own), for scripted checks */
  shelters?: Shelters | null;
  gates?: Gates | null;
  wallSpikes?: WallSpikes | null;
  shopGates?: ShopGates | null;
  roofTanks?: RoofTanks | null;
  carports?: Carports | null;
  /** the boats that take on water (src/render/shore/boats.ts; Quality.floodBodies), once an asset is placed */
  floods?: Floods | null;
  acUnits?: AcUnits | null;
  wasteBins?: WasteBins | null;
  trade?: Trade | null;
  adStands?: AdStands | null;
  masts?: TelecomMasts | null;
  /** the power lines and, with a line of steel towers, the grid (`.grid`); made the first time asked */
  powerLines?: () => Promise<PowerLines>;
  aerials?: Aerials | null;
  /** the yards' pots and ridges (src/render/yardPlants.ts), for the look drivers */
  yardPots?: YardPots | null;
  /** the yards' plants off or back (the cost driver's live A/B): the workers told, the loaded plants made again */
  yardShare?: (on: boolean) => void;
  balconies?: Balconies | null;
  /** the flags (src/render/flags), for scripted checks */
  flags?: Flags | null;
  /** the terrain's height at local (x, y) m, and the weather (made if there is none), for scripted checks */
  groundAt?(x: number, y: number): number;
  /** Chale City Mall's inside (src/mall/city.ts), once its code is in */
  mall?: () => CityMall | null;
  /** what the player does in it: money, what was bought (src/mall/play.ts) */
  mallPlay?: () => MallPlay | null;
  /** the pumps and workshops (src/services), once they are in; the radio of what the player drives */
  services?: () => { places: ServicePlaces; yard: ServicesDraw | null; play: ServicesPlay | null } | null; radio?: Radio | null;
  /** the passenger trains: each one's route (its gauge), metres along it and the route's length (once they have loaded) */
  trains?(): { route: string; s: number; length: number; x: number; y: number; heading: number }[];
  /** the modelled track (Quality.track): pieces drawn at each level (new 0..2, old 0..2) and the texture's rows filled */
  track?(): { pieces: number[]; rowsFilled: number };
  /** the railway (src/rail/city.ts) and its modelled track, once they are in */
  /** the hero's house */ home?(): CityHome | null;
  /** the jets at the airport, once they are in */ jets?: import('./airport/cityJets').CityJets;
  rail?: import('./rail/city').CityRail; railPlay?: import('./rail/play').RailPlay; railTrack?: import('./rail/track').Track;
  /** the railway's flagmen (Quality.flagmen): each made one's crossing, what he is doing, his level, the frame's ms */
  flagmen?(o?: { programs?: boolean }): ReturnType<import('./rail/flagmen').Flagmen['stats']>;
  /** the flagmen's sites: each crossing's post and spot in the road (map x, y) */
  flagmanSites?(): ReturnType<import('./rail/flagmen').Flagmen['siteList']>;
  /** the trains' clock (s): read, or set to `t` (the trains, the shut crossings and the flagmen move with it) */
  railClock?(t?: number): number;
  /** the editor's placed assets (made if there are none), for scripted checks */
  assets?(): Promise<PlacedAssets>;
  /** the water features (src/render/fountain; made if there are none; null where the quality has none), for scripted checks */
  fountains?(): Promise<import('./render/fountain').Fountains | null>;
  /** the view's vertical field (degrees), for look-dev at a distance (none: as it was) */
  setFov?(deg?: number): void;
  weather?(): Weather;
  /** street lights and signal poles (src/render/streetLights.ts, src/traffic/signalPoles.ts, placedPoles.ts), for scripted checks */
  /** (props: the street furniture, for tools that look for a kind of it: src/render/props.ts) */
  poles?: { lights: StreetLights | null; signals: () => SignalPoles | null; placed: PlacedPoles; props: Props };
  /** street life (src/npc): vehicles, people, dogs and birds, once the city is flyable */
  life?: StreetLife;
  /** the engines and one-shots (src/sound/mixer.ts) */
  mixer?: SoundMixer;
  /** vegetation (src/render/vegetation.ts), once its models are in: trees and shrubs round the camera */
  veg?: Vegetation;
  /** the fallen leaves under plants given them in the editor (src/render/leaves.ts) */
  leaves?: FallenLeaves;
  /** the animals and the horses' riders (src/animals) */
  animals?: import('./animals/animals').Animals;
  /** the game (src/game, `?game=1`): its worker, input and snapshots */
  game?: GameMode;
  /** grass blades (src/render/grass.ts), on the presets that have them, once the city is flyable */
  grass?: GrassBlades;
  /** these grass patches shown in place of the world's (the look checks and profilers; nothing is saved) */
  grassPatches?(list: GrassPatchRec[]): Promise<void>;
  /** camera at local (x, y) metres, `agl` above the ground, heading (deg, clockwise from north) and pitch (deg) */
  look(x: number, y: number, agl: number, heading: number, pitch: number): void;
  /** resolves when the road texture arrays are on the GPU (or failed / disabled) */
  roadTextures: Promise<string>;
  /** the 3D point under a client pixel (local x, y, height) and the terrain height there, or null for sky */
  pick(x: number, y: number): { x: number; y: number; h: number; ground: number } | null;
  /** terrain debug / A/B: LOD mode, height exaggeration, Earth curvature, normal relief boost */
  setTerrain(o: { mode?: TerrainMode; exag?: number; curve?: boolean; relief?: number; sat?: number; warm?: [number, number, number]; env?: number; haze?: number; splat?: 'blend' | 'nearest'; bg?: number;
    /** wireframe terrain; cracks: magenta sky, no sea or buildings, so any gap in the terrain shows */
    wire?: boolean; cracks?: boolean;
    /** profiling: draw the terrain / sea at all, ground textures and classes on or off */
    terrainVisible?: boolean; seaVisible?: boolean; gtex?: number; cls?: number; splatNear?: number; splatFar?: number;
    /** profiling: the sea bed's ripples and mounds (Quality.bedRelief) */
    bedRelief?: number;
    /** profiling: show or hide scene objects by name prefix (chunk_, roads_, decals_, detail_, props, ...) */
    layers?: Record<string, boolean>; water?: [number, number, number, number];
    /** A/B: the wave ocean (true) or the plane it replaced */
    ocean?: boolean;
    /** A/B: leave the sea bed under the sea undrawn (the default) or draw it */
    seaCull?: boolean;
    /** built-up carpet height at full coverage (m; 0 = off) */
    carpet?: number;
    /** the coast model (smooth waterline, bluffs) on the GPU; the CPU samplers keep it (debug A/B only) */
    coast?: boolean }): void;
}
declare global { interface Window { __accra: AccraApi } }

/** the props' key for the drawn roads' ramp signs: past every chunk's (src/stream/layers.ts BUILDING_PROPS_KEY is 50 M) */
const DRAWN_RAMPS_KEY = 60_000_000;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setProgress = (p: number, msg?: string) => {
  $('bar').style.width = Math.round(p * 100) + '%';
  if (msg) $('msg').textContent = msg;
};
const fail = (msg: string) => {
  $('loading').querySelector('.big')!.textContent = 'Could not start';
  $('msg').textContent = msg;
  console.error(msg);
};

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const q = getQuality(params, pickQuality(params));
  const harness = params.has('harness');
  document.body.classList.toggle('harness', harness);

  setProgress(0.05, 'reading the manifest…');
  const manifest = await fetchJson<Manifest>('manifest.json');
  const frame = new Frame(manifest.frame);
  const [places, bookmarks, landmarks, vegIndex, barKits] = await Promise.all([
    fetchJson<Place[]>(manifest.files.places), fetchJson<Bookmark[]>(manifest.files.bookmarks), fetchJson<Landmark[]>(manifest.files.landmarks),
    // vegetation: which chunks hold plants (under 1 kB); its code, models and textures follow once the city is flyable
    q.veg && q.vegRadius > 0 ? fetchJson<VegIndex>('veg/index.json').catch(() => null) : null,
    // the beach bars' fittings: where each bar is and its file (20 kB; the files as one comes near: src/render/nearKits.ts)
    q.barKit > 0 ? fetchJson<NearKitIndex>('landmarks/near/index.json').catch(() => null) : null,
  ]);

  // ------------------------------------------------------------------ renderer
  const canvas = $<HTMLCanvasElement>('c');
  // stencil: open drains cut the terrain (src/render/roadMaterial.ts)
  // with the lighting upgrade the post chain anti-aliases (FXAA by default); MSAA on the canvas would only cost
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, powerPreference: 'high-performance', stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap));
  // (the canvas's CSS sizes it: the window in play mode, what the editor's docks leave while editing)
  measureView(canvas);
  renderer.setSize(viewRect.w, viewRect.h, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // three counts all of a program's texture units against the fragment stage's sampler limit (16 here), but a unit
  // only has to be below the combined limit (32 at least in WebGL2). The terrain reads five textures in its vertex
  // shader, so its 17 units (19 lit) are legal: 14 in the fragment stage on Low and Medium, 16 lit. With three's
  // number left as it was, Low and Medium warned twice every frame (the lighting sets the same on High and Ultra,
  // src/render/lighting/index.ts). Each stage's own limit is checked when a shader links: a seventeenth sampler in
  // the terrain's fragment shader fails there, loudly.
  renderer.capabilities.maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
  // the local lights (src/render/lights: street lamps, signals, vehicles' lamps, placed lights as real lights in every
  // lit material): its chunks and its block go in before any program is compiled. Quality.lights 0: nothing installed
  const localLights = LocalLights.install(renderer, q, q.lightShapes, true, q.mall > 0 ? 'asked' : false);
  /** where they light what is round them: the city's own lamps ask for this (Low has the placed lights' glow alone) */
  const casting = q.lights > 0 ? localLights : null;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const scene = new THREE.Scene();
  stillMatrices(scene);
  // (what each shader does with its corners is read as it goes to the card: the core's list goes by it)
  if (q.seen > 0) readShaders(renderer);
  // (street life finds them here, as it finds the night pass: src/npc/headlights.ts)
  if (casting) scene.userData.localLights = casting;
  localLights?.attach(scene);
  /** the editor's gizmo and outlines, drawn over the finished frame (EditorHost.overlay); empty unless editing */
  const overlay = new THREE.Scene();
  overlay.visible = false;
  const camera = new THREE.PerspectiveCamera(62, viewRect.w / viewRect.h, 2, 90000);
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
    uHaze: { value: 40000 }, uFadeR: { value: q.minLoadRadius }, uWet: { value: 0 },
    // the grass's time and season (the vegetation's `?season=wet|dry`): the terrain's grass shader, the lawns, the blades
    uGrass: { value: new THREE.Vector4(0, params.get('season') === 'wet' ? 0 : params.get('season') === 'dry' ? 1 : 0.4, 0, 1) } };
  {
    const [x0, y0, x1, y1] = frame.detail;
    shared.uGroundRect.value.set(x0, y1, 1 / (x1 - x0), 1 / (y1 - y0));
  }
  // (Quality.openings: the buildings' own doors and windows, a record a building in one texture: src/render/openings.ts)
  const openStore = q.m5 && q.openings > 0 ? new OpeningsStore() : null;
  // how far each kind of detail reaches (src/render/fade.ts), before any material that reads it compiles
  setFade(q.fade, q.splatFar);
  setFadeReach('stoneRelief', q.stoneReliefFar);
  setFadeReach('thatchRelief', Math.max(q.thatchFar, 1));
  setFadeReach('leafSheet', Math.max(q.leafFar, 1));
  setRainWet(q.rainWet);      // (before the first material: 0, and none of it is in any program)
  setRoofRanges(q.roofDepth, q.roofShadow);
  setAntiTile(q.antiTile);
  // stone pitching and riprap (src/surface/stone.ts): on, its depth's steps, and the technique (?stoneMethod=0..5: the
  // study's switch, docs/research/stone-surfaces/04-measured.md; 3, parallax occlusion with a last secant step, otherwise)
  const stoneOpt: [number, number, number] = [q.stone, q.stoneRelief, Number(params.get('stoneMethod') ?? 3)];
  const roadUniforms = createRoadUniforms(q.roadWear, q.groundDetail, q.crackNet);
  // where the game's trees stand (the vegetation's worker fills it as its chunks come): the roads' fallen leaves lie
  // only under them (Quality.groundDetail 2: src/render/canopyAtlas.ts)
  // (none where the trees shed their own leaves, Quality.leafTrees: src/render/leaves.ts; Kobina, 21 Dec 2026)
  const canopy = q.groundDetail > 1 && q.veg && !(q.leaves > 0 && q.leafTrees > 0) ? new CanopyAtlas(frame.detail, frame.chunk) : null;
  if (canopy) setRoadCanopy(roadUniforms, canopy);
  roadUniforms.uReliefFar.value = q.dirtReliefFar;
  if (q.roadWear > 0) memory.add('roadWear', WEAR_TEX_BYTES);
  else if (q.groundDetail > 0) memory.add('groundDetail', NOISE_TEX_BYTES);   // (the painted look's noise)
  // (the railways' ballast has depth, and its picture at the size of its stones: Quality.ballast)
  if (q.ballast[0] > 0) { roadUniforms.uBalast.value.set(q.ballast[1], 0.035); roadUniforms.uTile.value[10] = 2.3; }
  const roadMat = createRoadMaterial(roadUniforms, shared, q.roadWear, Math.min(q.grass, q.roadGrass), q.dirtRelief, q.grass > 0 ? q.grassCanopy : 0, q.groundDetail, stoneOpt, q.ballast[0]);
  // (the roads lie on the ground as drawn, flush: src/gen/roadKinds.ts ROAD_Y; this keeps them over the terrain at any
  // range, and within 2 mm under it from a metre or two away, a pixel's depth across: what stands on them loses no more)
  roadMat.polygonOffset = true; roadMat.polygonOffsetFactor = -1; roadMat.polygonOffsetUnits = -4;
  const detailSolidMat = createRoadMaterial(roadUniforms, shared, q.roadWear, Math.min(q.grass, q.roadGrass), q.dirtRelief, q.grass > 0 ? q.grassCanopy : 0, q.groundDetail, stoneOpt, q.ballast[0]);
  const decalMat = createDecalMaterial(roadUniforms, shared, q.roadWear, q.groundDetail, q.gullyDepth, q.retro);
  // the bridges' concrete with their own looks (Quality.concrete: src/surface; it reads the roads' noise, there on the
  // presets that have it)
  const concMat = q.concrete > 0 && q.bridgePaths && roadUniforms.uWearNoise.value ? createConcreteMaterial(roadUniforms, shared) : null;
  if (concMat) void concMeta();
  // (a building's own concrete, its walls or flat roof, is drawn by the buildings' program: src/gen/buildingConcrete.ts)
  const buildingMat = createBuildingMaterial(shared, q.m5, { glass: q.facadeGlass, relief: q.facadeRelief, ssr: q.light && q.ssr, roofKit: q.roofKit,
    openings: q.openings, openU: openStore?.uniforms, conc: concMat ? roadUniforms : null, shops: q.shopRoom > 0 ? { level: q.shopRoom, u: shopLight.u } : null });
  shopLight.on = q.m5 && q.openings > 0 && q.shopRoom > 0;
  // (covered drains' tops traced on the concrete library's precast: Quality.drainCover)
  const coverMat = concMat && q.drainCover > 0 ? createDrainCoverMaterial(roadUniforms, shared) : null;
  const drainMaskMat = createDrainMaskMaterial();
  // overhead cables: 1 px lines, so they fade out with distance instead of turning into black scribbles from the air
  const cableMat = new THREE.LineBasicMaterial({ color: 0x15161a, transparent: true, depthWrite: false });
  cableMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCamD;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCamD = length((modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCamD;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(70.0, 190.0, vCamD);');
  };
  const sky = new Sky(renderer, scene, shared);
  const lighting = q.light ? await import('./render/lighting').then((m) => m.createLighting({ renderer, scene, camera, sky, q })) : null;
  if (lighting) lighting.local = casting;
  if (lighting) compileAheadFor(renderer, () => lighting.post.composer.inputBuffer);
  // (what arrives after loading is drawn once its programs are linked, one first draw at a time: no frame waits for them)
  const firstDraws = new FirstDraws(renderer, scene, camera);
  // (what stands about, mirrored in the puddles: High and Ultra, nothing until it has rained some minutes)
  if (lighting && q.rainWet > 1) void import('./render/poolMirror').then((m) => m.mirrorPools(lighting.post.composer, camera)).catch((e: unknown) => console.error('the puddles\' mirror', e));
  // the render scale that holds the screen's rate (src/core/frameHold.ts; Quality.frameHold, the Debug panel's switch):
  // not in the harness (the bench and the shots hold quality fixed), nor where the page's frames are a timer's (the
  // look-check page), unless asked for there (frameHold 2). A change of scale is the window's resize: the drawing
  // buffer, then every target of the post chain and the sky (the sea and the fountains read the buffer's size a frame)
  void shaking.start(q.cameraShake).catch((e: unknown) => console.error('the camera shake', e));
  const hold = new FrameHold({
    gl, cap: () => Math.min(devicePixelRatio || 1, q.pixelRatioCap), floor: q.scaleFloor,
    apply: (r) => { if (Math.abs(renderer.getPixelRatio() - r) < 1e-4) return; renderer.setPixelRatio(r); lighting?.setSize(); if (q.sandKinds > 0) setSandSparkle(q.sandSparkle, r); },
  }, q.frameHold > 1 || (q.frameHold === 1 && !harness && nativeFrames()));
  // the sea: a plane that follows the camera (tessellated so the optional Earth curvature can bend it with the terrain).
  // On High and Ultra gpuocean takes over once the terrain is there (src/render/gpuocean; the GLSL ocean in
  // src/render/water where the browser has no WebGPU)
  const curve = { value: params.get('curve') === '1' ? 1 / (2 * 6371000) : 0 };
  // (the boats it is not drawn in: Quality.hulls, src/render/water/floats.ts)
  const hullU = q.hulls > 0 ? hullUniforms() : null;
  const sea = plainSea(shared, curve, ORDER.cut + 1, null, hullU);
  scene.add(sea);
  // (and what is seen from under it)
  const plainUnder = q.plainUnder > 0 && (q.ocean === 0 || !('gpu' in navigator)) ? new PlainUnder(scene, sky.fog, shared.uHaze, q.plainUnder) : null;
  // (the eye under water, as of the last frame: the near plane at 5 cm there, as nothing is seen far off; at 20 a fish beside the eye was cut open, 25 Dec 2026)
  let submerged = false;
  /** (the same for the city's lakes and lagoons: how high the one about the eye stands, NaN none) */
  const plainFresh = plainUnder ? new PlainFresh() : null;
  /** (and what is in them seen through their water, High and Ultra: gpuocean/lakeThings.ts) */
  const lakeLevel = new LakeLevel(), lakeTex = (): THREE.Texture | null => gpuSea?.inland?.ocean.texture ?? null;
  let ocean: Ocean | null = null;
  let gpuSea: GpuSea | null = null;
  let seaCull = true;
  /** the ground classes, kept for gpuocean's inland water (whichever of the two arrives last asks for it) */
  let groundClasses: { classes: Uint8Array; w: number; h: number } | null = null;
  /** the painted ground once made (paintGround below), for O(1) questions from the frame (soilAt) */
  let groundPaintNow: GroundPaint | null = null;
  /** the classes to the place worker, once the terrain is in (set below) */
  let classesToPlace: (() => void) | null = null;
  /** the ground classes are in: the editor's painted ground goes onto them (set once the world edits are) */
  let onClasses: (() => void) | null = null;
  /** the classes to the grass worker, once the grass is made (src/render/grass.ts setClasses: where its culling looks for grass) */
  let classesToGrass: (() => void) | null = null;
  let inlandAsked = false;
  /** the ground classes with the editor's paint (its water bodies' water and dry ground), once the painted ground is made */
  let paintedClasses: (() => Uint8Array) | null = null;
  /** the levels of the water bodies the editor drew or reshaped (their beds have a depth: the ground is not their surface) */
  const editedLevels = (): { x: number; y: number; level: number }[] => [
    ...(worldEdits.data.water ?? []).filter((r) => !r.hidden && r.pts.length >= 2).map((r) => { const [x, y] = pointIn(r.pts, r.shape !== 'river'); return { x, y, level: r.level }; }),
    ...(worldEdits.data.cityWater ?? []).filter((r) => !r.hidden).map((r) => { const [x, y] = pointIn(r.pts); return { x, y, level: r.level }; }),
  ];
  const tryInland = () => {
    if (!gpuSea || !groundClasses || inlandAsked) return;
    inlandAsked = true;
    const g = gpuSea, c = groundClasses;
    terrainData.then((data) => g.addInland({ ...c, classes: paintedClasses?.() ?? c.classes, data, levels: editedLevels(), waters: `${DATA_ROOT}water.json` })).catch((e: unknown) => console.error('gpuocean inland', e));
  };
  /** why gpuocean is not drawing the water although the quality asks for it (shown in the HUD); '' while it is */
  let seaNote = '';
  let seaSeen: SeaSeen | null = null;
  let seaRestarts = 0, seaUpAt = 0;
  /**
   * Starts gpuocean (quality `ocean` 2). Whatever stops it, the sea stays the plane and says why: the GLSL ocean is
   * never a stand-in for it (Kobina, 11 Oct 2026: a page that had quietly fallen back to it showed him a sea that is
   * not gpuocean's). A start that fails is tried again, and a lost device brings a fresh one (the frame loop).
   */
  /** gpuocean's sea bed over the blocks the editor has sculpted (made in the place worker, inside the sea's extent) */
  const sculptedSeaBed = (g: GpuSea): void => {
    const sk = Object.keys(tdataRef?.sculpt?.tiles ?? {});
    if (sk.length) void place<{ i0: number; j0: number; w: number; h: number; data: Uint16Array }[]>({ type: 'seabed', keys: sk, cap: 0.5 })
      .then((rects) => { for (const r of rects) g.ocean.setBed(r.i0, r.j0, r.w, r.h, r.data); }).catch((e: unknown) => console.warn('sea bed', e));
  };
  /** inland water's surface where gpuocean does not draw it (src/render/water/inlandSurface.ts: the beds have a depth) */
  let inlandSurf: THREE.Mesh | null = null, surfMod: typeof import('./render/water/inlandSurface') | null = null, inlandBed = false;
  const addInlandSurface = (): void => {
    if (inlandSurf) return;
    void import('./render/water/inlandSurface').then(async (m) => {
      surfMod = m;
      await worldLoaded;
      return m.inlandSurface(DATA_ROOT, worldEdits.data, terrainR?.u.uWater.value ?? new THREE.Vector4(0.011, 0.045, 0.05, 0.3));
    }).then((mesh) => {
      if (!mesh || inlandSurf) return;
      inlandSurf = mesh;
      scene.add(mesh);
      memory.add('inlandSurface', (mesh.geometry.attributes.position.count * 24) + (mesh.geometry.index?.count ?? 0) * 4);
    }).catch((e: unknown) => console.warn('inland surface', e));
  };
  /** the editor's water bodies as they are edited (src/editor/modules/water.tsx), and its Water bodies eye */
  const inlandWater = (o: { rings?: { ring: [number, number][]; level: number }[]; shown?: boolean; bed?: boolean }): void => {
    if (!inlandSurf || !surfMod) return;
    if (o.shown !== undefined) inlandSurf.visible = o.shown;
    // (water hidden in the editor: the terrain draws the bed under it, as it does under gpuocean's, not its painted water)
    if (o.bed !== undefined) inlandBed = o.bed;
    if (!o.rings) return;
    const old = inlandSurf.geometry, size = (g: THREE.BufferGeometry) => (g.attributes.position ? g.attributes.position.count * 24 + (g.index?.count ?? 0) * 4 : 0);
    const g = surfMod.surfaceGeometry(o.rings) ?? new THREE.BufferGeometry();
    memory.remove('inlandSurface', size(old));
    inlandSurf.geometry = g;
    old.dispose();
    memory.add('inlandSurface', size(g));
  };
  const startGpuSea = (attempt = 0): void => {
    if (!lighting) { seaNote = 'plain water: the water of High and Ultra needs the lighting chain (light is off)'; addInlandSurface(); return; }
    const post = lighting.post;
    seaNote = '';
    terrainData.then((data) => import('./render/gpuocean').then((m) => m.createGpuSea({
      data, ground: () => terrain.k, camera, composer: post.composer, ao: post.ao, fog: sky.fog, haze: shared.uHaze, quality: q.preset, scale: q.oceanScale, samples: 1,
      refraction: q.preset === 'ultra' ? 0.75 : 0.5, dive: q.underwater, envSteps: q.waterEnv, envOn: q.waterEnvOn, godSteps: q.godRays,
      surf: q.surf, lod: q.seaLod, plain: q.seaPlain, apart: q.seaWorker > 0, hulls: q.hulls, wakes: q.wakes, ripples: q.shoreWater > 0, shadow: lighting?.shadow ?? null,
    }))).then((g) => {
      if (!g) {
        seaNote = 'plain water: this browser has no WebGPU, which the water of High and Ultra needs';
        addInlandSurface();
        console.warn(`gpuocean: ${seaNote}`);
        return;
      }
      gpuSea = g;
      if (q.surf > 0 && q.seaHide > 0) g.ocean.hidden = () => mainCull.blind || mainCull.indoors || (seaSeen !== null && seaSeen.hidden());
      // (a world sculpted in the editor: gpuocean's sea bed takes the sculpting too, made in the place worker)
      sculptedSeaBed(g);
      g.on = sea.visible;
      sea.visible = false;
      seaUpAt = performance.now();
      inlandAsked = false;
      tryInland();
    }).catch((e: unknown) => {
      console.error('gpuocean', e);
      if (attempt < 3) setTimeout(() => startGpuSea(attempt + 1), 1500 * (attempt + 1));
      else seaNote = `plain water: gpuocean could not start (${e instanceof Error ? e.message : String(e)})`;
    });
  };
  /** what the picker leaves out: it wants the ground under the water */
  const pickHide: THREE.Object3D[] = [sky.mesh, sea, ...(localLights?.marks ?? [])];

  const pickOwn: { obj: THREE.Mesh; material: THREE.Material }[] = [];
  // city edits (structure placements, named areas, road surfaces): public/edits/city-edits.json, fetched while the
  // terrain decodes; and the world edits (src/data/worldEdits.ts): settings, blocks, hand-built models
  const cityEdits = new EditStore();
  const editsLoaded = cityEdits.load();
  const worldEdits = new WorldEdits();
  const worldLoaded = worldEdits.load();
  // (the game's own kinds of shake, and what sets each off)
  void worldLoaded.then(() => shaking.kinds(worldEdits.data.shakes)).catch(() => undefined);
  // ------------------------------------------------------------------ world worker: heightmaps, terrain maps, night light
  setProgress(0.15, 'decoding terrain…');
  const maxTex = renderer.capabilities.maxTextureSize;
  /** the night light around the camera (made when its coarse layer is in) */
  let nightWin: NightWindow | null = null;
  const world = new Worker(new URL('./workers/world.worker.ts', import.meta.url), { type: 'module', name: 'world' });
  let terrainR: TerrainRenderer | null = null;
  let terrainReady = false, macroReady = false, groundDone = false, workerBytes = 0;
  const timings: Record<string, number> = {};
  let mapsResolve!: (m: TerrainMaps) => void;
  const terrainMaps = new Promise<TerrainMaps>((r) => (mapsResolve = r));
  const terrainData = new Promise<TerrainData>((resolve, reject) => {
    world.onmessage = (e: MessageEvent) => {
      const m = e.data as WorldResponse;
      if (m.type === 'terrain') {
        timings.terrainDecode = m.ms;
        workerBytes += m.bytes;
        resolve(m.data);
      } else if (m.type === 'terrainMaps') {
        timings.terrainMaps = m.ms;
        mapsResolve(m.maps);
      } else if (m.type === 'night') {
        // one texture of two layers: the window around the camera, painted strip by strip at night, and the coarse
        // layer over the whole domain (in now)
        nightWin = new NightWindow(renderer, Math.min(q.nightWindow, maxTex), 32000 / q.nightTexWidth, (r) => world.postMessage(r), shared.uNightWin.value);
        nightWin.setFar(m.night);
        shared.uNightTex.value = nightWin.texture;
        shared.uNightSize.value = nightWin.size;
        memory.add('night', nightWin.gpuBytes);
        laterBytes += m.bytes;
        timings.night = m.ms;
        laterParts.night = true;
      } else if (m.type === 'nightRect') {
        nightWin?.onRect(m.id, m.img);
      } else if (m.type === 'ground') {
        terrainR?.setClasses(m.classes, m.w, m.h);
        groundClasses = { classes: m.classes, w: m.w, h: m.h };
        classesToPlace?.();
        classesToGrass?.();
        onClasses?.();
        tryInland();
        memory.add('ground', m.w * m.h);
        timings.groundClasses = m.ms;
        laterBytes += m.bytes;
        laterParts.classes = true;
      } else if (m.type === 'error') {
        console.error('world worker', m.message);
        reject(new Error(m.message));
      }
    };
  });
  const init: WorldInit = {
    type: 'init', dataRoot: DATA_ROOT,
    files: { overview: manifest.files.overview, terrain: manifest.files.terrain, ground: manifest.files.ground },
    nightFar: Math.min(q.nightWindow, maxTex), grade: q.grade,
  };
  world.postMessage(init);

  // Sentinel-2 colour for the first view: the city as photographed and the 40 km ring (the roof-free ground layer, the
  // ground classes and their textures follow once the city is flyable)
  const mf = manifest.files.macro;
  /** compressed bytes fetched after the city is flyable (worker and main thread) */
  let laterBytes = 0;
  const laterParts = { night: false, classes: false, macro: false, textures: false };
  // M3 A/B: ?qset=macroFmt:webp loads the same colour as WebP (full resolution only)
  const loadMacro = (files: string[]) => q.macroFmt === 'webp'
    ? loadImages(renderer, files.map((f) => DATA_ROOT + f.replace(/(_half)?\.ktx2$/, '.webp')))
    : loadKtx2(renderer, files.map((f) => DATA_ROOT + f));
  // The city as photographed comes small before flyable (over the box with the east the full one is 3.3 MB of the 10
  // allowed, the half one 0.9 of Low's 6): at half resolution on the presets that draw the full one, at a quarter on
  // Low (which draws the half); the one the preset draws follows after flyable, as the roof-free layer does
  const carpetFirst = q.macroFmt !== 'ktx2' ? mf.carpet : q.macroHalf ? mf.carpetQuarter ?? mf.carpetHalf : mf.carpetHalf;
  const carpetDrawn = q.macroHalf ? mf.carpetHalf : mf.carpet;
  const carpetLater = q.macroFmt === 'ktx2' && carpetFirst !== carpetDrawn;
  let carpetFirstBytes = 0;
  const macroP = loadMacro([carpetFirst, mf.ringHalf])
    .then((r) => {
      memory.add('macro', r.gpuBytes);
      timings.macroKB = Math.round(r.bytes / 1024);      // main-thread fetch: counted in the resource timings
      for (const mip of r.textures[0].mipmaps as unknown as { data: ArrayBufferView }[]) carpetFirstBytes += mip.data.byteLength;
      return r.textures;
    });
  // the ground as sculpted in the editor (src/gen/sculpt.ts): in the terrain data before any sampler or worker reads
  // it, and on the GPU as soon as both the terrain renderer and the world edits are in (or the editor's first stroke)
  let sculptAtlas: SculptAtlas | null = null;
  const gpuSculpt = (): SculptAtlas | null => {
    const sd = tdataRef?.sculpt;
    if (!terrainR || !sd) return sculptAtlas;
    if (!sculptAtlas) {
      const a = new SculptAtlas(sd);
      a.chords = (ci, cj) => terrainSampler?.sculpt?.chords(ci, cj) ?? null;
      for (const k in sd.tiles) a.set(k, sd.tiles[k]);
      a.onGrow = () => terrainR?.setSculpt(a, terrainSampler?.sculpt?.up ?? 0, terrainSampler?.sculpt?.down ?? 0);
      sculptAtlas = a;
    }
    terrainR.setSculpt(sculptAtlas, terrainSampler?.sculpt?.up ?? 0, terrainSampler?.sculpt?.down ?? 0);
    return sculptAtlas;
  };
  let tdataRef: TerrainData | null = null;
  let terrainSampler: TerrainSampler | null = null;
  // the ground laid flat under the roads (src/gen/terrainSampler.ts RoadBed): each road chunk's tile as it comes and
  // goes (roadLayer), for the main thread's heights, the terrain's and the grass's shaders (src/render/bedAtlas.ts) and
  // the street life (its worker keeps its own copy)
  const roadBed = new RoadBed(frame.detail);
  const bedAtlas = new BedAtlas(frame.detail, roadBed.gx, roadBed.gy);
  /** the fallen leaves (src/render/leaves.ts; Quality.leaves) */
  let leaves: FallenLeaves | null = null;
  /** the animals (src/animals; Quality.animals) */
  let animals: import('./animals/animals').Animals | null = null;
  let lifeBed: ((ci: number, cj: number, tile: Float32Array | null) => void) | null = null;
  let trackBed: ((ci: number, cj: number, tile: Float32Array | null) => void) | null = null;
  // what the main thread stood on the ground near the roads (signal poles and heads, junction boards, the editor's
  // signs, lamps and flags) is stood again when road chunks' ground laid flat comes or changes: a second after the last
  // one, all at once (a few milliseconds; never in a frame of its own while nothing changes)
  let reground: (() => void) | null = null, regroundTimer = 0;
  const groundMoved = () => { if (!regroundTimer) regroundTimer = window.setTimeout(() => { regroundTimer = 0; reground?.(); }, 1000); };
  // the surf (Quality.surf; src/sea/live.ts): the beaches' beds go into the heightmaps before anything is made of them
  const groundP = Promise.all([terrainData, initGround()]).then(([d]) => new TerrainSampler(d));
  // (and the boats under way, world.json `boatRuns`: Quality.wakes, wakeSpray, src/render/water/boatRuns.ts. Their runs as src/sea/live.ts
  // tells them, and what has them made, once there is something to draw them with)
  let runs: BoatRuns | null = null, runRow: Float64Array | null = null, sail: (() => void) | null = null;
  let shore: Shore | null = null;
  // (their wakes on the plain sheet of Low and Medium, one draw: once both the boats and the sheet's surf are there. Compiled before it is seen)
  let wakesMade: Promise<void> | null = null;
  const plainWakes = (): void => {
    const boats = runs, low = shore?.low;
    if (wakesMade || !boats || !low) return;
    wakesMade = import('./render/water/wakeRibbon').then(async ({ WakeRibbons }) => {
      const w = new WakeRibbons(q.wakes, low.uniforms.uFoamTile.value, { uHaze: shared.uHaze, uCurv: curve }, 0x20);
      w.object.layers = sea.layers;
      pickHide.push(w.object);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(lighting?.post.composer.inputBuffer ?? null);
      const made = renderer.compileAsync(w.object, camera, scene);
      renderer.setRenderTarget(was);
      await made;
      scene.add(w.object);
      boats.ribbons = w;
    }).catch((e: unknown) => console.error('the wakes on the plain sheet', e));
  };
  const shoreP: Promise<Shore | null> = q.surf > 0 && q.ocean !== 1
    ? Promise.all([import('./sea/live'), groundP, terrainMaps, worldLoaded]).then(([m, g, maps]) => m.Shore.lay(g, g.t, maps, worldEdits.data, q.ocean === 0)).then((s) => (shore = s))
    : Promise.resolve(null);
  Promise.all([terrainData, terrainMaps, macroP, shoreP]).then(([data, maps, macro, laid]) => {
    const t0 = performance.now();
    terrainR = new TerrainRenderer(data, maps, shared, roadUniforms.uOrigin,
      { mode: (q.terrain === 'clipmap' ? 'clipmap' : 'cdlod'), ratio: q.terrainRatio, fine: q.terrainFine, rings: q.terrainRings, splatFar: q.splatFar, splat: q.splat, grass: q.grass,
        grassCanopy: q.grassCanopy, groundDetail: q.groundDetail, sandKinds: q.sandKinds, sandRelief: q.sandRelief, sandWindow: q.shoreSand, water: q.ocean === 2, seaBed: laid ? q.surf : 0, rainRings: q.rainLook > 0 });
    terrainR.setBed(bedAtlas);
    // (the sea's extent, if it is in already: below, onSeaExtent)
    const sx = seaExtentNow();
    if (sx) terrainR.setSeaNodes(sx.nodes);
    // the grass shader's season: the vegetation's (`?season=wet|dry`)
    terrainR.u.uCurv = curve;
    terrainR.u.uBedRelief.value = q.bedRelief;
    terrainR.setMacro(macro[0], macro[1], null);
    applyDrainCut(terrainR.material);
    for (const m of terrainR.meshes) {
      m.renderOrder = ORDER.cut;                       // after the drain masks
      pickOwn.push({ obj: m, material: terrainR.pickMaterial });
    }
    scene.add(terrainR.object);
    memory.add('terrain', terrainR.gpuBytes);
    gpuSculpt();
    timings.terrainGpu = Math.round(performance.now() - t0);
    terrainReady = macroReady = true;
    if (laid) {
      void laid.stand(terrainR, scene, shared, q.surf, q.ocean === 0).then(() => {
        if (laid.low) plainSeaMaterial(sea, shared, curve, laid.low, hullU);
        // (the boats under way, Quality.wakes: their models are the placed assets')
        laid.start(() => gpuSea, () => shapeSeaBed(bedShape), q.wakes > 0 ? (row) => {
          runRow = row;
          if (runs) void runs.set(row); else if (row[0] > 0) sail?.();
        } : undefined);
        plainWakes();
      }).catch((e: unknown) => console.error('the surf', e));
    }
    if (q.ocean > 0) {
      const terrainRef = terrainR;
      const glslOcean = () => import('./render/water/ocean')
        .then((m) => m.createOcean({ renderer, terrain: terrainRef, data, shared, curve, level: q.preset === 'ultra' ? 2 : 1 })).then((o) => {
          ocean = o;
          o.mesh.renderOrder = sea.renderOrder;
          o.mesh.visible = sea.visible;
          sea.visible = false;
          scene.add(o.mesh);
          pickHide.push(o.mesh);
          memory.add('ocean', o.gpuBytes);
        }).catch((e: unknown) => console.error('ocean', e));
      if (q.ocean >= 2) startGpuSea(); else glslOcean();
    }
  }).catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));

  // the sea's extent (src/render/water/seaExtent.ts: where there may be sea; the editor's Sea row reshapes it): made
  // once the heightmaps and the world edits are in, and handed on whenever it changes. A reshape brings the sea beds too
  // (and once the new sea's beds are in the heightmaps, as the test pages have it: made before that it was told to the place worker before
  // that one could start, and whoever listens after it was never told: 25 Dec 2026)
  void Promise.all([terrainData, worldLoaded, shoreP]).then(([d]) => setSeaRing(worldEdits.data.sea?.ring ?? null, d, false))
    .catch((e: unknown) => console.warn('sea extent', e));
  let seaMaskBytes = 0;
  onSeaExtent((x) => {
    terrainR?.setSeaNodes(x.nodes);
    if (!seaMaskBytes) { seaMaskBytes = x.mask.length; memory.add('seaMask', seaMaskBytes); timings.seaExtent = Math.round(x.ms); }
    void place({ type: 'searing', ring: x.ring }).then(() => {
      if (!x.beds) return;
      ocean?.setBeds(x.beds.detail, x.beds.ring);
      if (gpuSea) { gpuSea.ocean.setBeds(x.beds.detail, x.beds.ring); sculptedSeaBed(gpuSea); }
    }).catch((e: unknown) => console.warn('sea extent', e));
  });
  // (the ground's heights are Rust, src/gen/groundKernel.ts: 88 KB, in long before the terrain is)
  const [tdata, terrain] = await Promise.all([terrainData, groundP, shoreP]);
  terrain.bed = roadBed;
  /** the editor's sea bed (src/render/water/seaBed.ts): the heightmaps' sea rows made again in the water worker, then
   *  handed to the samplers, the terrain's textures, the oceans' beds and the place worker; again when the sea's
   *  extent is reshaped while it has a shape */
  /** the camera's floor over gpuocean's inland water: its surface (FreeCamera.waterFloor) */
  const inlandFloor = (x: number, y: number): number => {
    const i = gpuSea?.inland, lvl = i ? i.scene.levelAt(x, -y) : NaN;
    if (!i || lvl !== lvl) return NaN;
    // (not where a body lets the camera under: the editor's Underwater view on its look of its own)
    const slot = i.scene.lookAt(x, -y), key = slot ? i.looks.slots[slot - 1] : undefined;
    return key && (i.looks.table[key] as unknown as Record<string, unknown>)?.dive ? NaN : lvl;
  };
  let bedShape: BedShape | null = null;
  const shapeSeaBed = async (shape: BedShape | null): Promise<void> => {
    bedShape = shape;
    const m = await import('./render/water/seaBed');
    await worldLoaded;
    const a = await m.makeSeaBed(shape, tdata, shore?.low != null);
    if (!a) return;
    terrain.reread(a.rowsD, a.rowsR);
    terrainR?.setHeights(renderer, a.rowsD, a.rowsR, a.slopeDetail, a.slopeRing, a.nodes, q.stageRateMB || 12);
    ocean?.setBeds(a.bedDetail, a.bedRing);
    if (gpuSea) { gpuSea.ocean.setBeds(a.bedDetail, a.bedRing); sculptedSeaBed(gpuSea); }
    shore?.setNear(a.near);
    const { detail: d, ring: r } = tdata;
    placeHeights([a.rowsD[0], d.data.slice(a.rowsD[0] * d.w, a.rowsD[1] * d.w)], [a.rowsR[0], r.data.slice(a.rowsR[0] * r.w, a.rowsR[1] * r.w)]);
  };
  onSeaExtent((x) => { if ((bedShape || shore) && x.edited) void shapeSeaBed(bedShape).catch((e: unknown) => console.warn('sea bed', e)); });
  // the place worker (what the editor places, made off this thread: src/workers/place.worker.ts) gets the same ground,
  // the first time it is wanted
  setPlaceInit(() => {
    const gc = groundClasses, d = tdata.detail.bounds;
    return { terrain: tdata, classes: gc ? { data: gc.classes, w: gc.w, h: gc.h, x0: d[0], y1: d[3] } : null,
      frame: { detail: frame.detail, chunk: frame.chunk, chunksX: frame.chunksX, chunksY: frame.chunksY }, dataRoot: DATA_ROOT };
  });
  classesToPlace = () => { const gc = groundClasses, d = tdata.detail.bounds; if (gc) placeClasses({ data: gc.classes, w: gc.w, h: gc.h, x0: d[0], y1: d[3] }); };
  lighting?.setGround((x, y) => terrain.heightAt(x, y));
  setProgress(0.35, 'starting the builders…');
  // (the world edits, a small file fetched with the manifest, are in long before the terrain: the workers have them
  // before their first chunk, so an edited block is built edited from the start)
  await Promise.all([worldLoaded, editsLoaded]);
  tdataRef = tdata;
  terrainSampler = terrain;
  {
    const grid = { x0: frame.detail[0], y0: frame.detail[1], chunk: frame.chunk, gx: frame.chunksX, gy: frame.chunksY };
    const sd = composeSculpt(worldEdits.data.sculpt?.layers, grid);
    if (sd) { tdata.sculpt = sd; terrain.sculpt = new SculptField(sd, sd.tiles); gpuSculpt(); }
  }
  // ground painted in the editor (src/render/groundPaint.ts): the ground classes with the paint in a second byte, made
  // for a world with paint once its classes are in (or at the editor's first stroke); the terrain shader reads it
  // (PAINT) only then, compiled in now, with the city's programs, for a world that has some
  let turfMap: TurfMap | null = null;
  /** the sand patches' map (src/render/shore/sandMap.ts; Quality.sandKinds 0: none, and none of its code) */
  let sandMap: SandMap | null = null;
  let groundPaint: Promise<GroundPaint | null> | null = null;
  const paintGround = (): Promise<GroundPaint | null> => {
    const gc = groundClasses, tr = terrainR as TerrainRenderer | null;
    if (!gc || !tr) return Promise.resolve(null);
    return (groundPaint ??= Promise.all([import('./render/groundPaint'), q.sandKinds > 0 ? import('./render/shore/sandMap') : null]).then(([m, sm]) => {
      const d = tdata.detail.bounds, turf = turfRows(gc.w, q.grassTurf), places = sm?.sandPlaces(gc.w, gc.h, turf, q.grassTurf);
      const gp = new m.GroundPaint(gc.classes, gc.w, gc.h, d[0], d[3], frame.detail[0], frame.detail[1], frame.chunk, turf + (places?.rows ?? 0));
      groundPaintNow = gp;
      // (the grass patches' sharp edges, withering and mowing, in its spare rows: src/render/turfMap.ts)
      if (turf > 0) { turfMap = new TurfMap(renderer, gp, q.grassTurf, d, q.grassBlades > 0); turfMap.onChange = () => api?.grass?.groundChanged(); turfMap.onNeed = () => tr.setTurf(); }
      if (sm && places) { sandMap = new sm.SandMap(renderer, gp, places.at); sandMap.onNeed = () => tr.setSandMap(); sandMap.onChange = () => { api?.grass?.groundChanged(); beach?.sandChanged(); }; }
      // (the look painted over the ground and the roads: src/render/groundLook.ts, read by both shaders)
      gp.onLook = (t, r) => {
        tr.setLook(t, r);
        roadUniforms.uLook.value = t; roadUniforms.uLookR.value.copy(r); roadUniforms.uLookOn.value = t ? 1 : 0;
      };
      for (const [k, t] of composeSaved(worldEdits.data.paint?.layers, cellsPerBlock(frame.chunk))) gp.set(k, t);
      tr.setPaint(true, gp.texture);
      // (gpuocean's inland water is made from the painted classes: the editor's water bodies are in them)
      paintedClasses = () => gp.classesNow();
      classesToGrass?.();
      if (gpuSea?.inland) void gpuSea.refreshInland({ classes: gp.classesNow(), w: gc.w, h: gc.h, data: tdata, levels: editedLevels(), waters: `${DATA_ROOT}water.json` }).catch((e: unknown) => console.error('gpuocean inland', e));
      return gp;
    }));
  };
  /** the grass patches edited: the ground under them, on every preset (src/grass/settings.ts patchCells, src/render/
   *  turfMap.ts); the blades take them in GrassBlades.setPatches, where there are any */
  const layPatches = async (list: GrassPatchRec[]): Promise<void> => {
    const saved = list.filter((p) => Array.isArray(p.ring) && Array.isArray(p.orig)), patches = patchesIn(saved);
    const gp = await paintGround(), gc = groundClasses;
    if (!gp || !gc) return;
    gp.overlay(patchCells(patches, saved.map((p) => p.kind), (o) => gc.classes[o], gp.w, gp.h, gp.x0, gp.y1));
    turfMap?.set(patches);
  };
  // (the grass patches edited lie on the painted ground too: src/grass/settings.ts patchCells)
  if (worldEdits.data.paint?.layers.some((l) => l.visible) || worldEdits.data.grassPatches?.length) {
    (terrainR as TerrainRenderer | null)?.setPaint(true);
    // (and the turf map's code where a patch needs it, compiled with the city's programs)
    if (q.grassTurf > 0 && mapNeeded(patchesIn(worldEdits.data.grassPatches), grassOf(worldEdits.data.grass).wither.amount > 0)) (terrainR as TerrainRenderer | null)?.setTurf();
    onClasses = () => { layPatches(worldEdits.data.grassPatches ?? []).catch((e: unknown) => console.error('painted ground', e)); };
    if (groundClasses) onClasses();
  }
  // the beach's sand (src/shore/settings.ts): its kinds as the world file has them, and the patches drawn on it, their
  // map's code compiled with the city's programs where there are any
  const beachFirst = q.sandKinds > 0 ? beachNow(worldEdits.data) : null;
  let beachClasses: Promise<void> | null = null;
  if (beachFirst) {
    setSandKinds(beachFirst.kinds);
    setSandSparkle(q.sandSparkle, renderer.getPixelRatio());
    if (beachFirst.patches.length + beachFirst.wracks.length) {
      (terrainR as TerrainRenderer | null)?.setPaint(true);
      (terrainR as TerrainRenderer | null)?.setSandMap();
    }
    beachClasses = new Promise((ok) => { if (groundClasses) { ok(); return; } const was = onClasses as (() => void) | null; onClasses = () => { was?.(); ok(); }; });
  }
  /** without M5 (Low, Medium) the walls job builds the mesh fences and nothing else */
  const fencesAlone = !q.m5 && !(q.plainWalls > 0) && q.fences > 0;
  const pool = new GenPool(q.workers);
  // (the solid walls the street's vehicles can stand behind: src/render/solidWalls.ts)
  solidWalls.on = q.lifeCull > 1 && q.traffic > 0;
  pool.init({ type: 'init', ballast: q.ballast[0] > 0, solidWalls: solidWalls.on || q.occlusion > 0, dataRoot: DATA_ROOT, terrain: tdata, detail: frame.detail, chunk: frame.chunk, m5: q.m5, hero: q.m5 && q.hero, heroPack: q.heroPack, heroRoutes: q.heroRoutes, fuel: q.m5 && q.hero && q.fuel, wear: q.roadWear > 0, weathered: q.groundDetail > 0, concrete: !!concMat, drainCover: !!coverMat, medians: q.medians, track: q.track > 0, crossings: q.railCrossings > 0, vegDensity: q.vegDensity, leafTrees: q.leaves > 0 && q.leafTrees > 0, vegSlot: Number(params.get('vegmodel') ?? -1) + (params.has('vegtone') && params.has('vegmodel') ? (Number(params.get('vegtone')) + 1) * 128 : 0), vegCity: params.get('vegcity') !== '0', gates: q.m5 && q.gates > 0, shops: q.m5 && q.shopGates > 0, shopRooms: q.m5 && q.shopRoom > 0, shopFronts: q.m5 && q.shopRoom > 0 && q.trade > 0, occluders: q.occlusion > 0, nearTops: q.nearTops, openNear: !q.m5 && q.openNear > 0, landmarkTs: params.get('landmark') === 'ts', wallStyles: q.wallStyles > 0, wallPiers: q.wallPiers > 0, plainWalls: !q.m5 && (q.plainWalls > 0 || fencesAlone), fencesOnly: fencesAlone, wireMesh: (q.m5 && q.wireMesh > 0) || fencesAlone, roofKit: q.m5 ? q.roofKit : 0, secretRoofs: q.m5 && q.roofKit > 0 ? q.secretRoofs : 0, yardTanks: q.m5 ? q.yardTanks : 0, yardPlants: q.veg ? q.yardPlants : 0, yardShrubs: q.yardShrubs, yardPots: q.m5 ? q.yardPots : 0, balconies: q.m5 && q.balconies > 0, balconyForce: balconyForceOf(params.get('balc')), openings: q.m5 && q.openings > 0, openDebug: params.has('opendbg'), porches: q.m5 && q.porches > 0 && q.balconies > 0, porchForce: balconyForceOf(params.get('porch')), carports: q.m5 && q.carports > 0, carportForce: balconyForceOf(params.get('carport')), aerials: q.m5 && q.aerials > 0, wasteBins: q.m5 && q.wasteBins > 0,
    fracture: [q.fractureBodies, q.fractureRubble, q.fractureRough, q.crackMin] });
  // placed road structures (procedural footbridges at their OSM sites, toolbox edits): their zones go to the workers
  // before any road chunk is generated, so the pipeline's decks under them are left out
  const structMat = createRoadMaterial(roadUniforms, shared, q.roadWear, Math.min(q.grass, q.roadGrass), q.dirtRelief, q.grass > 0 ? q.grassCanopy : 0, q.groundDetail, stoneOpt, q.ballast[0]);
  structMat.stencilWrite = false;                     // drains never cut a bridge
  const structDecalMat = createDecalMaterial(roadUniforms, shared, q.roadWear, q.groundDetail, q.gullyDepth, q.retro);
  structDecalMat.stencilWrite = false;
  const structures = new Structures(scene, tdata, structMat, structDecalMat, cityEdits, { radius: q.roadRadius + 200, maxAgl: q.roadMaxAgl, nearTops: q.nearTops, concMat });
  // the bridges (src/bridges, world.json `bridges`): built by the road chunks in place of the pipeline's decks, and of
  // the interchange kits made from those decks, so the kits stand down while they are on
  const bridgesOn = q.bridgePaths && (worldEdits.data.bridges?.length ?? 0) > 0;
  if (bridgesOn) { structures.kitsOff = true; structures.sync(); }
  if (q.bridgePaths) pool.setBridges({ type: 'bridges', bridges: (worldEdits.data.bridges ?? []).map((b) => withCarried(b, cityEdits.data.roads)), on: bridgesOn });
  pool.setZones({ type: 'zones', zones: structures.zones() });
  // (and the drains and hedges drawn in the editor: src/render/lines.ts)
  pool.setEdits({ type: 'edits', blocks: worldEdits.data.blocks, fuel: worldEdits.data.fuel ?? {}, lines: linesFor(worldEdits.data, q), rail: worldEdits.data.rail?.made ?? null });
  const props = new Props(scene, shared);
  // the street lights as the kit's models on High and Ultra (Quality.streetPoles: src/render/streetLights.ts), handed the
  // lamps among each chunk's furniture; and the street lights and traffic lights placed in the editor (world.json
  // `poles`: src/traffic/placedPoles.ts), whose traffic lights join the signal sites
  const streetLights = q.streetPoles > 0 ? new StreetLights(scene, shared, q.streetPoles) : null;
  props.lights = streetLights;
  // (each lamp head a light: src/render/lights/lamps.ts)
  if (casting) props.lamps = new LampFeed(casting, streetLights !== null);
  // the road signs as models on High and Ultra (Quality.roadSigns: src/render/signs): the chunks' signs, the junctions'
  // direction boards and speed limits, the editor's; a name plate's street from the labels, once they are in
  let labelsRef: Labels | null = null;
  const roadSigns = q.roadSigns > 0 ? new RoadSigns(scene, renderer, shared, q.roadSigns, q.signFaces, q.retro > 0, (x, y) => labelsRef?.roadAt(x, y, 30) ?? null) : null;
  props.signs = roadSigns;
  props.rampSigns = q.rampSigns;
  if (roadSigns) roadSigns.rampSigns = q.rampSigns;
  if (roadSigns) void worldLoaded.then(() => roadSigns.setGroup('placed', placedSigns(worldEdits.data.signs ?? [], (x, y) => terrain.heightAt(x, y))));
  // the bus shelters as models on High and Ultra (Quality.busShelters: src/render/shelters.ts), handed the shelters among
  // each chunk's furniture
  const shelters = q.busShelters > 0 ? new Shelters(scene, shared, q.busShelters) : null;
  // compound gates as the kit's models, with the walls (src/render/gates.ts; Quality.gates 0: the walls' own leaf)
  const gates = q.m5 && q.gates > 0 ? new Gates(scene, shared, Math.min(q.gateDetail, q.gates), q.gates, Math.max(q.gates, q.gateFar), (x, y) => terrain.heightAt(x, y)) : null;
  // the spikes on old compound walls near the camera (src/render/wallSpikes.ts; Quality.wallSpikes)
  const wallSpikes = q.m5 && q.wallSpikes > 0 ? new WallSpikes(scene, shared, q.wallSpikes) : null;
  props.shelters = shelters;
  // the shops' gates as the kit's models, with the building detail (src/render/shopGates.ts; Quality.shopGates 0: the
  // facade shader's painted shutters), and the facade shows the shops' insides within their range
  const shopGateFar = Math.max(q.shopGates, q.shopGateFar);
  const shopGates = q.m5 && q.shopGates > 0 ? new ShopGates(scene, shared, q.shopGates, shopGateFar, q.shopRoom > 0) : null;
  props.shopGates = shopGates;
  // the roofs' water tanks as his tank model near (src/render/roofTanks.ts; Quality.roofTanks 0: the props' cylinder),
  // loaded once the city is flyable
  const roofTanks = q.m5 && q.roofTanks > 0 ? new RoofTanks(scene, shared, props.material, q.roofTanks) : null;
  props.tanks = roofTanks;
  // the carports inside the gates (src/render/carports.ts; Quality.carports 0: none), in the props' material
  const carports = q.m5 && q.carports > 0 ? new Carports(scene, props.material, q.carports) : null;
  props.carports = carports;
  // the air conditioners' outdoor units as his models (src/render/acUnits.ts; Quality.acUnits 0: the props' coded ones)
  const acUnits = q.m5 && q.acUnits > 0 ? new AcUnits(scene, shared, q.acUnits) : null;
  props.ac = acUnits;
  // the waste bins, skips and heaps of bags (src/render/wasteBins.ts; Quality.wasteBins 0: none placed, nothing loaded)
  const wasteBins = q.m5 && q.wasteBins > 0 ? new WasteBins(scene, shared, q.wasteBins, q.binBugs, (x, y) => terrain.drawnAt(x, y)) : null;
  props.bins = wasteBins;
  // the selling points: stands, booths, kiosks, sellers' goods (src/render/trade.ts; Quality.trade 0: none)
  let standGround: MeshGround | null = null, tradeLoads: TradeLoads | null | undefined, heldDrinks: HeldDrinks | null | undefined, portersX = Infinity, portersZ = Infinity;
  const trade = q.trade > 0 ? new Trade(scene, shared, q.trade, q.tradeNear, (xy, out) => out.set((standGround ??= new MeshGround(terrain)).heights(xy)), q.tradeClose, q.tradeNearCap, q.tradeLong) : null;
  props.trade = trade;
  // the advert stands, posters and signs (src/render/ads/stands.ts; Quality.adStands 0: the props' plain billboards)
  const adStands = q.adStands > 0 ? new AdStands(scene, shared, q.adStands, q.adPictures) : null;
  props.ads = adStands;
  // (the light the boards send into the street at night, as real lights)
  if (adStands) adStands.lights = casting;
  // the telecom masts (src/render/masts.ts; Quality.masts 0: none, nothing loaded)
  const masts = q.masts > 0 ? new TelecomMasts(scene, shared, q.masts, q.mastRelief, q.shadowRes, q.grassBlades > 0) : null;
  if (masts) masts.lights = casting;
  // the TV dishes and Yagis (src/render/aerials.ts; Quality.aerials 0: the props' plain dish on a few flat roofs)
  const aerials = q.m5 && q.aerials > 0 ? new Aerials(scene, shared, q.aerials, q.kitTex) : null;
  props.aerials = aerials;
  // the yards' pots and the gardens' ridges (src/render/yardPlants.ts; Quality.yardPots 0: none, no records sent)
  const yardPots = q.m5 && q.veg && q.yardPlants > 0 && q.yardPots > 0 ? new YardPots(scene, shared, renderer, q.kitTex, roadUniforms, q.yardPots) : null;
  yardPropsSink.attach(yardPots);
  // the balconies (src/render/balconies.ts; Quality.balconies 0: none), laid out with the building detail
  const balconies = q.m5 && q.balconies > 0 ? new Balconies(scene, shared, q.balconies, q.balconyFine) : null;
  FACADE.uShopR.value = shopGates ? shopGateFar : 0;
  const placedPoles = new PlacedPoles(props, (x, y) => terrain.heightAt(x, y));
  // flags (Quality.flags: src/render/flags): the landmarks', the canoes' and the editor's, one asset instanced
  const flags = q.flags > 0 ? new Flags(scene, shared, q.flags, q.flagTex) : null;
  if (flags) void worldLoaded.then(() => flags.setGroup('placed', placedFlags(worldEdits.data.flags ?? [], (x, y) => terrain.heightAt(x, y))));
  // the landmarks' flags (their scripts' flags.json) come and go with the landmarks
  const landmarkFlags = flags ? new LandmarkFlags(flags, DATA_ROOT, (x, y) => terrain.heightAt(x, y), (id) => worldEdits.data.landmarks[id]) : null;
  // (and the beach bars' bulbs as real lights: src/render/lights/bars.ts)
  const barLights = casting ? new BarLights(casting, DATA_ROOT, (x, y) => terrain.heightAt(x, y), (id) => worldEdits.data.landmarks[id]) : null;
  // the placed lights and those models carry (src/render/lights/gameLights.ts): the editors' and an agent's (`__accra.lights`)
  const gameLights = new GameLights({ lights: localLights, data: () => worldEdits.data, told: (k) => worldEdits.edit(k, () => undefined), ground: (x, y) => terrain.heightAt(x, y), night: () => sky.night, dataRoot: DATA_ROOT,
    around: (at, within, also) => picker.around(at, within, also) });
  if (barLights) { barLights.theirs = (id) => LANDMARK + id in gameLights.book.models; gameLights.onOwn = (id) => barLights.refresh(id); }
  // (the eye in the bars' shade by day)
  const eye = q.eye > 1 ? new Eye(DATA_ROOT, q.eye) : null;
  // Chale City Mall's inside (Quality.mall: src/mall/city.ts): its code and all it draws come in when one is near it
  /** what carries the player beside the trains, once the jets are in */ let carries: ReturnType<typeof import('./airport/cityJets').carried> | null = null, still: ReturnType<typeof import('./airport/cityJets').standing> | null = null;
  // the hero's house and his dock (src/home/city.ts; Quality.heroHouse): a new game begins in it
  let heroHome: CityHome | null = null, homeStill: ReturnType<typeof import('./home/city').besides> | null = null, homeDoors: ReturnType<typeof import('./home/city').doorsToo> | null = null;
  const homeIn: Promise<CityHome> = worldLoaded.then(() => import('./home/city')).then((m) => {
    homeStill = m.besides(() => still ?? api.rail?.stations ?? null, () => heroHome); homeDoors = m.doorsToo(() => cityMall, () => heroHome);
    return heroHome = new m.CityHome({ scene, renderer, shared, q, lights: casting, veg: () => veg ?? null, doc: () => worldEdits.data.settings.home, where: (o) => (game?.running ? game.where(o) : 0), game: () => game ?? null });
  }); homeIn.catch((e: unknown) => console.error('the house', e));
  let cityMall: CityMall | null = null, mallPlay: MallPlay | null = null, mallDoors: [readonly number[], number, THREE.Object3D[]] | null = null;
  if (q.mall > 0) void worldLoaded.then(() => import('./mall/city')).then((m) => {
    cityMall = new m.CityMall({ scene, renderer, q, lights: casting, lit: lighting !== null, probeLayer: 2, stone: landmarkMats.thatch, water: () => fountainsOf(), exposure: () => (lighting ? lighting.post.shown : renderer.toneMappingExposure), moved: () => { const e = worldEdits.data.landmarks['accra-mall']; return !!(e && (e.dx || e.dy || e.turn || e.scale || e.hidden)); },
      lamp: (at) => gameLights.book.all().some((l) => at(l.at_m[0], l.at_m[1], l.at_m[2])),
      doc: () => worldEdits.data.settings.mall, stand: (x, y, z, heading) => { cam.set({ x, y, z, yaw: -heading, pitch: 0 }); streamT = 1; } });
    if (mallDoors) cityMall.attach(...mallDoors);
    cam.indoorFloor = (x, y) => cityMall!.floorAt(x, y);
    if (game) { const g = game; mallPlay = new m.MallPlay(() => cityMall, { where: (o) => g.where(o), kit: g.kit, tell: (t, s) => g.hud(t, s) }); }
  });
  const withFlags = (l: LayerSpec): LayerSpec => {
    if (!landmarkFlags && !localLights && !eye && !q.mall) return l;
    const { attach, detach } = l;
    return { ...l,
      attach(c, r) { const e = LANDMARKS[c.cj]; if (e && r.landmark) { landmarkFlags?.attach(e.id, e.anchor, r.landmark.g0); barLights?.attach(e.id, e.anchor); gameLights.attach(e.id, e.anchor); eye?.attach(e.id); } const a = attach(c, r); if (e?.id === 'accra-mall-doors' && r.landmark && a) { mallDoors = [e.anchor, r.landmark.g0, a.objects]; cityMall?.attach(...mallDoors); } return a; },
      detach(c, a) { const e = LANDMARKS[c.cj]; if (e) { landmarkFlags?.detach(e.id); barLights?.detach(e.id); gameLights.detach(e.id); eye?.detach(e.id); if (e.id === 'accra-mall-doors') { mallDoors = null; cityMall?.detach(); } } detach?.(c, a); } };
  };
  void worldLoaded.then(() => placedPoles.set(worldEdits.data.poles ?? []));
  // (the street paths as edited in the editor: laid over the lane graph by the street life, src/traffic/simPaths.ts)
  void worldLoaded.then(() => simPaths.set(worldEdits.data.paths, true));
  // M5 authored buildings and hand-built landmarks (High and Ultra)
  const heroStone = q.stone > 0 ? { opt: stoneOpt, uA: roadUniforms.uAlbedo, uN: roadUniforms.uNormal, uTex: roadUniforms.uTex } : undefined;
  const heroMats = q.m5 && q.hero ? createHeroMaterials(shared, q.heroDetailR, q.heroPack, q.facadeRelief, q.grassCanopy, q.groundDetail, heroStone, q.shopRoom > 0 ? { level: q.shopRoom, u: shopLight.u } : null, [q.thatch, q.thatchRelief], q.barTex) : undefined;
  // the fuel stations' signs (Quality.fuel): one sheet, only with the stations on
  if (heroMats && q.fuel) loadFuelSigns(heroMats, renderer);
  if (heroMats && q.murals) loadMurals(heroMats, renderer);
  // their packed-face meshes in the scene, which the picker draws with a depth material of their own
  const heroFaceMeshes = new Set<THREE.Mesh>();
  // hand-built models: all of them on High and Ultra; on Low and Medium the few with a low-poly version (places the
  // building data misses altogether). A streamed layer like the others, within the building radius
  const landmarkMats = heroMats ?? createHeroMaterials(shared, q.heroDetailR, false, q.facadeRelief, q.grassCanopy, q.groundDetail, heroStone, null, [q.thatch, q.thatchRelief], q.barTex);
  // (the thatch's scans: fetched when the first thatch roof comes in, Quality.thatch)
  if (q.thatch > 0) landmarkMats.thatch.want = () => loadThatch(landmarkMats, renderer, q.thatch);
  // (the beach bars' boards, canes, slabs and signs: with the first of the two beaches, Quality.barTex)
  if (q.barTex > 0) landmarkMats.bar.want = () => loadBar(landmarkMats, renderer, q.barTex);
  const vegShell = vegIndex ? vegLayer(q, vegIndex, frame.chunk, frame.detail, Object.entries(worldEdits.data.blocks)
    .filter(([, b]) => b.plants?.added?.length || b.plants?.areas?.length).map(([k]) => { const [ci, cj] = k.split(',').map(Number); return ci * 4096 + cj; })) : null;
  // (its impostors are drawn many runs to a call: the extension is asked for here, while loading, because asking the
  // GPU process for one waits for it, a frame's worth in flight)
  if (vegShell) renderer.extensions.get('WEBGL_multi_draw');
  // (and the driver's first part-write into an sRGB texture, 13 to 22 ms of the GPU's, paid on the loading screen, not
  // by the trees' colour textures once the city is flyable: src/render/warm.ts warmSrgbWrites)
  if (vegShell) warmSrgbWrites(renderer);
  // the hedges' leaves (src/render/hedgeLeaves.ts): the trees' atlas once it is in, where the trees have it (their crowns:
  // the atlas; their cards: its normals)
  const hedgeLeaves = q.hedges > 0 && q.vegCrownPx > 0 && vegShell ? createHedgeLeafMaterials(shared, q.vegCardPx > 0, q.vegCardPx > 0 ? q.hedgeCards : 0) : null;
  // a crash's pieces off walls and jersey units, thrown when the walls chunk with the hole they left comes in, and drawn
  // where their bodies go (src/destruct/pieces.ts: one batched draw); thrown by the game once it is made, below
  let throwPieces: (bodies: Float32Array, boxes: Float32Array, walls: ChunkMesh['fractureWalls']) => boolean = () => false;
  const fracturePieces = new FracturePiecesDraw((b, x, w) => throwPieces(b, x, w));
  // the pumps and what stands on the fuel stations' forecourts (Quality.forecourt), told of each chunk's as it comes; its models once the city is flyable
  const forecourts = q.forecourt[2] > 0 ? new Forecourts({ shared, far: q.forecourt, sheet: heroMats && q.fuel ? heroMats.logos : null, inside: { renderer, full: [q.forecourt[0] >= 20, q.forecourt[0] >= 30], side: q.mallGoods, near: heroMats?.fuelIn ?? { value: 0 } }, lights: casting }) : null;
  if (forecourts) scene.add(forecourts.group);
  const streaming: Streaming = new Streaming(frame, manifest, pool, scene, [
    buildingLayer(buildingMat, q, heroMats, heroFaceMeshes, scene, openStore, concMat),
    // without M5 (Low, Medium) the buildings open at the ground and the fuel stations drawn open near the camera
    ...(!q.m5 && q.openNear > 0 ? [openLayer(createBuildingMaterial(shared, false, { glass: 0, relief: 0, ssr: false, roofKit: 0, near: q.openNear }), q, frame, manifest, scene, forecourts)] : []),
    roadLayer(roadMat, decalMat, q, scene, (ci, cj, tile) => {
      roadBed.set(ci, cj, tile);
      bedAtlas.set(ci, cj, tile);
      lifeBed?.(ci, cj, tile);
      trackBed?.(ci, cj, tile);
      animals?.groundMoved();
      leaves?.groundMoved(frame.detail[0] + ci * frame.chunk, frame.detail[1] + cj * frame.chunk, frame.detail[0] + (ci + 1) * frame.chunk, frame.detail[1] + (cj + 1) * frame.chunk);
      groundMoved();
    }, concMat),
    detailLayer(detailSolidMat, drainMaskMat, cableMat, props, q, scene, decalMat, concMat, coverMat),
    // the bridges the editor is changing, on their own (nothing until one is changed: src/bridges/editing.ts)
    ...(q.bridgePaths ? [bridgeLayer(roadMat, decalMat, q, () => bridgesApart.size > 0, concMat)] : []),
    // M5: compound walls and gates (and their wire mesh: src/render/wireMesh.ts, Quality.wireMesh), LOD0 building detail
    ...(q.m5 ? [wallLayer(buildingMat, q, gates, wallSpikes, fracturePieces, q.lod0Radius, q.wireMesh > 0 ? { ...createWireMeshMaterial(q.wireMesh, shared.uHaze), scene } : null, concMat), buildingDetailLayer(props, q, balconies),
      ...(q.roofKit > 0 && q.roofParts > 0 ? [roofPartsLayer(buildingMat, q, landmarkMats)] : [])] : []),
    // without M5 (Low, Medium) the walls as plain boxes near the camera, in the buildings' M0 program: the physics has
    // them on every preset, so a car never stops at a wall nobody can see (Quality.plainWalls)
    ...(!q.m5 && q.plainWalls > 0 ? [wallLayer(buildingMat, q, null, null, null, q.plainWalls)] : []),
    // ... else the mesh fences alone, posts and wire (Quality.fences), as the telecom masts' compounds have
    ...(fencesAlone ? [wallLayer(buildingMat, q, null, null, null, q.fences, { ...createWireMeshMaterial(q.fences, shared.uHaze), scene })] : []),
    ...(heroMats ? [heroDetailLayer(q, heroMats, heroFaceMeshes, props, forecourts)] : []),             // the authored buildings' small parts, near the camera
    withFlags(landmarkLayer(scene, landmarkMats, () => streaming.loadRadius, !heroMats,
      { get: (id) => worldEdits.data.landmarks[id], groundAt: (x, y) => terrain.heightAt(x, y) })),
    ...(barKits ? [nearKitLayer(scene, landmarkMats, barKits, q.barKit, { get: (id) => worldEdits.data.landmarks[id], groundAt: (x, y) => terrain.heightAt(x, y) })] : []),
    ...(vegShell ? [vegShell.spec] : []),                                            // trees and shrubs (asks for nothing until its models are in)
    // the drains and hedges drawn in the editor (Quality.drains, Quality.hedges)
    ...(q.drains > 0 || q.hedges > 0 ? [linesLayer(q, frame, { drain: createDrainMaterial(shared, heroStone), hedge: createHedgeMaterial(shared), mask: drainMaskMat, leaves: hedgeLeaves, conc: concMat, cover: coverMat }, scene, worldEdits.data.drains ?? [])] : []),
  ], q);
  // first the buildings around the start: flyable sooner
  if (trade) streaming.standsOf = (ci, cj) => {
    const [cx, cy] = frame.chunkCentre(ci, cj), h = frame.chunk / 2;
    return trade.outlines(cx - h, cy - h, cx + h, cy + h);
  };
  streaming.held.add('roads').add('detail').add('walls').add('bdetail').add('hdetail').add('landmark').add('nearkit').add('lines').add('rparts').add('opens');
  structures.onZones = (zones, dirty) => {
    pool.setZones({ type: 'zones', zones });
    for (const [x0, y0, x1, y1] of dirty) streaming.invalidate(['roads'], x0, y0, x1, y1);
  };
  editsLoaded.then(() => { structures.sync(); pool.setZones({ type: 'zones', zones: structures.zones() }); });
  // the speed ramps' looks set in the editor (their height, top, steepness, width across: src/gen/roads.ts setRampLooks)
  // to the road workers, and the street detail round a ramp whose look changed made again (the stage places a ramp; its
  // look is read at run time, so a slider needs no bake)
  {
    let sent: Float32Array = new Float32Array(0);
    const rampLooks = (): Float32Array => {
      const out: number[] = [];
      for (const r of cityEdits.data.roads) for (const b of r.bumps ?? []) {
        if (!(b.high || b.top || b.slope || b.across)) continue;
        out.push(b.x, b.y, b.high ?? 0, b.top ?? 0, b.slope ?? 0, b.across ?? 0);
      }
      return Float32Array.from(out);
    };
    const sendRamps = (): void => {
      const next = rampLooks();
      if (next.length === sent.length && next.every((v, i) => v === sent[i])) return;
      // (the ramps that changed, came or went: their chunks' detail made again, 30 m round each, and their roads: the
      // painted lines stop at a ramp, wasm/accra-gen/src/roads/ramps.rs `off`)
      const key = (a: Float32Array, k: number) => a.subarray(k, k + 6).join(',');
      const was = new Set<string>(), now = new Set<string>();
      for (let k = 0; k < sent.length; k += 6) was.add(key(sent, k));
      for (let k = 0; k < next.length; k += 6) now.add(key(next, k));
      pool.setRamps({ type: 'ramps', ramps: next.slice() });
      for (const [a, other] of [[sent, now], [next, was]] as const) {
        for (let k = 0; k < a.length; k += 6) if (!other.has(key(a, k))) streaming.invalidate(['detail', 'roads'], a[k] - 30, a[k + 1] - 30, a[k] + 30, a[k + 1] + 30);
      }
      sent = next;
    };
    editsLoaded.then(sendRamps).catch(() => {});
    cityEdits.onChange(sendRamps);
  }
  // the looks set on the city's roads (src/roads/cityLook.ts): read by the road workers at run time, no bake
  sendRoadLooks(cityEdits, editsLoaded, { set: (looks) => pool.setRoadLooks({ type: 'roadLooks', looks }), again: (k, x0, y0, x1, y1) => streaming.invalidate(k, x0, y0, x1, y1) });
  // compile every program in the scene now (in parallel where KHR_parallel_shader_compile exists), for the buffer the
  // scene is drawn into: with the post chain that is another program than the screen's. The road, street-detail and
  // structure programs are among them, because those layers have each put a triangle of every kind of mesh they make
  // in the scene (src/render/warm.ts), and those triangles are then drawn while the city loads: a program is paid for
  // when it is first used, and that must not be the frame the first road chunk or footbridge appears
  {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(lighting?.post.composer.inputBuffer ?? null);
    renderer.compileAsync(scene, camera).catch(() => {});
    renderer.setRenderTarget(target);
  }

  // what the soft ground under a game tyre is (src/game/tyres.ts Soil): how dusty by its class (the painted one where
  // the ground is painted), how wet by its class, the look painted on it (src/render/groundLook.ts) and the rain. O(1).
  // (Soft ground of the concrete class, off every paved road as the physics has it, is a compound's or a yard's beaten
  // earth, or an earth road over one: the 10 m classes do not see the earth roads, so it counts as dusty)
  const SOIL_DUST = [1, 0.85, 0.12, 0.35, 0.7, 0.5, 0, 0.35, 0.7, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
  const SOIL_WET = [0, 0, 0, 0, 0, 0, 0.8, 0, 0, 1, 0, 0, 0, 0, 0, 0];
  const soilLook = [0, 0, 0, 0], sunWay = new THREE.Vector3(), upWay = new THREE.Vector3(0, 1, 0);
  const soilAt = (x: number, y: number, out: Float32Array): void => {
    const gc = groundClasses, d = tdata.detail.bounds;
    let cls = 1;
    if (gc) {
      const i = Math.floor((x - d[0]) / 10), j = Math.floor((d[3] - y) / 10);
      if (i >= 0 && j >= 0 && i < gc.w && j < gc.h) cls = (groundPaintNow ? groundPaintNow.classAt(x, y) : gc.classes[j * gc.w + i]) & 15;
    }
    let dust = SOIL_DUST[cls], wet = Math.max(SOIL_WET[cls], shared.uWet.value);
    if (groundPaintNow?.look?.at(x, y, soilLook)) {
      wet = Math.max(wet, soilLook[0]);
      dust = Math.min(1, dust + soilLook[2] * 0.6) * (1 - 0.4 * soilLook[1]);
    }
    // (no dust off sand as high as the last waves came, nor through the wash: uSwP -100 without them, Quality.shoreSand)
    // (and all of it as wet as the next: the 10 m classes have it dry in one cell and water in the next, and a track along the
    // water's edge changed colour at each; under MUD_WET, for it is sand: src/game/tyres.ts)
    if (winU.uSwP.value > -50 && terrain.heightAt(x, y) < winU.uSwP.value * 0.06 + 0.7) { dust = -1; wet = Math.max(0.34, shared.uWet.value); }
    out[0] = dust; out[1] = wet;
  };

  // ------------------------------------------------------------------ camera, UI
  const cam = new FreeCamera(camera, terrain, frame.ring);
  const picker = new Picker(renderer, scene, pickHide, pickOwn, heroMats?.faces ? { meshes: heroFaceMeshes, material: heroFaceDepth(true) } : null);
  const nav = new MouseNav(cam, canvas, picker, terrain);
  // the game (src/game, docs/game/plan.md; Quality.game, `?game=1`): with ?game=1 its worker starts once the city is
  // flyable; on a page with the editor it is there unstarted (no worker, nothing a frame: GameMode.update returns) until
  // the editor's Play starts it (`play` below). G stops and starts it
  const withEditor = __EDITOR__ && !harness && params.get('ui') !== '0';
  // a project opens in the editor, never in a view of the city that is neither it nor the game (Kobina, 2 Jan 2027). Not with ?game=1, which is the game;
  // a page driven by a script opens as it did, unless it asks (?edit=1): the checks press T themselves
  const opensEditing = withEditor && (params.has('edit') ? params.get('edit') === '1' : !q.game && !navigator.webdriver);
  /** the marks feet, hooves, paws and tyres leave, from the workers that move them to the shore's (Quality.shorePrints) */
  const touchers = q.shorePrints > 0 ? new Touchers(q.shorePrints, toucher) : null;
  throwPieces = (b, x, w) => game?.throwPieces(b, x, w) ?? false;
  let crewed: (() => Promise<BoatRuns | null>) | null = null;
  const craftLink = q.game || withEditor ? new CraftLink({ runs: async () => (await crewed?.()) ?? null, assets: () => placedAssets, ground: (x, y) => terrain.heightAt(x, y),
    holed: () => new Set(worldEdits.data.hullHoles?.map((h) => h.boat)) }) : null;
  // (the fishing rod: its models are fetched when it is first taken out)
  const angling = (q.game || withEditor) && q.angling > 0 ? new Angling({ scene, renderer, camera, shared, template: async (id) => (await assets()).template(id), pictures: q.fish > 0 ? q.fishPictures : 0, caust: () => terrainR?.u.uCaust ?? null,
    level: (x, z) => { const i = gpuSea?.inland?.scene.levelAt(x, z) ?? NaN; return Number.isFinite(i) ? i : gpuSea?.on ? gpuSea.ocean.levelAt(x, z) : plainFresh && Number.isFinite(plainFresh.level) ? plainFresh.level : shore?.level(null, x, z) ?? 0; }, plain: () => (gpuSea || ocean ? null : sea.renderOrder + 0.5) }) : null;
  const game = q.game || withEditor ? new GameMode({ scene, camera, canvas, pool, frame, manifest, dev: params.get('phys') === 'drop', free: [cam, nav],
    // (photo mode, in every pixel the preset has; not aboard a jet, which has a camera of its own)
    photo: () => (q.photoReach > 0 && !api.jets?.aboard ? { canvas, camera, cam, nav, reach: q.photoReach, name: document.title, free: (on) => { game!.apart = on; }, sharp: (on) => hold.pin(on ? 9 : 0) } : null),
    onFree: () => cam.set({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: camera.rotation.y, pitch: camera.rotation.x }),
    life: () => life, traffic: q.gameTraffic > 0, rage: q.gameRage > 0, mocap: q.gameMoves > 0, tyres: { marks: q.tyreMarks, smoke: q.tyreSmoke, grass: q.grassBlades > 0, terrain: terrain.k }, shards: q.gameShards, blood: q.gameBlood,
    // (what burns, blows up and smokes: lit as the city is, into the picture before its grade: src/game/blaze.ts)
    fire: q.gameFire > 0 ? { caps: FIRES[q.gameFire]!, air: { renderer, sun: () => lighting?.sun ?? sky.sun, hemi: () => sky.hemi, fog: () => sky.fog.color, haze: shared.uHaze, composer: lighting?.post.composer ?? null, lights: (r) => localLights?.moving(r),
      lamp: (at) => Math.min(2, (localLights?.luxAt(at, upWay, true)[0] ?? 0) / 40) } } : undefined,
    shadows: q.gameShadows, player: q.playerModel, sweat: q.heroSweat, cloth: q.heroCloth, tiring: true, night: () => sky.night, layer: lighting ? 2 : 0,
    // (knocked loose, a piece is drawn with its own renderer's model: on High the kit's lamps, signal poles and signs)
    // (a utility pole of the power lines' looks, the city's or a line's: its own model, src/render/powerLines.ts)
    debris: (t, v, cap) => t === TREE ? veg?.debris(v, cap) ?? null
      : t === DEBRIS ? (v >= PIECE_VARIANT ? fracturePieces.object : rubbleDebris(v, cap))
      : (t === PROP.utilityPole || t === PROP.utilityPoleLamp) && (v & 2) && powerLines ? powerLines.debrisMesh(t, v, cap)
      : t === PROP.trafficLight ? (signalPoles ? signalPoles.debrisMesh(v, cap) : props.debrisMesh(t, v < 3 ? 1 : 0, cap))
      : streetLights && t <= PROP.streetlightSolar ? streetLights.debrisMesh(t, v, cap)
      : t === STAND ? trade?.debrisMesh(v, cap) ?? null
      : t === PROP.busShelter && shelters ? shelters.debrisMesh(v, cap)
      // (a billboard on two legs or an advert stand of the editor's: the very stand that stood there, src/render/ads)
      : (t === PROP.billboardMedium || t === AD_STAND) && adStands ? adStands.debrisMesh(cap)
      : (roadSigns && ((t >= PROP.stopSign && t <= PROP.busStopPole) || t === ROADSIGN) ? roadSigns.debrisMesh(t, v, cap) : null) ?? props.debrisMesh(t, v, cap),
    rain: () => weather?.state.rain ?? 0, signals: () => signals, ground: (x, y) => terrain.drawnAt(x, y), signs: () => roadSigns, ads: () => adStands, masts: () => masts, grid: () => powerLines?.grid ?? null, trade: () => trade,
    // (the workshops, solid; E at a pump and in a workshop's bay: src/services)
    services: () => services,
    // (the railway's stations, solid: declared further down, made after the game is asked for)
    rail: () => homeStill ?? still ?? api.rail?.stations ?? null, trains: () => carries ?? api.rail ?? null,
    // (the mall's shut shops, solid; F at its doors, lift and tills: src/mall/play.ts)
    mall: () => homeDoors ?? cityMall, mallPlay: q.mall > 0 || q.station > 0 || q.jets[0] > 0 ? { presses: (b) => { if (b & BTN.use && api.jets?.use()) b &= ~BTN.use; const left = mallPlay?.presses(b) ?? b; return api.railPlay?.presses(left) ?? left; }, hands: (h, p) => mallPlay?.hands(h, p) ?? false, roofed: () => mallPlay?.roofed ?? false } : undefined,
    // (what the soft ground under a tyre is, and the sun's way: the tracks pressed in, dust or mud: src/game/tyres.ts)
    soil: (x, y, out) => soilAt(x, y, out),
    sun: () => sunWay.copy((lighting?.sun ?? sky.sun).position).normalize(),      // (as the water features take it)
    // (the power lines' poles stand in its collision: struck, they lean over or come down, src/render/powerLines.ts)
    powerPoles: () => powerLines,
    craft: craftLink ?? undefined,
    angling: angling ?? undefined,
    // (what the player holds: its models are fetched when something is first taken out)
    held: (q.game || withEditor) && q.heldMarks > 0 ? new Held({ scene, renderer, camera, shared, marks: q.heldMarks }) : undefined,
    // (the walls are drawn, so a crash's real pieces fly off them: src/destruct/pieces.ts)
    fracture: q.m5,
    // (a tree struck shakes; one knocked down leaves its place: src/render/vegetation.ts)
    shake: (x, z, dx, dz, s) => veg?.shake(x, z, dx, dz, s),
    broke: (t, x, z) => { if (t === TREE) veg?.gone(x, z); },
    // (a rail bent, a jersey unit or a wall cracked, broken off or broken through: the workers get the damage and the
    // walls about it are made again, src/game/barriers.ts)
    barriers: (x, y, r) => {
      pool.setBarriers({ type: 'barriers', bends: barrierDamage.bends, damage: barrierDamage.damage, want: barrierDamage.want });
      streaming.refresh(['walls'], x - r, y - r, x + r, y + r);
    } }) : null;
  if (touchers) game?.touch((post) => touchers.add('game', post));
  // (the water as it is drawn, told to the physics after each frame it is near: src/game/seaFeed.ts)
  game?.setWater(new SeaFeed({ coast: tdata.coast, root: DATA_ROOT, sea: () => gpuSea, shore: () => shore, edits: () => worldEdits.data }));
  // the beach (src/render/shore/beach.ts): its patches, wrack lines, tracks and what is left in the sand by whoever walks
  // there; whether any sand is near
  const sandNear = beachFirst && terrainR ? new SandNear(tdata.coast, (x, y) => { const gc = groundClasses, d = tdata.detail.bounds; if (groundPaintNow) return groundPaintNow.classAt(x, y); if (!gc) return 1; const i = Math.floor((x - d[0]) / 10), j = Math.floor((d[3] - y) / 10); return i >= 0 && j >= 0 && i < gc.w && j < gc.h ? gc.classes[j * gc.w + i] : 1; }) : null;
  const beach: Beach | null = beachFirst && sandNear && terrainR ? new Beach({ q, renderer, scene, shared, terrain: terrainR, near: sandNear, map: () => beachClasses!.then(paintGround).then(() => sandMap), height: (x, y) => terrain.drawnAt(x, y),
    heights: (xy) => (standGround ??= new MeshGround(terrain)).heights(xy), sun: () => (lighting?.sun ?? sky.sun).position,
    sea: (on) => (shore ? shore.block(gpuSea, on, camera.position.x, camera.position.z) : gpuSea?.ocean.block(on) ?? null), water: () => gpuSea?.ocean ?? null, level: (x, z) => shore?.level(gpuSea, x, z) ?? 0,
    rain: () => weather?.state.rain ?? 0, splash: { view: camera, composer: lighting?.post.composer ?? null, light: () => ({ sun: lighting?.sun ?? sky.sun, hemi: sky.hemi }), fog: () => sky.fog.color } }, beachFirst) : null;
  // the player, or their car's two axles, told to the sea's pass, so that feet and wheels are drawn under the water over them
  // (src/render/shore/waders.ts; High and Ultra: the plain sheet has a depth of its own). Only with sand near, when the beach has asked for
  // the same block of the sea; nobody by the water, nothing copied. Who swims is told of wherever they are
  let waders: Waders | null = null, bySand = false;
  const waderAt = new Float32Array(3), othersAt = new Float32Array(8);
  let waderSea: GpuSea | null = null;
  const bedAt = (x: number, z: number): number => terrain.drawnAt(x, -z), seaAt = (x: number, z: number): number => shore?.level(waderSea, x, z) ?? 0;
  const wade = (sea: GpuSea): void => {
    const is = game ? game.where(waderAt) : 0, how = bySand || is === 3 || (is === 2 && terrain.drawnAt(waderAt[0], -waderAt[1]) < 0) ? is : 0;
    const others = game ? game.low(othersAt) : 0;
    if (!shore || (!how && !others && !waders)) return;
    waderSea = sea;
    const b = how && bySand ? shore.block(sea, true, camera.position.x, camera.position.z) : null, w = (waders ??= new Waders());
    if (w.begin(b, how >= 2 || others > 0)) {
      const [x, z, turn] = waderAt, add = (x_: number, z_: number, round: number): void => w.add(x_, terrain.drawnAt(x_, -z_), z_, shore!.level(sea, x_, z_), round);
      if (how === 3) w.swims(x, z, turn, bedAt, seaAt);
      else if (how === 2) w.drives(x, z, turn, bedAt, seaAt); else if (how) add(x, z, 0.9);
      for (let k = 0; k < others; k++) add(othersAt[k * 2], othersAt[k * 2 + 1], 1.3);
    }
    w.end(b, sea.pass.waders);
  };
  // a crash's pieces' and rubble's programs (and their shadows') made while the city loads, not on the first crash
  // (src/render/warm.ts): a batch of one piece and one instance of each rubble kind, of no size, for the first second or
  // two; nothing once warm
  let warmFracture = q.m5 && game ? warmPrograms(scene, [fracturePieces.warmObject(lighting ? 2 : 0), ...rubbleWarm(lighting ? 2 : 0)], true) : null;
  /** a new game: the hero at home, in his room (src/home/city.ts `wakes`). The view goes there first, so that the ground about the house is what comes in; the picture is dark until
   *  he stands on his floor. Played from here, from a saved game or from a place, the game begins there instead (src/game/kit) */
  const beginAtHome = (): void => {
    const g = game; if (!g) return;
    const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#000;z-index:3;pointer-events:none;transition:opacity .5s'; document.body.append(veil);
    const until = performance.now() + 30000, o = new Float32Array(4), lift = (): void => { veil.style.opacity = '0'; setTimeout(() => veil.remove(), 600); };
    const look = (w: { x: number; y: number; z: number; heading: number }): void => { cam.set({ x: w.x, y: w.y + 1.6, z: w.z, yaw: -w.heading, pitch: 0 }); streamT = 1; };
    void homeIn.then(async (h) => {
      look(h.wakes()); g.start(); await h.ready(); const w = h.wakes(); g.kit.place(w);
      const watch = (): void => { if (!g.running || performance.now() > until || (g.where(o) === 1 && Math.hypot(o[0] - w.x, o[1] - w.z) < 4 && Math.abs(o[3] - w.y) < 1)) lift(); else setTimeout(watch, 50); }; setTimeout(watch, 700);
    }).catch((e: unknown) => { console.error('the game could not begin at the house', e); if (!g.running) g.start(); lift(); });
  };
  /** play (the editor's Play, G): a new game begins at the hero's house, its camera with the mouse looking round; already running, back to the player */
  const play = (): void => {
    if (!game) return;
    if (!game.running) beginAtHome();
    game.setView('game');
    game.input.lock();
  };
  const bmView = (b: Bookmark, v: 'overview' | 'low'): View => cam.viewOf(b.x, b.y, b.heading, b.views[v].agl, b.views[v].back);
  const startBm = bookmarks.find((b) => b.id === (params.get('bm') ?? '')) ?? null;
  const hash = location.hash.match(/^#@(-?[\d.]+),(-?[\d.]+)(?:,([\d.]+))?(?:,(-?[\d.]+))?(?:,(-?[\d.]+))?/);
  // (a page reloaded while editing starts where the editor's view was: src/core/resume.ts)
  const resumed = __EDITOR__ ? readResume() : null;
  // (opened anew: where the editor was last left, or at the hero's house the first time)
  const left = opensEditing ? readLeft() : null;
  if (resumed) cam.set(resumed.pose);
  else if (startBm) cam.set(bmView(startBm, (params.get('view') as 'overview' | 'low') ?? 'overview'));
  else if (hash) {
    const { x, y } = frame.toLocal(+hash[1], +hash[2]);
    cam.set({ x, y: terrain.heightAt(x, y) + (hash[3] ? +hash[3] : 150), z: -y, yaw: hash[4] ? (-(+hash[4]) * Math.PI) / 180 : 0,
      pitch: hash[5] ? ((+hash[5]) * Math.PI) / 180 : -0.25 });
  } else if (left) cam.set(left);
  else if (opensEditing && q.heroHouse) cam.set(cam.viewOf(HOME[0], HOME[1], 325, 24, 36));
  else {
    const mk = bookmarks.find((b) => b.id === 'makola');
    cam.set(mk ? cam.viewOf(mk.x, mk.y, 15, 420, 1500) : { x: 0, y: 400, z: 0, yaw: 0, pitch: -0.3 });
  }
  cam.bindTouch($('touch'));
  const labels = new Labels($('labels'), places, terrain);
  labelsRef = labels;
  // the minimap (src/ui/minimap.ts; Quality.minimap): its canvas now, so the editor takes it into its view with the
  // others; its worker and data once the city is flyable. A frame it costs a few numbers into shared memory
  // (the harness has neither, unless it is asked for them: `hud=1`, to look at them)
  const hud = params.get('ui') !== '0' && (!harness || params.get('hud') === '1');
  const minimap = hud
    ? Minimap.create(q, { dataRoot: DATA_ROOT, ground: manifest.files.ground, overview: manifest.files.overview }, params) : null;
  // the meter of what the player drives, and the vehicle's own screens from its driver's eyes (src/ui/instruments.ts; Quality.instruments)
  const instruments = hud ? new Instruments(q, minimap, (m) => life?.kit?.veh?.names[m] ?? null) : null;
  // the radio of what the player drives, and the street's as they pass (src/sound/radio; Quality.radioPassing)
  let services: { places: ServicePlaces; yard: ServicesDraw | null; play: ServicesPlay | null; readonly version: number; solid(x0: number, y0: number, x1: number, y1: number): Float32Array } | null = null;
  /** the pumps and workshops' own frame, and the view a workshop has of its bay: between the player's camera and what the game lays out in the view */
  const atWorkshop = (dt: number): void => { services?.play?.frame(dt); services?.play?.camera(camera, dt); };
  const radio = game ? new Radio({ camera, passing: q.radioPassing, kit: game.kit }) : null;
  // the waypoint (src/ui/waypoint.ts): the minimap finds and draws the road route to it, follows the player along it and
  // says when they arrive; K marks the point aimed at (the mouse's, the screen's centre while the game holds the
  // pointer), M opens the full-screen map
  if (minimap) {
    waypoint.subscribe((w, why) => { if (why !== 'route') minimap.route(w); });
    minimap.onRoute = (r) => waypoint.routed(r);
    minimap.onArrive = () => waypoint.clear('arrived');
    // (straight to a place picked on the full-screen map: the player, with the vehicle they drive, out of a train or a jet; the view itself while nobody plays. Not more than
    // 15 s of it: the map shuts and the place comes in round them)
    minimap.onCover = (on) => game?.kit.cover(on ? 'still' : null);
    minimap.onGo = async (x, y, named) => {
      const late = (ms: number): Promise<null> => new Promise((ok) => setTimeout(() => ok(null), ms));
      if (rail?.hands) rail.leave();
      if (rail && rail.aboard >= 0) { rail.outside.to(0); rail.aboard = -1; }
      if (game?.running) {
        game.kit.cover('going'); api.jets?.quit(); game.trainsNow(); const d = camera.getWorldDirection(new THREE.Vector3());
        // (to its front door, where the place has one)
        const door = named ? (await import('./services/map')).doorOf(x, y) : undefined, at = door ? { x: door[0], z: -door[1], heading: door[2] } : { x, z: -y, heading: Math.atan2(d.x, -d.z) };
        const by = await Promise.race([game.kit.trip(at, named && !door), late(15000).then(() => 'late')]);
        if (by === null) game.hud('There is nowhere to stand out there', 4);
      } else { cam.cancelFlight(); cam.set(cam.viewOf(x, y, (-cam.yaw * 180) / Math.PI, named ? 70 : 120, named ? 180 : 320)); }
      // (and the buildings round there, for as long as a breath)
      const t0 = performance.now(); await late(400); while (!streaming.idle(['buildings']) && performance.now() - t0 < 4000) await late(100);
    };
  }
  const aim = { x: -1, y: -1 }, aimRay = new THREE.Raycaster(), aimNdc = new THREE.Vector2();
  canvas.addEventListener('pointermove', (e) => { aim.x = e.clientX; aim.y = e.clientY; }, { passive: true });
  const markWaypoint = (): void => {
    const r = canvas.getBoundingClientRect(), centre = document.pointerLockElement === canvas || aim.x < 0;
    aimNdc.set(centre ? 0 : ((aim.x - r.left) / r.width) * 2 - 1, centre ? 0 : -((aim.y - r.top) / r.height) * 2 + 1);
    aimRay.setFromCamera(aimNdc, camera);
    // the ground (or the sea) along the ray, as the editor's brushes find it: steps of 2% of the way, then halved; no
    // draw and no read-back (the picker's cost 17 ms), buildings passed through (a waypoint wants the ground)
    const { origin: o, direction: d } = aimRay.ray;
    const below = (k: number) => o.y + d.y * k <= Math.max(terrain.heightAt(o.x + d.x * k, -(o.z + d.z * k)), 0);
    let s = d.y < 0 && o.y > 700 ? (o.y - 700) / -d.y : 0, at = -1;
    for (let i = 0; i < 600 && s < 40000 && at < 0 && !below(0); i++) {
      const next = s + Math.max(1, s * 0.02);
      if (below(next)) {
        let a = s, b = next;
        for (let k = 0; k < 20 && b - a > 0.05; k++) { const m = (a + b) / 2; if (below(m)) b = m; else a = m; }
        at = b;
      }
      s = next;
    }
    // (at the sky, or at the waypoint: cleared)
    const w = waypoint.get(), x = o.x + d.x * at, y = -(o.z + d.z * at);
    if (at < 0 || (w && Math.hypot(w.x - x, w.y - y) < 25)) waypoint.clear();
    else waypoint.set(x, y);
  };
  // text placed in the editor (Clay's Text): labels of their own in the same pool, no draw
  labels.setTexts(worldEdits.data.texts ?? []);
  // the lights placed in the editor (the editor feeds its changes the same way: src/editor/modules/lights.tsx)
  gameLights.load();
  // labels: one switch (L, or the Debug drop-up) and the kinds shown; remembered per browser ('accra.labels' held the
  // old all / here / off mode: anything but 'off' reads as on)
  const setLabels = (on: boolean, kinds = labels.kinds) => {
    labels.on = on;
    labels.kinds = kinds;
    try { localStorage.setItem('accra.labels', on ? 'on' : 'off'); localStorage.setItem('accra.labelKinds', String(kinds)); } catch { /* private mode */ }
  };
  {
    let on: string | null = null, kinds: string | null = null;
    try { on = localStorage.getItem('accra.labels'); kinds = localStorage.getItem('accra.labelKinds'); } catch { /* private mode */ }
    labels.on = on !== 'off';
    labels.kinds = kinds !== null && Number.isFinite(+kinds) ? +kinds & ALL_LABEL_KINDS : ALL_LABEL_KINDS;
  }
  const setNight = (on: boolean) => { sky.set(on); lighting?.setNight(on); };
  // quality preset: the presets size workers, textures and streaming at start, so a switch reloads the app at the new
  // preset where the camera is now (#@lat,lon,agl,heading,pitch), keeping night and the other URL settings
  const reloadHere = (set: (u: URL) => void) => {
    const p = camera.position, ll = frame.toLatLon(p.x, -p.z);
    const u = new URL(location.href);
    set(u);
    u.searchParams.delete('bm');
    u.searchParams.delete('view');
    if (sky.night) u.searchParams.set('night', '1'); else u.searchParams.delete('night');
    const agl = Math.max(1, p.y - terrain.heightAt(p.x, -p.z));
    u.hash = `@${ll.lat.toFixed(6)},${ll.lon.toFixed(6)},${agl.toFixed(1)},${((-cam.yaw * 180) / Math.PI).toFixed(1)},${((cam.pitch * 180) / Math.PI).toFixed(1)}`;
    loadAgain(u);
  };
  // named areas (the editor's area tool) feed the labels and the where line here, and the editor's search itself
  const userAreas = (areas: AreaEdit[]) => labels.setUserAreas(areas);
  editsLoaded.then(() => userAreas(cityEdits.data.areas));
  // road surfaces set by hand: shown as ribbons until the next data run bakes them (the road index loads only when
  // there are any, or when the toolbox's surface tool opens)
  const wayIndex = new WayIndex();
  const surfacePatches = new SurfacePatches(scene, roadMat, wayIndex, terrain);
  editsLoaded.then(async () => {
    if (!cityEdits.data.surfaces.length) return;
    // ways-baked.json lists the hand-set surfaces already in the packs: nothing to load when every edit is among them
    const baked = await fetchJson<{ baked: [number, string][] }>('ways-baked.json').then((d) => new Map(d.baked)).catch(() => new Map<number, string>());
    if (cityEdits.data.surfaces.every((e) => baked.get(e.way) === e.surface)) return;
    await wayIndex.load();
    surfacePatches.refresh(cityEdits.data.surfaces);
  }).catch((e: unknown) => console.warn('ways', e));
  const frames = new FrameStats();
  const gpuTimer = new GpuTimer(gl);
  const perf = new PerfOverlay(document.body, frames, gpuTimer, params.has('perf') && !harness);
  // the editor's status bar in play (src/editor/editor.css): hidden unless U shows it (Kobina, 25 Oct 2026). Shown from the start on a page
  // driven by a script (navigator.webdriver): the editor's checks click the bar in play. (The panel at the top left, where you are, the height
  // and the buildings loaded, is gone: Kobina, 2 Jan 2027. Where you are is the status bar's pin, the numbers are the perf panel's, ` or P)
  let barInPlay = navigator.webdriver;
  const setBar = (on: boolean): void => { barInPlay = on; document.body.classList.toggle('overlays', on); };
  setBar(barInPlay);
  defineKeys([
    { id: 'map', label: 'Map', group: 'Anywhere', where: 'all', keys: ['KeyM'] }, { id: 'waypoint', label: 'Mark a place to go to', group: 'Anywhere', where: 'all', keys: ['KeyK'] },
    { id: 'radio.next', label: 'Next station (with Shift: louder)', group: 'Driving', where: 'drive', keys: ['Period'] }, { id: 'radio.back', label: 'Station before (with Shift: softer)', group: 'Driving', where: 'drive', keys: ['Comma'] },
    { id: 'radio.off', label: 'Radio on or off', group: 'Driving', where: 'drive', keys: ['Slash'] },
  ]);
  cam.onKey = (code, shift, again) => {
    // (in a vehicle: the station before, the next one, off or on; with Shift softer and louder, for as long as it is held)
    const next = isKey(code, 'radio.next');
    if (radio && game?.running && (next || isKey(code, 'radio.back') || isKey(code, 'radio.off'))) {
      if (isKey(code, 'radio.off')) { if (!again) radio.toggle(); } else if (shift) radio.volume(next ? 0.05 : -0.05); else if (!again) radio.tune(next ? 1 : -1);
      return;
    }
    // (while the editor is open P and L are its brushes, Clay's keys: ` still shows the perf, the Debug drop-up the labels)
    const editor = api.editor?.open === true;
    // (the waypoint where the view is aimed; the full-screen map: src/ui/waypoint.ts, src/ui/bigMap.ts)
    if (isKey(code, 'waypoint') && !editor) markWaypoint();
    if (isKey(code, 'map') && !editor) minimap?.big?.toggle();
    // (the rest is the page's own and not the player's to change: one they gave to something in the game is the game's)
    if (game?.running && taken(code)) return;
    if (code === 'KeyN') setNight(!sky.night);
    if (code === 'Backquote' || (code === 'KeyP' && !editor)) perf.toggle();
    if (code === 'KeyL' && !editor) setLabels(!labels.on);
    // (the drivers at the wheel of the near vehicles, Quality.lifeDriver: src/npc/driver.ts)
    if (code === 'KeyV' && !editor) life?.setDrivers(!life.drivers);
    if (code === 'KeyT') void api.editor?.setOpen(!api.editor.open);
    if (code === 'KeyG' && game && !editor) { if (game.running) game.stop(); else play(); }
    // (the status bar in play)
    if (code === 'KeyU') setBar(!barInPlay);
  };
  if (params.get('night') === '1') setNight(true);
  // the time of day, for whoever changes it (src/render/dayTime.ts)
  ownDay({
    sun: () => (lighting?.sun ?? sky.sun).position, night: () => sky.night, setNight,
    setSun: (az, el) => {
      if (lighting) { lighting.setSunAngles(az, el); return; }
      const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
      sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
    },
  });

  // ------------------------------------------------------------------ harness API
  let benchRun: { flight: BenchFlight; resolve: (r: BenchResult) => void; warm: boolean } | null = null;
  let gpuMemMax = 0;
  let readyResolve!: () => void;
  const ready = new Promise<void>((r) => (readyResolve = r));
  let signSights: ((rail: import('./rail/book').SavedRail | undefined) => void) | null = null;
  // what follows once the city is flyable: how much of it is still to come (the loading screen waits for it where first draws are slow)
  let lateAll = 0, lateLeft = 0;
  const later = <T>(what: string, p: Promise<T>): Promise<T> => {
    lateAll++; lateLeft++;
    const done = (): void => { lateLeft--; timings[`late ${what}`] = Math.round(performance.now()); };
    p.then(done, done);
    return p;
  };
  // (?game=1: where the address says to look, if it says; else at home)
  if (game && q.game) void ready.then(() => { if (hash || startBm || resumed || harness) game.start(); else beginAtHome(); });
  if (minimap) void ready.then(() => minimap.start());
  // the train stations, the airport and the mall on the maps, as the editor left the railway (src/services/sights.ts)
  if (minimap) void Promise.all([import('./services/map'), import('./services/sights'), worldLoaded]).then(([m, s]) => { signSights = (rail) => m.sightsIn(s.sightsOf(rail)); signSights(worldEdits.data.rail); });
  // where vehicles are filled, mended, washed and resprayed (src/services; Quality.services): the pumps of the city's fuel stations, and twenty workshops
  if (game || q.services > 0) void later('services', Promise.all([ready, worldLoaded]).then(() => Promise.all([import('./services/places'), import('./services/play'), import('./services/draw')]))).then(async ([P, Y, D]) => {
    const places = await P.ServicePlaces.load(worldEdits.data.fuel ?? {}), g = game;
    const yard = q.services > 0 ? new D.ServicesDraw({ renderer, shared, places, range: q.services, kitTex: q.kitTex, ground: (x, y) => terrain.drawnAt(x, y), lights: localLights }) : null;
    if (yard) scene.add(yard.group, yard.slab);
    const play = g && new Y.ServicesPlay(places, yard, {
      snap: () => (g.running ? g.snapshot : null), ask: (m) => g.service(m.slot, m.what, m.value, m.value2),
      model: (i) => { const v = life?.kit?.veh; return v?.names[i] ? { name: v.names[i], len: v.half[i] * 2, wid: v.halfW[i] * 2 } : null; },
      play: () => { /* (no recordings of a pump, a spray gun or a compressor yet: docs/research/car-radio/candidates.md) */ }, tell: (t, s) => g.hud(t, s),
      trying: (t) => g.tryOn(t), hold: (on) => g.lend(on), dom: renderer.domElement.parentElement ?? document.body,
    });
    services = { places, yard, play, get version() { return places.version; }, solid: (x0, y0, x1, y1) => places.solid(x0, y0, x1, y1) };
  }).catch((e) => console.error('services', e));
  // (the street lights', signals' and shelters' textures, the kit's, once the city is flyable: src/render/streetLights.ts)
  if (streetLights || shelters || gates || shopGates || forecourts) void later('kit', ready.then(() => kitTextures(renderer, q.kitTex)));
  if (forecourts) void later('forecourts', ready.then(() => forecourts.load())).catch((e) => console.warn('forecourts', e));
  if (roofTanks) void later('roof tanks', ready.then(() => roofTanks.load(renderer))).catch((e) => console.warn('roof tanks', e));
  if (aerials) void later('aerials', ready.then(() => aerials.load(renderer))).catch((e) => console.warn('aerials', e));
  if (acUnits) void later('ac units', ready.then(() => acUnits.load(renderer))).catch((e) => console.warn('ac units', e));
  if (wasteBins) void later('waste bins', ready.then(() => wasteBins.load(renderer))).catch((e) => console.warn('waste bins', e));
  // (the city's own as the editor left them: taken out, moved, painted, switched)
  if (wasteBins) void worldLoaded.then(() => { if (worldEdits.data.bins) wasteBins.setEdits(worldEdits.data.bins); });
  // (what the shops sell: their pictures once the city is flyable, the shelves' mean colours until then)
  if (shopLight.on) void ready.then(() => loadShopStock(renderer, shopLight.u, `${import.meta.env.BASE_URL}textures/`)).then((b) => memory.add('shops', b)).catch((e) => console.warn('shop goods', e));
  if (trade) {
    void later('trade', ready.then(() => trade.load(renderer))).catch((e) => console.warn('selling points', e));
    // (the city's own, where the pipeline stands them: pipeline/accra_pipeline/trade.py; and as the editor left them)
    void ready.then(() => fetch(`${DATA_ROOT}stands.bin`)).then((r) => { if (!r.ok) throw new Error(`stands.bin: HTTP ${r.status}`); return r.arrayBuffer(); })
      .then((b) => trade.setCityFile(new Uint8Array(b))).catch((e) => console.warn('selling points', e));
    void Promise.all([worldLoaded, trade.cityIn]).then(() => { if (worldEdits.data.stands) trade.setEdits(standEdits(worldEdits.data.stands, trade, (x, y) => terrain.drawnAt(x, y))); });
  }
  if (adStands) void later('ad stands', ready.then(() => adStands.load(renderer))).catch((e) => console.warn('ad stands', e));
  if (masts) void later('masts', ready.then(() => masts.load(renderer))).catch((e) => console.warn('telecom masts', e));
  // (the bus shelters' posters, with the stands: src/render/ads/stands.ts shelterAds, tools/ads/shelters.py)
  if (adStands && shelters) void ready.then(() => adStands.shelterAds(renderer)).then((t) => shelters.setAds(t, SHELTER_CAMPAIGNS)).catch((e) => console.warn('shelter ads', e));
  // road textures load after the city is flyable: from the air the flat colours read the same
  let roadTexInfo = 'pending';
  const roadTextures = later('road textures', ready.then(async () => {
    if (q.roadTex === 'none') return (roadTexInfo = 'off');
    const t0 = performance.now();
    try {
      const r = await loadRoadTextures(renderer, roadUniforms, q.roadTex === 'uastc' ? 'uastc' : 'etc1s', q.texAniso, q.stone > 0);
      memory.add('roadTextures', r.gpuBytes);
      timings.roadTextures = Math.round(performance.now() - t0);
      // (the concrete library after the roads' own: from the air the mean colours read the same)
      if (concMat) void concTextures(renderer);
      return (roadTexInfo = `${q.roadTex} ${(r.bytes / 1048576).toFixed(1)} MB, gpu ${(r.gpuBytes / 1048576).toFixed(1)} MB, format ${r.format}`);
    } catch (e) {
      console.error('road textures', e);
      return (roadTexInfo = 'failed');
    }
  }));
  // the roads' crack networks, grown once in a worker of their own after the road textures are in (src/render/crackNet.ts):
  // till then the cracked places show no network
  if (q.crackNet > 0) {
    void roadTextures.then(() => startCrackNet(renderer, roadUniforms, q)).then((r) => {
      timings.crackNet = Math.round(r.ms); timings.crackNetSlice = Math.round(r.slice);
    }).catch((e: unknown) => console.warn('crack networks', e));
  }
  // detailed names after the city is flyable and the road textures are up (pipeline names.py): labels, the where line
  // and Fly-to search
  // (Fly-to search reads the same file in its own worker: src/workers/search.worker.ts)
  roadTextures.then(() => fetchJson<NamesData>('names.json')).then((d) => labels.addNames(d)).catch((e: unknown) => console.warn('names', e));
  // after flyable: the night light, the roof-free ground colour, the ground classes and the ground textures for close range
  // (inland water's surface where gpuocean will not draw it: src/render/water/inlandSurface.ts)
  if (q.ocean < 2) void ready.then(addInlandSurface);
  ready.then(async () => {
    const t0 = performance.now();
    world.postMessage({ type: 'night' });
    world.postMessage({ type: 'ground' });
    const macroG = loadMacro([q.macroHalf ? mf.groundHalf : mf.ground]).then((r) => {
      memory.add('macro', r.gpuBytes);
      laterBytes += r.bytes;
      terrainR?.setMacro(null, null, r.textures[0]);
      laterParts.macro = true;
    });
    // the city colour the preset draws in place of the smaller first one (terrain, grass and sea share the uniform)
    const macroC = carpetLater && terrainR ? loadMacro([carpetDrawn]).then((r) => {
      const half = terrainR!.u.uMacC.value;
      memory.add('macro', r.gpuBytes);
      memory.remove('macro', carpetFirstBytes);
      laterBytes += r.bytes;
      terrainR!.setMacro(r.textures[0], null, null);
      half?.dispose();
    }) : null;
    const base = `${import.meta.env.BASE_URL}textures/`;
    const tex = loadKtx2(renderer, ['ground_albedo.ktx2', q.sandKinds > 0 && q.groundDetail > 0 ? 'ground_normal_sand.ktx2' : 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => base + f),
      { repeat: true, color: [true, false, false], aniso: q.texAniso }).then((r) => {
      memory.add('groundTextures', r.gpuBytes);
      laterBytes += r.bytes;
      terrainR?.setGroundTextures(r.textures[0], r.textures[1], r.textures[2]);
      // (and the roads' grass: planted medians, the drawn roads' verges and islands are the terrain's grass)
      setRoadGrass(roadUniforms, r.textures[0], r.textures[1]);
      laterParts.textures = true;
    });
    await Promise.allSettled([macroG, macroC, tex]);
    timings.groundLoad = Math.round(performance.now() - t0);
  }).catch((e: unknown) => console.error('ground', e));

  const api: AccraApi = {
    grassPatches: async (list) => { api.grass?.setPatches(patchesIn(list)); await layPatches(list); },
    ready, flyableMs: null, openMs: null, firstDraws, flyableBytes: null, gpu: gpuName, roadTextures, lighting, roadUniforms, minimap, waypoint,
    get water() { return ocean; },
    get gpuSea() { return gpuSea; },
    get seaNote() { return seaNote; },
    get seaSeen() { return seaSeen; },
    goto(id, view = 'overview') {
      const b = bookmarks.find((x) => x.id === id);
      if (!b) return false;
      cam.set(bmView(b, view));
      streamT = 1;
      return true;
    },
    viewParams(id, view = 'overview') {
      const b = bookmarks.find((x) => x.id === id);
      if (!b) return null;
      const v = bmView(b, view);
      const ll = frame.toLatLon(v.x, -v.z);
      return { lat: ll.lat, lon: ll.lon, agl: v.y - terrain.heightAt(v.x, -v.z), heading: (-v.yaw * 180) / Math.PI, pitch: (v.pitch * 180) / Math.PI };
    },
    idle(timeoutMs = 60000) {
      return new Promise<boolean>((resolve) => {
        const start = performance.now();
        let settled = 0;
        const tick = () => {
          groundDone ||= Object.values(laterParts).every(Boolean);
          const ok = terrainReady && macroReady && (!loaded || (groundDone && vegSettled)) && streaming.idle() && !cam.flying && (lighting?.skySettled ?? true) && !firstDraws.leftOut;
          settled = ok ? settled + 1 : 0;
          if (settled >= 30) resolve(true);
          else if (performance.now() - start > timeoutMs) resolve(false);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    },
    stats() {
      const s = streaming.stats(), f = frames.summary();
      return { ...s, fps: f.fps, low1: f.low1, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0,
        gpuMemMB: memory.total() / 1048576, memory: memory.byKind(), flyableMs: api.flyableMs, timings, preset: q.preset, gpu: gpuName,
        props: props.count, propDraws: props.drawCalls, roadTex: roadTexInfo, near: camera.near, nearTops: { grids: surfaceTops.count, kB: Math.round(surfaceTops.bytes / 1024), made: surfaceTops.made, workerMs: Math.round(surfaceTops.madeMs), maxMs: Math.round(surfaceTops.madeMax * 10) / 10 }, gpuMs: gpuTimer.last,
        cpuMs: { terrain: +terrainCpuMs.toFixed(3), render: +renderCpuMs.toFixed(3), frame: +frameCpuMs.toFixed(3), stream: +streamCpuMs.toFixed(3) },
        terrain: terrainR ? { mode: terrainR.modeName, nodes: terrainR.nodes, fine: terrainR.fineNodes, tris: terrainR.triangles, perLod: terrainR.drawn.slice() } : null,
        laterMB: +(laterBytes / 1048576).toFixed(2), light: lighting?.stats() ?? null, lights: localLights?.stats() ?? null,
        structures: { built: structures.built, tris: structures.tris }, life: life?.stats() ?? null, veg: veg?.stats() ?? null,
        grass: grass?.stats() ?? null, plan: plan.stats(), stores: copyStores.map((c) => ({ name: c.group.name, placed: c.placed, draws: c.draws, ...c.last })), occlusion: occlusion.on ? { ...occlusion.stats(), mainHidden: mainCull.count } : null, seen: drawn.stats(), viewCull: viewCull.on ? { version: viewCull.version, props: props.drawn } : null };
    },
    bench() {
      return new Promise<BenchResult>((resolve) => {
        const flight = new BenchFlight(terrain);
        flight.start(camera);
        cam.enabled = false;
        nav.enabled = false;
        benchRun = { flight, resolve, warm: true };
        streamT = 1;
        // pre-stream the start so the run measures streaming at speed, not the initial load
        api.idle(90000).then(() => { if (benchRun) { benchRun.warm = false; gpuMemMax = 0; } });
      });
    },
    genbench(files, runs = 5) {
      const pick = files ?? [...manifest.packs].sort((a, b) => b.buildings - a.buildings).slice(0, 8).map((p) => p.file);
      return new Promise((resolve) => {
        const w = new Worker(new URL('./workers/genbench.worker.ts', import.meta.url), { type: 'module', name: 'genbench' });
        w.onmessage = (e: MessageEvent) => { resolve({ packs: pick, ...(e.data as Record<string, unknown>) }); w.terminate(); };
        w.postMessage({ dataRoot: DATA_ROOT, files: pick, terrain: tdata, detail: frame.detail, chunk: frame.chunk, runs });
      });
    },
    setNight,
    lightsDebug: (o) => localLights?.debug(o),
    lightsBlock: () => localLights?.block ?? null,
    lights: gameLights.agent,
    home: () => heroHome, mall: () => cityMall, mallPlay: () => mallPlay, services: () => services, radio,
    frameHold: hold,
    look(x, y, agl, heading, pitch) {
      // (over the sea above its surface, not its bed: the camera may dive since 15 Oct 2026, and the water tools'
      // poses were set above the water; a negative height goes under it)
      const g = Math.max(terrain.heightAt(x, y), 0);
      cam.set({ x, y: g + agl, z: -y, yaw: (-heading * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 });
      streamT = 1;
    },
    pick(x, y) {
      const p = picker.pick(camera, x, y);
      return p ? { x: p.x, y: -p.z, h: p.y, ground: terrain.heightAt(p.x, -p.z) } : null;
    },
    setTerrain(o) {
      if (!terrainR) return;
      if (o.mode) terrainR.setMode(o.mode);
      if (o.exag !== undefined) terrainR.u.uExag.value = o.exag;
      if (o.curve !== undefined) curve.value = o.curve ? 1 / (2 * 6371000) : 0;
      if (o.relief !== undefined) terrainR.u.uRelief.value = o.relief;
      if (o.sat !== undefined) terrainR.u.uMacSat.value = o.sat;
      if (o.warm) terrainR.u.uMacWarm.value.set(...o.warm);
      if (o.env !== undefined) terrainR.material.envMapIntensity = o.env;
      if (o.haze !== undefined) shared.uHaze.value = o.haze;
      if (o.splat) terrainR.u.uSplat1.value = o.splat === 'nearest' ? 1 : 0;
      if (o.bg !== undefined) terrainR.u.uMacBG.value = o.bg;
      if (o.wire !== undefined) terrainR.material.wireframe = o.wire;
      if (o.terrainVisible !== undefined) terrainR.object.visible = o.terrainVisible;
      if (o.seaVisible !== undefined) { if (gpuSea) gpuSea.on = o.seaVisible; else (ocean?.mesh ?? sea).visible = o.seaVisible; }
      if (o.seaCull !== undefined) seaCull = o.seaCull;
      if (o.ocean !== undefined) {
        if (gpuSea) { gpuSea.on = o.ocean; sea.visible = !o.ocean; } else if (ocean) { ocean.mesh.visible = o.ocean; sea.visible = !o.ocean; }
      }
      if (o.gtex !== undefined) terrainR.u.uGTex.value = o.gtex;
      if (o.cls !== undefined) terrainR.u.uClsOn.value = o.cls;
      if (o.splatNear !== undefined) terrainR.u.uSplatNear.value = o.splatNear;
      if (o.splatFar !== undefined) setFadeSplat(o.splatFar);
      if (o.bedRelief !== undefined) terrainR.u.uBedRelief.value = o.bedRelief;
      if (o.water) terrainR.u.uWater.value.set(...o.water);
      if (o.carpet !== undefined) terrainR.u.uCarpetH.value = o.carpet;
      if (o.coast !== undefined) terrainR.u.uCoastR.value.w = o.coast && terrainR.u.uCoastR.value.z > 0 ? 1 : 0;
      if (o.layers) {
        const L = o.layers;
        scene.traverse((ob) => { for (const k in L) if (ob.name.startsWith(k)) ob.visible = L[k]; });
      }
      if (o.cracks !== undefined) {
        sky.mesh.visible = !o.cracks;
        if (gpuSea) gpuSea.on = !o.cracks; else (ocean?.mesh ?? sea).visible = !o.cracks;
        scene.background = o.cracks ? new THREE.Color(0xff00ff) : null;
        scene.traverse((ob) => { if (ob.name.startsWith('chunk_')) ob.visible = !o.cracks; });
      }
    },
  };
  api.roads = { structures, labels };
  if (game) api.game = game;
  window.__accra = api;
  // traffic signals (pipeline roads.py signal_sites): the controllers and their heads. Vehicles will read `signals`
  let signals: Signals | null = null, signalHeads: SignalHeads | null = null, signalPoles: SignalPoles | null = null;
  /** the city's traffic lights as the editor changed them (world.json `heads`: src/traffic/headEdits.ts) */
  let headEdits: HeadEdits | null = null;
  fetchJson<SignalData>('signals.json').then((d) => {
    signals = new Signals(d);
    headEdits = new HeadEdits(signals);
    api.traffic = { signals };
    if (q.signalRadius > 0) {
      // (its program is used from now, not when the first junction comes into range: src/render/warm.ts). High and
      // Ultra: the kit's poles and heads (src/traffic/signalPoles.ts); Low and Medium: the low-poly heads
      if (streetLights) signalPoles = new SignalPoles(scene, signals, (x, y) => terrain.drawnAt(x, y), q.signalRadius, q.streetPoles, streetLights.material, casting);
      else signalHeads = new SignalHeads(scene, signals, (x, y) => terrain.heightAt(x, y), q.signalRadius);
      city.arrived('signals');
    }
    placedPoles.setSignals(signals);
    // (the city's heads and junction boards as the editor left them: moved, turned or taken out)
    const sig = signals, he = headEdits;
    void worldLoaded.then(() => {
      he.apply(worldEdits.data.heads ?? {});
      roadSigns?.setGroup('junctions', junctionSigns(sig.sites, places, (x, y) => terrain.heightAt(x, y), worldEdits.data.boards, (x, y) => labelsRef?.roadAt(x, y, 30) ?? null));
    });
  }).catch(() => { /* data built before the signals: no lights */ });
  let worldIn = false;
  void worldLoaded.then(() => { worldIn = true; });
  // (where the roads have cracked and how, as the Ground row's Road cracks left them: uniforms, once)
  void worldLoaded.then(() => applyRoadCracks(roadUniforms, worldEdits.data.settings.ground));
  reground = () => {
    signalPoles?.reground();
    signalHeads?.reground();
    placedPoles.reground();
    roadSigns?.restand((x, y) => terrain.heightAt(x, y));
    if (worldIn && worldEdits.data.flags?.length) flags?.setGroup('placed', placedFlags(worldEdits.data.flags, (x, y) => terrain.heightAt(x, y)));
  };
  api.poles = { lights: streetLights, signals: () => signalPoles, placed: placedPoles, props };
  api.flags = flags;
  api.signs = roadSigns;
  api.shelters = shelters;
  api.gates = gates;
  api.wallSpikes = wallSpikes;
  api.shopGates = shopGates;
  api.roofTanks = roofTanks;
  api.carports = carports;
  api.acUnits = acUnits;
  api.wasteBins = wasteBins;
  api.trade = trade;
  api.adStands = adStands;
  api.masts = masts;
  api.aerials = aerials;
  api.yardPots = yardPots;
  api.yardShare = (on) => {
    pool.setYardShare(on);
    const d = frame.detail;
    streaming.refresh(['veg'], d[0], d[1], d[2], d[3]);
  };
  api.balconies = balconies;
  // (the fans' speed as a live value the graphs and the editor's Graphs tab set: src/game/params.ts, a uniform)
  if (acUnits) bindParam('acUnits.fanSpeed', () => acUnits.spin, (v) => { acUnits.spin = v; });
  (api as unknown as Record<string, unknown>).params = { get: getParam, set: setParam, values: paramValues };
  // (the graphs' "When the world loads": the world's values a graph sets, from the start: src/game/graphLoad.ts)
  runLoadGraphs();
  api.groundAt = (x, y) => terrain.heightAt(x, y);
  // (the ground laid flat under the roads, on the CPU and in the terrain's atlas: tools/roads/flatstats.mjs)
  (api as unknown as Record<string, unknown>).bed = { cpu: roadBed, atlas: bedAtlas, reground: () => reground?.(), terrainU: () => terrainR?.u };
  const fov0 = camera.fov;
  api.setFov = (deg) => { camera.fov = deg ?? fov0; camera.updateProjectionMatrix(); };
  // the street's and the game's engines, impacts and voices (src/sound/mixer.ts; Quality.engineVoices, engineReach,
  // sfxVoices): synthesised on the audio thread (wasm/accra-audio) from what the street-life and game workers write into
  // a shared block; nothing on the main thread a frame, and nothing made before the page is touched
  const mixer = q.engineVoices > 0 || q.sfxVoices > 0 ? new SoundMixer(q.engineVoices, q.engineReach, Math.max(1, q.sfxVoices), q.splashSounds) : null;
  if (mixer && game) mixer.attach(game, true);
  api.mixer = mixer ?? undefined;
  // street life (src/npc): vehicles, people, dogs and birds round the camera, simulated in a worker. Its models and
  // the lane graph load once the city is flyable and the road textures are up
  let life: StreetLife | null = null;
  if (q.traffic > 0 || q.people > 0 || q.birds > 0) {
    later('street life', roadTextures.then(() => worldLoaded).then(() => {
      // (how many: the preset's caps times the world edits' street-life changes, src/editor's Street life row)
      const ls = worldEdits.data.settings.life;
      // (the faces as the editor's face library left them: src/npc/faces.ts)
      loadFaces(worldEdits.data.settings.faces);
      loadHairLibrary(worldEdits.data.settings.hair);
      loadClothing(worldEdits.data.settings.clothing);
      loadCarEdits(worldEdits.data.settings.cars);
      // (the main character's clothes as the People window sized them: src/npc/heroRings.ts)
      setRingEdits(worldEdits.data.settings.hero);
      // (his skin weights where the People window's Rig mode painted them: src/npc/heroRig.ts)
      setHeroWeights(worldEdits.data.settings.rig);
      const lq = { ...q, traffic: Math.round(q.traffic * lifeDensity(ls, 'traffic')), people: Math.round(q.people * lifeDensity(ls, 'people')),
        birds: Math.round(q.birds * lifeDensity(ls, 'birds')) };
      const l = new StreetLife({ scene, renderer, camera, q: lq, shared, dataRoot: DATA_ROOT, terrain: tdata, bed: roadBed, bridges: q.bridgePaths ? worldEdits.data.bridges : undefined, rail: worldEdits.data.rail?.made ?? null, layer: lighting ? 2 : 0, game: !!game,
        sun: () => (lighting?.sun ?? sky.sun).position, sceneTarget: () => lighting?.post.composer.inputBuffer ?? null });
      pickHide.push(l.group);
      life = api.life = l;
      if (radio && q.radioPassing > 0) l.watch(streetRadios(radio, camera, q.radioPassing, () => l.kit?.veh?.role));
      if (touchers) l.touch((post) => touchers.add('street', post));
      lifeBed = (ci, cj, tile) => l.bed(ci, cj, tile);
      mixer?.attach(l, false);
      return l.start();
    })).catch((e: unknown) => console.error('street life', e));
  }
  // vegetation (src/render/vegetation.ts): its code, the models, the textures and the selector's wasm load once the city
  // is flyable; the layer starts streaming when they are in and every program is compiled
  let veg: Vegetation | null = null, vegSettled = !vegShell;
  if (vegShell) {
    later('trees', ready.then(() => import('./render/vegetation')).then(async (m) => {
      const dome = (sky.mesh.material as THREE.ShaderMaterial).uniforms;
      const season = params.get('season');
      const v = new m.Vegetation({ renderer, scene, camera, q, shared, sun: () => lighting?.sun ?? sky.sun, hemi: sky.hemi,
        top: dome.uTop as { value: THREE.Color }, horizon: dome.uHorizon as { value: THREE.Color }, env: () => scene.environmentIntensity,
        sceneTarget: () => lighting?.post.composer.inputBuffer ?? null, season: season === 'wet' ? 0 : season === 'dry' ? 1 : 0.4, layer: lighting ? 2 : 0, canopy });
      await v.load();
      if (!v.ready) return;
      // (the fallen leaves of the plants given them in the editor: their beds come with the chunks' plants)
      if (q.leaves > 0) {
        leaves = api.leaves = new (await import('./render/leaves')).FallenLeaves({ renderer, scene, q, shared, terrain, detail: frame.detail, layer: lighting ? 2 : 0,
          life: () => life, game: (out, cap) => game?.pressBoxes(out, cap) ?? 0 });
        pickHide.push(leaves.group);
      }
      vegShell.setHost(leaves ? leaves.wrap(v) : v);
      pickHide.push(...v.roots);
      veg = api.veg = v;
      city.arrived('trees');
      if (hedgeLeaves && v.leafKit) hedgeLeaves.setKit(v.leafKit);
      streamT = 1;
    })).catch((e: unknown) => console.error('vegetation', e)).finally(() => { vegSettled = true; });
  }
  // grass blades (src/render/grass.ts; Quality.grassBlades): their programs and their first field once the city is flyable
  let grass: GrassBlades | null = null;
  // (the withering of the grass in no patch, on the ground of every preset)
  void worldLoaded.catch(() => {}).then(() => { const w = worldEdits.data; setGrassDry(grassOf(w.grass), w.grassRoad?.rec ? grassOf(w.grassRoad.rec) : null); });
  if (q.grassBlades > 0) {
    // (after the world's edits: the grass's settings are in them)
    later('grass', Promise.all([ready, worldLoaded.catch(() => {})]).then(() => import('./render/grass')).then(async (m) => {
      if (!terrainR) return;
      const g = new m.GrassBlades({ renderer, scene, camera, q, shared, terrain: terrainR, groundAt: (x, y) => terrain.heightAt(x, y),
        sceneTarget: () => lighting?.post.composer.inputBuffer ?? null, layer: lighting ? 2 : 0, settings: worldEdits.data.grass,
        // (the vehicles that press it: Quality.grassPress, src/render/grassPress.ts)
        life: () => life, game: (out, cap) => game?.pressBoxes(out, cap) ?? 0, stands: trade ? (x, z, r, cap) => trade.pressBoxes(x, z, r, cap) : undefined });
      pickHide.push(g.root);
      g.edged = patchesIn(worldEdits.data.grassPatches).some(sharpPatch);   // (the sharp edges' code, warmed with the rest)
      await g.warm();
      memory.add('grass', g.gpuBytes);
      grass = api.grass = g;
      // (the classes as painted in the editor, where there is paint: painted grass grows blades)
      classesToGrass = () => { const gc = groundClasses, d = tdata.detail.bounds; if (gc) g.setClasses(paintedClasses?.() ?? gc.classes, gc.w, gc.h, d[0], d[3]); };
      classesToGrass();
      // (the grass patches edited: world.json `grassPatches`, their grass and the ground under them; the roads' grass's
      // own settings)
      g.setPatches(patchesIn((worldEdits.data.grassPatches ?? []).filter((p) => Array.isArray(p.ring) && Array.isArray(p.orig))));
      const road = worldEdits.data.grassRoad;
      if (road) g.setRoad(road.rec ? grassOf(road.rec) : null, !!road.hidden);
      city.arrived('trees');
    })).catch((e: unknown) => console.error('grass', e));
  }
  // the city's own layers shown or hidden as wholes (the editor's Layers rows under City: src/stream/cityLayers.ts); the
  // trees, the grass and the signal heads come later, and are taken out of the view as they come if theirs is hidden
  const city = new CityLayers(scene, streaming, props, {
    trees: { roots: () => [...(veg?.roots ?? []), ...(grass ? [grass.root] : [])] },
    signals: { roots: () => (signalHeads ? [signalHeads.group] : signalPoles ? [signalPoles.group] : []), count: () => signalHeads?.shown ?? signalPoles?.shown ?? 0 },
    walls: { roots: () => [...(gates ? [gates.group] : []), ...(wallSpikes ? [wallSpikes.group] : [])] },
  });
  if (params.has('debug')) debugPanel(api);

  // the window, or the editor's layout around the canvas, changed its size
  const resize = () => {
    measureView(canvas);
    camera.aspect = viewRect.w / viewRect.h;
    camera.updateProjectionMatrix();
    renderer.setSize(viewRect.w, viewRect.h, false);
    lighting?.setSize();
    hold.resized();
  };
  addEventListener('resize', resize);
  // (back from a hidden tab or another screen: the tick is measured again; the long interval is not a sample)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) hold.shown(); });

  // roads drawn in the editor (src/roads/drawn.ts; Quality.drawnRoads): flight-sim's road system meshes them in a
  // generation worker once the city is flyable; with none in world.json nothing is loaded, built or drawn. In the city's
  // materials (Quality.drawnLook) they are drawn with the road chunks' own: no program of their own
  const drawnRoads = new DrawnRoads(scene, renderer, camera, pool, q.drawnRoads,
    q.drawnLook ? { flat: roadMat, raised: detailSolidMat, decal: decalMat, wear: q.roadWear > 0 } : null);
  // (their speed ramps' warning signs among the props as a chunk of their own: the road signs draw them on High and
  // Ultra, the props elsewhere, as the city's ramps' signs; Quality.rampSigns)
  drawnRoads.onRampSigns = (f) => {
    const a = new Float32Array((f.length / 4) * 6);
    for (let i = 0, o = 0; i < f.length; i += 4, o += 6) { a[o] = PROP.rampSign; a[o + 1] = f[i]; a[o + 2] = f[i + 1]; a[o + 3] = f[i + 2]; a[o + 4] = f[i + 3]; }
    props.set(DRAWN_RAMPS_KEY, a.length ? a : null);
  };
  ready.then(() => worldLoaded).then(() => {
    if (worldEdits.data.roads?.length) drawnRoads.set(roadEntities(worldEdits.data.roads));
  }).catch((e: unknown) => console.error('drawn roads', e));

  // assets placed in the editor (src/render/placedAssets.ts; Quality.placedAssets): Clay's asset library, instanced by
  // model and 500 m block; with none in world.json nothing is loaded, built or drawn
  let floats: Floats | null = null;
  let floods: Floods | null = null;
  let placedAssets: PlacedAssets | null = null, assetsMaking: Promise<PlacedAssets> | null = null;
  // (and the craft the player rides, among the boats that go: src/game/craftLink.ts)
  let underWay: Promise<void> | null = null, crew = (): void => {};
  const crewing = new Promise<void>((r) => { crew = r; });
  crewed = async () => { crew(); await assets(); await underWay; return runs; };
  const assets = (): Promise<PlacedAssets> => (assetsMaking ??= import('./render/placedAssets').then((m) => {
    m.registerAssetFiles(worldEdits.data.assetFiles ?? []);
    placedAssets = new m.PlacedAssets(scene, renderer, camera, terrain, shared, q.placedAssets, q.shadowProps, q.kitTex, q.floodBodies > 0, q.assetLods);
    placedAssets.waved = q.surf > 1;
    placedAssets.pictures = q.fishPictures;
    if (q.craftShade > 0) placedAssets.shadeBy(() => (lighting?.sun ?? sky.sun).position, q.craftShade, () => !!lighting);
    const drawn = placedAssets;
    underWay = import('./render/water/floats').then(async (f) => {
      const fl = new f.Floats(q.buoyHz, q.hulls, hullU);
      floats = fl;
      // (Quality.wakes 0: only when the game has a craft to draw)
      if (q.wakes <= 0) await crewing;
      const { BoatRuns } = await import('./render/water/boatRuns');
      fl.runs = runs = new BoatRuns(drawn, q.wakes, q.hulls > 0, (x, y) => terrain.heightAt(x, y), q.wakeSpray, { renderer, scene, view: camera, composer: lighting?.post.composer ?? null,
        light: () => ({ sun: lighting?.sun ?? sky.sun, hemi: sky.hemi }), fog: () => sky.fog.color });
      plainWakes();
      if (runRow) await runs.set(runRow);
    }).catch((e: unknown) => console.error('what floats', e));
    craftLink?.join(placedAssets);
    gameLights.join(placedAssets);
    // (the canoes' flags as the flag asset's: src/render/flags)
    if (flags) {
      placedAssets.flagsOn = true;
      placedAssets.onFlags = (list) => flags.setGroup('canoes', list);
      placedAssets.flagsTo = flags;
      placedAssets.onBuoy = () => flags.buoyChanged();
    }
    // (the waste bins and AC units placed from the library: drawn by the renderers of the city's own, src/render/gameProps.ts)
    placedAssets.gameProps = { bins: wasteBins, ac: acUnits, ads: adStands, masts, trade };
    // (boats that take on water, Quality.floodBodies: src/render/shore/boats.ts)
    const made = placedAssets;
    if (q.floodBodies > 0) return Promise.all([import('./render/shore/boats'), import('./render/shore/washRibbon')]).then(([b, w]) => {
      floods = api.floods = new b.Floods({ scene, assets: made, shared, most: q.floodBodies, floats: () => floats, splashes: () => beach?.splashes ?? null, tide: () => terrainR?.u.uTide?.value ?? 0, flags: flags ?? null, foam: w.foamPicture() });
      return made;
    });
    return made;
  }));
  api.assets = assets;
  sail = () => void assets();
  // (made while the city loads, so their programs are used before it is flown)
  worldLoaded.then(async () => {
    if (q.placedAssets > 0 && worldEdits.data.assets?.length) {
      const a = await assets();
      await floods?.set(worldEdits.data.assets, worldEdits.data.hullHoles ?? [], true);
      await a.set(worldEdits.data.assets);
    }
    if (q.wakes > 0 && runRow && runRow[0] > 0) await assets();
  }).catch((e: unknown) => console.error('placed assets', e));
  // what lives under the water (src/render/seaLife; Quality.seaLife, seaAmbient, seaChase, plankton): plants, rock
  // formations and fish in the editor's Sea life areas and, where the sea is seen into (gpuocean's WebGPU with
  // Quality.underwater, or the plain sheet's clear shallows), everywhere else by seeded rules round the camera; with neither nothing is made, laid out or
  // drawn (its caustics are the terrain's). Made while the city loads, so its programs are used before a dive
  let seaLife: SeaLife | null = null, seaLifeMaking: Promise<SeaLife> | null = null;
  const sealife = (): Promise<SeaLife> => (seaLifeMaking ??= import('./render/seaLife').then((m) =>
    (seaLife = new m.SeaLife(scene, renderer, camera, shared, terrainR?.u.uCaust ?? null,
      { range: q.seaLife, cap: q.seaLifeCap, fish: q.fish, ambient: q.seaAmbient, chase: q.seaChase, plankton: q.plankton, pictures: q.fishPictures, fishLod: q.fishLod,
        level: q.ocean > 0 ? (x, z) => gpuSea?.ocean.levelAt(x, z) ?? NaN : null }))));
  // (the Sea's parts: which are hidden or deleted, and each kind's own numbers: src/render/water/seaParts.ts)
  worldLoaded.then(async () => {
    applySeaParts(worldEdits.data.seaParts);
    const amb = q.seaLife > 0 && q.seaAmbient > 0 && (q.surf > 0 || (q.underwater && 'gpu' in navigator));
    if (q.seaLife > 0 && (worldEdits.data.sealife?.length || amb)) {
      const d = await sealife();
      if (worldEdits.data.seaParts?.kinds) await d.setKinds(worldEdits.data.seaParts.kinds);
      await d.setAmbient(amb ? worldEdits.data.sealifeAmbient : { off: true });
      if (worldEdits.data.sealife?.length) await d.set(worldEdits.data.sealife);
    }
  }).catch((e: unknown) => console.error('sea life', e));
  // water features (src/render/fountain: Kobina's fountain system; Quality.fountains): made the first time one is
  // placed, or at load when the world has any; its pass joins the lighting chain then. None: nothing made, no pass
  let fountains: import('./render/fountain').Fountains | null = null;
  let fountainsMaking: Promise<import('./render/fountain').Fountains | null> | null = null;
  const fountainsOf = (): Promise<import('./render/fountain').Fountains | null> => (fountainsMaking ??= import('./render/fountain').then((m) =>
    (fountains = m.Fountains.create({ renderer, camera, scene, sky: sky.envScene, composer: lighting?.post.composer ?? null, preset: q.preset, on: q.fountains,
      life: { range: q.riverLife, cap: q.riverLifeCap, fishCap: q.riverFish, pictures: q.fishPictures }, trash: { amount: q.riverTrash, lod: q.riverTrashLod, jump: q.riverTrashJump },
      drains: { far: q.stormRiver > 0 ? q.stormDrains : 0, trash: q.stormRiver > 0 ? q.stormTrash : 0, steps: q.stormTrashSteps, hz: q.stormTrashHz } }))));
  const featureLight = { sunDir: new THREE.Vector3(0, 1, 0), sunCol: new THREE.Color(), skyCol: new THREE.Color(), groundCol: new THREE.Color(), night: 0, wind: new THREE.Vector2() };
  api.fountains = fountainsOf;
  // the rivers of the fountain project's river tool (src/render/fountain/rivers.ts; Quality.fountains too): its scene
  // with the water features', made the first time a river is drawn or at load when the world has any
  const riversOf = async (): Promise<import('./render/fountain/rivers').Rivers | null> => {
    const f = await fountainsOf();
    return f ? f.rivers((x, y) => terrain.heightAt(x, y), (c) => terrainR?.setRiverCut(c)) : null;
  };
  worldLoaded.then(async () => {
    if (q.fountains > 0 && worldEdits.data.rivers?.length) {
      const [r, d] = await Promise.all([riversOf(), import('./data/rivers')]);
      r?.set(d.riverWorld(worldEdits.data.rivers));
    }
    // (the storm drains' water: the rivers' own, surface only, where Quality.stormRiver has it; src/data/drainRivers.ts)
    if (q.fountains > 0 && q.stormRiver > 0 && worldEdits.data.drains?.some((l) => l.kind === 'storm' && !l.hidden)) (await riversOf())?.setDrains(worldEdits.data.drains);
  }).catch((e: unknown) => console.error('rivers', e));
  worldLoaded.then(async () => {
    if (q.fountains > 0 && worldEdits.data.waterFeatures?.length) {
      const [f, d] = await Promise.all([fountainsOf(), import('./data/waterFeatures')]);
      f?.set(d.sceneSpecs(worldEdits.data.waterFeatures.flatMap(d.splitOldJets), (x, y) => terrain.heightAt(x, y)));
    }
  }).catch((e: unknown) => console.error('water features', e));
  // the railway (src/rail/city.ts; Quality.trains, trainLevels, railSide, station): the Pesa Link on Tema Harbour - Afienya and on Accra Central - Tema, on a
  // timetable or driven, its stations and what stands beside the track; with all of them 0 nothing is loaded or drawn
  let rail: import('./rail/city').CityRail | null = null, cabHud: import('./rail/cabHud').CabHud | null = null, railPlay: import('./rail/play').RailPlay | null = null;
  const railOpen: Promise<unknown> = q.trains <= 0 && q.railSide[1] <= 0 && q.station <= 0 ? Promise.resolve() : worldLoaded.then(async () => {
    const m = await import('./rail/city');
    // (on the ground as the terrain draws it, as the ballast and the modelled track are: src/rail/track.ts; down to the
    // road at the sunk level crossings, as they are: src/rail/crossings.ts dropAt, a lookup in a 32 m cell)
    const X = await import('./rail/crossings'), xFile = q.railCrossings > 0 ? await X.Crossings.file(`${DATA_ROOT}rail/crossings.json`) : null, xOf = (made: import('./rail/crossings').RailMade | null | undefined) => { const f = q.railCrossings > 0 ? X.withMade(xFile, made) : null; return f && new X.Crossings(f); };
    let xc = xOf(worldEdits.data.rail?.made);
    const v3 = new THREE.Vector3();
    const r = await m.CityRail.open({ scene, renderer, q, shared, root: DATA_ROOT, from: [frame.detail[0], frame.detail[1]], chunk: frame.chunk, ground: (x, y) => terrain.drawnAt(x, y) - (xc?.dropAt(x, y) ?? 0), tops: (x, y) => surfaceTops.topNear(x, y, 2),
      roadMat, marks: decalMat, lights: casting, lighting, sun: () => (lighting?.sun ?? sky.sun).position, plants: async () => { while (!veg && !vegSettled) await new Promise((ok) => setTimeout(ok, 500)); return veg; }, night: () => (sky.night ? 1 : 0), hour: () => seaHour(),
      canvas: renderer.domElement, sound: params.get('ui') !== '0', changed: (made) => { api.railTrack?.lay(made); xc?.w.free(); xc = xOf(made); life?.railLaid(made); layFlagmen?.(made); if (rail) signSights?.(rail.book.save()); } }, worldEdits.data.rail);
    rail = api.rail = r;
    r.held = (i, s, v) => life?.railHeld(i, s, v);
    const [hud, play] = await Promise.all([import('./rail/cabHud'), import('./rail/play')]), spot = new Float32Array(4);
    const walker = (out: THREE.Vector3): boolean => { if (!game || game.where(spot) !== 1) return false; out.set(spot[0], spot[3], spot[1]); return true; };
    // (off the train first, as the physics has it: then set down)
    const setDown = (x: number, y: number, z: number, heading: number): void => { r.aboard = -1; game?.trainsNow(); game?.kit.place({ x, y, z, heading }); };
    cabHud = new hud.CabHud({ over: renderer.domElement.parentElement ?? document.body, rail: () => rail, camera, dom: renderer.domElement, walker, free: (on) => { cam.enabled = on; }, busy: () => api.editor?.open === true && !game?.running,
      taken: () => railPlay?.wants ?? false, down: setDown });
    if (game) { const g = game; railPlay = api.railPlay = new play.RailPlay({ rail: () => rail, camera, dom: renderer.domElement, kit: g.kit, tell: (t, s) => g.hud(t, s), purse: () => mallPlay, down: setDown,
      walker: (at, look) => { if (!walker(at)) return false; look.set(Math.sin(spot[2]), 0, Math.cos(spot[2])); return true; } }); }
    railWalker = () => { r.stations.walker = walker(v3) ? v3 : null; };
    api.trains = () => r.stats();
  }).catch((e: unknown) => console.error('railway', e));
  // the jets at Kotoka (src/airport/cityJets.ts; Quality.jets): boarded with F, flown from the real runway; the player goes along as on a train
  const jetSky = { sun: null as THREE.Light | null, hemi: sky.hemi, night: false, fill: 1 }, jetAt = new Float32Array(4);
  if (q.jets[0] > 0) void worldLoaded.then(() => import('./airport/cityJets')).then((m) => {
    const jets = api.jets = new m.CityJets({ scene, renderer, camera, q, over: renderer.domElement.parentElement ?? document.body, ground: (x, y) => terrain.drawnAt(x, y), roof: (x, y) => surfaceTops.topNear(x, y, 3), paint: decalMat, haze: shared.uHaze, lights: casting, doc: () => worldEdits.data.settings.jets,
      sky: () => { jetSky.sun = lighting?.sun ?? sky.sun; jetSky.night = sky.night; jetSky.fill = lighting ? 3.4 : 0.9; return jetSky; }, playing: () => game?.running === true, paused: () => game?.kit.holding === true,
      walker: (out) => { if (!game || game.where(jetAt) !== 1) return false; out.set(jetAt[0], -jetAt[1], jetAt[3]); return true; }, hands: (on) => { cam.enabled = !on; game?.fly(on); }, tell: (t, s) => game?.hud(t, s),
      down: (x, y, z, heading) => { game?.trainsNow(); game?.kit.place({ x, y: z, z: -y, heading }); } });
    if (game) game.pilot = () => jets.seated;
    carries = m.carried(() => api.rail ?? null, () => jets); still = m.standing(() => api.rail?.stations ?? null, () => jets);
  }).catch((e: unknown) => console.error('jets', e));
  let railWalker: (() => void) | null = null, sellersNow: Float32Array = new Float32Array(0), waitersNow: Float32Array = new Float32Array(0);
  // the railway's flagmen (src/rail/flagmen.ts; Quality.flagmen, flagmanRange, flagmanFinest): at each open level
  // crossing where trains run, an Adam person made by its spawn kit, who flags the road shut before each train;
  // with flagmen 0 nothing is loaded. Adam's kit itself only once a crossing is within range
  let flagmen: import('./rail/flagmen').Flagmen | null = null;
  let flagmenTurn = 0;
  const layFlagmen = q.flagmen > 0 ? async (made: import('./rail/crossings').RailMade | null): Promise<void> => {
    const turn = ++flagmenTurn, [m, c] = await Promise.all([import('./rail/flagmen'), import('./rail/crossings')]);
    const xc = await c.Crossings.load(`${DATA_ROOT}rail/crossings.json`, made);
    if (turn !== flagmenTurn) return; flagmen?.dispose(); flagmen = null;
    if (!xc) return;
    // (on the ground as drawn, and on the crossing's table where it is laid)
    const f = new m.Flagmen(scene, renderer, q, xc, DATA_ROOT, q.railCrossings > 0 ? (x, y) => terrain.drawnAt(x, y) + xc.liftAt(x, y) : (x, y) => terrain.drawnAt(x, y),
      lighting?.sun ?? sky.sun, sky.hemi, q.traffic > 0 || q.people > 0 || q.birds > 0, made);
    await f.load();
    if (turn !== flagmenTurn) { f.dispose(); return; }
    flagmen = f;
    api.flagmen = (o?: { programs?: boolean }) => f.stats(o);
    api.flagmanSites = () => f.siteList();
  } : null;
  if (layFlagmen) worldLoaded.then(() => layFlagmen(worldEdits.data.rail?.made ?? null)).catch((e: unknown) => console.error('flagmen', e));
  // the animals (src/animals, wasm/accra-animals; Quality.animals): their placements read once the city is in; the pack, the
  // worker and the riders fetched when the camera first comes near one
  if (q.animals > 0) worldLoaded.then(async () => {
    const a = new (await import('./animals/animals')).Animals({ renderer, scene, q, shared, layer: lighting ? 2 : 0, ground: (x, y) => terrain.drawnAt(x, y), detail: frame.detail, root: DATA_ROOT,
      sun: () => (lighting?.sun ?? sky.sun).position, street: () => life?.kit?.ppl?.look ?? null });
    pickHide.push(a.group);
    await a.placements();
    animals = api.animals = a; game?.kit.setAnimals(a);
    if (touchers) a.touch((post) => touchers.add('animals', post));
  }).catch((e: unknown) => console.error('animals', e));
  /** the trains' clock moved on or back from the scene's (s), for the look checks: a train put at a crossing
   *  (__accra.railClock(t): the trains, the street's shut crossings and the flagmen all read it) */
  let railShiftMs = 0;
  api.railClock = (t?: number) => { if (t !== undefined) railShiftMs = t * 1000 - (performance.now() - frozenMs); return (performance.now() - frozenMs + railShiftMs) / 1000; };
  // the railway's track modelled round the camera (src/rail/track.ts; Quality.track, trackNear, trackMid, trackFar):
  // with track 0 nothing is loaded and the road detail keeps its merged sleepers and box rails
  let track: import('./rail/track').Track | null = null;
  if (q.track > 0) worldLoaded.then(async () => {
    const m = await import('./rail/track');
    // (its CPU side in its own worker, with its own copy of the terrain: src/workers/track.worker.ts)
    const t = new m.Track(scene, shared, renderer, q.trackNear, q.trackMid, q.trackFar, tdata, q.railCrossings > 0, q.ballast[2], undefined, worldEdits.data.rail?.made ?? null);
    await t.load();
    // (the road chunks' ground laid flat so far; the rest as it comes)
    roadBed.forEach((ci, cj, tile) => t.bed(ci, cj, tile));
    trackBed = (ci, cj, tile) => t.bed(ci, cj, tile);
    track = api.railTrack = t;
    api.track = () => t.stats();
  }).catch((e: unknown) => console.error('track', e));
  // power lines placed in the editor (src/render/powerLines.ts; Quality.powerLines): the city's utility poles and
  // cables, by 500 m block; and since 7 Nov 2026 the city's own utility poles, handed over by the props (green timber or
  // concrete as the city has them there, close up their kit models): made at the start on a preset that draws them
  let powerLines: PowerLines | null = null, linesMaking: Promise<PowerLines> | null = null;
  const lines = (): Promise<PowerLines> => (linesMaking ??= import('./render/powerLines').then((m) =>
    (powerLines = new m.PowerLines(scene, props, cableMat, terrain, q.powerLines,
      // (close up on High and Ultra: the kit's poles, drawn with the street lights' program)
      q.powerNear > 0 && streetLights ? { material: streetLights.material, range: q.powerNear } : null,
      // (its steel towers: the high-voltage grid, once there is a line of them; Quality.grid, gridMid, gridFar, gridWires)
      q.gridFar > 0 ? async () => {
        const { CityGrid } = await import('./render/grid/city');
        await ready;
        const g = new CityGrid(scene, shared, q, (x, y) => terrain.heightAt(x, y));
        g.lights = casting;
        return g.load(renderer);
      } : null))));
  api.powerLines = lines;
  if (q.powerLines > 0) void lines().then((pl) => props.attachPoles(pl)).catch((e: unknown) => console.error('power lines', e));
  worldLoaded.then(async () => {
    if (q.powerLines > 0 && worldEdits.data.powerLines?.length) (await lines()).set(worldEdits.data.powerLines);
    // (and the substations: the same grid's, src/render/grid/city.ts)
    if (q.powerLines > 0 && worldEdits.data.substations?.length) (await lines()).setYards(worldEdits.data.substations);
  }).catch((e: unknown) => console.error('power lines', e));
  // tunnels placed in the editor (src/render/tunnels.ts; Quality.tunnels): one mesh for all; with none, nothing is made
  let tunnelsMaking: Promise<Tunnels> | null = null;
  const tunnels = (): Promise<Tunnels> => (tunnelsMaking ??= import('./render/tunnels').then((m) => new m.Tunnels(scene)));
  // weather (src/render/weather.ts): made the first time a weather is set (the editor's Weather row, which also applies
  // what world.json saved); none: nothing drawn or updated
  let weather: Weather | null = null;
  api.weather = () => weatherOf();
  const weatherOf = (): Weather => {
    if (!weather) { weather = new Weather(scene, shared, q.rain, q.rainLook); weather.onFlash = () => ambience?.flash(); }
    return weather;
  };
  // ambient sound (src/sound/ambience.ts; Quality.sounds): the sounds placed in the editor and the weather's own; an
  // audio context only once the page has been touched, and nothing on the main thread a frame (five times a second, a
  // few levels and pans)
  const ambience = q.sounds > 0 ? new Ambience(q.sounds, (x, y) => terrain.heightAt(x, y)) : null;
  // (the flies' buzz as a live value the graphs and the editor's Graphs tab set: src/game/params.ts)
  if (ambience) bindParam('flies.volume', () => ambience.flyVolume, (v) => { ambience.flyVolume = v; });
  if (ambience) bindParam('music.volume', () => ambience.musicVolume, (v) => { ambience.musicVolume = v; });
  bindParam('world.rain', () => weather?.state.rain ?? 0, (v) => { if (v > 0 || weather) weatherOf().set({ rain: v }); });
  // the picture's quality, as the player's settings have it: another one loads the page again where it stands
  qualitySetting(q.preset, (to) => reloadHere((u) => { if (to) u.searchParams.set('q', to); else u.searchParams.delete('q'); }));
  if (game) watchPick(q.preset, () => hold.status(), q.scaleFloor, () => game.running && !game.pg.paused);
  // saved games, panels, the pause menu, areas, the command line (src/game/kit; docs/game/kit.md)
  if (game) void worldLoaded.then(() => wireKit({
    game, camera, hearing: q.hearing, ambience, editing: () => api.editor?.open === true, quality: q.preset, vehicles: DATA_ROOT + 'npc/vehicles.json',
    places: places.map((p) => ({ name: p.n, x: p.x, y: p.y })), nameAt: (x, y) => { const w = labels.where(x, y, 2); return w.place || w.area || ''; },
    areas: worldEdits.data.triggers ?? [], ground: (x, y) => terrain.heightAt(x, y),
    stats: () => { const f = frames.summary(); return `${f.fps.toFixed(0)} pictures a second\n${game.note}`; },
  })).catch((e: unknown) => console.error('the kit', e));
  let soundAt = 0;
  worldLoaded.then(() => { if (ambience && worldEdits.data.sounds?.length) ambience.set(worldEdits.data.sounds); }).catch((e: unknown) => console.error('sounds', e));
  worldLoaded.then(async () => {
    if (q.tunnels && worldEdits.data.tunnels?.length) (await tunnels()).set(worldEdits.data.tunnels);
  }).catch((e: unknown) => console.error('tunnels', e));
  // effects placed in the editor (src/render/fx.ts; Quality.fx, fxRange): particles moved in the vertex shader, by
  // 500 m block; with none in world.json nothing is loaded, built or drawn
  let fx: Fx | null = null, fxMaking: Promise<Fx> | null = null;
  const fxOf = (): Promise<Fx> => (fxMaking ??= import('./render/fx').then((m) => (fx = new m.Fx(scene, renderer, camera, shared, q.fx, q.fxRange))));
  worldLoaded.then(async () => {
    if (q.fx > 0 && worldEdits.data.fx?.length) (await fxOf()).set(worldEdits.data.fx);
  }).catch((e: unknown) => console.error('effects', e));

  // ------------------------------------------------------------------ the editor (src/editor)
  // Its chunk (React and the Clay UI) loads once the city is flyable: the status bar (Fly-to search, labels, quality,
  // credits) in play mode, the whole editor on T. Until then, and in harness runs or with ?ui=0, there is no UI and
  // the frame pays nothing for it; once mounted it costs the frame one call (`uiFrame`) and a 2 Hz readout.
  let uiFrame: ((dt: number) => void) | null = null;
  /** what holds the game still (EditorHost.hold: the editor's windows over the whole view; Kobina, 21 Oct 2026: "pause
   *  the game's drawing while ... every modal is open"): while any does, the loop draws and moves nothing; the time held
   *  is the freeze's (frozenMs), so nothing in the scene jumps when it lets go */
  const holds = new Set<string>();
  let heldAt = 0;
  /** frames to draw while held (EditorHost.holdDraw: the model editor's view of a model in its blocks draws only when
   *  something in it moved; one compare a held tick, nothing while the game runs) */
  let heldFrames = 0;
  /** the hour of the day (0 to 24) by the sun, for the tide */
  const seaHour = (): number => { const s = (lighting?.sun ?? sky.sun).position; return timeOfDayFromSun(s.x, s.y, s.z, sky.night) * 24; };
  const editorHost: EditorHost = {
    lights: gameLights, localLights, around: (at, within, also) => picker.around(at, within, also),
    seaShape: () => shore?.shape ?? null, hour: seaHour,
    renderer, scene, overlay, camera, canvas, q, frame, manifest, terrain, cam, nav, pool, streaming, structures, cityEdits,
    ways: wayIndex, patches: surfacePatches, labels, perf, frameHold: hold, sky, shared, lighting, places, bookmarks, landmarks, landmarkMats, roadUniforms, dataRoot: DATA_ROOT,
    jets: () => api.jets ?? null, home: () => heroHome, mall: () => cityMall, worldEdits, worldLoaded, drawnRoads, placedAssets: assets, seaLife: sealife, fountains: fountainsOf, rivers: riversOf, groundPaint: paintGround, powerLines: lines, rail: () => railOpen.then(() => rail), railNow: () => rail, tunnels, weather: weatherOf, fx: fxOf, ambience, poles: placedPoles, flags, landmarkFlags, barLights, signs: roadSigns,
    streetBits: {
      props, gates, bins: wasteBins, trade, signals: () => signals, heads: () => headEdits,
      setBoards: (edits) => { if (signals) roadSigns?.setGroup('junctions', junctionSigns(signals.sites, places, (x, y) => terrain.heightAt(x, y), edits, (x, y) => labelsRef?.roadAt(x, y, 30) ?? null)); },
    },
    groundClassAt: (x, y) => {
      const gc = groundClasses, d = tdata.detail.bounds;
      if (!gc) return null;
      const i = Math.floor((x - d[0]) / 10), j = Math.floor((d[3] - y) / 10);
      return i < 0 || j < 0 || i >= gc.w || j >= gc.h ? null : gc.classes[j * gc.w + i];
    },
    groundClassGrid: () => { const gc = groundClasses, d = tdata.detail.bounds; return gc ? { classes: gc.classes, w: gc.w, h: gc.h, x0: d[0], y1: d[3] } : null; },
    sculptAtlas: () => {
      // (the first stroke of a session without sculpting: an empty field, then the atlas)
      if (!tdata.sculpt) tdata.sculpt = { x0: frame.detail[0], y0: frame.detail[1], chunk: frame.chunk, gx: frame.chunksX, gy: frame.chunksY, tiles: {} };
      terrain.sculpt ??= new SculptField(tdata.sculpt, tdata.sculpt.tiles);
      return gpuSculpt();
    },
    terrainR: () => terrainR, gpuSea: () => gpuSea, floods: () => floods, leavesAt: (x, z) => leaves?.bedAt(x, z) ?? false, leavesGround: (keys) => { for (const k of keys) { const [i, j] = k.split(',').map(Number), x = frame.detail[0] + i * frame.chunk, y = frame.detail[1] + j * frame.chunk; leaves?.groundMoved(x, y, x + frame.chunk, y + frame.chunk); } }, inlandWater, ocean: () => ocean, seaPlane: () => sea, life: () => life, beach: () => beach, turf: () => turfMap, grass: () => grass, veg: () => veg, shapeSeaBed,
    pick: (x, y) => picker.pick(camera, x, y),
    flyTo: (x, y, agl = 170, back = 450) => cam.flyTo(cam.viewOf(x, y, (-cam.yaw * 180) / Math.PI, agl, back)),
    flyToBookmark: (id) => { const b = bookmarks.find((x) => x.id === id); if (b) cam.flyTo(bmView(b, 'overview')); },
    flyToTrain: (i) => {
      // (the flight's length as freecam's flyTo takes it, then 4 s more: the train runs into the view)
      const t = rail?.ahead(i, camera.position, (d) => Math.min(6, 1.5 + d / 2500) + 4);
      if (!t) return false;
      cam.flyTo(cam.viewOf(t.x, t.y, t.heading, 18, 70));
      return true;
    },
    resize,
    night: () => sky.night,
    setNight,
    labelsOn: () => labels.on,
    setLabels,
    reloadHere,
    setTerrain: (o) => api.setTerrain(o),
    readout: () => {
      const p = camera.position, ground = Math.max(terrain.heightAt(p.x, -p.z), 0), agl = p.y - ground;
      const w = labels.where(p.x, -p.z, agl), ll = frame.toLatLon(p.x, -p.z), st = streaming.stats();
      return { agl, speed: cam.flySpeed, fps: frames.summary().fps, buildings: st.buildings, totalBuildings: streaming.totalBuildings,
        lat: ll.lat, lon: ll.lon, place: w.place ?? '', area: w.area ?? '', detail: w.detail, notes: [seaNote, life?.note ?? ''].filter(Boolean) };
    },
    onAreas: userAreas,
    setFrameHook: (fn) => { uiFrame = fn; },
    hold: (why, on) => { if (on) holds.add(why); else holds.delete(why); if (!holds.size) heldFrames = 0; },
    holdDraw: (n) => { if (n > heldFrames) heldFrames = n; },
    cityLayer: (name, shown) => city.set(name, shown),
    cityLayerStats: (name) => city.stats(name),
    gameCamera: { get: () => (game?.running ? game.view : null), set: (v) => game?.setView(v), on: (f) => game?.onView(f) ?? (() => {}) },
    play, game: () => game,
  };
  // the game's own scripts (src/script/city.ts), from the start of a game to its end. Where there are none nothing of them is fetched or
  // called. With the editor here it runs them itself, so that its console hears them (src/editor/scripts/play.ts)
  let scripts: { frame(dt: number): void } | null = null;
  if (game && !withEditor && q.placedAssets > 0) void worldLoaded.then(async () => {
    if (!worldEdits.data.hooks && !worldEdits.data.assets?.some((p) => p.scripts?.length)) return;
    const { cityScripts } = await import('./script/city');
    scripts = cityScripts({ game, placed: await assets(), lights: gameLights, lamps: localLights, camera, ground: (x, y) => terrain.heightAt(x, y), side: frame.chunk, things: () => worldEdits.data.assets ?? [], hour: seaHour,
      areas: () => (worldEdits.data.triggers ?? []).filter((a) => !a.hidden), rain: () => getParam('world.rain'), world: { data: () => worldEdits.data, sounds: ambience, texts: labels, ...(q.fx > 0 && { fx: fxOf }) } });
  }).catch((e: unknown) => console.error('scripts', e));
  // (not in the game that ships: __EDITOR__, vite.config.ts)
  if (withEditor) {
    ready.then(() => Promise.all([import('./editor/boot'), import('../games/accra/editor')])).then(([m, g]) => m.boot(editorHost, api, g.accra, opensEditing)).catch((e: unknown) => console.error('editor', e))
      .then(() => setTimeout(() => { editorComing = false; if (openAsked) open(); }, 60));
  }
  // (dev: the workers and streaming for scripted checks before the editor is up, or on a page that has none: a crash's
  // damage fed in by hand, tools/look)
  if (import.meta.env.DEV) Object.assign(api as unknown as object, { host: editorHost, fracture: fracturePieces });

  // ------------------------------------------------------------------ loop
  let last = performance.now(), streamT = 1, frameNo = 0, loaded = false;
  // the loading screen kept past `loaded` (when that began, 0: not), how far its bar is, and taking it away
  let opening = 0, opened = 0;
  // (this build, by its file's name, which every update changes, is known to have had all its programs drawn on this machine: with an update some are new)
  const build = import.meta.url.split('/').pop()!.split('?')[0], readyKey = `accra.ready.${q.preset}`;
  let known = true;
  try { known = localStorage.getItem(readyKey) === build; } catch { /* private mode: by the first draws alone */ }
  // (and until the editor is there, on a page that opens in it)
  let editorComing = opensEditing, openAsked = false;
  const open = (): void => { if (editorComing) { openAsked = true; return; } api.openMs = Math.round(performance.now()); $('loading').style.display = 'none'; };
  const camVel = new THREE.Vector3(), prevPos = camera.position.clone(), tmpV = new THREE.Vector3();
  // culling by view for the systems that keep their own instance lists (Quality.viewCull): src/render/viewCull.ts
  const cullSun = new THREE.Vector3();
  viewCull.setMargin(q.viewCull);
  // occlusion: the city's objects wholly behind the near buildings left out of the main view (Quality.occlusion)
  // (and before it the core's list of everything drawn, which it goes by where it is on: Quality.seen, src/core/scene)
  await drawn.start(scene, q.seen, renderer).catch((e: unknown) => console.error('the list of everything drawn', e));
  occlusion.start(scene, q.occlusion);
  // (the ground, where the sun's shadows end: src/core/quality.ts shadeSeen)
  occlusion.ground = { heights: (xy) => terrain.heights(xy), version: () => terrain.sculpt?.version ?? 0 };
  let lastStreamPass = false;
  const seaSun = new THREE.Vector3(), seaSize = new THREE.Vector2(), seaSky = { top: new THREE.Color(), horizon: new THREE.Color(), glow: 0 };
  /** the sea's and the inland water's second targets (the surroundings' reflection) as registered with memory */
  let seaAuxBytes = 0, inlandAuxBytes = 0;
  /** CPU ms per frame (moving averages): terrain node selection, three's render submission, the whole frame callback */
  let terrainCpuMs = 0, renderCpuMs = 0, frameCpuMs = 0, streamCpuMs = 0;
  const loadStart = performance.now();
  /** ms spent frozen (the status bar's freeze frame, src/core/freeze.ts): the scene's clock is the real one less these */
  let frozenMs = 0;

  // (the ground's pieces: chosen as the view changes; now and then besides, for what a setting of its own changed)
  const groundPieces = plan.part('the ground\'s pieces', { gone: 0, turned: 0, every: 12 });
  renderer.setAnimationLoop((time: number) => {
    // the render scale's pacing (src/core/frameHold.ts): nothing drawn while it measures the screen's tick (twelve
    // callbacks at the start and after the window moved), nor on the callback between two frames at half a fast
    // screen's rate; two compares a frame otherwise, one when it is off
    if (hold.skip(time)) return;
    const now = performance.now();
    if (holds.size) { if (heldFrames <= 0) { heldAt ||= now; last = now; return; } heldFrames--; }
    if (heldAt) { frozenMs += now - heldAt; heldAt = 0; }
    const rawMs = now - last;
    last = now;
    const dt = Math.min(rawMs / 1000, 0.1);
    // the freeze frame: what moves in the scene takes `sdt` and `sNow`, which stand still while frozen; the camera, the
    // streaming, the HUD and the editor keep `dt` and `now`
    const still = frozen();
    if (still) frozenMs += rawMs;
    const sdt = still ? 0 : dt, sNow = now - frozenMs;
    if (loaded) frames.push(rawMs);

    if (benchRun && !benchRun.warm) {
      const s = streaming.stats();
      const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
      benchRun.flight.update(camera, dt, { ms: rawMs, calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        buildings: s.buildings, ready: s.ready, queued: s.queued + s.inFlight, upMB: s.uploadedMBFrame, gpuMs: gpuTimer.last,
        attached: streaming.attachedFrame, streamPass: lastStreamPass, heapMB: Math.round(heap / 1048576),
        programs: renderer.info.programs?.length ?? 0, nodes: terrainR ? terrainR.nodes[0] + terrainR.nodes[1] : 0,
        x: Math.round(camera.position.x), y: Math.round(-camera.position.z) });
      if (benchRun.flight.done) {
        const r = benchRun.flight.result({ preset: q.preset, gpuMemMaxMB: gpuMemMax, genUsPerBuilding: s.usPerBuilding,
          gpu: gpuName, pixelRatio: renderer.getPixelRatio() });
        console.log('BENCH ' + JSON.stringify(r));
        benchRun.resolve(r);
        benchRun = null;
        cam.enabled = true;
        nav.enabled = true;
      }
    } else if (!benchRun) {
      cam.update(dt);
    }
    // the game: its input into shared memory and its last two snapshots drawn (src/game/game.ts)
    game?.update(dt, atWorkshop);
    // (a jet one is in has the camera from here: src/airport/cityJets.ts)
    api.jets?.frame(dt);
    // (and whichever it is is shaken by what happens there; standing still, it stands still: src/camera/shake.ts)
    if (game?.follows || api.jets?.aboard) shaking.frame(camera, game?.kit.holding ? 0 : sdt);
    const p = camera.position;
    // (over the sea the water is the ground: the bed shelves away below it)
    const ground = Math.max(terrain.heightAt(p.x, -p.z), 0);
    // the minimap: where the view is, into shared memory (its worker draws it); its night colours with the sky's
    services?.yard?.frame(dt, camera.position.x, -camera.position.z);
    radio?.update(game);
    // (a workshop's panel stands where the meter is)
    instruments?.update(services?.play?.busy ? null : game, dt, seaHour);
    minimap?.update(camera, p.y - ground, camVel, game, sky.night, instruments?.onGlass);
    // near plane follows the height above what is under the camera: 25 cm at eye level (kerbs, drains), 2 m from the air
    // (depth precision). What is under it is the ground or the highest flat surface within 4 m of it (a cell and a half
    // at most: roofs, roof decks, bridge decks, landmarks; src/render/surfaceTops.ts, Quality.nearTops), so on a 30 m
    // roof the deck, its tanks and parapets are not cut away by a near plane set from the yard below (11 Dec 2026);
    // under a deck or beside something taller that surface stands over the camera and the near plane is the least.
    // And beside a power pole or its wires up in the air, nearer than they are (0.45 of the way: none of them cut at the
    // view's corners), 15 cm at least (Kobina, 7 Nov 2026: a pole's top was cut off from 1.1 m). The camera, whatever
    // moves it, is kept 35 cm off them (src/render/powerLines.ts CAMERA_KEEP), so that is never nearer than they are
    // (a cable was cut 13 cm from it)
    const under = q.nearTops ? Math.max(ground, surfaceTops.topNear(p.x, -p.z, 4)) : ground;
    const near = Math.min(2, Math.max(0.2, (p.y - under) * 0.12), Math.max(0.15, (powerLines?.clearance(p, true) ?? Infinity) * 0.45), submerged ? 0.05 : 2, plainUnder?.near ?? 2, game?.eyes ? 0.04 : 2, api.jets?.near ?? 2);
    if (Math.abs(near - camera.near) > camera.near * 0.08) { camera.near = near; camera.updateProjectionMatrix(); }
    // what there is in this frame, for whatever says what it needs (src/core/frame/plan.ts); the last frame stays under the full-screen map (src/ui/bigMap.ts)
    const covered = minimap?.covering === true; camera.updateMatrixWorld();
    plan.begin(camera.matrixWorld.elements, camera.projectionMatrix.elements, (covered ? 0 : PICTURE) | (still ? 0 : TIME) | (sky.night ? NIGHT : SUN) | ((weather?.state.rain ?? 0) > 0 ? RAIN : 0) | ((weather?.rained ?? 0) > 0 ? WET : 0)
      | (mainCull.indoors ? 0 : OUTSIDE) | (p.y - ground < 60 ? LOW : 0));
    // which of their instances the props, the street kit and the night lights keep: two comparisons a frame, a frustum
    // after a turn of half the margin or 8 m of travel; with props casting (or the shadow pass choosing its casters),
    // their shadows' reach too
    viewCull.update(camera, lighting && (q.shadowProps || q.shadowCull) && lighting.sun.castShadow && lighting.sun.intensity > 0 ? cullSun.copy(lighting.sun.position).normalize() : null);
    // the occlusion worker's last answer applied, and the camera sent to it when no request is in flight
    occlusion.update(camera, p.y - ground);
    // velocity from the camera itself (free flight, fly-to, bench rails): feeds the streaming prefetch
    if (dt > 0) {
      tmpV.subVectors(p, prevPos).divideScalar(dt);
      if (tmpV.lengthSq() > 4e6) tmpV.set(0, 0, 0);          // teleports are not velocity
      camVel.lerp(tmpV, 0.15);
    }
    prevPos.copy(p);
    streamT += dt;
    lastStreamPass = false;
    if (streamT > 0.25) {
      streamT = 0;
      lastStreamPass = true;
      const su = performance.now();
      streaming.update(camera, camVel, p.y - ground);
      streamCpuMs += (performance.now() - su - streamCpuMs) * 0.2;   // the 4 Hz pass (averaged over its last few)
      const R = streaming.loadRadius;
      sky.fog.near += (R * 0.38 - sky.fog.near) * 0.25;
      sky.fog.far += (R * 1.02 - sky.fog.far) * 0.25;
      shared.uFadeR.value += (R - shared.uFadeR.value) * 0.25;
    }
    streaming.pump();
    structures.update(camera, p.y - ground);
    // the night light around the camera: a strip a frame while it moves, nothing by day
    if (nightWin && shared.uNight.value > 0) nightWin.update(p.x, -p.z);
    // placed assets: which blocks' batches are in range, every eighth frame (one distance a batch, after 25 m of travel)
    scripts?.frame(dt);
    if (placedAssets && (frameNo & 7) === 0) placedAssets.update(p);
    // (the sea life: while the camera is in the water, the sea's or a body's, or low over a sea that is seen through (Quality.surf),
    // a few comparisons and its clock a frame; the place worker asked when it has moved or turned)
    const lake = plainFresh && !gpuSea && !ocean ? plainFresh.frame(p, ground, sNow) : NaN, inLake = p.y < lake;
    if (seaLife && !gpuSea && !ocean) {
      // (Low's and Medium's plain sheet: over low ground by the shore its shallows are seen into; how deep a fish shows is its own shader's, whatever bed it is over.
      // A lake's hides its fish but for those that leap)
      const fresh = lake === lake, top = fresh ? lake : shore?.level(null, p.x, p.z) ?? 0;
      seaLife.plainWater(top, sea.renderOrder, fresh);
      seaLife.update(p, sNow, p.y < top, camVel, fresh || (q.surf > 0 && sea.visible && ground < 3), -8, top, p.y - ground);
    } else if (seaLife) seaLife.update(p, sNow, !!gpuSea && ((gpuSea.on && gpuSea.ocean.camDepth > -0.3) || (!!gpuSea.inland?.on && gpuSea.inland.ocean.camDepth > -0.3)), camVel,
      // (seen through only while the sea is drawn at all and near its shore: over the dry city nothing is asked for)
      q.surf > 1 && !!gpuSea && ((gpuSea.on && gpuSea.ocean.visible && gpuSea.ocean.offShore(p.x, p.z) > -q.seaLife) || (!!gpuSea.inland?.on && gpuSea.inland.ocean.visible)), gpuSea?.bedCull, gpuSea?.ocean.tide, p.y - ground);
    // (and in the frame the view's choice changes: its city poles are chosen by it, src/render/viewCull.ts)
    if (powerLines && ((frameNo & 7) === 4 || powerLines.viewStale)) powerLines.update(p);
    // the railway: where each train is on its timetable (the scene's clock) or as it is driven, the stations, what stands by the track
    if (rail) { railWalker?.(); rail.update(sNow + railShiftMs, camera, dt); cabHud?.update(dt); railPlay?.frame(dt); }
    // the flagmen: who is wanted (twice a second), the shut crossings (four times), each one's step (src/rail/flagmen.ts)
    flagmen?.update(sdt, (sNow + railShiftMs) / 1000, camera);
    // the animals: the camera to their worker, its lists to the GPU; none near: a few comparisons (src/animals/animals.ts)
    animals?.update(camera, sdt, p.y - ground);
    // the track: the pieces in range regathered when the camera has moved 4 m
    track?.update(p, p.y - ground);
    // traffic signals: the clock (one add), and the heads in range (one distance test; regathered every 60 m of travel)
    signals?.tick(sdt);
    signalHeads?.update(p.y - ground, q.roadMaxAgl);
    signalPoles?.update(p.y - ground, q.roadMaxAgl);
    // street life: two uniforms a frame, a step message to its worker every 50 ms of game time
    // (who sells and buys at the stands round the camera: told when they change, src/render/trade.ts crowd)
    // (the railway's stations' own with them, before them: src/rail/stations.ts crowd)
    if (life && q.tradePeople > 0) {
      const x = camera.position.x, y = -camera.position.z, c = trade?.crowd(x, y, Math.min(q.trade, q.peopleRadius)) ?? null, h = rail?.stations.crowd(x, y, q.peopleRadius, seaHour()) ?? null;
      const told = !!h && (h.length > 0 || waitersNow.length > 0); if (c) sellersNow = c; if (h) waitersNow = h;
      // (the trains' passengers: their seats once, the stations' plans with who stands there; src/rail/city.ts, wasm/accra-sim board.rs)
      if (rail && q.passengers > 0) {
        if (!life.riding && life.ready) { const R = rail; life.board(q.passengers, R.places(), null); life.riding = { at: R.carried, fill: () => R.fillAboard(q.peopleRadius), car: (k, i, m) => R.aboardCar(k, i as 0 | 1, m), doors: (d) => R.stations.asked(d) }; }
        if (life.riding && rail.stations.plans) { life.board(q.passengers, null, rail.stations.plans); rail.stations.plans = null; }
      }
      if (c || told) { const all = new Float32Array(waitersNow.length + sellersNow.length); all.set(waitersNow); all.set(sellersNow, waitersNow.length); life.setStands(all); }
    }
    // (the goods on their heads, once the stands' models and the people are both in; the stations the porters go to, again
    // each two kilometres)
    if (life && trade && q.hawkers > 0 && tradeLoads === undefined && trade.stuff && life.carriers) tradeLoads = TradeLoads.create(trade, life);
    // (and what those who drink at the bars hold)
    if (life && trade && heldDrinks === undefined && trade.stuff && life.drinkers) heldDrinks = HeldDrinks.create(trade, life, q.drinksReal > 0);
    if (life && trade && q.hawkers > 0 && trade.total > 0 && Math.hypot(camera.position.x - portersX, camera.position.z - portersZ) > 2000) {
      portersX = camera.position.x; portersZ = camera.position.z;
      life.setPorters(trade.porters(portersX, -portersZ));
    }
    // (nothing is behind a wall that may be out of the view: with the editor open, or the buildings hidden)
    solidWalls.off = api.editor?.open === true || !city.shown('buildings');
    life?.update(dt, signals?.time ?? 0, p.y - ground, camVel, sky.night, still, (sNow + railShiftMs) / 1000);
    uiFrame?.(dt);
    // what is placed all over the city in copies: each store's lists made again when its chunks, the view or the levels are due (src/core/scene/copies.ts)
    fillCopies(p);
    // the road signs: sorted near and far when the chunks change or the camera has moved 20 m
    roadSigns?.update(p.x, -p.z);
    gates?.update(p.x, -p.z);
    if (warmFracture?.()) warmFracture = null;
    // (the waste bins: their lists chosen again in Rust when the chunks or the view change or the camera has moved 8 m)
    // (and the clock for the flies and roaches, moved in their shader)
    wasteBins?.update(camera.position, sNow / 1000);
    // (the selling points: likewise; who is out goes by the hour, the night being half past eight in the evening)
    if (trade) { const sd = (lighting?.sun ?? sky.sun).position; trade.update(camera.position, sky.night ? 20.5 : timeOfDayFromSun(sd.x, sd.y, sd.z, false) * 24); }
    // (the advert stands: likewise, in Rust)
    // (the telecom masts: likewise)
    masts?.update(camera, renderer);
    powerLines?.grid?.update(camera, renderer);
    // (the aerials: their lists chosen again when the chunks or the view change or the camera has moved 8 m)
    aerials?.update(camera, renderer);
    // (the balconies: their lists chosen again when the chunks or the view change or the camera has moved 8 m)
    balconies?.update(p.x, -p.z, p.y);
    // vegetation: its light and time uniforms; the instance lists only when the camera has moved or turned enough
    if (!covered) veg?.update(camera, p.y - ground, sdt);
    // the fallen leaves: the camera, the wind and the vehicles near to their worker, its lists back to the GPU
    if (!covered) leaves?.update(camera, sdt, p.y - ground, sNow / 1000);
    // grass blades: a few uniforms; the field under them when the camera has moved far enough or the city changed
    sandMap?.update(p);
    if (beach && sandNear) { const sand = bySand = sandNear.update(p.x, -p.z, p.y - ground); touchers?.update(p.x, p.z, sand, terrainR!.u.uTide.value); beach.update(p, sand); }
    turfMap?.update(p);                              // (the patches' map, when the camera has left its middle)
    if (!covered) grass?.update(camera, p.y - ground);
    shared.uGrass.value.x = sNow / 1000;            // the grass's wind (terrain, lawns, blades)
    grassWindSync();                                 // (the one wind into the grass's shaders, on a change)
    if (q.rainLook > 0) terrainR?.setRain(weather?.state.rain ?? 0);
    weather?.roof(cityMall?.roof ?? heroHome?.roof ?? null);
    weather?.update(camera, sdt, sNow);              // rain's three uniforms, the wet, the dust on the haze, a flash
    if (q.rainWet > 0 && weather) rainFrame(weather.state.rain, weather.rained, sNow / 1000, camera.position, sdt);
    // the flags: the wind (the one, src/core/wind.ts) and the clock a frame; their levels chosen again when the camera
    // has moved 4 m
    if (flags) flags.update(camera.position, wind.from, wind.speed, sNow / 1000);
    // (the main character's clothes: the same wind, over the ground, for src/game/draw.ts to take his speed from)
    if (q.heroCloth > 0) windVelocity2(heroWorldWind);
    // ambient sound: five times a second, who is heard and from which side (the audio thread does the rest)
    if (ambience && now - soundAt > 200) {
      soundAt = now;
      const m = camera.matrixWorld.elements, sd = (lighting?.sun ?? sky.sun).position;
      ambience.weather(weather?.state.rain ?? 0, wind.speed);
      ambience.flies(wasteBins?.swarm(p) ?? null);
      ambience.within(cityMall?.inside && mallPlay?.roofed !== false ? 0.75 : heroHome?.inside ? 0.6 : 0);
      ambience.update({ x: p.x, y: p.y, z: p.z, rx: m[0], rz: m[2] }, timeOfDayFromSun(sd.x, sd.y, sd.z, sky.night));
    }
    // buoyancy: twenty times a second, what floats is sampled on the sea's waves in the place worker, and the boats near the
    // camera are handed to the sea, which is not drawn in them (src/render/water/floats.ts)
    // (and the camera may dive while gpuocean is the sea: Quality.underwater)
    // (or under the plain sheet: Quality.plainUnder)
    cam.dive = gpuSea !== null ? gpuSea.on && gpuSea.dive : plainUnder !== null && sea.visible;
    cam.waterFloor = gpuSea?.inland?.on ? inlandFloor : null;
    // (by the clock their program has, uGrass.x: by another, which ran on while the picture was held, the sea was kept out of where a
    // boat had not yet got to)
    floods?.frame(still ? 0 : dt, sNow / 1000, p);
    floats?.frame(sNow, still, placedAssets, gpuSea, p, gpuSea ? 0 : shore?.level(null, p.x, p.z), still ? 0 : dt);
    // effects: the clock a frame; the wind, the night and the blocks in range every eighth frame
    if (fx) fx.update(p, sNow, wind.speed, wind.from, frameNo);
    roadUniforms.uTime.value = sNow / 1000;
    updateRoadOrigin(roadUniforms, camera);
    sky.follow(camera);
    placePlainSea(sea, p.x, p.z);
    if (q.surf > 0 && sea.visible) plainSeaWeather(sea, weather?.sunShare ?? 1, weather?.state.rain ?? 0);
    if (shore) {
      shore.tide(sdt, seaHour(), gpuSea, p.x, p.z);
      if (life) life.sea = shore.stands;
      if (shore.low && sea.visible) { const a = ((wind.from + 180) * Math.PI) / 180; shore.low.update(sea, sdt, p.x, p.z, wind.speed, Math.sin(a), -Math.cos(a)); }
      shore.frame(gpuSea);
    }
    if (terrainR) {
      terrainR.u.uRoadNear.value = p.y - ground < q.roadMaxAgl ? q.roadRadius : 0;
      // the sea bed under a drawn sea is not drawn (the GLSL ocean's troughs dip lower than the other two)
      // (and with gpuocean only while it finds sea in view: what its look misses then still has a bed)
      // (and not with the camera under the water: the bed is what it sees)
      // (the Sea's parts hidden in the editor: no water, the bed shows dry; no bed, none is drawn)
      if (!seaShow.bed) terrainR.setSeaCull(-0.05);
      else terrainR.setSeaCull(seaCull && seaShow.water && p.y > 1 && (gpuSea ? gpuSea.on && gpuSea.ocean.visible : (ocean?.mesh ?? sea).visible) ? (gpuSea ? gpuSea.bedCull : ocean ? -1.6 : shore?.low ? -6 : -1) : -Infinity);
      camera.updateMatrixWorld();
      const tu = performance.now();
      terrainR.update(camera, p.y - ground, groundPieces);
      terrainCpuMs += (performance.now() - tu - terrainCpuMs) * 0.05;
    }
    lighting?.update(p.y - ground);
    if (eye) { const was = eye.k, m = camera.matrixWorld.elements, k = eye.update(p.x, -p.z, p.y, -m[8], m[10], -m[9], sdt, !sky.night); if (k !== was) { if (lighting) lighting.post.setEye(k); else renderer.toneMappingExposure = sky.exposure * k; } }
    // the water features: their light and clock a frame, their pools' ripples where one is in view (nothing else runs
    // with none in view: the system's own culling)
    if (fountains && !covered) {
      const L = featureLight, sun = lighting?.sun ?? sky.sun;
      L.sunDir.copy(sun.position).normalize();
      L.sunCol.copy(sun.color).multiplyScalar(sun.intensity);
      L.skyCol.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.42);
      L.groundCol.copy(sky.hemi.groundColor).multiplyScalar(sky.hemi.intensity * 0.3);
      L.night = sky.night ? 1 : 0;
      windVelocity2(L.wind);
      fountains.update(sdt, L);
    }
    // (a heavy sky takes the sun in: after the lighting has set it this frame)
    // (Low and Medium, which have no lighting of their own: from the hour's light, on the sky's own sun)
    if (weather && lighting) weather.overcastLight(lighting.sun, sky.hemi, sky.night, sdt);
    else if (weather && q.rainLook > 0) { [sky.sun.intensity, sky.hemi.intensity] = sky.lit; weather.overcastLight(sky.sun, sky.hemi, sky.night, sdt); }
    // (no sun through a rain cloud, no sun's shadow under the street's and the game's things: gone from half the rain on)
    if (weather && q.rainWet > 0) castSun.value = Math.max(0, (weather.sunShare - 0.3) / 0.7);
    if (seaShow.water) { sea.layers.enable(0); ocean?.mesh.layers.enable(0); } else { sea.layers.disable(0); ocean?.mesh.layers.disable(0); }
    if (ocean?.mesh.visible && seaShow.water && !covered) ocean.update(sdt, camera, lighting?.sun ?? sky.sun);
    let inlandFrame: GpuInland | null = null;
    if (gpuSea && !covered) {
      if (gpuSea.ocean.failed) {
        // the WebGPU device was lost (the GPU process restarted, the machine slept): the plane while a new one is made
        if (gpuSea.on) sea.visible = true;
        terrainR?.setWaterMark(false);
        gpuSea.dispose();
        gpuSea = null;
        if (now - seaUpAt > 60000) seaRestarts = 0;
        if (seaRestarts++ < 4) setTimeout(() => startGpuSea(), 1000);
        else seaNote = 'plain water: the water keeps losing its WebGPU device (reload to try again)';
      } else {
        if (!gpuSea.on) gpuSea.pass.enabled = false;
        // (the inland water's mark only on a frame the pass reads it: below)
        terrainR?.setWaterMark(false);
        // (the sea and the inland water are drawn each on its own: either can be hidden without the other)
        const inl = gpuSea.inland;
        if (gpuSea.on || inl?.on) {
        // gpuocean's night is a sun below the horizon (its moon rises opposite); the game's is a look on the same sun
        const sd = seaSun.copy((lighting?.sun ?? sky.sun).position).normalize();
        if (sky.night) sd.set(-sd.x, -sd.y, -sd.z);
        renderer.getDrawingBufferSize(seaSize);
        // the sea reflects the sky the game shows: the dome's colours (the volumetric sky keeps them up to date)
        const du = (sky.mesh.material as THREE.ShaderMaterial).uniforms;
        seaSky.top = du.uTop.value as THREE.Color; seaSky.horizon = du.uHorizon.value as THREE.Color; seaSky.glow = sky.night ? 0 : 0.18;
        // (eased down to the night's from a sun 8° up: the game's land goes nearly black, and gpuocean's foam and bed keep
        // close to half of a day's light. At 0.4 of it the wash glowed white beside a black beach, 22 Dec 2026)
        const day = sky.night ? 0 : Math.min(1, Math.max(0, (sd.y + 0.07) / 0.21));
        const gain = gpuSea.pass.gain = gpuSea.gain * (gpuSea.nightGain + (1 - gpuSea.nightGain) * day * day * (3 - 2 * day));
        // (whether any of the sea is to be seen past the city: Quality.seaHide)
        if (gpuSea.ocean.hidden) {
          const boxes = gpuSea.ocean.seaBoxes(camera);
          if (boxes && seaSeen) seaSeen.set(boxes);
          else if (boxes) {
            const s = seaSeen = new SeaSeen(renderer.getContext() as WebGL2RenderingContext, camera, boxes);
            if (scene.userData.nightLights) s.mesh.layers.set(NO_PROBE_LAYER);   // (a question for the main view: every reflection's face drew its 157,000 triangles again)
            void renderer.compileAsync(s.mesh, camera, scene).then(() => { scene.add(s.mesh); });
          }
          seaSeen?.update(!gpuSea.on || mainCull.blind || mainCull.indoors || gpuSea.ocean.bySea(camera));   // (from within a building with no way out in the picture nothing is asked: it is not seen)
        }
        if (gpuSea.on) {
          gpuSea.ocean.gain = gain;
          // (the surroundings in it only within 400 m of the water: from higher a building's reflection is a few pixels)
          gpuSea.ocean.env = gpuSea.env && p.y < 400;
          gpuSea.weather(weather?.sunShare ?? 1, weather?.state.rain ?? 0);      // (the new look: Quality.surf)
          gpuSea.ocean.render(sdt, camera, sd, seaSky, seaSize.x, seaSize.y);
          gpuSea.pass.enabled = gpuSea.ocean.visible || (seaShow.under && gpuSea.ocean.camDepth > -0.2);
          gpuSea.pass.bare = !seaShow.water;
          // (under the sea: the view from inside the water; the sun's level as gpuocean keys its murk off it)
          // (and the bed's caustic web, seen from in the water)
          if (terrainR) {
            const pr = gpuSea.ocean.params as unknown as { uwCaustics: number }, inWater = gpuSea.ocean.camDepth > 0 && seaShow.water && q.surf < 2;      // (with the new look the net is laid on all there is, the hulls too: src/render/gpuocean/surfGlsl.ts)
            terrainR.u.uCaust.value.set(inWater ? pr.uwCaustics * (sky.night ? 0.03 : Math.max(0.1, Math.min(1, sd.y * 2.5))) : 0, (sNow / 1000) % 1000);
          }
          gpuSea.pass.look = gpuSea.ocean.lookIn;
          gpuSea.pass.bed = gpuSea.ocean.tide - terrain.heightAt(p.x, -p.z);
          gpuSea.pass.under(gpuSea.ocean.camDepth, gpuSea.ocean.params as unknown as Parameters<typeof gpuSea.pass.under>[1], sky.night ? 0.03 : Math.max(0.1, Math.min(1, sd.y * 2.5)), gpuSea.ocean, seaShow);
          // (the surroundings in the sea: marched in the pass only while switched on and drawn)
          gpuSea.pass.env(gpuSea.ocean.envDrawn);
          gpuSea.shallows();
          if (q.shoreWater > 0) wade(gpuSea);
          if (gpuSea.ocean.auxBytes !== seaAuxBytes) { memory.remove('oceanAux', seaAuxBytes); seaAuxBytes = gpuSea.ocean.auxBytes; memory.add('oceanAux', seaAuxBytes); }
        }
        // the inland water: a second frame, which the terrain lays on its own water
        let underInland = false, inlandEnv = false, inlandAmt = 1;
        gpuSea.pass.seaOn = gpuSea.on && gpuSea.ocean.visible;
        if (inl?.on) {
          inl.ocean.gain = gain;
          // (the surroundings in it: the look worn says, a body's own; else the Water bodies group's switch; not from
          // high up, nor from under it)
          const worn = inl.looks.table[inl.looks.look] as unknown as { reflEnv?: number; reflEnvAmt?: number };
          inl.ocean.env = (worn.reflEnv !== undefined ? worn.reflEnv > 0.5 : inl.env) && p.y < 400 && inl.ocean.camDepth < -0.2;
          inlandAmt = worn.reflEnvAmt ?? inl.envAmount;
          inl.ocean.render(sdt, camera, sd, seaSky, seaSize.x, seaSize.y);
          inl.looks.update(sdt);
          if (inl.ocean.visible) inlandFrame = inl;
          // (the camera under it, where a body lets it: its frame and murk are laid as the sea's are, from its level)
          if (inl.ocean.visible && inl.ocean.camDepth > -0.2) {
            underInland = true;
            inlandFrame = null;
            gpuSea.pass.source(inl.ocean.texture, inl.scene.levelAt(p.x, p.z));
            gpuSea.pass.under(inl.ocean.camDepth, inl.ocean.params as unknown as Parameters<typeof gpuSea.pass.under>[1], sky.night ? 0.03 : Math.max(0.1, Math.min(1, sd.y * 2.5)), inl.ocean);
            gpuSea.pass.env(false);
            gpuSea.shallows(false);
            gpuSea.pass.seaOn = true;
            gpuSea.pass.enabled = true;
          }
          // (the surroundings in the inland water: the terrain marks the pixels it lays the frame on, the sea's pass
          // reflects into them, so it runs for them even with no sea in view)
          inlandEnv = inlandFrame !== null && inl.ocean.envDrawn;
          if (inlandEnv) gpuSea.pass.enabled = true;
          if (inl.ocean.auxBytes !== inlandAuxBytes) { memory.remove('oceanAux', inlandAuxBytes); inlandAuxBytes = inl.ocean.auxBytes; memory.add('oceanAux', inlandAuxBytes); }
        }
        if (!underInland) gpuSea.pass.source(null);
        // (the sea life's plankton: the surface over the camera, the water's murk)
        if (seaLife) seaLife.water(underInland ? inl!.scene.levelAt(p.x, p.z) : 0, (underInland ? inl!.ocean.params : gpuSea.ocean.params) as unknown as Parameters<SeaLife['water']>[1], underInland);
        gpuSea.pass.envInland(inlandEnv ? () => inl!.ocean.auxTexture : null, inl?.levelTex ?? null, inl?.levelRect ?? null);
        gpuSea.pass.envAmount(gpuSea.envAmount, inlandAmt);
        // (whoever swims or floats in it, through its water: gpuocean/lakeThings.ts; near it only)
        const lakeY = q.lakeThings > 0 && inlandFrame !== null ? lakeLevel.at(inl!.scene, p, camera.matrixWorld) : NaN;
        if (lakeY === lakeY) gpuSea.pass.enabled = true;
        gpuSea.pass.lake(lakeY === lakeY ? lakeTex : null, inl?.ocean.gain, inl?.ocean.params as unknown as LakeWater, lakeY);
        terrainR?.setWaterMark(inlandEnv);
        }
      }
    }
    beach?.wash(p, roadUniforms.uOrigin.value, bySand);      // (the sand, wet as far as this frame's waves: after the sea)
    // (without it the terrain paints the inland water itself; with gpuocean running it never does: its bed only; nor
    // where the editor hides the flat surface: inlandWater)
    terrainR?.setWaterOwned(gpuSea !== null || inlandBed || inLake);
    terrainR?.setWater(inlandFrame ? inlandFrame.ocean.texture : null, seaSize.x, seaSize.y, inlandFrame?.ocean.gain ?? 1, camera);
    game?.told();
    gpuTimer.begin();
    const r0 = performance.now();
    // (without the lighting the main view is this one render: the occlusion's hidden objects are left out of it)
    // the local lights chosen for this view and sent (one wasm call, one upload: src/render/lights)
    // (the stands' lamps, told again when the camera has gone 20 m: src/render/trade.ts)
    if (cityMall) { mallPlay?.frame(sdt); cityMall.frame(camera, sdt, sky.night ? 20.5 : seaHour()); if (lighting) lighting.indoors = cityMall.inside; }
    heroHome?.frame(camera, sdt, shared.uNight.value);
    if (casting && trade) { const l = trade.lamps(camera.position.x, -camera.position.z, sky.night); if (l) casting.set('trade', l); }
    if (localLights) {
      localLights.time = sNow / 1000; localLights.hour = sky.night ? 20.5 : seaHour();
      localLights.frame(camera, sky.night, signals?.time ?? 0, signals?.amber ?? 3);
      // (the few shadows of placed lights that have to be drawn anew: none on most frames)
      if (!covered) localLights.drawShadows(scene, camera);
    }
    if (!covered) {
      // (Adam's people round the render: each figure's pose sent and its hair by the camera, then put back)
      flagmen?.beforeRender(camera);
      if (q.surf > 0) weather?.over(gpuSea?.pass ?? null);      // (the rain on top of the sea's frame, not under it)
      const dipped = plainUnder?.begin(p, inLake ? lake : gpuSea || ocean || !sea.visible ? -1e9 : shore?.level(null, p.x, p.z) ?? 0, sNow / 1000, weather?.sunShare ?? 1, inLake);
      if (terrainR) plainUnder?.bed(terrainR, gpuSea !== null || inlandBed || inLake);
      submerged = dipped || (gpuSea !== null && gpuSea.on && (gpuSea.ocean.camDepth > 0 || (gpuSea.inland?.on === true && gpuSea.inland.ocean.visible && gpuSea.inland.ocean.camDepth > 0)));
      weather?.under(submerged);
      const lakes = inLake && inlandSurf?.visible ? inlandSurf : null;
      if (lakes) lakes.visible = false;   // (its sheet lies where the surface from below does)
      firstDraws.frame();
      if (lighting) lighting.render(sdt);
      else { localLights?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); localLights?.bind(false); }
      plainUnder?.end();
      if (lakes) lakes.visible = true;
      flagmen?.afterRender();
    }
    // the editor's gizmo, outlines and handles over the finished frame (in the scene the sea's composite painted over
    // them): nothing while the editor is shut (it shows the overlay while editing)
    if (!covered && overlay.visible && overlay.children.length) {
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(overlay, camera);
      renderer.autoClear = ac;
    }
    renderCpuMs += (performance.now() - r0 - renderCpuMs) * 0.05;
    gpuTimer.end();
    gpuMemMax = Math.max(gpuMemMax, memory.total() / 1048576);
    if ((frameNo++ & 1) === 0) { labels.muted = cityMall?.inside === true || heroHome?.inside === true; labels.update(camera, p.y - ground); }   // (no names of the city through a building's walls)

    if (!loaded) {
      const s = streaming.stats();
      setProgress(0.35 + 0.65 * Math.min(1, s.ready / Math.max(8, s.ready + s.queued + s.inFlight)),
        `building the city… ${s.buildings.toLocaleString()} buildings`);
      if (terrainReady && macroReady && (streaming.idle(['buildings']) || now - loadStart > 12000)) {
        loaded = true;
        api.flyableMs = Math.round(performance.now());
        const mainBytes = performance.getEntriesByType('resource').reduce((a, e) => a + ((e as PerformanceResourceTiming).transferSize || 0), 0);
        api.flyableBytes = mainBytes + workerBytes + streaming.packBytes;
        streaming.held.clear();
        // (the yards are laid out round the selling points: told of them first, a fraction of a second after the rest)
        if (trade) {
          streaming.held.add('bdetail');
          void Promise.race([trade.cityIn, new Promise((r) => setTimeout(r, 8000))]).then(() => { streaming.held.delete('bdetail'); streamT = 1; });
        }
        streamT = 1;
        // (from here a draw may wait its turn; where first draws are slow, the loading screen stays until what follows has had its own)
        firstDraws.on = true;
        timings.firstDraws = firstDraws.drawn; timings.firstDrawsWaited = Math.round(firstDraws.waited); timings.firstDrawsLong = firstDraws.long; timings.firstDrawsLongWaited = Math.round(firstDraws.longWaited);
        // (not before the tools' pages, which wait for what they want themselves: `idle`)
        if (firstDraws.slow || !known) { firstDraws.many = 4; opening = now; }
        if (!opening || ((harness || params.get('ui') === '0') && params.get('loading') !== 'whole')) open();
        readyResolve();
      }
    } else if (opening) {
      const p = 0.5 * (1 - lateLeft / Math.max(1, lateAll)) + 0.5 * Math.min(1, firstDraws.drawn / Math.max(1, renderer.info.programs?.length ?? 1));
      setProgress((opened = Math.max(opened, p)), 'only the first time on this computer, and after an update: getting the city\'s materials ready…');
      if ((!lateLeft && now - firstDraws.lastNew > 700) || now - opening > 60000) {
        opening = 0; firstDraws.many = 0;
        if (!api.openMs) open();
        try { localStorage.setItem(readyKey, build); } catch { /* private mode */ }
      }
    }
    if (perf.due(dt)) {
      const s = streaming.stats(), r = s.layers.roads, d = s.layers.detail;
      perf.update(renderer.info, s, {
        preset: q.preset, flyable: api.flyableMs ? (api.flyableMs / 1000).toFixed(1) + ' s' : '…',
        roads: `${r.ready} chunks ${(r.tris / 1e6).toFixed(2)} M tris r ${(r.radius / 1000).toFixed(1)} km ${r.genMsAvg.toFixed(0)} ms/chunk`,
        detail: `${d.ready} chunks ${(d.tris / 1e3).toFixed(0)} k tris, ${props.count} props (${props.drawCalls} draws) ${d.genMsAvg.toFixed(0)} ms/chunk`,
        near: camera.near.toFixed(2) + ' m',
        hold: hold.status().note,
        ...(game?.running ? { game: game.note } : {}),
        terrain: terrainR ? `${terrainR.modeName} ${terrainR.nodes.join(' + ')} nodes ${(terrainR.triangles / 1e3).toFixed(0)} k tris` : '…',
        ...(life ? { life: ((l) => `${l.vehicles} vehicles ${l.people} people ${l.birds} birds, ${l.drawn} drawn in ${l.draws} draws, step ${l.stepMs} ms`)(life.stats()) } : {}),
      });
    }
    game?.kit.drawn(dt);
    const cpuMs = performance.now() - now;
    frameCpuMs += (cpuMs - frameCpuMs) * 0.05;
    // the render scale: this frame's time on the main thread, and one frame in eight a fence to time the GPU by (not a
    // frame still loading or just flyable, a streaming pass, a covered or frozen view)
    hold.end(cpuMs, !loaded || lastStreamPass || covered || still || now - (api.flyableMs ?? now) < 2000);
  });
}

/** ?debug: terrain exaggeration (debug only: roads and buildings keep true heights), curvature, LOD mode */
function debugPanel(api: AccraApi): void {
  const d = document.createElement('div');
  d.id = 'tdebug';
  d.className = 'panel';
  d.innerHTML = `<label>relief × <input id="dExag" type="range" min="1" max="6" step="0.5" value="1"> <span id="dExagV">1</span></label>
    <label><input id="dCurve" type="checkbox"> Earth curvature</label>
    <label>terrain LOD <select id="dMode"><option value="cdlod">CDLOD</option><option value="clipmap">clipmap</option></select></label>
    <label><input id="dHold" type="checkbox"> Hold the frame rate (render scale)</label>`;
  document.body.appendChild(d);
  const exag = d.querySelector('#dExag') as HTMLInputElement, curveBox = d.querySelector('#dCurve') as HTMLInputElement;
  const mode = d.querySelector('#dMode') as HTMLSelectElement;
  curveBox.checked = new URLSearchParams(location.search).get('curve') === '1';
  exag.addEventListener('input', () => { api.setTerrain({ exag: +exag.value }); (d.querySelector('#dExagV') as HTMLElement).textContent = exag.value; });
  curveBox.addEventListener('change', () => api.setTerrain({ curve: curveBox.checked }));
  mode.addEventListener('change', () => api.setTerrain({ mode: mode.value as TerrainMode }));
  const holdBox = d.querySelector('#dHold') as HTMLInputElement;
  holdBox.checked = api.frameHold.enabled;
  holdBox.addEventListener('change', () => api.frameHold.setEnabled(holdBox.checked));
  for (const el of [exag, curveBox, mode, holdBox]) el.addEventListener('keydown', (e) => e.stopPropagation());
}

main().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
