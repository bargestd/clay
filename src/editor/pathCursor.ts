// The cursor of the tools that lay nodes on the ground (Kobina, 17 Oct 2026: "when i click to add a path node ... the
// point is added slightly away from where I expect"; his wall cursor, "the mouse hotspot (effective click location) the
// top left corner", and its style, "chevron pointer and tool icon at the bottom right corner", for every path tool). A
// pointer whose tip is the point a click takes, the tool's toolbar glyph small at its bottom right: his SVG, the glyph
// being lucide's 24-unit icon with its drawing (3 to 21) put in 11 to 21, stroked 1.75. Drawn white over a dark edge, as
// Clay's tool cursors are (src/vendor/sculptor/ui/cursors.ts), so it reads on any ground; the edge needs room,
// so his 24 px drawing sits in a 28 px image 2 px in, and his top left corner, the hot spot, is (2, 2). Made once a tool.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hasIcon, Icon } from '@sculptor/ui/icons';

/** the tools that lay nodes on the ground, and the glyph each has on the toolbar */
const PATH_TOOLS: Record<string, string> = {
  'road.edit': 'road.edit',
  'spline.road': 'spline.road',
  'carpark.draw': 'carpark.draw',
  'spline.river': 'spline.river',
  'hedge.draw': 'hedge.draw',
  'rail.draw': 'rail.draw',
  'drain.draw': 'drain.draw',
  'bridge.draw': 'bridge.draw',
  'wall.draw': 'wall.draw',
  'kerb.draw': 'kerb.draw',
  'streetpath.draw': 'streetpath.draw',
  'walkpath.draw': 'walkpath.draw',
  'walkspot.draw': 'walkspot.draw',
  'marking.draw': 'marking.draw',
  'surface.draw': 'surface.draw',
  'pavement.draw': 'pavement.draw',
  'place.powerline': 'place.powerline',
  'area.draw': 'area.draw',
  'place.water': 'place.water',
  'place.aquatic': 'place.aquatic',
  'place.sealife': 'place.sealife',
  'sand.draw': 'sand.draw',
  'wrack.draw': 'wrack.draw',
  'track.draw': 'track.draw',
  'place.splash': 'place.splash',
  'place.hullhole': 'place.hullhole',
  'surf.draw': 'surf.draw',
  'rip.draw': 'rip.draw',
  'boatrun.draw': 'boatrun.draw',
  'waterlook.draw': 'waterlook.draw',
  'seabar.draw': 'seabar.draw',
  'seabed.draw': 'seabed.draw',
  'rockshelf.draw': 'rockshelf.draw',
  'harbour.draw': 'harbour.draw',
  'place.waterfeature': 'place.waterfeature',
  'carroad.draw': 'carroad.draw',
  'peoplepath.draw': 'peoplepath.draw',
  'place.settlement': 'settlement',
  'place.trigger': 'trigger',
  'place.vegetation': 'vegetation',
};

/** his pointer (the first path of his SVG): its tip at (1.1, 1.1), the outside of its stroke at (0.4, 0.4) */
const ARROW = 'M5 21L1.041 1.692a.495.495 0 01.651-.651L18 6';
/** a glyph's 24-unit box placed so its 3..21 drawing fills 11..21 (scale 10/18), and its stroke in those units */
const SCALE = 10 / 18, GLYPH = `translate(${(11 - 3 * SCALE).toFixed(4)} ${(11 - 3 * SCALE).toFixed(4)}) scale(${SCALE.toFixed(5)})`;
const glyphStroke = (px: number) => (px / SCALE).toFixed(3);
const EDGE = '#0b0d12';

const cache = new Map<string, string>();

/** the glyphs drawn with thinner lines than the rest, [white, dark edge] in screen px: Kobina's river, whose bends sit
 *  about 1.6 px apart in a 10 px glyph and run together at 1.75 over 4 */
const THIN: Record<string, [number, number]> = { 'spline.river': [1.25, 3] };

/** the cursor for a path tool (null: not one) */
export function pathCursor(tool: string): string | null {
  const icon = PATH_TOOLS[tool];
  if (!icon) return null;
  const t = THIN[icon];
  return t ? pointerCursor(icon, t[0], t[1]) : pointerCursor(icon);
}

/** his pointer with glyph `icon` small at its bottom right (empty: the pointer alone), for any tool that takes a point:
 *  the car editor's line and vertex selection too (src/editor/ui/VehiclesLibrary.tsx); the glyph's white line and its
 *  dark edge `white` and `edge` px wide */
export function pointerCursor(icon: string, white = 1.75, edge = 4): string {
  const key = white === 1.75 && edge === 4 ? icon : `${icon}|${white}|${edge}`;
  let c = cache.get(key);
  if (c) return c;
  // (the glyph's shapes without its <svg>: drawn twice, its dark edge under it, as the pointer is)
  const inner = icon && hasIcon(icon)
    ? renderToStaticMarkup(createElement(Icon, { name: icon, size: 24, strokeWidth: 2 })).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="-2 -2 28 28" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="${ARROW}" stroke="${EDGE}" stroke-width="4.5"/>`
    + `<g transform="${GLYPH}" stroke="${EDGE}" stroke-width="${glyphStroke(edge)}">${inner}</g>`
    + `<path d="${ARROW}" stroke="#ffffff" stroke-width="2"/>`
    + `<g transform="${GLYPH}" stroke="#ffffff" stroke-width="${glyphStroke(white)}">${inner}</g>`
    + `</svg>`;
  c = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 2, crosshair`;
  cache.set(key, c);
  return c;
}

/** his pointer with a filled glyph (a 24-unit path `d`, even-odd) at its bottom right, for a tool whose glyph is a traced
 *  picture and not strokes (the car editor's Hands) */
export function filledPointerCursor(key: string, d: string): string {
  const k = `fill:${key}`;
  let c = cache.get(k);
  if (c) return c;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="-2 -2 28 28" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="${ARROW}" stroke="${EDGE}" stroke-width="4.5"/>`
    + `<g transform="${GLYPH}"><path d="${d}" fill="${EDGE}" stroke="${EDGE}" stroke-width="${glyphStroke(2.5)}"/></g>`
    + `<path d="${ARROW}" stroke="#ffffff" stroke-width="2"/>`
    + `<g transform="${GLYPH}"><path d="${d}" fill="#ffffff" fill-rule="evenodd"/></g>`
    + `</svg>`;
  c = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 2, crosshair`;
  cache.set(k, c);
  return c;
}
