// "Open in Blender" for the editor's custom models (the canvas's right-click on a hand-built landmark or a placed asset
// with a model file): the dev server starts Blender on this machine (tools/vite.world.ts POST /__blender, which runs
// tools/blender/open.py). A hand-built landmark is built there by its own script with the edits made to it before, and
// Ctrl+S in Blender saves the new edits (blender/landmarks/edits) and the game's model; a library model is imported. A
// static build has no dev server, and the item says so.
import { MENU_ITEM, type MenuActionItem } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { SERVED } from '../core/served';

/** what is opened: a hand-built landmark by its id, or a model file by its url */
export type BlenderTarget = { landmark: string } | { url: string };

export async function openInBlender(t: BlenderTarget, name: string): Promise<void> {
  const st = useEditor.getState();
  // (a model's url as the dev server serves it, without the build's base: /edits/assets/x.glb, /src/...)
  const q = 'landmark' in t ? `landmark=${encodeURIComponent(t.landmark)}`
    : `url=${encodeURIComponent('/' + new URL(t.url, location.href).pathname.slice(import.meta.env.BASE_URL.length).replace(/^\/+/, ''))}`;
  st.setStatus(`Opening ${name} in Blender…`);
  try {
    const r = await fetch(`/__blender?${q}`, { method: 'POST' });
    // (a dev server started before the endpoint existed answers an empty 404: it has to be restarted)
    if (!r.ok) throw new Error((await r.text()) || `this dev server (port ${location.port}) was started before Open in Blender existed: restart it`);
    const { file } = await r.json() as { file: string };
    useEditor.getState().setStatus(`${name} opens in Blender (${file})${'landmark' in t ? ': Ctrl+S there saves your edits to the game; reload to see them' : ''}`);
  } catch (e) {
    useEditor.getState().setStatus(`Not opened in Blender: ${e instanceof Error ? e.message : String(e)}`);
  }
  setTimeout(() => { if (/in Blender/.test(useEditor.getState().status)) useEditor.getState().setStatus(''); }, 8000);
}

/** the menu's row: `target` what to open, or the reason it cannot be */
export function blenderItem(target: BlenderTarget | string, name: string): MenuActionItem {
  const why = typeof target === 'string' ? target : !SERVED ? 'Needs the dev server, which starts Blender' : undefined;
  return {
    kind: MENU_ITEM.ACTION, id: 'open-in-blender', label: 'Open in Blender', icon: 'load',
    ...(why ? { disabled: why } : {}),
    run: () => { if (typeof target !== 'string') void openInBlender(target, name); },
  };
}
