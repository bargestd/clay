// What differs by where the editor runs goes through here (docs/research/studio D7): it asks what can be done, never what it runs on.
// What stands: the dev server, clay-host (wasm/clay-host), a page with no server, and the desktop apps (apps/desktop), which open
// clay-host's page in a window of their own and say so (`__clayShell`). Their dialogs and menus are theirs: the page is only sent to a project.
import { SERVED } from '../core/served';

export interface FileChange { url: string; gone: boolean }
export interface PlatformHost {
  readonly kind: 'web' | 'electron' | 'tauri';
  /** folders: one can be opened from the page. watch: files that change on the disk are told of. bake: the tools that bake can be started. code: help while a script is written. live: several can work
   *  on a project at once */
  readonly can: Readonly<Record<'folders' | 'watch' | 'bake' | 'live' | 'code', boolean>>;
  /** the city is here to be opened: not in the desktop apps */
  readonly city: boolean;
  readonly files: {
    /** told of the files that change under a project's folder and the engine's own (null: the city's). Returns how to stop; nothing where it cannot */
    watch(project: string | null, f: (c: FileChange[]) => void): () => void;
  };
}
let asked: Promise<PlatformHost> | null = null;
export const platform = (): Promise<PlatformHost> => (asked ??= ask());

async function ask(): Promise<PlatformHost> {
  // (the dev server answers any address with its page: only an answer in JSON is clay-host's)
  const r = SERVED ? await fetch('/__clay', { cache: 'no-store' }).catch(() => null) : null;
  const said = r?.ok && r.headers.get('content-type')?.includes('json') ? await r.json() as { can: { watch: boolean; bake: boolean; live?: boolean; code?: boolean }; city: boolean } : null;
  const can = { folders: 'showDirectoryPicker' in globalThis, watch: said?.can.watch ?? false, bake: said?.can.bake ?? SERVED, live: said?.can.live ?? false, code: said?.can.code ?? false };
  const shell = (globalThis as { __clayShell?: unknown }).__clayShell;
  return {
    kind: shell === 'electron' || shell === 'tauri' ? shell : 'web', can, city: said?.city ?? true,
    files: {
      watch(project, f) {
        if (!can.watch) return () => {};
        const news = new EventSource(`/__watch${project ? `?p=${encodeURIComponent(project)}` : ''}`);
        news.addEventListener('files', (e) => f(JSON.parse((e as MessageEvent<string>).data) as FileChange[]));
        return () => news.close();
      },
    },
  };
}
