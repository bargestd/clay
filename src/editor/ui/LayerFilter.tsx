// Layers' foot (Kobina, 18 Oct 2026): a search over every layer, and a list of the scene's kinds and standard groups
// with a check box each to show or hide them. Clay's Hierarchy.tsx keeps the rows; this file holds what the search
// finds, the rows it draws, and the foot itself, so the vendored file's seam stays small.
//
// Cost: the search's lower-case names are made once per entity record (a WeakMap: an edit makes a new record, so only
// what changed is lowered again) and its index once per change of the entities, only while a search is on; a query
// is one pass of `includes` over the index and one walk up from each match. The kinds and groups list is one pass
// over the tree, made only while the list is open. Nothing here runs with the search empty and the list shut.
import { startTransition, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Funnel, Search, X } from 'lucide-react';
import type { EntityBase } from '@sculptor/core/types';
import { registry } from '@sculptor/core/moduleRegistry';
import { useEditor } from '@sculptor/state/store';
import { childIndexOf, type EntityMap } from '@sculptor/state/sceneGraph';
import { defaultOpen, type HierarchyRow } from '@sculptor/ui/hierarchyTree';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { moduleFor } from '../accra';
import './layerFilter.css';

const MAX_DEPTH = 32;

/** a row is in Layers unless it, or a group it is filed in, is kept out (`data.offLayers`: the fuel stations) */
const offLayers = (e: EntityBase): boolean => e.data.offLayers === true;

// ------------------------------------------------------------------ the search

/** what a query is matched against: the row's name and its kind, lower case (one string per entity record) */
const hayCache = new WeakMap<EntityBase, string>();
const hayOf = (e: EntityBase): string => {
  let h = hayCache.get(e);
  if (h === undefined) {
    h = `${e.name}\n${e.kind}`.toLowerCase();
    hayCache.set(e, h);
  }
  return h;
};

/** every row Layers can show (its open groups or not), with its name to match, and the tree it was walked from */
export interface LayerIndex {
  readonly ids: readonly string[];
  readonly hay: readonly string[];
  readonly children: ReadonlyMap<string, string[]>;
}

export function layerIndex(entities: EntityMap): LayerIndex {
  const children = childIndexOf(entities);
  const ids: string[] = [];
  const hay: string[] = [];
  const visit = (parentId: string, depth: number) => {
    if (depth > MAX_DEPTH) return;
    for (const id of children.get(parentId) ?? []) {
      const e = entities[id];
      if (offLayers(e)) continue;
      ids.push(id);
      hay.push(hayOf(e));
      visit(id, depth + 1);
    }
  };
  visit('', 0);
  return { ids, hay, children };
}

/** what a query found: the rows that match, and the groups they are filed in (shown open while the search is on) */
export interface Found {
  readonly matches: ReadonlySet<string>;
  readonly through: ReadonlySet<string>;
}

export function findLayers(index: LayerIndex, q: string, entities: EntityMap): Found {
  const matches = new Set<string>();
  const through = new Set<string>();
  const { ids, hay } = index;
  for (let i = 0; i < ids.length; i++) {
    if (!hay[i].includes(q)) continue;
    const id = ids[i];
    matches.add(id);
    for (let p = entities[id].parentId, n = 0; p && !through.has(p) && n < MAX_DEPTH; p = entities[p]?.parentId ?? null, n++) through.add(p);
  }
  return { matches, through };
}

/**
 * The rows while a search is on: the matches and the groups they are in, in Layers' order (the top level last-drawn
 * first). A group holding a match is open unless shut during this search (`searchOpen`, dropped when the search ends,
 * so the author's own open and shut groups are left as they were); a matching group with no match inside is shut,
 * and opened it shows everything in it as Layers would.
 */
export function flattenFound(
  entities: EntityMap,
  index: LayerIndex,
  found: Found,
  searchOpen: ReadonlyMap<string, boolean>,
  userOpen: ReadonlyMap<string, boolean>,
): HierarchyRow[] {
  const rows: HierarchyRow[] = [];
  const visit = (parentId: string | null, depth: number, filtered: boolean) => {
    if (depth > MAX_DEPTH) return;
    const siblings = index.children.get(parentId ?? '') ?? [];
    const ordered = parentId === null ? [...siblings].reverse() : siblings;
    for (const id of ordered) {
      const entity = entities[id];
      if (offLayers(entity)) continue;
      const via = found.through.has(id);
      if (filtered && !via && !found.matches.has(id)) continue;
      const kids = index.children.get(id) ?? [];
      const inFilter = filtered && via;
      const open = kids.length > 0 && (searchOpen.get(id) ?? (inFilter || (!filtered && (userOpen.get(id) ?? defaultOpen(entity)))));
      rows.push({ id, entity, depth, parentId, expandable: kids.length > 0 || entity.data.expandable === true, open });
      if (open) visit(id, depth + 1, inFilter);
    }
  };
  visit(null, 0, true);
  return rows;
}

