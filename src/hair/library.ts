// The hair library as the game has it now: the sixteen slots (a style of his with his settings and grooming on it, and
// how common it is) and the four colours, from the world edits (settings.hair) when the game starts and from the
// editor's hair library as it changes them. The weights go to street life's simulation (who wears what); the colours
// to the cards' and the scalps' shaders (src/hair/street.ts). The cards themselves are baked (tools/hair/bake.ts).
import type { HairColor } from './vendor/hair/style';
import { COLOUR_DEFAULTS, HAIR_SLOTS, colourArray, colourKey, coloursFrom, slotsFrom, type HairSlot } from './slots';
import { setHairColours } from './scalp';

let slots: HairSlot[] = slotsFrom(undefined);
let colours: HairColor[] = COLOUR_DEFAULTS.map((c) => ({ ...c }));
/** where the weights go (street life's simulation worker; set when it starts) */
let sink: ((w: Float32Array) => void) | null = null;

export function hairSlots(): readonly HairSlot[] { return slots; }
export function hairColoursNow(): readonly HairColor[] { return colours; }
export function hairWeights(): Float32Array { return Float32Array.from({ length: HAIR_SLOTS }, (_, k) => slots[k].weight); }

/** street life's simulation takes the weights from now on (and has them at once) */
export function hairWeightsTo(fn: ((w: Float32Array) => void) | null): void {
  sink = fn;
  fn?.(hairWeights());
}

/** a slot as the editor's library has it now (its cards change at the next bake; how common it is, at once) */
export function setHairSlot(k: number, s: HairSlot): void {
  const weightChanged = slots[k].weight !== s.weight;
  slots = slots.map((o, i) => (i === k ? s : o));
  if (weightChanged) sink?.(hairWeights());
}

/** a colour as the editor's library has it now: the shaders take it at once */
export function setHairColour(k: number, c: HairColor): void {
  colours = colours.map((o, i) => (i === k ? { ...c } : o));
  setHairColours(Object.fromEntries(colours.map((x, i) => [colourKey(i), colourArray(x)])));
}

/** the saved hair (world edits' settings.hair), the rest as built */
export function loadHairLibrary(saved: Record<string, unknown> | undefined): void {
  slots = slotsFrom(saved);
  colours = coloursFrom(saved);
  setHairColours(saved);
  sink?.(hairWeights());
}
