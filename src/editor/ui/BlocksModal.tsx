// The city's blocks, over the whole editor (G): the map of the city with its 500 m grid, centre stage on a dark
// backdrop (no window round it), the title above it, its tools in a toolbox below it, a close button in the screen's
// top right corner and the help behind a glyph in its bottom left (Kobina, 15 Oct 2026). Pick blocks on the map, name
// them, lock them, and isolate them for editing (which closes it and flies there). + and − zoom the map; Esc, G or the
// close button close it and give back the tool that was in hand (src/editor/blocksWindow.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { HintChip } from '@sculptor/ui/Hint';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { host } from '../host';
import { useHoldGame } from '../hold';
import { useTools } from '../tools';
import { closeBlocks } from '../blocksWindow';
import { blockAt, blockBounds, blockPickable, clickBlock } from '../modules/blocks';
import { BlockMap, blockEditsLine, type BlockMapApi } from './BlockMap';
import { blockLabel, blockOwnLabel, blockPlace, isLocked, namedOrLocked, setBlockMeta } from '../blockMeta';

export function BlocksModal() {
  const open = useTools((s) => s.blocksOpen);
  const editing = useEditor((s) => s.editing);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('blocks', open && editing);
  if (!open || !editing) return null;
  return <Modal />;
}

const close = () => closeBlocks();
const ZOOM_STEP = 1.4;

type Pop = 'name' | 'lists' | null;

function Modal() {
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  useEditor((s) => s.dirty);
  useTools((s) => s.blocksVersion);
  const api = useRef<BlockMapApi | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop>(null);
  const popNow = useRef<Pop>(null);
  popNow.current = pop;
  const s = useEditor.getState();

  // the window's keys, before the editor's and the camera's: + and − zoom the map, Esc / G / K close it (or the open
  // pop-up first); other single keys stop here, so nothing changes behind the window. Ctrl/⌘ chords go on to the
  // editor (save, undo), except + and −, which zoom the map rather than the page.
  useEffect(() => {
    root.current?.focus();
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.altKey) return;
      const zin = e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=';
      const zout = e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-' || e.key === '_';
      if (zin || zout) {
        e.preventDefault(); e.stopPropagation();
        api.current?.zoom(zin ? 1 / ZOOM_STEP : ZOOM_STEP);
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      e.stopPropagation();
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'g' || k === 'k') {
        e.preventDefault();
        if (k === 'escape' && popNow.current) setPop(null);
        else close();
      }
    };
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
  const flyThere = (keys: string[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of keys) { const b = blockBounds(k); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    const span = Math.max(x1 - x0, y1 - y0);
    host().flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.max(380, span * 0.8), Math.max(520, span * 1.1));
    close();
  };
  const here = () => {
    const c = host().camera, k = blockAt(c.position.x, -c.position.z);
    if (blockPickable(k)) clickBlock(k, false, false);
    setFollow(true);
  };
  const pick = (k: string) => { clickBlock(k, false, false); api.current?.centreOn([k]); setPop(null); };

  const one = blocks.length === 1 ? blocks[0] : null;
  const lockedN = blocks.filter(isLocked).length, allLocked = blocks.length > 0 && lockedN === blocks.length;
  const toggleFollow = useCallback(() => setFollow((f) => !f), []);
  const f = host().frame;

  return (
    <div className="bgrid clay" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="City blocks">
      <header className="bgrid-title">
        <h2><Icon name="blocks" size={17} /> City blocks</h2>
        <p><Info hover={hover} blocks={blocks} isolated={isolated} /></p>
      </header>
      <button type="button" className="bgrid-x" title="Close (Esc or G)" aria-label="Close" onClick={close}><Icon name="x" size={20} /></button>

      <BlockMap api={api} follow={follow} onFollow={setFollow} onHover={setHover} onIsolate={close} />

      <div className="bgrid-tools">
        <div className="bgrid-box" role="toolbar" aria-label="Blocks tools">
          <Tool icon="bm.follow" label="Follow the camera: keep it in the middle of the map" on={follow} onClick={toggleFollow} />
          <Tool icon="bm.city" label="The whole city" onClick={() => api.current?.fit()} />
          <Tool icon="bm.here" label="Pick the block the camera is over" onClick={here} />
          <span className="bgrid-sep" />
          <Tool icon="bm.zoomOut" label="Zoom out (−)" onClick={() => api.current?.zoom(ZOOM_STEP)} />
          <Tool icon="bm.zoomIn" label="Zoom in (+)" onClick={() => api.current?.zoom(1 / ZOOM_STEP)} />
          <span className="bgrid-sep" />
          <span className="bgrid-anchor">
            <Tool icon="bm.name" label={one ? `Name block ${one}` : 'Name a block: pick one block first'} disabled={!one} on={pop === 'name'}
              onClick={() => setPop(pop === 'name' ? null : 'name')} />
            {pop === 'name' && one && <NamePop key={one} block={one} onDone={() => setPop(null)} />}
          </span>
          <Tool icon={allLocked ? 'bm.unlock' : 'bm.lock'} on={allLocked} disabled={!blocks.length}
            label={!blocks.length ? 'Lock: pick blocks first' : allLocked ? `Unlock ${blocks.length === 1 ? 'the block' : `all ${blocks.length}`}` : `Lock ${blocks.length === 1 ? 'the block' : `all ${blocks.length}`}: a locked block cannot be isolated or edited`}
            onClick={() => blocks.forEach((k) => setBlockMeta(k, { locked: !allLocked }))} />
          <Tool icon="isolate" label={blocks.length ? `Isolate and edit (I): ${blocks.length - lockedN} block${blocks.length - lockedN === 1 ? '' : 's'}` : 'Isolate and edit: pick blocks first'}
            disabled={!blocks.length || allLocked} onClick={() => isolateNow(blocks)} />
          <Tool icon="bm.fly" label={blocks.length ? 'Fly there' : 'Fly there: pick blocks first'} disabled={!blocks.length} onClick={() => flyThere(blocks)} />
          <Tool icon="bm.clear" label="Clear the picks" disabled={!blocks.length} onClick={() => s.setBlocks([])} />
          <span className="bgrid-sep" />
          <Tool icon="bm.all" label={isolated.length ? `Show the whole city again (${isolated.length} isolated)` : 'Show the whole city: nothing is isolated'} disabled={!isolated.length} onClick={() => s.isolate([])} />
          <Tool icon="bm.view" label="Pick blocks in the view: close the map and keep the Blocks tool" onClick={() => closeBlocks(true)} />
          <span className="bgrid-anchor">
            <Tool icon="bm.lists" label="Isolated, named, locked and edited blocks" on={pop === 'lists'} onClick={() => setPop(pop === 'lists' ? null : 'lists')} />
            {pop === 'lists' && <ListsPop isolated={isolated} onPick={pick} onDone={() => setPop(null)} />}
          </span>
        </div>
      </div>

      <div className="bgrid-help">
        <HintChip glyph="help" label="How the city's map works">
          <b>Pick</b>: click a block · <b>Ctrl/⌘-click</b> adds or takes one away, keeping the rest · <b>Shift-click</b> picks the range
          from the block clicked before · <b>Shift-drag</b> picks a rectangle · <b>double-click</b> isolates a block and flies there.
          <br /><b>Map</b>: drag moves it · the wheel or <b>+</b> and <b>−</b> zoom.
          <br />The grid is the {f.chunksX} × {f.chunksY} blocks of 500 m the city is built and streamed in; where it holds no city,
          it is left out. <b>Esc</b> or <b>G</b> closes the map and gives back the tool you had.
        </HintChip>
      </div>
    </div>
  );
}

