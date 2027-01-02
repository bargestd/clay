// The blocks (G) of the city, or of a project (src/editor/blockSource.ts says which, and what each has), a document of the editor's frame (src/editor/frame/DocShell.tsx, 26 Dec 2026): the map of the ground
// with its grid in the view, the blocks isolated, named, locked and edited in the list, the one picked in the dock,
// the tools for the picks at the view's top left and the map's own at its top right. Pick blocks on the map, name them,
// lock them, and isolate them for editing (which closes it and flies there). + and − zoom the map; Esc, G or its tab's
// close shut it and give back the tool that was in hand (src/editor/blocksWindow.ts).
import { refuse } from '../refuse';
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
import { BlockMap, type BlockMapApi } from './BlockMap';
import { blockCalled, blockLabel, blockOwnLabel, blockPlace, blockSaid, heldBy, isLocked, namedOrLocked, ownLock, setBlockMeta, setBlocksMeta } from '../blockMeta';
import { blockSource } from '../blockSource';
import { DRAWN, drawn } from '../frame/drawn';
import { Btn } from '@sculptor/ui/controls';
import { registerIcon } from '@sculptor/ui/icons';
import { makeKit, menuAt, showTab } from './dockFloat';
import { Panel } from './panel/Panel';
import { button, custom, group, note, row, toggle, type Items } from './panel/items';

registerIcon('bm.ground', drawn(DRAWN.groundmap));
registerIcon('bm.out', drawn(DRAWN.blockout));
registerIcon('bm.mine', drawn(DRAWN.blockmine));

const kit = makeKit('blocks', layoutOf([[['details'], 'details']]));
export function BlocksModal() {
  const open = useTools((s) => s.blocksOpen);
  const editing = useEditor((s) => s.editing);
  const front = useDoc('blocks', open ? { title: blockSource().title, icon: 'blocks', kit, close } : null);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('blocks', open && editing && front);
  if (!open || !editing) return null;
  return <Blocks front={front} />;
}

const close = () => closeBlocks();
const ZOOM_STEP = 1.4;
/** the ground drawn under the grid: as it was left */
let groundOn = true;

