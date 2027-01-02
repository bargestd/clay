// Draws a pane from its items (items.ts): panel groups as Clay's bands (collapsible), sections as Clay's sections,
// inner sections as headings, and each field as Clay's control for it (a drag one undo step: HistorySlider; a switch,
// a choice, a colour one step each, opened by the item's own onChange as the module wants it).
//
// ACCRA (Kobina, 26 Nov 2026: "make it possible reorder panel groups and persist user settings. the grip should only
// show when you hover over the panel group head"): where a list of items has two bands or more, the user puts them in
// an order of their own. A grip at the head's far left, before the title, faint until the head is hovered, drags
// it (a line where it will land; the pane scrolls when the pointer nears its top or bottom edge); Alt+↑/↓ on a
// focused head moves it a place; a double click on the grip puts the list back in the pane's own order. The bands move
// between the places bands have in the list: the other items (a note, a row of buttons) stay where the pane puts them.
//
// The order is the user's, kept in the editor's preferences (this machine's: @sculptor/state/preferences) under a
// scope: the one the pane stands in (PanelOrderScope, and a tab view's pane a part of it, CompactTabbedView.tsx), with
// its `orderKey` if it has one, and the band's key for the lists inside a band. A pane in no scope keeps its order under
// the set of its bands' keys. A scope's order is merged with the bands a pane has now (mergeOrder): a band the pane
// adds since is put where the pane puts it, beside the band before it, and a band not showing now keeps its place for
// when it is back. Every pane is reorderable as it was written; `reorder={false}` keeps one in its own order.
//
// Each band's open or shut is kept the same way, across reloads (Kobina, 26 Nov 2026: "panel groups should persist
// collapsed/expanded state across page reloads"): PanelGroup's `stateKey`, the band's scope and its key (controls.tsx
// keeps it, and only where it is set otherwise than the pane opens it).
import { feel } from '../../../platform/haptics';
import { KindTiles } from '../../frame/KindPick';
import { createContext, useContext, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { create } from 'zustand';
import { Btn, Check, CollapsibleCard, Color, Divider, InfoCard, PanelGroup, Section, Select, TabShown, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { HistoryTextField } from '@sculptor/ui/HistoryTextField';
import { Icon } from '@sculptor/ui/icons';
import { browserPreferenceStore, readPreference, writePreference } from '@sculptor/state/preferences';
import { AllFields, ScrubField, fitsScrub } from '../ScrubField';
import { CompactTabbedView } from '../CompactTabbedView';
import type { GroupItem, Item, Items, TabItem, TabsItem } from './items';

/** the name over the pane (Properties' head): a band of that name draws no head of its own */
export const PaneName = createContext<string | null>(null);

/** each item's key among its siblings: its own, else its kind and name, made unique (a key stays the same while
 *  its item's value changes: the control keeps its state, a drag in particular) */
function keyed(items: Items): [string, Item][] {
  const seen = new Map<string, number>(), out: [string, Item][] = [];
  for (const it of items) {
    if (!it) continue;
    // (a label's change mark, " •", is not part of its name: a slider whose label gains it mid-drag keeps its drag)
    const name = it.key ?? `${it.type}:${'title' in it ? it.title : 'label' in it && typeof it.label === 'string' ? it.label.replace(/ •$/, '') : ''}`;
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    out.push([n ? `${name}#${n}` : name, it]);
  }
  return out;
}

/** a field's description as its label's tooltip (Kobina, 18 Oct 2026: "the settings options have a lot of noisy
 *  descriptions. add those descriptions to title attributes of the label"): a wrapper with no box of its own
 *  (display: contents), so the field lays out as it would alone, and the label marked as having one */
const Tip = ({ text, children }: { text?: string; children: ReactNode }) => (text ? <div className="tip" title={text}>{children}</div> : <>{children}</>);

// ------------------------------------------------------------------ the bands' order: the user's, kept
type Orders = Record<string, string[]>;
const ORDERS_KEY = 'panel-group-order';
const prefs = browserPreferenceStore();
const decodeOrders = (raw: unknown): Orders | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Orders = {};
  for (const [k, v] of Object.entries(raw)) if (Array.isArray(v)) out[k] = [...new Set(v.filter((x): x is string => typeof x === 'string'))];
  // (Adam's dock tab's scopes, kept under its old name before 13 Dec 2026: taken under its own, saved so at the next
  // change; one already kept under the new name wins)
  const OLD = 'digiman/';
  for (const k of Object.keys(out)) if (k.startsWith(OLD)) { const n = 'adam/' + k.slice(OLD.length); out[n] ??= out[k]; delete out[k]; }
  return out;
};
/** every scope's order, as the preferences keep it */
const useOrders = create<Orders>(() => readPreference(prefs, ORDERS_KEY, decodeOrders) ?? {});

/** a scope's order kept (null: the scope back to its panes' own order) */
export function setPanelGroupOrder(scope: string, keys: readonly string[] | null): void {
  const all = { ...useOrders.getState() };
  if (keys) all[scope] = [...keys]; else delete all[scope];
  useOrders.setState(all, true);
  writePreference(prefs, ORDERS_KEY, all);
}

/** `first`, then each of `then`'s keys that it lacks, put in after the nearest key before it in `then` that is in by
 *  then (at the front when none is). A kept order over the bands a pane has now: a new band where the pane puts it,
 *  beside the band before it. A new order over the kept one: the bands not showing now kept where they were */
export function mergeOrder(first: readonly string[], then: readonly string[]): string[] {
  const out = [...first], has = new Set(out);
  then.forEach((k, i) => {
    if (has.has(k)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const p = out.indexOf(then[j]);
      if (p >= 0) { at = p + 1; break; }
    }
    out.splice(at, 0, k);
    has.add(k);
  });
  return out;
}

const OrderScope = createContext<string | null>(null);

/** the scope the panes inside keep their bands' order under: `name`, under the scope it stands in if there is one
 *  (Adam's dock tab: "adam/hair") */
export function PanelOrderScope({ name, children }: { name: string; children: ReactNode }) {
  const parent = useContext(OrderScope);
  return <OrderScope.Provider value={parent ? `${parent}/${name}` : name}>{children}</OrderScope.Provider>;
}

/** a part of the scope it stands in (a tab view's pane, by its tab's id; the lists inside a band, by its key); where
 *  it stands in none, nothing */
export function PanelOrderPart({ name, children }: { name: string; children: ReactNode }) {
  const parent = useContext(OrderScope);
  return parent ? <OrderScope.Provider value={`${parent}/${name}`}>{children}</OrderScope.Provider> : <>{children}</>;
}

/** the nearest box above `el` that scrolls up and down */
function scrollerOf(el: Element | undefined): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}
/** the pane scrolled while a dragged band's pointer is this near its top or bottom edge, at up to this many pixels a
 *  frame */
