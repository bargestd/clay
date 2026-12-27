// Where the graphs name a thing (an area, a table, a panel), so its window can say who uses it: read from the graphs'
// files once when first asked for, and again when a graph is saved or a window opens.
import { useSyncExternalStore } from 'react';
import type { GraphFile } from '../../game/graph/types';

let graphs: GraphFile[] = [], asked = false, version = 0;
const subs = new Set<() => void>();
export async function readUses(): Promise<void> {
  asked = true;
  const r = await fetch('/__graphs').catch(() => null);
  if (!r?.ok) return;
  graphs = ((await r.json()) as { graph?: GraphFile }[]).flatMap((x) => (x.graph ? [x.graph] : []));
  version++;
  for (const f of subs) f();
}
const useUses = (): number => useSyncExternalStore((f) => { subs.add(f); if (!asked) void readUses(); return () => { subs.delete(f); }; }, () => version);
const naming = (input: string, name: string): string[] => { useUses(); return graphs.filter((g) => g.nodes.some((n) => n.in?.[input] === name)).map((g) => g.title ?? g.graph); };   // eslint-disable-line react-hooks/rules-of-hooks
export const usesArea = (name: string): string[] => naming('area', name);
export const usesTable = (id: string): string[] => naming('table', id);
export const usesPanel = (id: string): string[] => naming('panel', id);
