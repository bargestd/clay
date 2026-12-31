// A project that is not the city, open in the editor: a flat floor of its own blocks under a sky and a sun, and its world.json. None of
// the city is asked for: no data, no edits. (./main.ts reads which project, and fetches this only then.)
import * as THREE from 'three';
import { getQuality } from '../../core/quality';
import type { Manifest } from '../../data/manifest';
import { openProject, project, type ProjectFile } from '../../data/project';
import { WorldEdits } from '../../data/worldEdits';
import { Frame, type Bounds, type FrameJson } from '../../geo/frame';
import { ownDay, dayTime } from '../../render/dayTime';
import { FLOOR, Floor } from '../../render/floor';
import { LocalLights } from '../../render/lights';
import { GameLights } from '../../render/lights/gameLights';
import { Sky } from '../../render/sky';
import { EditStore } from '../../roads/edits';
import { openBare } from './bare';
import { blankGame } from './game';
import { startRoom } from '../live/room';
import { sync } from '../plugins/store';

/** the world's frame: a grid of blocks with one round the middle. Its north and east are only names: it is nowhere on the globe */
function frameOf(p: ProjectFile): FrameJson {
  const [w, h] = p.grid, half = (n: number): number => (n * p.block) / 2, detail: Bounds = [-half(w), -half(h), half(w), half(h)], far = 20000;
  return { proj4: '', lat0: 0, lon0: 0, chunk: p.block, pack: p.block, detail, ring: [detail[0] - far, detail[1] - far, detail[2] + far, detail[3] + far],
    chunkGrid: [w, h], packGrid: [w, h], quant: 0.05 };
}
const SHADOW = 90;

export async function openOn(id: string, p: ProjectFile): Promise<void> {
  openProject(id, p.name);
  document.title = `${p.name} · Clay`;
  const q = getQuality(new URLSearchParams(location.search)), json = frameOf(p), frame = new Frame(json), worldEdits = new WorldEdits(), cityEdits = new EditStore();
  await worldEdits.load();
  // (a project has no city edits: an empty list that is never written)
  await cityEdits.file.read('', cityEdits.data);
  cityEdits.save = () => Promise.resolve('file');
  const manifest: Manifest = { version: 1, generated: '', compression: 'gzip', frame: json, packGrid: json.packGrid, packs: [], stats: {}, attribution: [],
    files: { overview: '', terrain: '', places: '', bookmarks: '', landmarks: '', ground: '', macro: { carpet: '', ground: '', ring: '', carpetHalf: '', groundHalf: '', ringHalf: '' } },
    bytes: { overview: 0, terrain: 0, packs: 0, ground: 0, roadPacks: 0 } };
  const floor = new Floor(p.block, p.grid[0] * p.grid[1]);
  floor.set(String(worldEdits.data.settings.floor?.blocks ?? FLOOR.blocks));
  await openBare({
    q, frame, manifest, dataRoot: `/__projects/${id}/`, level: 0, floorAt: (x, y) => floor.at(x, y), shadows: true, worldEdits, cityEdits, game: blankGame(p.name, floor),
    dress({ renderer, scene, camera, terrain, shared }) {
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
      scene.add(sun, sun.target);
      const at = new THREE.Vector3(), way = new THREE.Vector3(), step = (2 * SHADOW) / 2048;
      const setSun = (az: number, el: number): void => {
        const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
        sky.setSunDirection(way.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
      };
      const setNight = (on: boolean): void => sky.set(on);
      // (night is a switch of its own, as in the game: the lamps that burn by the clock come on with it)
      const hour = (): number => (sky.night ? 20.5 : dayTime() * 24);
      ownDay({ sun: () => sky.sun.position, setSun, night: () => sky.night, setNight });
      const lights = new GameLights({ lights: lamps, data: () => worldEdits.data, ground: (x, y) => terrain.heightAt(x, y), night: () => sky.night, around: () => null, dataRoot: `/__projects/${project().id}/` });
      lights.load();
      return {
        lights, night: () => sky.night, setNight, placed: (d) => lights.join(d),
        own: { sky, localLights: lamps, hour },
        frame() {
          sky.follow(camera);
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
          if (lamps) {
            lamps.time = performance.now() / 1000; lamps.hour = hour();
            lamps.frame(camera, sky.night, 0, 3);
            lamps.drawShadows(scene, camera);
            lamps.bind(true);
          }
          renderer.render(scene, camera);
          lamps?.bind(false);
        },
      };
    },
  });
  await startRoom();
  await sync();
}
