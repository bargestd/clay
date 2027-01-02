// The Commit tab, second on the left of the Scripts window, laid out as his WebStorm's (Kobina, 2 Jan 2027: "the commit tab should look like the attached
// image"): a row of buttons, what changed in the project as a tree with ticks, and the commit under it. The branch stands in the status bar and what was
// done before in a tab of its own (GitLog). A click on a file or a commit shows its changes where the code is (GitShown, ./GitDiff.tsx).
import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { create } from 'zustand';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { FILE, lastOf, folderOf } from '../../script/files';
import { actIcon } from '../code/actIcons';
import { iconOf } from '../code/fileIcons';
import { setCode, useCodeSet } from '../code/prefs';
import { askName, askSure } from '../frame/Ask';
import { drawn } from '../frame/drawn';
import { drag } from '../frame/resize';
import { feelSize } from '../../platform/haptics';
import { Choices, type Choice } from '../frame/ViewBar';
import { menuAt } from '../ui/dockFloat';
import { changesOf, partsOf, type Part } from './changes';
import { act, look, lookIgnored, lookSoon, meantIn, reaches, show, useCommit, useGit, type GitChange, type GitNow } from './history';
import { dirtyScripts, openFile, useScripts } from './play';
import './git.css';

registerIcon('sc.git', drawn(['M7 4.500a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM7 15.500a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM17 6.500a2 2 0 1 0 0 4a2 2 0 0 0 0-4z', 'M7 8.500v7M17 10.500c0 3-3 3.500-5.500 3.700c-2 .200-4.500.300-4.500 1.300']));
registerIcon('sc.send', drawn(['M12 19V6M6.500 11.500L12 6l5.500 5.500']));
registerIcon('sc.get', drawn(['M12 5v13M6.500 12.500L12 18l5.500-5.500']));
registerIcon('sc.again', drawn(['M19 12a7 7 0 1 1-2.200-5.100', 'M17.500 3.500v3.800h-3.800']));

registerIcon('gt.back', drawn(['M8.500 5L4.500 9l4 4', 'M4.500 9H14a5 5 0 0 1 0 10H9']));
registerIcon('gt.diff', drawn(['M4 8h14M14.500 4.500L18 8l-3.500 3.500', 'M20 16H6M9.500 12.500L6 16l3.500 3.500']));
registerIcon('gt.shelf', drawn(['M4 12v6.500h16V12', 'M12 4v10M8.500 10.500L12 14l3.500-3.500']));
registerIcon('gt.eye', drawn(['M2.500 12c2.300-4 5.500-6 9.500-6s7.200 2 9.500 6c-2.300 4-5.500 6-9.500 6s-7.200-2-9.500-6z', 'M12 9.300a2.700 2.700 0 1 0 0 5.400a2.700 2.700 0 0 0 0-5.400z']));
registerIcon('gt.here', drawn(['M12 5.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13z', 'M12 2.500v5M12 16.500v5M2.500 12h5M16.500 12h5']));
registerIcon('gt.open', drawn(['M7.500 9L12 4.500L16.500 9', 'M7.500 15l4.500 4.500l4.500-4.500']));
registerIcon('gt.shut', drawn(['M7.500 4.500L12 9l4.500-4.500', 'M7.500 19.500L12 15l4.500 4.500']));
registerIcon('gt.log', drawn(['M12 4a8 8 0 1 1-7.500 5.200', 'M4 4.500v5h5', 'M12 8v4.300l3 1.700']));
registerIcon('gt.dir', drawn(['M3.500 18.500v-12h6l2 2.500h9v9.500z']));
registerIcon('gt.more', drawn([{ d: 'M12 5.500v.010M12 12v.010M12 18.500v.010', w: 2.2 }]));
registerIcon('gt.up', drawn(['M6.500 14.500L12 9l5.500 5.500']));
registerIcon('gt.down', drawn(['M6.500 9.500L12 15l5.500-5.500']));
registerIcon('gt.one', drawn(['M4.500 5h15v14h-15z', 'M7.500 9h9M7.500 12h9M7.500 15h6']));
registerIcon('gt.all', drawn(['M4 6h16M4 18h16', 'M4 12h3M10.500 12h3M17 12h3']));

