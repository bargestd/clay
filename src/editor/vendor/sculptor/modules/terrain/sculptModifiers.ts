/**
 * What Shift, Ctrl/⌘ and Alt/⌥ mean while a sculpt brush is down.
 *
 * ## The rules
 *
 * - **Shift** doubles the brush strength, **Ctrl/⌘** halves it, and holding both
 *   is exactly 1× — the two are independent multipliers on one number, so
 *   "double then halve" has to come back to where it started. Anything else
 *   (last-one-wins, Shift beats Ctrl) would make the pair order-dependent on a
 *   gesture that has no order.
 * - **Alt/⌥** inverts a tool that *has* an inverse. Which ones do is a real
 *   decision and is spelled out in {@link SCULPT_ALT_INVERSE}; the tools that do
 *   not are left alone rather than given an invented opposite.
 *
 * ## Why the state lives here and not in the editor store
 *
 * A modifier is transient input, not scene data: it changes many times a second
 * while a stroke is in progress, it must never enter undo history, and it must
 * be readable from the render loop without a React commit. So it is a tiny
 * external store (`useSyncExternalStore`-shaped) rather than a zustand slice —
 * subscribers are the brush ring and one options-bar readout, and both want the
 * value the *instant* the key goes down, not on the next render pass.
 *
 * Both the pointer events (which carry authoritative modifier flags) and the
 * window key events write into it, which is what makes the multiplier apply
 * *live*: press Shift halfway through a drag, without moving the mouse, and the
 * readout and the ring change immediately — and the next stamp of the same
 * stroke is already at the new strength.
 */

import type { BrushSettings } from '@sculptor/core/types';
import type { SculptTool } from './sculpt';

// ---------------------------------------------------------------------------
// Strength
// ---------------------------------------------------------------------------

export const SHIFT_STRENGTH_MULTIPLIER = 2;
export const CTRL_STRENGTH_MULTIPLIER = 0.5;

/**
 * Hard ceiling on the strength a modifier can produce.
 *
 * The slider tops out at 3, so a boosted stroke can reach 6 and no further. The
 * cap is not cosmetic: `sculpt.smooth` blends by `strength × falloff` and a
 * factor above 1 overshoots the neighbourhood mean, which oscillates instead of
 * smoothing. The kernels clamp their own blend factors too — this is the outer
 * fence.
 */
export const MAX_EFFECTIVE_STRENGTH = 6;

/** Smallest strength a stroke may run at; below this a brush does nothing visible. */
export const MIN_EFFECTIVE_STRENGTH = 0.001;

export interface SculptModifiers {
  /** Shift — double strength. */
  readonly shift: boolean;
  /** Ctrl or ⌘ — half strength. */
  readonly ctrl: boolean;
  /** Alt/⌥ — invert the tool, where it has an inverse. */
  readonly alt: boolean;
}

export const NO_MODIFIERS: SculptModifiers = { shift: false, ctrl: false, alt: false };

/**
 * The strength multiplier the held modifiers ask for.
 *
 * Multiplicative and therefore commutative: Shift alone 2×, Ctrl alone 0.5×,
 * both 1×, neither 1×.
 */
export const strengthMultiplier = (modifiers: SculptModifiers): number =>
  (modifiers.shift ? SHIFT_STRENGTH_MULTIPLIER : 1)
  * (modifiers.ctrl ? CTRL_STRENGTH_MULTIPLIER : 1);

/** The strength a stamp should actually run at, fenced into the usable range. */
export const effectiveStrength = (base: number, modifiers: SculptModifiers): number => {
  const raw = (Number.isFinite(base) ? base : 0) * strengthMultiplier(modifiers);
  if (raw < MIN_EFFECTIVE_STRENGTH) return MIN_EFFECTIVE_STRENGTH;
  if (raw > MAX_EFFECTIVE_STRENGTH) return MAX_EFFECTIVE_STRENGTH;
  return raw;
};

// ---------------------------------------------------------------------------
// Alt inversion
// ---------------------------------------------------------------------------

/**
 * How Alt inverts each sculpt tool, or `null` where inverting is meaningless.
 *
 * A `sign` of −1 means "the same kernel, run backwards"; a different `tool`
 * means "literally the other brush", which is what makes Alt+Raise and Lower
 * bit-identical rather than merely similar.
 *
 * - **raise ⇄ lower** — the pair the request names. Symmetric by construction.
 * - **smooth ⇄ sharpen** — smoothing lerps a node *toward* its neighbourhood
 *   mean; running the same lerp with a negative factor pushes it away, which is
 *   an unsharp mask and is what every sculpting tool means by "sharpen". The
 *   blend factor is clamped to [0, 1] in both directions, so neither side can
 *   overshoot into oscillation.
 * - **noise ⇄ subtract that noise** — the kernel adds a *deterministic* fbm
 *   sample per node, so the negative of it removes exactly what a previous pass
 *   at the same settings added. That is a real eraser, not a second random
 *   field that happens to point down.
 * - **flatten — no inverse.** Flatten pulls a region toward one level. "Away
 *   from that level" has no fixed point: each pass multiplies the deviation, so
 *   holding the brush down grows the terrain exponentially. That is not a tool,
 *   it is a divergence, so Alt+Flatten is plain Flatten.
 *   (Accra Flight: Alt+Flatten flattens downward only, Shift+Flatten upward only:
 *   `flattenOnly` above. Neither pushes away from the level.)
 * - **erosion — no inverse.** Erosion moves material from a node to its lowest
 *   neighbour. Reversing it pumps material *uphill* into whichever node is
 *   already highest, which spikes the field rather than depositing anything.
 *   Sedimentation is a different algorithm, not this one with a minus sign, so
 *   Alt+Erosion is plain Erosion.
 */
