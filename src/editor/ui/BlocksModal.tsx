// The city's blocks (G), a document of the editor's frame (src/editor/frame/DocShell.tsx, 26 Dec 2026): the map of the city
// with its 500 m grid in the view, the blocks isolated, named, locked and edited in the list, the one picked in the dock,
// the tools for the picks at the view's top left and the map's own at its top right. Pick blocks on the map, name them,
// lock them, and isolate them for editing (which closes it and flies there). + and − zoom the map; Esc, G or its tab's
// close shut it and give back the tool that was in hand (src/editor/blocksWindow.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { useHoldGame } from '../hold';
import { useTools } from '../tools';
import { closeBlocks } from '../blocksWindow';
import { blockAt, blockBounds, blockPickable, clickBlock } from '../modules/blocks';
import { DocCamera, DocShell } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { frameTakes, useDoc } from '../frame/docs';
import { docKey } from '../frame/docKeys';
import { Palette, type PItem, type PTool } from '../frame/Toolbox';
import { BlockMap, blockEditsLine, type BlockMapApi } from './BlockMap';
import { blockLabel, blockOwnLabel, blockPlace, isLocked, namedOrLocked, setBlockMeta } from '../blockMeta';
import { makeKit, showTab } from './dockFloat';
import { Panel } from './panel/Panel';
import { custom, group, note, row, toggle, type Items } from './panel/items';

const kit = makeKit('blocks', layoutOf([[['details'], 'details']]));
export function BlocksModal() {
  const open = useTools((s) => s.blocksOpen);
  const editing = useEditor((s) => s.editing);
  const front = useDoc('blocks', open ? { title: 'City blocks', icon: 'blocks', kit, close } : null);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('blocks', open && editing && front);
  if (!open || !editing) return null;
  return <Blocks front={front} />;
}

const close = () => closeBlocks();
const ZOOM_STEP = 1.4;