const EDGE = 36, EDGE_SPEED = 14;

interface Drag { key: string; at: number; y: number; scroller: HTMLElement | null; raf: number }

/**
 * A list of items, its bands in their order. Always this component, whether or not the list has bands to move (the
 * items keep their place in React's tree when a band comes or goes, and with it their state). `own` is a pane's
 * `orderKey`.
 */
function List({ items, own, reorder }: { items: Items; own?: string; reorder: boolean }) {
  const list = keyed(items);
  const bands = list.filter(([, it]) => it.type === 'group').map(([k]) => k);
  const movable = reorder && bands.length > 1;
  const parent = useContext(OrderScope), named = useContext(PaneName);
  const scope = own ? (parent ? `${parent}/${own}` : own) : parent ?? `bands:${[...bands].sort().join('|')}`;
  const kept = useOrders((s) => (movable ? s[scope] : undefined));
  const order = kept ? (() => { const on = new Set(bands); return mergeOrder(kept, bands).filter((k) => on.has(k)); })() : bands;
  const [drag, setDrag] = useState<{ key: string; at: number } | null>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const dragRef = useRef<Drag | null>(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  // (a head moved by its keys has its focus back: the band's element may have been moved in the page, which blurs it)
  const focusAfter = useRef<string | null>(null);
  useLayoutEffect(() => {
    const k = focusAfter.current;
    if (!k) return;
    focusAfter.current = null;
    els.current.get(k)?.querySelector<HTMLElement>(':scope > .panel-group-label')?.focus();
  });

  /** the place among the bands the pointer is at: before the first whose middle is below it */
  const placeAt = (y: number): number => {
    const o = orderRef.current;
    for (let i = 0; i < o.length; i++) {
      const r = els.current.get(o[i])?.getBoundingClientRect();
      if (r && y < r.top + r.height / 2) return i;
    }
    return o.length;
  };
  const keep = (next: string[]) => setPanelGroupOrder(scope, mergeOrder(next, useOrders.getState()[scope] ?? orderRef.current));
  const finish = (commit: boolean) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    cancelAnimationFrame(d.raf);
    setDrag(null);
    const o = orderRef.current, from = o.indexOf(d.key);
    if (!commit || from < 0 || d.at === from || d.at === from + 1) return;
    const next = o.filter((k) => k !== d.key);
    next.splice(d.at > from ? d.at - 1 : d.at, 0, d.key);
    feel('step');
    keep(next);
  };
  const moveTo = (d: Drag) => {
    const at = placeAt(d.y);
    if (at !== d.at) { feel('snap'); d.at = at; setDrag({ key: d.key, at }); }
  };
  const down = (e: ReactPointerEvent<HTMLSpanElement>, key: string) => {
    if (e.button !== 0 || dragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* (a pointer already gone: the drag ends at its next event) */ }
    const d: Drag = { key, at: orderRef.current.indexOf(key), y: e.clientY, scroller: scrollerOf(els.current.get(key)), raf: 0 };
    dragRef.current = d;
    setDrag({ key, at: d.at });
    feel('snap');
    // the pane scrolled while the pointer is near its edge, and the place found again as it scrolls
    const tick = () => {
      const s = d.scroller;
      if (s) {
        const r = s.getBoundingClientRect();
        const v = d.y < r.top + EDGE ? -Math.min(EDGE_SPEED, Math.ceil(((r.top + EDGE - d.y) / EDGE) * EDGE_SPEED))
          : d.y > r.bottom - EDGE ? Math.min(EDGE_SPEED, Math.ceil(((d.y - (r.bottom - EDGE)) / EDGE) * EDGE_SPEED)) : 0;
        if (v) {
          const was = s.scrollTop;
          s.scrollTop += v;
          if (s.scrollTop !== was) moveTo(d);
        }
      }
      d.raf = requestAnimationFrame(tick);
    };
    d.raf = requestAnimationFrame(tick);
  };
  const move = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const d = dragRef.current;
    if (!d) return;
    d.y = e.clientY;
    moveTo(d);
  };
  const headKey = (e: ReactKeyboardEvent<HTMLButtonElement>, key: string) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    e.stopPropagation();
    const o = orderRef.current, from = o.indexOf(key), to = from + (e.key === 'ArrowUp' ? -1 : 1);
    if (from < 0 || to < 0 || to >= o.length) return;
    const next = [...o];
    next.splice(from, 1);
    next.splice(to, 0, key);
    focusAfter.current = key;
    keep(next);
  };

  const from = drag ? order.indexOf(drag.key) : -1;
  const line = drag && drag.at !== from && drag.at !== from + 1 ? drag.at : -1;
  const dropLine = <div key="panel-group-drop" className="panel-group-drop" aria-hidden="true" />;
  const byKey = new Map(list);
  const out: ReactNode[] = [];
  let b = 0;
  for (const [k, it] of list) {
    if (it.type !== 'group') { out.push(one(k, it)); continue; }
    const at = b++, key = order[at], band = byKey.get(key) as GroupItem;
    if (line === at) out.push(dropLine);
    out.push(
      <PanelGroup key={key} kind={band.tone ?? 'selection'} bare={band.title === named} title={band.title} defaultOpen={band.open} hue={band.hue} stateKey={`${scope}/${key}`}
        className={movable ? `panel-group-movable${drag?.key === key ? ' panel-group-dragging' : ''}` : undefined}
        grip={movable ? (
          <span className="panel-group-grip-at">
            <span className="panel-group-grip" title="Drag to move this group (Alt+↑/↓ on its head). Double-click: every group here back in its own order"
              ref={(el) => { const g = el?.closest<HTMLElement>('.panel-group'); if (g) els.current.set(key, g); }}
              onPointerDown={(e) => down(e, key)} onPointerMove={move} onPointerUp={() => finish(true)} onPointerCancel={() => finish(false)}
              onLostPointerCapture={() => finish(false)} onDoubleClick={() => setPanelGroupOrder(scope, null)}>
              <Icon name="grip" size={10} strokeWidth={2.5} />
            </span>
          </span>
        ) : undefined}
        onHeadKeyDown={movable ? (e) => headKey(e, key) : undefined}>
        <PanelOrderPart name={key}><List items={band.items} reorder={reorder} /></PanelOrderPart>
      </PanelGroup>,
    );
    if (line === order.length && at === order.length - 1) out.push(dropLine);
  }
  return <>{out}</>;
}