function Blocks({ front }: { front: boolean }) {
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  useEditor((s) => s.dirty);
  useTools((s) => s.blocksVersion);
  const api = useRef<BlockMapApi | null>(null);
  const src = blockSource(), shape = src.shape, claims = src.claims?.on() ? src.claims : undefined;
  // (a project is a few blocks: it opens on all of them, and stays there)
  const [follow, setFollow] = useState(!shape);
  const [ground, setGround] = useState(groundOn);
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
      // (a menu open over the window has the keys: Esc shuts it alone)
      if (e.altKey || document.querySelector('[role="menu"]')) return;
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
      } else if (k === 'i' && useEditor.getState().blocks.length) {
        e.preventDefault();
        isolateRef.current();
      }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [front]);

  const isolateNow = (keys: string[]) => {
    const ok = keys.filter((k) => !isLocked(k));
    if (!ok.length) { refuse(keys.map(heldBy).find(Boolean) ?? 'Locked blocks cannot be isolated: unlock them first'); return; }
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
  const ours = blocks.filter((k) => !heldBy(k)), allOwn = ours.length > 0 && ours.every(ownLock);
  const toggleFollow = useCallback(() => setFollow((f) => !f), []);

  const n = blocks.length, them = n === 1 ? 'the block' : `all ${n}`, first = n ? undefined : 'pick blocks on the map first';
  const T = (id: string, name: string, icon: string, run: () => void, x: Partial<PTool> = {}): PTool => ({ id, name, icon, on: false, run, ...x });
  const freeN = claims ? blocks.filter((k) => !claims.of(k)).length : 0, mineAll = !!claims && n > 0 && blocks.every((k) => claims.of(k)?.mine);
  const takeOut = () => { const no = shape!.take(blocks); s.setStatus(no ?? `${n === 1 ? 'The block is' : `${n} blocks are`} taken out`); };
  const tools: PItem[] = [
    T('name', 'Name', 'bm.name', () => { showTab('details', false, kit); setTimeout(() => document.querySelector<HTMLInputElement>('.bm-name')?.select(), 60); }, { off: one ? undefined : 'pick one block first' }),
    T('lock', allOwn ? 'Unlock' : 'Lock', allOwn ? 'bm.unlock' : 'bm.lock', () => setBlocksMeta(ours, { locked: !allOwn }),
      { on: allOwn, off: first ?? (ours.length ? undefined : heldBy(blocks[0])!), hint: n ? `${allOwn ? 'Unlock' : 'Lock'} ${them}: a locked block cannot be isolated or edited` : undefined }),
    T('isolate', 'Isolate and edit', 'isolate', () => isolateNow(blocks), { key: 'I', off: first ?? (allLocked ? heldBy(blocks[0]) ?? 'the picked blocks are locked' : undefined), hint: `${n - lockedN} block${n - lockedN === 1 ? '' : 's'}: the map closes and the camera flies there` }),
    T('fly', 'Fly there', 'bm.fly', () => flyThere(blocks), { off: first }),
    null,
    T('here', 'Pick the block under the camera', 'bm.here', here),
    T('view', 'Pick blocks in the view', 'bm.view', () => closeBlocks(true), { hint: 'The map closes and the Blocks tool stays in hand' }),
    T('clear', 'Clear the picks', 'bm.clear', () => s.setBlocks([]), { off: first }),
    T('all', `Show ${src.whole}`, 'bm.all', () => s.showWholeCity(), { off: isolated.length ? undefined : 'nothing is isolated', hint: `${isolated.length} isolated` }),
    ...(claims ? [T('claim', mineAll ? 'Let go' : 'Claim', 'bm.mine', () => (mineAll ? claims.release(blocks) : claims.claim(blocks)), { on: mineAll, off: first ?? (mineAll || freeN ? undefined : heldBy(blocks.find(heldBy) ?? '') ?? 'they are yours'),
      hint: mineAll ? 'They are yours: others can have them' : 'The free ones among them become yours to work in' })] : []),
    ...(shape ? [T('out', `Take out ${n > 1 ? 'the blocks' : 'the block'}`, 'bm.out', takeOut, { off: first, hint: 'Empty ones only. A plus on the map adds one' })] : []),
  ];
  const camera: PTool[] = [
    T('ground', 'The ground map', 'bm.ground', () => setGround(groundOn = !ground), { on: ground, hint: ground ? 'Off: the grid alone' : 'On: the ground under the grid' }),
    T('follow', 'Follow the camera', 'bm.follow', toggleFollow, { on: follow, hint: 'Keep it in the middle of the map' }),
    T('out', 'Zoom out', 'bm.zoomOut', () => api.current?.zoom(ZOOM_STEP), { key: '−' }),
    T('in', 'Zoom in', 'bm.zoomIn', () => api.current?.zoom(1 / ZOOM_STEP), { key: '+' }),
    T('whole', src.whole[0].toUpperCase() + src.whole.slice(1), 'bm.city', () => api.current?.fit()),
  ];
  const items: Items = [
    one ? group(blockCalled(one), [
      custom('name', () => <NameField key={one} block={one} />),
      row('Block', blockSaid(one)),
      heldBy(one) ? row('Locked', heldBy(one)) : toggle('Locked', ownLock(one), (v) => setBlockMeta(one, { locked: v }), { hint: 'A locked block cannot be isolated or edited' }),
      claims && row('Whose', whose(one)),
      row('Isolated', isolated.includes(one) ? 'Yes' : 'No'),
      row(src.words.edits, src.edits(one) || (shape ? 'Nothing' : 'None')),
      claims && custom('whose', () => <div className="blk-whose"><Btn onClick={() => { const r = document.querySelector('.blk-whose')!.getBoundingClientRect(); menuAt([{ id: 'held', label: blockCalled(one), items: claims.menu(one) }], { x: r.left, y: r.bottom + 2 }); }}>Change whose it is</Btn></div>),
      shape && button('Take it out', takeOut),
    ], { tone: 'selection', key: 'block' }) : n ? group(`${n} blocks picked`, [row('Locked', String(lockedN)), claims && row('Yours', String(blocks.filter((k) => claims.of(k)?.mine).length)), claims && row('Free', String(freeN)), custom('picks', () => <List keys={blocks} onPick={pick} />)], { tone: 'selection', key: 'blocks' })
      : note('Click a block on the map to pick it.', { inline: true }),
  ];

  return (
    <DocShell kit={kit} front={front} title={src.title} icon="blocks" label={src.title} className="blk-win" close={close}
      tool={{ icon: 'blocks', name: 'Pick blocks' }}
      hint={`Click a block · Ctrl or ⌘ and click adds or takes one away, and a drag adds a rectangle · Shift and click picks the range · double-click isolates one and flies there${shape ? ' · a plus adds a block' : ''}${claims ? ' · right-click: whose it is' : ''}`}
      list={{ title: 'Blocks', icon: 'blocks', node: <Lists isolated={isolated} onPick={pick} /> }}
      tabs={{ details: { title: 'Properties', icon: 'fr.props', node: <Panel body items={items} /> } }}
      view={
        <main className="viewport-host">
          <BlockMap api={api} ground={ground} follow={follow} onFollow={setFollow} onHover={setHover} onIsolate={close} />
          <Palette items={tools} />
          <DocCamera tools={camera} />
        </main>
      }
      status={<><span className="bm-info"><Info hover={hover} blocks={blocks} isolated={isolated} /></span><span className="push-right" />
        <span>{src.count()}</span></>} />
  );
}

