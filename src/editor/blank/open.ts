// A project that is not the city, open in the editor: a flat floor of its own blocks under a sky and a sun, and its world.json. None of
// the city is asked for: no data, no edits. (./main.ts reads which project, and fetches this only then.)
import type { Vector3 } from 'three';
import { getQuality } from '../../core/quality';
import type { Manifest } from '../../data/manifest';
import { openProject, project, type ProjectFile } from '../../data/project';
import { WorldEdits } from '../../data/worldEdits';
import { Frame } from '../../geo/frame';
import { canvasFor, floorOf, frameOf, packsIn, projectScene } from '../../player/scene';
import { dayTime, setDayNow, sunAt } from '../../render/dayTime';
import { EditStore } from '../../roads/edits';
import type { PlacedCar } from '../../data/cars';
import type { PlacedPerson } from '../../data/people';
import type { PlantsPack } from '../../player/packs/plants';
import type { EditorHost } from '../host';
import { carsBy } from '../modules/ownCars';
import { adamFirst, peopleBy } from '../modules/ownPeople';
import { grownBy } from '../modules/ownTrees';
import { openBare } from './bare';
import { blankGame } from './game';
import { inSight, onSight, sightOf } from '../inSight';
import { thingsBy } from './overhead';
import { startRoom } from '../live/room';
import { sync } from '../plugins/store';

/** what the plants' rows, tools and panes ask the host for: their drawer, and that some blocks' plants are made again */
const plantsHost = (p: PlantsPack): Partial<EditorHost> => {
  grownBy(p);
  return { veg: () => p.veg, pool: { setEdits: () => { /* it reads the world itself */ } } as unknown as EditorHost['pool'],
    streaming: { refresh: (_: unknown, x0: number, y0: number, x1: number, y1: number) => p.changed(x0, y0, x1, y1) } as unknown as EditorHost['streaming'] };
};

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
  const floor = floorOf(p, worldEdits.data), dataRoot = project().root, packs = packsIn(p);
  let turn: { sun(): Vector3; set(az: number, el: number): void } | null = null;
  if (packs.has('people')) await adamFirst();
  await openBare({
    q, frame, manifest, dataRoot, level: 0, floorAt: (x, y) => floor.at(x, y), shadows: true, worldEdits, cityEdits, game: blankGame(p.name, floor, packs), canvas: canvasFor(packs, q),
    async dress({ renderer, scene, camera, terrain, shared }) {
      const w = await projectScene({ renderer, scene, camera, terrain, frame, shared, q, floor, dataRoot, data: () => sightOf(worldEdits.data), packs });
      turn = { sun: w.sun, set: w.setSun };
      if (w.cars) { const c = w.cars; carsBy(Object.create(c, { cars: { value: (l?: readonly PlacedCar[]) => c.cars(l?.filter((p) => inSight(p.x, p.y))) } }) as typeof c); }
      if (w.people) { const c = w.people; peopleBy(Object.create(c, { changed: { value: (l?: readonly PlacedPerson[]) => c.changed(l?.filter((p) => inSight(p.x, p.y))) } }) as typeof c); }
      // (blocks isolated: what each of them draws is read again, with what stands outside left out)
      const all = frame.detail;
      w.lights.book.sight = inSight;
      onSight(() => { w.lights.derive(); w.cars?.cars(); w.people?.changed(); w.plants?.changed(all[0], all[1], all[2] - 1, all[3] - 1); });
      return { lights: w.lights, night: w.night, setNight: w.setNight, placed: (d) => { thingsBy(d); d.now = (l) => l.filter((p) => inSight(p.x, p.y)); onSight(() => d.rebuild()); w.lights.join(d); }, own: { sky: w.sky, localLights: w.lamps, hour: w.hour, ...(w.own && { lighting: w.own.lighting, weather: w.own.weather, clouds: () => w.own!.clouds, skies: () => w.own!.skies, weathers: () => w.own!.weathers, doors: () => w.own!.doors, rain: w.own.rain }), ...(w.water && { fountains: w.water.fountains, rivers: w.water.rivers }), ...(w.plants && plantsHost(w.plants)), ...(w.cars && { life: () => w.cars!.life }) }, frame: w.frame, draw: w.draw, resize: w.resize };
    },
  });
  // (the hour, laid a moment after the rows were read, would take the place of a sun set by hand)
  const sun = worldEdits.data.settings.sun;
  if (sun?.sunAz !== undefined || sun?.sunEl !== undefined) { setDayNow(dayTime()); const now = sunAt(turn!.sun()); turn!.set(Number(sun.sunAz ?? now.az), Number(sun.sunEl ?? now.el)); }
  await startRoom();
  await sync();
}
