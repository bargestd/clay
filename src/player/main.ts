// The page of a game exported from Clay (docs/research/targets, step A): the project in the folder beside it, drawn by the engine and
// with its scripts running. None of the editor is in it. Built once (tools/vite.player.config.ts); an export is this page, what it is
// drawn with and the project's files (wasm/clay-host/src/export.rs), on any web server and in any folder of it.
import * as THREE from 'three';
import { FreeCamera } from '../camera/freecam';
import { cameraPlaces } from '../camera/places';
import { shaking } from '../camera/shake';
import { MouseNav } from '../camera/mouseNav';
import { loadAgain, pickQuality, qualitySetting } from '../core/pick';
import { getQuality } from '../core/quality';
import { openShipped, project, type ProjectFile } from '../data/project';
import type { AssetPlace, WorldEditsData } from '../data/worldEdits';
import { initGround } from '../gen/groundKernel';
import { TerrainSampler } from '../gen/terrainSampler';
import { Frame } from '../geo/frame';
import { setDayNow, sunAt } from '../render/dayTime';
import { FLOOR } from '../render/floor';
import type { Picker } from '../render/picker';
import { unpacked } from '../prefab/lay';
import { placeOf } from '../script/files';
import { limitLoops } from '../script/limit';
import { Run } from '../script/run';
import { stageOn } from '../script/stage';
import { measureView, viewRect } from '../ui/viewport';
import { canvasFor, flatGround, floorOf, frameOf, packsIn, plainUniforms, projectScene } from './scene';
import { frozen } from '../core/freeze';
import { failed, fullScreen, menuButton, opened, step, touch } from './shell';
import './player.css';

