// What the engine's windows (Tables, Panels, Errors) share: their list's rows, a name typed for a new one, their undo,
// redo and Save in the top bar, their keys.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { SaveButton } from '../frame/DocShell';
import { frameTakes } from '../frame/docs';
import { tipAttrs } from '../ui/ToolTip';
import { dirtyOf, type Files } from './files';
import './engine.css';

export function Rows({ items, on, pick, menu }: { items: { id: string; name: string; sub?: string; bad?: boolean; icon?: string }[]; on: string; pick(id: string): void; /** a right click on one, or (none) beside them */ menu?(id: string | null, at: { x: number; y: number }): void }) {
  return (
    <div className="gx-list">
      {items.map((x) => <button type="button" key={x.id} className={`gx-graph ${x.icon ? 'pic' : ''} ${x.id === on ? 'on' : ''}`} aria-current={x.id === on} onClick={() => pick(x.id)} onContextMenu={menu && ((e) => { e.preventDefault(); e.stopPropagation(); menu(x.id, { x: e.clientX, y: e.clientY }); })}>{x.icon && <Icon name={x.icon} size={14} />}<span>{x.name}{x.bad && <i className="en-bad" title="It has issues" />}</span><small>{x.sub}</small></button>)}
    </div>
  );
}
/** a new one's id, typed: what is wrong with it is said as it is typed. `meant`: what it is called if nothing is typed; `children`: what else
 *  is chosen for it, drawn for the name as it stands */
export function NameNew({ issue, example, note = 'Its name, as graphs and code call it', meant = '', start = '', does = 'Create', make, close, children }: { issue(id: string): string; example: string; note?: string; meant?: string; /** what stands there to begin with, and what the button says */ start?: string; does?: string; make(id: string): void; close(): void; children?(id: string): ReactNode }) {
  const [v, setV] = useState(start), id = v.trim() || meant, bad = id ? issue(id) : '';
  return (
    <form className="gx-newrow" onSubmit={(e) => { e.preventDefault(); if (id && !bad) { make(id); close(); } }}>
      <input className="gx-find" autoFocus value={v} placeholder={example} aria-label="Its name" spellCheck={false} onChange={(e) => setV(e.target.value.toLowerCase())}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }} />
      <small className={`gx-newnote ${bad ? 'bad' : ''}`}>{bad || note}</small>
      {children?.(id)}
      <div className="gx-newacts"><button type="button" className="gx-chip" onClick={close}>Cancel</button><button type="submit" className="gx-chip on" disabled={!id || !!bad}>{does}</button></div>
    </form>
  );
}
/** pressed twice */
export function Sure({ label, ask = 'Press again to delete', run, children }: { label: string; ask?: string; run(): void; children?: ReactNode }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  return <button type="button" className="en-btn danger" onClick={() => { if (sure) { setSure(false); run(); } else setSure(true); }}>{children}{sure ? ask : label}</button>;
}
export function FileBar<T>({ files, hint }: { files: Files<T>; hint: string }) {
  const s = files.use();
  return (
    <>
      <button type="button" className="fr-ib" aria-disabled={!s.past.length} onClick={files.undo} {...tipAttrs({ name: 'Undo', key: '⌘Z' })}><Icon name="undo" /></button>
      <button type="button" className="fr-ib" aria-disabled={!s.future.length} onClick={files.redo} {...tipAttrs({ name: 'Redo', key: '⇧⌘Z' })}><Icon name="redo" /></button>
      <SaveButton dirty={dirtyOf(s)} busy={s.busy} onSave={() => void files.save()} keys="⌘S" hint={hint} />
    </>
  );
}
export const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
/** a document's keys while it is in front: Save, undo and redo, then its own; none goes on to the city */
export function useDocKeys<T>(front: boolean, files: Files<T> | null, close: () => void, own?: (e: KeyboardEvent, key: string, mod: boolean) => boolean): void {
  const now = useRef<(e: KeyboardEvent) => void>(() => {});
  now.current = (e) => {
    if (frameTakes(e)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopPropagation(); };
    if (mod && k === 's' && files) { done(); if (dirtyOf(files.use.getState())) void files.save(); return; }
    if (typing(e.target)) return;
    if (mod && k === 'z' && files) { done(); if (e.shiftKey) files.redo(); else files.undo(); return; }
    if (own?.(e, k, mod)) { done(); return; }
    if (e.key === 'Escape') { done(); close(); return; }
    if (!mod) e.stopPropagation();
  };
  useEffect(() => { if (!front) return; const f = (e: KeyboardEvent) => now.current(e); addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true); }, [front]);
}
