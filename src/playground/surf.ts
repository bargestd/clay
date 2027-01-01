// The sea on a page of its own (playground/surf.html, dev only; docs/research/sea-shore/CONTRACT.md): the game's own
// terrain, sea bed and gpuocean on Accra's real coast, under the game's plain sky, with nothing else: no city, plants,
// people, traffic or sound (Kobina, 22 Dec 2026: "test in isolation so not load the machine"). Two short-lived workers
// (the heightmaps', stopped once the ground classes are in, and the water's) and one page.
//   ?q=high|ultra&qset=...   as in the game (Low and Medium draw the GLSL sea)     &view=<name>   one of VIEWS
//   &hold=1   draws only when asked (__surf.draw(n)): nothing runs between the shots
//   &ui=1|0   the editor's own Entities and Properties with the Sea's rows in them (src/playground/surfEditor.tsx), on
//             without hold: its parts, their eyes, Inspect. Nothing here is saved
//   &cover=0..1 &rain=0..1   the weather's cloud and rain (src/render/weather.ts), and __surf.sky(cover, rain)
//   &pane=1|0   gpuocean's settings pane on the page's own water (src/playground/oceanPane.ts), on unless the page is held
//   &night=1   the game's night (the sky's palette, no sun), and __surf.night(on)
//   &shade=1   the city's sun shadows, and a jetty over the water to throw one
//   &home=1   the hero's house and his dock where they stand (src/home), his boat and his jet ski at it
//   &boats=0  no canoes and buoy on the water      &life=0   no plants, rocks or fish       &seaParts=<json>   a saved choice of parts to start with, as in world.json
// Drag to turn round the point in the middle of the view, right-drag (or Shift and drag) to slide it, scroll or pinch to zoom to the
// pointer, double-click to take another point; touch: one finger turns, two slide and zoom. W A S D and Q E fly (Shift faster).
//   The bar at the bottom: a boat sent past, the fish (surfFish.ts), rain, the lagoon.
// window.__surf: { ready, look(x, y, agl, heading, pitch), draw(n), views, params, terrain, sea, ocean, camera, life, ed }
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getQuality } from '../core/quality';
import { DATA_ROOT, fetchJson, type Manifest } from '../data/manifest';
import { initGround } from '../gen/groundKernel';
import { Frame } from '../geo/frame';
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import { setFade } from '../render/fade';
import { loadKtx2 } from '../render/ktx2';
import { DAY_GRADE, Post } from '../render/lighting/post';
import { createSun, type CityShadow } from '../render/lighting/sunShadow';
import { setSandKinds } from '../render/shore/sandGlsl';
import { Weather } from '../render/weather';
import { kindsOf } from '../shore/settings';
import type { SharedUniforms } from '../render/materials';
import { Sky } from '../render/sky';
import { TerrainRenderer } from '../render/terrain';
import { onSeaExtent, setSeaRing } from '../render/water/seaExtent';
import type { GpuSea } from '../render/gpuocean';
import type { Ocean } from '../render/water/ocean';
import { placePlainSea, plainSea, plainSeaWeather } from '../render/water/plainSea';
import { PlainUnder } from '../render/water/plainUnder';
import { applySeaParts, seaShow } from '../render/water/seaParts';
import { place, placeHeights, setPlaceInit } from '../render/placeWorker';
import type { SeaLife } from '../render/seaLife';
import type { View } from '../camera/freecam';
import type { SeaPartsRec, WorldEditsData } from '../data/worldEdits';
import { SEA_KINDS } from '../sea/objects';
import { Shore } from '../sea/live';
import { BoatRuns } from '../render/water/boatRuns';
import { Floats } from '../render/water/floats';
import type { SplashLight } from '../render/shore/splash';
import { hullUniforms } from '../render/water/hullGlsl';
import type { PlacedAssets } from '../render/placedAssets';
import { makeSeaBed, seaBedNow, type BedShape } from '../render/water/seaBed';
import type { TerrainMaps, WorldInit, WorldLater, WorldResponse } from '../workers/protocol';

type Pose = [x: number, y: number, agl: number, heading: number, pitch: number];
/** (metres east and north of the city's centre, above the ground or the water, compass heading, pitch) */
const VIEWS: Record<string, Pose> = {
  edge: [8998, -5308.1, 1.6, 150, -38], sea: [9002.3, -5301.3, 1.7, 165, -7], along: [9000, -5300, 12, 110, -12], knee: [9002.6, -5319.7, 1.6, 165, -35],
  oblique: [9000, -5300, 30, 120, -35], top60: [9000, -5315, 60, 165, -89], top150: [9000, -5315, 150, 165, -89], air600: [9100, -5600, 600, 165, -60],
  under: [9012, -5355, -0.5, 165, -12], underOut: [9050, -5500, -1.5, 165, -20], korle: [-22, -8180, 2, 200, -14],
};
/** what floats here (model, metres east and north of the centre, turn): off the beach by the views, one in the breakers; and what lies
 *  on the sand */
