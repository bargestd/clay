// What the running plugins have put in that is looked up while the editor is open: their panels, and what files they read.
import { create } from 'zustand';
import type { Running } from '../../plugin/run';

export interface Importer { p: Running; name: string; ends: string[]; run: string }
/** what the running plugins have put in that is looked up while the editor is open. `n`: goes up when what a plugin shows may be another */
export const useParts = create<{ panels: Record<string, { p: Running; run: string }>; importers: Record<string, Importer>; n: Record<string, number> }>(() => ({ panels: {}, importers: {}, n: {} }));
export const renew = (p: Running): void => useParts.setState((s) => ({ n: { ...s.n, [p.file.id]: (s.n[p.file.id] ?? 0) + 1 } }));
/** a file some plugin reads: taken by it, and true; or false, and it is for Clay */
export async function takeFile(f: File): Promise<boolean> {
  const i = Object.values(useParts.getState().importers).find((x) => x.ends.some((e) => f.name.toLowerCase().endsWith(e)));
  if (!i) return false;
  if (f.size > 64e6) throw new Error('it is over 64 MB');
  const bytes = new Uint8Array(await f.arrayBuffer());
  await i.p.run(i.run, { name: f.name, bytes, text: new TextDecoder().decode(bytes) });
  renew(i.p);
  return true;
}
/** what the Import buttons take, the plugins' among them */
export const useAccepts = (): string => useParts((s) => ['.glb', '.gltf', ...Object.values(s.importers).flatMap((i) => i.ends)].join());