/** the status bar's line: the block under the pointer, or what is picked */
function Info({ hover, blocks, isolated }: { hover: string | null; blocks: string[]; isolated: string[] }) {
  const key = hover ?? (blocks.length === 1 ? blocks[0] : null);
  if (key && !blockPickable(key)) return <>Add a block here</>;
  if (key) {
    const src = blockSource(), edits = src.edits(key), claims = src.claims?.on();
    return <><b>{blockCalled(key)}</b>{blockLabel(key) || !src.shape ? ` · ${blockSaid(key)}` : ''}{ownLock(key) ? ' · locked' : ''}{claims ? ` · ${heldBy(key) ?? whose(key).toLowerCase()}` : ''}{edits ? ` · ${src.shape ? '' : 'edited: '}${edits}` : ''}{isolated.includes(key) ? ' · isolated' : ''}</>;
  }
  if (blocks.length) { const l = blocks.filter(isLocked).length; return <><b>{blocks.length} blocks picked</b>{l ? ` · ${l} locked` : ''}</>; }
  return <>Click a block to pick it</>;
}

/** who holds it, as it is said */
const whose = (key: string): string => { const c = blockSource().claims!.of(key); return c ? (c.mine ? 'Yours' : c.name) : 'Free'; };

/** its name, kept on Enter or when the field is left; empty: the place's again */
function NameField({ block }: { block: string }) {
  const own = blockOwnLabel(block);
  const [draft, setDraft] = useState(own);
  const commit = () => { if (draft.trim() !== own) setBlockMeta(block, { label: draft.trim() }); };
  return (
    <input className="bm-name" aria-label="The block's name" value={draft} disabled={heldBy(block) !== null} placeholder={blockPlace(block) || blockSource().words.noPlace} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') setDraft(own); }} />
  );
}

function Lists({ isolated, onPick }: { isolated: string[]; onPick: (k: string) => void }) {
  const src = blockSource(), edited = src.edited(), marked = namedOrLocked(), held = src.claims?.on() ? src.regions().map((r) => blockAt((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)!).filter((k) => src.claims!.of(k)) : null;
  const part = (id: string, title: string, keys: string[], none: string) =>
    group(`${title} · ${keys.length}`, [custom(id, () => (keys.length ? <List keys={keys} onPick={onPick} /> : <p className="bmod-note">{none}</p>))], { tone: 'plain', key: id });
  return <Panel body items={[
    part('isolated', 'Isolated', isolated, 'None: isolate blocks to edit them.'),
    part('marked', 'Named and locked', marked, 'Name a block or lock it and it is listed.'),
    held && part('held', 'Claimed', held, 'Every block is free: the first to change something in one holds it.'),
    part('edited', src.words.edited, edited, 'None yet.'),
  ]} />;
}

function List({ keys, onPick }: { keys: string[]; onPick: (k: string) => void }) {
  return (
    <div className="bm-list">
      {keys.map((k) => (
        <button key={k} type="button" className="bm-row" title="Pick it and show it on the map" onClick={() => onPick(k)}>
          <b>{blockSaid(k)}</b><span>{isLocked(k) && <Icon name="bm.lock" size={11} className="lk" />}{blockLabel(k)}</span><em>{blockSource().claims?.on() && blockSource().claims!.of(k) ? whose(k) : blockSource().edits(k)}</em>
        </button>
      ))}
    </div>
  );
}