const line = document.getElementById('said')!;
let gone = 0;
function say(text: string, seconds = 0): void {
  clearTimeout(gone);
  line.textContent = text; line.hidden = !text;
  if (seconds) gone = window.setTimeout(() => { line.hidden = true; }, Math.max(0.5, seconds) * 1000);
}
const read = async <T>(url: string): Promise<T> => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${new URL(url).pathname} is not here (${r.status})`); return r.json() as Promise<T>; };

async function start(): Promise<void> {
  openShipped('');
  const file = await read<ProjectFile>(`${project().root}clay.project.json`), root = project().root;
  document.title = file.name;
  const params = new URLSearchParams(location.search), world: WorldEditsData = { ...EMPTY, ...await read<Partial<WorldEditsData>>(project().world), v: 1 }, q = getQuality(params, pickQuality(params)), frame = new Frame(frameOf(file));
  // (its prefabs' copies, laid out as the things they are)
  await unpacked(world);
  step();
  await initGround(); step();
  const terrain = new TerrainSampler(flatGround(frame, 0, root)), canvas = document.getElementById('c') as HTMLCanvasElement;
  const packs = packsIn(file), look = canvasFor(packs, q);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: look.antialias, stencil: true });
  renderer.setPixelRatio(look.ratio);
  renderer.autoClear = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.2, 90000), shared = plainUniforms();
  const resize = (): void => { measureView(canvas); camera.aspect = viewRect.w / viewRect.h; camera.updateProjectionMatrix(); renderer.setSize(viewRect.w, viewRect.h, false); };
  resize(); addEventListener('resize', resize);

  const floor = floorOf(file, world), w = await projectScene({ renderer, scene, camera, terrain, frame, shared, q, floor, dataRoot: root, data: () => world, packs });
  addEventListener('resize', w.resize);
  // (before any of the project's own code comes in, its clouds' too)
  limitLoops(10);
  const { sky = {}, sun = {}, floor: ground = {} } = world.settings;
  floor.look(String(ground.colour ?? FLOOR.colour), ground.lines !== false);
  if (sky.time !== undefined) setDayNow(Number(sky.time));
  // (its hour is laid: the sun set by hand comes after it)
  if (w.own) await w.own.lay({ ...world.settings, sky: { ...sky, time: undefined } });
  else if (sun.sunAz !== undefined || sun.sunEl !== undefined) { const now = sunAt(w.sun()); w.setSun(Number(sun.sunAz ?? now.az), Number(sun.sunEl ?? now.el)); }

  const ray = new THREE.Raycaster(), at = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pick = (x: number, y: number): THREE.Vector3 | null => {
    at.set(((x - viewRect.x) / viewRect.w) * 2 - 1, 1 - ((y - viewRect.y) / viewRect.h) * 2);
    camera.updateMatrixWorld(); ray.setFromCamera(at, camera);
    const p = ray.ray.intersectPlane(flat, new THREE.Vector3());
    return p && floor.at(p.x, -p.z) ? p : null;
  };
  const cam = new FreeCamera(camera, terrain, frame.ring);
  const nav = new MouseNav(cam, canvas, { pick: (_: THREE.PerspectiveCamera, x: number, y: number) => pick(x, y) } as Picker, terrain);
  fullScreen(); touch(cam, nav);
  // (Esc or its button: paused, the settings, the keys: ./menu.ts, fetched then)
  let menus: Promise<import('../game/kit/menus').Menus> | null = null, up: import('../game/kit/menus').Menus | null = null;
  menuButton(() => void (menus ??= import('./menu').then((m) => m.menus({ over: document.body, hold: (on) => { cam.enabled = nav.enabled = !on; },
    photo: () => (q.photoReach > 0 ? { canvas, camera, cam, nav, reach: q.photoReach, name: file.name, free: (on) => { cam.enabled = nav.enabled = on; }, sharp: () => { /* (always drawn so) */ } } : null) }))).then((m) => (up = m).escape()));
  qualitySetting(q.preset, (to) => { const u = new URL(location.href); if (to) u.searchParams.set('q', to); else u.searchParams.delete('q'); loadAgain(u); });
  cam.set(file.start ?? cam.viewOf(0, 0, 20, 25, 60));

  // (things are drawn by code of their own, fetched where there are any, or a script to move them)
  const things = (world.assets ?? []).filter((p) => !p.zone), scripts = things.some((p) => p.scripts?.length) || !!ground.scripts || !!world.hooks;
  const { PlacedAssets, registerAssetFiles, nameOfAsset } = await import('../render/placedAssets');
  registerAssetFiles(world.assetFiles ?? []); step();
  const placed = q.placedAssets > 0 ? new PlacedAssets(scene, renderer, camera, terrain, shared, q.placedAssets, true, q.kitTex, false, q.assetLods) : null;
  if (placed) { w.lights.join(placed); await placed.set(things); }
  step();
  let run: Run | null = null;
  if (placed && scripts) {
    const named: AssetPlace[] = things.map((p) => ({ ...p, name: p.name ?? nameOfAsset(p.asset) }));
    run = new Run(stageOn({ placed, lights: w.lights, lamps: w.lamps, camera, ground: (x, y) => terrain.heightAt(x, y), side: frame.chunk, things: () => named, floor: () => ground, hour: w.hour,
      areas: () => (world.triggers ?? []).filter((a) => !a.hidden), world: { data: () => world },
      doors: w.own?.doors, rain: w.own?.rain, say, bad: (f, on, e) => console.error(`the script ${f} on ${on} stopped${placeOf(e) ? `, at line ${placeOf(e)!.line}` : ''}:`, e) }));
    await run.sync();
  }
  step();

  // (what its areas set of the camera, and what shakes it)
  shaking.kinds(world.shakes);
  const seen = cameraPlaces(camera, (world.triggers ?? []).filter((a) => !a.hidden), (x, y) => terrain.heightAt(x, y), q.cameraShake);
  let last = performance.now(), tick = 0, shown = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    cam.update(dt);
    // (behind a menu the game stands still)
    const went = frozen() ? 0 : dt;
    if (went) run?.frame(dt);
    if (!up?.shooting) seen.frame(dt);
    if (placed && (tick++ & 7) === 0) placed.update(camera.position);
    w.frame(went);
    renderer.clear();
    w.draw();
    up?.drawn(dt);
    // (the first one is seen as the second begins)
    if (shown < 2 && ++shown === 2) opened();
  });
  (window as unknown as { __clay: unknown }).__clay = { camera: cam, scene, placed, scripts: () => run?.count ?? 0, sky: () => w.own, water: () => w.water, plants: () => w.plants, cars: () => w.cars, people: () => w.people };
}
const EMPTY = { settings: {}, blocks: {}, landmarks: {} };
start().catch((e: unknown) => { console.error(e); failed(); say(`This game could not start: ${e instanceof Error ? e.message : String(e)}`); });