const KIND: Record<GitChange['kind'], string> = { new: 'New', changed: 'Changed', gone: 'Deleted', moved: 'Moved', clash: 'Changed on two sides' };
const ago = (s: number): string => { const m = Math.max(0, Date.now() / 1000 - s) / 60; return m < 1 ? 'now' : m < 60 ? `${Math.floor(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h` : m < 43200 ? `${Math.floor(m / 1440)} d` : new Date(s * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
const item = (id: string, label: string, run: () => void, more: object = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, ...more } as MenuItem);

/** kept up to date while the window is open: as a script is saved, and as somebody comes back to the page */
export function useGitLook(front: boolean): void {
  const n = useScripts((s) => s.n), files = useScripts((s) => s.files), texts = useScripts((s) => Object.values(s.texts).map((t) => t.v).join());
  useEffect(() => { if (front) lookSoon(); }, [front, n, files, texts]);
  useEffect(() => { if (!front) return; addEventListener('focus', lookSoon); return () => removeEventListener('focus', lookSoon); }, [front]);
}
export const useGitCount = (): number => useGit((s) => s.now?.changes?.length ?? 0);

/** how the tree is looked at, in this browser */
interface Look { /** grouped by folder, by repository (each or both), and with what git leaves alone */ dirs: boolean; repos: boolean; ignored: boolean; shut: string[]; high: number }
const KEY = 'clay.git';
const useLook = create<Look>(() => { const d: Look = { dirs: false, repos: true, ignored: false, shut: [], high: 210 }; try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look> }; } catch { return d; } });
const seeAs = (p: Partial<Look>): void => { useLook.setState(p); try { localStorage.setItem(KEY, JSON.stringify(useLook.getState())); } catch { /* private mode */ } };
/** which rows are picked: what the buttons over the tree are for */
const usePicked = create<{ on: ReadonlySet<string>; /** the one a range begins at, and the one in hand */ from: string; at: string }>(() => ({ on: new Set(), from: '', at: '' }));

const pathsOf = (l: readonly GitChange[]): string[] => l.flatMap((c) => (c.was ? [c.was, c.path] : [c.path]));
const see = (c: GitChange): Promise<void> => show({ title: lastOf(c.path), sub: folderOf(c.path).slice(0, -1), path: c.path });
const scriptOf = (c: GitChange): string => { const f = c.path.startsWith('scripts/') ? c.path.slice(8) : ''; return FILE.test(f) && c.kind !== 'gone' ? f : ''; };
const many = (l: readonly GitChange[]): string => (l.length === 1 ? lastOf(l[0].path) : `${l.length} files`);
function back(l: readonly GitChange[]): void {
  const fresh = l.filter((c) => c.kind === 'new').length;
  askSure({ title: `Roll back ${many(l)}?`, does: 'Roll back', note: `${fresh === l.length ? `${l.length === 1 ? 'It is new: it is' : 'They are new: they are'} deleted for good.` : `${l.length === 1 ? 'It goes' : 'They go'} back to how ${l.length === 1 ? 'it was' : 'they were'} committed${fresh ? `, and the ${fresh} new ${fresh === 1 ? 'one is' : 'ones are'} deleted` : ''}. What changed is lost.`} To keep it for later, shelve it.`, run: () => void act('discard', { paths: pathsOf(l) }) });
}
const shelve = (l: readonly GitChange[]): void => askName({ title: `Shelve ${many(l)}`, does: 'Shelve', meant: 'Shelved', note: 'Put aside under this name, and the files as they were committed. Bring it back when you like', make: (text) => void act('shelve', { text, paths: pathsOf(l) }) });
const SAVE = 'Save first: this brings other files in the place of these';
const held = (l: readonly GitChange[]): string | undefined => (!l.length ? 'Pick a file first' : reaches(l.map((c) => c.path)) ? SAVE : undefined);
/** a place to send it, asked for once */
const askPlace = (then?: () => void): void => askName({ title: 'Send it somewhere', does: 'Add', example: 'https://github.com/you/your-game.git', note: 'The address of an empty repository you made for it', issue: (u) => (/^(https:\/\/|ssh:\/\/|git@[^:]+:)\S+$/.test(u) ? '' : 'It begins with https:// or git@'), make: (url) => void act('remote', { url }).then((ok) => { if (ok) then?.(); }) });