// ------------------------------------------------------------------ the kinds and groups list

type Tri = 'on' | 'off' | 'mixed';

interface KindItem {
  readonly kind: string;
  readonly label: string;
  readonly ids: readonly string[];
  readonly shown: number;
}

interface GroupItem {
  readonly id: string;
  readonly label: string;
  /** the row it is filed under when that is not in the list (a block's Buildings: the block's name) */
  readonly context: string | null;
  readonly depth: number;
  visible: boolean;
  /** rows inside it with their eye shut */
  hiddenIn: number;
  /** a group it is filed in is hidden, so it is hidden whatever its own eye says */
  under: boolean;
}

interface FilterModel {
  readonly kinds: readonly KindItem[];
  readonly groups: readonly GroupItem[];
  /** the top-level rows Layers shows, for Show all and Hide all */
  readonly roots: readonly EntityBase[];
}

/** a standard group: one a module makes (not one the author made with Group), or a module's own row at the top */
const standard = (e: EntityBase): boolean => e.data.undeletable === true && (e.kind === 'group' || !e.parentId);

const kindTitle = (kind: string): string => moduleFor(kind)?.title ?? registry.byKind(kind)?.title ?? kind;

/** one pass over the tree, as Layers walks it (rows kept out of Layers stay out) */
function filterModel(entities: EntityMap): FilterModel {
  const children = childIndexOf(entities);
  const kinds = new Map<string, { ids: string[]; shown: number }>();
  const groups: GroupItem[] = [];
  const roots: EntityBase[] = [];
  // (returns how many rows inside `parentId` have their eye shut)
  const visit = (parentId: string, depth: number, stdDepth: number, under: boolean): number => {
    if (depth > MAX_DEPTH) return 0;
    const siblings = children.get(parentId) ?? [];
    const ordered = parentId === '' ? [...siblings].reverse() : siblings;
    let hidden = 0;
    for (const id of ordered) {
      const e = entities[id];
      if (offLayers(e)) continue;
      if (parentId === '') roots.push(e);
      if (e.kind !== 'group') {
        let k = kinds.get(e.kind);
        if (!k) kinds.set(e.kind, (k = { ids: [], shown: 0 }));
        k.ids.push(id);
        if (e.visible) k.shown++;
      }
      let item: GroupItem | null = null;
      if (standard(e)) {
        const parent = parentId ? entities[parentId] : undefined;
        item = {
          id, label: e.name, depth: stdDepth, visible: e.visible, hiddenIn: 0, under,
          context: parent && !standard(parent) ? parent.name : null,
        };
        groups.push(item);
      }
      const inside = visit(id, depth + 1, item ? stdDepth + 1 : stdDepth, under || !e.visible);
      if (item) item.hiddenIn = inside;
      hidden += inside + (e.visible ? 0 : 1);
    }
    return hidden;
  };
  visit('', 0, 0, false);
  const kindItems = [...kinds].map(([kind, k]) => ({ kind, label: kindTitle(kind), ids: k.ids, shown: k.shown }));
  kindItems.sort((a, b) => a.label.localeCompare(b.label));
  return { kinds: kindItems, groups, roots };
}

/** "Water bodies" as the middle of "Hide water bodies" (a word in capitals stays as it is) */
const lowerFirst = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** one undo step, as the eye's (Hierarchy.tsx setVisible): the rows whose eye changes, set */
function setShown(ids: readonly string[], visible: boolean, what: string): void {
  const all = useEditor.getState().entities;
  const change = ids.filter((id) => all[id] && all[id].visible !== visible);
  if (change.length) useEditor.getState().updateEntities(change, { visible }, `${visible ? 'Show' : 'Hide'} ${what}`);
}

/**
 * A check box with Clay's `Check` look (its label wraps it and names it, so a click on the label toggles it), and a
 * third state: some shown, some hidden. Clay's `Check` has no third state, so this is its markup with one.
 */
function TriCheck({
  label, context, state, count, depth, dim, title, onToggle,
}: Readonly<{ label: string; context?: string | null; state: Tri; count?: string; depth: number; dim?: boolean; title: string; onToggle: () => void }>) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'mixed';
  }, [state]);
  return (
    <label className={`toggle hier-filter-row${dim ? ' hier-filter-dim' : ''}`} htmlFor={id} title={title} style={{ paddingLeft: 10 + depth * 14 }}>
      <input id={id} ref={ref} type="checkbox" checked={state === 'on'} onChange={onToggle} />
      <span className="hier-filter-name">
        {label}
        {context && <em> · {context}</em>}
      </span>
      {count && <span className="hier-filter-count">{count}</span>}
    </label>
  );
}

