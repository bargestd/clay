// The scripts as files in folders: the Files tab, on the left of the Scripts window (Kobina, 2 Jan 2027). Folders open and shut, and a file or a folder
// is carried from one to another. Ctrl or ⌘ adds to what is picked, Shift picks a range. Names are asked for in a window (../frame/Ask.tsx).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { project } from '../../data/project';
import { FOLDER, folderOf, lastOf } from '../../script/files';
import { actIcon } from '../code/actIcons';
import { iconOf } from '../code/fileIcons';
import { FolderIcon } from '../code/folderIcons';
import { askName } from '../frame/Ask';
import { drawn } from '../frame/drawn';
import { menuAt } from '../ui/dockFloat';
import { askRename, fileMenu, moveTo, tidyPath } from './acts';
import { dropAll, inFolder, moveAll, nameTaken, newFolder } from './folders';
import { useGit } from './history';
import { openFile, useScripts } from './play';
import './files.css';

registerIcon('sc.files', drawn(['M4 8.500V5.500h5l1.500 2H17', 'M4 8.500h16v10.500H4z']));
registerIcon('sc.newfile', drawn(['M12.500 4H6v16h6', 'M12.500 4L17 8.500V11M12.500 4v4.500H17', 'M17 14v6M14 17h6']));
registerIcon('sc.newfolder', drawn(['M12 19H3.500V6.500h6l2 2.500h9v3', 'M17.500 14v6M14.500 17h6']));
registerIcon('sc.foldall', drawn(['M8 4l4 4l4-4M8 20l4-4l4 4M4 12h16']));

const KIND = 'application/x-clay-scripts', KEY = (): string => `clay.scriptfolders.${project().scripts}`;
interface Row { path: string; folder: boolean; deep: number }
/** the folders of a level first, each with what is in it after it where it is open, then its files */
function rows(files: readonly string[], folders: readonly string[], open: ReadonlySet<string>): Row[] {
  const out: Row[] = [], kids = new Map<string, { d: string[]; f: string[] }>(), at = (k: string): { d: string[]; f: string[] } => { let x = kids.get(k); if (!x) kids.set(k, x = { d: [], f: [] }); return x; };
  for (const d of folders) at(folderOf(d)).d.push(d);
  for (const f of files) at(folderOf(f)).f.push(f);
  const go = (k: string, deep: number): void => { const x = kids.get(k); if (!x) return; for (const d of x.d.sort()) { out.push({ path: d, folder: true, deep }); if (open.has(d)) go(`${d}/`, deep + 1); } for (const f of x.f.sort()) out.push({ path: f, folder: false, deep }); };
  go('', 0);
  return out;
}
const kept = (): string[] => { try { const l = JSON.parse(localStorage.getItem(KEY()) ?? '[]') as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };

/** which folders are open, for the tree and the buttons in its head */
export function useFolds(): { open: ReadonlySet<string>; put(l: Iterable<string>): void } {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(kept()));
  return { open, put: (l) => { const s = new Set(l); setOpen(s); try { localStorage.setItem(KEY(), JSON.stringify([...s])); } catch { /* private mode */ } } };
}
export function askFolder(within = '', then?: (d: string) => void): void {
  askName({ title: 'New folder', does: 'Create', start: within, tidy: tidyPath, example: 'enemies', issue: (d) => (d === within ? 'It needs a name' : !FOLDER.test(d) ? 'Small letters, figures and dashes, and no more than seven in each other' : nameTaken(d) ? 'There is one of that name' : ''), make: (d) => void newFolder(d).then(() => then?.(d)) });
}

