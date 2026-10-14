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
      useEditor.getState().setStatus(city === 'file' && world === 'file'
        ? 'Saved to public/edits (city-edits.json, world.json)'
        : 'Saved in this browser (Files downloads them)');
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

/** fly the camera to frame the selection (F); false when nothing selected has a place */
export function flyToSelection(): boolean {
  const s = useEditor.getState();
  const all = new THREE.Box3();
  for (const id of s.selectedIds) {
    const e = s.entities[id];
    if (e && moduleOf(e)?.bounds?.(e, box) && !box.isEmpty()) all.union(box);
  }
  if (all.isEmpty()) return false;
  all.getCenter(centre);
  all.getSize(size);
  const r = Math.max(size.x, size.z, size.y * 1.5, 30);
  host().flyTo(centre.x, -centre.z, r * 0.9 + size.y, r * 1.6);
  return true;
}
