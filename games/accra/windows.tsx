// Accra's own windows in the editor (its blocks, its people, its vehicles), what opens them, and their pages in the Assets window.
import { run } from '../../src/editor/frame/commands';
import type { BrowsePage } from '../../src/editor/frame/browse';
import type { EditorGame } from '../../src/editor/game';
import { openAdam } from '../../src/editor/human/clay';
import { BlocksModal } from '../../src/editor/ui/BlocksModal';
import { CarsLibrary } from '../../src/editor/ui/CarsLibrary';
import { PeopleAssets, PeopleModal, openFaces } from '../../src/editor/ui/PeopleLibrary';
import { Note } from '../../src/editor/ui/props';
import { VehicleCards, VehiclesModal, openVehicles } from '../../src/editor/ui/VehiclesLibrary';

export const Windows = () => <><BlocksModal /><PeopleModal /><VehiclesModal /></>;

export const opens: NonNullable<EditorGame['opens']> = [
  { id: 'people', label: 'People (Adam)', icon: 'chm.human', run: openAdam },
  { id: 'faces', label: 'People library', icon: 'ppl.stand', run: () => openFaces(0) },
  { id: 'cars', label: 'Vehicles', icon: 'streetlife', run: () => openVehicles(0) },
  { id: 'blocks', label: 'City blocks', icon: 'blocks', at: 'blocks', run: () => run('blocks') },
];

function PeoplePage() {
  return <><PeopleAssets /><Note>The street's Sketchfab people's faces, hairstyles and outfits. Click one to edit it in the people library: a change shows on everyone who wears it.</Note></>;
}
function VehiclesPage() {
  return <><VehicleCards /><Note>The traffic's models: the eight built here and the converted cars. Click one to view it large, at each level of detail, as the game draws it.</Note></>;
}
export const pages: readonly BrowsePage[] = [
  { id: 'page:people', name: 'People', Component: PeoplePage }, { id: 'page:vehicles', name: 'Vehicles', Component: VehiclesPage }, { id: 'page:cars', name: 'Cars', Component: CarsLibrary },
];
