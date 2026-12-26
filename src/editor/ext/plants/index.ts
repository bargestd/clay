// The plants extension: editing the vegetation (src/render/vegetation.ts and its packs) in the editor. It stands on
// the vegetation's own code, which is not in every build, so the core editor never imports it: src/editor/extensions.ts
// finds it. It adds the plants of an isolated block (one entity each), the Place Plant and Paint Plants tools, the
// Assets panel's plants, the Trees switch in the status bar and the grass's season on the Ground row.
import { registerAccra } from '../../accra';
import { host } from '../../host';
import {
  addAssetSection, addBlockGroup, addSettingsField, addStatusControl, addStrokeTool, addToolBar, addToolButton, type Extension,
} from '../../extensions';
import { expandPlants, plantsModule } from './module';
import { paintTool } from './paint';
import { ImpostorsSwitch, PlantBar, usePlantItems, TreesSwitch } from './ui';
import { createElement } from 'react';

const ext: Extension = {
  register() {
    registerAccra(plantsModule());
    addBlockGroup({ key: 'plants', title: 'Plants', expand: (block) => void expandPlants(block) });
    addAssetSection({ order: 0, title: 'Plants', useItems: usePlantItems });
    addToolButton({ id: 'place.plant', icon: 'place.plant', label: 'Place a plant (the species in Assets)' });
    addToolButton({ id: 'paint.plant', icon: 'paint.plant', label: 'Paint plants: drag on the ground, Shift-drag takes them out' });
    addToolBar('place.plant', () => createElement(PlantBar));
    addToolBar('paint.plant', () => createElement(PlantBar, { paint: true }));
    addStrokeTool('paint.plant', paintTool);
    addStatusControl(TreesSwitch);
    addStatusControl(ImpostorsSwitch);
    // the grass's season (the vegetation's uniform, shared by the terrain, the lawns and the blades)
    addSettingsField('ground', {
      k: 'dry', label: 'Season (0 the rains … 1 harmattan)', type: 'number', min: 0, max: 1, step: 0.01, group: 'Grass',
      get: () => (host().shared as { uGrass?: { value: { y: number } } }).uGrass?.value.y,
      set: (v) => { const g = (host().shared as { uGrass?: { value: { y: number } } }).uGrass; if (g) g.value.y = Number(v); },
    });
  },
};

export const register = ext.register;
