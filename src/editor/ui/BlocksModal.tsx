// The city's blocks, in a window over the editor: the map of the whole city with the 500 m grid, each block's name and
// lock, and what is picked, isolated and edited. Pick blocks on the map, name them, lock them, and isolate them for
// editing (which closes the window and flies there). Opened from the toolbar's Blocks button; Esc closes it.
import { useEffect, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import { useTools } from '../tools';
import { BlockMap, blockEditsLine } from './BlockMap';
import { blockLabel, blockOwnLabel, blockPlace, isLocked, namedOrLocked, setBlockMeta } from '../blockMeta';

export function BlocksModal() {
  const open = useTools((s) => s.blocksOpen);
  const editing = useEditor((s) => s.editing);
  if (!open || !editing) return null;
  return <Modal />;
}

const close = () => useTools.getState().set({ blocksOpen: false });

function Modal() {
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  useEditor((s) => s.dirty);
  useTools((s) => s.blocksVersion);
  const s = useEditor.getState();

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, []);

  const isolateNow = (keys: string[]) => {
    const ok = keys.filter((k) => !isLocked(k));
    if (!ok.length) { s.setStatus('Locked blocks cannot be isolated: unlock them first'); return; }
    if (ok.length < keys.length) s.setStatus(`${keys.length - ok.length} locked block${keys.length - ok.length > 1 ? 's' : ''} left out`);
    s.setBlocks(ok);
    s.isolate(ok);
    close();
  };
  const all = host().worldEdits.data.blocks;
  const edited = Object.keys(all).filter((k) => blockEditsLine(k));
  const marked = namedOrLocked();

  return (
    <div className="bmod-back clay" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="bmod" role="dialog" aria-label="City blocks">
        <header className="bmod-head">
          <Icon name="blocks" size={15} />
          <b>City blocks</b>
          <span className="bmod-sub">the 500 m grid the city is built and streamed in · {host().frame.chunksX} × {host().frame.chunksY}</span>
          <button type="button" className="bmod-x" title="Close (Esc)" onClick={close}><Icon name="close" size={14} /></button>
        </header>
        <div className="bmod-body">
          <BlockMap onIsolate={close} />
          <aside className="bmod-side">
            <Selection keys={blocks} onIsolate={isolateNow} />
            {isolated.length > 0 && (
              <section>
                <h4>Isolated ({isolated.length})</h4>
                <List keys={isolated} onPick={(k) => s.setBlocks([k])} />
                <button type="button" className="btn" onClick={() => s.isolate([])}>Show the whole city</button>
              </section>
            )}
            <section>
              <h4>Named and locked ({marked.length})</h4>
              {marked.length ? <List keys={marked} onPick={(k) => s.setBlocks([k])} /> : <p className="bmod-note">Name a block or lock it here and it is listed.</p>}
            </section>
            <section>
              <h4>Edited ({edited.length})</h4>
              {edited.length ? <List keys={edited} onPick={(k) => s.setBlocks([k])} /> : <p className="bmod-note">None yet.</p>}
            </section>
          </aside>
        </div>
        <footer className="bmod-foot">
          click a block to pick it · Shift-click adds one · Shift-drag picks a rectangle · double-click isolates it and flies there · drag moves the map · the wheel zooms
        </footer>
      </div>
    </div>
  );
}

function Selection({ keys, onIsolate }: { keys: string[]; onIsolate: (keys: string[]) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const key = keys.length === 1 ? keys[0] : null;
  useEffect(() => setDraft(null), [key]);
  if (!keys.length) {
    return (
      <section>
        <h4>Picked</h4>
        <p className="bmod-note">Pick a block on the map to name it, lock it or isolate it for editing.</p>
      </section>
    );
  }
  if (!key) {
    const locked = keys.filter(isLocked).length;
    return (
      <section>
        <h4>{keys.length} blocks picked</h4>
        <div className="btn-row">
          <button type="button" className="btn" onClick={() => onIsolate(keys)}>Isolate and edit</button>
        </div>
        <div className="btn-row">
          <button type="button" className="btn" disabled={locked === keys.length} onClick={() => keys.forEach((k) => setBlockMeta(k, { locked: true }))}>Lock all</button>
          <button type="button" className="btn" disabled={!locked} onClick={() => keys.forEach((k) => setBlockMeta(k, { locked: false }))}>Unlock all</button>
        </div>
      </section>
    );
  }
  const locked = isLocked(key), own = blockOwnLabel(key);
  const commit = () => { if (draft !== null && draft !== own) setBlockMeta(key, { label: draft }); setDraft(null); };
  const [ci, cj] = key.split(',').map(Number);
  return (
    <section>
      <h4>Block {key}</h4>
      <label className="bmod-field">
        <span>Name</span>
        <input
          value={draft ?? own}
          placeholder={blockPlace(key) || 'no place nearby'}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); e.stopPropagation(); }}
        />
      </label>
      <p className="bmod-note">{blockEditsLine(key) ? `Edited: ${blockEditsLine(key)}` : 'No edits.'}</p>
      <div className="btn-row">
        <button type="button" className={`btn ${locked ? 'btn-active' : ''}`} title="A locked block cannot be isolated or edited" onClick={() => setBlockMeta(key, { locked: !locked })}>
          {locked ? '🔒 Locked' : '🔓 Lock'}
        </button>
        <button type="button" className="btn" disabled={locked} onClick={() => onIsolate([key])}>Isolate and edit</button>
      </div>
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => { const [x, y] = host().frame.chunkCentre(ci, cj); host().flyTo(x, y, 380, 520); close(); }}>Fly there</button>
      </div>
    </section>
  );
}

function List({ keys, onPick }: { keys: string[]; onPick: (k: string) => void }) {
  return (
    <div className="bm-list">
      {keys.map((k) => (
        <button key={k} type="button" className="bm-row" title="Pick it on the map" onClick={() => onPick(k)}>
          <b>{k}</b><span>{isLocked(k) ? '🔒 ' : ''}{blockLabel(k)}</span><em>{blockEditsLine(k)}</em>
        </button>
      ))}
    </div>
  );
}
