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
import type { KeyboardEvent } from 'react';
import { useSelectedEntities } from '@sculptor/state/store';
import { registry } from '@sculptor/core/moduleRegistry';
import { Section, setPanelGroupsOpen } from './controls';

/** Accra Flight (Kobina, 12 Nov 2026): with the pane in focus, Ctrl/⌘+Shift+− shuts every open band in it and
 *  Ctrl/⌘+Shift++ opens them, as Ctrl/⌘ −/+ do in Entities (and not the browser's zoom or the view's) */
function onKeys(e: KeyboardEvent<HTMLDivElement>): void {
  if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey) return;
  const open = e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=' ? true
    : e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-' || e.key === '_' ? false : null;
  if (open === null) return;
  e.preventDefault();
  e.stopPropagation();
  setPanelGroupsOpen(e.currentTarget, open);
}
import { ObjectGroup } from '../../../editor/ui/panel/ObjectGroup';
import { PaneName } from '../../../editor/ui/panel/Panel';
import { PickedHead } from '../../../editor/frame/Picked';
import { game } from '../../../editor/game';

export default function Inspector() {
  const selected = useSelectedEntities();
  const e = selected[0];
  const Props = e ? registry.propertiesFor(e.kind, e.id)?.PropertiesComponent : undefined;

  if (!e) {
    return (
      <div className="panel-body">
        <p className="hint">Pick something in {game().place} or in Scene entities.</p>
      </div>
    );
  }

  return (
    <PaneName.Provider value={e.name}>
    <div className="panel-body" tabIndex={-1} onKeyDown={onKeys}>
      <PickedHead picked={selected} />
      {/* Accra Flight: the properties pane. The module that owns the kind draws
          its panel groups (src/editor/panels, as config: src/editor/ui/panel);
          Clay's raw data list is the fallback. The Object group (name, kind,
          id) comes last, shut (Kobina, 18 Oct 2026): a pane as config draws it
          itself, with the rows it files there (src/editor/ui/panel/props.tsx). */}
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
      {!(Props as { ownsObject?: boolean } | undefined)?.ownsObject && <ObjectGroup key={`object:${e.id}`} entity={e} />}
    </div>
    </PaneName.Provider>
  );
}