/** the branch, in the status bar: what is to be got and sent, the others, and a new one */
export function GitBranch() {
  const { now, busy } = useGit();
  if (!now?.repo) return null;
  const larger = now.own ? undefined : `It is ${now.top}'s, which is larger than this project: change it in your own git program`, far = now.own && !!now.remote;
  const open = (e: MouseEvent<HTMLElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    menuAt([
      { id: 'far', items: [
        item('get', now.behind ? `Get ${now.behind} newer ${now.behind === 1 ? 'commit' : 'commits'}` : 'Get what is newer', () => void act('pull'), { icon: 'sc.get', disabled: larger ?? (!now.remote ? 'There is no place it is sent to yet' : now.up ? undefined : 'This branch was not sent yet') }),
        now.own && !now.remote ? item('place', 'Add a place to send it…', () => askPlace(), { icon: 'sc.send', disabled: now.born ? undefined : 'Commit something first' }) : item('send', now.up ? now.ahead ? `Send ${now.ahead} ${now.ahead === 1 ? 'commit' : 'commits'}` : 'Send' : 'Send this branch', () => void act('push'), { icon: 'sc.send', disabled: larger ?? (now.up && !now.ahead ? 'All of it was sent' : !now.born ? 'Commit something first' : undefined) })] },
      { id: 'new', items: [item('new', 'New branch…', () => askName({ title: 'New branch', does: 'Create', note: `It begins where ${now.branch || 'this'} is now`, tidy: (v) => v.replace(/\s+/g, '-'), issue: (v) => (/[~^:?*[\\]|\.\.|^[-/]|[/.]$/.test(v) ? 'None of ~ ^ : ? * [ and no two dots' : now.branches.includes(v) ? 'There is one of that name' : ''), make: (name) => void act('branch', { name }) }), { icon: 'plus', disabled: larger ?? (now.born ? undefined : 'Commit something first') })] },
      { id: 'all', items: now.branches.slice(0, 40).map((b) => item(`b ${b}`, b, () => void act('switch', { name: b }), { icon: b === now.branch ? 'check' : undefined, disabled: b === now.branch ? undefined : larger })) }], { x: r.left, y: r.top - 6 });
  };
  return <button type="button" className="gt-br" title="The branch: change it, make one, get and send" disabled={!!busy} onClick={open}><Icon name="sc.git" size={13} /><span>{busy || now.branch || 'no branch'}</span>{far && now.behind > 0 && <b>↓{now.behind}</b>}{far && now.ahead > 0 && <b>↑{now.ahead}</b>}</button>;
}

/** the files picked, and those ticked */
function usePart(now: GitNow): { list: GitChange[]; picked: GitChange[]; ticked: GitChange[]; isIn(c: GitChange): boolean } {
  const flip = useCommit((s) => s.flip), on = usePicked((s) => s.on), list = now.changes ?? [], isIn = (c: GitChange): boolean => meantIn(now, c) !== flip.has(c.path);
  return { list, isIn, picked: list.filter((c) => on.has(c.path)), ticked: list.filter(isIn) };
}
function tick(now: GitNow, l: readonly GitChange[], on: boolean): void { const flip = new Set(useCommit.getState().flip); for (const c of l) if (meantIn(now, c) === on) flip.delete(c.path); else flip.add(c.path); useCommit.setState({ flip }); }

/** a line of the tree: a group, a repository or a folder with all that is in it, or a file */
interface Hold { key: string; kind: 'group' | 'repo' | 'dir'; name: string; note?: string; title?: string; of: GitChange[]; n: number; deep: number; in: Row[] }
type Row = Hold | { kind: 'file'; c: GitChange; deep: number } | { kind: 'left'; path: string; deep: number };
interface Dir { in: Map<string, Dir>; of: GitChange[] }
/** the files in their folders, one inside another; a folder that holds only a folder shares its line */
function foldersOf(key: string, of: readonly GitChange[], deep: number): Row[] {
  const top: Dir = { in: new Map(), of: [] };
  for (const c of of) { let d = top; for (const p of c.path.split('/').slice(0, -1)) { let n = d.in.get(p); if (!n) d.in.set(p, n = { in: new Map(), of: [] }); d = n; } d.of.push(c); }
  const all = (d: Dir): GitChange[] => [...[...d.in.values()].flatMap(all), ...d.of];
  const rows = (d: Dir, at: string, deep: number): Row[] => [...[...d.in].sort(([a], [b]) => a.localeCompare(b)).map(([name, k]): Row => {
    let path = at + name; while (!k.of.length && k.in.size === 1) { const [n, x] = [...k.in][0]; name += `/${n}`; path += `/${n}`; k = x; }
    const l = all(k); return { key: `${key} ${path}`, kind: 'dir', name, title: path, of: l, n: l.length, deep, in: rows(k, `${path}/`, deep + 1) };
  }), ...d.of.map((c): Row => ({ kind: 'file', c, deep }))];
  return rows(top, '', deep);
}
function treeOf(now: GitNow, ignored: readonly string[] | null, dirs: boolean, repos: boolean): Row[] {
  const group = (key: string, name: string, of: GitChange[]): Row => {
    const files = (deep: number): Row[] => (dirs ? foldersOf(key, of, deep) : of.map((c) => ({ kind: 'file', c, deep })));
    return { key, kind: 'group', name, of, n: of.length, deep: 0, in: repos && of.length ? [{ key: `${key} /`, kind: 'repo', name: now.top, note: now.branch || 'no branch', of, n: of.length, deep: 1, in: files(2) }] : files(1) };
  };
  const list = now.changes ?? [], loose = list.filter((c) => c.loose);
  return [group('known', 'Changes', list.filter((c) => !c.loose)), ...(loose.length ? [group('loose', 'Unversioned Files', loose)] : []),
    ...(ignored?.length ? [{ key: 'left', kind: 'group', name: 'Ignored Files', of: [], n: ignored.length, deep: 0, in: ignored.map((path) => ({ kind: 'left', path, deep: 1 })) } as Row] : [])];
}
/** whether a group or folder is folded. Unversioned and ignored files begin folded where they are many; `shut` holds what was turned from how it begins */
const startsShut = (key: string, n: number): boolean => key === 'left' || (key === 'loose' && n > 30);
const isShut = (shut: readonly string[], key: string, n: number): boolean => startsShut(key, n) !== shut.includes(key);
const Tick = ({ of, now, isIn, label }: { of: readonly GitChange[]; now: GitNow; isIn(c: GitChange): boolean; label: string }) => { const n = of.filter(isIn).length; return <input type="checkbox" tabIndex={-1} aria-label={label} disabled={!of.length} checked={!!n && n === of.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < of.length; }} onClick={(e) => e.stopPropagation()} onChange={() => tick(now, of, n < of.length)} />; };
const ROWS = 1000;

