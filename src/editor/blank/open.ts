// A project that is not the city, open in the editor: a flat floor of its own blocks under a sky and a sun, and its world.json. None of
// the city is asked for: no data, no edits. (./main.ts reads which project, and fetches this only then.)
import { getQuality } from '../../core/quality';
import type { Manifest } from '../../data/manifest';
import { openProject, project, type ProjectFile } from '../../data/project';
import { WorldEdits } from '../../data/worldEdits';
import { Frame } from '../../geo/frame';
import { floorOf, frameOf, projectScene } from '../../player/scene';
import { EditStore } from '../../roads/edits';
import { openBare } from './bare';
import { blankGame } from './game';
import { startRoom } from '../live/room';
import { sync } from '../plugins/store';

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
  const floor = floorOf(p, worldEdits.data), dataRoot = project().root;
  await openBare({
    q, frame, manifest, dataRoot, level: 0, floorAt: (x, y) => floor.at(x, y), shadows: true, worldEdits, cityEdits, game: blankGame(p.name, floor),
    dress({ renderer, scene, camera, terrain, shared }) {
      const w = projectScene({ renderer, scene, camera, terrain, shared, q, floor, dataRoot, data: () => worldEdits.data });
      return { lights: w.lights, night: w.night, setNight: w.setNight, placed: (d) => w.lights.join(d), own: { sky: w.sky, localLights: w.lamps, hour: w.hour }, frame: w.frame, draw: w.draw };
    },
  });
  await startRoom();
  await sync();
}
