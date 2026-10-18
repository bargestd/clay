// The Object panel group: the selected row's name, kind and id, and whatever its pane adds there (a city water body's
// "Mapped as" and area). Last in every pane, shut (Kobina, 18 Oct 2026: "make the object panel groups the last in the
// panel"). A pane adds rows to it with a group keyed 'object' among its items (props.tsx takes it out of the pane's
// own place); the Inspector draws it after a pane that is not config.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { PanelGroup } from '@sculptor/ui/controls';
import { HistoryTextField } from '@sculptor/ui/HistoryTextField';
import { Panel } from './Panel';
import type { Items } from './items';

/** the key of a pane's group whose items go into the Object group */
export const OBJECT = 'object';

export function ObjectGroup({ entity: e, items }: { entity: EntityBase; items?: Items }) {
  const update = useEditor((s) => s.updateEntities);
  return (
    <PanelGroup kind="plain" title="Object" defaultOpen={false}>
      {/* `null` as the label: the field opens the undo entry itself, once per edit session, so typing a name costs
          one step and not one per letter (HistoryTextField.tsx); the key closes it when another row is selected */}
      <HistoryTextField key={e.id} label="Name" history="Rename" value={e.name} onChange={(name) => update([e.id], { name }, null)} />
      <div className="kv"><span>Kind</span><b>{e.kind}</b></div>
      <div className="kv"><span>ID</span><code>{e.id}</code></div>
      {items && <Panel items={items} />}
    </PanelGroup>
  );
}
