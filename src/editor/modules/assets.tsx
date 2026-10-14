// Assets: what can be placed, as Clay's asset browser offers its own (a card to click, or to drag into the view). A
// card arms its place tool with that kind; a drag drops one where it lands. The footbridge designs here; extensions
// add their sections (the plants: src/editor/ext/plants).
import type { DragEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Section } from '@sculptor/ui/controls';
import { Icon } from '@sculptor/ui/icons';
import { placeAtPoint } from '@sculptor/modules/placement';
import type { AccraModule } from '../accra';
import { useTools } from '../tools';
import { Note } from '../ui/props';
import { assetSectionList } from '../extensions';

/** an asset dropped into the view (Clay's App calls this with the drag's id and the point under the drop) */
export function placeAsset(id: string, point: readonly number[]): void {
  const [kind, arg] = id.split(':');
  const t = useTools.getState();
  if (kind === 'plant') { t.set({ plantSpecies: Number(arg) }); placeAtPoint('place.plant', point[0], point[1], point[2]); }
  else if (kind === 'building') placeAtPoint('place.building', point[0], point[1], point[2]);
  else if (kind === 'footbridge') { t.set({ bridgeStyle: arg === 'girder' ? 'girder' : 'arch' }); placeAtPoint('place.structure', point[0], point[1], point[2]); }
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
      {assetSectionList().map((sec) => <Section key={sec.title} title={sec.title}><sec.Component /></Section>)}
      <Section title="Buildings">
        <div className="asset-grid">
          <AssetCard id="building" icon="place.building" label="Place Building" sub="Clay's and Accra's kinds" on={tool === 'place.building'}
            onClick={() => setTool('place.building')} />
        </div>
        <Note>Every kind is in the Buildings panel; they are built like the city's own.</Note>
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
          <AssetCard id="person" icon="streetlife" label="Standing person" off="Placed people need the street-life simulation to keep agents it did not spawn: the next step" />

        </div>
        <Note>Vehicles, people and the street-life densities are in Layers → Street life meanwhile.</Note>
      </Section>
    </div>
  );
}

export function assetsModule(): AccraModule {
  return { id: 'assets', title: 'Assets', PanelComponent: AssetsPanel };
}
