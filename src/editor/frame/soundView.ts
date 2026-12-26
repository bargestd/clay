// How sound is drawn over the view while editing (Debug, Sound; ⇧L): what is kept in this browser. The drawing is
// src/editor/modules/soundDomes.ts.
import { create } from 'zustand';

export interface SoundView {
  on: boolean;
  /** every sound, the picked one, or those that reach the listener */
  which: 'all' | 'picked' | 'heard';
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

/** What is heard while editing, not kept: a spot to listen from in place of the camera, and the sounds muted or heard
 *  alone. By a sound's own id, without its row's `snd:`. The game's own sound follows (host().ambience), and play never
 *  does: it is all let go when the editor shuts (src/editor/modules/soundDomes.ts). */
export interface Hear { ear: { x: number; z: number } | null; mute: readonly string[]; solo: readonly string[] }
const flip = (l: readonly string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
export const soundId = (id: string): string => (id.startsWith('snd:') ? id.slice(4) : id);
export const useHear = create<Hear & { stand(at: Hear['ear']): void; muteIt(id: string): void; soloIt(id: string): void; all(): void }>((set) => ({
  ear: null, mute: [], solo: [],
  stand: (ear) => set({ ear }),
  muteIt: (id) => set((s) => ({ mute: flip(s.mute, soundId(id)) })),
  soloIt: (id) => set((s) => ({ solo: flip(s.solo, soundId(id)) })),
  all: () => set({ mute: [], solo: [] }),
}));
/** whether a sound is kept quiet: muted, or another is heard alone ('' for the city's own and the weather) */
export const isQuiet = (id: string, s: Hear = useHear.getState()): boolean => { const k = soundId(id); return s.mute.includes(k) || (s.solo.length > 0 && !s.solo.includes(k)); };
