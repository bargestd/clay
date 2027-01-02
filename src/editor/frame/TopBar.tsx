// The bar over everything: Clay's mark and its menu, what is being worked on, and at the far end finding a tool, undo and
// redo, Save and Play (Kobina, 26 Dec 2026). What the old toolbar's buttons did besides arming tools is here: the Files
// menu, reloading the city, duplicate and delete, Adam; and the dock's tabs, ticked and unticked.
import { useEffect, type MouseEvent } from 'react';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { HOLD, askWindow } from '../../platform/bar';
import { askDrop } from '../unsaved';
import { downloadAll, exportGlb, openWorld, saveAll } from '../actions';
import { game } from '../game';
import { host } from '../host';
import { Share } from '../live/Share';
import { useRoom } from '../live/room';
import { hasBuilds } from '../project/builds';
import { openHelp } from '../help/Help';
import { openPlugins } from '../plugins/Plugins';
import { PlayScripts, openScripts } from '../scripts/Scripts';
import { reloadCanvas, useReloading } from '../reloadCanvas';
import { useTools } from '../tools';
import { UpdateReady, lookForUpdate, useUpdate } from '../update';
import { UndoRedo } from '../ui/HistoryMenu';
import { openGraphs } from '../ui/GraphEditor';
import { openFaults } from '../engine/Faults';
import { openPanels } from '../engine/Panels';
import { PlayMore } from '../engine/Play';
import { openTables } from '../engine/Tables';
import { barOn, cityKit, dismissTab, dockSections, menuAt, setBar, showTab, tabInfo } from '../ui/dockFloat';
import ToolTips, { tipAttrs } from '../ui/ToolTip';
import { run } from './commands';
import { CITY, bringFront, frontDoc, setFrameKey, useDocs } from './docs';
import { actionOf, comboOf, keyOf, shown, useKeys } from './keys';
import { openModal, useFrame, useOpenNow } from './prefs';

const act = (id: string, label: string, icon: string, go: () => void, more: { at?: string; disabled?: string } = {}): MenuItem =>
  ({ id, kind: MENU_ITEM.ACTION, label, icon, run: go, shortcut: more.at ? shown(keyOf(more.at)) || undefined : undefined, disabled: more.disabled });
/** (the model editor is fetched when it is first asked for) */
const models = () => import('../model/assetModel');
const under = (e: MouseEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.bottom + 4) }; };

