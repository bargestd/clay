// Assets: what can be placed, as Clay's asset browser offers its own (a card to click, or to drag into the view). A
// card arms its place tool with that kind; a drag drops one where it lands. The footbridge designs here; extensions
// add their sections (the plants: src/editor/ext/plants). A placed asset's Properties are src/editor/panels/asset.tsx
// (its record, drawing and library: src/editor/modules/placedAssets.tsx).
import type { DragEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Section } from '@sculptor/ui/controls';
import { Icon } from '@sculptor/ui/icons';
import { placeAtPoint } from '@sculptor/modules/placement';
import type { AccraModule } from '../accra';
import { useTools } from '../tools';
import { Note } from '../ui/props';
import { PeopleAssets } from '../ui/PeopleLibrary';
import { CarsLibrary } from '../ui/CarsLibrary';
import { VehicleCards } from '../ui/VehiclesLibrary';
import { HumanCards } from '../ui/HumansLibrary';
import { placeCar } from '../carLibrary';
import { assetSectionList } from '../extensions';
import { afloat, AssetLibrary, ASSETS, applyAsset, assetBounds, assetHit, assetMenu, isAsset, placeLibraryAsset, previewAsset, removedAsset, saveAssets, seedAssets, warmAssets } from './placedAssets';

/** an asset dropped into the view (Clay's App calls this with the drag's id and the point under the drop) */
export function placeAsset(id: string, point: readonly number[]): void {
  const [kind, arg] = id.split(':');
  const t = useTools.getState();
  if (kind === 'plant') { t.set({ plantSpecies: Number(arg) }); placeAtPoint('place.plant', point[0], point[1], point[2]); }
  else if (kind === 'building') placeAtPoint('place.building', point[0], point[1], point[2]);
  else if (kind === 'asset') placeLibraryAsset(id.slice(6), point);
  else if (kind === 'footbridge') { t.set({ bridgeStyle: arg === 'girder' ? 'girder' : 'arch' }); placeAtPoint('place.structure', point[0], point[1], point[2]); }
  else if (kind === 'car' && arg) placeCar(arg, 0, point);
}

export function AssetCard({ id, icon, label, sub, on, off, onClick }: { id: string; icon: string; label: string; sub?: string; on?: boolean; off?: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      className={`asset-card ${on ? 'on' : ''}`}
      disabled={!!off}
      title={off ?? `${label}: click to arm, or drag into the view`}
      draggable={!off}
      onDragStart={(e: DragEvent) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={onClick}
    >
      <Icon name={icon} size={18} />
      <span className="asset-name">{label}</span>
      {sub && <span className="asset-sub">{sub}</span>}
    </button>
  );
}

function AssetsPanel() {
  const tool = useEditor((s) => s.activeTool);
  const setTool = useEditor((s) => s.setTool);
  const t = useTools();
  return (
    <div className="panel-body">
      <Section title="Asset Library" wide>
        <AssetLibrary />
      </Section>
      {assetSectionList().map((sec) => <Section key={sec.title} title={sec.title}><sec.Component /></Section>)}
      <Section title="Buildings">
        <div className="asset-grid">
          <AssetCard id="building" icon="place.building" label="Place Building" sub="Clay's and Accra's kinds" on={tool === 'place.building'}
            onClick={() => setTool('place.building')} />
        </div>
        <Note>Every kind is in the Buildings panel; they are built like the city's own.</Note>
      </Section>
      <Section title="People">
        <PeopleAssets />
        <Note>The street's Sketchfab people's faces, hairstyles and outfits. Click one to edit it in the people library: a change shows on everyone who wears it.</Note>
      </Section>
      {/* (shut at first: no person is read, nor drawn, until a card is clicked) */}
      <Section title="Full-body people" defaultOpen={false} tip="The street's people whole, walking, running, starting, stopping and turning as the game draws them">
        <HumanCards />
        <Note>The street's people, each as the game draws them. Click one to see them in any of their clips: Mixamo's walks, starts, stops, turns and runs, the head-load walks, the idles.</Note>
      </Section>
      {/* (shut at first: nothing of the traffic's models is read, and no picture drawn, until it is opened) */}
      <Section title="Vehicles" defaultOpen={false} tip="Every model the traffic draws, at each level of detail, drawn as the game draws it">
        <VehicleCards />
        <Note>The traffic's models: the eight built here and the converted cars. Click one to view it large, at each level of detail, as the game draws it.</Note>
      </Section>
      {/* (shut at first: nothing of the cars is read until it is opened) */}
      <Section title="Cars" defaultOpen={false} wide tip="The cars of tools/models (public/data/v1/cars): view each one in the world, at each level of detail">
        <CarsLibrary />
      </Section>
      <Section title="Road structures">
        <div className="asset-grid">
          <AssetCard id="footbridge:arch" icon="place.structure" label="Footbridge" sub="steel arch" on={tool === 'place.structure' && t.bridgeStyle === 'arch'}
            onClick={() => { t.set({ bridgeStyle: 'arch' }); setTool('place.structure'); }} />
          <AssetCard id="footbridge:girder" icon="place.structure" label="Footbridge" sub="concrete girder" on={tool === 'place.structure' && t.bridgeStyle === 'girder'}
            onClick={() => { t.set({ bridgeStyle: 'girder' }); setTool('place.structure'); }} />
        </div>
      </Section>
      <Section title="Coming next" defaultOpen={false}>
        <div className="asset-grid">
          <AssetCard id="vehicle" icon="streetlife" label="Parked vehicle" off="Placed vehicles need the street-life simulation (wasm/accra-sim) to keep agents it did not spawn: the next step" />

        </div>
        <Note>Vehicles, people and the street-life densities are in Entities → Street life meanwhile.</Note>
      </Section>
    </div>
  );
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
