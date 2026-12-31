// The desktop app's new versions, as the editor shows them: fetched and checked by clay-host (wasm/clay-host update.rs), put in place when
// Clay is closed, or at once from the button in the bar. In a browser there is nothing of it.
import { create } from 'zustand';
import { useEffect } from 'react';
import { useEditor } from '@sculptor/state/store';
import { platform } from '../platform';
import { saveAll } from './actions';
import { useRoom } from './live/room';
import { menuAt } from './ui/dockFloat';
import { tipAttrs } from './ui/ToolTip';

interface Said { can: boolean; now: string; stage: 'idle' | 'looking' | 'none' | 'getting' | 'ready' | 'failed'; why: string; version: string; notes: string; got: number; size: number; auto: boolean }
export const useUpdate = create<{ said: Said | null }>(() => ({ said: null }));
const say = (t: string) => useEditor.getState().setStatus(t);
async function ask(o?: object): Promise<Said> {
  const r = await fetch('/__update', o ? { method: 'POST', body: JSON.stringify(o) } : { cache: 'no-store' });
  if (!r.ok) throw new Error(await r.text() || `Clay said ${r.status}`);
  const said = await r.json() as Said;
  useUpdate.setState({ said });
  return said;
}
/** asked for by hand: what comes of it is said */
export async function lookForUpdate(): Promise<void> {
  try {
    let s = await ask({ do: 'look' });
    for (; s.can && (s.stage === 'looking' || s.stage === 'getting'); s = await ask()) {
      say(s.stage === 'looking' ? 'Looking for a newer Clay…' : `Getting Clay ${s.version}: ${Math.round(100 * s.got / Math.max(1, s.size))}%`);
      await new Promise((r) => setTimeout(r, 700));
    }
    say(!s.can ? s.why : s.stage === 'ready' ? `Clay ${s.version} is ready: it is put in place when you close Clay` : s.stage === 'failed' ? `No update could be had: ${s.why}` : `Clay ${s.now} is the newest`);
  } catch (e) { say(e instanceof Error ? e.message : String(e)); }
}
export const autoUpdate = (on: boolean): void => { void ask({ do: 'auto', on }).catch((e: Error) => say(e.message)); };
async function restart(): Promise<void> {
  await saveAll();
  if (!useRoom.getState().on && useEditor.getState().dirty) { say('What is here could not be saved, so Clay was not restarted'); return; }
  await ask({ do: 'restart' }).catch((e: Error) => say(e.message));
}
export function UpdateReady() {
  const s = useUpdate((u) => u.said);
  useEffect(() => {
    let t = 0, gone = false;
    const look = async () => { if ((await platform()).kind === 'web' || gone) return; const n = await ask().catch(() => null); if (!gone) t = window.setTimeout(() => void look(), n && !n.can ? 3.6e6 : n?.stage === 'getting' || n?.stage === 'looking' ? 5000 : 60000); };
    void look();
    return () => { gone = true; clearTimeout(t); };
  }, []);
  if (s?.stage !== 'ready') return null;
  return <button type="button" className="fr-update" aria-haspopup="menu" {...tipAttrs({ name: `Clay ${s.version} is ready`, hint: s.notes || 'It is put in place when you close Clay' })}
    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menuAt([{ id: 'update', label: `Clay ${s.version}`, items: [
      { id: 'now', kind: 'action', label: 'Save, restart and update', icon: 'reload', run: () => void restart() },
      { id: 'later', kind: 'action', label: 'Update when I close Clay', icon: 'x', run: () => say(`Clay ${s.version} is put in place when you close Clay`) },
    ] }], { x: Math.round(r.left), y: Math.round(r.bottom + 4) }); }}>Update</button>;
}