function Tree({ now }: { now: GitNow }) {
  const { list, picked, isIn } = usePart(now), { dirs, repos, ignored: want, shut } = useLook(), ignored = useGit((s) => s.ignored), shown = useGit((s) => s.shown?.path), sel = usePicked(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { void lookIgnored(want); }, [want, now]);
  const tree = useMemo(() => treeOf(now, ignored, dirs, repos), [now, ignored, dirs, repos]);
  const fold = (key: string): void => seeAs({ shut: shut.includes(key) ? shut.filter((x) => x !== key) : [...shut, key] });
  const inSight = (l: readonly Row[]): Row[] => l.flatMap((r) => ('in' in r && !isShut(shut, r.key, r.n) ? [r, ...inSight(r.in)] : [r]));
  const rows = inSight(tree), files = rows.flatMap((r) => (r.kind === 'file' ? [r.c] : []));
  const pick = (c: GitChange, e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }): void => {
    const on = new Set(sel.on);
    if (e.metaKey || e.ctrlKey) { if (!on.delete(c.path)) on.add(c.path); usePicked.setState({ on, from: c.path, at: c.path }); return; }
    if (e.shiftKey && sel.from) { const a = files.findIndex((x) => x.path === sel.from), b = files.indexOf(c); if (a >= 0) { usePicked.setState({ on: new Set(files.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.path)), at: c.path }); return; } }
    usePicked.setState({ on: new Set([c.path]), from: c.path, at: c.path }); void see(c);
  };
  const keys = (e: KeyboardEvent): void => {
    const i = files.findIndex((c) => c.path === sel.at), to = e.key === 'ArrowDown' ? files[i + 1] : e.key === 'ArrowUp' ? files[i - 1] : undefined;
    if (to) { e.preventDefault(); pick(to, { metaKey: false, ctrlKey: false, shiftKey: e.shiftKey }); box.current?.querySelector(`[data-path="${CSS.escape(to.path)}"]`)?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === ' ' && picked.length) { e.preventDefault(); tick(now, picked, !picked.every(isIn)); }
    else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); const f = scriptOf(files[i]); if (f) void openFile(f); }
  };
  const menu = (c: GitChange) => (e: MouseEvent): void => {
    e.preventDefault(); e.stopPropagation();
    const l = sel.on.has(c.path) ? picked : [c], f = scriptOf(c), not = held(l); if (!sel.on.has(c.path)) usePicked.setState({ on: new Set([c.path]), from: c.path, at: c.path });
    menuAt([{ id: 'see', items: [item('see', 'Show what changed', () => void see(c), { icon: 'gt.diff' }), ...(f ? [item('open', 'Open', () => { void openFile(f); }, { icon: iconOf(f) })] : []), item('only', l.length > 1 ? 'Tick only these' : 'Tick only this', () => { tick(now, list, false); tick(now, l, true); }, { icon: 'check' })] },
      { id: 'away', items: [item('shelve', 'Shelve…', () => shelve(l), { icon: 'gt.shelf', disabled: now.own && now.born ? not : 'It works once something is committed, in a project with a repository of its own' }), item('drop', 'Roll back…', () => back(l), { icon: 'gt.back', disabled: not, destructive: true })] }], { x: e.clientX, y: e.clientY });
  };
  const lines = (deep: number) => Array.from({ length: deep }, (_, i) => <s key={i} style={{ left: 14 + i * 18 }} />), pad = (deep: number): number => 8 + deep * 18;
  return (
    <div className="gt-tree su-thin" ref={box} role="tree" aria-label="What changed" aria-multiselectable tabIndex={0} onKeyDown={keys}>
      {rows.slice(0, ROWS).map((r) => (r.kind === 'left'
        ? <div key={`- ${r.path}`} className="gt-row left" role="treeitem" aria-level={2} style={{ paddingLeft: pad(1) + 18 }} title={r.path}>{lines(1)}<Icon name={r.path.endsWith('/') ? 'gt.dir' : iconOf(r.path)} size={14} /><span>{lastOf(r.path.replace(/\/$/, ''))}</span><small>{folderOf(r.path.replace(/\/$/, '')).slice(0, -1)}</small></div>
        : r.kind === 'file'
          ? <div key={r.c.path} data-path={r.c.path} className={`gt-row ${r.c.loose ? 'loose' : r.c.kind} ${sel.on.has(r.c.path) || (!sel.on.size && shown === r.c.path) ? 'on' : ''}`} role="treeitem" aria-level={r.deep + 1} aria-selected={sel.on.has(r.c.path)} style={{ paddingLeft: pad(r.deep) + 18 }} title={`${r.c.path}\n${r.c.loose ? 'New: git does not know it yet' : KIND[r.c.kind]}${r.c.was ? `, from ${r.c.was}` : ''}`}
            onClick={(e) => { box.current?.focus({ preventScroll: true }); pick(r.c, e); }} onDoubleClick={() => { const f = scriptOf(r.c); if (f) void openFile(f); }} onContextMenu={menu(r.c)}>
            {lines(r.deep)}<Tick of={[r.c]} now={now} isIn={isIn} label={`Commit ${r.c.path}`} /><Icon name={iconOf(r.c.path)} size={14} /><span>{lastOf(r.c.path)}</span>{!dirs && <small>{folderOf(r.c.path).slice(0, -1)}</small>}
          </div>
          : <div key={r.key} className={`gt-group ${r.kind}`} role="treeitem" aria-level={r.deep + 1} aria-expanded={!isShut(shut, r.key, r.n)} style={{ paddingLeft: pad(r.deep) }} title={r.title} onClick={() => fold(r.key)}>
            {lines(r.deep)}<i className="ch"><Icon name="chevronRight" size={11} /></i>{r.key !== 'left' && <Tick of={r.of} now={now} isIn={isIn} label={`All of ${r.name}`} />}{r.kind === 'dir' && <Icon name="gt.dir" size={14} />}{r.kind === 'repo' && <em />}<b>{r.name}</b><small>{r.n === 1 ? '1 file' : r.n ? `${r.n} files` : 'nothing changed'}</small>{r.note && <strong>{r.note}</strong>}
          </div>))}
      {rows.length > ROWS && <p className="gt-in">And {rows.length - ROWS} more.</p>}
    </div>
  );
}

