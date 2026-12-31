// The engine's packs a project has on (Settings, Packs; src/data/packs.ts). They are read as the page opens, so a change saves everything,
// writes the project's file and opens the project again where one is.
import { useEffect } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { PACKS, type PackId, type Packs } from '../../data/packs';
import { project, type ProjectFile } from '../../data/project';
import { saveAll } from '../actions';
import { host } from '../host';
import { useRoom } from '../live/room';
import { hasBuilds } from './builds';

const useStore = create<{ on: Packs | null; busy: boolean; said: string }>(() => ({ on: null, busy: false, said: '' }));
async function put(id: PackId, v: boolean): Promise<void> {
  const s = useStore.getState();
  if (s.busy) return;
  const next = { ...s.on };
  if (v) next[id] = {}; else delete next[id];
  useStore.setState({ busy: true, said: 'Saving, then opening the project again' });
  try {
    await saveAll();
    if (useEditor.getState().dirty) throw new Error('what you have done could not be saved first');
    const r = await fetch(`${project().root}packs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
    if (!r.ok) throw new Error(await r.text() || `Clay answered ${r.status}`);
    host().reloadHere(() => { /* the same page */ });
  } catch (e) { useStore.setState({ busy: false, said: `Not changed: ${e instanceof Error ? e.message : String(e)}` }); }
}
export function usePacks() {
  const s = useStore(), room = useRoom(), here = hasBuilds();
  useEffect(() => {
    if (here && !s.on) fetch(`${project().root}clay.project.json`, { cache: 'no-store' }).then((r) => r.json()).then((p: ProjectFile) => useStore.setState({ on: p.packs ?? {} }), () => useStore.setState({ said: 'The project’s file could not be read' }));
  }, [here, s.on]);
  const role = room.on ? room.people[room.me]?.role ?? '' : 'owner';
  return { packs: PACKS.map((p) => ({ ...p, on: !!s.on && p.id in s.on, set: (v: boolean) => void put(p.id, v) })), sets: !s.busy && !!s.on && (role === 'owner' || role === 'admin'), said: s.said };
}
