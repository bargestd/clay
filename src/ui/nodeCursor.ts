// Kobina's node cursor (16 Oct 2026), for whatever can be dragged by a node: the editor's paths (src/editor/handleHover.ts) and Adam's hair and rig.
/** his arrow (16 Oct 2026, the second one; its stroke drawn dark over a white halo, so it reads on any ground; the tip
 *  is the hot spot), drawn at 13.5 px (Kobina: 25% smaller, then 25% smaller again, than its 24) */
export const ARROW = 'M6.5 19 4.037 4.688a.495.495 0 01.651-.651L16.5 12';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">`
  + `<path d="${ARROW}" stroke="#ffffff" stroke-width="4.5"/><path d="${ARROW}" stroke="#111111" stroke-width="2"/></svg>`;
export const NODE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(SVG)}") 2 2, pointer`;
