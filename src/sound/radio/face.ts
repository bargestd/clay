// What the radio shows: one card, written by the radio (radio.ts) and read by the instruments (src/ui/instruments.ts), which hand it to the worker that draws it on the
// dashboards and at the meter. Kept apart from both, so neither has to be given the other.
import type { RadioCard } from '../../ui/minimapWire';

/** a card at the meter stays up this long after a change (ms) */
export const SHOWN = 2000;
export const face = {
  card: { is: 'off', name: 'Radio off', freq: '', colour: '#8a929b', song: '', artist: '', began: 0, long: 0, until: 0, volume: -1 } as RadioCard,
  /** counts its changes: a reader compares one number */
  version: 0,
};
export function shows(c: Partial<RadioCard>, up = false): void { face.card = { ...face.card, ...c, ...(up ? { until: Date.now() + SHOWN } : null) }; face.version++; }
