// The game's editor modules, registered in Clay's registry (order: Layers and dock order), plus Clay's own two
// context-menu contributions that belong to no subsystem (the selection's rows, the empty canvas's).
import { registerCanvasMenu } from '@sculptor/state/canvasMenu';
import { registerSelectionMenu } from '@sculptor/state/selectionMenu';
import { registerAccra } from '../accra';
import { groundModule, inlandModule, lifeModule, seaModule, skyModule } from './world';
import { roadsModule } from './roads';
import { drawnRoadsModule } from './drawnRoads';
import { blocksModule } from './blocks';
import { buildingsModule } from './buildings';
import { assetsModule } from './assets';
import { landmarksModule } from './landmarks';
import { loadExtensions } from '../extensions';

let done = false;

export function registerAccraModules(): void {
  if (done) return;
  done = true;
  // extensions first: they add fields to the settings rows made below (src/editor/extensions.ts)
  loadExtensions();
  registerAccra(skyModule());
  registerAccra(groundModule());
  registerAccra(seaModule());
  registerAccra(inlandModule());
  registerAccra(lifeModule());
  registerAccra(drawnRoadsModule());
  registerAccra(roadsModule());
  registerAccra(landmarksModule());
  registerAccra(blocksModule());
  registerAccra(buildingsModule());
  registerAccra(assetsModule());
  registerSelectionMenu();
  registerCanvasMenu();
}