const BOATS: [string, number, number, number][] = [['accra/canoe#18', 9008, -5352, 1.9], ['accra/canoe#19', 9026, -5392, 0.4], ['accra/canoe#20', 9034, -5330, 2.4], ['accra/canoe#21', 8980, -5420, 1.2], ['proc/buoy', 9012, -5372, 0],
  ['accra/jetski#0', 9016, -5384, 0.9], ['accra/jetski#1', 9019, -5381, 1.3], ['accra/jetski#2', 9013.5, -5380, 0.5], ['accra/canoe#20', 9030, -5290, 1.75], ['accra/canoe#21', 9038, -5288, 1.65], ['accra/jetski#1', 9022, -5293, 2.0],
  // (the catch by the canoes: in pans, on the sand, on a sheet, in one of them)
  ['accra/catch#0', 9033.2, -5296, 0.3], ['accra/catch#1', 9034.1, -5296.5, 1.3], ['accra/catch#2', 9033.8, -5295.4, 2.1], ['accra/catch#3', 9035.6, -5294.6, 0.7], ['accra/catch#5', 9033.6, -5298.4, 0.2], ['accra/catch#4', 9030, -5290, 1.75]];
const params = new URLSearchParams(location.search), q = getQuality(params), hold = params.get('hold') === '1';
const ui = params.get('ui') === '1' || (!hold && params.get('ui') !== '0'), PANEL = 408;
// (the sea as the game has it since 25 Dec 2026; `?qset=surf:0,hulls:0,wakes:0,wakeSpray:0` the sea as it was)
/** gpuocean's settings pane (oceanPane.ts), on the water of High and Ultra */
const paned = q.ocean >= 2 && (params.get('pane') === '1' || (!hold && params.get('pane') !== '0'));
const viewW = () => Math.max(200, innerWidth - (ui ? PANEL : 0));
const canvas = document.getElementById('pg-view') as HTMLCanvasElement;
const say = (t: string) => { document.getElementById('pg-note')!.textContent = t; };

/** the heightmaps, their maps and the ground classes, from the game's world worker, which is then stopped */
function world(m: Manifest, grade: boolean) {
  const w = new Worker(new URL('../workers/world.worker.ts', import.meta.url), { type: 'module', name: 'world' });
  let put: { data(d: TerrainData): void; maps(m: TerrainMaps): void; classes(c: { classes: Uint8Array; w: number; h: number }): void; fail(e: Error): void };
  const data = new Promise<TerrainData>((ok, no) => { put = { data: ok, fail: no } as typeof put; });
  const maps = new Promise<TerrainMaps>((ok) => { put.maps = ok; });
  const classes = new Promise<{ classes: Uint8Array; w: number; h: number }>((ok) => { put.classes = ok; });
  w.onmessage = (e: MessageEvent<WorldResponse>) => {
    const r = e.data;
    if (r.type === 'terrain') put.data(r.data);
    else if (r.type === 'terrainMaps') put.maps(r.maps);
    else if (r.type === 'ground') { put.classes(r); w.terminate(); }
    else if (r.type === 'error') put.fail(new Error(r.message));
  };
  w.postMessage({ type: 'init', dataRoot: DATA_ROOT, files: { overview: m.files.overview, terrain: m.files.terrain, ground: m.files.ground }, nightFar: 64, grade } satisfies WorldInit);
  w.postMessage({ type: 'ground' } satisfies WorldLater);      // (not the night light: nothing here is lit by it)
  return { data, maps, classes };
}

/** a jetty from the beach out over the swash and the shallows by the views above: a deck on posts, for its shadow and for
 *  how the water stands round a post */
function jetty(): THREE.Group {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x8a7a66, roughness: 0.9 }), n = 11;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 30), wood), posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.13, 7, 12), wood, n * 2), m = new THREE.Matrix4();
  for (let i = 0; i < n * 2; i++) posts.setMatrixAt(i, m.makeTranslation(i % 2 ? 1 : -1, -3.5, 14 - (i >> 1) * 2.8));
  g.add(deck, posts);
  for (const o of [deck, posts]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
  g.position.set(9012, 2.3, 5326); g.rotation.y = 0.26;
  return g;
}

