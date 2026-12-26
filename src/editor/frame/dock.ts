// The dock on the right: one to five groups of tabs, each group showing one tab or none (Kobina, 26 Dec 2026: "extending
// how many groups can exist to max five and min 1", "dismiss a group or a single dock tab which means it does not show
// again until re checked"). The model is plain functions over plain data; the store keeps it in this browser. A tab in a
// window of its own (src/editor/ui/dockFloat.tsx) stays filed in its group, and the rail leaves it out.
import { create } from 'zustand';

export const MAX_GROUPS = 5;
export interface Group {
  id: string;
  tabs: string[];
  /** the tab it shows, or none */
  active: string | null;
  /** its share of the column's height, beside the other groups showing */
  share: number;
}
export interface Layout {
  groups: Group[];
  /** dismissed: not shown until ticked again (Clay menu, Dock tabs) */
  gone: string[];
}

const group = (id: string, tabs: string[], active: string | null = null): Group => ({ id, tabs, active, share: 1 });
const freeId = (gs: readonly Group[]): string => { let n = 1; while (gs.some((g) => g.id === `g${n}`)) n++; return `g${n}`; };

/** a fresh layout from its groups in order, each with the tab it shows; the list, where it is a tab, on top of them */
export const layoutOf = (sets: readonly (readonly [readonly string[], string | null])[]) => (tabs: readonly string[]): Layout => {
  const has = (t: string) => tabs.includes(t), groups: Group[] = [], placed = new Set(sets.flatMap((s) => s[0]));
  if (has('layers')) groups.push(group('g1', ['layers'], 'layers'));
  sets.forEach(([ids, on], i) => {
    const t = [...ids, ...(i ? [] : tabs.filter((x) => x !== 'layers' && !placed.has(x)))].filter(has);
    if (t.length) groups.push(group(freeId(groups), t, on && t.includes(on) ? on : null));
  });
  return { groups: groups.length ? groups : [group('g1', [])], gone: [] };
};
/** the layout the city's starts with */
export function firstLayout(tabs: readonly string[]): Layout {
  const has = (t: string) => tabs.includes(t), rest = tabs.filter((t) => !['layers', 'inspector', 'materials', 'graphs'].includes(t));
  const sets: [string[], string | null][] = [
    [['layers'].filter(has), 'layers'],
    [['inspector', 'materials', ...rest].filter(has), 'inspector'],
    [['graphs'].filter(has), null],
  ];
  const groups: Group[] = [];
  for (const [t, a] of sets) if (t.length) groups.push(group(freeId(groups), t, a));
  return { groups: groups.length ? groups : [group('g1', [])], gone: [] };
}

/** a kept layout made good against the tabs there are: each once, unknown ones out, new ones in where they begin */
export function mended(l: Layout, tabs: readonly string[], first = firstLayout): Layout {
  const seen = new Set<string>(), ok = (t: string) => tabs.includes(t) && !seen.has(t) && !!seen.add(t);
  const groups = l.groups.slice(0, MAX_GROUPS).map((g) => {
    const t = g.tabs.filter(ok);
    return { id: g.id, tabs: t, active: g.active && t.includes(g.active) ? g.active : null, share: Number.isFinite(g.share) && g.share > 0 ? g.share : 1 };
  });
  if (!groups.length) return first(tabs);
  const gone = l.gone.filter(ok);
  for (const t of tabs) {
    if (seen.has(t)) continue;
    // (the list, turned into a tab: a group of its own at the top when there is room)
    if (t === 'layers' && groups.length < MAX_GROUPS) groups.unshift(group(freeId(groups), [t], t));
    else if (t === 'layers') { groups[0].tabs.unshift(t); groups[0].active = t; } else groups[0].tabs.push(t);
  }
  // (and turned back into a pane: the group it leaves empty goes)
  const kept = groups.filter((g, i) => g.tabs.length || !(l.groups[i]?.tabs.length));
  return { groups: kept.length ? kept : [groups[0]], gone };
}

export const groupOf = (l: Layout, tab: string): Group | undefined => l.groups.find((g) => g.tabs.includes(tab));
const edit = (l: Layout, id: string, f: (g: Group) => Group): Layout => ({ ...l, groups: l.groups.map((g) => (g.id === id ? f(g) : g)) });

