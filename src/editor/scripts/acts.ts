// What is done to a script as a file: another name, a copy, opened in another program, shown in its folder; what it is on; and the menu of all that,
// the same one in the list, on a tab and in the code (./Scripts.tsx).
import { create } from 'zustand';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { appsHere, FILE, folderOf, lastOf, openIn, showFolder, type On } from '../../script/files';
import { askName, askSure } from '../frame/Ask';
import { onBlocks } from '../../script/stage';
import { actIcon } from '../code/actIcons';
import { iconOf } from '../code/fileIcons';
import { isAsset } from '../modules/placedAssets';
import { bringFront, CITY } from '../frame/docs';
import { bare, moveAll, nameTaken } from './folders';
import { hookName, hooksNow } from './hooks';
import { add, drop, openFile, useScripts } from './play';
import { move, shut, split, synced, turned, unsplit, useViews } from './views';
import { openModal } from '../frame/prefs';

/** the programs of this computer it can be opened in; none: not known yet, or this is not the computer Clay runs on */
export const useApps = create<{ here: boolean; list: string[] }>(() => ({ here: false, list: [] }));
let asked = false;
export function findApps(): void { if (asked) return; asked = true; void appsHere().then((l) => useApps.setState({ here: !!l, list: l ?? [] })); }
const say = (e: unknown): void => useScripts.setState({ note: e instanceof Error ? e.message : String(e) });
const all = (file: string) => useScripts.getState().texts[file];

/** the things a script is on, and how many blocks */
export function whereOn(file: string): { id: string; name: string }[] {
  const e = Object.values(useEditor.getState().entities), has = (l: unknown): boolean => Array.isArray(l) && (l as On[]).some((o) => o.file === file);
  const out = e.filter((x) => isAsset(x) && has(x.data.scripts)).map((x) => ({ id: x.id, name: x.name })), f = useEditor.getState().entities.floor;
  if (f) for (const [b, l] of Object.entries(onBlocks(f.data.scripts))) if (has(l)) out.push({ id: 'floor', name: `Block ${b}` });
  for (const [k, h] of Object.entries(hooksNow())) if (has(h.on)) out.push({ id: useEditor.getState().entities[k] ? k : 'game', name: hookName(k, h) });
  return out;
}
/** small letters, figures, dashes, and a stroke between folders */
export const tidyPath = (v: string): string => v.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9/-]/g, '').replace(/^[-/]+/, '').replace(/\/[-/]+/g, '/');
/** another name for it, or another folder, asked for */
export function askRename(file: string): void {
  const end = file.slice(bare(file).length);
  askName({ title: `Rename ${lastOf(file)}`, start: bare(file), end, tidy: tidyPath, note: 'What has it on, and the files that take it in, go with it. Put folder/ before it to move it there',
    issue: (id) => (!FILE.test(id + end) ? 'Small letters, figures and dashes' : nameTaken(id + end, file) ? 'There is one of that name' : ''), make: (id) => void moveAll([[file, id + end]]) });
}
/** the file gone for good, once that is meant */
export function askDelete(file: string): void { const on = whereOn(file).length; askSure({ title: `Delete ${lastOf(file)}?`, does: 'Delete', note: on ? `It is on ${on} ${on === 1 ? 'thing' : 'things'}, which will do without it. It cannot be brought back from here` : 'It cannot be brought back from here', run: () => void drop(file) }); }
export async function copyScript(file: string): Promise<void> {
  const t = all(file); if (!t) return;
  const [, name, end] = /^(.*?)(\.\w+)$/.exec(file)!, had = new Set(useScripts.getState().files.map((f) => f.replace(/\.\w+$/, '')));
  let n = 2; while (had.has(`${name}-${n}`)) n++;
  await add(`${name}-${n}${end}`, t.text);
}

