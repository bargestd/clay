// Work not saved yet (docs/ENGINE-GAPS.md): a moment after each edit, what this page has changed goes into the browser's own
// store (src/data/kept.ts), so a crash, a closed tab or a dead battery loses a few seconds and not a morning. A page that
// loads itself again (the dev server does, whenever code changes) brings it back by itself; what another page left is offered
// when the editor opens. Closing with something unsaved asks first. And the window that asks when a Save finds somebody else
// has changed the same things (src/data/editFile.ts). Nothing here runs in play, nor while nothing is unsaved.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { sayChange, type Change } from '../data/changes';
import { bringBackNext, forget, keep, keepNow, keepOnly, leftBehind, ready, type Kept } from '../data/kept';
import { accraModules } from './accra';
import { useDocs } from './frame/docs';
import { host } from './host';
import { saveLayout } from './layout';

/** how long after an edit it is kept, and the longest it waits while the edits go on (ms) */
const QUIET = 1500, LONGEST = 8000;

interface Asking { clash: Change[]; done: (keep: Change[] | null) => void }
const useAsk = create<{ clash: Asking | null; left: Kept[]; drop: boolean }>(() => ({ clash: null, left: [], drop: false }));

/** both changed the same things: which of ours go in */
export const askClash = (clash: Change[]): Promise<Change[] | null> => new Promise((done) => useAsk.setState({ clash: { clash, done } }));

const on = (): boolean => host().worldEdits.file.ready && host().cityEdits.file.ready;
/** every module's rows into the edits, as Save puts them */
const write = (): void => { for (const m of accraModules()) m.save?.(); saveLayout(useEditor.getState().entities); };
const files = (): Kept['files'] => {
  const h = host();
  write();
  return { world: h.worldEdits.file.changes(h.worldEdits.data), 'city-edits': h.cityEdits.file.changes(h.cityEdits.data) };
};

let timer = 0, since = 0, held = false, leaving = false;
function keepSoon(): void {
  if (!since) since = performance.now();
  clearTimeout(timer);
  timer = window.setTimeout(() => requestIdleCallback(keepIt, { timeout: 2000 }), Math.max(0, Math.min(QUIET, since + LONGEST - performance.now())));
}
function keepIt(): void {
  // (not in the middle of a drag: it would catch)
  if (held) { timer = window.setTimeout(keepIt, 300); return; }
  timer = since = 0;
  if (!useEditor.getState().dirty) return;
  void keep(files()).catch((e) => console.warn('unsaved work not kept', e));
}
/** a Save went through: what is left to keep is what was edited while it went */
export function savedAll(): void {
  clearTimeout(timer);
  timer = since = 0;
  if (useEditor.getState().dirty) keepSoon(); else void forget().catch(() => {});
}

export const askDrop = (): void => useAsk.setState({ drop: true });

/** (from boot, once) */
export function startUnsaved(): void {
  if (!on()) return;
  const back = host().worldEdits.file.back + host().cityEdits.file.back;
  if (back) {
    useEditor.setState((s) => ({ dirty: s.dirty + 1 }));
    useEditor.getState().setStatus(`Your unsaved work is back: ${back} change${back === 1 ? '' : 's'}. Save keeps ${back === 1 ? 'it' : 'them'}`);
  }
  let opened = false;
  const open = (): void => {
    opened = true;
    void ready().catch(() => {});
    // (what the editor's rows write otherwise than the file has it, with nothing edited yet, is nobody's work)
    if (!back) setTimeout(() => requestIdleCallback(() => {
      if (useEditor.getState().dirty) return;
      write();
      const h = host();
      h.worldEdits.file.untouched(h.worldEdits.data); h.cityEdits.file.untouched(h.cityEdits.data);
    }), 2000);
    if (!back) void leftBehind().then((left) => { if (left.length && !useEditor.getState().dirty) useAsk.setState({ left }); }).catch(() => {});
  };
  if (useEditor.getState().editing) open();
  useEditor.subscribe((s, was) => {
    if (s.editing && !opened) open();
    if (s.dirty && (s.dirty !== was.dirty || s.entities !== was.entities)) keepSoon();
  });
  host().cityEdits.onChange(() => { if (useEditor.getState().dirty) keepSoon(); });
  addEventListener('pointerdown', () => { held = true; }, true);
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { held = false; }, true);
  // a page that takes itself elsewhere (a new quality, the dev server's reload) comes back with the work: no question
  const own = (): void => { leaving = true; setTimeout(() => { leaving = false; }, 4000); };
  (window as unknown as { navigation?: EventTarget }).navigation?.addEventListener('navigate', (e) => { if (!(e as unknown as { hashChange: boolean }).hashChange) own(); });
  import.meta.hot?.on('vite:beforeFullReload', own);
  addEventListener('beforeunload', (e) => {
    if (dropping) return;
    if (useEditor.getState().dirty) keepNow(files());
    if (!leaving && (useEditor.getState().dirty || useDocs.getState().tabs.some((t) => t.dirty))) { e.preventDefault(); e.returnValue = ''; }
  });
}
let dropping = false;

const when = (at: number): string => {
  const d = new Date(at), t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `today at ${t}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'long' })} at ${t}`;
};
/** more than this many: the rest are one line, ticked or not together */
const SHOWN = 200;