// ------------------------------------------------------------------ a pane's tabs: the one open, kept
const TABS_KEY = 'panel-tabs';
const decodeTabs = (raw: unknown): Record<string, string> | null => (!raw || typeof raw !== 'object' || Array.isArray(raw) ? null
  : Object.fromEntries(Object.entries(raw).filter((x): x is [string, string] => typeof x[1] === 'string')));
/** the tab open in each kind of pane (its `tabs` item's key), as the preferences keep it */
const useTabs = create<Record<string, string>>(() => readPreference(prefs, TABS_KEY, decodeTabs) ?? {});
/** the tab open in a pane */
export const panelTab = (key: string): string | undefined => useTabs.getState()[key];
/** a pane's tab opened (a tool that wants its settings showing may call it) */
export function openPanelTab(key: string, id: string): void {
  if (useTabs.getState()[key] === id) return;
  const all = { ...useTabs.getState(), [key]: id };
  useTabs.setState(all, true);
  writePreference(prefs, TABS_KEY, all);
}

/** a `tabs` item: the compact tabs in the pane's flow (the row stays at the dock's top as it scrolls, the pane as tall
 *  as what is in it), each tab's items a List of its own, its bands kept in order under the tab */
function Tabs({ it }: { it: TabsItem }) {
  const open = useTabs((s) => s[it.key]);
  const shown = it.tabs.filter((t): t is TabItem => !!t && t.items.some(Boolean));
  const now = shown.some((t) => t.id === open) ? open : shown[0]?.id;
  return (
    <PanelOrderScope name={it.key}>
      <CompactTabbedView className="ctv-flow" paneClassName="panel-tab-body" activeId={open ?? shown[0]?.id} onActiveChange={(id) => openPanelTab(it.key, id)}
        tabs={shown.map((t) => ({ id: t.id, label: t.label, icon: t.icon, title: t.title, content: <TabShown.Provider value={t.id === now}><List items={t.items} reorder /></TabShown.Provider> }))} />
    </PanelOrderScope>
  );
}

