// The plants, as a plugin that comes with Clay (plugin.json beside this; src/editor/plugins/builtin.ts runs it): editing the vegetation
// (src/render/vegetation.ts and its packs). It stands on the vegetation's own code, which is not in every build, so the core editor never
// imports it. It adds the plants of an isolated block (one entity each), the Place Plant and Paint Plants tools, the Assets panel's
// plants, the Trees switch in the status bar and the grass's season on the Ground row.
import { createElement } from 'react';
import { host } from '../../host';
import type { OwnClay } from '../../plugins/builtin';
import { expandPlants, plantsModule } from './module';
import { paintTool } from './paint';
import { ImpostorsSwitch, PlantBar, usePlantItems, TreesSwitch } from './ui';

export default ({ tools, internal }: OwnClay): void => {
  internal.module(plantsModule());
  internal.blockGroup({ key: 'plants', title: 'Plants', expand: (block) => void expandPlants(block) });
  internal.assetSection({ order: 0, title: 'Plants', useItems: usePlantItems });
  void tools.add({ id: 'place.plant', name: 'Place a plant', hint: 'the species in Assets' });
  void tools.add({ id: 'paint.plant', name: 'Paint plants', hint: 'drag on the ground, Shift-drag takes them out' });
  internal.toolBar('place.plant', () => createElement(PlantBar));
  internal.toolBar('paint.plant', () => createElement(PlantBar, { paint: true }));
  internal.strokeTool('paint.plant', paintTool);
  internal.statusControl(TreesSwitch);
  internal.statusControl(ImpostorsSwitch);
  // the grass's season (the vegetation's uniform, shared by the terrain, the lawns and the blades)
  internal.settingsField('ground', {
    k: 'dry', label: 'Season (0 the rains … 1 harmattan)', type: 'number', min: 0, max: 1, step: 0.01, group: 'Grass',
    get: () => (host().shared as { uGrass?: { value: { y: number } } }).uGrass?.value.y,
    set: (v) => { const g = (host().shared as { uGrass?: { value: { y: number } } }).uGrass; if (g) g.value.y = Number(v); },
  });
};