function Bar({ now }: { now: GitNow }) {
  const { list, picked } = usePart(now), { dirs, repos, ignored } = useLook(), busy = !!useGit((s) => s.busy), file = useScripts((s) => s.file), not = held(picked), here = list.find((c) => c.path === `scripts/${file}`);
  const at = (e: MouseEvent<HTMLElement>): { x: number; y: number } => { const r = e.currentTarget.getBoundingClientRect(); return { x: r.left, y: r.bottom + 4 }; };
  const B = (icon: string, name: string, run: (e: MouseEvent<HTMLElement>) => void, off: string | boolean | undefined = false) => <button type="button" className="fr-ib" title={typeof off === 'string' ? `${name}: ${off.toLowerCase()}` : name} aria-label={name} disabled={busy || !!off} onClick={run}><Icon name={icon} size={15} /></button>;
  const shelf = (): MenuSection[] => [
    { id: 'put', items: [item('put', picked.length ? `Shelve ${many(picked)}…` : 'Shelve…', () => shelve(picked), { icon: 'gt.shelf', disabled: !now.own || !now.born ? 'It works once something is committed, in a project with a repository of its own' : not })] },
    ...(now.shelf?.length ? [{ id: 'back', items: now.shelf.slice(0, 20).map((s) => item(s.id, `Bring back “${s.text}”, ${ago(s.at)}`, () => void act('unshelve', { id: s.id }), { icon: 'sc.get' })) }] : [])];
  const holders = (l: readonly Row[]): Hold[] => l.flatMap((r) => ('in' in r ? [r, ...holders(r.in)] : []));
  const every = (): Hold[] => holders(treeOf(now, useGit.getState().ignored, dirs, repos)), keysOf = (): [string, number][] => every().map((r) => [r.key, r.n]);
  const reveal = (c: GitChange): void => {
    const shut = useLook.getState().shut, over = every().filter((r) => r.of.includes(c) && isShut(shut, r.key, r.n)).map((r) => r.key);
    seeAs({ shut: [...shut.filter((k) => !over.includes(k)), ...over.filter((k) => !shut.includes(k))] }); usePicked.setState({ on: new Set([c.path]), from: c.path, at: c.path });
    setTimeout(() => document.querySelector(`.gt-tree [data-path="${CSS.escape(c.path)}"]`)?.scrollIntoView({ block: 'center' }));
  };
  return (
    <div className="gt-bar" role="toolbar" aria-label="What changed">
      {B('sc.again', 'Look again', () => void (now.remote && now.own ? act('fetch') : look()))}
      {B('gt.back', 'Roll back', () => back(picked), not)}
      {B('gt.diff', 'Show what changed', () => void see(picked[0]), picked.length ? false : 'Pick a file first')}
      {B('gt.shelf', 'Shelve, and what is on the shelf', (e) => menuAt(shelf(), at(e)))}
      {B('gt.eye', 'How it is shown', (e) => menuAt([
        { id: 'by', label: 'Group By', items: [{ id: 'dirs', kind: MENU_ITEM.CHECKBOX, label: 'Directory', shortcut: '⌃P', checked: dirs, run: () => seeAs({ dirs: !dirs }) }, { id: 'repos', kind: MENU_ITEM.CHECKBOX, label: 'Repository', checked: repos, run: () => seeAs({ repos: !repos }) }] },
        { id: 'show', label: 'Show', items: [{ id: 'ignored', kind: MENU_ITEM.CHECKBOX, label: 'Ignored Files', checked: ignored, run: () => seeAs({ ignored: !ignored }) }] }], at(e)))}
      <u />
      {B('gt.here', 'Select opened file', () => { if (here) reveal(here); }, here ? false : 'It did not change')}
      {B('gt.open', 'Expand all', () => seeAs({ shut: keysOf().filter(([k, n]) => startsShut(k, n)).map(([k]) => k) }))}
      {B('gt.shut', 'Collapse all', () => seeAs({ shut: keysOf().filter(([k, n]) => !startsShut(k, n)).map(([k]) => k) }))}
    </div>
  );
}

