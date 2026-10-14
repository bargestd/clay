/**
 * The keyboard half of the zoom tool: which chord means which zoom, and what
 * each one does to the live camera.
 *
 * Kept free of three, React and the DOM for the same reason `zoomGesture.ts` is
 * — the mapping is a decision table, and a decision table is worth testing as
 * one. `resolveZoomShortcut` takes a plain record rather than a `KeyboardEvent`
 * so a test can state a chord literally instead of forging an event.
 *
 * ## Why these four
 *
 * They are the chords every application already trains its users on: Ctrl/⌘ with
 * `+`, `-` and `0`. That is also why the caller **must** `preventDefault` on a
 * match — the browser binds the same three to page zoom, and a sculptor whose
 * "zoom in" also enlarges the toolbar is worse than no shortcut at all.
 *
 * `Ctrl/⌘+0` frames the world and `Ctrl/⌘+Shift+0` frames the selection, which
 * pairs them with the ⌂ World and ⤢ Selection buttons in the options bar. There
 * is no "100%" for an orbit camera to return to, so the whole world is the only
 * honest reading of "reset".
 */

/** What a matched chord asks the camera to do. */
export const ZOOM_COMMANDS = {
  IN: 'in',
  OUT: 'out',
  /** Frame the whole world — this tool's "home". */
  RESET: 'reset',
  /** Frame what is selected, falling back to the world when nothing usable is. */
  SELECTION: 'selection',
} as const;

export type ZoomCommand = (typeof ZOOM_COMMANDS)[keyof typeof ZOOM_COMMANDS];

/**
 * The parts of a `KeyboardEvent` this mapping reads.
 *
 * Both `key` and `code` are consulted because neither alone covers the ground:
 * `key` is what the layout produced (`+` on a shifted US `=`, `_` on a shifted
 * `-`, `)` on a shifted `0`), while `code` is the only way to recognise the
 * numeric keypad, whose `NumpadAdd` is a `+` that never involves Shift.
 */
export interface ZoomChord {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
}

/** Every spelling of "the zoom-in key", across layouts and the keypad. */
const IN_KEYS = new Set(['=', '+']);
const IN_CODES = new Set(['Equal', 'NumpadAdd']);
/** …and "the zoom-out key". `_` is a shifted `-` on a US layout. */
const OUT_KEYS = new Set(['-', '_']);
const OUT_CODES = new Set(['Minus', 'NumpadSubtract']);
/** …and "the zero key". `)` is a shifted `0`. */
const ZERO_KEYS = new Set(['0', ')']);
const ZERO_CODES = new Set(['Digit0', 'Numpad0']);

/**
 * The zoom command a chord asks for, or `null` if it asks for none.
 *
 * Alt is rejected rather than ignored: ⌘⌥+ and friends are claimed by browsers
 * and window managers for their own zoom and workspace switching, and quietly
 * answering them as well would fire this editor's zoom on a chord the author
 * aimed somewhere else entirely.
 */
export function resolveZoomShortcut(chord: ZoomChord): ZoomCommand | null {
  if (!(chord.ctrlKey || chord.metaKey)) return null;
  if (chord.altKey) return null;

  const key = chord.key ?? '';
  const code = chord.code ?? '';

  if (IN_KEYS.has(key) || IN_CODES.has(code)) return ZOOM_COMMANDS.IN;
  if (OUT_KEYS.has(key) || OUT_CODES.has(code)) return ZOOM_COMMANDS.OUT;
  // Shift is what separates the two framings, so it is read here rather than
  // being rejected up top the way Alt is.
  if (ZERO_KEYS.has(key) || ZERO_CODES.has(code)) {
    return chord.shiftKey ? ZOOM_COMMANDS.SELECTION : ZOOM_COMMANDS.RESET;
  }
  return null;
}

/**
 * The live camera controls the zoom tool publishes.
 *
 * `ZoomTool` builds these inside the Canvas, where the camera actually is, and
 * hangs them on `window` — the options bar and the global hotkey handler both
 * live outside the Canvas and have no other route to it. Declaring the shape
 * here is what keeps those two consumers from each inventing their own `any`.
 */
export interface ZoomApi {
  /** One step in, the same size as a click of the tool. */
  readonly stepIn: () => void;
  /** One step out, the same size as an alt-click. */
  readonly stepOut: () => void;
  /** Frame the selection; `false` when nothing usable is selected. */
  readonly fitSelection: () => boolean;
  readonly fitWorld: () => void;
  /**
   * Frame one world point — a river node, a road control point, a marker.
   *
   * Not reachable through {@link applyZoomCommand}, and deliberately so: that
   * table maps a *chord* onto a nullary command, and there is no chord for
   * "frame the thing under the cursor". A caller with a point in hand has it
   * because a menu row was opened on one, so it calls this directly.
   *
   * `radius` is how much of the point's surroundings to bring with it. Omitted,
   * it comes from `pointFrameRadius` — a point has no size of its own, so there
   * is nothing else to derive a framing distance from.
   */
  readonly fitPoint: (point: readonly [number, number, number], radius?: number) => void;
}

/** Sibling of `__gwmScene` / `__gwmCamera` / `__gwmPick`. */
export const ZOOM_API_KEY = '__gwmZoom';

/** The published controls, or `undefined` before the viewport has mounted. */
export const getZoomApi = (): ZoomApi | undefined =>
  (globalThis as Record<string, unknown>)[ZOOM_API_KEY] as ZoomApi | undefined;

/**
 * Run a resolved command against the tool's controls.
 *
 * Takes the api rather than fetching it so the mapping stays testable against a
 * spy. Returns whether anything was done — `false` when the viewport has not
 * published its controls yet, which is the one case a caller might want to know
 * about (and the reason `preventDefault` happens on *resolve*, not on this: a
 * chord aimed at the editor must not fall through to the browser's page zoom
 * just because the canvas is still starting up).
 */
export function applyZoomCommand(api: ZoomApi | undefined, command: ZoomCommand): boolean {
  if (!api) return false;
  switch (command) {
    case ZOOM_COMMANDS.IN:
      api.stepIn();
      return true;
    case ZOOM_COMMANDS.OUT:
      api.stepOut();
      return true;
    case ZOOM_COMMANDS.RESET:
      api.fitWorld();
      return true;
    case ZOOM_COMMANDS.SELECTION:
      // Falls through to the world when the selection has no usable bounds,
      // exactly as the ⤢ Selection button does — a shortcut that silently does
      // nothing reads as broken.
      if (!api.fitSelection()) api.fitWorld();
      return true;
    default:
      return false;
  }
}