function tabsMenu(): MenuItem {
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

function clayMenu(): MenuSection[] {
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
function newMenu(): MenuSection[] {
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

/** a right click on the bar: a tab's own menu on a tab, else the window's and the bar's (Kobina, 1 Jan 2027) */
function barMenu(): MenuSection[] {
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
function docMenu(id: string): MenuSection[] {
  const tabs = useDocs.getState().tabs, k = tabs.findIndex((t) => t.id === id), own = tabs[k], others = tabs.filter((t) => t.id !== id), after = tabs.slice(k + 1);
  // (one with changes not saved stays: closing it asks, and only one can ask at a time)
  const shut = (l: typeof tabs) => { const kept = l.filter((t) => t.dirty).length; for (const t of l) if (!t.dirty) t.close(); if (kept) useEditor.getState().setStatus(kept > 1 ? `${kept} tabs with unsaved changes stay open` : 'One tab with unsaved changes stays open'); };
  return [{ id: 'doc', label: own?.title ?? game().name, items: [
    ...(own ? [act('close', 'Close', 'x', () => own.close())] : []),
    act('others', own ? 'Close the others' : 'Close every other tab', 'x', () => shut(others), { disabled: others.length ? undefined : 'Nothing else is open' }),
    ...(own ? [act('after', 'Close those to the right', 'x', () => shut(after), { disabled: after.length ? undefined : 'Nothing is open to the right' })] : []),
  ] }];
}
function barContext(e: MouseEvent<HTMLElement>): void {
  const t = e.target as HTMLElement;
  // (undo and redo have their own; what is typed in keeps the system's)
  if (e.defaultPrevented || t.closest('input, textarea, .lv-pop')) return;
  e.preventDefault();
  const tab = t.closest<HTMLElement>('.fr-doc');
  menuAt(t.closest('.fr-mark') ? clayMenu() : tab ? docMenu(tab.dataset.doc ?? CITY) : barMenu(), { x: e.clientX, y: e.clientY });
}

const barAt = (el: HTMLElement | null) => useDocs.setState({ bar: el });
export function TopBar() {
  useKeys((s) => s.set);
  const dirty = useEditor((s) => s.dirty);
  const { reloading } = useReloading(), { on: together, link, sending } = useRoom();
  const tabs = useDocs((s) => s.tabs), front = useDocs((s) => s.front), doc = tabs.find((t) => t.id === front);
  useEffect(() => setFrameKey((e) => {
    if (useOpenNow.getState().modal) return true;
    const at = actionOf(comboOf(e));
    return at === 'list' || at === 'settings';
  }), []);
  return (
    <div className="fr-top" {...HOLD} onContextMenu={barContext}>
      <ToolTips />
      <button type="button" className="fr-mark" aria-haspopup="menu" aria-label="Clay menu" onClick={(e) => menuAt(clayMenu(), under(e))}>
        <img src={`${import.meta.env.BASE_URL}icons/icon-32.png`} width={20} height={20} alt="" /> Clay <Icon name="fr.menu" size={12} />
      </button>
      <span className="fr-docs" role="tablist" aria-label="Open">
        <button type="button" role="tab" className={`fr-doc ${doc ? '' : 'on'}`} aria-selected={!doc} onClick={() => bringFront(CITY)}><span>{game().name}</span></button>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" className={`fr-doc can ${t === doc ? 'on' : ''}`} aria-selected={t === doc} title={t.dirty ? `${t.title}: changes not saved` : t.title} data-doc={t.id}
            onClick={() => bringFront(t.id)} onAuxClick={(e) => { if (e.button === 1) t.close(); }}>
            <Icon name={t.icon} size={14} /><span>{t.title}</span>{t.dirty && <i />}
            <span role="button" className="fr-docx" aria-label={`Close ${t.title}`} onClick={(e) => { e.stopPropagation(); t.close(); }}><Icon name="x" size={13} /></span>
          </button>
        ))}
        <button type="button" className="fr-ib" aria-haspopup="menu" onClick={(e) => menuAt(newMenu(), under(e))}
          {...tipAttrs({ name: 'New or open', hint: 'a model, people, vehicles, blocks, graphs, tables, panels' })}><Icon name="plus" /></button>
      </span>
      {reloading && <span className="fr-note">Reloading {game().place}…</span>}
      <span className="fr-sp" />
      {!doc && <button type="button" className="fr-ib" onClick={() => openModal('find')} {...tipAttrs({ name: 'Find any tool', key: shown(keyOf('find')) || undefined })}><Icon name="fr.search" /></button>}
      <span className="fr-docbar" ref={barAt} />
      {!doc?.own && <UndoRedo />}
      <UpdateReady />
      <Share />
      {!doc?.own && together && <span className="fr-note" role="status">{link !== 'live' ? 'Not connected' : sending ? 'Saving' : 'Saved'}</span>}
      {!doc?.own && !together && <button type="button" className={`fr-save ${dirty ? 'dirty' : ''}`} aria-disabled={!dirty} onClick={() => { if (dirty) void saveAll(); }}
        {...tipAttrs({ name: dirty ? 'Save' : 'Saved', key: shown(keyOf('save')) || undefined, hint: dirty ? 'Into the world data. Until then it is kept in this browser' : 'Nothing new to save' })}>{dirty ? 'Save' : 'Saved'}</button>}
      {/* (a project that is not the city has nobody to play as yet: docs/research/studio) */}
      {!doc?.own && game().scripts && !game().plays && <PlayScripts />}
      {game().plays && <><button type="button" className="fr-go" onClick={() => { useEditor.getState().setEditing(false); host().play(); }}
        {...tipAttrs({ name: 'Play', hint: 'Close Clay and play, on foot where the camera looks (T closes Clay and flies)' })}><Icon name="play" size={14} /> Play</button>
      <PlayMore /></>}
    </div>
  );
}
