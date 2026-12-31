// Project (docs/research/studio, D8): the files this project owns, whether anything uses them or not, and what of the library stands in
// it. A click picks one; Place, a double-click or a drag into the view places it; what else can be done with it is in the foot.
import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react';
import { useEditor } from '@sculptor/state/store';
import { assetStore, type AssetDef } from '@sculptor/modules/assets/assetRegistry';
import { formatBytes } from '@sculptor/modules/assets/assetPath';
import { Icon } from '@sculptor/ui/icons';
import type { AssetFile } from '../../data/worldEdits';
import { Pic } from '../frame/Pic';
import { takeFile, useAccepts } from '../plugins/parts';
import { armTool } from '../toolAvailability';
import { useTools } from '../tools';
import { allowSources } from './drive';
import { bringIn, findAgain, look, projectFiles, remove, rename, setLink, update, useProject, uses, type State } from './files';
import './icons';

interface Row { id: string; name: string; used: number; file?: AssetFile; def?: AssetDef }
/** what is said of a file beside its name: only what wants doing something about */
const said = (f: AssetFile | undefined, s: State | undefined): string =>
  s === 'newer' ? 'Newer version' : f?.link ? ({ missing: 'Missing', away: 'Not on this computer', ask: 'Waiting', same: '' } as Record<string, string>)[s ?? 'same'] ?? '' : '';
const say = (t: string): void => useEditor.getState().setStatus(t);

