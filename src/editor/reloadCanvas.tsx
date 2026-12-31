// Reload the city, not the page (Kobina, 16 Oct 2026: "let's add a button to the save, file, play group for reloading
// the canvas without having to reload the entire page (the tools/clay should be unavailable while reloading)"). The
// generation workers forget the packs they hold and fetch them again past the browser's cache, every loaded chunk of
// every streamed layer (buildings, roads, detail, walls, plants, the hand-built landmarks' models) is made again from
// them, shown in place of the old as it comes (no hole), and the editor's road index and its list of baked road edits
// are read again: what a bake wrote shows without a reload of the page, and the editor, its layout, selection and view
// stay as they are. The terrain, the sky and the water are not read again, nor the authored buildings' specs (code,
// imported once: a change to one still needs the page reloaded). While it runs a veil lies over Clay and the view, and keys and pointer go
// nowhere, until the streaming says every chunk is in (or two minutes have gone).
import { useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { registerIcon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { roadIndex } from './roadEdit';
import { bakeStatus, currentBake, onSwap, reloadBaked, type BakeSwap } from './bake';
import { forgetRoadBits, forgetWalls } from './blockData';
import { dropRoadLive } from './roadLive';
import { takeCarried } from './carry';
import { regenNow } from './regen';
import type { LayerKind } from '../workers/protocol';
import { SERVED } from '../core/served';

registerIcon('reload', RefreshCw);

let reloading = false, left = 0, version = 0;
const subs = new Set<() => void>();
const tell = () => { version++; for (const f of subs) f(); };
/** for React: whether a reload runs, and how many chunks it still waits for */
export function useReloading(): { reloading: boolean; left: number } {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
  return { reloading, left };
}

/** reload the city's chunks from the data files, then let the editor be used again */
export async function reloadCanvas(): Promise<void> {
  if (reloading) return;
  const h = host(), t0 = performance.now();
  reloading = true; left = 0;
  tell();
  h.pool.flush();
  h.streaming.refreshAll();
  await Promise.allSettled([roadIndex.loaded ? roadIndex.reload() : Promise.resolve(), reloadBaked()]);
  void import('./modules/cityRoads').then((m) => m.refreshGhosts());
  // until every chunk is made again and uploaded
  await new Promise<void>((done) => {
    const tick = () => {
      const st = h.streaming.stats(), dt = performance.now() - t0;
      left = st.queued + st.inFlight + st.uploadsPending;
      tell();
      if ((dt > 800 && h.streaming.idle()) || dt > 120000) done(); else setTimeout(tick, 250);
    };
    setTimeout(tick, 250);
  });
  reloading = false;
  tell();
  useEditor.getState().setStatus(`Reloaded the city from the data files in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

/**
 * The packs a bake swapped live, loaded again where they are, with nothing veiled (the bake tells them: src/editor/bake.ts
 * onSwap): the road packs' roads and street detail, then the road index and the list of baked edits the bake wrote with
 * them, so the edits' ghosts go once the roads they stand for are in; or the wall packs' walls. The workers forget the
 * packs they hold (as the Reload has them do) and only the chunks of these packs are made again, the old shown until
 * the new is in. What was read from the old packs (kerbs, surfaces and furniture; an isolated block's walls) goes, and
 * the edits keyed by index in them that the bake carried to the new numbering are this page's before a chunk is made
 * (src/editor/carry.ts).
 */
export async function reloadPacks(s: BakeSwap): Promise<void> {
  const h = host(), per = h.frame.chunksPerPack, t0 = performance.now();
  let lost: string[] = [];
  if (s.packs.length) {
    const kinds: LayerKind[] = s.kind === 'roads' ? ['roads', 'detail'] : ['walls'];
    // (the live preview's chunks back on the live packs first: src/editor/roadLive.ts)
    if (s.kind === 'roads') dropRoadLive();
    h.pool.flush();
    if (s.kind === 'roads') forgetRoadBits(); else await forgetWalls();
    if (s.edits) lost = takeCarried(s.edits.blocks);
    regenNow();
    for (const [i, j] of s.packs) {
      const [x0, y0] = h.frame.chunkBounds(i * per, j * per), [, , x1, y1] = h.frame.chunkBounds(i * per + per - 1, j * per + per - 1);
      h.streaming.refresh(kinds, x0, y0, x1, y1);
    }
    // (until they are made again, twenty seconds at most)
    await new Promise<void>((done) => {
      const tick = () => (h.streaming.idle() || performance.now() - t0 > 20000 ? done() : setTimeout(tick, 250));
      setTimeout(tick, 250);
    });
  }
  if (s.kind === 'roads') {
    await Promise.allSettled([roadIndex.loaded ? roadIndex.reload() : Promise.resolve(), reloadBaked()]);
    void import('./modules/cityRoads').then((m) => m.refreshGhosts());
  }
  const n = s.packs.length, what = s.kind === 'roads' ? 'The road edits are in the city' : 'The walls follow the edited roads';
  const kb = s.edits ? Object.keys(s.edits.blocks).length : 0, hand = s.edits?.byHand ?? 0;
  const things = s.kind === 'roads' ? 'kerbs, surfaces and furniture' : 'walls and gates';
  const carried = (kb ? `; edits in ${kb} block${kb === 1 ? '' : 's'} moved to the new numbers of their ${things}` : '')
    + (hand ? `; ${hand} edit${hand === 1 ? ' has' : 's have'} nothing to go to and ${hand === 1 ? 'is' : 'are'} left out (pipeline/cache/bake/edits-by-hand.json)` : '')
    + (lost.length ? `; edits of the city's ${things} made here since Save in ${lost.join(' ')} were on the old numbers: make them again` : '');
  useEditor.getState().setStatus(`${what}: ${n} pack${n === 1 ? '' : 's'} loaded again in ${((performance.now() - t0) / 1000).toFixed(1)} s${carried}`);
}
onSwap((s) => { void reloadPacks(s); });
// (a page that did not start the bake hears of its swaps too, or its next Save writes the kerbs' old numbers: asked
// every 10 s; while a bake runs it asks every 3 s)
if (SERVED) setInterval(() => { if (!currentBake()?.running) void bakeStatus(); }, 10000);

// (no key reaches the editor or the game while it reloads)
addEventListener('keydown', (e) => { if (reloading) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });

/** the veil over Clay and the view while the city reloads */
export function ReloadVeil() {
  const r = useReloading();
  if (!r.reloading) return null;
  const stop = (e: { stopPropagation(): void; preventDefault(): void }) => { e.stopPropagation(); e.preventDefault(); };
  return (
    <div className="reload-veil" role="alert" aria-busy="true" onPointerDown={stop} onPointerUp={stop} onClick={stop} onWheel={(e) => e.stopPropagation()} onContextMenu={stop}>
      <div className="reload-card">
        <span className="reload-spin" aria-hidden="true" />
        <span>Reloading the city{r.left ? ` · ${r.left} chunk${r.left === 1 ? '' : 's'} to go` : '…'}</span>
      </div>
    </div>
  );
}