async function main(): Promise<object> {
  say('Bringing in the coast…');
  const manifest = await fetchJson<Manifest>('manifest.json'), detail = manifest.frame.detail, mf = manifest.files.macro;
  const w = world(manifest, q.grade);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: true, preserveDrawingBuffer: true });
  const gl = renderer.getContext();
  renderer.capabilities.maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;      // (as the game: src/main.ts)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap));
  renderer.setSize(viewW(), innerHeight, false);
  setFade(q.fade, q.splatFar);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, viewW() / innerHeight, 0.1, 90000);
  const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
  blank.needsUpdate = true;
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(detail[0], detail[3], 1 / (detail[2] - detail[0]), 1 / (detail[3] - detail[1])) },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 2000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
  const sky = new Sky(renderer, scene, shared);
  sky.fog.near = 9000; sky.fog.far = 40000;
  sky.sun.intensity = 3.5; sky.hemi.intensity = 0.5;      // (the game's day light: src/render/lighting/index.ts)
  // (the game's sun, with its shadows, only where they are asked for: they are drawn from a jetty made for it)
  const shade = params.get('shade') === '1' && q.shadowCascades > 0, sun: THREE.Light = shade ? createSun(q.shadowCascades, q.shadowRes) : sky.sun;
  const shadow = shade ? (sun as unknown as { shadow: CityShadow }).shadow : null;
  if (shadow) {
    Object.assign(renderer.shadowMap, { enabled: true, type: THREE.PCFShadowMap, autoUpdate: false });
    scene.remove(sky.sun);
    sun.position.copy(sky.sun.position).normalize(); sun.color.copy(sky.sun.color); sun.intensity = sky.sun.intensity;
    scene.add(sun);
    shadow.far = q.shadowFar;
    scene.add(jetty());
  }
  const weather = new Weather(scene, shared, q.rain, q.rainLook), skies = (cover: number, rain: number) => { weather.set({ cover, rain }); weather.overcastLight(sun, sky.hemi, false, 1e6); };
  skies(Number(params.get('cover') ?? 0.3), Number(params.get('rain') ?? 0));
  const post = new Post(renderer, scene, camera, { ao: 0, aoSamples: 16, bloom: false, aa: 'smaa' });
  // (the game's day and night looks: src/render/lighting/index.ts)
  let dark = false;
  const night = (on: boolean) => {
    dark = on;
    sky.set(on);
    scene.environmentIntensity = on ? 1.4 : 1;
    post.setGrade(on ? { ...DAY_GRADE, saturation: 0.95, balance: [1, 1, 1.04] } : { ...DAY_GRADE, exposure: 0.62, saturation: 0.92, contrast: 1.04, balance: [0.98, 1, 1.03] });
  };
  night(params.get('night') === '1');

  const [data, maps, macro] = await Promise.all([w.data, w.maps, loadKtx2(renderer, [mf.carpetHalf, mf.ringHalf].map((f) => DATA_ROOT + f)), initGround()]);
  void setSeaRing(null, data, false);
  // (the surf's beach under the water, before anything stands on it: the shelf in the heightmaps, the rest by its row)
  const surfy = q.surf > 0 && q.ocean !== 1, saved = (await fetch(`${import.meta.env.BASE_URL}edits/world.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))) as Partial<WorldEditsData>;
  const world0: WorldEditsData = { v: 1, settings: { ...(saved.settings?.sea ? { sea: saved.settings.sea } : {}) }, blocks: {}, landmarks: {} };
  // (what is drawn on the sea: the world's, or, none of it saved yet, the first set, `?first=0` none)
  const drawn = SEA_KINDS.some((d) => saved[d.key]?.length) ? saved : params.get('first') === '0' ? {} : ((await import('./surfFirst.json')).default as unknown as Partial<WorldEditsData>);
  for (const k of [...SEA_KINDS.map((d) => d.key), 'waveStyles'] as const) if (drawn[k]) (world0 as unknown as Record<string, unknown>)[k] = structuredClone(drawn[k]);
  const ground = new TerrainSampler(data), shore = surfy ? await Shore.lay(ground, data, maps, world0, q.ocean === 0) : null, shape = shore?.shape ?? null;
  // (the lagoons and rivers as the game has them, only where they are what is looked at)
  const lagoon = params.get('view') === 'korle' && q.ocean >= 2;
  const terrain = new TerrainRenderer(data, maps, shared, { value: new THREE.Vector3() }, { mode: 'cdlod', ratio: q.terrainRatio, fine: q.terrainFine, rings: q.terrainRings, splatFar: q.splatFar,
    splat: q.splat, grass: 0, grassCanopy: 0, groundDetail: q.groundDetail, sandKinds: q.sandKinds, sandRelief: q.sandRelief, water: lagoon, seaBed: surfy ? q.surf : 0, rainRings: q.rainLook > 0 });
  terrain.u.uBedRelief.value = q.bedRelief;
  terrain.setMacro(macro.textures[0], macro.textures[1], null);
  if (shadow) for (const o of terrain.meshes) o.receiveShadow = true;
  if (q.sandKinds > 0) setSandKinds(kindsOf(undefined));
  scene.add(terrain.object);
  onSeaExtent((x) => terrain.setSeaNodes(x.nodes));

  say('Filling the sea…');
  let sea: GpuSea | null = null, ocean: Ocean | null = null;
  if (q.ocean >= 2) {
    const { createGpuSea } = await import('../render/gpuocean');
    if (paned) (await import('../render/gpuocean/gpuTimes')).seaTimes.want = true;
    sea = await createGpuSea({ data, ground: () => ground.k, camera, composer: post.composer, ao: null, fog: sky.fog, haze: shared.uHaze, quality: q.preset, scale: q.oceanScale, samples: 1,
      refraction: q.preset === 'ultra' ? 0.75 : 0.5, dive: q.underwater, envSteps: q.waterEnv, envOn: q.waterEnvOn, godSteps: q.godRays,
      surf: q.surf, lod: q.seaLod, plain: q.seaPlain, apart: q.seaWorker > 0, hulls: q.hulls, wakes: q.wakes, shadow });
    if (!sea) say('No WebGPU here: the sea of High and Ultra needs it.');
  } else if (q.ocean > 0) {
    ocean = await (await import('../render/water/ocean')).createOcean({ renderer, terrain, data, shared, curve: terrain.u.uCurv, level: 1 });
    scene.add(ocean.mesh);
  }
  // (the plain sheet of Low and Medium, and where there is no WebGPU, as the game: src/main.ts)
  await shore?.stand(terrain, scene, shared, q.surf, !sea && !ocean);
  const low = shore?.low ?? null, hullU = q.hulls > 0 ? hullUniforms() : null;
  const plane = plainSea(shared, terrain.u.uCurv, 11, low, hullU);
  const plainUnder = q.plainUnder > 0 && (q.ocean === 0 || !('gpu' in navigator)) ? new PlainUnder(scene, sky.fog, shared.uHaze, q.plainUnder) : null;
  // (the eye under water, as of the last frame: the near plane at 5 cm there, as nothing is seen far off; at 20 a fish beside the eye was cut open, 25 Dec 2026)
  let submerged = false;
  plane.visible = !sea && !ocean;
  scene.add(plane);
  const c = await w.classes;
  terrain.setClasses(c.classes, c.w, c.h);
  if (lagoon && sea) await sea.addInland({ ...c, data, levels: [], waters: `${DATA_ROOT}water.json` });
  terrain.setWaterOwned(sea !== null);      // (as the game: what lies under gpuocean's water is its bed, not the photograph)
  const tex = await loadKtx2(renderer, ['ground_albedo.ktx2', q.sandKinds > 0 && q.groundDetail > 0 ? 'ground_normal_sand.ktx2' : 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`), { repeat: true, color: [true, false, false] });
  terrain.setGroundTextures(tex.textures[0], tex.textures[1], tex.textures[2]);

  // ---- the camera, with the few of the game's own camera's calls the editor makes (src/camera/freecam.ts)
  const cam = {
    yaw: 0, pitch: 0, enabled: true, dive: true, editorKeys: true,
    applyRotation() { camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); camera.updateMatrixWorld(); aim(); },
    set(v: View) { camera.position.set(v.x, v.y, v.z); cam.yaw = v.yaw; cam.pitch = v.pitch; cam.applyRotation(); },
    flyTo(v: View) { cam.set(v); },
    cancelFlight() { /* (no flights here) */ },
  };
  /** whether a drag is the view's, and what the editor's tools make of a plain one (src/main.ts) */
  const nav = { enabled: true, leftDrag: 'orbit', cursors: false, zoomSpeed: 1, zoomAround() { /* (no zoom tool here) */ } };
  // three's own orbit controls (Kobina, 23 Dec 2026: "implement the full orbit controls in the plagorund"). The view turns round
  // the place in its middle, on the water or the sand; zooming in goes to what is under the pointer, zooming out climbs
  const orbit = new OrbitControls(camera, canvas), to = { p: new THREE.Vector3(), left: 0 }, dir = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  Object.assign(orbit, { enableDamping: true, dampingFactor: 0.14, zoomSpeed: 1.3, minDistance: 0.4, maxDistance: 20000, minPolarAngle: 0.01, maxPolarAngle: Math.PI - 0.01 });
  Object.defineProperty(orbit, 'enabled', { get: () => cam.enabled && nav.enabled });
  // (the editor's own Pan and Zoom tools take the plain drag)
  Object.defineProperty(orbit.mouseButtons, 'LEFT', { get: () => (nav.leftDrag === 'pan' ? THREE.MOUSE.PAN : nav.leftDrag === 'zoom' ? THREE.MOUSE.DOLLY : THREE.MOUSE.ROTATE) });
  /** whether the controls have the camera (from the first drag, scroll or flight until the next `look`) */
  let turned = false;
  /** where a ray from the camera meets the water or the ground, m along it; 0 where it does not */
  const meet = (d: THREE.Vector3): number => {
    const p = camera.position;
    if (p.y <= 0.05 || d.y > -0.004) return 0;
    let t = 0;
    for (let k = 0, h = 0; k < 6; k++) { t = Math.max(0.6, (p.y - h) / -d.y); h = Math.max(0, ground.heightAt(p.x + d.x * t, -(p.z + d.z * t))); }
    return t < 9000 ? t : 0;
  };
  /** what the view turns round, put on the water or the sand in its middle (in the air, or under the water, some way ahead) */
  const pivot = (): void => {
    camera.getWorldDirection(dir);
    orbit.target.copy(camera.position).addScaledVector(dir, meet(dir) || (camera.position.y > 0 ? Math.min(60, Math.max(8, camera.position.y * 6)) : 5));
  };
  const aim = (): void => {
    if (turned) {      // (what was left of a drag goes with the old place)
      const at = camera.position.clone();
      orbit.enableDamping = false; orbit.update(); orbit.enableDamping = true;
      camera.position.copy(at); camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
    }
    turned = false; to.left = 0;
  };
  /** the ray under the pointer into `dir` */
  const under = (e: MouseEvent): THREE.Vector3 => {
    ray.setFromCamera(ndc.set((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera);
    return dir.copy(ray.ray.direction);
  };
  canvas.addEventListener('pointerdown', () => { if (orbit.enabled) { canvas.focus(); to.left = 0; pivot(); turned = true; } }, { capture: true });
  canvas.addEventListener('wheel', (e) => {
    if (!orbit.enabled) return;
    const p = camera.position;
    to.left = 0; turned = true;
    pivot();
    orbit.zoomToCursor = e.deltaY < 0 && meet(under(e)) > 0;
    if (e.deltaY > 0 && p.y > 0 && p.y - orbit.target.y < 0.5 * p.distanceTo(orbit.target)) p.y += Math.min(0.06, e.deltaY * 0.0008) * p.distanceTo(orbit.target);
  }, { capture: true, passive: true });
  canvas.addEventListener('dblclick', (e) => {
    const t = orbit.enabled ? meet(under(e)) : 0;
    if (t > 0) { to.p.copy(camera.position).addScaledVector(dir, t); to.left = 1; turned = true; }
  });
  /** heading and pitch in degrees, as the game's look() */
  const look = (x: number, y: number, agl: number, heading: number, pitch: number) => {
    camera.position.set(x, Math.max(agl < 0 ? -1e9 : 0, ground.heightAt(x, y)) * (agl < 0 ? 0 : 1) + agl, -y);
    cam.yaw = -THREE.MathUtils.degToRad(heading); cam.pitch = THREE.MathUtils.degToRad(pitch); cam.applyRotation();
  };

  // ---- the Sea's parts and what lives in it, as the game has them (src/main.ts): the world's saved choice, read only
  if (saved.sealife) world0.sealife = saved.sealife;
  if (saved.sealifeAmbient) world0.sealifeAmbient = saved.sealifeAmbient;
  const askParts = params.get('seaParts'), parts = askParts ? JSON.parse(askParts) as SeaPartsRec : saved.seaParts;
  if (parts) world0.seaParts = parts;
  applySeaParts(world0.seaParts);
  const frame = new Frame(manifest.frame);
  setPlaceInit(() => ({ terrain: data, classes: { data: c.classes, w: c.w, h: c.h, x0: detail[0], y1: detail[3] },
    frame: { detail: frame.detail, chunk: frame.chunk, chunksX: frame.chunksX, chunksY: frame.chunksY }, dataRoot: DATA_ROOT }));
  if (q.seaLife > 0) onSeaExtent((x) => { void place({ type: 'searing', ring: x.ring }).catch((e: unknown) => console.warn('sea extent', e)); });
  let life: SeaLife | null = null, making: Promise<SeaLife> | null = null;
  const seaLife = (): Promise<SeaLife> => (making ??= import('../render/seaLife').then((m) => (life = new m.SeaLife(scene, renderer, camera, shared, terrain.u.uCaust,
    { range: q.seaLife, cap: q.seaLifeCap, fish: q.fish, ambient: q.seaAmbient, chase: q.seaChase, plankton: q.plankton, pictures: q.fishPictures, fishLod: q.fishLod,
      level: q.ocean > 0 ? (x, z) => sea?.ocean.levelAt(x, z) ?? NaN : null }))));
  if (q.seaLife > 0 && params.get('life') !== '0') {
    say('Stocking the sea…');
    const d = await seaLife(), amb = q.seaAmbient > 0 && (q.surf > 0 || (q.underwater && !!sea));
    if (world0.seaParts?.kinds) await d.setKinds(world0.seaParts.kinds);
    await d.setAmbient(amb ? world0.sealifeAmbient : { off: true });
    if (world0.sealife?.length) await d.set(world0.sealife);
  }
  /** the editor's work a frame (Inspect's slow turn) */
  let hook: ((dt: number) => void) | null = null;
  const keys = new Set<string>(), v = new THREE.Vector3();
  /** the editor's lines and handles over the finished frame */
  const overlay = new THREE.Scene();
  overlay.visible = false;
  addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('resize', () => {
    renderer.setSize(viewW(), innerHeight, false);
    post.composer.setSize(viewW(), innerHeight, false);
    camera.aspect = viewW() / innerHeight; camera.updateProjectionMatrix();
  });
  const axis = (a: string, b: string) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);

  // ---- a frame, as the game's loop orders it (src/main.ts): the ground, the sea on its own device, the passes
  const size = new THREE.Vector2(), sd = new THREE.Vector3(), was = new THREE.Vector3(), vel = new THREE.Vector3();
  const seaSky = { top: new THREE.Color(), horizon: new THREE.Color(), glow: 0.18 };
  // ---- what is drawn on the sea, into all that reads it when it changes (src/sea/live.ts), and the hour, for the tide
  let hour = Number(params.get('hour') ?? 9.5);
  // (the boats under way too, told of before there is anything to draw them with)
  let runs: BoatRuns | null = null, runRow: Float64Array | null = null;
  shore?.start(() => sea, () => shapeSeaBed(seaBedNow()), (row) => { runRow = row; void runs?.set(row); });
  // ---- what floats (the game's: src/render/placedAssets.ts, src/render/water/floats.ts): canoes in the breakers, beyond them and
  // nearer in, and a buoy
  let boats: PlacedAssets | null = null, floats: Floats | null = null;
  if (params.get('boats') !== '0') {
    boats = new (await import('../render/placedAssets')).PlacedAssets(scene, renderer, camera, ground, shared, q.placedAssets, false, q.kitTex, false, q.assetLods);
    boats.waved = q.surf > 1;
    boats.pictures = q.fishPictures;
    floats = new Floats(q.buoyHz, q.hulls, hullU);
    if (q.wakes > 0) floats.runs = runs = new BoatRuns(boats, q.wakes, q.hulls > 0, (x, y) => ground.heightAt(x, y), q.wakeSpray,
      { renderer, scene, view: camera, composer: post.composer, light: () => ({ sun, hemi: sky.hemi }) as unknown as SplashLight, fog: () => sky.fog.color });
    await boats.set(BOATS.map(([asset, x, y, turn], i) => ({ id: `boat${i}`, asset, x, y, dz: 0, turn, scale: [1, 1, 1] as [number, number, number] })));
    if (runs && runRow) await runs.set(runRow);
    // (their wakes on the plain sheet of Low and Medium)
    if (runs && low) {
      const { WakeRibbons } = await import('../render/water/wakeRibbon');
      const w = new WakeRibbons(q.wakes, low.uniforms.uFoamTile.value, { uHaze: shared.uHaze, uCurv: terrain.u.uCurv }, 0x20);
      w.object.layers = plane.layers;
      scene.add(w.object);
      runs.ribbons = w;
    }
  }
  const home = params.get('home') === '1' ? await (await import('./surfHome')).surfHome(scene, renderer, shared, q) : null;
  if (home) await boats?.set(home.dock.boats());
  let clock = 1000;
  const draw = (dt: number) => {
    shore?.tide(dt, hour, sea, camera.position.x, camera.position.z);
    boats?.update(camera.position);
    home?.update(camera, dt);
    // (one clock for what is drawn afloat and for the space the sea keeps clear of it: without it a boat stood where the water had last
    // been asked for and went by jerks, and the sea was cut open beside her, 23 Dec 2026)
    // (and the sea's own: a film drawn faster or slower than the clock on the wall had boats a wave behind their water)
    const now = (clock += dt * 1000);
    shared.uGrass.value.x = now / 1000;
    floats?.frame(now, dt <= 0, boats, sea, camera.position, sea ? 0 : shore?.level(null, 0, 0), dt);
    const p = camera.position, fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8 : 1;
    if (cam.enabled) {
      v.set(axis('KeyD', 'KeyA'), 0, axis('KeyS', 'KeyW')).applyQuaternion(camera.quaternion);
      v.y += axis('KeyE', 'KeyQ');
      v.multiplyScalar(dt * fast * Math.max(3, Math.abs(p.y) * 0.8));
      p.add(v); orbit.target.add(v);
    }
    if (turned && orbit.enabled && dt > 0) {
      if (to.left > 0) { orbit.target.lerp(to.p, 1 - Math.exp(-dt * 10)); if ((to.left -= dt * 2) <= 0) orbit.target.copy(to.p); }
      orbit.update(dt);
      cam.yaw = camera.rotation.y; cam.pitch = camera.rotation.x;
    }
    let h = ground.heightAt(p.x, -p.z);
    p.y = Math.min(9000, Math.max(p.y, h + 0.3));
    // (over the sea the water is the ground, as in the game (main.ts): measured from the bed, the near plane went out to two metres and
    // cut the sea open at one's feet, Kobina's third picture of 23 Dec 2026)
    const near = Math.min(2, Math.max(0.2, (p.y - Math.max(h, 0)) * 0.12), submerged ? 0.05 : 2, plainUnder?.near ?? 2);
    if (Math.abs(near - camera.near) > camera.near * 0.08) { camera.near = near; camera.updateProjectionMatrix(); }
    const t = performance.now();
    if (dt > 0) vel.subVectors(p, was).divideScalar(dt);
    was.copy(p);
    if (life && !sea && !ocean) { const top = shore?.level(null, p.x, p.z) ?? 0; life.plainWater(top, plane.renderOrder); life.update(p, t, p.y < top, vel, q.surf > 0 && plane.visible && h < 3, -8, top, p.y - Math.max(h, 0)); }
    else life?.update(p, t, !!sea && sea.on && sea.ocean.camDepth > -0.3, vel, q.surf > 1 && !!sea && ((sea.on && sea.ocean.visible && sea.ocean.offShore(p.x, p.z) > -q.seaLife) || (!!sea.inland?.on && sea.inland.ocean.visible)), sea?.bedCull, sea?.ocean.tide, p.y - Math.max(h, 0));
    hook?.(dt);
    h = ground.heightAt(p.x, -p.z);
    camera.updateMatrixWorld();
    if (!seaShow.bed) terrain.setSeaCull(-0.05);
    else terrain.setSeaCull(seaShow.water && p.y > 1 && (sea ? sea.on && sea.ocean.visible : plane.visible) ? sea?.bedCull ?? (low ? -6 : -1) : -Infinity);
    // (the light as the game sets it afresh every frame, then the weather's share of it)
    sun.intensity = dark ? 0 : 3.5; sky.hemi.intensity = dark ? 0.35 : 0.5;
    weather.update(camera, dt, t);
    if (q.rainLook > 0) terrain.setRain(weather.state.rain);
    weather.overcastLight(sun, sky.hemi, dark, dt);
    if (shadow) { renderer.shadowMap.needsUpdate = true; shadow.beginFrame(camera, sun.position); }
    if (plane.visible) { placePlainSea(plane, p.x, p.z); if (q.surf > 0) plainSeaWeather(plane, weather.sunShare, weather.state.rain); if (low) { low.update(plane, dt, p.x, p.z, 4.5, -0.45, -0.9); shore!.frame(null); } }
    if (seaShow.water) plane.layers.enable(0); else plane.layers.disable(0);
    terrain.update(camera, p.y - Math.max(h, 0));
    sd.copy(sky.sun.position).normalize();
    if (dark) sd.negate();      // (gpuocean's night is a sun below the horizon)
    if (sea) {
      renderer.getDrawingBufferSize(size);
      const u = (sky.mesh.material as THREE.ShaderMaterial).uniforms, day = dark ? 0 : Math.min(1, Math.max(0, (sd.y + 0.07) / 0.21));
      seaSky.top = u.uTop.value as THREE.Color; seaSky.horizon = u.uHorizon.value as THREE.Color; seaSky.glow = dark ? 0 : 0.18;
      sea.ocean.gain = sea.pass.gain = sea.gain * (sea.nightGain + (1 - sea.nightGain) * day * day * (3 - 2 * day));
      sea.ocean.env = sea.env && p.y < 400;
      sea.weather(weather.sunShare, weather.state.rain);
      shore?.frame(sea);
      if (sea.on) sea.ocean.render(dt, camera, sd, seaSky, size.x, size.y);
      const inl = sea.inland;
      if (inl) {
        inl.ocean.gain = sea.ocean.gain;
        inl.ocean.env = false;
        inl.ocean.render(dt, camera, sd, seaSky, size.x, size.y);
        inl.looks.update(dt);
        terrain.setWater(inl.ocean.visible ? inl.ocean.texture : null, size.x, size.y, inl.ocean.gain, camera);
      }
      sea.pass.enabled = sea.on && (sea.ocean.visible || (seaShow.under && sea.ocean.camDepth > -0.2));
      sea.pass.bare = !seaShow.water;
      const sunK = dark ? 0.03 : Math.max(0.1, Math.min(1, sd.y * 2.5)), op = sea.ocean.params as unknown as { uwCaustics: number };
      terrain.u.uCaust.value.set(sea.ocean.camDepth > 0 && seaShow.water && q.surf < 2 ? op.uwCaustics * sunK : 0, (performance.now() / 1000) % 1000);
      sea.pass.look = sea.ocean.lookIn;
      sea.pass.bed = sea.ocean.tide - h;
      sea.pass.under(sea.ocean.camDepth, sea.ocean.params as unknown as Parameters<typeof sea.pass.under>[1], sunK, sea.ocean, seaShow);
      sea.pass.env(sea.ocean.envDrawn);
      sea.shallows();
      sea.pass.seaOn = sea.on && sea.ocean.visible;
      life?.water(0, sea.ocean.params as unknown as Parameters<SeaLife['water']>[1], false);
    }
    if (ocean) { if (seaShow.water) ocean.mesh.layers.enable(0); else ocean.mesh.layers.disable(0); }
    if (ocean?.mesh.visible && seaShow.water) ocean.update(dt, camera, sky.sun);
    if (q.surf > 0) weather.over(sea?.pass ?? null);
    const dipped = plainUnder?.begin(camera.position, sea || ocean || !plane.visible ? -1e9 : shore?.level(null, camera.position.x, camera.position.z) ?? 0, t / 1000, weather.sunShare);
    plainUnder?.bed(terrain, sea !== null);
    submerged = dipped || (sea !== null && sea.on && sea.ocean.camDepth > 0);
    weather.under(submerged);
    post.render(dt);
    plainUnder?.end();
    if (overlay.visible && overlay.children.length) {
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(overlay, camera);
      renderer.autoClear = true;
    }
  };
  /** the bed made again (the editor's shape, and the shelf under what is drawn), into all that stands on it (src/main.ts) */
  async function shapeSeaBed(to: BedShape | null): Promise<void> {
    const a = await makeSeaBed(to, data, !!low);
    if (!a) return;
    ground.reread(a.rowsD, a.rowsR);
    terrain.setHeights(renderer, a.rowsD, a.rowsR, a.slopeDetail, a.slopeRing, a.nodes, q.stageRateMB || 12);
    ocean?.setBeds(a.bedDetail, a.bedRing);
    sea?.ocean.setBeds(a.bedDetail, a.bedRing);
    shore?.setNear(a.near);
    const { detail: d, ring: r } = data;
    placeHeights([a.rowsD[0], d.data.slice(a.rowsD[0] * d.w, a.rowsD[1] * d.w)], [a.rowsR[0], r.data.slice(a.rowsR[0] * r.w, a.rowsR[1] * r.w)]);
  }
  look(...(VIEWS[params.get('view') ?? ''] ?? VIEWS.sea));
  const ed = ui ? await (await import('./surfEditor')).start({ renderer, scene, camera, canvas, q, terrain: ground, terrainR: terrain, cam, world: world0, shapeSeaBed, shape, hour: () => hour, overlay, nav, grid: frame,
    sea: () => sea, ocean: () => ocean, plane, seaLife, frame: (f) => { hook = f; }, views: Object.keys(VIEWS), goto: (k) => look(...VIEWS[k]) }) : null;
  say('');
  const pane = paned && sea ? (await import('./oceanPane')).oceanPane({ sea, shape, eye: () => ({ x: camera.position.x, y: -camera.position.z }), preset: q.preset, old: q.surf === 0, weather: skies, cover: Number(params.get('cover') ?? 0.3), rain: Number(params.get('rain') ?? 0), night, dark, shade }) : null;
  let watch: (() => void) | null = null;
  if (params.get('ui') !== '0' && !hold) {
    const at = new THREE.Vector3(), cover = Number(params.get('cover') ?? 0.3), hard = Number(params.get('rain') ?? 0);
    watch = (await import('./surfBar')).surfBar({ runs, look, life: () => (q.seaLife > 0 && params.get('life') !== '0' ? seaLife() : null), lie: params.get('boats') === '0' ? [] : BOATS.map((b) => [b[1], b[2]] as const), ground: (x, y) => ground.heightAt(x, y), rain: (how) => skies(cover, how), hard, right: ui ? PANEL : 0,
      eye: () => { camera.getWorldDirection(at); return { x: camera.position.x, y: -camera.position.z, dx: at.x, dy: -at.z }; } });
  }
  if (!hold) {
    let was = performance.now();
    const loop = (t: number) => { requestAnimationFrame(loop); const dt = Math.min(0.1, Math.max(0, (t - was) / 1000)); watch?.(); draw(dt); pane?.tick(dt); was = t; };
    requestAnimationFrame(loop);
  }
  return { look, sky: skies, night, weather, views: VIEWS, params: sea?.ocean.params ?? ocean?.params, terrain, sea, ocean, camera, ground, cam, show: seaShow, ed, life: () => life, shape, shore, rocks: shore?.rocks, low, boats, floats, home, pane, step: draw, info: () => renderer.info.render, hour: (h: number) => { hour = h; },
    /** n frames of a 60th (or of `dt`; 0: the picture held), one a tick so the sea's own device keeps up; what floats has the water's
     *  answer before the frame after it, so the same frames are the same picture */
    draw: async (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { draw(dt); await floats?.asked; await new Promise((r) => setTimeout(r, 4)); } } };
}
const surf: { ready: Promise<void>; views: typeof VIEWS } = { views: VIEWS, ready: Promise.resolve() };
(window as unknown as { __surf: object }).__surf = surf;
surf.ready = main().then((o) => { Object.assign(surf, o); }, (e: unknown) => { say(`Could not start: ${e instanceof Error ? e.message : String(e)}`); throw e; });