export function ProjectPane() {
  const { n, state, busy } = useProject(), defs = useSyncExternalStore(assetStore.subscribe, assetStore.list, assetStore.list), world = useDeferredValue(useEditor((s) => s.entities));
  const [at, setAt] = useState(''), [naming, setNaming] = useState<string | null>(null), pickFile = useRef<HTMLInputElement>(null);
  useEffect(() => { void look(); }, []);
  const { own, used } = useMemo(() => {
    const count = uses(), files = projectFiles(), ids = new Set(files.map((f) => f.id)), by = new Map(defs.map((d) => [d.id, d])), name = (a: Row, b: Row) => a.name.localeCompare(b.name);
    return {
      own: [...files.map((f): Row => ({ id: f.id, name: f.name, used: count.get(f.id) ?? 0, file: f, def: by.get(f.id) })),
        ...defs.filter((d) => d.ephemeral && !ids.has(d.id)).map((d): Row => ({ id: d.id, name: d.name, used: count.get(d.id) ?? 0, def: d }))].sort(name),
      used: [...count].flatMap(([id, c]): Row[] => { const d = by.get(id); return d && !ids.has(id) && !d.ephemeral ? [{ id, name: d.name, used: c, def: d }] : []; }).sort(name),
    };
    // (n: the project's list itself changed)
  }, [defs, world, n]);
  const row = own.find((r) => r.id === at) ?? used.find((r) => r.id === at), f = row?.file, st = row && state[row.id];
  const place = (id: string) => { useTools.getState().set({ assetId: id }); armTool('place.asset', 'Place Asset'); };
  const where = (id: string) => { const s = useEditor.getState(); s.select(Object.values(s.entities).filter((e) => (e.data.model || e.data.assetId) === id).map((e) => e.id)); };
  const named = (to: string | null) => { if (row && to) rename(row.id, to); setNaming(null); };
  const accepts = useAccepts();
  const bring = async (l: FileList | null) => { for (const x of Array.from(l ?? [])) try { if (!(await takeFile(x))) setAt(await bringIn(x)); } catch (e) { say(`${x.name} not imported: ${(e as Error).message}`); } };
  const links = own.filter((r) => r.file?.link), waits = own.some((r) => state[r.id] === 'ask');
  const act = (icon: string, label: string, title: string, run: () => void, off = false) => <button type="button" className="fr-ib" aria-label={label} title={title} disabled={off || !!busy} onClick={run}><Icon name={icon} size={14} /></button>;
  const line = (r: Row): ReactNode => {
    const bad = said(r.file, state[r.id]), on = r.id === at;
    if (on && naming !== null) return <div key={r.id} className="pj-m pj-r on"><span className="pj-p"><Pic id={`asset:${r.id}`} icon="place.asset" /></span>
      <input autoFocus className="pj-i" aria-label="Its name" value={naming} onChange={(e) => setNaming(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => named(naming)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') named(naming); if (e.key === 'Escape') named(null); }} /></div>;
    return <button key={r.id} type="button" role="option" aria-selected={on} data-project={r.id} className={`pj-m pj-r ${on ? 'on' : ''}`} title={`${r.name}: double-click to place it, or drag it into the view`} draggable
      onDragStart={(e: DragEvent) => { e.dataTransfer.setData('text/plain', `asset:${r.id}`); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={(e) => { if (e.detail === 0 && on) place(r.id); else setAt(r.id); }} onDoubleClick={() => place(r.id)} onKeyDown={(e) => { if (e.key === 'F2' && r.file) { e.preventDefault(); setAt(r.id); setNaming(r.name); } }}>
      <span className="pj-p" key={r.file?.v}><Pic id={`asset:${r.id}`} icon="place.asset" /></span><span>{r.name}</span>
      {bad ? <small className="bad">{bad}</small> : <small>{r.used ? `${r.used}×` : ''}</small>}{r.file?.link && <Icon name="pj.link" size={12} />}</button>;
  };
  return (
    <div className="pj">
      {waits && <p className="pj-n pj-top">The browser asks again before it reads your drive on a new day.<button type="button" className="fr-bt" onClick={() => void allowSources().then(look)}>Allow it</button></p>}
      <div className="pj-l su-thin" role="listbox" aria-label="The project's files">
        <h3>Files<button type="button" className="fr-ib" aria-label="Import a file" title="Import a .glb or .gltf" onClick={() => pickFile.current?.click()}><Icon name="plus" size={13} /></button></h3>
        <input ref={pickFile} type="file" accept={accepts} multiple hidden onChange={(e) => { void bring(e.target.files); e.target.value = ''; }} />
        {own.map(line)}
        {!own.length && <p className="pj-n">No files of its own yet. Take some from Drive.</p>}
        {used.length > 0 && <h3>From the library</h3>}
        {used.map(line)}
      </div>
      <footer className="pj-f">
        {!row ? <><p>{own.length} files, {used.length} from the library</p>{links.length > 0 && <button type="button" className="fr-bt" title="A copy of its own of each, as a build needs" onClick={() => void setLink(links.map((r) => r.id), false)}>Embed all links</button>}</> : (
          <>
            <div className="pj-said">
            <p title={f?.from && `${f.from.drive ? `${f.from.drive}/` : ''}${f.from.path}`}>{[
              row.def?.sizeBytes && formatBytes(row.def.sizeBytes), f?.link ? 'follows its file' : f ? 'embedded' : row.def?.ephemeral ? 'this session only' : row.def?.category, row.used ? `used ${row.used}×` : 'not used'].filter(Boolean).join(', ')}</p>
            {f?.from && st === 'newer' && <button type="button" className="fr-bt" disabled={!!busy} onClick={() => void update(row.id)}>Update</button>}
            {f?.link && (st === 'missing' || st === 'away') && <button type="button" className="fr-bt" onClick={() => void findAgain(row.id)}>Find it…</button>}
            </div>
            {row.used > 0 && act('fr.frame', 'Select what uses it', 'Select what uses it', () => where(row.id))}
            {f && act('pj.name', 'Rename', 'Rename (F2). What is placed of it stands', () => setNaming(row.name))}
            {f?.from && act(f.link ? 'pj.embed' : 'pj.link', f.link ? 'Embed' : 'Link', f.link ? 'Embed: a copy of its own, which changes only when you say' : 'Link: follow the file on the drive', () => void setLink([row.id], !f.link))}
            {f && act('delete', 'Take out of the project', row.used ? `Used ${row.used}×: delete those first` : 'Take out of the project. The file on the drive stays', () => { void remove(row.id); setAt(''); }, row.used > 0)}
            <button type="button" className="fr-pri" title={`Place ${row.name}: then click the ground`} onClick={() => place(row.id)}>Place</button>
          </>
        )}
      </footer>
    </div>
  );
}