function Node({ it, k }: { it: Item; k: string }): ReactNode {
  // (a band's open or shut is kept under the scope it stands in, where there is one)
  const scope = useContext(OrderScope);
  const all = useContext(AllFields), named = useContext(PaneName);
  switch (it.type) {
    case 'group':
      // (a band among a section's items where it has no other, or an inner section's; a list's own bands are List's)
      return <PanelGroup kind={it.tone ?? 'selection'} bare={it.title === named} title={it.title} defaultOpen={it.open} hue={it.hue} stateKey={scope ? `${scope}/${k}` : undefined}><PanelOrderPart name={k}><PaneName.Provider value={it.title}><List items={it.items} reorder /></PaneName.Provider></PanelOrderPart></PanelGroup>;
    case 'section':
      // (a band in it of the same name would say it twice: PaneName)
      return <PaneName.Provider value={it.title}>{it.card
        ? <CollapsibleCard title={it.title} defaultOpen={it.open} wide={it.wide}>{sectionItems(it.items, k)}</CollapsibleCard>
        : <Section title={it.title} defaultOpen={it.open} wide={it.wide} tip={it.hint}>{sectionItems(it.items, k)}</Section>}</PaneName.Provider>;
    case 'sub':
      return <><div className="panel-sub">{it.title}</div>{renderItems(it.items)}</>;
    case 'slider': {
      // a range of few steps is Kobina's scrub field, its unit after the number; a larger one Clay's slider, the unit
      // in its label (ScrubField.tsx `fitsScrub`; Kobina, 9 Nov 2026: "about 40% of them when the range not large")
      const step = it.step ?? 0.01;
      if (all || it.scrub || fitsScrub(it.min, it.max, step)) {
        return <ScrubField label={it.label} history={it.history} hint={it.hint} value={it.value} min={it.min} max={it.max} step={step} suffix={it.suffix} precision={it.precision} onChange={it.onChange} />;
      }
      const label = it.suffix ? `${it.label} (${it.suffix.trim()})` : it.label;
      return <Tip text={it.hint}><HistorySlider label={label} history={it.history ?? it.label} value={it.value} min={it.min} max={it.max} step={step} onChange={it.onChange} /></Tip>;
    }
    case 'switch':
      return <Tip text={it.hint}><Toggle label={it.label} value={it.value} mixed={it.mixed} disabled={it.disabled} title={it.title} onChange={it.onChange} /></Tip>;
    case 'check':
      // (one kind of switch in Properties; 26 Dec 2026)
      if (all) return <Tip text={it.hint}><Toggle label={it.label} value={it.value} onChange={it.onChange} /></Tip>;
      return <Tip text={it.hint}><Check label={it.label} value={it.value} onChange={it.onChange} /></Tip>;
    case 'select':
      if (it.kinds) return <KindTiles tool={it.kinds} value={it.value} onChange={it.onChange} />;
      return <Tip text={it.hint}><Select label={it.label} value={it.value} options={it.options} onChange={it.onChange} /></Tip>;
    case 'color':
      return <Color label={it.label} value={it.value} onChange={it.onChange} />;
    case 'text':
      return <HistoryTextField label={it.label} history={it.history ?? it.label} value={it.value} onChange={it.onChange} />;
    case 'button':
      return <Btn onClick={it.onClick} title={it.title} active={it.active}>{it.label}</Btn>;
    case 'buttons':
      return <div className="btn-row">{it.items.map((b, k) => <Btn key={b.key ?? k} onClick={b.onClick} title={b.title} active={b.active}>{b.label}</Btn>)}</div>;
    case 'note':
      return it.inline ? <p className="hint">{it.text}</p> : <InfoCard tone={it.tone}>{it.text}</InfoCard>;
    case 'row':
      return <div className="kv"><span>{it.label}</span><b>{it.value}</b></div>;
    case 'divider':
      return <Divider />;
    case 'tabs':
      return <Tabs it={it} />;
    case 'custom':
      return <>{it.render()}</>;
  }
}