function Tool({ icon, label, on, disabled, onClick }: { icon: string; label: string; on?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`bgrid-btn ${on ? 'on' : ''}`} title={label} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={18} />
    </button>
  );
}

/** the line under the title: the block under the pointer, or what is picked */
function Info({ hover, blocks, isolated }: { hover: string | null; blocks: string[]; isolated: string[] }) {
  const key = hover ?? (blocks.length === 1 ? blocks[0] : null);
  if (key) {
    const edits = blockEditsLine(key);
    return <><b>{blockLabel(key) || `Block ${key}`}</b> · {key}{isLocked(key) ? ' · locked' : ''}{edits ? ` · edited: ${edits}` : ''}{isolated.includes(key) ? ' · isolated' : ''}</>;
  }
  if (blocks.length) { const l = blocks.filter(isLocked).length; return <><b>{blocks.length} blocks picked</b>{l ? ` · ${l} locked` : ''}</>; }
  return <>Click a block to pick it</>;
}

function NamePop({ block, onDone }: { block: string; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const own = blockOwnLabel(block);
  const [draft, setDraft] = useState(own);
  const commit = () => { if (draft !== own) setBlockMeta(block, { label: draft.trim() }); onDone(); };
  useDismissOnOutside(true, ref, commit);
  return (
    <div className="bgrid-pop bgrid-name" ref={ref}>
      <label>
        <span>Block {block}</span>
        <input
          autoFocus
          value={draft}
          placeholder={blockPlace(block) || 'no place nearby'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commit(); else if (e.key === 'Escape') onDone(); }}
        />
      </label>
      <p>{blockEditsLine(block) ? `Edited: ${blockEditsLine(block)}` : 'No edits.'} Enter keeps the name; empty gives back the place's.</p>
    </div>
  );
}

function ListsPop({ isolated, onPick, onDone }: { isolated: string[]; onPick: (k: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDismissOnOutside(true, ref, onDone);
  const edited = Object.keys(host().worldEdits.data.blocks).filter((k) => blockEditsLine(k));
  const marked = namedOrLocked();
  return (
    <div className="bgrid-pop bgrid-lists" ref={ref}>
      <section>
        <h4>Isolated ({isolated.length})</h4>
        {isolated.length ? <List keys={isolated} onPick={onPick} /> : <p className="bmod-note">None: isolate blocks to edit them.</p>}
      </section>
      <section>
        <h4>Named and locked ({marked.length})</h4>
        {marked.length ? <List keys={marked} onPick={onPick} /> : <p className="bmod-note">Name a block or lock it and it is listed.</p>}
      </section>
      <section>
        <h4>Edited ({edited.length})</h4>
        {edited.length ? <List keys={edited} onPick={onPick} /> : <p className="bmod-note">None yet.</p>}
      </section>
    </div>
  );
}

function List({ keys, onPick }: { keys: string[]; onPick: (k: string) => void }) {
  return (
    <div className="bm-list">
      {keys.map((k) => (
        <button key={k} type="button" className="bm-row" title="Pick it and show it on the map" onClick={() => onPick(k)}>
          <b>{k}</b><span>{isLocked(k) ? '🔒 ' : ''}{blockLabel(k)}</span><em>{blockEditsLine(k)}</em>
        </button>
      ))}
    </div>
  );
}
