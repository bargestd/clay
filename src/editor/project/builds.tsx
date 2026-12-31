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
interface Builds { aims: Aims | null; busy: TargetId | null; /** what came of the last one */ said: string; /** ... and which that was */ of: TargetId | null; pictures: Partial<Record<PictureId, string>>; wrong: Partial<Record<PictureId, string>> }
const useStore = create<Builds>(() => ({ aims: null, busy: null, said: '', of: null, pictures: {}, wrong: {} }));
/** a project of its own has builds: the city has not */
export const hasBuilds = (): boolean => !!project().id && !!game().scripts;
const post = async (what: string, body: object): Promise<Response> => {
  const r = await fetch(`${project().root}${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error('Clay did not answer');
  if (!r.ok) throw new Error(await r.text() || `it answered ${r.status}`);
  return r;
};
/** what a game shows of its own, and how each is kept: the same kind and at most this large, whatever was picked */
const PICTURES = {
  icon: { file: 'icon.png', name: 'Icon', type: 'image/png', note: 'In the browser’s tab, and on a phone’s Home Screen. Square is best. Clay’s own, until you pick one' },
  loading: { file: 'loading.jpg', name: 'Loading picture', type: 'image/jpeg', note: 'Fills the screen until the game is ready, with its name and a bar. Only the name and the bar, until you pick one' },
} as const;
export type PictureId = keyof typeof PICTURES;
async function fitted(id: PictureId, from: Blob): Promise<Blob> {
  const at = URL.createObjectURL(from), i = new Image();
  try {
    i.src = at;
    await i.decode().catch(() => { throw new Error('this browser cannot read that picture'); });
    // (an SVG may say no size)
    const w = i.naturalWidth || 512, h = i.naturalHeight || 512, c = document.createElement('canvas'), g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    if (id === 'icon') { const k = 512 / Math.max(w, h); c.width = c.height = 512; g.imageSmoothingQuality = 'high'; g.drawImage(i, (512 - w * k) / 2, (512 - h * k) / 2, w * k, h * k); }
    else { const k = Math.min(1, 1920 / Math.max(w, h)); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); g.imageSmoothingQuality = 'high'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); }
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('it could not be made smaller'))), PICTURES[id].type, 0.85));
  } finally { URL.revokeObjectURL(at); }
}
/** the picture there is, as something an <img> shows ('': none) */
async function look(id: PictureId): Promise<void> {
  const r = await fetch(`${project().root}${PICTURES[id].file}`, { cache: 'no-store' }).catch(() => null), b = r?.status === 200 ? await r.blob() : null, was = useStore.getState().pictures[id];
  useStore.setState((s) => ({ pictures: { ...s.pictures, [id]: b ? URL.createObjectURL(b) : '' } }));
  if (was) URL.revokeObjectURL(was);
}
async function picture(id: PictureId, from: Blob | null): Promise<void> {
  try {
    const r = await fetch(`${project().root}${PICTURES[id].file}`, from ? { method: 'POST', body: await fitted(id, from) } : { method: 'DELETE' });
    if (!r.ok) throw new Error(await r.text() || `it answered ${r.status}`);
    useStore.setState((s) => ({ wrong: { ...s.wrong, [id]: '' } }));
  } catch (e) { useStore.setState((s) => ({ wrong: { ...s.wrong, [id]: `Not changed: ${why(e)}` } })); }
  await look(id);
}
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
  useEffect(() => { if (here) for (const id of Object.keys(PICTURES) as PictureId[]) void look(id); }, [here]);
  const role = room.on ? room.people[room.me]?.role ?? '' : 'owner', sets = role === 'owner' || role === 'admin';
  return { targets: TARGETS.map((t) => ({ ...t, on: !!s.aims && t.id in s.aims, set: (v: boolean) => void aim(t.id, v) })), pictures: (Object.keys(PICTURES) as PictureId[]).map((id) => ({ id, name: PICTURES[id].name, note: s.wrong[id] || PICTURES[id].note, src: s.pictures[id] ?? '', set: (f: Blob | null) => void picture(id, f) })), busy: s.busy, said: s.said, of: s.of, sets, makes: role === 'owner', make: (t: TargetId) => void make(t) };
}