function Blocks({ front }: { front: boolean }) {
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  useEditor((s) => s.dirty);
  useTools((s) => s.blocksVersion);
  const api = useRef<BlockMapApi | null>(null);
  const [follow, setFollow] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const isolateRef = useRef(() => {});
  const s = useEditor.getState();

  // the window's keys, before the editor's and the camera's: + and − zoom the map, Esc and G close it;
  // other single keys stop here, so nothing changes behind the window. Ctrl/⌘ chords go on to the
  // editor (save, undo), except + and −, which zoom the map rather than the page.
  useEffect(() => {
    if (!front) return;
    const key = (e0: KeyboardEvent) => {
      if (frameTakes(e0)) return;
      const e = docKey('blocks', e0);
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
      if (k === 'escape' || k === 'g') {
        e.preventDefault();
        close();
      } else if (k === 'i' && s.blocks.length) {
        e.preventDefault();
        isolateRef.current();
      }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [front]);

  const isolateNow = (keys: string[]) => {
    const ok = keys.filter((k) => !isLocked(k));
    if (!ok.length) { s.setStatus('Locked blocks cannot be isolated: unlock them first'); return; }
    if (ok.length < keys.length) s.setStatus(`${keys.length - ok.length} locked block${keys.length - ok.length > 1 ? 's' : ''} left out`);
    s.setBlocks(ok);
    s.isolate(ok);
    close();
  };
  isolateRef.current = () => isolateNow(blocks);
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
  const pick = (k: string) => { clickBlock(k, false, false); api.current?.centreOn([k]); };

  const one = blocks.length === 1 ? blocks[0] : null;
  const lockedN = blocks.filter(isLocked).length, allLocked = blocks.length > 0 && lockedN === blocks.length;
  const toggleFollow = useCallback(() => setFollow((f) => !f), []);
  const f = host().frame;

  const n = blocks.length, them = n === 1 ? 'the block' : `all ${n}`, first = n ? undefined : 'pick blocks on the map first';
  const T = (id: string, name: string, icon: string, run: () => void, x: Partial<PTool> = {}): PTool => ({ id, name, icon, on: false, run, ...x });
  const tools: PItem[] = [
    T('name', 'Name', 'bm.name', () => { showTab('details', false, kit); setTimeout(() => document.querySelector<HTMLInputElement>('.bm-name')?.select(), 60); }, { off: one ? undefined : 'pick one block first' }),
    T('lock', allLocked ? 'Unlock' : 'Lock', allLocked ? 'bm.unlock' : 'bm.lock', () => blocks.forEach((k) => setBlockMeta(k, { locked: !allLocked })),
      { on: allLocked, off: first, hint: n ? `${allLocked ? 'Unlock' : 'Lock'} ${them}: a locked block cannot be isolated or edited` : undefined }),
    T('isolate', 'Isolate and edit', 'isolate', () => isolateNow(blocks), { key: 'I', off: first ?? (allLocked ? 'the picked blocks are locked' : undefined), hint: `${n - lockedN} block${n - lockedN === 1 ? '' : 's'}: the map closes and the camera flies there` }),
    T('fly', 'Fly there', 'bm.fly', () => flyThere(blocks), { off: first }),
    null,
    T('here', 'Pick the block under the camera', 'bm.here', here),
    T('view', 'Pick blocks in the view', 'bm.view', () => closeBlocks(true), { hint: 'The map closes and the Blocks tool stays in hand' }),
    T('clear', 'Clear the picks', 'bm.clear', () => s.setBlocks([]), { off: first }),
    T('all', 'Show the whole city', 'bm.all', () => s.showWholeCity(), { off: isolated.length ? undefined : 'nothing is isolated', hint: `${isolated.length} isolated` }),
  ];
  const camera: PTool[] = [
    T('follow', 'Follow the camera', 'bm.follow', toggleFollow, { on: follow, hint: 'Keep it in the middle of the map' }),
    T('out', 'Zoom out', 'bm.zoomOut', () => api.current?.zoom(ZOOM_STEP), { key: '−' }),
    T('in', 'Zoom in', 'bm.zoomIn', () => api.current?.zoom(1 / ZOOM_STEP), { key: '+' }),
    T('whole', 'The whole city', 'bm.city', () => api.current?.fit()),
  ];
  const items: Items = [
    one ? group(blockLabel(one) || `Block ${one}`, [
      custom('name', () => <NameField key={one} block={one} />),
      row('Block', one),
      toggle('Locked', isLocked(one), (v) => setBlockMeta(one, { locked: v }), { hint: 'A locked block cannot be isolated or edited' }),
      row('Isolated', isolated.includes(one) ? 'Yes' : 'No'),
      row('Edits', blockEditsLine(one) || 'None'),
    ], { tone: 'selection', key: 'block' }) : n ? group(`${n} blocks picked`, [row('Locked', String(lockedN)), custom('picks', () => <List keys={blocks} onPick={pick} />)], { tone: 'selection', key: 'blocks' })
      : note('Click a block on the map to pick it.', { inline: true }),
  ];

  return (
    <DocShell kit={kit} front={front} title="City blocks" icon="blocks" label="City blocks" className="blk-win" close={close}
      tool={{ icon: 'blocks', name: 'Pick blocks' }}
      hint="Click a block · Ctrl or ⌘ and click adds or takes one away, and a drag adds a rectangle · Shift and click picks the range · double-click isolates one and flies there"
      list={{ title: 'Blocks', icon: 'blocks', node: <Lists isolated={isolated} onPick={pick} /> }}
      tabs={{ details: { title: 'Properties', icon: 'select', node: <Panel body items={items} /> } }}
      view={
        <main className="viewport-host">
          <BlockMap api={api} follow={follow} onFollow={setFollow} onHover={setHover} onIsolate={close} />
          <Palette items={tools} />
          <DocCamera tools={camera} />
        </main>
      }
      status={<><span className="bm-info"><Info hover={hover} blocks={blocks} isolated={isolated} /></span><span className="push-right" />
        <span>{f.chunksX} × {f.chunksY} blocks of 500 m; left out where they hold no city</span></>} />
  );
}

/** the status bar's line: the block under the pointer, or what is picked */
function Info({ hover, blocks, isolated }: { hover: string | null; blocks: string[]; isolated: string[] }) {
  const key = hover ?? (blocks.length === 1 ? blocks[0] : null);
  if (key) {
    const edits = blockEditsLine(key);
    return <><b>{blockLabel(key) || `Block ${key}`}</b> · {key}{isLocked(key) ? ' · locked' : ''}{edits ? ` · edited: ${edits}` : ''}{isolated.includes(key) ? ' · isolated' : ''}</>;
  }
  if (blocks.length) { const l = blocks.filter(isLocked).length; return <><b>{blocks.length} blocks picked</b>{l ? ` · ${l} locked` : ''}</>; }
  return <>Click a block to pick it</>;
}

/** its name, kept on Enter or when the field is left; empty: the place's again */
function NameField({ block }: { block: string }) {
  const own = blockOwnLabel(block);
  const [draft, setDraft] = useState(own);
  const commit = () => { if (draft.trim() !== own) setBlockMeta(block, { label: draft.trim() }); };
  return (
    <input className="bm-name" aria-label="The block's name" value={draft} placeholder={blockPlace(block) || 'no place nearby'} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') setDraft(own); }} />
  );
}

function Lists({ isolated, onPick }: { isolated: string[]; onPick: (k: string) => void }) {
  const edited = Object.keys(host().worldEdits.data.blocks).filter((k) => blockEditsLine(k)), marked = namedOrLocked();
  const part = (id: string, title: string, keys: string[], none: string) =>
    group(`${title} · ${keys.length}`, [custom(id, () => (keys.length ? <List keys={keys} onPick={onPick} /> : <p className="bmod-note">{none}</p>))], { tone: 'plain', key: id });
  return <Panel body items={[
    part('isolated', 'Isolated', isolated, 'None: isolate blocks to edit them.'),
    part('marked', 'Named and locked', marked, 'Name a block or lock it and it is listed.'),
    part('edited', 'Edited', edited, 'None yet.'),
  ]} />;
}

function List({ keys, onPick }: { keys: string[]; onPick: (k: string) => void }) {
  return (
    <div className="bm-list">
      {keys.map((k) => (
        <button key={k} type="button" className="bm-row" title="Pick it and show it on the map" onClick={() => onPick(k)}>
          <b>{k}</b><span>{isLocked(k) && <Icon name="bm.lock" size={11} className="lk" />}{blockLabel(k)}</span><em>{blockEditsLine(k)}</em>
        </button>
      ))}
    </div>
  );
}
