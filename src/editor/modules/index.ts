// The game's editor modules, registered in Clay's registry (order: Layers and dock order), plus Clay's own two
// context-menu contributions that belong to no subsystem (the selection's rows, the empty canvas's).
import { registerCanvasMenu } from '@sculptor/state/canvasMenu';
import { registerSelectionMenu } from '@sculptor/state/selectionMenu';
import { setEditPolicy, useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { moduleOf, registerAccra, setPanes } from '../accra';
import { settingsModule } from './settings';
// (each module's Properties pane, and the settings rows, which are config through and through: src/editor/panels)
import { PANES } from '../panels';
import { cloudsRow, moonRow, skyBackdropRow, skyRow, starsRow, sunRow, weatherRow } from '../panels/sky';
import { groundRow } from '../panels/ground';
import { seaRow } from '../panels/sea';
import { inlandRow } from '../panels/waterBodies';
import { lifeRow } from '../panels/streetLife';
import { cityLayersModule } from './cityLayers';
import { facesModule } from './faces';
import { carEditsModule } from './carEdits';
import { hairModule } from './hair';
import { clothingModule } from './clothing';
import { heroClothesModule } from './heroClothes';
import { mallShopsModule } from './mallShops';
import { characterRigModule } from './characterRig';
import { ambienceRow } from '../panels/ambience';
import { sculptModule } from './sculpt';
import { paintModule } from './paint';
import { powerLinesModule } from './powerLines';
import { bridgesModule } from './bridges';
import { tunnelsModule } from './tunnels';
import { textModule } from './text';
import { lightsModule } from './lights';
import { substationsModule } from './substations';
import { railModule } from './rail';
import { wallsModule } from './walls';
import { kerbsModule } from './kerbs';
import { markingsModule } from './markings';
import { furnitureModule } from './furniture';
import { cityBinsModule } from './cityBins';
import { cityStandsModule } from './cityStands';
import { gatesModule } from './gates';
import { surfacesModule } from './surfaces';
import { dropsModule } from './drops';
import { drainsModule } from './drains';
import { hedgesModule } from './hedges';
import { waterBodiesModule } from './water';
import { vegAreasModule } from './vegAreas';
import { settlementsModule } from './settlements';
import { triggersModule } from './triggers';
import { aquaticModule } from './aquatic';
import { sandGroupModules, sandModule } from './sand';
import { printShapesModule, shoreGroupModules, tracksModule, wracksModule } from './shoreLines';
import { splashGroupModule, splashPointsModule } from './splashPoints';
import { hullHolesModule } from './hullHoles';
import { seaLifeGroupModule, seaLifeModule } from './seaLife';
import { seaObjectModules } from './seaObjects';
import { seaPartsModule } from './seaParts';
import { grassGroupModule, grassModule } from './grass';
import { fxModule } from './fx';
import { polesModule } from './poles';
import { flagsModule } from './flags';
import { waterFeaturesModule } from './waterFeatures';
import { riversModule } from './rivers';
import { bridgePathsModule } from './bridgePaths';
import { signsModule } from './signs';
import { soundModule } from './sound';
import { roadsModule } from './roads';
import { cityRoadsModule } from './cityRoads';
import { drawnRoadsModule } from './drawnRoads';
import { blockRowsRemoved, blocksModule } from './blocks';
import { buildingsModule } from './buildings';
import { assetsModule } from './assets';
import { landmarksModule } from './landmarks';
import { fuelModule } from './fuel';
import { streetPathsModule } from './streetPaths';
import { selectionModule } from '../selection';
import { modelsModule } from './models';
import { loadExtensions } from '../extensions';
import { registerAdam } from '../human/clay';

let done = false;

export function registerAccraModules(): void {
  if (done) return;
  done = true;
  // (the panes first: registration attaches each module's by its id, the extensions' too)
  setPanes(PANES);
  // extensions first: they add fields to the settings rows made below (src/editor/extensions.ts)
  loadExtensions();
  // (first: while a model is edited where it stands, a press on the view is the model editor's: src/editor/model)
  registerAccra(modelsModule());
  registerAccra(settingsModule(skyRow()));
  // (its parts, flight-sim's Sky group: seeded in the reverse of this order, so Layers lists Stars, Sky backdrop, Sun,
  // Moon, Clouds under the Sky)
  for (const r of [weatherRow(), cloudsRow(), moonRow(), sunRow(), skyBackdropRow(), starsRow()]) registerAccra(settingsModule(r));
  // (before the Ground: both are `terrain`, and a sculpt layer's kind finds the first; the Ground row goes by its id)
  registerAccra(sculptModule());
  registerAccra(paintModule());
  registerAccra(settingsModule(groundRow()));
  // (before the Sea and the Water bodies group's settings, which are `water` too: those rows find their modules by
  // their ids, a water body by its kind)
  registerAccra(waterBodiesModule());
  registerAccra(settingsModule(seaRow()));
  registerAccra(settingsModule(inlandRow()));
  // (the city's own layers, each a view as the Ground is: Buildings, Roads, Street detail, Trees and plants, ...)
  registerAccra(cityLayersModule());
  registerAccra(settingsModule(lifeRow()));
  // (Adam, Adam (adam/, moved in on 6 Dec 2026): its characters' row under Street life, its Assets section,
  // and its window, which the toolbox's Human opens and which takes the old People window's place)
  registerAdam();
  // (the Sketchfab people's faces, hair and clothing, under Street life: src/editor/ui/PeopleLibrary.tsx)
  registerAccra(facesModule());
  registerAccra(hairModule());
  registerAccra(clothingModule());
  registerAccra(heroClothesModule());
  // (the People window's Rig and Pose modes' work: the poses, the main character's painted weights)
  registerAccra(characterRigModule());
  // (the traffic's cars as the vehicles' viewer changed them: src/editor/ui/VehiclesLibrary.tsx)
  registerAccra(carEditsModule());
  // (the paths the street life follows, drawn and edited: src/editor/modules/streetPaths.tsx; Kobina, 9 Dec 2026)
  registerAccra(streetPathsModule());
  registerAccra(drawnRoadsModule());
  registerAccra(roadsModule());
  registerAccra(cityRoadsModule());
  registerAccra(landmarksModule());
  registerAccra(mallShopsModule());
  // (no rows in Layers: a station is picked in the view or in Fly-to)
  registerAccra(fuelModule());
  // (no rows: the ground selection the brushes keep to, its marquee tools and their options)
  registerAccra(selectionModule());
  registerAccra(blocksModule());
  registerAccra(buildingsModule());
  registerAccra(assetsModule());
  // (the holes in its boats, each under its boat: src/editor/modules/hullHoles.tsx)
  registerAccra(hullHolesModule());
  registerAccra(powerLinesModule());
  registerAccra(bridgesModule());
  registerAccra(tunnelsModule());
  registerAccra(textModule());
  registerAccra(lightsModule());
  registerAccra(substationsModule());
  registerAccra(railModule());
  registerAccra(wallsModule());
  registerAccra(gatesModule());
  registerAccra(kerbsModule());
  registerAccra(markingsModule());
  registerAccra(surfacesModule());
  registerAccra(dropsModule());
  registerAccra(furnitureModule());
  registerAccra(cityBinsModule());
  registerAccra(cityStandsModule());
  registerAccra(drainsModule());
  registerAccra(hedgesModule());
  registerAccra(vegAreasModule());
  registerAccra(settlementsModule());
  registerAccra(triggersModule());
  registerAccra(aquaticModule());
  // (the beach's sand: its patches and its kinds; src/editor/modules/sand.tsx)
  registerAccra(sandModule());
  sandGroupModules().forEach(registerAccra);
  // (its wrack lines, tracks and print shapes: src/editor/modules/shoreLines.tsx)
  registerAccra(wracksModule());
  registerAccra(tracksModule());
  registerAccra(printShapesModule());
  shoreGroupModules().forEach(registerAccra);
  registerAccra(splashPointsModule());
  registerAccra(splashGroupModule());
  registerAccra(seaLifeModule());
  registerAccra(seaLifeGroupModule());
  // (the Sea's named parts, under its row: src/editor/modules/seaParts.tsx; after the drawn areas, so listed over them)
  registerAccra(seaPartsModule());
  // (what is drawn on it: surf, sandbars, beach beds, rock shelves, rips, boat runs, harbour water, water looks, wave styles)
  seaObjectModules().forEach(registerAccra);
  registerAccra(grassModule());
  registerAccra(grassGroupModule());
  registerAccra(fxModule());
  registerAccra(polesModule());
  registerAccra(flagsModule());
  registerAccra(waterFeaturesModule());
  registerAccra(riversModule());
  registerAccra(bridgePathsModule());
  registerAccra(signsModule());
  registerAccra(soundModule());
  // (after the sounds: both are `sound`, and a placed sound's kind finds the first; this row goes by its id)
  registerAccra(settingsModule(ambienceRow()));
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
      if (!ok) useEditor.getState().setStatus(e.kind === 'seapart' ? `${e.name} stays where it is: it is a part of the Sea` : `${e.name} stays where it is: a building or plant of a block is filed in its block`);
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
