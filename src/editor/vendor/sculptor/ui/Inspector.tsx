/**
 * The selected object's properties.
 *
 * It used to carry its own chrome — a title bar that collapsed it, a drag handle
 * for its height, and a "peek" of the selection's name for when it was shut —
 * because it was a second panel bolted underneath the right dock and had to
 * manage its own share of that column. As a dock tab it manages none of that:
 * the group header names it and minimises it, and the group's resizer sizes it,
 * exactly as they do for every other panel. What is left is the content.
 */
import { useEditor, useSelectedEntities } from '@sculptor/state/store';
import { registry } from '@sculptor/core/moduleRegistry';
import { Section } from './controls';
import { HistoryTextField } from './HistoryTextField';

export default function Inspector() {
  const selected = useSelectedEntities();
  const update = useEditor((s) => s.updateEntities);
  const e = selected[0];
  const Props = e ? registry.propertiesFor(e.kind, e.id)?.PropertiesComponent : undefined;

  if (!e) {
    return (
      <div className="panel-body">
        <p className="hint">Select something in the view or in Layers to edit its properties.</p>
      </div>
    );
  }

  return (
    <div className="panel-body">
      {/* Both sections start shut. The Inspector is opened to check or change
          one thing, and expanded they push everything under them — a town's
          parameters, the next section — below the fold. */}
      <Section title="Object" defaultOpen={false}>
        {/* `null` as the label: the field opens the undo entry itself, once per
            edit session, so typing a name costs one step and not one per letter.
            The `key` is the backstop on "which name is being edited" — clicking
            another layer blurs this box and closes the session on the way, so it
            only matters for a selection that changes without the focus moving.
            See `HistoryTextField.tsx`. */}
        <HistoryTextField
          key={e.id}
          label="Name"
          history="Rename"
          value={e.name}
          onChange={(name) => update([e.id], { name }, null)}
        />
        <div className="kv">
          <span>Kind</span>
          <b>{e.kind}</b>
        </div>
        <div className="kv">
          <span>ID</span>
          <code>{e.id}</code>
        </div>
      </Section>
      {/* Accra Flight: the properties pane. The module that owns the kind draws
          its fields (src/editor/modules); Clay's raw data list is the fallback. */}
      {Props ? <Props key={e.id} entity={e} /> : Object.keys(e.data).length > 0 && (
        <Section title="Module Data" defaultOpen={false}>
          {Object.entries(e.data).map(([k, v]) => (
            <div className="kv" key={k}>
              <span>{k}</span>
              <b>{typeof v === 'object' ? '…' : String(v)}</b>
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}