function FilterList({ entities, maxHeight }: Readonly<{ entities: EntityMap; maxHeight: number }>) {
  const model = useMemo(() => filterModel(entities), [entities]);
  const hiddenRoots = model.roots.filter((e) => !e.visible).length;
  return (
    <div className="hier-filter-pop su-thin" role="dialog" aria-label="Show and hide layers" style={{ maxHeight }}>
      <div className="hier-filter-head">
        <button type="button" disabled={hiddenRoots === 0} title="Open the eye of every top-level entity (one undo step)"
          onClick={() => setShown(model.roots.map((e) => e.id), true, 'all')}>Show all</button>
        <button type="button" disabled={hiddenRoots === model.roots.length} title="Shut the eye of every top-level entity (one undo step)"
          onClick={() => setShown(model.roots.map((e) => e.id), false, 'all')}>Hide all</button>
      </div>
      {model.kinds.length > 0 && <div className="hier-filter-title">Kinds</div>}
      {model.kinds.map((k) => {
        const state: Tri = k.shown === k.ids.length ? 'on' : k.shown === 0 ? 'off' : 'mixed';
        const what = lowerFirst(k.label);
        return (
          <TriCheck key={k.kind} label={k.label} state={state} depth={0}
            count={state === 'mixed' ? `${k.shown}/${k.ids.length}` : String(k.ids.length)}
            title={`${state === 'on' ? 'Hide' : 'Show'} every ${k.kind} entity (${k.ids.length}; one undo step)`}
            onToggle={() => setShown(k.ids, state !== 'on', what)} />
        );
      })}
      {model.groups.length > 0 && <div className="hier-filter-title">Groups</div>}
      {model.groups.map((g) => {
        const state: Tri = !g.visible ? 'off' : g.hiddenIn > 0 ? 'mixed' : 'on';
        return (
          <TriCheck key={g.id} label={g.label} context={g.context} state={state} depth={g.depth} dim={g.under}
            title={g.under ? `${g.label}: hidden by a group it is in` : state === 'mixed' ? `${g.label}: shown, with ${g.hiddenIn} hidden inside` : g.label}
            onToggle={() => setShown([g.id], !g.visible, lowerFirst(g.label))} />
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ the foot

/** a query as it is matched: trimmed, lower case */
export const searchKey = (text: string): string => text.trim().toLowerCase();

/**
 * The search field and the kinds-and-groups button, pinned to the bottom of the Layers panel. Esc clears the search;
 * no key outside the field is bound (`/` stays the game's Fly-to search).
 *
 * The field's text is this component's own, and the query reaches the rows in a transition (`startTransition`): a
 * key press redraws the field at once and only it, and the rows follow when React has time, a later key press
 * interrupting them (with the text in the panel, as a `useDeferredValue` there, each key press drew every row twice).
 */
export function LayersFoot({
  applied, onQuery, found, entities, boxHeight,
}: Readonly<{
  /** the query the rows show (`searchKey` of the text, once its transition has drawn) */
  applied: string;
  /** called inside a transition with the field's text */
  onQuery: (text: string) => void;
  /** how many rows match, or null with no search */
  found: number | null;
  entities: EntityMap;
  /** the panel's scroll box's height, which the list must fit in */
  boxHeight: number;
}>) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const footRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismissOnOutside(open, footRef, close);
  const change = (next: string) => {
    setText(next);
    startTransition(() => onQuery(next));
  };
  const pending = searchKey(text) !== applied;
  return (
    <div className="hier-foot" ref={footRef}>
      <div className="hier-search">
        <Search size={13} strokeWidth={2} aria-hidden />
        <input
          ref={inputRef}
          type="text"
          value={text}
          placeholder="Search entities"
          aria-label="Search entities by name or kind"
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            // (with the list open, Esc is the list's: useDismissOnOutside)
            if (e.key !== 'Escape' || open) return;
            e.stopPropagation();
            if (text) change('');
            else inputRef.current?.blur();
          }}
        />
        {found !== null && (
          <span className={`hier-search-count${pending ? ' hier-search-pending' : ''}`} title={`${found} layer${found === 1 ? '' : 's'} match`}>
            {found === 0 ? 'none' : `${found} found`}
          </span>
        )}
        {text && (
          <button type="button" className="hier-search-clear" title="Clear the search (Esc)" aria-label="Clear the search"
            onClick={() => { change(''); inputRef.current?.focus(); }}>
            <X size={12} strokeWidth={2.2} />
          </button>
        )}
      </div>
      <button type="button" className="hier-foot-btn" aria-expanded={open} aria-haspopup="dialog"
        title="Show or hide by kind and group" aria-label="Show or hide by kind and group" onClick={() => setOpen((o) => !o)}>
        <Funnel size={14} strokeWidth={2} />
      </button>
      {open && <FilterList entities={entities} maxHeight={Math.max(140, boxHeight - 52)} />}
    </div>
  );
}
