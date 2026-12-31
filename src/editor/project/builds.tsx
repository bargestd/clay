// What this project is for, and its games made (Settings, Builds; docs/research/targets, step A). The targets and what each needs: src/data/targets.ts;
// what goes into a game: wasm/clay-host/src/export.rs, on either server.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { project, type ProjectFile } from '../../data/project';
import { TARGETS, targetsOf, type TargetId } from '../../data/targets';
import { saveAll } from '../actions';
import { game } from '../game';
import { host } from '../host';
import { useRoom } from '../live/room';

type Aims = NonNullable<ProjectFile['targets']>;
interface Builds { aims: Aims | null; busy: TargetId | null; /** what came of the last one */ said: string; /** ... and which that was */ of: TargetId | null }
const useStore = create<Builds>(() => ({ aims: null, busy: null, said: '', of: null }));
/** a project of its own has builds: the city has not */
export const hasBuilds = (): boolean => !!project().id && !!game().scripts;
const post = async (what: string, body: object): Promise<Response> => {
  const r = await fetch(`${project().root}${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error('Clay did not answer');
  if (!r.ok) throw new Error(await r.text() || `it answered ${r.status}`);
  return r;
};
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function aim(id: TargetId, on: boolean): Promise<void> {
  const was = useStore.getState().aims ?? {}, next = { ...was };
  if (on) next[id] = {}; else delete next[id];
  useStore.setState({ aims: next, said: '', of: null });
  try { await post('targets', next); } catch (e) { useStore.setState({ aims: was, said: `Not changed: ${why(e)}` }); }
}
async function make(target: TargetId): Promise<void> {
  if (useStore.getState().busy) return;
  useStore.setState({ busy: target, of: target, said: target === 'windows' ? 'Saving, then building. The first time takes some minutes: Electron’s files are fetched' : 'Saving, then building' });
  try {
    await saveAll();
    if (useEditor.getState().dirty) throw new Error('it could not be saved first');
    const { yaw, pitch } = host().cam, { x, y, z } = host().camera.position, r = await (await post('export', { target, start: { x, y, z, yaw, pitch } })).json() as { folder: string; files: number; bytes: number };
    useStore.setState({ said: `${r.files} files, ${(r.bytes / 1e6).toFixed(1)} MB, in ${r.folder}. It opens where you are looking from now` });
  } catch (e) { useStore.setState({ said: `Not built: ${why(e)}` }); }
  useStore.setState({ busy: null });
}

export function useBuilds() {
  const s = useStore(), room = useRoom(), [, no] = useState(0), here = hasBuilds();
  useEffect(() => {
    if (!here || s.aims) return;
    fetch(`${project().root}clay.project.json`, { cache: 'no-store' }).then((r) => r.json()).then((p: ProjectFile) => useStore.setState({ aims: p.targets ?? Object.fromEntries(targetsOf(p).map((t) => [t, {}])) }), () => no((n) => n + 1));
  }, [here]);
  const role = room.on ? room.people[room.me]?.role ?? '' : 'owner', sets = role === 'owner' || role === 'admin';
  return { targets: TARGETS.map((t) => ({ ...t, on: !!s.aims && t.id in s.aims, set: (v: boolean) => void aim(t.id, v) })), busy: s.busy, said: s.said, of: s.of, sets, makes: role === 'owner', make: (t: TargetId) => void make(t) };
}
