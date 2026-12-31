/**
 * Maps the active tool to a viewport cursor built from that tool's own toolbar
 * icon, so the cursor always matches the tool you picked. Each lucide/custom
 * glyph is rendered to an SVG data-URI with a dark halo + white fill for
 * contrast over any terrain. Camera/navigation modes keep native cursors.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ToolId } from '@sculptor/core/types';
import { hasIcon, Icon } from './icons';
// Side-effect import: registers the zoom glyph, which `cursorFor` bakes below.
import './zoomIcon';

const cache: Record<string, string> = {};

/**
 * A cursor for a tool with no icon.
 *
 * `crosshair` rather than `default`, because these are all viewport tools that
 * aim at a point.
 */
const FALLBACK_CURSOR = 'crosshair';

/** Render a registered icon to a CSS `cursor` value (cached per tool). */
function iconCursor(name: string, hotX: number, hotY: number): string {
  /*
   * An unregistered name is a VISIBLE bug, not a silent one.
   *
   * `Icon` falls back to a `<span>` holding a lozenge, which is right on a
   * button and catastrophic here: the span is stripped into the SVG below,
   * where it is an unknown element in the SVG namespace and simply ignored —
   * so the data URI is a perfectly valid, perfectly empty 24x24 image. The
   * browser loads it happily and never reaches the `crosshair` fallback in the
   * CSS value, and the cursor vanishes over the canvas with nothing logged.
   *
   * That is what `place.ground` and `shape.ground` did. Checking here means the
   * next tool that ships without an icon gets a plain crosshair instead of no
   * cursor at all.
   */
  if (!hasIcon(name)) return FALLBACK_CURSOR;
  const key = `${name}@${hotX},${hotY}`;
  if (cache[key]) return cache[key];
  // render the icon, then strip its <svg> wrapper to re-use the inner shapes
  const markup = renderToStaticMarkup(createElement(Icon, { name, size: 24, strokeWidth: 2 } as any));
  const inner = markup.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="-2 -2 28 28" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<g stroke="#0b0d12" stroke-width="4.5">${inner}</g>` +
    `<g stroke="#ffffff" stroke-width="2">${inner}</g>` +
    `</svg>`;
  const value = `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotX} ${hotY}, crosshair`;
  cache[key] = value;
  return value;
}

// pointer-style tools point with the top-left tip; everything else is centered
const TIP_TOOLS = new Set<ToolId>(['select', 'move', 'rotate', 'scale', 'place.building']);

/**
 * Tools whose glyph has an obvious aiming point that is neither its tip nor its
 * centre. The magnifier's is the middle of its lens — lucide draws that circle
 * at (11, 11) of a 24-unit box, which the `-2 -2 28 28` viewBox above puts at
 * pixel 11 of the 24 px cursor.
 */
const HOTSPOTS: Partial<Record<ToolId, readonly [number, number]>> = {
  zoom: [11, 11],
};

export function cursorFor(tool: ToolId, navMode: boolean, cameraMode: string): string {
  if (navMode) {
    if (cameraMode === 'orbit') return iconCursor('orbit', 15, 15); // rotate-3d glyph
    if (cameraMode === 'fly') return 'crosshair';
    return 'grab'; // pan
  }
  // Accra Flight: a centred glyph's middle is pixel 12 of the 24 px cursor (the 24-unit icon in the -2 -2 28 28 box),
  // not 15: a brush's ring is drawn round the point the cursor's hotspot is over, which then sits in the glyph's middle
  const [hotX, hotY] = HOTSPOTS[tool] ?? (TIP_TOOLS.has(tool) ? [7, 6] : [12, 12]);
  return iconCursor(tool, hotX, hotY);
}
