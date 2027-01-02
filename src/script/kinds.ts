// What stands in a world beside its placed models, as scripts find it and change it: lights, sounds, effects, texts, and whatever else has a
// script on it (by what was kept with that: src/data/worldEdits.ts Hook). A kind is a row of `elseOf`: which there are, and how what scripts
// changed is shown. What nobody changes is not touched, and ending puts it all back.
import type { FxPlace, Hook, SoundPlace } from '../data/worldEdits';
import type { Fx } from '../render/fx';
import type { GameLights } from '../render/lights/gameLights';
import type { Ambience } from '../sound/ambience';
import type { Labels, TextLabel } from '../ui/labels';
import { LIGHT, type Now, type Other, type Stage } from './run';

export interface World {
  data(): { readonly hooks?: Readonly<Record<string, Hook>>; readonly sounds?: readonly unknown[]; readonly fx?: readonly unknown[]; readonly texts?: readonly unknown[] };
  sounds?: Ambience | null; texts?: Labels | null;
  /** (made when there is an effect to draw) */
  fx?: () => Promise<Fx>;
}
const SOUND = 'snd:', FX = 'fx:', TEXT = 'txt:';
export function elseOf(w: World, lights: GameLights): Required<Pick<Stage, 'hooks' | 'others' | 'change'>> {
  const sounds = (): readonly SoundPlace[] => (w.data().sounds ?? []) as readonly SoundPlace[], fx = (): readonly FxPlace[] => (w.data().fx ?? []) as readonly FxPlace[], texts = (): readonly TextLabel[] => (w.data().texts ?? []) as readonly TextLabel[];
  const was = new Map<string, string>();
  /** those of one kind, where one of them changed since it was last shown */
  const fresh = (now: ReadonlyMap<string, Now> | null, kind: string): Map<string, Now> | null => {
    const m = new Map([...(now ?? [])].filter(([k]) => k.startsWith(kind)).map(([k, v]) => [k.slice(kind.length), v] as const)), said = m.size ? JSON.stringify([...m]) : '';
    if ((was.get(kind) ?? '') === said) return null;
    was.set(kind, said); return m;
  };
  return {
    hooks: () => w.data().hooks ?? {},
    others: (): Other[] => [
      ...lights.book.lights.map((l): Other => ({ key: LIGHT + l.id, name: l.name ?? l.id, kind: 'light', x: l.at_m[0], y: l.at_m[1], can: ['shown', 'power', 'color'] })),
      ...sounds().filter((s) => !s.zone && !s.hidden).map((s): Other => ({ key: SOUND + s.id, name: s.name ?? s.sourceId, kind: 'sound', x: s.x, y: s.y, z: s.lift, can: ['shown', 'power'] })),
      ...fx().filter((e) => !e.zone && !e.hidden).map((e): Other => ({ key: FX + e.id, name: e.name ?? e.kind, kind: 'effect', x: e.x, y: e.y, z: e.lift, can: ['shown', 'color'] })),
      ...texts().filter((t) => !t.hidden).map((t): Other => ({ key: TEXT + t.id, name: t.text, kind: 'text', x: t.x, y: t.y, z: t.h, words: t.text, can: ['shown', 'color', 'words'] })),
    ],
    change(now) {
      const s = fresh(now, SOUND), e = fresh(now, FX), t = fresh(now, TEXT);
      if (s) w.sounds?.play(s.size ? new Map([...s].map(([id, n]) => [id, n.shown === false ? 0 : n.power ?? 1])) : null);
      if (e) void w.fx?.().then((d) => d.set(fx().map((p) => { const n = e.get(p.id); return n ? { ...p, ...(n.shown === false && { hidden: true }), ...(n.color && { colour: n.color }) } : p; })));
      if (t) w.texts?.setTexts(texts().map((p) => { const n = t.get(p.id); return n ? { ...p, ...(n.shown === false && { hidden: true }), ...(n.color && { colour: n.color }), ...(n.words !== undefined && { text: n.words }) } : p; }));
    },
  };
}