export const SCULPT_ALT_INVERSE: Readonly<Record<SculptTool, { readonly tool: SculptTool; readonly sign: 1 | -1 } | null>> = {
  'sculpt.raise': { tool: 'sculpt.lower', sign: 1 },
  // Accra Flight: raising up to the road above has no opposite (Lower is its own brush)
  'sculpt.toRoad': null,
  'sculpt.lower': { tool: 'sculpt.raise', sign: 1 },
  'sculpt.smooth': { tool: 'sculpt.smooth', sign: -1 },
  'sculpt.noise': { tool: 'sculpt.noise', sign: -1 },
  'sculpt.flatten': null,
  'sculpt.erosion': null,
};

/** True when Alt does something for this tool (drives the cursor + the hint). */
export const invertsWithAlt = (tool: SculptTool): boolean => SCULPT_ALT_INVERSE[tool] !== null;

/**
 * Accra Flight (Kobina, 16 Oct 2026): what Flatten's modifiers make of it. Shift flattens upward only (the ground
 * below the stroke's level comes up to it, nothing is lowered), Alt downward only (the ground above it comes down,
 * nothing is raised); both, or neither, both ways. So for Flatten Shift is not a strength: only Ctrl/⌘ halves it.
 */
export type FlattenOnly = 'up' | 'down' | null;
export const flattenOnly = (modifiers: SculptModifiers): FlattenOnly =>
  modifiers.shift === modifiers.alt ? null : modifiers.shift ? 'up' : 'down';
/** the modifiers that scale a brush's strength (for Flatten, Shift is its direction instead) */
export const strengthModifiers = (tool: SculptTool, modifiers: SculptModifiers): SculptModifiers =>
  tool === 'sculpt.flatten' ? { ...modifiers, shift: false } : modifiers;

/** Everything one brush stamp needs, after the modifiers have been folded in. */
export interface ResolvedSculptStroke {
  /** The kernel to run — already swapped where Alt swaps brushes outright. */
  readonly tool: SculptTool;
  /** −1 runs the kernel backwards (sharpen, un-noise). */
  readonly sign: 1 | -1;
  /** True when Alt actually changed what the stroke does. */
  readonly inverted: boolean;
  readonly multiplier: number;
  /** The brush to hand the kernel, with `strength` already scaled. */
  readonly brush: BrushSettings;
  /** Accra Flight: Flatten's direction (`flattenOnly`); null for the other brushes */
  readonly only: FlattenOnly;
}

/**
 * Fold the held modifiers into a tool + brush.
 *
 * Pure, and called per stamp rather than per stroke — that is what makes a
 * modifier pressed mid-drag take effect without lifting the mouse.
 */
export const resolveSculptStroke = (
  tool: SculptTool,
  brush: BrushSettings,
  modifiers: SculptModifiers,
): ResolvedSculptStroke => {
  const inverse = modifiers.alt ? SCULPT_ALT_INVERSE[tool] : null;
  const scaling = strengthModifiers(tool, modifiers);
  const multiplier = strengthMultiplier(scaling);
  return {
    tool: inverse?.tool ?? tool,
    sign: inverse?.sign ?? 1,
    inverted: inverse !== null,
    multiplier,
    brush: { ...brush, strength: effectiveStrength(brush.strength, scaling) },
    only: tool === 'sculpt.flatten' ? flattenOnly(modifiers) : null,
  };
};

/** Read the modifier flags off a DOM event. ⌘ counts as Ctrl (macOS). */
export const modifiersFromEvent = (
  event: Pick<KeyboardEvent, 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): SculptModifiers => ({
  shift: event.shiftKey,
  ctrl: event.ctrlKey || event.metaKey,
  alt: event.altKey,
});

// ---------------------------------------------------------------------------
// The live value
// ---------------------------------------------------------------------------

let current: SculptModifiers = NO_MODIFIERS;
const listeners = new Set<() => void>();

const same = (a: SculptModifiers, b: SculptModifiers): boolean =>
  a.shift === b.shift && a.ctrl === b.ctrl && a.alt === b.alt;

/** The modifiers held right now. Safe to call from a render loop. */
export const getSculptModifiers = (): SculptModifiers => current;

/**
 * Publish a new modifier state. No-ops when nothing changed, so the render loop
 * and the readout are not woken by every mouse-move that carries the same flags.
 *
 * @returns true when the value actually moved.
 */
export const setSculptModifiers = (next: SculptModifiers): boolean => {
  if (same(current, next)) return false;
  current = next;
  listeners.forEach((listener) => listener());
  return true;
};

export const subscribeSculptModifiers = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Test/teardown hook: forget every held key and every subscriber's interest. */
export const resetSculptModifiers = (): void => {
  current = NO_MODIFIERS;
  listeners.forEach((listener) => listener());
};

/**
 * Track modifiers from the keyboard for the whole window.
 *
 * Pointer events already carry the flags, but a pointer event only arrives when
 * the pointer *moves*. Press Shift while holding a brush still and nothing
 * would tell the cursor its strength just doubled — so key events feed the same
 * value. `blur` clears it, because a key released while the window is in the
 * background never reports its keyup and would otherwise stick on forever.
 */
export const installSculptModifierTracking = (target: Window = window): (() => void) => {
  const fromKey = (event: KeyboardEvent) => { setSculptModifiers(modifiersFromEvent(event)); };
  const clear = () => { setSculptModifiers(NO_MODIFIERS); };
  target.addEventListener('keydown', fromKey);
  target.addEventListener('keyup', fromKey);
  target.addEventListener('blur', clear);
  return () => {
    target.removeEventListener('keydown', fromKey);
    target.removeEventListener('keyup', fromKey);
    target.removeEventListener('blur', clear);
  };
};
