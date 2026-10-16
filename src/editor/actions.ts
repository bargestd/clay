// The editor's verbs that span modules: save everything into the world data, download the edit files, fly to the
// selection.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { accraModules, moduleOf } from './accra';
import { saveLayout } from './layout';
import { host } from './host';

let saving: Promise<void> | null = null;

/** Save (Ctrl+S): each module writes its state into the edit files, then both files go to public/edits on the dev
 *  server (or this browser's storage on a static build). The blocks' buildings and plants are rebuilt merged, as the
 *  game draws them, from the saved edits. */
export function saveAll(): Promise<void> {
  if (saving) return saving;
  const s = useEditor.getState();
  const h = host();
  s.setStatus('Saving…');
  saving = (async () => {
    try {
      for (const m of accraModules()) m.save?.();
      saveLayout(useEditor.getState().entities);
      const [city, world] = await Promise.all([h.cityEdits.save(), h.worldEdits.save()]);
      useEditor.getState().markSaved();
      const after = accraModules().map((m) => m.saved?.(city) ?? '').join('');
      useEditor.getState().setStatus((city === 'file' && world === 'file'
        ? 'Saved to public/edits (city-edits.json, world.json)'
        : 'Saved in this browser (Files downloads them)') + after);
    } catch (e) {
      console.error('save', e);
      useEditor.getState().setStatus(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      saving = null;
      setTimeout(() => { if (useEditor.getState().status.startsWith('Saved')) useEditor.getState().setStatus(''); }, 6000);
    }
  })();
  return saving;
}

/** the world edits as Save would write them, without writing them (scripted checks: a reload from this browser's copy) */
export function snapshot(): string {
  for (const m of accraModules()) m.save?.();
  saveLayout(useEditor.getState().entities);
  return host().worldEdits.json();
}

/** Export GLB (Clay's): the isolated blocks, or the block in the middle of the view (src/editor/exportGlb.ts) */
export function exportGlb(): void {
  const s = useEditor.getState();
  s.setStatus('Exporting GLB…');
  import('./exportGlb').then((m) => m.exportBlocksGlb())
    .then((name) => useEditor.getState().setStatus(`Exported ${name}: import it back (Assets → Import) and it stands where it came from`))
    .catch((e: unknown) => { console.error('export', e); useEditor.getState().setStatus(`Not exported: ${e instanceof Error ? e.message : String(e)}`); });
}

/** Open (Clay's project Load): a world file chosen from disk becomes the world edits, saved as Save saves them, and
 *  the page loads again on it */
export function openWorld(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text()) as { v?: number; settings?: unknown; blocks?: unknown; landmarks?: unknown };
      if (j.v !== 1 || typeof j.settings !== 'object' || typeof j.blocks !== 'object') throw new Error('not a world file (world.json)');
      if (!confirm(`Open ${f.name}? It replaces the world edits (saved as Save saves them), and the page loads again.`)) return;
      const h = host();
      h.worldEdits.data = { ...(j as typeof h.worldEdits.data), v: 1, landmarks: (j.landmarks as typeof h.worldEdits.data.landmarks) ?? {} };
      await h.worldEdits.save();
      location.reload();
    } catch (e) {
      useEditor.getState().setStatus(`Not opened: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  input.click();
}

/** both edit files, as downloads */
export function downloadAll(): void {
  for (const m of accraModules()) m.save?.();
  const h = host();
  h.cityEdits.download();
  h.worldEdits.download();
}

const box = new THREE.Box3();
const centre = new THREE.Vector3();
const size = new THREE.Vector3();

/** fly the camera to frame the selection (Ctrl or Cmd with Shift+0, the Frame button); false when nothing selected has a place */
export function flyToSelection(): boolean {
  return flyToEntities(useEditor.getState().selectedIds);
}

/** fly the camera to frame these rows (a group: what it holds); false when none has a place */
export function flyToEntities(ids: readonly string[]): boolean {
  const s = useEditor.getState();
  const all = new THREE.Box3();
  const kids = new Map<string, string[]>();
  for (const e of Object.values(s.entities)) if (e.parentId) { let k = kids.get(e.parentId); if (!k) kids.set(e.parentId, (k = [])); k.push(e.id); }
  const visit = (id: string, depth: number) => {
    const e = s.entities[id];
    if (!e || depth > 12) return;
    if (moduleOf(e)?.bounds?.(e, box) && !box.isEmpty()) { all.union(box); return; }
    for (const c of kids.get(id) ?? []) visit(c, depth + 1);
  };
  for (const id of ids) visit(id, 0);
  if (all.isEmpty()) return false;
  all.getCenter(centre);
  all.getSize(size);
  const r = Math.max(size.x, size.z, size.y * 1.5, 30);
  host().flyTo(centre.x, -centre.z, r * 0.9 + size.y, r * 1.6);
  return true;
}