/** to another folder, picked from those there are */
export function moveTo(list: readonly string[], no?: string): MenuItem {
  const act = (id: string, label: string, to: string): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run: () => void moveAll(list.map((p) => [p, to + lastOf(p)] as const)) });
  const to = useScripts.getState().folders.filter((d) => list.some((p) => folderOf(p) !== `${d}/`) && !list.some((p) => d === p || d.startsWith(`${p}/`)));
  const items = [...(list.some((p) => folderOf(p)) ? [act('top', 'Out of every folder', '')] : []), ...to.map((d) => act(`f ${d}`, d, `${d}/`))];
  return no || !items.length ? { id: 'to', kind: MENU_ITEM.ACTION, label: 'Move to', icon: actIcon('move'), disabled: no ?? 'There is no other folder yet', run: () => {} } : { id: 'to', kind: MENU_ITEM.SUBMENU, label: 'Move to', icon: actIcon('move'), items };
}
/** `at`: the view it is asked from, on a tab or in the code */
export function fileMenu(file: string, writes: boolean, o: { at?: number; short?: boolean } = {}): MenuSection[] {
  const { views } = useViews.getState(), { here, list } = useApps.getState(), at = o.at ?? -1, tabs = views[at]?.tabs ?? [], on = whereOn(file), no = writes ? undefined : 'Admins and owners write scripts', far = here ? undefined : 'Only at the computer Clay runs on';
  const act = (id: string, label: string, run: () => void, more: { icon?: string; disabled?: string; destructive?: boolean } = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, ...more });
  const away = (f: Promise<void>): void => { void f.catch(say); };
  const out: MenuSection[] = [];
  if (at < 0) out.push({ id: 'open', items: [act('open', 'Open', () => void openFile(file), { icon: iconOf(file) }), act('beside', 'Open beside', () => { const s = useViews.getState(), other = s.views.length > 1 ? 1 - s.at : 1; if (!s.views[0].tabs.length) void openFile(file); else void openFile(file).then(() => { const n = useViews.getState(); if (n.views.length > 1 ? !n.views[other].tabs.includes(file) : n.views[0].tabs.length > 1) move(file, n.at, other); useScripts.setState({ file }); }); }, { icon: 'sc.split' })] });
  else out.push({ id: 'tab', items: [
    act('split', views.length > 1 ? 'Open in the other view too' : 'Split, with this on both sides', () => { split(file, at); useScripts.setState({ file }); }, { icon: 'sc.split' }),
    act('move', views.length > 1 ? 'Move to the other view' : 'Split, and move this over', () => { move(file, at, views.length > 1 ? 1 - at : 1); useScripts.setState({ file }); }, { icon: actIcon('move'), disabled: views.length < 2 && tabs.length < 2 ? 'It is the only one open' : undefined }),
    ...(o.short ? [] : [act('shut', 'Close', () => closeIn(at, [file]), { icon: 'x' }), act('others', 'Close the others', () => closeIn(at, tabs.filter((f) => f !== file)), { disabled: tabs.length < 2 ? 'There are no others' : undefined }), act('allshut', 'Close all tabs in the group', () => closeIn(at, tabs))])] });
  if (at >= 0 && !o.short) out.push(...groupMenu(at, true));
  out.push({ id: 'away', items: [
    { id: 'in', kind: MENU_ITEM.SUBMENU, label: 'Open in', icon: actIcon('away'), items: [act('own', 'The program for text', () => away(openIn(file, '')), { disabled: far }), ...list.map((a) => act(`a ${a}`, a, () => away(openIn(file, a))))] },
    act('folder', 'Show in its folder', () => away(showFolder(file)), { icon: actIcon('folder'), disabled: far }),
    act('name', 'Copy its name', () => void navigator.clipboard.writeText(file).catch(say), { icon: actIcon('copy') })] });
  if (!o.short) out.push({ id: 'on', items: [
    on.length ? { id: 'where', kind: MENU_ITEM.SUBMENU, label: `On ${on.length} ${on.length === 1 ? 'thing' : 'things'}`, icon: actIcon('on'), items: on.slice(0, 30).map((x, i) => act(`w${i}`, x.name, () => { bringFront(CITY); useEditor.getState().select([x.id]); })) } : act('where', 'On nothing yet', () => {}, { disabled: 'Pick a thing, then Properties, Scripts, Add' }),
    act('rename', 'Rename…', () => askRename(file), { icon: actIcon('rename'), disabled: no }), moveTo([file], no), act('copy', 'Make a copy', () => void copyScript(file), { icon: actIcon('copy'), disabled: no }),
    act('drop', 'Delete…', () => askDelete(file), { icon: actIcon('delete'), disabled: no, destructive: true })] });
  return out;
}
/** what is done to a group of tabs: the menu at its row's end and on the row's empty part (Kobina, 2 Jan 2027). `some`: after a tab's own, which has the rest */
export function groupMenu(at: number, some = false): MenuSection[] {
  const { views, stacked, together } = useViews.getState(), v = views[at], two = views.length > 1, alone = two ? undefined : 'There is one view';
  const act = (id: string, label: string, run: () => void, more: { icon?: string; disabled?: string } = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run: () => { run(); useScripts.setState({ file: useViews.getState().views[useViews.getState().at].on }); }, ...more });
  return [
    ...(some || v.tabs.length < 2 ? [] : [{ id: 'open', items: v.tabs.map((f): MenuItem => ({ id: `t ${f}`, kind: MENU_ITEM.RADIO, label: f, checked: f === v.on, run: () => { useViews.setState({ at }); void openFile(f); } })) }]),
    { id: 'group', items: [
      ...(some || two ? [] : [act('right', 'Split to the right', () => split(v.on, at, false), { icon: 'sc.split' }), act('down', 'Split down', () => split(v.on, at, true), { icon: 'sc.down' })]),
      act('unsplit', 'Unsplit', unsplit, { icon: 'sc.whole', disabled: alone }),
      act('turn', 'Change orientation', turned, { icon: two && stacked ? 'sc.split' : 'sc.down', disabled: alone }),
      { id: 'sync', kind: MENU_ITEM.CHECKBOX, label: 'Sync scroll', checked: together, disabled: alone, run: synced },
      ...(some ? [] : [act('allshut', 'Close all tabs in the group', () => closeIn(at, v.tabs), { icon: 'x' })]) ] },
    { id: 'set', items: [{ id: 'tabs', kind: MENU_ITEM.ACTION, label: 'Configure editor tabs…', icon: 'fr.settings', run: () => openModal('settings', 'tabs') }] },
  ];
}
/** tabs closed in a view, and what is in hand then. What was written in one and not saved stays, and is there when it is opened again */
export function closeIn(at: number, files: readonly string[]): void { shut(at, files); const s = useViews.getState(); void openFile(s.views[s.at].on); }
