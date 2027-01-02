// The editor's menus as lists of rows (names, keys, ticks, why a row is off): the Clay menu, New or open, the bar's right click. The top bar
// draws them, and the desktop apps' menu bar is laid out from the same rows (./appMenu.ts): a row is written once, here.
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { ZOOM_COMMANDS, applyZoomCommand, getZoomApi, type ZoomCommand } from '@sculptor/viewport/zoomShortcut';
import { askWindow } from '../../platform/bar';
import { askDrop } from '../unsaved';
import { downloadAll, exportGlb, openWorld, saveAll } from '../actions';
import { game } from '../game';
import { hasBuilds } from '../project/builds';
import { openHelp } from '../help/Help';
import { openPlugins } from '../plugins/Plugins';
import { openScripts } from '../scripts/Scripts';
import { play, stop, useScripts } from '../scripts/play';
import { host } from '../host';
import { press } from '../../platform/appMenu';
import { reloadCanvas } from '../reloadCanvas';
import { lookForUpdate, useUpdate } from '../update';
import { openGraphs } from '../ui/GraphEditor';
import { openFaults } from '../engine/Faults';
import { playMenu } from '../engine/Play';
import { openPanels } from '../engine/Panels';
import { openTables } from '../engine/Tables';
import { barOn, cityKit, dismissTab, dockSections, setBar, showTab, tabInfo } from '../ui/dockFloat';
import { run } from './commands';
import { CITY, bringFront, frontDoc, useDocs } from './docs';
import { scopeNow } from './docKeys';
import { DOC_ACTIONS } from './keyTable';
import { SCOPES, keyOf, shown } from './keys';
import { openModal, useFrame } from './prefs';
import { isFamily, toolItems, type PTool } from './Toolbox';

export const act = (id: string, label: string, icon: string, go: () => void, more: { at?: string; disabled?: string } = {}): MenuItem =>
  ({ id, kind: MENU_ITEM.ACTION, label, icon, run: go, shortcut: more.at ? shown(keyOf(more.at)) || undefined : undefined, disabled: more.disabled });
/** (the model editor is fetched when it is first asked for) */
const models = () => import('../model/assetModel');

export function tabsMenu(): MenuItem {
  const kit = frontDoc()?.kit ?? cityKit, d = kit.useDock.getState();
  return {
    id: 'tabs', kind: MENU_ITEM.SUBMENU, label: 'Dock tabs', icon: 'g:panel', items: [
      ...d.tabs.map((id): MenuItem => {
        const on = !d.gone.includes(id), t = tabInfo(id, kit);
        return { id: `tab-${id}`, kind: MENU_ITEM.CHECKBOX, label: t.title, icon: t.icon, checked: on, run: () => (on ? dismissTab(id, kit) : showTab(id, false, kit)) };
      }),
      ...dockSections(kit).items,
    ],
  };
}