/** one item, keyed. A note becomes Clay's InfoCard element itself, a direct child, so a section lifts it to a glyph on
 *  its title row (controls.tsx partitionHints reaches through fragments only) */
const one = (k: string, it: Item): ReactNode => (it.type === 'note' && !it.inline ? <InfoCard key={k} tone={it.tone}>{it.text}</InfoCard> : <Node key={k} k={k} it={it} />);

/** The items as children of a section: as written, each a direct child (see `one`). */
function renderItems(items: Items): ReactNode[] {
  return keyed(items).map(([k, it]) => one(k, it));
}

/** A section's items: as written (renderItems), unless they hold two bands or more (Adam's Garment tab: a layer's
 *  garments); then the notes the section lifts to its title row come first, and the rest are a List, its bands in
 *  their order (a note inside an inner section of such a list stays in its row). Its bands' order and open or shut
 *  are kept under the section's key (`sk`), a part of the scope (two sections' bands of one key are apart) */
const isLifted = (it: Item | false | null | undefined | 0 | ''): boolean => !!it && it.type === 'note' && !it.inline;
function sectionItems(items: Items, sk: string): ReactNode[] {
  const list = keyed(items);
  if (list.filter(([, it]) => it.type === 'group').length < 2) {
    return list.map(([k, it]) => (it.type === 'group' ? <PanelOrderPart key={k} name={sk}>{one(k, it)}</PanelOrderPart> : one(k, it)));
  }
  return [...list.filter(([, it]) => isLifted(it)).map(([k, it]) => one(k, it)),
    <PanelOrderPart key="panel-group-list" name={sk}><List items={items.filter((it) => !isLifted(it))} reorder /></PanelOrderPart>];
}

/** a pane: its items in Clay's panel body. ACCRA: its bands in the user's order (above); `orderKey` names the pane
 *  within the scope it stands in (its own scope where there is none), `reorder={false}` keeps its own order */
export function Panel({ items, body = false, orderKey, reorder = true }: { items: Items; body?: boolean; orderKey?: string; reorder?: boolean }) {
  const list = <List items={items} own={orderKey} reorder={reorder} />;
  return body ? <div className="panel-body">{list}</div> : list;
}
