// Files that change on the disk show by themselves (docs/research/studio D7): clay-host says which (wasm/clay-host watch.rs), and the
// thing that shows one is made again from it. The dev server has no such news, and nothing is asked of it. A file that cannot be read
// leaves what was there.
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { useEditor } from '@sculptor/state/store';
import { project } from '../data/project';
import { platform, type FileChange } from '../platform';
import { renewLoaded } from '../render/ktx2';
import { renewTexture } from '../render/renewTexture';
import { forgetTaken } from './frame/Pic';
import { host } from './host';

/** what this page has just written itself: it shows that already */
const mine = new Map<string, number>();
export const wroteFile = (url: string): void => { mine.set(new URL(url, location.href).pathname, Date.now()); };
const isMine = (url: string): boolean => { const t = mine.get(url); mine.delete(url); return t !== undefined && Date.now() - t < 10000; };

async function show(c: FileChange): Promise<boolean> {
  if (/\.(ktx2|png|jpe?g|webp|avif)$/i.test(c.url)) return await renewLoaded(host().renderer, c.url) + await renewTexture(host().scene, c.url) > 0;
  if (!/\.(glb|gltf)$/i.test(c.url)) return false;
  const def = assetStore.list().find((d) => d.kind === 'gltf' && d.url && new URL(d.url, location.href).pathname === c.url);
  if (!def || !(await (await host().placedAssets()).renew(def.id, `${c.url}?v=${Date.now()}`))) return false;
  forgetTaken(`asset:${def.id}`);
  return true;
}

let on = false;
export async function watchFiles(): Promise<void> {
  if (on) return;
  on = true;
  let last = Promise.resolve();
  (await platform()).files.watch(project().id || null, (all) => {
    for (const c of all) { const f = /\/scripts\/((?:[^/]+\/)*[^/]+\.(?:js|rs|zig|cpp|wasm))$/.exec(c.url)?.[1]; if (f) void import('./scripts/play').then((m) => m.scriptChanged(f)); }
    const plugs = all.flatMap((c) => /\/plugins\/((?:[^/]+\/)?[^/]+)$/.exec(c.url)?.[1] ?? []);
    if (plugs.length) void import('./plugins/store').then((m) => m.pluginsChanged(plugs));
    const files = all.filter((c) => !c.gone && !isMine(c.url));
    last = last.then(async () => {
      const shown: string[] = [];
      for (const c of files) if (await show(c).catch(() => false)) shown.push(decodeURIComponent(c.url.split('/').pop()!));
      if (shown.length) useEditor.getState().setStatus(`${shown.length > 3 ? `${shown.length} files` : shown.join(', ')} changed on the disk: shown as ${shown.length > 1 ? 'they are' : 'it is'} now`);
    });
  });
}
