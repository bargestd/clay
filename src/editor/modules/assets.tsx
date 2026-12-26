// Assets: what can be placed, as Clay's asset browser offers its own (a card to pick and place, or to drag into the view). Placing
// arms its tool with that kind; a drag drops one where it lands. The footbridge designs here; extensions
// add theirs (the plants: src/editor/ext/plants). A placed asset's Properties are src/editor/panels/asset.tsx
// (its record, drawing and library: src/editor/modules/placedAssets.tsx).
import { useEditor } from '@sculptor/state/store';
import { placeAtPoint } from '@sculptor/modules/placement';
import type { AccraModule } from '../accra';
import { assetActs } from '../assetActs';
import { useTools } from '../tools';
import { Note } from '../ui/props';
import { PeopleAssets } from '../ui/PeopleLibrary';
import { CarsLibrary } from '../ui/CarsLibrary';
import { VehicleCards } from '../ui/VehiclesLibrary';
import { placeCar } from '../carLibrary';
import { DESIGNS } from '../../roads/footbridge';
import type { FootbridgeStyle } from '../../roads/types';
import { assetSectionList } from '../extensions';
import { Browser } from '../frame/Browser';
import type { BrowseItem, BrowsePage } from '../frame/browse';
import { armTool, toolBlocked } from '../toolAvailability';
import { useBuildingItems } from './placedBuildings';
import { afloat, ASSETS, applyAsset, assetBounds, assetHit, assetMenu, isAsset, placeLibraryAsset, previewAsset, removedAsset, saveAssets, seedAssets, useLibraryItems, warmAssets } from './placedAssets';

/** an asset dropped into the view (Clay's App calls this with the drag's id and the point under the drop) */
export function placeAsset(id: string, point: readonly number[]): void {
  const [kind, arg] = id.split(':');
  const t = useTools.getState();
  if (kind === 'plant') { t.set({ plantSpecies: Number(arg) }); placeAtPoint('place.plant', point[0], point[1], point[2]); }
  else if (kind === 'building') { if (arg) t.set({ buildingCategory: arg }); placeAtPoint('place.building', point[0], point[1], point[2]); }
  else if (kind === 'asset') placeLibraryAsset(id.slice(6), point);
  else if (kind === 'footbridge') { t.set({ bridgeStyle: arg in DESIGNS ? arg as FootbridgeStyle : 'arch' }); placeAtPoint('place.structure', point[0], point[1], point[2]); }
  else if (kind === 'sound') { t.set({ soundId: arg }); if (!toolBlocked('place.sound')) placeAtPoint('place.sound', point[0], point[1], point[2]); }
  else if (kind === 'car' && arg) placeCar(arg, 0, point);
}

/** the footbridges' designs, and what is not made yet */
function useOwnItems(): BrowseItem[] {
  const tool = useEditor((s) => s.activeTool), style = useTools((s) => s.bridgeStyle);
  return [
    ...Object.entries(DESIGNS).map(([k, d]): BrowseItem => ({
      id: `footbridge:${k}`, name: d.label, cat: 'Footbridges', icon: 'place.structure', words: 'bridge road structure', on: tool === 'place.structure' && style === k,
      place: () => { useTools.getState().set({ bridgeStyle: k as FootbridgeStyle }); return armTool('place.structure', 'Footbridge'); },
    })),
    { id: 'vehicle', name: 'Parked vehicle', cat: 'Coming next', icon: 'streetlife', off: 'The street-life simulation cannot keep a vehicle it did not make yet. The streets\' own are in Entities, Street life.', place: () => false },
  ];
}
function PeoplePage() {
  return <><PeopleAssets /><Note>The street's Sketchfab people's faces, hairstyles and outfits. Click one to edit it in the people library: a change shows on everyone who wears it.</Note></>;
}
function VehiclesPage() {
  return <><VehicleCards /><Note>The traffic's models: the eight built here and the converted cars. Click one to view it large, at each level of detail, as the game draws it.</Note></>;
}

/** Assets (src/editor/frame/Browser.tsx): what can be placed, by category; under the line, what opens an editor of its own.
 *  (Nothing of the traffic's models or the cars is read until its page is opened.) */
function AssetsPanel() {
  const own = useOwnItems(), more = assetSectionList();
  // (the sections are registered at the start and stay: the same hooks each time)
  const added = more.flatMap((s) => s.useItems?.() ?? []);
  const items = [...useBuildingItems(), ...useLibraryItems(), ...added, ...own];
  const pages: BrowsePage[] = [
    ...more.flatMap((s) => (s.Component ? [{ id: `page:${s.title}`, name: s.title, Component: s.Component }] : [])),
    { id: 'page:people', name: 'People', Component: PeoplePage }, { id: 'page:vehicles', name: 'Vehicles', Component: VehiclesPage }, { id: 'page:cars', name: 'Cars', Component: CarsLibrary },
  ];
  // (its buttons follow what is picked in the city: the bottom pane stays open beside it)
  useEditor((s) => s.selectedIds);
  return <Browser id="assets" items={items} pages={pages} acts={(i) => assetActs(i.id, i.name, placeAsset)} />;
}

/** the Assets panel, and the assets placed from Clay's library (kind `asset`: src/editor/modules/placedAssets.tsx) */
export function assetsModule(): AccraModule {
  return {
    id: 'assets', title: 'Assets', kind: 'asset', PanelComponent: AssetsPanel,
    seed: seedAssets,
    apply: (e, prev) => { if (isAsset(e)) applyAsset(e, prev); },
    removed: (e) => { if (isAsset(e)) removedAsset(e); },
    // on the ground (its lift is in Properties); turned; stretched along its own axes. Afloat, the Move gizmo also has
    // an up arrow (its height on the water) and a ring that turns it
    gizmo: (e) => (isAsset(e) ? { translate: true, rotate: true, scale: true, planar: !afloat(e), turn: afloat(e) } : null),
    preview: (e, o) => { if (isAsset(e)) previewAsset(e, o); },
    bounds: (e, out) => isAsset(e) && assetBounds(e, out),
    save: saveAssets,
    // (the game's drawer of placed assets, and its programs, are made when the editor first opens: not on the first
    // placement)
    editing: (on) => { if (on) warmAssets(); },
    duplicable: (e) => isAsset(e),
    canReparent: (e, parent) => !parent || parent.id === ASSETS || parent.kind === 'group',
    contextMenu: { hitTest: assetHit, provider: assetMenu },
  };
}
