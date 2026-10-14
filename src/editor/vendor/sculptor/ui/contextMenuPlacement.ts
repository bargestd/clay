/**
 * Where a context menu goes, as arithmetic.
 *
 * Same split, and for the same reason, as `hintPlacement.ts`: the editor's
 * suites run in Node with no DOM, so a placement rule expressed as a function of
 * plain rectangles can be pinned while the same rule expressed as a pile of
 * `getBoundingClientRect` calls could not.
 *
 * ## Why this is not `placeHint`
 *
 * `placeHint` was read first, and it is the right shape for the job it does —
 * but it is anchored to a *trigger rectangle* and centres on it, which is
 * exactly wrong for a menu. A menu is anchored to a *point* (the cursor), it
 * must never cover that point, and it flips horizontally as well as vertically,
 * which a hint never does. Centring a menu on the cursor would put the row
 * under the pointer at the moment it opens, which is how an author right-clicks
 * and accidentally runs something.
 *
 * What is shared is shared: the two rectangle types below are `hintPlacement`'s,
 * re-exported under menu names rather than declared a second time, so a DOMRect
 * keeps satisfying both and neither can drift.
 */
import type { HintRect, HintViewport } from './hintPlacement';

/** The parts of a `DOMRect` this needs. Any `DOMRect` satisfies it. */
export type MenuRect = HintRect;
export type MenuViewport = HintViewport;

/** Breathing room kept between a pane and the window edge, in px. */
export const MENU_EDGE_MARGIN = 8;

/**
 * How far a submenu sits back over its parent, in px.
 *
 * Not decoration. A submenu flush against its parent's edge leaves a seam the
 * pointer can cross on the way to a row, and crossing it closes the submenu
 * the pointer was travelling to. Overlapping by a few pixels means the diagonal
 * always lands on something.
 */
export const MENU_SUBMENU_OVERLAP = 4;

export interface MenuPlacement {
  readonly left: number;
  readonly top: number;
  /** Clamped to the viewport, so the caller can set it rather than guess. */
  readonly width: number;
  /**
   * The tallest the pane may be. Less than its natural height means it will
   * scroll — a menu taller than the window is scrolled, never clipped, because
   * a clipped menu silently loses its last rows and looks complete.
   */
  readonly maxHeight: number;
  /** The pane opens to the left of its anchor / parent rather than the right. */
  readonly flippedX: boolean;
  /** …and upward rather than downward. Drives the growth transform's origin. */
  readonly flippedY: boolean;
}

const clamp = (value: number, low: number, high: number): number =>
  // `Math.max` last, so a box larger than the space pins to the near margin
  // instead of to a negative offset. Same order as `placeHint`, same reason.
  Math.max(low, Math.min(value, high));

/**
 * Place the root pane against the cursor.
 *
 * Down and to the right by default — the corner the pointer arrived from is the
 * one it will leave through — flipping to the other side of the cursor on each
 * axis independently when that side does not fit, and clamping when neither
 * does. The anchor is never covered on the axis that fits.
 */
export function placeContextMenu(
  anchor: { readonly x: number; readonly y: number },
  pane: { readonly width: number; readonly height: number },
  viewport: MenuViewport,
  margin: number = MENU_EDGE_MARGIN,
): MenuPlacement {
  const width = Math.min(pane.width, Math.max(0, viewport.width - margin * 2));
  const maxHeight = Math.max(0, viewport.height - margin * 2);
  const height = Math.min(pane.height, maxHeight);

  const fitsRight = anchor.x + width <= viewport.width - margin;
  const fitsLeft = anchor.x - width >= margin;
  const flippedX = !fitsRight && fitsLeft;
  const left = clamp(flippedX ? anchor.x - width : anchor.x, margin, viewport.width - width - margin);

  const fitsBelow = anchor.y + height <= viewport.height - margin;
  const fitsAbove = anchor.y - height >= margin;
  const flippedY = !fitsBelow && fitsAbove;
  const top = clamp(flippedY ? anchor.y - height : anchor.y, margin, viewport.height - height - margin);

  return { left, top, width, maxHeight, flippedX, flippedY };
}

/**
 * Place a submenu against the row that opened it.
 *
 * Horizontally it leaves the parent *pane* — a submenu that started at the row's
 * right edge would sit on top of the pane it came from — and vertically it lines
 * its first row up with the row it hangs off, which is what makes a chain of
 * submenus read as one path rather than as a staircase.
 *
 * `flippedX` is inherited when the parent flipped and the mirrored side fits:
 * once a menu has started walking leftwards, every pane after it should keep
 * going, or the chain zig-zags across the cursor.
 */
export function placeSubmenu(
  row: MenuRect,
  parent: MenuRect,
  pane: { readonly width: number; readonly height: number },
  viewport: MenuViewport,
  options: { readonly parentFlippedX?: boolean; readonly margin?: number } = {},
): MenuPlacement {
  const margin = options.margin ?? MENU_EDGE_MARGIN;
  const width = Math.min(pane.width, Math.max(0, viewport.width - margin * 2));
  const maxHeight = Math.max(0, viewport.height - margin * 2);
  const height = Math.min(pane.height, maxHeight);

  const rightEdge = parent.left + parent.width - MENU_SUBMENU_OVERLAP;
  const leftEdge = parent.left + MENU_SUBMENU_OVERLAP - width;
  const fitsRight = rightEdge + width <= viewport.width - margin;
  const fitsLeft = leftEdge >= margin;
  const preferLeft = options.parentFlippedX === true;
  const flippedX = preferLeft ? fitsLeft || !fitsRight : !fitsRight && fitsLeft;
  const left = clamp(flippedX ? leftEdge : rightEdge, margin, viewport.width - width - margin);

  // Aligned to the row's top, then clamped — a submenu off the bottom row of a
  // tall menu has to ride up, and riding up past its own row is fine while
  // running off the bottom edge is not.
  const top = clamp(row.top, margin, viewport.height - height - margin);
  const flippedY = top < row.top;

  return { left, top, width, maxHeight, flippedX, flippedY };
}