export function clayMenu(): MenuSection[] {
  const s = useEditor.getState(), f = useFrame.getState(), some = s.selectedIds.length ? undefined : 'Select something first', doc = frontDoc(), kit = doc?.kit ?? cityKit, home = kit.home;
  return [
    // (a document with a history of its own has these in the bar)
    ...(doc?.own ? [] : [{ id: 'work', items: [
      act('save', 'Save', 'save', () => void saveAll(), { at: 'save', disabled: s.dirty ? undefined : 'Nothing new to save' }),
      act('undo', 'Undo', 'undo', s.undo, { at: 'undo', disabled: s.past.length ? undefined : 'Nothing to undo' }),
      act('redo', 'Redo', 'redo', s.redo, { at: 'redo', disabled: s.future.length ? undefined : 'Nothing to redo' }),
      ...(doc ? [] : [act('dup', 'Duplicate', 'duplicate', () => run('duplicate'), { at: 'duplicate', disabled: some }),
        act('del', 'Delete', 'delete', () => run('delete'), { at: 'delete', disabled: some })]),
    ] }]),
    { id: 'view', items: [
      { id: 'list', kind: MENU_ITEM.CHECKBOX, label: home ? tabInfo(home, kit).title : 'List', icon: 'fr.list', shortcut: shown(keyOf('list')) || undefined,
        checked: f.list === 'left' && !home ? f.listOpen : kit.useDock.getState().groups.some((g) => g.active === (home ?? 'layers')), run: () => run('list') },
      { id: 'bar', kind: MENU_ITEM.CHECKBOX, label: 'Options bar', icon: 'fr.bar', checked: barOn(kit), run: () => setBar(kit, !barOn(kit)) },
      tabsMenu(),
      act('assets', 'Assets', 'assets', () => run('assets'), { at: 'assets' }),
      ...(game().plays ? [act('sounds', 'Sounds', 'sound', () => run('sounds'), { at: 'sounds' })] : []),
    ] },
    { id: 'files', items: [
      { id: 'files', kind: MENU_ITEM.SUBMENU, label: 'Files', icon: 'load', items: [
        act('down', 'Download the edit files', 'download', downloadAll),
        act('open', 'Open a world file (replaces the edits, loads the page again)', 'load', openWorld),
        act('glb', 'Export the block as a GLB', 'download', exportGlb),
      ] },
      act('drop', 'Throw away unsaved changes', 'delete', askDrop, { disabled: s.dirty ? undefined : 'Everything is saved' }),
      act('reload', `Reload ${game().place} from its files`, 'reload', () => (game().city ? void reloadCanvas() : location.reload())),
      act('projects', 'Projects', 'load', () => location.assign(`${import.meta.env.BASE_URL}project.html`)),
      ...(hasBuilds() ? [act('builds', 'Builds', 'fr.build', () => openModal('settings', 'builds'))] : []),
    ] },
    { id: 'app', items: [
      act('settings', 'Settings', 'fr.settings', () => openModal('settings', 'ui'), { at: 'settings' }),
      act('keys', 'Keyboard shortcuts', 'fr.keys', () => openModal('settings', 'keys')),
      ...(game().scripts ? [act('help', 'Help', 'sc.guide', () => openHelp())] : []),
      ...(useUpdate.getState().said ? [act('update', 'Check for updates', 'download', () => void lookForUpdate())] : []),
    ] },
  ];
}
export function newMenu(): MenuSection[] {
  return [
    { id: 'make', label: 'Make or edit', items: [
      act('model', 'New model', 'model.objects', () => void models().then((m) => m.newModel('window'))),
      act('modelgame', `New model, in ${game().place}`, 'model.objects', () => void models().then((m) => m.newModel('world'))),
      act('modelfile', 'Open a model file', 'load', () => void models().then((m) => m.openModelFile('window'))),
    ] },
    { id: 'open', label: 'Open', items: [
      ...(game().opens ?? []).map((o) => act(o.id, o.label, o.icon, o.run, o.at ? { at: o.at } : undefined)),
      ...(game().plays ? [act('graphs', 'Graphs', 'graphs', openGraphs),
        act('tables', 'Tables', 'tables', openTables),
        act('panels', 'Panels', 'panels', openPanels)] : []),
      ...(game().scripts ? [act('scripts', 'Scripts', 'graphs', () => openScripts()), act('plugins', 'Plugins', 'fr.plug', () => openPlugins())] : []),
      act('faults', 'Errors', 'faults', openFaults),
    ] },
  ];
}

// ---- what the page has as buttons, as rows for the menu bar of the desktop apps (./appMenu.ts)
/** a key of the editor in front, pressed there: it alone knows what it means in it */
const key = (at: string, id: string, label: string, icon = ''): MenuItem => act(id, label, icon, () => press(keyOf(at)), { at, disabled: keyOf(at) ? undefined : 'It has no key: give it one in Settings' });
/** Save, undo and redo of a document with a history of its own (its own buttons are in its bar) */
export const docWork = (): MenuItem[] => [key('save', 'save', 'Save'), key('undo', 'undo', 'Undo'), key('redo', 'redo', 'Redo')];
export const findRow = (): MenuItem[] => (frontDoc() ? [] : [act('find', 'Find any tool', 'fr.search', () => openModal('find'), { at: 'find' })]);
export function cameraMenu(): MenuItem[] {
  if (frontDoc()) return [];
  const s = useEditor.getState(), api = getZoomApi(), zoom = (id: string, label: string, k: string, c: ZoomCommand): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, shortcut: shown(k), disabled: api ? undefined : 'The view is not up yet', run: () => { applyZoomCommand(getZoomApi(), c); } });
  const cam = (id: 'orbit' | 'pan' | 'fly', label: string): MenuItem => ({ id, kind: MENU_ITEM.RADIO, label, icon: id, shortcut: shown(keyOf(id)) || undefined, checked: s.navMode && s.cameraMode === id, run: () => run(id) });
  return [{ id: 'camera', kind: MENU_ITEM.SUBMENU, label: 'Camera', items: [cam('orbit', 'Orbit'), cam('pan', 'Pan'), cam('fly', 'Fly')] },
    zoom('in', 'Zoom in', '⌘+', ZOOM_COMMANDS.IN), zoom('out', 'Zoom out', '⌘−', ZOOM_COMMANDS.OUT), zoom('all', 'Show everything', '⌘0', ZOOM_COMMANDS.RESET), zoom('sel', 'Frame what is picked', '⇧⌘0', ZOOM_COMMANDS.SELECTION)];
}
/** the toolbox as a menu; with another editor in front, every action of its keymap */
export function toolsMenu(): MenuSection[] {
  const scope = scopeNow();
  if (scope !== 'world' && scope !== 'all') {
    const groups = new Map<string, MenuItem[]>();
    // (one that is held down is not a thing a menu can do)
    for (const a of DOC_ACTIONS[scope]) if (!/while held/.test(a.name)) groups.set(a.group, [...groups.get(a.group) ?? [], key(`${scope}:${a.id}`, a.id, a.name, a.icon)]);
    return [{ id: 'doc', label: SCOPES[scope], items: [...groups].map(([g, items]): MenuItem => ({ id: g, kind: MENU_ITEM.SUBMENU, label: g, items })) }];
  }
  if (frontDoc()) return [];
  const row = (t: PTool): MenuItem => ({ id: t.id, kind: t.opens ? MENU_ITEM.ACTION : MENU_ITEM.CHECKBOX, label: t.name, icon: t.icon, shortcut: t.key || undefined, disabled: t.off, checked: t.on, run: () => t.run() });
  const out: MenuItem[][] = [[]];
  for (const x of toolItems(useEditor.getState())) if (!x) out.push([]); else out[out.length - 1].push(!isFamily(x) ? row(x) : { id: x.id, kind: MENU_ITEM.SUBMENU, label: x.name, icon: x.icon,
    // (a family of several groups has them as menus of their own, as it has headings in the toolbox)
    items: x.groups.length === 1 ? x.groups[0][1].map(row) : x.groups.map(([g, l]): MenuItem => ({ id: g, kind: MENU_ITEM.SUBMENU, label: g, items: l.map(row) })) });
  return out.map((items, i) => ({ id: `t${i}`, items }));
}
/** Play, as the top bar has it */
export function playRows(): MenuSection[] {
  if (frontDoc()?.own) return [];
  const on = useScripts.getState().playing, g = game();
  return [
    ...(g.plays ? [{ id: 'play', items: [act('play', 'Play', 'play', () => { useEditor.getState().setEditing(false); host().play(); })] }, ...playMenu()] : []),
    ...(g.scripts ? [{ id: 'scripts', items: [act('run', on ? (g.plays ? 'Stop scripts' : 'Stop') : g.plays ? 'Run scripts' : 'Play', 'play', () => { if (on) stop(); else void play(); })] }] : []),
  ];
}
/** the open tabs, the city or the project first */
export function tabRows(): MenuItem[] {
  const d = useDocs.getState(), row = (id: string, label: string, icon: string): MenuItem => ({ id, kind: MENU_ITEM.RADIO, label, icon, checked: d.front === id, run: () => bringFront(id) });
  return d.tabs.length ? [row(CITY, game().name, 'bm.city'), ...d.tabs.map((t) => row(t.id, t.title, t.icon))] : [];
}

