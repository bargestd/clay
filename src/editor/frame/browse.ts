// What the Assets and Sounds windows list, and what is searched, chosen and picked in each (drawn by ./Browser.tsx).
import type { ComponentType } from 'react';
import { create } from 'zustand';
import type { Wide } from './prefs';

/** a button of the preview's; `off`: why it cannot be pressed now */
export interface Act { label: string; icon: string; run(): void; title?: string; off?: string | false }

export interface BrowseItem {
  /** also what a drag into the view carries (src/editor/modules/assets.tsx placeAsset) */
  id: string;
  name: string;
  /** its category, at the left */
  cat: string;
  icon: string;
  /** a line about it, under its name at the right */
  note?: string;
  /** other words it is found by */
  words?: string;
  /** its tool is in hand with it */
  on?: boolean;
  /** why it cannot be placed */
  off?: string;
  /** put its tool in hand; false: it could not be */
  place(): boolean | void;
  /** what else can be done with it */
  acts?: Act[];
}
/** a category that draws itself: the people, the vehicles */
export interface BrowsePage { id: string; name: string; Component: ComponentType }

interface Looked { q: string; cat: string; at: string | null; count: number }
export const useBrowse = create<Record<Wide, Looked>>(() => ({
  assets: { q: '', cat: 'All', at: null, count: 0 }, sound: { q: '', cat: 'All', at: null, count: 0 },
}));
export const look = (w: Wide, p: Partial<Looked>): void => useBrowse.setState((s) => ({ [w]: { ...s[w], ...p } }));
