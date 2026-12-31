// What the editor has in a project that is not the city: a sky and a sun, a floor, lights, and models placed from the engine's
// library or brought in. A row is here once what it makes is drawn on the project's page; the engine's other tools
// (roads, walls, plants, water) join this list as what draws them is untied from the city (docs/research/studio, step 3).
import type { EntityBase } from '@sculptor/core/types';
import { registerAccra, setPanes } from '../accra';
import type { EditorGame } from '../game';
import type { Floor } from '../../render/floor';
import { assetsModule } from '../modules/assets';
import { lightsModule } from '../modules/lights';
import { modelsModule } from '../modules/models';
import { settingsModule } from '../modules/settings';
import { assetsPanel } from '../panels/asset';
import { lightPanel } from '../panels/lights';
import { skyRow, sunRow } from '../panels/sky';
import type { Items } from '../ui/panel/items';
import { floorRow } from './floor';

const PANES: Readonly<Record<string, (e: EntityBase) => Items>> = { assets: assetsPanel, lights: lightPanel };
const TOOLS = new Set(['select', 'move', 'rotate', 'scale', 'zoom', 'place.light', 'place.asset']);

export const blankGame = (name: string, floor: Floor): EditorGame => ({
  name, place: 'the world', city: false, plays: false, scripts: true, tools: TOOLS,
  register() {
    setPanes(PANES);
    registerAccra(modelsModule());
    registerAccra(settingsModule(skyRow()));
    registerAccra(settingsModule(sunRow()));
    registerAccra(settingsModule(floorRow(floor)));
    registerAccra(assetsModule());
    registerAccra(lightsModule());
  },
});
