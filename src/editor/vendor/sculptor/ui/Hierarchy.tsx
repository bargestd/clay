import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useEditor } from '@sculptor/state/store';
import { planMerge } from '@sculptor/state/mergeEntities';
import { childIdsOf, type EntityMap } from '@sculptor/state/sceneGraph';
import { Icon } from './icons';
import { LayerRow } from './LayerRow';
import { openLayerMenu } from '../../../layerMenu';
import {
  canAcceptChildren,
  dropZoneFor,
  flattenHierarchy,
  resolveDrop,
  rowsBetween,
  type DropZone,
  type HierarchyRow,
} from './hierarchyTree';
import './hierarchy.css';

/**
 * Tooltip wording for the two actions that sweep the whole selection.
 *
 * The count is in the text because these buttons are the one place the panel
 * acts on *everything* selected, and with only a glyph to go on there is no
 * other warning that a click is about to take five rows rather than the one
 * under the cursor.
 */
function countedDetail(verb: string, count: number): string {
  return count === 1 ? `${verb} the selected object` : `${verb} all ${count} selected objects`;
}

/**
 * One button in the Layers action bar.
 *
 * Icon-only, so `title` and `aria-label` are not decoration — they are the only
 * thing naming the action. `title` carries the verb *and* the explanation
 * ("Merge — 3 meshes into one"), because a glyph alone cannot say which of two
 * similar-looking operations this is, and the disabled ones have to be able to
 * explain why they are disabled.
 */
function ActionButton({
  icon,
  label,
  detail,
  disabled,
  danger,
  onClick,
}: Readonly<{
  icon: string;
  label: string;
  detail: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      className={`hier-action ${danger ? 'hier-action-danger' : ''}`}
      title={`${label} — ${detail}`}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={14} />
    </button>
  );
}

interface DropState {
  readonly id: string;
  readonly zone: DropZone;
}

/**
 * Accra Flight (src/editor): an isolated block opens into a row for every building and plant (a thousand and more),
 * and every row re-rendering on every edit cost 150 to 220 ms a slider move (measured, 988 rows). Past this many rows
 * only those in the scroll box, and a margin, are drawn; the rest are two spacers of their height.
 */
const WINDOW_FROM = 200;
const WINDOW_MARGIN = 12;

/** Accra Flight: the ids that are some entity's parent (every group with rows in it), in one pass over the entities */
const parentIds = (entities: EntityMap): Set<string> => {
  const out = new Set<string>();
  for (const id in entities) {
    const p = entities[id].parentId;
    if (p && entities[p]) out.add(p);
  }
  return out;
};

/** Accra Flight: Ctrl/⌘ with + (=, the keypad's +) or − (_, the keypad's −): true to open, false to shut, null neither */
const openChord = (e: React.KeyboardEvent): boolean | null => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=') return true;
  if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-' || e.key === '_') return false;
  return null;
};

