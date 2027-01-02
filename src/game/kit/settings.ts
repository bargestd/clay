// The player's own settings (the sound's levels, how fast they look round, how often the game saves itself), kept in this
// browser. A system says what it has with `defineSetting` and is told of a change; a panel's slider, switch or choice shows
// one by its key ("set:volume.effects", src/game/kit/screens.ts), and the command line sets it (`set volume.effects 0.5`).
// Not the world's values, which a graph sets (src/game/params.ts): these belong to whoever is playing.
//
// Cost: nothing a frame; a read is a map lookup.
export interface Setting {
  key: string; label: string; doc: string;
  kind: 'slider' | 'switch' | 'choice';
  /** a switch is 0 or 1; a choice, which of its options */
  def: number; min?: number; max?: number; step?: number; unit?: string;
  options?: string[];
}
const KEY = 'accra.settings';
const kept: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } })();
const defs = new Map<string, Setting>();
const hears = new Map<string, Set<(v: number) => void>>();
const subs = new Set<() => void>();
let version = 0;

export const settings = (): Setting[] => [...defs.values()];
export const settingOf = (key: string): Setting | undefined => defs.get(key);
export const settingsVersion = (): number => version;
export function onSettings(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }

export function defineSetting(s: Setting, apply?: (v: number) => void): void {
  defs.set(s.key, s);
  if (apply) onSetting(s.key, apply);
}
/** told of the setting now and at each change */
export function onSetting(key: string, f: (v: number) => void): () => void {
  let set = hears.get(key);
  if (!set) hears.set(key, (set = new Set()));
  set.add(f);
  f(setting(key));
  return () => { set.delete(f); };
}
export const setting = (key: string): number => kept[key] ?? defs.get(key)?.def ?? 0;
export function setSetting(key: string, v: number): boolean {
  const s = defs.get(key);
  if (!s || !Number.isFinite(v)) return false;
  const x = s.kind === 'switch' ? +(v > 0.5) : s.kind === 'choice' ? Math.max(0, Math.min((s.options?.length ?? 1) - 1, Math.round(v))) : Math.max(s.min ?? 0, Math.min(s.max ?? 1, v));
  if (x === setting(key)) return true;
  if (x === s.def) delete kept[key]; else kept[key] = x;
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private window */ }
  version++;
  for (const f of hears.get(key) ?? []) f(x);
  for (const f of subs) f();
  return true;
}

const level = (key: string, label: string, doc: string): Setting => ({ key, label, doc, kind: 'slider', def: 1, min: 0, max: 1, step: 0.05 });
defineSetting(level('volume.all', 'All sound', 'how loud everything is'));
defineSetting(level('volume.effects', 'Engines and effects', 'engines, tyres, crashes, footsteps'));
defineSetting(level('volume.world', 'The world', 'wind, sea, markets and every sound placed'));
defineSetting(level('volume.music', 'Music', 'the music that plays in the world'));
defineSetting({ ...level('volume.radio', 'Radio', 'the radio of what you drive, and those that pass'), def: 0.8 });
defineSetting({ ...level('volume.menus', 'Menus', 'the small sounds of the menus and the map'), def: 0.5 });
defineSetting({ key: 'radio.on', label: 'Radio on when you get in', doc: 'the radio plays as soon as you are in a vehicle; off, it waits until you turn it on', kind: 'switch', def: 1 });
defineSetting({ key: 'radio.order', label: 'My music plays', doc: 'the order of your own songs on their station', kind: 'choice', def: 0, options: ['Shuffled', 'In order'] });
/** what a kind of sound is played at: all sound and its own */
export const levelOf = (kind: 'effects' | 'world' | 'music' | 'menus'): number => (kind === 'effects' && still ? 0 : setting('volume.all') * setting(`volume.${kind}`));
/** a radio is music, with a knob of its own */
export const radioLevel = (): number => levelOf('music') * setting('volume.radio');
/** a menu is up: the engines and effects of a game that stands still are not heard */
let still = false;
export function hushEffects(on: boolean): void { still = on; for (const f of hears.get('volume.effects') ?? []) f(setting('volume.effects')); }
/** told when any level is changed */
export function onLevels(f: () => void): void { for (const k of ['all', 'effects', 'world', 'music', 'radio', 'menus']) onSetting(`volume.${k}`, f); }
defineSetting({ key: 'look.speed', label: 'Looking round', doc: 'how far the view turns for a move of the mouse or the stick', kind: 'slider', def: 1, min: 0.2, max: 3, step: 0.05 });
defineSetting({ key: 'look.flip', label: 'Look up by pulling back', doc: 'up and down the other way about', kind: 'switch', def: 0 });
defineSetting({ key: 'save.every', label: 'Save by itself', doc: 'how often the game keeps itself in its own slot', kind: 'choice', def: 2, options: ['Never', 'Every 2 minutes', 'Every 5 minutes', 'Every 15 minutes'] });