function Say({ now }: { now: GitNow }) {
  const { ticked } = usePart(now), { text, amend } = useCommit(), busy = useGit((s) => s.busy), high = useLook((s) => s.high), dirty = useScripts((s) => Object.values(s.texts).some((t) => t.text !== t.saved)), box = useRef<HTMLFormElement>(null);
  const last = now.log[0], fixed = !now.own || !now.born ? 'There is no commit of this project alone to put right' : last?.sent && now.up ? 'The last commit was sent already: make a new one' : '', on = amend && !fixed, can = !busy && !!text.trim() && (ticked.length > 0 || on);
  const setAmend = (v: boolean): void => useCommit.setState((s) => (v ? { amend: true, before: s.text, text: s.text.trim() ? s.text : now.last } : { amend: false, text: s.text === now.last ? s.before : s.text }));
  const commit = async (send: boolean): Promise<void> => {
    if (!await act('commit', { text, paths: pathsOf(ticked), ...(on ? { amend: true } : {}) })) return;
    useCommit.setState({ text: '', amend: false, before: '', flip: new Set() }); usePicked.setState({ on: new Set(), from: '', at: '' }); useGit.setState((s) => (s.shown?.path ? { shown: null } : {}));
    if (send) { if (useGit.getState().now?.remote) void act('push'); else askPlace(() => void act('push')); }
  };
  const go = (send = false): void => {
    if (!can) return;
    if (now.who) { void commit(send); return; }
    // (git signs a commit with a name and an address: asked once)
    askName({ title: 'Your name', does: 'Next', note: 'Each commit has the name of who made it', make: (name) => askName({ title: 'Your email', does: 'Commit', note: 'It is written in each commit, beside your name', example: 'you@example.com', issue: (e) => (/^\S+@\S+$/.test(e) ? '' : 'An email address'), make: (email) => void act('who', { name, email }).then((ok) => { if (ok) void commit(send); }) }) });
  };
  const under = (e: MouseEvent<HTMLElement>, l: MenuSection[]): void => { const r = e.currentTarget.getBoundingClientRect(); menuAt(l, { x: r.left, y: r.bottom + 4 }); };
  return (
    <form className="gt-say" ref={box} style={{ height: high }} aria-label="Commit" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <div className="fr-lowrz" role="separator" aria-orientation="horizontal" title="Drag to size" onPointerDown={(e) => { const was = box.current!.offsetHeight, to = feelSize(was, 150, box.current!.parentElement!.offsetHeight - 110); let h = was; drag(e, (_, dy) => { h = to(Math.round(was - dy)); box.current!.style.height = `${h}px`; }, () => seeAs({ high: h })); }} />
      <header>
        <label title={fixed || 'Put the last commit right: what is ticked goes into it, and it has these words'}><input type="checkbox" checked={on} disabled={!!fixed} onChange={(e) => setAmend(e.target.checked)} />Amend</label><small title={last?.text}>{last?.text}</small>
        <button type="button" className="fr-ib" title="Words used before" aria-label="Words used before" disabled={!now.log.length} onClick={(e) => under(e, [{ id: 'was', items: [...new Set(now.log.map((c) => c.text))].slice(0, 20).map((t) => item(t, t, () => useCommit.setState({ text: t }))) }])}><Icon name="gt.log" size={14} /></button>
      </header>
      <textarea value={text} placeholder="Commit Message" aria-label="Commit Message" onChange={(e) => useCommit.setState({ text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }} />
      <footer>
        <button type="submit" className="fr-go" disabled={!can} title={`${ticked.length} ${ticked.length === 1 ? 'file' : 'files'}${dirty ? ', without what is not saved' : ''} (⌘↵)`}>{busy || (on ? 'Amend commit' : 'Commit')}</button>
        <button type="button" className="fr-bt" disabled={!can || !now.own} title={now.remote ? `And to ${now.remote}` : 'And to a place you name'} onClick={() => go(true)}>{on ? 'Amend and push…' : 'Commit and push…'}</button>
        <button type="button" className="fr-ib" title="More" aria-label="More" onClick={(e) => under(e, [{ id: 'more', items: [item('who', 'Your name and email…', () => askName({ title: 'Your name', does: 'Next', note: 'For the commits of this project', make: (name) => askName({ title: 'Your email', does: 'Save', example: 'you@example.com', issue: (x) => (/^\S+@\S+$/.test(x) ? '' : 'An email address'), make: (email) => void act('who', { name, email }) }) })), ...(now.own && !now.remote ? [item('place', 'Add a place to send it…', () => askPlace(), { disabled: now.born ? undefined : 'Commit something first' })] : [])] }])}><Icon name="gt.more" size={15} /></button>
      </footer>
    </form>
  );
}
/** what there is to say where there is no repository to show */
function none(s: ReturnType<typeof useGit.getState>): React.ReactNode {
  const { now, no, busy, bad } = s;
  if (no) return <p className="gt-none">{no}</p>;
  if (!now) return <></>;
  if (!now.git) return <div className="gt-none"><p>There is no git on this computer yet.</p><p>Install it from git-scm.com, then look again.</p><button type="button" className="fr-bt" onClick={() => void look()}>Look again</button></div>;
  if (!now.repo) return <div className="gt-none"><p>Keep the history of this project: every commit is a place to come back to.</p><button type="button" className="fr-go" disabled={!!busy} onClick={() => void act('init')}>Start with git</button>{bad && <p className="gt-bad" role="alert">{bad}</p>}</div>;
  return null;
}
export function GitTab() {
  const s = useGit(), now = s.now;
  useEffect(() => { void look(); }, []);
  const n = none(s); if (n || !now) return n;
  return (
    <div className="gt" onKeyDown={(e) => { if (e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); e.stopPropagation(); seeAs({ dirs: !useLook.getState().dirs }); } }}>
      <Bar now={now} />
      {!now.own && <p className="gt-in">Inside {now.top}: only what is in {now.within} is shown and committed here.</p>}
      <Tree now={now} />
      {s.bad && <p className="gt-bad" role="alert">{s.bad}</p>}
      <Say now={now} />
    </div>
  );
}
/** what was done before */
export function GitLog() {
  const s = useGit(), { now, shown } = s, { parts, at, all } = useParts();
  useEffect(() => { if (!useGit.getState().now) void look(); }, []);
  const n = none(s); if (n || !now) return n;
  if (!now.log.length) return <p className="gt-none">Nothing is committed yet.</p>;
  return <div className="gt-log su-thin">{now.log.map((c) => { const on = shown?.id === c.id; return (
    <Fragment key={c.id}><button type="button" className={`gt-was ${on ? 'on' : ''}`} aria-expanded={on} title={`${c.text}\n${c.by}, ${new Date(c.at * 1000).toLocaleString()}\n${c.id.slice(0, 8)}${c.sent || !now.up ? '' : ', not sent yet'}`} onClick={() => void show({ title: c.text, sub: `${c.by}, ${ago(c.at)}`, id: c.id })}>
      <span>{c.text}</span>{!c.sent && now.up && <i title="Not sent yet" />}<small>{ago(c.at)}</small>
    </button>
    {on && parts.map((f, k) => <button key={f.path} type="button" className={`gt-row gt-of ${f.kind} ${!all && k === Math.min(at, parts.length - 1) ? 'on' : ''}`} title={f.path} onClick={() => { if (all) setCode({ allFiles: false }); useAt.setState({ id: c.id, file: k, end: false }); }}><Icon name={iconOf(f.path)} size={14} /><span>{lastOf(f.path)}</span><small>{folderOf(f.path).replace(/\/$/, '')}</small></button>)}</Fragment>); })}</div>;
}

