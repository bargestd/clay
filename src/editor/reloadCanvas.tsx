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
import { reloadBaked } from './bake';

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
