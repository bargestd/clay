// Drive (docs/research/studio, D8): folders on this computer, to look through and take models from. Nothing here is part of the project
// until it is imported. A click picks, Ctrl or ⌘ adds, Shift picks a range; a double-click imports; a row also drags into the view.
import { useEffect, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { formatBytes } from '@sculptor/modules/assets/assetPath';
import { Icon } from '@sculptor/ui/icons';
import { allowed, canOpen, closeFolder, goTo, list, openFolder, readDrives, useDrives, type Entry } from './drive';
import { bringIn, projectFiles, useProject } from './files';
import './icons';

const isModel = (n: string): boolean => /\.(glb|gltf)$/i.test(n);
/** the most rows drawn: past them, the search finds the rest */
const MOST = 400;
const say = (t: string): void => useEditor.getState().setStatus(t);

interface Taking { drive: { id: string; name: string }; at: string; files: FileSystemFileHandle[] }
/** these files into the project; the ids of those that came */
async function take(t: Taking, link: boolean): Promise<string[]> {
  const ids: string[] = [], bad: string[] = [];
  for (const h of t.files) {
    try { ids.push(await bringIn(await h.getFile(), { link, from: { drive: t.drive.name, path: t.at + h.name, source: { file: h, drive: t.drive.id } } })); }
    catch (e) { bad.push(`${h.name} not imported: ${(e as Error).message}`); }
  }
  say([ids.length && `${ids.length === 1 ? t.files.find((h) => !bad.some((b) => b.startsWith(h.name)))!.name : `${ids.length} models`} ${link ? 'linked' : 'imported'}: in Project`, ...bad].filter(Boolean).join('. '));
  return ids;
}
let dragged: Taking | null = null;
/** what was dragged from here into the view, brought in (embedded, as Import does) */
export const takeDragged = async (): Promise<string[]> => { const t = dragged; dragged = null; return t ? take(t, false) : []; };

export function DrivePane() {
  const { all, at, path } = useDrives(), drive = all?.find((d) => d.id === at), dir = path.at(-1) ?? drive?.dir;
  const [rows, setRows] = useState<Entry[] | null>(null), [why, setWhy] = useState(''), [q, setQ] = useState(''), [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [from, setFrom] = useState('');
  const [one, setOne] = useState<File | null>(null), [busy, setBusy] = useState(false), [again, setAgain] = useState(0);
  useProject((s) => s.n);
  useEffect(() => { void readDrives(); }, []);
  useEffect(() => {
    let gone = false;
    setRows(null); setWhy(''); setPicked(new Set()); setQ('');
    if (dir) void allowed(dir).then((ok) => (ok ? list(dir) : null)).then((l) => { if (!gone) { setRows(l); setWhy(l ? '' : 'ask'); } }, () => { if (!gone) setWhy('gone'); });
    return () => { gone = true; };
  }, [dir, again]);
  const only = picked.size === 1 ? rows?.find((r) => picked.has(r.name))?.file : undefined;
  useEffect(() => { let gone = false; setOne(null); if (only) void only.getFile().then((f) => { if (!gone) setOne(f); }, () => {}); return () => { gone = true; }; }, [only]);

  const open = () => void openFolder().catch((e: unknown) => say(`That folder could not be opened: ${(e as Error).message}`));
  if (!canOpen) return <div className="pj"><p className="pj-n">This browser cannot open a folder. Chrome and Edge can. A single file still comes in with Import, in Project.</p></div>;
  if (!drive || !dir) return (
    <div className="pj">
      <div className="pj-l">
        {(all ?? []).map((d) => (
          <div key={d.id} className="pj-r"><button type="button" className="pj-m" onClick={() => goTo(d.id)}><Icon name="pj.drive" size={14} /><span>{d.name}</span></button>
            <button type="button" className="fr-ib" title="Off this list. Nothing on the drive is touched" aria-label={`Take ${d.name} off the list`} onClick={() => void closeFolder(d.id)}><Icon name="x" size={12} /></button></div>
        ))}
        {all && !all.length && <p className="pj-n">Open a folder on this computer or on a drive to take models from it. Nothing in it is part of the project until you import it.</p>}
      </div>
      <footer className="pj-f"><button type="button" className="fr-bt" onClick={open}><Icon name="fr.open" size={13} />Open a folder…</button></footer>
    </div>
  );

  const place = path.map((p) => `${p.name}/`).join(''), words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (rows ?? []).filter((r) => { const n = r.name.toLowerCase(); return words.every((w) => n.includes(w)); }), shown = found.slice(0, MOST), models = shown.filter((r) => r.file && isModel(r.name));
  const have = new Map(projectFiles().filter((f) => f.from?.drive === drive.name).map((f) => [f.from!.path, f]));
  const taking = (names: ReadonlySet<string>): Taking => ({ drive, at: place, files: models.filter((r) => names.has(r.name)).map((r) => r.file!) });
  const bring = async (names: ReadonlySet<string>, link: boolean) => { if (busy) return; setBusy(true); try { await take(taking(names), link); } finally { setBusy(false); } };
  const pick = (e: MouseEvent | KeyboardEvent, name: string) => {
    if (e.shiftKey && from) {
      const a = models.findIndex((r) => r.name === from), b = models.findIndex((r) => r.name === name);
      if (a >= 0) { setPicked(new Set(models.slice(Math.min(a, b), Math.max(a, b) + 1).map((r) => r.name))); return; }
    }
    if (e.ctrlKey || e.metaKey) { const s = new Set(picked); if (!s.delete(name)) s.add(name); setPicked(s); } else setPicked(new Set([name]));
    setFrom(name);
  };
  const drag = (e: DragEvent, name: string) => {
    dragged = taking(picked.has(name) ? picked : new Set([name]));
    e.dataTransfer.setData('text/plain', 'drive:'); e.dataTransfer.effectAllowed = 'copy';
  };
  const n = models.filter((r) => picked.has(r.name)).length;
  return (
    <div className="pj">
      <header className="pj-h">
        <button type="button" className="fr-ib" aria-label="Back" title={path.length ? `Back to ${path.at(-2)?.name ?? drive.name}` : 'Back to the folders opened'} onClick={() => (path.length ? goTo(drive.id, path.slice(0, -1)) : goTo(null))}><Icon name="chevronLeft" size={14} /></button>
        <b title={`${drive.name}/${place}`}>{dir.name}</b>
        <button type="button" className="fr-ib" aria-label="Look again" title="Look again" onClick={() => setAgain((v) => v + 1)}><Icon name="pj.again" size={13} /></button>
      </header>
      {rows && <label className="fr-find pj-q"><input value={q} placeholder={`Search ${rows.length} here`} aria-label="Search this folder" onChange={(e) => setQ(e.target.value)} />{q && <button type="button" className="fr-ib" aria-label="Clear the search" onClick={() => setQ('')}><Icon name="x" size={12} /></button>}</label>}
      <div className="pj-l su-thin" role="listbox" aria-multiselectable aria-label={dir.name}>
        {why === 'ask' && <p className="pj-n">The browser asks again before a folder is read on a new day.<button type="button" className="fr-bt" onClick={() => void allowed(drive.dir, true).then((ok) => { if (ok) setAgain((v) => v + 1); })}>Allow it</button></p>}
        {why === 'gone' && <p className="pj-n">This folder is not there now. Is its drive plugged in?<button type="button" className="fr-bt" onClick={() => setAgain((v) => v + 1)}>Look again</button></p>}
        {rows && !found.length && <p className="pj-n">{q ? 'Nothing by that name.' : 'Nothing in this folder.'}</p>}
        {shown.map((r) => {
          if (r.dir) return <button key={`${r.name}/`} type="button" className="pj-m pj-r" onClick={() => goTo(drive.id, [...path, r.dir!])}><Icon name="pj.folder" size={14} /><span>{r.name}</span><Icon name="chevronRight" size={12} /></button>;
          const f = have.get(place + r.name), on = picked.has(r.name);
          if (!isModel(r.name)) return <div key={r.name} className="pj-m pj-r off" title="Only .glb and .gltf models can be imported so far"><Icon name="pj.file" size={14} /><span>{r.name}</span></div>;
          return <button key={r.name} type="button" role="option" aria-selected={on} className={`pj-m pj-r ${on ? 'on' : ''}`} title={`${r.name}: double-click to import it, or drag it into the view`} draggable onDragStart={(e) => drag(e, r.name)}
            onClick={(e) => { if (e.detail === 0 && on) void bring(picked, false); else pick(e, r.name); }} onDoubleClick={() => void bring(new Set([r.name]), false)}>
            <Icon name="pj.model" size={14} /><span>{r.name}</span>{f && <small>{f.link ? 'linked' : 'in Project'}</small>}</button>;
        })}
        {found.length > MOST && <p className="pj-n">{found.length - MOST} more: search for them.</p>}
      </div>
      <footer className="pj-f">
        <p>{busy ? 'Bringing it in…' : n > 1 ? `${n} models picked` : one ? `${formatBytes(one.size)}, changed ${new Date(one.lastModified).toLocaleDateString()}` : n ? [...picked][0] : 'Pick a model'}</p>
        <button type="button" className="fr-bt" disabled={!n || busy} title="Use it where it is: it reloads when the file changes, and the last good copy is kept" onClick={() => void bring(picked, true)}><Icon name="pj.link" size={13} />Link</button>
        <button type="button" className="fr-pri" disabled={!n || busy} title="A copy of its own in the project" onClick={() => void bring(picked, false)}>Import</button>
      </footer>
    </div>
  );
}
