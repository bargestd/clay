// The editor's UI on nothing (playground/editor.html, dev only; Kobina, 26 Dec 2026: "only load a blank canvas (no map,
// building, NOTHING) to test the UI"). The editor itself is the real one (src/editor/boot.tsx), with a host made here in
// place of main.ts's: a flat floor, a camera and the editor's own overlay. A game system that is not here is `nothing`,
// which takes any call and does nothing, so its rows and panels open, and what they set is not seen in the view.
// The page reloads only when a file it loaded itself changes (the dev server tells every open page to reload for any
// file that any of them uses: the game's are let pass here).
// Nothing leaves the page: the edits start empty, Save keeps none, and requests that write to the dev server are refused.
//   ?q=<preset>&qset=...   as in the game
import * as THREE from 'three';
import '../style.css';
import { FreeCamera } from '../camera/freecam';
import { MouseNav } from '../camera/mouseNav';
import { getQuality } from '../core/quality';
import { fetchJson, type Manifest } from '../data/manifest';
import { WorldEdits } from '../data/worldEdits';
import { boot } from '../editor/boot';
import type { EditorHost } from '../editor/host';
import { readResume } from '../editor/resume';
import { roadIndex } from '../editor/roadEdit';
import { packRoads } from '../editor/roadIndex';
import { initGround } from '../gen/groundKernel';
import { TerrainSampler, type HeightGrid, type TerrainData } from '../gen/terrainSampler';
import { Frame, type Bounds } from '../geo/frame';
import { GameLights } from '../render/lights/gameLights';
import type { SharedUniforms } from '../render/materials';
import type { Picker } from '../render/picker';
import type { PlacedAssets } from '../render/placedAssets';
import { setPlaceInit } from '../render/placeWorker';
import { EditStore } from '../roads/edits';
import { measureView, viewRect } from '../ui/viewport';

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

/** the city's own lists, which the editor reads for its rows and its search: empty here (null: not there) */
const CITY: Record<string, unknown> = {
  'places.json': [], 'bookmarks.json': [], 'landmarks.json': [], 'names.json': { v: 1, cats: [], pts: [], roads: [] }, 'water.json': { bodies: [] },
  'rail/routes.json': { routes: [] }, 'ways-baked.json': {}, 'ways-edit.json': { names: [], ways: [] }, 'ground/grass_patches.bin': null,
};

const send = window.fetch.bind(window);
window.fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  // (no live roads here: each asking is answered as one a newer has taken the place of, which the editor passes over)
  if ((input instanceof Request ? input.url : String(input)).includes('/__roadlive')) return Promise.resolve(new Response('{"superseded":true}\n'));
  if (method === 'GET' || method === 'HEAD') {
    const file = /\/data\/[^/]+\/+([^?]+)/.exec(input instanceof Request ? input.url : String(input))?.[1];
    return file && file in CITY ? Promise.resolve(CITY[file] === null ? new Response(null, { status: 404 }) : Response.json(CITY[file])) : send(input, init);
  }
  console.info(`not sent from this page: ${method} ${input instanceof Request ? input.url : String(input)}`);
  return Promise.resolve(new Response('{"ok":false,"error":"nothing is written from this page"}', { status: 403, headers: { 'Content-Type': 'application/json' } }));
};