/** a right click on the bar: a tab's own menu on a tab, else the window's and the bar's (Kobina, 1 Jan 2027) */
export function barMenu(): MenuSection[] {
  const ask = askWindow, full = document.documentElement.hasAttribute('data-full');
  return [
    ...(ask ? [{ id: 'window', items: [
      act('min', 'Minimise', 'dockMinimise', () => ask('min'), { disabled: full ? 'The window fills the screen' : undefined }),
      act('zoom', 'Zoom', 'fillArea', () => ask('zoom'), { disabled: full ? 'The window fills the screen' : undefined }),
      act('full', full ? 'Leave full screen' : 'Full screen', full ? 'restoreSize' : 'bm.city', () => ask('full')),
    ] }] : []),
    { id: 'bar', items: [
      { id: 'new', kind: MENU_ITEM.SUBMENU, label: 'New or open', icon: 'plus', items: newMenu().flatMap((s) => s.items) },
      tabsMenu(),
      ...(frontDoc() ? [] : [act('find', 'Find any tool', 'fr.search', () => openModal('find'), { at: 'find' })]),
    ] },
    { id: 'app', items: [
      act('projects', 'Projects', 'load', () => location.assign(`${import.meta.env.BASE_URL}project.html`)),
      act('settings', 'Settings', 'fr.settings', () => openModal('settings', 'ui'), { at: 'settings' }),
      act('keys', 'Keyboard shortcuts', 'fr.keys', () => openModal('settings', 'keys')),
    ] },
  ];
}
export function docMenu(id: string): MenuSection[] {
  const tabs = useDocs.getState().tabs, k = tabs.findIndex((t) => t.id === id), own = tabs[k], others = tabs.filter((t) => t.id !== id), after = tabs.slice(k + 1);
  // (one with changes not saved stays: closing it asks, and only one can ask at a time)
  const shut = (l: typeof tabs) => { const kept = l.filter((t) => t.dirty).length; for (const t of l) if (!t.dirty) t.close(); if (kept) useEditor.getState().setStatus(kept > 1 ? `${kept} tabs with unsaved changes stay open` : 'One tab with unsaved changes stays open'); };
  return [{ id: 'doc', label: own?.title ?? game().name, items: [
    ...(own ? [act('close', 'Close', 'x', () => own.close())] : []),
    act('others', own ? 'Close the others' : 'Close every other tab', 'x', () => shut(others), { disabled: others.length ? undefined : 'Nothing else is open' }),
    ...(own ? [act('after', 'Close those to the right', 'x', () => shut(after), { disabled: after.length ? undefined : 'Nothing is open to the right' })] : []),
  ] }];
}
