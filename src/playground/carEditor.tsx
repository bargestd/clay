// The editor's own vehicle window on the interiors page (playground/interiors.html): the same parts, panels and cutting tools as in the editor, not a copy of them
// (Kobina, 31 Dec 2026: "add the parts and cutting out tools to the playground"), over a host that has only what the window asks for. Save here writes the marks of the
// cars changed and nothing else of the world (POST /__carmarks, tools/vite.cars.ts), and has each cut again by them at once.
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { bootstrapScene } from '@sculptor/state/bootstrap';
import { useEditor } from '@sculptor/state/store';
import { ContextMenuHost } from '@sculptor/ui/ContextMenu';
import { QuickMenuHost } from '../editor/ui/QuickMenu';
import { registerAccra } from '../editor/accra';
import { saveAll } from '../editor/actions';
import { setHost, type EditorHost } from '../editor/host';
import { registerAccraIcons } from '../editor/icons';
import { carEditsModule, carRecord } from '../editor/modules/carEdits';
import { installSync } from '../editor/sync';
import { openVehicles, VehiclesModal } from '../editor/ui/VehiclesLibrary';
import type { Quality } from '../core/quality';
import { CARS } from '../npc/carEdits';
import '@sculptor/styles.css';
import '../editor/editor.css';

export interface CarPage {
  q: Quality; canvas: HTMLCanvasElement; camera: THREE.PerspectiveCamera;
  /** the page's own drawing stopped while the window covers it */
  hold(on: boolean): void;
  /** these cars have been cut again */
  cut(ids: string[]): void;
}
type Marks = Record<string, unknown>;
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** the window ready to open; `open(slot)` opens it on a vehicle of the pack */
export async function start(p: CarPage): Promise<{ open(slot: number): void; save(): Promise<void>; marks(): Marks }> {
  const world = await fetch(`${import.meta.env.BASE_URL}edits/world.json`, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(`the world's edits: HTTP ${r.status}`); return r.json() as Promise<{ settings: Record<string, Marks> }>; });
  /** the marks as the file has them, as far as this page knows */
  let read: Marks = { ...world.settings[CARS] };
  const marks = (): Marks => carRecord(useEditor.getState().entities[CARS]);
  const saveAlone = async (): Promise<void> => {
    const st = useEditor.getState(), now = marks(), had = st.dirty, was: Marks = {}, set: Marks = {};
    for (const k of new Set([...Object.keys(read), ...Object.keys(now)])) if (!same(read[k], now[k])) { was[k] = read[k] ?? null; set[k] = now[k] ?? null; }
    const done = (): void => { read = { ...now }; useEditor.setState((x) => ({ dirty: Math.max(0, x.dirty - had) })); };
    if (!Object.keys(set).length) { done(); return; }
    st.setStatus('Saving, and cutting the car again\u2026');
    const r = await fetch('/__carmarks', { method: 'POST', body: JSON.stringify({ was, set }) });
    if (!(r.headers.get('content-type') ?? '').includes('json')) throw new Error('this server cannot save marks. Start the interiors page\u2019s own again');
    const got = await r.json() as { cut?: string[]; saved?: boolean; error?: string };
    // (saved, and then not cut: the marks are in the file all the same)
    if (r.ok || got.saved) done();
    if (!r.ok) { if (got.saved) { useEditor.getState().setStatus(`Saved, but not cut again: ${got.error}`); return; } throw new Error(got.error); }
    p.cut(got.cut ?? []);
    useEditor.getState().setStatus('Saved, and cut again. Close to see it');
  };
  const none = (): void => {};
  setHost({
    dataRoot: `${import.meta.env.BASE_URL}data/v1/`, q: p.q, canvas: p.canvas, camera: p.camera, hold: (_why: string, on: boolean) => p.hold(on), saveAlone,
    // (nothing of the world but the marks is this page's to write)
    worldEdits: { data: world, put: none, set: none, edit: none, file: { back: 0, behind: false } }, cityEdits: { file: { back: 0, behind: false } }, setTerrain: none, setFrameHook: none, pick: () => null,
  } as unknown as EditorHost);
  registerAccraIcons();
  registerAccra(carEditsModule());
  bootstrapScene();
  useEditor.getState().setEditing(true);
  installSync();
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || !document.querySelector('.veh-win') || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return;
    const s = useEditor.getState(), k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); } else if (k === 'y') { e.preventDefault(); s.redo(); } else if (k === 's') { e.preventDefault(); if (s.dirty) void saveAll(); }
  });
  addEventListener('beforeunload', (e) => { if (useEditor.getState().dirty) e.preventDefault(); });
  const box = document.createElement('div');
  document.body.appendChild(box);
  createRoot(box).render(<><VehiclesModal /><ContextMenuHost /><QuickMenuHost /></>);
  return { open: openVehicles, save: saveAll, marks };
}