function Changes({ list, off, set, note }: { list: Change[]; off: Set<Change>; set: (s: Set<Change>) => void; note?: (c: Change) => string }) {
  const rest = list.slice(SHOWN);
  const flip = (cs: Change[]) => { const n = new Set(off), out = cs.every((c) => n.has(c)); for (const c of cs) if (out) n.delete(c); else n.add(c); set(n); };
  return (
    <div className="en-keep">
      {list.slice(0, SHOWN).map((c, i) => { const w = sayChange(c), n = note?.(c); return (
        <label key={i}><input type="checkbox" className="en-check" checked={!off.has(c)} onChange={() => flip([c])} />
          <span>{w.what}{w.which && <small> {w.which}</small>}</span>{n && <small className="warn">{n}</small>}<small>{w.did}</small></label>); })}
      {rest.length > 0 && <label><input type="checkbox" className="en-check" checked={!rest.every((c) => off.has(c))} onChange={() => flip(rest)} /><span>and {rest.length} more</span></label>}
    </div>
  );
}

function Window({ title, shut, children }: { title: string; shut: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); shut(); } e.stopPropagation(); };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  }, [shut]);
  return (
    <div className="en-scrim clay">
      <div className="en-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header><h3>{title}</h3><button type="button" className="fr-ib" aria-label="Close" onClick={shut}><Icon name="x" size={15} /></button></header>
        {children}
      </div>
    </div>
  );
}

function Clash({ clash, done }: Asking) {
  const [off, setOff] = useState(new Set<Change>()), n = clash.length - off.size;
  const end = (k: Change[] | null) => { useAsk.setState({ clash: null }); done(k); };
  return (
    <Window title="Somebody else changed these too" shut={() => end(null)}>
      <p>The file was saved from another tab or session after you opened it. Everything else of yours and theirs goes in together. Tick what should be as you have it; the rest stays as they saved it.</p>
      <Changes list={clash} off={off} set={setOff} />
      <footer><span /><button type="button" className="en-btn" onClick={() => end(null)}>Do not save</button>
        <button type="button" className="fr-go" onClick={() => end(clash.filter((c) => !off.has(c)))}>{n === clash.length ? 'Save mine' : n ? `Save, ${n} mine` : 'Save, all theirs'}</button></footer>
    </Window>
  );
}

function Left({ left }: { left: Kept[] }) {
  const k = left[0];
  const { list, since } = useMemo(() => {
    const h = host(), hit = new Set([...h.worldEdits.file.clashes(k.files.world), ...h.cityEdits.file.clashes(k.files['city-edits'])]);
    return { since: hit, list: [...k.files.world, ...k.files['city-edits']].sort((a, b) => Number(hit.has(b)) - Number(hit.has(a))) };
  }, [k]);
  const [off, setOff] = useState(() => new Set(since)), [sure, setSure] = useState(false), n = list.length - off.size;
  const later = () => useAsk.setState({ left: [] });
  const back = async () => {
    const some = (l: Change[]) => l.filter((c) => !off.has(c));
    await keepOnly({ ...k, files: { world: some(k.files.world), 'city-edits': some(k.files['city-edits']) } });
    bringBackNext(k.id);
    location.reload();
  };
  const away = async () => { if (!sure) { setSure(true); return; } await forget(k.id); useAsk.setState({ left: left.slice(1) }); };
  return (
    <Window title="Bring back unsaved work?" shut={later}>
      <p>The editor closed {when(k.at)} with {list.length} change{list.length === 1 ? '' : 's'} not saved.{since.size ? ` ${since.size} of them ${since.size === 1 ? 'was' : 'were'} also changed in the file since: tick to put yours over it.` : ''}{left.length > 1 ? ` ${left.length - 1} older one${left.length === 2 ? '' : 's'} after this.` : ''}</p>
      <Changes list={list} off={off} set={setOff} note={(c) => (since.has(c) ? 'changed since' : '')} />
      <p>The page loads again with them. Nothing is saved until you press Save.</p>
      <footer><button type="button" className="en-btn danger" onClick={() => void away()} onBlur={() => setSure(false)}>{sure ? 'Throw away for good' : 'Throw away'}</button><span />
        <button type="button" className="en-btn" onClick={later}>Later</button>
        <button type="button" className="fr-go" disabled={!n} onClick={() => void back()}>{n === list.length ? 'Bring back' : `Bring back ${n}`}</button></footer>
    </Window>
  );
}

function Drop() {
  const shut = () => useAsk.setState({ drop: false });
  const [list] = useState(() => { const f = files(); return [...f.world, ...f['city-edits']]; });
  const go = async () => { dropping = true; clearTimeout(timer); await forget().catch(() => {}); location.reload(); };
  return (
    <Window title="Throw away what is not saved?" shut={shut}>
      <p>{list.length} change{list.length === 1 ? '' : 's'} since the last Save. The page loads again as it was saved. This cannot be undone.</p>
      <footer><span /><button type="button" className="en-btn" onClick={shut}>Keep them</button><button type="button" className="fr-go" onClick={() => void go()}>Throw away</button></footer>
    </Window>
  );
}

export function UnsavedWindows() {
  const { clash, left, drop } = useAsk();
  return clash ? <Clash {...clash} /> : left.length ? <Left key={left[0].id} left={left} /> : drop ? <Drop /> : null;
}
