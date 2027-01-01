// A project's own people (the People pack, src/data/packs.ts): the ones placed (world.json `people`), and the paths people walk (`walks`). Who
// somebody looks like is their kind and a number, or a character made in Adam's window (`settings.humans`, src/editor/human/clay.tsx).
import type { WorldRead } from './worldEdits';

export interface PersonKind { id: string; name: string; man: boolean; older: boolean }
export const PEOPLE: readonly PersonKind[] = [
  { id: 'woman', name: 'Woman', man: false, older: false },
  { id: 'man', name: 'Man', man: true, older: false },
  { id: 'older-woman', name: 'Older woman', man: false, older: true },
  { id: 'older-man', name: 'Older man', man: true, older: true },
];
export const personKind = (id: string): PersonKind => PEOPLE.find((p) => p.id === id) ?? PEOPLE[0];

/** what one placed does, and its motions (public/people/own/clips.json), a woman's first */
export const POSES = [
  { id: 'stand', name: 'Standing', clips: ['idle2', 'idle'] },
  { id: 'sit', name: 'Sitting', clips: ['sitChairF', 'sitChair'] },
  { id: 'dance', name: 'Dancing', clips: ['danceF', 'dance'] },
] as const;
export type PoseId = (typeof POSES)[number]['id'];

export interface PlacedPerson { id: string; name?: string; kind: string; /** who they are, of their kind */ seed: number; /** a character of the project's own, in place of the kind */ character?: string;
  /** m east and north, over the ground; the way they face (degrees clockwise from north) */
  x: number; y: number; up?: number; rot?: number; pose?: PoseId; hidden?: boolean }

export interface WalkPath { id: string; name?: string; pts: [number, number][]; closed?: boolean; /** how wide it is (m) */ width: number; /** how many walk it */ people: number; seed: number; hidden?: boolean }

export const peopleSeen = (w: WorldRead): PlacedPerson[] => ((w.people ?? []) as PlacedPerson[]).filter((p) => !p.hidden);
export const walksOpen = (w: WorldRead): WalkPath[] => ((w.walks ?? []) as WalkPath[]).filter((p) => !p.hidden && p.pts.length > 1 && p.people > 0);
/** the characters somebody made in this project: id → its DNA as text */
export const charactersIn = (w: WorldRead): Record<string, string> => Object.fromEntries(Object.entries((w.settings.humans ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
