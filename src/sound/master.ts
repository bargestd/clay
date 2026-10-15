// The game's sound as a whole, on or off for whoever is playing (the status bar's speaker): the ambience
// (src/sound/ambience.ts) and the street life's horns (src/npc/horn.ts) listen to it. Kept in this browser (a viewer's
// own setting, not the world's: the world's Sound row is that).
let on = (() => { try { return localStorage.getItem('accra.sound') !== 'off'; } catch { return true; } })();
const subs = new Set<(on: boolean) => void>();

export const soundOn = (): boolean => on;

export function setSoundOn(v: boolean): void {
  if (v === on) return;
  on = v;
  try { localStorage.setItem('accra.sound', v ? 'on' : 'off'); } catch { /* private window */ }
  for (const f of subs) f(v);
}

/** told when it changes; returns what stops it telling */
export function onSoundOn(f: (on: boolean) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}
