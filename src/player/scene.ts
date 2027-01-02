// What a project's world stands in, for whoever draws it: the editor (src/editor/blank/open.ts) and the game exported from it
// (./main.ts). One of each, so that a game looks as it did while it was made: its frame, its flat ground, a sky, a sun that casts, the
// lamps and the floor. Knows no editor.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { packsOf, type PackId } from '../data/packs';
import type { ProjectFile } from '../data/project';
import type { WorldEditsData } from '../data/worldEdits';
import type { HeightGrid, TerrainData, TerrainSampler } from '../gen/terrainSampler';
import type { Bounds, Frame, FrameJson } from '../geo/frame';
import { dayTime, ownDay } from '../render/dayTime';
import { FLOOR, Floor } from '../render/floor';
import { LocalLights } from '../render/lights';
import { GameLights } from '../render/lights/gameLights';
import type { SharedUniforms } from '../render/materials';
import { setPlaceInit } from '../render/placeWorker';
import { Sky } from '../render/sky';
import { loads } from './packs';

/** the world's frame: a grid of blocks with one round the middle. Its north and east are only names: it is nowhere on the globe */
export function frameOf(p: ProjectFile): FrameJson {
  const [w, h] = p.grid, half = (n: number): number => (n * p.block) / 2, detail: Bounds = [-half(w), -half(h), half(w), half(h)], far = 20000;
  return { proj4: '', lat0: 0, lon0: 0, chunk: p.block, pack: p.block, detail, ring: [detail[0] - far, detail[1] - far, detail[2] + far, detail[3] + far],
    chunkGrid: [w, h], packGrid: [w, h], quant: 0.05 };
}
/** ground as flat as a floor, `level` m up, and told to the worker that stands things on it */
export function flatGround(frame: Frame, level: number, dataRoot: string): TerrainData {
  const flat = (b: Bounds, res: number): HeightGrid => {
    const w = Math.ceil((b[2] - b[0]) / res), h = Math.ceil((b[3] - b[1]) / res);
    return { data: new Uint16Array(w * h).fill(level * 10), w, h, bounds: b, res };
  };
  const ground: TerrainData = { detail: flat(frame.detail, 250), ring: flat(frame.ring, 2000), hOffset: 0, hStep: 0.1 };
  setPlaceInit(() => ({ terrain: ground, classes: null, frame: { detail: frame.detail, chunk: frame.chunk, chunksX: frame.chunksX, chunksY: frame.chunksY }, dataRoot }));
  return ground;
}
export const plainUniforms = (): SharedUniforms => ({ uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
  uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 5000 }, uWet: { value: 0 },
  uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } });

export const floorOf = (p: ProjectFile, d: WorldEditsData): Floor => {
  const floor = new Floor(p.block, p.grid[0] * p.grid[1]);
  floor.set(String(d.settings.floor?.blocks ?? FLOOR.blocks));
  return floor;
};

