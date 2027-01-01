// What may be done about something held, or free, where people work together: Share's page of blocks (./Share.tsx) and the Blocks window
// (src/editor/blank/blocks.ts) give the same choices. Whether the room does it is the room's to say (wasm/clay-live).
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { letters } from './over';
import { ask, myRole, nameOf, useRoom } from './room';

export const RANK = { viewer: 0, builder: 1, admin: 2, owner: 3 } as const;
export const ago = (t: number): string => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
export const who = (id: string | null): string => { const n = nameOf(id); return n[0].toUpperCase() + n.slice(1); };
/** done, or said why not */
export const go = (p: Promise<unknown>): Promise<boolean> => p.then(() => true, (e: unknown) => { const t = e instanceof Error ? e.message : String(e); useEditor.getState().setStatus(t[0].toUpperCase() + t.slice(1)); return false; });
export const lettersOf = (id: string): string => { const p = useRoom.getState().people[id]; return p ? letters(p) : '?'; };
/** all at once: those that are free, and those of this person's own */
export const claimBlocks = (keys: string[]): void => { const c = useRoom.getState().claims, l = keys.filter((k) => !c[k]?.holder); if (l.length) void go(ask('claim', { keys: l })); };
export const freeBlocks = (keys: string[]): void => { const s = useRoom.getState(); for (const key of keys) if (s.claims[key]?.holder === s.me) void go(ask('release', { key })); };

/** what may be done with something held, or free */
export function heldMenu(key: string): MenuItem[] {
  const s = useRoom.getState(), c = s.claims[key], admin = RANK[myRole()] >= 2, act = (id: string, label: string, icon: string, op: string, more: object = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, icon, run: () => void go(ask(op, { key, keys: [key], ...more })) });
  if (!c?.holder) return [act('take', 'Claim it', 'plus', 'claim')];
  const mine = c.holder === s.me, p = s.people[c.holder], long = !p || (!p.here && Date.now() - p.seen >= 30 * 60000);
  const l: MenuItem[] = [];
  if (mine || admin) l.push(act('free', mine ? 'Let go of it' : `Take it from ${p?.name ?? 'them'}`, 'x', 'release'));
  else if (long) l.push(act('take', `Claim it: ${p?.name ?? 'they'} left ${p ? ago(p.seen) : ''}`, 'plus', 'claim'));
  if (mine || admin) for (const q of Object.values(s.people)) if (q.id !== c.holder && q.role !== 'viewer' && !q.id.startsWith('at-')) l.push(act(`to-${q.id}`, `Give it to ${q.id === s.me ? 'yourself' : q.name}`, 'fr.next', 'hand', { to: q.id }));
  return l.length ? l : [{ id: 'none', kind: MENU_ITEM.ACTION, label: `${who(c.holder)} has it`, icon: 'fr.block', disabled: 'Ask them for it', run: () => {} }];
}
