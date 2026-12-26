// What is typed in the search over a document's list (DocShell.tsx draws the field, each list looks here for what to keep).
import { useContext } from 'react';
import { create } from 'zustand';
import { KitCtx } from '../ui/dockFloat';

export const useFind = create<{ q: Readonly<Record<string, string>> }>(() => ({ q: {} }));
export const setFind = (id: string, q: string) => useFind.setState((s) => ({ q: { ...s.q, [id]: q } }));
/** whether a name has every word typed in the search of the document's list (nothing typed: every name); `id` where it is
 *  asked from outside the document's own panes */
export const useKeeps = (id?: string): ((...text: (string | undefined)[]) => boolean) => {
  const kit = useContext(KitCtx).id;
  const words = useFind((s) => s.q[id ?? kit] ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (...text) => { const hay = text.join(' ').toLowerCase(); return words.every((w) => hay.includes(w)); };
};
/** "Vehicles · 40" as its name and its count */
export const counted = (title: string): { name: string; count?: string } => {
  const m = /^(.*) · ([\d,]+)$/.exec(title);
  return m ? { name: m[1], count: m[2] } : { name: title };
};
