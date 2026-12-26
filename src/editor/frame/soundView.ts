// How sound is drawn over the view while editing (Debug, Sound; ⇧L): what is kept in this browser. The drawing is
// src/editor/modules/sound.tsx.
import { create } from 'zustand';

export interface SoundView {
  on: boolean;
  /** every sound, or the picked one */
  which: 'all' | 'picked';
  shape: 'domes' | 'rings';
  colour: 'loudness' | 'kind';
}
const KEY = 'accra.soundView.v1';
const first: SoundView = { on: false, which: 'all', shape: 'domes', colour: 'loudness' };
const load = (): SoundView => { try { return { ...first, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundView>) }; } catch { return first; } };
export const useSoundView = create<SoundView & { put(p: Partial<SoundView>): void }>((set, get) => ({
  ...load(),
  put(p) {
    set(p);
    const { put: _p, ...keep } = get();
    try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* private mode */ }
  },
}));