export function FilesTab({ writes, folds, make }: { writes: boolean; folds: ReturnType<typeof useFolds>; /** a new script, in this folder ('' or with a stroke at its end) */ make(within: string): void }) {
  const s = useScripts(), marks = useGit((g) => g.marks), { open, put } = folds, list = useMemo(() => rows(s.files, s.folders, open), [s.files, s.folders, open]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [at, setAt] = useState(''), [over, setOver] = useState<string | null>(null), box = useRef<HTMLDivElement>(null);
  const turn = (d: string, to = !open.has(d)): void => { const n = new Set(open); if (to) n.add(d); else n.delete(d); put(n); };
  // the one in hand is seen: its folders are open
  useEffect(() => { const l: string[] = []; for (let d = folderOf(s.file).slice(0, -1); d; d = folderOf(d).slice(0, -1)) l.push(d); if (l.some((d) => !open.has(d))) put([...open, ...l]); setPicked(new Set(s.file ? [s.file] : [])); setAt(s.file); /* (only as another comes into hand) */ }, [s.file]);
  const no = writes ? undefined : 'Admins and owners write scripts', reach = (p: string): string => (s.folders.includes(p) ? `${p}/` : folderOf(p));
  const pick = (r: Row, e: MouseEvent | KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey) { const n = new Set(picked); if (!n.delete(r.path)) n.add(r.path); setPicked(n); setAt(r.path); return; }
    if (e.shiftKey && at) { const i = list.findIndex((x) => x.path === at), j = list.findIndex((x) => x.path === r.path); if (i >= 0) { setPicked(new Set(list.slice(Math.min(i, j), Math.max(i, j) + 1).map((x) => x.path))); return; } }
    setPicked(new Set([r.path])); setAt(r.path);
    if (r.folder) turn(r.path); else void openFile(r.path);
  };
  /** without those that go with a folder that is picked too */
  const whole = (l: Iterable<string>): string[] => { const a = [...l]; return a.filter((p) => !a.some((d) => p.startsWith(`${d}/`))); };
  const act = (id: string, label: string, run: () => void, more: Partial<MenuItem> = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, ...more } as MenuItem);
  const fresh = (d: string): MenuSection => ({ id: 'new', items: [act('new', 'New script…', () => make(d), { icon: 'sc.newfile', disabled: no }), act('dir', 'New folder…', () => askFolder(d, (x) => put([...open, x])), { icon: 'sc.newfolder', disabled: no })] });
  const gone = (l: string[], label: string): MenuItem => (no ? act('drop', 'Delete', () => {}, { icon: actIcon('delete'), disabled: no }) : { id: 'drop', kind: MENU_ITEM.SUBMENU, label: 'Delete', icon: actIcon('delete'), items: [act('sure', label, () => void dropAll(l), { destructive: true })] });
  const count = (l: readonly string[]): number => new Set(l.flatMap((p) => (s.folders.includes(p) ? inFolder(p) : [p]))).size, said = (n: number): string => `${n} ${n === 1 ? 'script' : 'scripts'}`;
  const rename = (d: string): void => askName({ title: `Rename ${lastOf(d)}`, start: d, tidy: tidyPath, note: 'What is in it goes with it', issue: (x) => (x.startsWith(`${d}/`) ? 'A folder cannot go into itself' : !FOLDER.test(x) ? 'Small letters, figures and dashes' : nameTaken(x, d) ? 'There is one of that name' : ''), make: (x) => void moveAll([[d, x]]).then(() => put([...open].map((o) => (o === d || o.startsWith(`${d}/`) ? x + o.slice(d.length) : o)))) });
  const menu = (r: Row | null, e: MouseEvent): void => {
    e.preventDefault(); e.stopPropagation();
    const p = { x: e.clientX, y: e.clientY };
    if (!r) { menuAt([fresh('')], p); return; }
    const many = whole(picked.has(r.path) ? picked : [r.path]);
    if (!picked.has(r.path)) { setPicked(new Set([r.path])); setAt(r.path); }
    if (many.length > 1) { menuAt([{ id: 'many', items: [moveTo(many, no), gone(many, `Delete ${said(count(many))} for good`)] }], p); return; }
    if (!r.folder) { menuAt([...fileMenu(r.path, writes), fresh(folderOf(r.path))], p); return; }
    menuAt([fresh(`${r.path}/`), { id: 'dir', items: [act('rename', 'Rename…', () => rename(r.path), { icon: actIcon('rename'), disabled: no }), moveTo([r.path], no), gone([r.path], inFolder(r.path).length ? `Delete ${lastOf(r.path)} and ${said(inFolder(r.path).length)} for good` : `Delete ${lastOf(r.path)}`)] }], p);
  };
  const keys = (e: KeyboardEvent): void => {
    const i = list.findIndex((r) => r.path === at), r = list[i], to = (n: number): void => { const x = list[Math.min(list.length - 1, Math.max(0, n))]; if (!x) return; setAt(x.path); setPicked(e.shiftKey ? new Set([...picked, x.path]) : new Set([x.path])); setTimeout(() => box.current?.querySelector('.fd-row.at')?.scrollIntoView({ block: 'nearest' }), 20); };
    const k = e.key;
    if (k === 'ArrowDown') to(i + 1); else if (k === 'ArrowUp') to(i - 1); else if (k === 'Home') to(0); else if (k === 'End') to(list.length - 1); else if (!r) return;
    else if (k === 'ArrowRight') { if (r.folder && !open.has(r.path)) turn(r.path, true); else if (r.folder) to(i + 1); } else if (k === 'ArrowLeft') { if (r.folder && open.has(r.path)) turn(r.path, false); else { const d = list.findIndex((x) => x.path === folderOf(r.path).slice(0, -1)); if (d >= 0) to(d); } } else if (k === 'Enter' || k === ' ') { if (r.folder) turn(r.path); else void openFile(r.path); } else if (k === 'F2' && !no) { if (r.folder) rename(r.path); else askRename(r.path); } else return;
    e.preventDefault(); e.stopPropagation();
  };
  // carried: onto a folder, or a file (the folder that is in), or beside them all (out of every folder)
  const takes = (d: string): boolean => !!carried.length && carried.some((p) => folderOf(p) !== d) && !carried.some((p) => d === `${p}/` || d.startsWith(`${p}/`));
  const drag = (d: string) => ({
    onDragOver: (e: React.DragEvent) => { if (!e.dataTransfer.types.includes(KIND)) return; e.stopPropagation(); const ok = takes(d); if (ok) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } if (over !== (ok ? d : null)) setOver(ok ? d : null); },
    onDrop: (e: React.DragEvent) => { if (!e.dataTransfer.types.includes(KIND)) return; e.preventDefault(); e.stopPropagation(); setOver(null); if (!takes(d)) return; const l = carried.filter((p) => folderOf(p) !== d).map((p) => [p, d + lastOf(p)] as const); void moveAll(l); if (d) put([...open, d.slice(0, -1)]); },
  });
  return (
    <div className="fd su-thin" ref={box} onContextMenu={(e) => menu(null, e)} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }} {...drag('')}>
      <div className={`fd-tree ${over === '' ? 'over' : ''}`} role="tree" aria-label="Scripts" aria-multiselectable="true" tabIndex={0} onKeyDown={keys}>
        {list.map((r) => {
          const t = s.texts[r.path], bad = (r.folder ? !open.has(r.path) && s.bad.some((b) => !b.soft && b.file.startsWith(`${r.path}/`)) : s.bad.some((b) => b.file === r.path && !b.soft)), dirty = !!t && t.text !== t.saved, mark = marks[r.path] ?? '';
          return (
            <div key={r.path} role="treeitem" aria-level={r.deep + 1} aria-selected={picked.has(r.path)} aria-expanded={r.folder ? open.has(r.path) : undefined} title={mark ? `${r.path}: ${mark}` : r.path} draggable={writes}
              className={`fd-row ${picked.has(r.path) ? 'on' : ''} ${r.path === at ? 'at' : ''} ${mark} ${over && reach(r.path) === over ? 'over' : ''}`} style={{ paddingLeft: 8 + r.deep * 14 }}
              onClick={(e) => pick(r, e)} onContextMenu={(e) => menu(r, e)} {...drag(reach(r.path))}
              onDragStart={(e) => { carried = whole(picked.has(r.path) ? picked : [r.path]); e.dataTransfer.setData(KIND, carried.join('\n')); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { carried = []; setOver(null); }}>
              {r.folder ? <Icon name="chevronRight" size={12} className="fd-ch" /> : <i className="fd-ch" />}
              {r.folder ? <FolderIcon name={lastOf(r.path)} open={open.has(r.path)} /> : <Icon name={iconOf(r.path)} size={14} />}
              <span>{lastOf(r.path)}</span>
              {bad && <i className="en-bad" title={r.folder ? 'A script in it has issues' : 'It has issues'} />}
              {s.building === r.path ? <small>building</small> : dirty && <small className="fd-dot" title="Not saved" />}
            </div>
          );
        })}
      </div>
      {!list.length && s.read && <p className="fd-none">No scripts yet.{writes && <button type="button" className="fr-bt" onClick={() => make('')}>New script</button>}</p>}
    </div>
  );
}
let carried: string[] = [];
/** in the tab's head */
export function FilesActs({ writes, folds, make }: Parameters<typeof FilesTab>[0]) {
  const any = useScripts((s) => s.folders.length > 0);
  return <>
    {writes && <><button type="button" className="fr-ib" aria-label="A new script" title="New script" onClick={() => make('')}><Icon name="sc.newfile" size={15} /></button>
      <button type="button" className="fr-ib" aria-label="A new folder" title="New folder" onClick={() => askFolder('', (d) => folds.put([...folds.open, d]))}><Icon name="sc.newfolder" size={15} /></button></>}
    {any && <button type="button" className="fr-ib" aria-label="Shut every folder" title="Shut every folder" onClick={() => folds.put([])}><Icon name="sc.foldall" size={15} /></button>}
  </>;
}
