// The editor over a flat floor, with none of the city's systems: what a page needs to open it (src/editor/boot.tsx) where there is no
// city. Two pages do: a project of its own (project.html, ./main.ts) and the editor's own test page (playground/editor.html). The page
// says what its floor is, what lights it and what else it has (`dress`); a system it does not have is `nothing`, which takes any call and
// does nothing, so whatever asks for it goes on.
import * as THREE from 'three';
import { FreeCamera } from '../../camera/freecam';
import { MouseNav } from '../../camera/mouseNav';
import type { Quality } from '../../core/quality';
import { readResume } from '../../core/resume';
import { project } from '../../data/project';
import type { Manifest } from '../../data/manifest';
import type { WorldEdits } from '../../data/worldEdits';
import { initGround } from '../../gen/groundKernel';
import { TerrainSampler, type HeightGrid, type TerrainData } from '../../gen/terrainSampler';
import type { Bounds, Frame } from '../../geo/frame';
import type { GameLights } from '../../render/lights/gameLights';
import type { SharedUniforms } from '../../render/materials';
import type { Picker } from '../../render/picker';
import type { PlacedAssets } from '../../render/placedAssets';
import { setPlaceInit } from '../../render/placeWorker';
import type { EditStore } from '../../roads/edits';
import { packRoads } from '../../roads/roadIndex';
import { measureView, viewRect } from '../../ui/viewport';
import { boot } from '../boot';
import type { EditorGame } from '../game';
import type { EditorHost } from '../host';
import { roadIndex } from '../roadEdit';

/** a game system that is not on this page: any call gives it back, as a number it is 0, as a list it is empty */
const nothing: any = new Proxy(function () { /* nothing */ }, {
  get: (_, k) => (k === 'then' || k === 'toJSON' ? undefined
    : k === Symbol.toPrimitive ? (hint: string) => (hint === 'string' ? '' : 0)
    : k === Symbol.iterator ? [][Symbol.iterator].bind([])
    : k === 'length' || k === 'size' ? 0 : nothing),
  set: () => true,
  has: () => false,
  ownKeys: () => ['prototype'],
  apply: () => nothing,
  construct: () => nothing,
});

const never = (): Promise<never> => new Promise(() => { /* never */ });


export interface Stage { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; terrain: TerrainSampler; shared: SharedUniforms; canvas: HTMLCanvasElement }
export interface Dress {
  lights: GameLights;
  night(): boolean;
  setNight(on: boolean): void;
  /** the systems it has, over the ones that are not here */
  own?: Partial<EditorHost>;
  /** the drawer of placed things, once it is made */
  placed?(p: PlacedAssets): void;
  /** before each picture, and the picture itself where drawing the scene is not all of it */
  frame?(dt: number): void;
  draw?(): void;
}
export interface Bare {
  q: Quality; frame: Frame; manifest: Manifest; dataRoot: string;
  /** the floor's height (m), and whether there is floor at a place (none said: everywhere) */
  level: number; floorAt?(x: number, y: number): boolean;
  /** placed things cast shadows */
  shadows: boolean;
  worldEdits: WorldEdits; cityEdits: EditStore; game: EditorGame;
  dress(s: Stage): Dress;
}

