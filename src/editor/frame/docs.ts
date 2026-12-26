// The open documents, a tab each in the top bar (Kobina, 26 Dec 2026: every editor in the one frame): the city, always
// the first, then a model, a vehicle, the people, the blocks. An editor's host says it is open with `useDoc`, which gives
// back whether it is the one in front; one that is not is out of sight, holds no keys and lets go of the game. What is
// open is each editor's own store's to say; here is only the order of the tabs and which is in front.
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import type { DockKit } from '../ui/dockFloat';
import { closeModal } from './prefs';

export const CITY = 'city';
export interface DocTab {
  id: string;
  title: string;
  icon: string;
  dirty?: boolean;
  /** its dock, for the Clay menu's Dock tabs and the list's key */
  kit?: DockKit;
  /** it has its own undo, redo and Save (put in the top bar by DocShell); without, the city's are its own */
  own?: boolean;
  /** closed, or first brought to the front and asked what to do with what is not saved */
  close(): void;
}

export const useDocs = create<{ tabs: DocTab[]; front: string;
  /** the places in the top bar for a document's own buttons (null: no top bar on this page, as in Adam's sandbox) */
  bar: HTMLElement | null }>(() => ({ tabs: [], front: CITY, bar: null }));

// (what is open over the city, Assets or Sounds, is not left behind a document that comes to the front: it would hold the keys)
useDocs.subscribe((s, was) => { if (s.front !== was.front && s.front !== CITY) closeModal(); });

/** the document in front, or null for the city */
export const frontDoc = (): DocTab | null => { const s = useDocs.getState(); return s.tabs.find((t) => t.id === s.front) ?? null; };

let frameKey: (e: KeyboardEvent) => boolean = () => false;
/** the frame's own keys (the list, Settings), given by the top bar */
export const setFrameKey = (f: (e: KeyboardEvent) => boolean): void => { frameKey = f; };
/** a press that is not the document's: something is carried, a window of the frame is open, or it is the frame's key */
export const frameTakes = (e: KeyboardEvent): boolean => document.body.classList.contains('fr-carry') || frameKey(e);

export function bringFront(id: string): void {
  if (useDocs.getState().front !== id) useDocs.setState({ front: id });
}

/** an editor's tab while `tab` is given (null: it is shut); whether it is in front. Opening brings it there */
export function useDoc(id: string, tab: Omit<DocTab, 'id'> | null): boolean {
  const open = tab !== null;
  const close = useRef<() => void>(() => {});
  if (tab) close.current = tab.close;
  const title = tab?.title ?? '', icon = tab?.icon ?? '', dirty = !!tab?.dirty, kit = tab?.kit, own = tab?.own;
  useEffect(() => {
    if (!open) return;
    const t: DocTab = { id, title, icon, dirty, kit, own, close: () => close.current() };
    useDocs.setState((s) => ({ tabs: s.tabs.some((x) => x.id === id) ? s.tabs.map((x) => (x.id === id ? t : x)) : [...s.tabs, t] }));
  }, [id, open, title, icon, dirty, kit, own]);
  useEffect(() => {
    if (!open) return;
    const from = useDocs.getState().front;
    bringFront(id);
    return () => useDocs.setState((s) => {
      const tabs = s.tabs.filter((x) => x.id !== id);
      // (what it was opened from comes back to the front, or the city)
      return { tabs, front: s.front !== id ? s.front : tabs.some((x) => x.id === from) ? from : CITY };
    });
  }, [id, open]);
  return useDocs((s) => s.front === id) && open;
}