export function toggled(l: Layout, tab: string): Layout {
  const g = groupOf(l, tab);
  return g ? edit(l, g.id, (x) => ({ ...x, active: x.active === tab ? null : tab })) : l;
}
export function shownTab(l: Layout, tab: string): Layout {
  let n = l;
  if (n.gone.includes(tab)) n = { gone: n.gone.filter((t) => t !== tab), groups: n.groups.map((g, i) => (i ? g : { ...g, tabs: [...g.tabs, tab] })) };
  const g = groupOf(n, tab);
  return !g || g.active === tab ? n : edit(n, g.id, (x) => ({ ...x, active: tab }));
}
/** `tab` into group `to` ('new': one of its own, above the last), before `before` (none: at the end) */
export function moved(l: Layout, tab: string, to: string, before: string | null = null, show = true): Layout {
  let groups = l.groups.map((g) => ({ ...g, tabs: g.tabs.filter((t) => t !== tab), active: g.active === tab ? null : g.active }));
  if (to === 'new') {
    if (groups.length >= MAX_GROUPS) return l;
    const g = group(freeId(groups), [tab], show ? tab : null);
    groups = [...groups.slice(0, Math.max(1, groups.length - 1)), g, ...groups.slice(Math.max(1, groups.length - 1))];
  } else {
    const g = groups.find((x) => x.id === to);
    if (!g || before === tab) return l;
    const i = before ? g.tabs.indexOf(before) : -1;
    g.tabs.splice(i < 0 ? g.tabs.length : i, 0, tab);
    if (show) g.active = tab;
  }
  return { groups, gone: l.gone.filter((t) => t !== tab) };
}
export function dismissed(l: Layout, tab: string): Layout {
  if (!groupOf(l, tab)) return l;
  return { groups: l.groups.map((g) => ({ ...g, tabs: g.tabs.filter((t) => t !== tab), active: g.active === tab ? null : g.active })), gone: [...l.gone, tab] };
}
/** a group and the tabs in it put away; one whose tab is a window keeps it, filed in the first group from then on */
export function groupDismissed(l: Layout, id: string, windows: ReadonlySet<string>): Layout {
  const g = l.groups.find((x) => x.id === id);
  if (!g) return l;
  const keep = g.tabs.filter((t) => windows.has(t)), away = g.tabs.filter((t) => !windows.has(t));
  const rest = l.groups.filter((x) => x !== g);
  const groups = rest.length ? rest.map((x, i) => (i ? x : { ...x, tabs: [...x.tabs, ...keep] })) : [{ ...g, tabs: keep, active: null }];
  return { groups, gone: [...l.gone, ...away] };
}
export const groupAdded = (l: Layout): Layout => (l.groups.length >= MAX_GROUPS ? l : { ...l, groups: [...l.groups, group(freeId(l.groups), [])] });

// ------------------------------------------------------------------------------------------------------ the store
interface DockState extends Layout {
  tabs: readonly string[];
  install(tabs: readonly string[]): void;
  toggle(tab: string): void;
  /** in front, if it has not been dismissed (what a tool or a pick asks for) */
  reveal(tab: string): void;
  /** in front, dismissed or not (what a person asks for) */
  show(tab: string): void;
  move(tab: string, to: string, before?: string | null, show?: boolean): void;
  shut(group: string): void;
  dismiss(tab: string): void;
  dismissGroup(id: string, windows: ReadonlySet<string>): void;
  addGroup(): void;
  shares(s: Record<string, number>): void;
  reset(): void;
}
/** a dock of its own, kept under `key`; `first` is how it stands in a fresh browser */
export const createDock = (key: string, first: (tabs: readonly string[]) => Layout = firstLayout) => create<DockState>((set, get) => {
  const put = (l: Layout) => {
    const s = get();
    if (l.groups === s.groups && l.gone === s.gone) return;
    set({ groups: l.groups, gone: l.gone });
    try { localStorage.setItem(key, JSON.stringify({ groups: l.groups, gone: l.gone })); } catch { /* private mode */ }
  };
  return {
    groups: [], gone: [], tabs: [],
    install(tabs) {
      let kept: Layout | null = get().groups.length ? { groups: get().groups, gone: get().gone } : null;
      if (!kept) try { const j = JSON.parse(localStorage.getItem(key) ?? 'null') as Layout | null; if (j && Array.isArray(j.groups) && Array.isArray(j.gone)) kept = j; } catch { /* none kept */ }
      set({ tabs });
      put(kept ? mended(kept, tabs, first) : first(tabs));
    },
    toggle: (tab) => put(toggled(get(), tab)),
    reveal: (tab) => { if (get().tabs.includes(tab) && !get().gone.includes(tab)) put(shownTab(get(), tab)); },
    show: (tab) => { if (get().tabs.includes(tab)) put(shownTab(get(), tab)); },
    move: (tab, to, before = null, show = true) => put(moved(get(), tab, to, before, show)),
    shut: (id) => put(edit(get(), id, (g) => ({ ...g, active: null }))),
    dismiss: (tab) => put(dismissed(get(), tab)),
    dismissGroup: (id, w) => put(groupDismissed(get(), id, w)),
    addGroup: () => put(groupAdded(get())),
    shares: (s) => put({ groups: get().groups.map((g) => (s[g.id] ? { ...g, share: s[g.id] } : g)), gone: get().gone }),
    reset: () => put(first(get().tabs)),
  };
});
export type UseDock = ReturnType<typeof createDock>;
/** the city's */
export const useDock: UseDock = createDock('accra.dock.v2');