/** which of a commit's files is shown; `end`: begun at its last change, come to from the file after it */
const useAt = create<{ id: string; file: number; end: boolean }>(() => ({ id: '', file: 0, end: false }));
const useParts = (): { parts: Part[]; at: number; all: boolean } => {
  const s = useGit((g) => g.shown), a = useAt(), all = useCodeSet((c) => c.allFiles), parts = useMemo(() => (s?.id && s.text ? partsOf(s.text) : []), [s?.id, s?.text]);
  return { parts, all, at: a.id === s?.id ? Math.min(a.file, Math.max(0, parts.length - 1)) : 0 };
};

const GitDiff = lazy(() => import('./GitDiff'));
const WAYS: readonly Choice<'unified' | 'split'>[] = [{ id: 'unified', name: 'Unified', icon: 'gt.one', hint: 'One under the other' }, { id: 'split', name: 'Split', icon: 'sc.split', hint: 'Before and after, beside each other' }];
/** the changes of a file or a commit, where the code is */
export function GitShown() {
  const s = useGit((g) => g.shown), diff = useCodeSet((c) => c.diff), { parts, at: file, all } = useParts(), one = all ? undefined : parts[file], many = one ? parts.length : 0;
  const of = useMemo(() => changesOf(one?.text ?? s?.text ?? '', one?.path ?? s?.path), [one, s?.text, s?.path]), [at, setAt] = useState(0), [to, setTo] = useState({ n: 0, k: 0 }), [whole, setWhole] = useState(false), path = one?.path ?? s?.path, id = `${s?.id ?? ''} ${path ?? ''}`;
  useEffect(() => { const n = useAt.getState().end ? Math.max(0, of.changes - 1) : 0; setAt(n); setTo((t) => ({ n, k: t.k + 1 })); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  const f = path?.startsWith('scripts/') ? path.slice(8) : '', turn = (k: number, end = false): void => useAt.setState({ id: s.id ?? '', file: k, end });
  // (past a file's last change is the next file's first)
  const go = (d: number): void => { const n = at + d; if (many && (n < 0 || n >= of.changes)) { turn(file + d, d < 0); return; } const m = Math.min(of.changes - 1, Math.max(0, n)); setAt(m); setTo({ n: m, k: to.k + 1 }); };
  const files = (e: MouseEvent<HTMLElement>): void => { const r = e.currentTarget.getBoundingClientRect(); menuAt([{ id: 'files', label: s.title, items: parts.map((p, k) => item(`f${k}`, p.path, () => turn(k), { kind: MENU_ITEM.CHECKBOX, checked: k === file })) }], { x: r.left, y: r.bottom + 4 }); };
  return (
    <section className="gt-diff" aria-label={`What changed in ${s.title}`}>
      <header>{path && <Icon name={iconOf(path)} size={14} />}<b>{one ? lastOf(one.path) : s.title}</b><small>{one ? [folderOf(one.path).replace(/\/$/, ''), s.title].filter(Boolean).join(' · ') : s.sub}</small>
        {many > 1 && <button type="button" className="gt-files" aria-haspopup="menu" title="Its files" onClick={files}>File {file + 1} of {many}<Icon name="chevronDown" size={12} /></button>}
        {(of.changes > 0 || many > 1) && <><em>{of.changes ? `${at + 1} of ${of.changes}` : ''}</em><button type="button" className="fr-ib" title="The change before" aria-label="The change before" disabled={at <= 0 && !(many && file > 0)} onClick={() => go(-1)}><Icon name="gt.up" size={15} /></button><button type="button" className="fr-ib" title="The next change" aria-label="The next change" disabled={at >= of.changes - 1 && !(many && file < many - 1)} onClick={() => go(1)}><Icon name="gt.down" size={15} /></button></>}
        <button type="button" className={`fr-ib ${whole ? 'on' : ''}`} aria-pressed={whole} title={whole ? 'Put away what did not change' : 'All of the file'} aria-label="All of the file" onClick={() => setWhole(!whole)}><Icon name="gt.all" size={15} /></button>
        <Choices label="How it is shown" value={diff} of={WAYS} pick={(d) => { setTo({ n: at, k: to.k + 1 }); setCode({ diff: d }); }} />
        {FILE.test(f) && useScripts.getState().files.includes(f) && <button type="button" className="fr-bt" onClick={() => { void openFile(f); }}>Open it</button>}
        <button type="button" className="fr-ib" title="Back to the code (Esc)" aria-label="Back to the code" onClick={() => useGit.setState({ shown: null })}><Icon name="x" /></button></header>
      {s.text === null ? null : !of.blocks.length ? <p className="gt-none">Nothing in its text changed.</p> : <Suspense><GitDiff of={of} split={diff === 'split'} to={to} seen={setAt} whole={whole} /></Suspense>}
    </section>
  );
}
