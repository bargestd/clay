// What is done to a script as a file: another name, a copy, opened in another program, shown in its folder; what it is on; and the menu of all that,
// the same one in the list, on a tab and in the code (./Scripts.tsx).
import { create } from 'zustand';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { appsHere, openIn, showFolder, type On } from '../../script/files';
import { onBlocks } from '../../script/stage';
import { actIcon } from '../code/actIcons';
import { iconOf } from '../code/fileIcons';
import { isAsset } from '../modules/placedAssets';
import { setData } from '../ui/props';
import { bringFront, CITY } from '../frame/docs';
import { hookName, hooksNow, renameHooks } from './hooks';
import { add, drop, openFile, useScripts } from './play';
import { calledNow, move, shut, split, useViews } from './views';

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
/** the same script by another name, and what has it on told. The files that take it in by its name are the writer's own to change */
export async function renameScript(was: string, now: string): Promise<void> {
  const t = all(was); if (!t || was === now) return;
  const onto = whereOn(was).length, text = t.text, to = (l: On[]): On[] => l.map((o) => (o.file === was ? { ...o, file: now } : o));
  await add(now, text);
  if (!useScripts.getState().files.includes(now)) return;
  if (onto) {
    const s = useEditor.getState(); s.pushHistory(`Rename ${was}`);
    for (const e of Object.values(s.entities)) if (isAsset(e) && Array.isArray(e.data.scripts) && (e.data.scripts as On[]).some((o) => o.file === was)) setData(e.id, 'scripts', to(e.data.scripts as On[]));
    const f = s.entities.floor, by = f ? onBlocks(f.data.scripts) : {};
    if (f && Object.values(by).some((l) => l.some((o) => o.file === was))) setData('floor', 'scripts', JSON.stringify(Object.fromEntries(Object.entries(by).map(([b, l]) => [b, to(l)]))));
  }
  if (onto) renameHooks(was, now);
  for (const [i, v] of useViews.getState().views.entries()) if (v.tabs.includes(was) && v.tabs.includes(now)) shut(i, [now]);
  calledNow(was, now);
  await drop(was);
  await openFile(now);
  if (onto) useScripts.setState({ note: `${now} is on what ${was} was on. Save the project to keep that` });
}
export async function copyScript(file: string): Promise<void> {
  const t = all(file); if (!t) return;
  const [, name, end] = /^(.*?)(\.\w+)$/.exec(file)!, had = new Set(useScripts.getState().files.map((f) => f.replace(/\.\w+$/, '')));
  let n = 2; while (had.has(`${name}-${n}`)) n++;
  await add(`${name}-${n}${end}`, t.text);
}

/** `at`: the view it is asked from, on a tab or in the code; `ask`: to begin typing another name */
export function fileMenu(file: string, writes: boolean, o: { at?: number; rename?(): void; short?: boolean } = {}): MenuSection[] {
  const { views } = useViews.getState(), { here, list } = useApps.getState(), at = o.at ?? -1, tabs = views[at]?.tabs ?? [], on = whereOn(file), no = writes ? undefined : 'Admins and owners write scripts', far = here ? undefined : 'Only at the computer Clay runs on';
  const act = (id: string, label: string, run: () => void, more: { icon?: string; disabled?: string; destructive?: boolean } = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, ...more });
  const away = (f: Promise<void>): void => { void f.catch(say); };
  const out: MenuSection[] = [];
  if (at < 0) out.push({ id: 'open', items: [act('open', 'Open', () => void openFile(file), { icon: iconOf(file) }), act('beside', 'Open beside', () => { const s = useViews.getState(), other = s.views.length > 1 ? 1 - s.at : 1; if (!s.views[0].tabs.length) void openFile(file); else void openFile(file).then(() => { const n = useViews.getState(); if (n.views.length > 1 ? !n.views[other].tabs.includes(file) : n.views[0].tabs.length > 1) move(file, n.at, other); useScripts.setState({ file }); }); }, { icon: 'sc.split' })] });
  else out.push({ id: 'tab', items: [
    act('split', views.length > 1 ? 'Open in the other view too' : 'Split, with this on both sides', () => { split(file, at); useScripts.setState({ file }); }, { icon: 'sc.split' }),
    act('move', views.length > 1 ? 'Move to the other view' : 'Split, and move this over', () => { move(file, at, views.length > 1 ? 1 - at : 1); useScripts.setState({ file }); }, { icon: actIcon('move'), disabled: views.length < 2 && tabs.length < 2 ? 'It is the only one open' : undefined }),
    ...(o.short ? [] : [act('shut', 'Close', () => closeIn(at, [file]), { icon: 'x' }), act('others', 'Close the others', () => closeIn(at, tabs.filter((f) => f !== file)), { disabled: tabs.length < 2 ? 'There are no others' : undefined }), act('allshut', 'Close all', () => closeIn(at, tabs))])] });
  out.push({ id: 'away', items: [
    { id: 'in', kind: MENU_ITEM.SUBMENU, label: 'Open in', icon: actIcon('away'), items: [act('own', 'The program for text', () => away(openIn(file, '')), { disabled: far }), ...list.map((a) => act(`a ${a}`, a, () => away(openIn(file, a))))] },
    act('folder', 'Show in its folder', () => away(showFolder(file)), { icon: actIcon('folder'), disabled: far }),
    act('name', 'Copy its name', () => void navigator.clipboard.writeText(file).catch(say), { icon: actIcon('copy') })] });
  if (!o.short) out.push({ id: 'on', items: [
    on.length ? { id: 'where', kind: MENU_ITEM.SUBMENU, label: `On ${on.length} ${on.length === 1 ? 'thing' : 'things'}`, icon: actIcon('on'), items: on.slice(0, 30).map((x, i) => act(`w${i}`, x.name, () => { bringFront(CITY); useEditor.getState().select([x.id]); })) } : act('where', 'On nothing yet', () => {}, { disabled: 'Pick a thing, then Properties, Scripts, Add' }),
    ...(o.rename ? [act('rename', 'Rename…', o.rename, { icon: actIcon('rename'), disabled: no })] : []), act('copy', 'Make a copy', () => void copyScript(file), { icon: actIcon('copy'), disabled: no }),
    no ? act('drop', 'Delete', () => {}, { icon: actIcon('delete'), disabled: no }) : { id: 'drop', kind: MENU_ITEM.SUBMENU, label: 'Delete', icon: actIcon('delete'), items: [act('sure', on.length ? `Delete ${file}, and it is on ${on.length}` : `Delete ${file} for good`, () => void drop(file), { destructive: true })] }] });
  return out;
}
/** tabs closed in a view, and what is in hand then. What was written in one and not saved stays, and is there when it is opened again */
export function closeIn(at: number, files: readonly string[]): void { shut(at, files); const s = useViews.getState(); void openFile(s.views[s.at].on); }