export default function Hierarchy() {
  const entities = useEditor((s) => s.entities);
  const selectedIds = useEditor(useShallow((s) => s.selectedIds));
  const select = useEditor((s) => s.select);
  const update = useEditor((s) => s.updateEntities);
  const remove = useEditor((s) => s.removeEntities);
  const duplicateEntities = useEditor((s) => s.duplicateEntities);
  const moveEntities = useEditor((s) => s.moveEntities);
  const ungroupEntities = useEditor((s) => s.ungroupEntities);
  const groupEntities = useEditor((s) => s.groupEntities);
  const mergeEntities = useEditor((s) => s.mergeEntities);
  const expandWorldPart = useEditor((s) => s.expandWorldPart);

  const [openOverrides, setOpenOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [dragIds, setDragIds] = useState<readonly string[]>([]);
  const [drop, setDrop] = useState<DropState | null>(null);
  const [naming, setNaming] = useState(false);
  const [draftName, setDraftName] = useState('Group');
  /** Where a shift-click range starts. Ephemeral UI state, never in the store. */
  const anchorRef = useRef<string | null>(null);
  /** Accra Flight: the rows in view of the dock's scroll box (see WINDOW_FROM) */
  const listRef = useRef<HTMLDivElement>(null);
  const rowH = useRef(29);
  const [view, setView] = useState({ top: 0, height: 900 });
  useEffect(() => {
    const list = listRef.current;
    const box = list?.closest('.dock-group-body') as HTMLElement | null;
    if (!list || !box) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const top = box.getBoundingClientRect().top - list.getBoundingClientRect().top;
      const first = list.querySelector('.hier-row') as HTMLElement | null;
      if (first && first.offsetHeight > 0) rowH.current = first.offsetHeight;
      setView((v) => (Math.abs(v.top - top) < rowH.current && v.height === box.clientHeight ? v : { top, height: box.clientHeight }));
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(measure); };
    box.addEventListener('scroll', later, { passive: true });
    const ro = new ResizeObserver(later);
    ro.observe(box);
    measure();
    return () => { box.removeEventListener('scroll', later); ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const rows = useMemo(() => flattenHierarchy(entities, openOverrides), [entities, openOverrides]);
  const selection = useMemo(() => new Set(selectedIds), [selectedIds]);
  const dragging = useMemo(() => new Set(dragIds), [dragIds]);

  const merge = useMemo(() => planMerge(selectedIds, entities), [selectedIds, entities]);
  const ungroupable = useMemo(
    () =>
      selectedIds.filter(
        (id) => entities[id]?.kind === 'group' && childIdsOf(id, entities).length > 0,
      ),
    [selectedIds, entities],
  );

  /**
   * Opening a row is where a world's parts become real entities.
   *
   * Deliberately one-way: closing a row hides it and nothing more. Destroying
   * the entities again would throw away whatever the author had done to them,
   * and would make "this part is absent" ambiguous for the export path — it
   * could no longer tell a collapsed group from a deleted one.
   */
  const toggleOpen = useCallback(
    (row: HierarchyRow) => {
      setOpenOverrides((current) => new Map(current).set(row.id, !row.open));
      if (!row.open && row.entity.data.expandable === true) expandWorldPart(row.id);
    },
    [expandWorldPart],
  );

  const onSelect = useCallback(
    (row: HierarchyRow, event: React.MouseEvent) => {
      // `false` is passed explicitly on every path: the store falls back to the
      // live keyboard modifier when the flag is absent (for viewport clicks), and
      // here the click event in hand is the better answer.
      if (event.shiftKey && anchorRef.current !== null) {
        select(rowsBetween(rows, anchorRef.current, row.id), false);
        return;
      }
      if (event.metaKey || event.ctrlKey) {
        select([row.id], true);
        anchorRef.current = row.id;
        return;
      }
      select([row.id], false);
      anchorRef.current = row.id;
    },
    [rows, select],
  );

  const onDragStart = useCallback(
    (row: HierarchyRow) => {
      // Dragging a member of the selection drags the whole selection; dragging
      // anything else is a fresh, single-row drag.
      setDragIds(selection.has(row.id) ? [...selectedIds] : [row.id]);
    },
    [selectedIds, selection],
  );

  const onDragOver = useCallback((row: HierarchyRow, event: React.DragEvent) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const zone = dropZoneFor(event.clientY - rect.top, rect.height, canAcceptChildren(row.entity));
    setDrop((current) => (current?.id === row.id && current.zone === zone ? current : { id: row.id, zone }));
  }, []);

  const onDrop = useCallback(
    (row: HierarchyRow) => {
      const zone = drop?.id === row.id ? drop.zone : null;
      setDrop(null);
      const moved = dragIds;
      setDragIds([]);
      if (zone === null || moved.length === 0) return;
      const target = resolveDrop(row.id, zone, entities);
      if (target === null) return;
      moveEntities([...moved], target.parentId, target.beforeId);
    },
    [dragIds, drop, entities, moveEntities],
  );

  const onDragEnd = useCallback(() => {
    setDragIds([]);
    setDrop(null);
  }, []);

  /*
   * The eye and the padlock, each costing one undo step.
   *
   * They went through the raw `updateEntity` until now, which pushes nothing —
   * it is what a drag handler calls on every pointer move — so hiding a layer
   * from the panel could not be taken back, while the *same* edit from the
   * right-click menu's Hidden row could. `updateEntities` is the one action both
   * call, and the labels say what an undo would put back rather than what the
   * button did.
   */
  const setVisible = useCallback(
    (id: string, visible: boolean) => update([id], { visible }, visible ? 'Show' : 'Hide'),
    [update],
  );
  const setLocked = useCallback(
    (id: string, locked: boolean) => update([id], { locked }, locked ? 'Lock' : 'Unlock'),
    [update],
  );

  const windowed = rows.length > WINDOW_FROM;
  const first = windowed ? Math.max(0, Math.floor(view.top / rowH.current) - WINDOW_MARGIN) : 0;
  const last = windowed ? Math.min(rows.length, Math.ceil((view.top + view.height) / rowH.current) + WINDOW_MARGIN) : rows.length;

  /**
   * Accra Flight (Kobina, 15 Oct 2026): with the panel in focus, Ctrl/⌘+− shuts the selected groups and Ctrl/⌘++ opens
   * them; with Shift as well, every group in the scene shuts or opens. The groups are found in one pass over the
   * entities (a set of the ids that parent a row) and set in one map of overrides: O(n) at most. Opening every group
   * leaves a world part that has never been opened (a block's buildings, a thousand rows and more) shut: it makes its
   * rows when it is opened by itself. With no group selected, the chord stays the camera's zoom.
   */
  const onKeys = useCallback(
    (event: React.KeyboardEvent) => {
      const open = openChord(event);
      if (open === null) return;
      const t = event.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return;
      const parents = parentIds(entities);
      if (event.shiftKey) {
        const all = new Map<string, boolean>();
        for (const id of parents) all.set(id, open);
        setOpenOverrides(all);
      } else {
        const groups = selectedIds.filter((id) => parents.has(id) || entities[id]?.data.expandable === true);
        if (!groups.length) return;
        setOpenOverrides((current) => {
          const next = new Map(current);
          for (const id of groups) next.set(id, open);
          return next;
        });
        if (open) for (const id of groups) if (entities[id]?.data.expandable === true) expandWorldPart(id);
      }
      event.preventDefault();
      event.stopPropagation();
    },
    [entities, selectedIds, expandWorldPart],
  );

  /**
   * Accra Flight (Kobina, 16 Oct 2026): the list scrolled to the selected layer, the first of them in the list when
   * there are several, its row in the middle of the panel. A row not drawn (past 200 rows only those in view are) is
   * scrolled near first, from the rows' height, and centred once it is drawn; when every selected layer is inside a
   * closed group, the first one's groups are opened first.
   */
  const pendingScroll = useRef<string | null>(null);
  const centreRow = useCallback((id: string): boolean => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    return true;
  }, []);
  const scrollToRow = useCallback(
    (id: string): void => {
      if (centreRow(id)) { pendingScroll.current = null; return; }
      const list = listRef.current;
      const box = list?.closest('.dock-group-body') as HTMLElement | null;
      const i = rows.findIndex((r) => r.id === id);
      if (!list || !box || i < 0) return;
      // (near it, so the window draws it; centred on the render that has it)
      pendingScroll.current = id;
      const top = list.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop + i * rowH.current;
      box.scrollTop = Math.max(0, top - (box.clientHeight - rowH.current) / 2);
    },
    [rows, centreRow],
  );
  const scrollToSelected = useCallback(() => {
    const first = rows.find((r) => selection.has(r.id));
    if (first) { scrollToRow(first.id); return; }
    const id = selectedIds.find((x) => entities[x]);
    if (!id) return;
    const open = new Map(openOverrides);
    for (let p = entities[id].parentId; p && entities[p]; p = entities[p].parentId) open.set(p, true);
    pendingScroll.current = id;
    setOpenOverrides(open);
  }, [rows, selection, selectedIds, entities, openOverrides, scrollToRow]);
  useEffect(() => {
    const id = pendingScroll.current;
    if (!id) return;
    if (centreRow(id)) pendingScroll.current = null;
    else if (rows.some((r) => r.id === id)) scrollToRow(id);
  }, [rows, view, centreRow, scrollToRow]);

  const commitGroup = useCallback(() => {
    const name = draftName.trim() || 'Group';
    groupEntities([...selectedIds], name);
    setNaming(false);
    setDraftName('Group');
  }, [draftName, groupEntities, selectedIds]);

  return (
    <div className="hierarchy" tabIndex={-1} onKeyDown={onKeys}>
      {selectedIds.length > 0 && (
        <div className="hier-actions">
          {/* Structuring verbs on the left, destructive/copying ones on the
              right, so the two that cannot be undone by re-selecting are not
              adjacent to the three that can. */}
          <div className="hier-action-group">
            {/* Accra Flight: the list scrolled to the selected layer (the first in the list) */}
            <ActionButton
              icon="scrollToSelected"
              label="Scroll to selected"
              detail={selectedIds.length > 1 ? 'show the first of the selected layers in the list' : 'show the selected layer in the list'}
              onClick={scrollToSelected}
            />
            {naming ? (
              <input
                className="hier-name-input"
                autoFocus
                value={draftName}
                aria-label="Group name"
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitGroup();
                  if (event.key === 'Escape') setNaming(false);
                }}
                onBlur={() => setNaming(false)}
              />
            ) : (
              <ActionButton
                icon="groupSelection"
                label="Group"
                detail="collect the selection into a named folder"
                onClick={() => setNaming(true)}
              />
            )}
            <ActionButton
              icon="ungroup"
              label="Ungroup"
              detail={
                ungroupable.length > 0
                  ? 'dissolve the selected group(s); their contents stay where they are'
                  : 'select a group with contents to ungroup'
              }
              disabled={ungroupable.length === 0}
              onClick={() => ungroupEntities(ungroupable)}
            />
            <ActionButton
              icon="combine"
              label="Merge"
              detail={merge.ok ? merge.summary : merge.reason}
              disabled={!merge.ok}
              onClick={() => mergeEntities([...selectedIds])}
            />
          </div>
          <div className="hier-action-group hier-action-group-end">
            <ActionButton
              icon="duplicate"
              label="Duplicate"
              detail={countedDetail('copy', selectedIds.length)}
              onClick={() => duplicateEntities([...selectedIds])}
            />
            {/* Acts on the whole selection, unlike the trash on an individual
                row — that one still deletes only the row it sits on. */}
            <ActionButton
              icon="delete"
              label="Delete"
              danger
              detail={countedDetail('remove', selectedIds.length)}
              onClick={() => remove([...selectedIds])}
            />
          </div>
        </div>
      )}
      <div className="hier-list" ref={listRef} onDragLeave={() => setDrop(null)}>
        {rows.length === 0 && <p className="hint">Scene is empty.</p>}
        {windowed && first > 0 && <div style={{ height: first * rowH.current }} />}
        {(windowed ? rows.slice(first, last) : rows).map((row) => (
          <LayerRow
            key={row.id}
            row={row}
            selected={selection.has(row.id)}
            dragging={dragging.has(row.id)}
            dropZone={drop?.id === row.id && !dragging.has(row.id) ? drop.zone : null}
            onToggleOpen={toggleOpen}
            onSelect={onSelect}
            onSetVisible={setVisible}
            onSetLocked={setLocked}
            onDelete={(id) => remove([id])}
            onContextMenu={(row, event) => {
              // Accra Flight: View, Hide, Lock, Duplicate, Delete (src/editor/layerMenu.ts); the row is selected first
              if (!selection.has(row.id)) useEditor.getState().select([row.id]);
              openLayerMenu(row.entity, { x: event.clientX, y: event.clientY }, { setVisible, setLocked, remove });
            }}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onDragEnd={onDragEnd}
          />
        ))}
        {windowed && last < rows.length && <div style={{ height: (rows.length - last) * rowH.current }} />}
      </div>
    </div>
  );
}
