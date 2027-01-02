// What the editor has in a project that is not the city: a sky and a sun, a floor, lights, and models placed from the engine's
// library or brought in, and the rows of the packs it has on (./packs.ts). A row is here once what it makes is drawn on the project's page; the
// engine's other tools (roads, walls) join as what draws them is untied from the city (docs/research/studio, step 3).
import type { EntityBase } from '@sculptor/core/types';
import type { PackId } from '../../data/packs';
import { registerAccra, setPanes } from '../accra';
import type { EditorGame } from '../game';
import type { Floor } from '../../render/floor';
import { gameModule } from '../scripts/hooks';
import { assetsModule } from '../modules/assets';
import { lightsModule } from '../modules/lights';
import { modelsModule } from '../modules/models';
import { addPrefabs } from '../modules/prefabs';
import { addShakes } from '../modules/shakes';
import { triggersModule } from '../modules/triggers';
import { settingsModule } from '../modules/settings';
import { assetsPanel } from '../panels/asset';
import { lightPanel } from '../panels/lights';
import { triggersPanel } from '../panels/trigger';
import { skyRow, sunRow } from '../panels/sky';
import type { Items } from '../ui/panel/items';
import { BlocksModal } from '../ui/BlocksModal';
import { blockRowsRemoved, blocksModule } from '../modules/blocks';
import { run } from '../frame/commands';
import { blankBlocks, withMarks } from './blocks';
import { floorRow } from './floor';
import { PACK_IN } from './packs';

const PANES: Readonly<Record<string, (e: EntityBase) => Items>> = { assets: assetsPanel, lights: lightPanel, triggers: triggersPanel };
const TOOLS = new Set(['select', 'move', 'rotate', 'scale', 'zoom', 'place.light', 'place.asset', 'place.trigger', 'blocks']);

export const blankGame = (name: string, floor: Floor, packs: ReadonlySet<PackId>): EditorGame => ({
  name, place: 'the world', city: false, blocks: blankBlocks(floor), plays: false, scripts: true, tools: new Set([...TOOLS, ...[...packs].flatMap((p) => PACK_IN[p].tools ?? [])]),
  Windows: BlocksModal, opens: [{ id: 'blocks', label: 'Blocks', icon: 'blocks', at: 'blocks', run: () => run('blocks') }], remove: blockRowsRemoved,
  register() {
    setPanes(Object.assign({}, PANES, ...[...packs].map((p) => PACK_IN[p].panes)) as typeof PANES);
    registerAccra(gameModule());
    registerAccra(modelsModule());
    registerAccra(settingsModule(skyRow()));
    registerAccra(settingsModule(sunRow()));
    registerAccra(withMarks(settingsModule(floorRow(floor))));
    registerAccra(blocksModule());
    registerAccra(assetsModule());
    registerAccra(lightsModule());
    registerAccra(triggersModule());
    addPrefabs();
    addShakes();
    for (const p of packs) PACK_IN[p].rows();
  },
});
