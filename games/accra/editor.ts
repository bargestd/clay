// Accra's own list of what the editor has: every row, tool and pane of the city, in the order Scene entities shows them. The engine's
// editor knows none of them (src/editor/modules/index.ts); src/main.ts hands this over as it opens the editor, and a project that is not
// the city has a list of its own (src/editor/blank/game.ts), so nothing of Accra is in it.
import type { EditorGame } from '../../src/editor/game';
import { cityBlocks } from './blocks';
import { opens, pages, Windows } from './windows';
import { startRoadLive } from '../../src/editor/roadLive';
import { openAdam } from '../../src/editor/human/clay';
import { registerAccra, setPanes } from '../../src/editor/accra';
import { gameModule } from '../../src/editor/scripts/hooks';
import { settingsModule } from '../../src/editor/modules/settings';
// (each module's Properties pane, and the settings rows, which are config through and through: src/editor/panels)
import { PANES } from '../../src/editor/panels';
import { cloudsRow, moonRow, skyBackdropRow, skyRow, starsRow, sunRow, weatherRow } from '../../src/editor/panels/sky';
import { groundRow } from '../../src/editor/panels/ground';
import { seaRow } from '../../src/editor/panels/sea';
import { inlandRow } from '../../src/editor/panels/waterBodies';
import { lifeRow } from '../../src/editor/panels/streetLife';
import { cityLayersModule } from '../../src/editor/modules/cityLayers';
import { facesModule } from '../../src/editor/modules/faces';
import { carEditsModule } from '../../src/editor/modules/carEdits';
import { hairModule } from '../../src/editor/modules/hair';
import { clothingModule } from '../../src/editor/modules/clothing';
import { heroClothesModule } from '../../src/editor/modules/heroClothes';
import { mallShopsModule } from '../../src/editor/modules/mallShops';
import { homeModule } from '../../src/editor/modules/home';
import { jetsModule } from '../../src/editor/modules/jets';
import { characterRigModule } from '../../src/editor/modules/characterRig';
import { ambienceRow } from '../../src/editor/panels/ambience';
import { sculptModule } from '../../src/editor/modules/sculpt';
import { paintModule } from '../../src/editor/modules/paint';
import { powerLinesModule } from '../../src/editor/modules/powerLines';
import { bridgesModule } from '../../src/editor/modules/bridges';
import { tunnelsModule } from '../../src/editor/modules/tunnels';
import { textModule } from '../../src/editor/modules/text';
import { lightsModule } from '../../src/editor/modules/lights';
import { substationsModule } from '../../src/editor/modules/substations';
import { railModule } from '../../src/editor/modules/rail';
import { wallsModule } from '../../src/editor/modules/walls';
import { kerbsModule } from '../../src/editor/modules/kerbs';
import { markingsModule } from '../../src/editor/modules/markings';
import { furnitureModule } from '../../src/editor/modules/furniture';
import { cityBinsModule } from '../../src/editor/modules/cityBins';
import { cityStandsModule } from '../../src/editor/modules/cityStands';
import { gatesModule } from '../../src/editor/modules/gates';
import { surfacesModule } from '../../src/editor/modules/surfaces';
import { dropsModule } from '../../src/editor/modules/drops';
import { drainsModule } from '../../src/editor/modules/drains';
import { hedgesModule } from '../../src/editor/modules/hedges';
import { waterBodiesModule } from '../../src/editor/modules/water';
import { vegAreasModule } from '../../src/editor/modules/vegAreas';
import { settlementsModule } from '../../src/editor/modules/settlements';
import { triggersModule } from '../../src/editor/modules/triggers';
import { aquaticModule } from '../../src/editor/modules/aquatic';
import { sandGroupModules, sandModule } from '../../src/editor/modules/sand';
import { printShapesModule, shoreGroupModules, tracksModule, wracksModule } from '../../src/editor/modules/shoreLines';
import { splashGroupModule, splashPointsModule } from '../../src/editor/modules/splashPoints';
import { hullHolesModule } from '../../src/editor/modules/hullHoles';
import { seaLifeGroupModule, seaLifeModule } from '../../src/editor/modules/seaLife';
import { seaObjectModules } from '../../src/editor/modules/seaObjects';
import { seaPartsModule } from '../../src/editor/modules/seaParts';
import { grassGroupModule, grassModule } from '../../src/editor/modules/grass';
import { fxModule } from '../../src/editor/modules/fx';
import { polesModule } from '../../src/editor/modules/poles';
import { flagsModule } from '../../src/editor/modules/flags';
import { waterFeaturesModule } from '../../src/editor/modules/waterFeatures';
import { riversModule } from '../../src/editor/modules/rivers';
import { bridgePathsModule } from '../../src/editor/modules/bridgePaths';
import { signsModule } from '../../src/editor/modules/signs';
import { soundModule } from '../../src/editor/modules/sound';
import { roadsModule } from '../../src/editor/modules/roads';
import { cityRoadsModule } from '../../src/editor/modules/cityRoads';
import { drawnRoadsModule } from '../../src/editor/modules/drawnRoads';
import { blockRowsRemoved, blocksModule } from '../../src/editor/modules/blocks';
import { buildingsModule } from '../../src/editor/modules/buildings';
import { assetsModule } from '../../src/editor/modules/assets';
import { landmarksModule } from '../../src/editor/modules/landmarks';
import { fuelModule } from '../../src/editor/modules/fuel';
import { streetPathsModule } from '../../src/editor/modules/streetPaths';
import { selectionModule } from '../../src/editor/selection';
import { modelsModule } from '../../src/editor/modules/models';
import { addPrefabs } from '../../src/editor/modules/prefabs';
import { addShakes } from '../../src/editor/modules/shakes';
import { loadBuiltIn } from '../../src/editor/plugins/builtin';
import { registerAdam } from '../../src/editor/human/clay';

function register(): void {
  registerAccra(gameModule());
  setPanes(PANES);
  // (a road's edit laid out on the city as it is made: the dev server's)
  startRoadLive();
  // the plugins that come with Clay first: they add fields to the settings rows made below
  loadBuiltIn();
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
  registerAccra(homeModule());
  registerAccra(jetsModule());
  // (no rows in Layers: a station is picked in the view or in Fly-to)
  registerAccra(fuelModule());
  // (no rows: the ground selection the brushes keep to, its marquee tools and their options)
  registerAccra(selectionModule());
  registerAccra(blocksModule());
  registerAccra(buildingsModule());
  registerAccra(assetsModule());
  addPrefabs();
  addShakes();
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
}

export const accra: EditorGame = { name: 'City', place: 'the city', city: true, blocks: cityBlocks, plays: true, scripts: true, tools: null, register, remove: blockRowsRemoved,
  Windows, opens, pages, adam: openAdam };
