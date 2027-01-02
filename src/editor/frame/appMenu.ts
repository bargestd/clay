// The desktop apps' menu bar, as the editor fills it: the same rows the Clay menu, New or open, the toolbox and the top bar have (./menus.ts,
// ./Toolbox.tsx), put in the places apps/desktop/menu.json keeps for them. A row added to one of those lists is in the menu bar by itself.
import { MENU_ITEM, isSubmenu, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { hasMenuBar, inText, keepMenu, type Row, type Slots } from '../../platform/appMenu';
import { useAdded } from '../extensions';
import { useScripts } from '../scripts/play';
import { useTools } from '../tools';
import { useUpdate } from '../update';
import { scopeNow } from './docKeys';
import { useDocs } from './docs';
import { comboOf, useKeys } from './keys';
import { cameraMenu, clayMenu, docWork, findRow, newMenu, playRows, tabRows, toolsMenu } from './menus';
import { useFrame } from './prefs';

const lines = (s: MenuSection[]): MenuItem[][] => s.map((x) => [...x.items]).filter((l) => l.length);
const sub = (id: string, label: string, s: MenuSection[]): MenuItem[] => { const items = s.flatMap((x) => x.items); return items.length ? [{ id, kind: MENU_ITEM.SUBMENU, label, items }] : []; };

/** what goes where, in runs with a line between them */
function places(): Record<string, MenuItem[][]> {
  const clay = clayMenu(), of = (id: string): MenuItem[] => [...clay.find((s) => s.id === id)?.items ?? []], pick = (l: MenuItem[], ...ids: string[]): MenuItem[] => l.filter((x) => ids.includes(x.id)), not = (l: MenuItem[], ...ids: string[]): MenuItem[] => l.filter((x) => !ids.includes(x.id));
  const own = of('work'), work = own.length ? own : docWork(), files = of('files'), app = of('app'), fresh = newMenu(), make = fresh.filter((s) => s.id === 'make'), open = fresh.filter((s) => s.id !== 'make');
  return {
    settings: [pick(app, 'settings', 'keys')], update: [pick(app, 'update')],
    new: [[...make.flatMap((s) => s.items), ...sub('open', 'Open', open)]],
    save: [[...pick(work, 'save'), ...pick(files, 'drop')]],
    // (the list of projects is the app's own row: it is there with no project open too)
    files: [not(files, 'drop', 'projects')],
    undo: [pick(work, 'undo', 'redo')], edit: [not(work, 'save', 'undo', 'redo'), findRow()],
    view: [of('view'), cameraMenu()], tools: lines(toolsMenu()), play: lines(playRows()), tabs: [tabRows()],
    help: [not(app, 'settings', 'keys', 'update')],
  };
}
const named = (id: string): string => id.replaceAll('/', '|');
const plain = (l: readonly MenuItem[], at: string): Row[] => l.map((x): Row => {
  const id = `${at}/${named(x.id)}`, off = x.disabled, r = { id, label: x.label, ...(off ? { off } : {}) };
  if (isSubmenu(x)) return { ...r, kind: 'menu', items: plain(x.items, id) };
  return { ...r, kind: x.kind === MENU_ITEM.ACTION ? 'do' : 'tick', ...(x.kind === MENU_ITEM.ACTION ? {} : { on: !!x.checked }), ...(x.shortcut ? { key: x.shortcut.replace('Shift+', '⇧').replace('Alt+', '⌥').replace('Ctrl+', '⌘') } : {}) };
});
function slots(): Slots {
  // (the game is being played: its keys are not Clay's)
  if (!useEditor.getState().editing) return {};
  const text = inText();
  return Object.fromEntries(Object.entries(places()).map(([at, runs]) => [at, runs.filter((l) => l.length).flatMap((l, i): Row[] => [...(i ? [{ kind: 'line' } as Row] : []), ...plain(l, at)])
    // (while one types they are the text's: src/platform/appMenu.ts)
    .map((r) => (text && at === 'undo' ? { ...r, off: undefined } : r))]));
}
/** the row of that name, as it stands now */
function rowOf(id: string): MenuItem | null {
  const [at, ...rest] = id.split('/');
  let l: readonly MenuItem[] = places()[at]?.flat() ?? [], x: MenuItem | undefined;
  for (const r of rest) { x = l.find((i) => named(i.id) === r); if (!x || x.disabled) return null; l = isSubmenu(x) ? x.items : []; }
  return x ?? null;
}

/** from here on the app's menu bar is the editor's (in a browser: nothing) */
export function startAppMenu(): void {
  if (!hasMenuBar()) return;
  const soon = keepMenu(slots, (id) => { const x = rowOf(id); if (x && !isSubmenu(x)) x.run(); }, comboOf);
  for (const s of [useEditor, useDocs, useFrame, useKeys, useUpdate, useAdded, useTools, useScripts]) s.subscribe(soon);
}
/** for the checks: the menus as they stand, and one chosen (apps/desktop/menucheck.mjs) */
export const menuNow = (): { slots: Slots; scope: string } => ({ slots: slots(), scope: scopeNow() });
