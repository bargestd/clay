// The game's editor modules, registered in Clay's registry (order: Layers and dock order), plus Clay's own two
// context-menu contributions that belong to no subsystem (the selection's rows, the empty canvas's).
import { registerCanvasMenu } from '@sculptor/state/canvasMenu';
import { registerSelectionMenu } from '@sculptor/state/selectionMenu';
import { setEditPolicy, useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { moduleOf, registerAccra } from '../accra';
import { ambienceModule, weatherModule, cloudsModule, groundModule, inlandModule, lifeModule, moonModule, seaModule, skyBackdropModule, skyModule, starsModule, sunModule } from './world';
import { sculptModule } from './sculpt';
import { paintModule } from './paint';
import { powerLinesModule } from './powerLines';
import { bridgesModule } from './bridges';
import { tunnelsModule } from './tunnels';
import { textModule } from './text';
import { wallsModule } from './walls';
import { drainsModule } from './drains';
import { hedgesModule } from './hedges';
import { waterBodiesModule } from './water';
import { vegAreasModule } from './vegAreas';
import { settlementsModule } from './settlements';
import { aquaticModule } from './aquatic';
import { fxModule } from './fx';
import { soundModule } from './sound';
import { roadsModule } from './roads';
import { cityRoadsModule } from './cityRoads';
import { drawnRoadsModule } from './drawnRoads';
import { blockRowsRemoved, blocksModule } from './blocks';
import { buildingsModule } from './buildings';
import { assetsModule } from './assets';
import { landmarksModule } from './landmarks';
import { fuelModule } from './fuel';
import { selectionModule } from '../selection';
import { loadExtensions } from '../extensions';

let done = false;

export function registerAccraModules(): void {
  if (done) return;
  done = true;
  // extensions first: they add fields to the settings rows made below (src/editor/extensions.ts)
  loadExtensions();
  registerAccra(skyModule());
  // (its parts, flight-sim's Sky group: seeded in the reverse of this order, so Layers lists Stars, Sky backdrop, Sun,
  // Moon, Clouds under the Sky)
  for (const m of [weatherModule(), cloudsModule(), moonModule(), sunModule(), skyBackdropModule(), starsModule()]) registerAccra(m);
  // (before the Ground: both are `terrain`, and a sculpt layer's kind finds the first; the Ground row goes by its id)
  registerAccra(sculptModule());
  registerAccra(paintModule());
  registerAccra(groundModule());
  // (before the Sea and the Water bodies group's settings, which are `water` too: those rows find their modules by
  // their ids, a water body by its kind)
  registerAccra(waterBodiesModule());
  registerAccra(seaModule());
  registerAccra(inlandModule());
  registerAccra(lifeModule());
  registerAccra(drawnRoadsModule());
  registerAccra(roadsModule());
  registerAccra(cityRoadsModule());
  registerAccra(landmarksModule());
  // (no rows in Layers: a station is picked in the view or in Fly-to)
  registerAccra(fuelModule());
  // (no rows: the ground selection the brushes keep to, its marquee tools and their options)
  registerAccra(selectionModule());
  registerAccra(blocksModule());
  registerAccra(buildingsModule());
  registerAccra(assetsModule());
  registerAccra(powerLinesModule());
  registerAccra(bridgesModule());
  registerAccra(tunnelsModule());
  registerAccra(textModule());
  registerAccra(wallsModule());
  registerAccra(drainsModule());
  registerAccra(hedgesModule());
  registerAccra(vegAreasModule());
  registerAccra(settlementsModule());
  registerAccra(aquaticModule());
  registerAccra(fxModule());
  registerAccra(soundModule());
  // (after the sounds: both are `sound`, and a placed sound's kind finds the first; this row goes by its id)
  registerAccra(ambienceModule());
  registerSelectionMenu();
  registerCanvasMenu();
  // what Layers' Group, Duplicate, Delete and drag may do to the game's rows (Clay's store asks: EditPolicy)
  setEditPolicy({
    remove: blockRowsRemoved,
    canCopy: (e, all) => {
      if (copyable(e, all)) return true;
      useEditor.getState().setStatus(`${e.name} cannot be copied: it is one of the city's own (Place tools make new things)`);
      return false;
    },
    canMove: (e, parentId, all) => {
      const m = moduleOf(e), ok = !m?.canReparent || m.canReparent(e, parentId ? all[parentId] ?? null : null);
      if (!ok) useEditor.getState().setStatus(`${e.name} stays where it is: a building or plant of a block is filed in its block`);
      return ok;
    },
  });
}

/** a row Duplicate can copy: one whose module makes copies (a structure, a drawn road), or a group of only those */
function copyable(e: EntityBase, all: Record<string, EntityBase>): boolean {
  if (e.kind === 'group') {
    if (e.data.view) return false;
    const kids = Object.values(all).filter((c) => c.parentId === e.id);
    return kids.length > 0 && kids.every((c) => copyable(c, all));
  }
  return moduleOf(e)?.duplicable?.(e) === true;
}
