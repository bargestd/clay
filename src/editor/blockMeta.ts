// A block's name and lock, wherever its blocks come from (src/editor/blockSource.ts). A block without a name of its own goes by the place it
// is in, where there is one. A locked block cannot be isolated, and nothing in it can be picked or changed until it is unlocked; one somebody
// else holds is the same to everybody but them, with their name for the reason.
import { useEditor } from '@sculptor/state/store';
import { blockSource, type BlockMark } from './blockSource';

export const blockPlace = (key: string): string => blockSource().place(key);
export const blockOwnLabel = (key: string): string => blockSource().own(key).label ?? '';
/** what a block is called: its own name, else the place it is in */
export const blockLabel = (key: string): string => blockOwnLabel(key) || blockPlace(key);
/** how its number is said, and it by name or by that */
export const blockSaid = (key: string): string => blockSource().said(key);
export const blockCalled = (key: string): string => blockLabel(key) || `Block ${blockSaid(key)}`;
/** its own lock */
export const ownLock = (key: string): boolean => blockSource().own(key).locked === true;
/** who else has it ("Ama has it"), null: nobody */
export const heldBy = (key: string): string | null => blockSource().held?.(key) ?? null;
export const isLocked = (key: string): boolean => ownLock(key) || heldBy(key) !== null;
/** why it cannot be touched, as the end of a sentence */
export const lockWhy = (key: string): string => heldBy(key) ?? 'it is locked: unlock it in the Blocks window (G) first';

/** name or lock blocks (an empty name gives them back the place's) */
export function setBlocksMeta(keys: string[], patch: BlockMark, within = false): void {
  blockSource().mark(keys, patch, within);
  // a locked block leaves isolation
  if (patch.locked) {
    const s = useEditor.getState();
    if (s.isolated.some((k) => keys.includes(k))) s.isolate(s.isolated.filter((k) => !keys.includes(k)));
  }
}
export const setBlockMeta = (key: string, patch: BlockMark, within = false): void => setBlocksMeta([key], patch, within);

/** the blocks that have a name or a lock of their own */
export const namedOrLocked = (): string[] => blockSource().marked();
