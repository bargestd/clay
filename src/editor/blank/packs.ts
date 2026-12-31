// A pack's rows, tools and panes in a project's editor, put in only where the project has the pack on (src/data/packs.ts). The city's own
// modules, as they are: a pack's drawing is src/player/packs/<id>.ts, which hands the editor what they ask the host for (./open.ts).
import type { EntityBase } from '@sculptor/core/types';
import type { PackId } from '../../data/packs';
import { registerAccra } from '../accra';
import { lakesModule, lakesPanel } from '../modules/lakes';
import { riversModule } from '../modules/rivers';
import { settingsModule } from '../modules/settings';
import { waterFeaturesModule } from '../modules/waterFeatures';
import { openSeaRow } from '../panels/openSea';
import { riverPanel } from '../panels/river';
import { waterFeaturePanel } from '../panels/waterFeature';
import { cloudsRow, moonRow, skyBackdropRow, starsRow, weatherRow } from '../panels/sky';
import type { Items } from '../ui/panel/items';

export interface PackIn {
  /** its rows, after the project's own */
  rows(): void;
  tools?: readonly string[];
  panes?: Readonly<Record<string, (e: EntityBase) => Items>>;
}
export const PACK_IN: Record<PackId, PackIn> = {
  sky: { rows() { for (const row of [skyBackdropRow, cloudsRow, weatherRow, moonRow, starsRow]) registerAccra(settingsModule(row())); } },
  water: {
    // (the lakes before the sea: both are water, and a row is its kind's first module's; the sea's one row is found by its name)
    rows() { registerAccra(lakesModule()); registerAccra(settingsModule(openSeaRow())); registerAccra(riversModule()); registerAccra(waterFeaturesModule()); },
    tools: ['place.water', 'spline.river', 'place.waterfeature'], panes: { lakes: lakesPanel, rivers: riverPanel, waterfeatures: waterFeaturePanel },
  },
};
