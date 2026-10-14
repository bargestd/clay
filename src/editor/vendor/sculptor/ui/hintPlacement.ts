/**
 * Where a hint's popover goes, as arithmetic.
 *
 * ## Why this is not `position: absolute`
 *
 * A hint now lives inside a dock panel, and `.dock-group-body` is both
 * `overflow: auto` and `container-type: inline-size`. Each of those defeats one
 * of the two obvious answers: the overflow clips an absolutely-positioned
 * popover to a 240 px column, and the container type implies `contain: layout`,
 * which makes that same element the containing block for `position: fixed`
 * descendants — so a fixed popover is *also* laid out inside the dock, and
 * clipped by the same overflow. The only way out of the box is a portal to
 * `document.body`, and a portalled panel has no anchor of its own. Its
 * coordinates have to be computed, and that computation is this file.
 *
 * Keeping it here rather than inline in the component is what makes it
 * testable: the editor's suites run in Node with no DOM, so a placement rule
 * expressed as a function of four plain rectangles can be pinned, while the
 * same rule expressed as `getBoundingClientRect` calls could not be.
 */

/** The parts of a `DOMRect` this needs. Any `DOMRect` satisfies it. */
export interface HintRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface HintViewport {
  readonly width: number;
  readonly height: number;
}

export interface HintPlacement {
  readonly left: number;
  readonly top: number;
  /** Clamped to the viewport, so the caller can set it rather than guess. */
  readonly width: number;
  /**
   * Which side of the trigger the panel ended up on. The caller uses it to aim
   * the panel's growth transform at the trigger rather than away from it.
   */
  readonly side: 'above' | 'below';
}

/** Breathing room kept between the popover and the window edge, in px. */
export const HINT_EDGE_MARGIN = 8;
/** The gap between the trigger and the panel, in px. */
export const HINT_GAP = 6;
/** What a hint panel asks for before the viewport gets a say, in px. */
export const HINT_PREFERRED_WIDTH = 340;

/**
 * Place `panel` against `trigger` inside `viewport`.
 *
 * Centred on the trigger and then clamped, rather than anchored to one of its
 * edges and flipped when that overflows. Both give the same answer in the
 * middle of the screen; clamping is simply honest about the case a flip cannot
 * fix — a panel wider than the space on *either* side of the trigger, which is
 * the ordinary case for a 340 px panel hanging off a hint in a 240 px dock. The
 * old edge-flip in `Hint` had no answer for that and would run off-screen.
 *
 * Vertically it is a flip, because there the two sides really are alternatives:
 * below the trigger by default, above it when below would not fit but above
 * would. When neither fits — a tall panel off a glyph near the middle of a
 * short window — it is clamped into the window instead, which lets it overlap
 * its own trigger. Overlapping the glyph you are pointing at is a much smaller
 * cost than losing the last two lines of the sentence off the bottom edge, and
 * the clamp is a no-op in both of the cases that *do* fit.
 */
export function placeHint(
  trigger: HintRect,
  panel: { readonly width: number; readonly height: number },
  viewport: HintViewport,
  margin: number = HINT_EDGE_MARGIN,
  gap: number = HINT_GAP,
): HintPlacement {
  const width = Math.min(panel.width, Math.max(0, viewport.width - margin * 2));

  const centred = trigger.left + trigger.width / 2 - width / 2;
  // `Math.max` last, so a viewport narrower than the panel pins it to the left
  // margin instead of returning a negative right-clamp.
  const left = Math.max(margin, Math.min(centred, viewport.width - width - margin));

  const below = trigger.top + trigger.height + gap;
  const above = trigger.top - gap - panel.height;
  const fitsBelow = below + panel.height <= viewport.height - margin;
  const fitsAbove = above >= margin;
  const side = fitsBelow || !fitsAbove ? 'below' : 'above';
  // `Math.max` last again, so a panel taller than the whole window pins to the
  // top margin rather than to a negative offset — it is capped by `max-height`
  // and scrolls internally, so that is a scroll and never a clip.
  const top = Math.max(
    margin,
    Math.min(side === 'below' ? below : above, viewport.height - margin - panel.height),
  );

  return { left, top, width, side };
}