const SHADOW = 90;
export interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; terrain: TerrainSampler; frame: Frame; shared: SharedUniforms; q: Quality; floor: Floor; dataRoot: string; data(): WorldEditsData; /** the packs that are on (src/data/packs.ts) */ packs: ReadonlySet<PackId> }
/** how the picture is made with these packs: with the sky's own lighting or the water's passes (Quality.light) the edges are its last pass's, and it is drawn as fine as the preset has it */
export const canvasFor = (packs: ReadonlySet<PackId>, q: Quality): { antialias: boolean; ratio: number } => { const own = packs.has('sky') || packs.has('water'); return { antialias: !(own && q.light), ratio: Math.min(devicePixelRatio, own ? q.pixelRatioCap : 2) }; };
export const packsIn = (p: ProjectFile): ReadonlySet<PackId> => packsOf(p);
export async function projectScene({ renderer, scene, camera, terrain, frame, shared, q, floor, dataRoot, data, packs }: In) {
  const skies = packs.has('sky') ? await loads.sky() : null, shade = skies?.shadeFor(renderer, q) ?? null;
  const lamps = LocalLights.install(renderer, q, q.lightShapes, true);
  if (q.lights > 0 && lamps) scene.userData.localLights = lamps;
  lamps?.attach(scene);
  const sky = new Sky(renderer, scene, shared);
  sky.fog.near = 2500; sky.fog.far = 14000;
  scene.add(floor.mesh);
  // (the sun as the sky has it, stood back from what is looked at so that it can cast: the sky's own is only a way)
  const sun = new THREE.DirectionalLight(), cam = sun.shadow.camera;
  sky.sun.visible = false;
  renderer.shadowMap.enabled = true;
  sun.castShadow = true; // core: the one light of a page the city's lighting is not on (docs/core part 3 takes it with the casters)
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  cam.left = cam.bottom = -SHADOW; cam.right = cam.top = SHADOW; cam.near = 1; cam.far = 600;
  // (the Sky pack's lighting has a sun of its own on High and Ultra)
  const own = skies ? await skies.skyPack({ renderer, scene, camera, sky, shared, q, floor, lamps, shade, ground: (x, y) => terrain.heightAt(x, y) }) : null;
  if (!own?.lighting) scene.add(sun, sun.target);
  const at = new THREE.Vector3(), way = new THREE.Vector3(), step = (2 * SHADOW) / 2048;
  const setSun = (az: number, el: number): void => {
    if (own?.setSun(az, el)) return;
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    sky.setSunDirection(way.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
  };
  const setNight = (on: boolean): void => { sky.set(on); own?.setNight(on); };
  // (night is a switch of its own, as in the game: the lamps that burn by the clock come on with it)
  const hour = (): number => (sky.night ? 20.5 : dayTime() * 24);
  const sunIs = (): THREE.Vector3 => (own?.lighting?.sun ?? sky.sun).position;
  ownDay({ sun: sunIs, setSun, night: () => sky.night, setNight });
  const lights = new GameLights({ lights: lamps, data, ground: (x, y) => terrain.heightAt(x, y), night: () => sky.night, around: () => null, dataRoot });
  lights.load();
  const water = packs.has('water') ? await loads.water().then((m) => m.waterPack({ renderer, scene, camera, sky, shared, q, floor, detail: frame.detail, ring: frame.ring, ground: (x, y) => terrain.heightAt(x, y), data, post: own?.lighting?.post ?? null, sun: () => own?.lighting?.sun ?? sky.sun })) : null;
  const plants = packs.has('plants') ? await loads.plants().then((m) => m.plantsPack({ renderer, scene, camera, sky, shared, q, frame, level: terrain.heightAt(0, 0), data, post: own?.lighting?.post ?? null, sun: () => own?.lighting?.sun ?? sun, lit: !!own?.lighting })) : null;
  const cars = packs.has('cars') ? await loads.cars().then((m) => m.carsPack({ renderer, scene, camera, shared, q, terrain: terrain.t, level: terrain.heightAt(0, 0), data, post: own?.lighting?.post ?? null, sun: sunIs, night: () => sky.night, lit: !!own?.lighting })) : null;
  const people = packs.has('people') ? await loads.people().then((m) => m.peoplePack({ renderer, scene, camera, q, ground: (x, y) => terrain.heightAt(x, y), data, post: own?.lighting?.post ?? null, sun: () => own?.lighting?.sun ?? sun, hemi: sky.hemi })) : null;
  let step_ = 0;
  return {
    sky, lamps, lights, hour, sun: sunIs, setSun, setNight, night: () => sky.night,
    /** the Sky pack, where it is on */
    own,
    /** the Water pack, where it is on */
    water,
    /** the Plants pack, where it is on */
    plants,
    /** the Cars pack, where it is on */
    cars,
    /** the People pack, where it is on */
    people,
    resize(): void { own?.setSize(); water?.setSize(); },
    frame(dt: number) {
      sky.follow(camera);
      own?.frame(dt);
      water?.frame(step_ = dt);
      plants?.frame(dt);
      cars?.frame(dt);
      people?.frame(dt);
      if (own?.lighting) return;
      // (what is looked at: ahead on the floor, no farther than the shadows reach; kept to whole texels, so edges do not crawl)
      camera.getWorldDirection(way);
      const d = Math.min(SHADOW * 0.8, way.y < -0.02 ? camera.position.y / -way.y : SHADOW * 0.8);
      at.copy(camera.position).addScaledVector(way, d); at.y = 0;
      at.x = Math.round(at.x / step) * step; at.z = Math.round(at.z / step) * step;
      sun.target.position.copy(at);
      sun.position.copy(sky.sun.position).normalize().multiplyScalar(300).add(at);
      sun.color.copy(sky.sun.color); sun.intensity = sky.sun.intensity; sun.visible = sun.intensity > 0;
    },
    draw() {
      camera.updateMatrixWorld();
      people?.beforeRender();
      if (lamps) {
        lamps.time = performance.now() / 1000; lamps.hour = hour();
        lamps.frame(camera, sky.night, 0, 3);
        lamps.drawShadows(scene, camera);
      }
      if (own && !water?.own) { own.draw(); people?.afterRender(); return; }
      lamps?.bind(true);
      if (water?.own) water.draw(step_); else renderer.render(scene, camera);
      lamps?.bind(false);
      people?.afterRender();
    },
  };
}