export async function openBare(o: Bare): Promise<void> {
  const { q, frame, manifest, dataRoot, level, worldEdits, cityEdits } = o;
  await initGround();
  const flat = (b: Bounds, res: number): HeightGrid => {
    const w = Math.ceil((b[2] - b[0]) / res), h = Math.ceil((b[3] - b[1]) / res);
    return { data: new Uint16Array(w * h).fill(level * 10), w, h, bounds: b, res };
  };
  const ground: TerrainData = { detail: flat(frame.detail, 250), ring: flat(frame.ring, 2000), hOffset: 0, hStep: 0.1 };
  const terrain = new TerrainSampler(ground);
  setPlaceInit(() => ({ terrain: ground, classes: null, frame: { detail: frame.detail, chunk: frame.chunk, chunksX: frame.chunksX, chunksY: frame.chunksY }, dataRoot }));
  // (the city's roads as the editor knows them: none, and never asked for)
  roadIndex.set(packRoads({ names: [], ways: [] }));
  roadIndex.load = roadIndex.reload = () => Promise.resolve();

  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = false;
  const scene = new THREE.Scene(), overlay = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 90000);
  const resize = (): void => {
    measureView(canvas);
    camera.aspect = viewRect.w / viewRect.h;
    camera.updateProjectionMatrix();
    renderer.setSize(viewRect.w, viewRect.h, false);
  };
  resize();
  addEventListener('resize', resize);

  // (the floor alone is hit, where there is any: no draw, no read back)
  const ray = new THREE.Raycaster(), at = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level);
  const pick = (x: number, y: number): THREE.Vector3 | null => {
    at.set(((x - viewRect.x) / viewRect.w) * 2 - 1, 1 - ((y - viewRect.y) / viewRect.h) * 2);
    camera.updateMatrixWorld();
    ray.setFromCamera(at, camera);
    const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
    return p && (o.floorAt?.(p.x, -p.z) ?? true) ? p : null;
  };
  const cam = new FreeCamera(camera, terrain, frame.ring);
  const nav = new MouseNav(cam, canvas, { pick: (_: THREE.PerspectiveCamera, x: number, y: number) => pick(x, y) } as Picker, terrain);
  cam.set(readResume()?.pose ?? cam.viewOf(0, 0, 20, 25, 60));

  // (what is placed from the Assets window is drawn, by the game's own code, fetched with the first of it)
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 5000 }, uWet: { value: 0 },
    uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
  let placed: PlacedAssets | null = null, making: Promise<PlacedAssets> | null = null, tick = 0;
  const assets = (): Promise<PlacedAssets> => (making ??= import('../../render/placedAssets').then((m) => {
    m.registerAssetFiles(worldEdits.data.assetFiles ?? []);
    placed = new m.PlacedAssets(scene, renderer, camera, terrain, shared, q.placedAssets, o.shadows, q.kitTex, false, q.assetLods);
    on.placed?.(placed);
    return placed;
  }));

  let hook: ((dt: number) => void) | null = null, fps = 0, labels = false;
  const on = o.dress({ renderer, scene, camera, terrain, shared, canvas });
  const own: Partial<EditorHost> = {
    // (said, or the stand-in below would answer for it, and Save would do nothing)
    ...{ saveAlone: undefined },
    renderer, scene, overlay, camera, canvas, q, frame, manifest, terrain, cam, nav, worldEdits, cityEdits, resize, pick,
    dataRoot, placedAssets: assets, worldLoaded: Promise.resolve(), places: [], bookmarks: [], landmarks: [],
    lighting: null, lights: on.lights, localLights: null, shared, around: () => null, flags: null, signs: null, landmarkFlags: null, barLights: null, ambience: null,
    streetBits: { props: nothing, gates: null, bins: null, trade: null, signals: () => null, heads: () => null, setBoards: () => {} },
    fountains: () => Promise.resolve(null), rivers: () => Promise.resolve(null), groundPaint: () => Promise.resolve(null),
    // (made the first time asked in the game, and never here: what waits for them waits)
    seaLife: never, powerLines: never, tunnels: never, fx: never,
    groundClassAt: () => null, groundClassGrid: () => null, sculptAtlas: () => null, terrainR: () => null, gpuSea: () => null,
    beach: () => null, floods: () => null, seaShape: () => null, ocean: () => null, turf: () => null, grass: () => null,
    life: () => null, veg: () => null, leavesAt: () => false, hour: () => 12, shapeSeaBed: () => Promise.resolve(),
    seaPlane: () => sea, poles: { set: () => {}, describe: () => '' } as unknown as EditorHost['poles'],
    flyTo: (x, y, agl = 170, back = 450) => cam.flyTo(cam.viewOf(x, y, (-cam.yaw * 180) / Math.PI, agl, back)),
    flyToTrain: () => false, railNow: () => null, rail: () => Promise.resolve(null),
    night: () => on.night(), setNight: (v) => on.setNight(v),
    labelsOn: () => labels, setLabels: (v) => { labels = v; },
    reloadHere: (set) => { const u = new URL(location.href); set(u); location.assign(u); },
    readout: () => {
      const p = camera.position, ll = frame.toLatLon(p.x, -p.z);
      return { agl: p.y - level, speed: cam.flySpeed, fps, buildings: 0, totalBuildings: 0, lat: ll.lat, lon: ll.lon, place: project().id ? project().name : 'Nothing loaded', area: '', detail: [], notes: [] };
    },
    setFrameHook: (f) => { hook = f; },
    cityLayerStats: () => ({ chunks: 0, tris: 0, items: 0, props: 0, mb: 0, shown: true }),
    gameCamera: { get: () => null, set: () => {}, on: () => () => {} }, game: () => null, mall: () => null,
    ...on.own,
  };
  const sea = new THREE.Mesh();
  const host = new Proxy(own as EditorHost, { get: (h, k) => (k in h ? h[k as keyof EditorHost] : nothing) });

  const api: Parameters<typeof boot>[1] = {};
  (window as unknown as { __accra: unknown }).__accra = api;
  cam.onKey = (code) => { if (code === 'KeyT') void api.editor?.setOpen(!api.editor.open); };
  boot(host, api, o.game);
  await api.editor!.setOpen(true);

  // (what the saved world has placed: drawn as the page opens, as the game does; the drawer is fetched only if there is any)
  const stands = worldEdits.data.assets;
  if (q.placedAssets > 0 && stands?.length) assets().then((d) => d.set(stands)).catch((e: unknown) => console.error('placed assets', e));

  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    cam.update(dt);
    hook?.(dt);
    if (placed && (tick++ & 7) === 0) placed.update(camera.position);
    on.frame?.(dt);
    renderer.clear();
    if (on.draw) on.draw(); else renderer.render(scene, camera);
    if (overlay.visible) { renderer.clearDepth(); renderer.render(overlay, camera); }
  });
}
