// A pack's rows, tools and panes in a project's editor, put in only where the project has the pack on (src/data/packs.ts). The city's own
// modules, as they are: a pack's drawing is src/player/packs/<id>.ts, which hands the editor what they ask the host for (./open.ts).
import { createElement } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import type { PackId } from '../../data/packs';
import { registerAccra } from '../accra';
import { lakesModule, lakesPanel } from '../modules/lakes';
import { riversModule } from '../modules/rivers';
import { settingsModule } from '../modules/settings';
import { waterFeaturesModule } from '../modules/waterFeatures';
import { newTree, ownTreesModule } from '../modules/ownTrees';
import { armCar, armedCar, carRoadsModule, carsModule, trafficRow } from '../modules/ownCars';
import { carPanel, carRoadPanel } from '../panels/ownCars';
import { armedPerson, armPerson, charactersModule, openAdam, peopleModule, walksModule, whoever, whoKey } from '../modules/ownPeople';
import { personPanel, walkPanel } from '../panels/ownPeople';
import { peopleFrom } from '../../human/roots';
import { ownTreePanel } from '../panels/ownTree';
import { plantsPanel } from '../panels/plant';
import { setChoices, take } from '../ext/plants/choice';
import { plantsModule } from '../ext/plants/module';
import { paintTool } from '../ext/plants/paint';
import { PlantBar, usePlantItems } from '../ext/plants/ui';
import { addAssetSection, addStrokeTool, addToolBar, addToolButton } from '../extensions';
import { host } from '../host';
import { plantsOf } from '../../veg/own';
import { openSeaRow } from '../panels/openSea';
import { riverPanel } from '../panels/river';
import { waterFeaturePanel } from '../panels/waterFeature';
import { cloudsRow, moonRow, skyBackdropRow, starsRow, weatherRow } from '../panels/sky';
import type { Items } from '../ui/panel/items';
import { useEditor } from '@sculptor/state/store';
import { CARS } from '../../data/cars';
import type { BrowseItem } from '../frame/browse';
import { armTool } from '../toolAvailability';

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
  plants: {
    rows() {
      setChoices(() => plantsOf(host().worldEdits.data.trees)); take(0);
      registerAccra(ownTreesModule()); registerAccra(plantsModule());
      addAssetSection({ order: 0, title: 'Plants', useItems: () => [...usePlantItems(), { id: 'plant-new', name: 'A tree of your own', cat: 'Plants', icon: 'g:tree', words: 'eden tree make new', place: () => { void newTree(); return false; } }] });
      addToolButton({ id: 'place.plant', icon: 'place.plant', name: 'Place a plant', hint: 'the kind in Assets' });
      addToolButton({ id: 'paint.plant', icon: 'paint.plant', name: 'Paint plants', hint: 'drag on the ground, Shift-drag takes them out' });
      addToolBar('place.plant', () => createElement(PlantBar)); addToolBar('paint.plant', () => createElement(PlantBar, { paint: true })); addStrokeTool('paint.plant', paintTool);
    },
    tools: ['place.plant', 'paint.plant'], panes: { plants: plantsPanel, trees: ownTreePanel },
  },
  cars: {
    rows() {
      registerAccra(carsModule()); registerAccra(carRoadsModule()); registerAccra(settingsModule(trafficRow()));
      addAssetSection({ order: 1, title: 'Cars', useItems: () => {
        const on = useEditor((s) => s.activeTool) === 'place.car';
        return CARS.map((c, i): BrowseItem => ({ id: `car:${i}`, name: c.name, cat: 'Cars', icon: 'car', words: 'vehicle traffic', on: on && armedCar() === i, place: () => { armCar(i); return armTool('place.car', 'Car'); } }));
      } });
      addToolButton({ id: 'place.car', icon: 'place.car', name: 'Car', hint: 'click the ground: the kind in Assets; its paint and lamps in Properties' });
      addToolButton({ id: 'carroad.draw', icon: 'carroad.draw', name: 'Road for cars', hint: 'click along it, Enter or a double-click ends it · an end on another road joins it, two that cross make a junction · its lanes and speed in Properties' });
    },
    tools: ['place.car', 'carroad.draw'], panes: { owncars: carPanel, ownroads: carRoadPanel },
  },
  people: {
    rows() {
      // (Adam's window reads the same files as the pack's people)
      peopleFrom(new URL(`${import.meta.env.BASE_URL}people/own/`, location.href).href);
      registerAccra(peopleModule()); registerAccra(walksModule()); registerAccra(charactersModule());
      addAssetSection({ order: 2, title: 'People', useItems: () => {
        const on = useEditor((s) => s.activeTool) === 'place.person';
        useEditor((s) => s.entities.humans);
        return [...whoever().map((w): BrowseItem => ({ id: `person:${whoKey(w)}`, name: w.name, cat: 'People', icon: 'person', words: 'human character', on: on && armedPerson() === whoKey(w), place: () => { armPerson(whoKey(w)); return armTool('place.person', 'Person'); } })),
          { id: 'person-new', name: 'Make your own in Adam', cat: 'People', icon: 'person', words: 'adam character wardrobe clothes new', place: () => { openAdam(); return false; } }];
      } });
      addToolButton({ id: 'place.person', icon: 'place.person', name: 'Person', hint: 'click the ground: who in Assets; what they do in Properties' });
      addToolButton({ id: 'peoplepath.draw', icon: 'peoplepath.draw', name: 'Path for people', hint: 'click along it, Enter or a double-click ends it · how many walk it, and its width, in Properties' });
    },
    tools: ['place.person', 'peoplepath.draw'], panes: { ownpeople: personPanel, ownwalks: walkPanel },
  },
};