import.meta.hot?.on('vite:beforeFullReload', (m) => {
  const file = m.triggeredBy, loaded = (window as unknown as { __loaded: Set<string> }).__loaded;
  if (!file || [...loaded].some((p) => p.length > 1 && file.endsWith(p))) return;
  // (Vite's client passes over a reload that is for another page)
  m.path = '/another-page.html';
});

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search), q = getQuality(params);
  const [manifest] = await Promise.all([fetchJson<Manifest>('manifest.json'), initGround()]);
  const frame = new Frame(manifest.frame);
  const level = 10;
  const flat = (b: Bounds, res: number): HeightGrid => {
    const w = Math.ceil((b[2] - b[0]) / res), h = Math.ceil((b[3] - b[1]) / res);
    return { data: new Uint16Array(w * h).fill(level * 10), w, h, bounds: b, res };
  };
  const ground: TerrainData = { detail: flat(frame.detail, 250), ring: flat(frame.ring, 2000), hOffset: 0, hStep: 0.1 };
  const terrain = new TerrainSampler(ground), dataRoot = `${import.meta.env.BASE_URL}data/v1/`;
  setPlaceInit(() => ({ terrain: ground, classes: null, frame: { detail: frame.detail, chunk: frame.chunk, chunksX: frame.chunksX, chunksY: frame.chunksY }, dataRoot }));
  // (the city's roads as the editor knows them: none, and never asked for)
  roadIndex.set(packRoads({ names: [], ways: [] }));
  roadIndex.load = roadIndex.reload = () => Promise.resolve();

  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = false;
  const scene = new THREE.Scene(), overlay = new THREE.Scene();
  scene.background = new THREE.Color(0x26282b);
  const lamp = new THREE.DirectionalLight(0xffffff, 3);
  lamp.position.set(-2, 4, 3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x999999, 3), lamp);
  const grid = new THREE.GridHelper(1000, 100, 0x55585c, 0x34373a);
  scene.add(grid);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 90000);
  const resize = (): void => {
    measureView(canvas);
    camera.aspect = viewRect.w / viewRect.h;
    camera.updateProjectionMatrix();
    renderer.setSize(viewRect.w, viewRect.h, false);
  };
  resize();
  addEventListener('resize', resize);

  // (the floor alone is hit: no draw, no read back)
  const ray = new THREE.Raycaster(), at = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level);
  const pick = (x: number, y: number): THREE.Vector3 | null => {
    at.set(((x - viewRect.x) / viewRect.w) * 2 - 1, 1 - ((y - viewRect.y) / viewRect.h) * 2);
    camera.updateMatrixWorld();
    ray.setFromCamera(at, camera);
    return ray.ray.intersectPlane(floor, new THREE.Vector3());
  };
  const cam = new FreeCamera(camera, terrain, frame.ring);
  const nav = new MouseNav(cam, canvas, { pick: (_: THREE.PerspectiveCamera, x: number, y: number) => pick(x, y) } as Picker, terrain);
  cam.set(readResume()?.pose ?? cam.viewOf(0, 0, 20, 25, 60));

  const worldEdits = new WorldEdits(), cityEdits = new EditStore();
  worldEdits.save = cityEdits.save = () => Promise.resolve('browser');

  // (what is placed from the Assets window is drawn, by the game's own code, fetched with the first of it)
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 5000 }, uWet: { value: 0 },
    uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
  let placed: PlacedAssets | null = null, making: Promise<PlacedAssets> | null = null, tick = 0;
  const assets = (): Promise<PlacedAssets> => (making ??= import('../render/placedAssets').then((m) => (placed = new m.PlacedAssets(scene, renderer, camera, terrain, shared, q.placedAssets, false, q.kitTex, false, q.assetLods))));

  let hook: ((dt: number) => void) | null = null, fps = 0, night = false, labels = false;
  // (the placed lights' own book, with nothing that draws them)
  const lights = new GameLights({ lights: null, data: () => worldEdits.data, ground: (x, y) => terrain.heightAt(x, y), night: () => night, around: () => null, dataRoot });
  const own: Partial<EditorHost> = {
    renderer, scene, overlay, camera, canvas, q, frame, manifest, terrain, cam, nav, worldEdits, cityEdits, resize, pick,
    dataRoot, placedAssets: assets, worldLoaded: Promise.resolve(), places: [], bookmarks: [], landmarks: [],
    lighting: null, lights, flags: null, signs: null, landmarkFlags: null, barLights: null, ambience: null,
    streetBits: { props: nothing, gates: null, bins: null, trade: null, signals: () => null, heads: () => null, setBoards: () => {} },
    fountains: () => Promise.resolve(null), rivers: () => Promise.resolve(null), groundPaint: () => Promise.resolve(null),
    // (made the first time asked in the game, and never here: what waits for them waits)
    seaLife: never, powerLines: never, tunnels: never, fx: never,
    groundClassAt: () => null, groundClassGrid: () => null, sculptAtlas: () => null, terrainR: () => null, gpuSea: () => null,
    beach: () => null, floods: () => null, seaShape: () => null, ocean: () => null, turf: () => null, grass: () => null,
    life: () => null, veg: () => null, leavesAt: () => false, hour: () => 12, shapeSeaBed: () => Promise.resolve(),
    seaPlane: () => sea, poles: { set: () => {}, describe: () => '' } as unknown as EditorHost['poles'],
    flyTo: (x, y, agl = 170, back = 450) => cam.flyTo(cam.viewOf(x, y, (-cam.yaw * 180) / Math.PI, agl, back)),
    flyToTrain: () => false,
    night: () => night, setNight: (on) => { night = on; },
    labelsOn: () => labels, setLabels: (on) => { labels = on; },
    reloadHere: (set) => { const u = new URL(location.href); set(u); location.assign(u); },
    readout: () => {
      const p = camera.position, ll = frame.toLatLon(p.x, -p.z);
      return { agl: p.y - level, speed: cam.flySpeed, fps, buildings: 0, totalBuildings: 0, lat: ll.lat, lon: ll.lon, place: 'Nothing loaded', area: '', detail: [], notes: [] };
    },
    setFrameHook: (f) => { hook = f; },
    cityLayerStats: () => ({ chunks: 0, tris: 0, items: 0, props: 0, mb: 0, shown: true }),
    gameCamera: { get: () => null, set: () => {}, on: () => () => {} }, game: () => null, mall: () => null,
  };
  const sea = new THREE.Mesh();
  const host = new Proxy(own as EditorHost, { get: (o, k) => (k in o ? o[k as keyof EditorHost] : nothing) });

  const api: Parameters<typeof boot>[1] = {};
  (window as unknown as { __accra: unknown }).__accra = api;
  cam.onKey = (code) => { if (code === 'KeyT') void api.editor?.setOpen(!api.editor.open); };
  boot(host, api);
  await api.editor!.setOpen(true);

  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    cam.update(dt);
    hook?.(dt);
    if (placed && (tick++ & 7) === 0) placed.update(camera.position);
    // (the floor's lines go with the camera, ten metres at a time)
    grid.position.set(Math.round(camera.position.x / 100) * 100, level, Math.round(camera.position.z / 100) * 100);
    renderer.clear();
    renderer.render(scene, camera);
    if (overlay.visible) { renderer.clearDepth(); renderer.render(overlay, camera); }
  });
}
void start();
