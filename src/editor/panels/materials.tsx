// The Materials dock tab (Kobina, 10 and 18 Dec 2026: the look panel "in one texture tab shared by the model editor, the
// main editor and the vehicles editor"): what the selected thing is made of, beside its Properties. The same settings as
// the panes' own sections, on the same data, so a change in either shows in both; a kind with a material to set gives
// its items here by its module's id.
import type { EntityBase } from '@sculptor/core/types';
import { registry } from '@sculptor/core/moduleRegistry';
import { useSelectedEntities } from '@sculptor/state/store';
import { WALL_MAT } from '../../gen/wallStyles';
import { Panel } from '../ui/panel/Panel';
import { group, type Items } from '../ui/panel/items';
import { concreteSection } from '../ui/look/concreteItems';
import { bridgeConcrete } from './bridgePath';
import { buildingMaterials } from './building';
import { footbridgeLook } from './structures';
import { barrierOf } from './wall';

const MATERIALS: Readonly<Record<string, (e: EntityBase) => Items | null>> = {
  buildings: buildingMaterials,
  walls: (e) => (Number(e.data.mat) === WALL_MAT.median ? [group('Concrete', [concreteSection(barrierOf(e), { title: 'Kind, age and weathering' })], { key: 'concrete' })] : null),
  bridgepaths: (e) => [group('Concrete', [concreteSection(bridgeConcrete(e), { title: 'Kind, age and weathering' })], { key: 'concrete' })],
  structures: (e) => (e.kind === 'structure' && e.data.type === 'footbridge' ? [group('Concrete', [concreteSection(footbridgeLook(e), { title: 'Kind, age and weathering' })], { key: 'concrete' })] : null),
};

export function MaterialsTab() {
  const e = useSelectedEntities()[0];
  const items = e ? MATERIALS[registry.propertiesFor(e.kind, e.id)?.id ?? '']?.(e) : null;
  return (
    <div className="panel-body" tabIndex={-1}>
      {items ? <Panel key={e!.id} items={items} body orderKey="materials" reorder={false} />
        : <p className="hint">{e ? `${e.name} has no material of its own to set here.` : 'Select a building, a bridge, a footbridge or a jersey barrier to see what it is made of.'}</p>}
    </div>
  );
}
