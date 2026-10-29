// The pointer over a handle that can be dragged (a road's node, a wall's or a water body's outline node) is Kobina's
// node cursor (16 Oct 2026: "the mouse cursor for a road/wall/water path nodes (on hover drag etc) should be changed
// to a custom cursor with the svg below"), and stays it while the node is pressed and dragged. A module registers a
// test of the ray under the pointer; one listener on the page asks them as the pointer moves over the view (each test
// is a few hundred distance checks at most) and sets the canvas's own cursor, which wins over the tool's for as long as
// it is over a handle.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { viewRect } from '../ui/viewport';

/** his arrow (16 Oct 2026, the second one; its stroke drawn dark over a white halo, so it reads on any ground; the tip
 *  is the hot spot), drawn at 13.5 px (Kobina: 25% smaller, then 25% smaller again, than its 24) */
export const ARROW = 'M6.5 19 4.037 4.688a.495.495 0 01.651-.651L16.5 12';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">`
  + `<path d="${ARROW}" stroke="#ffffff" stroke-width="4.5"/><path d="${ARROW}" stroke="#111111" stroke-width="2"/></svg>`;
export const NODE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(SVG)}") 2 2, pointer`;

const tests: ((ray: THREE.Ray) => boolean)[] = [];
const ndc = new THREE.Vector2(), caster = new THREE.Raycaster();
let over = false, pressed = false, installed = false;

function set(next: boolean): void {
  // (over a node still, but something cleared the canvas's cursor meanwhile, a camera drag's end: it is put back)
  if (next === over && (!over || host().canvas.style.cursor === NODE_CURSOR)) return;
  over = next;
  host().canvas.style.cursor = over ? NODE_CURSOR : '';
}

/** a module's test: whether the ray passes over one of its handles */
export function addHandleHover(test: (ray: THREE.Ray) => boolean): void {
  tests.push(test);
  if (installed) return;
  installed = true;
  addEventListener('pointermove', (e) => {
    // (pressed on a node: it keeps the cursor for the whole drag, wherever the pointer goes; a press whose release never
    // came this way, no button held now, is over)
    if (pressed && e.buttons === 0) pressed = false;
    if (pressed) return;
    const s = useEditor.getState();
    if (!s.editing || s.navMode || e.target !== host().canvas) { set(false); return; }
    ndc.set(((e.clientX - viewRect.x) / viewRect.w) * 2 - 1, -((e.clientY - viewRect.y) / viewRect.h) * 2 + 1);
    caster.setFromCamera(ndc, host().camera);
    set(tests.some((t) => t(caster.ray)));
  }, { passive: true });
  addEventListener('pointerdown', () => { if (over) pressed = true; }, { passive: true });
  addEventListener('pointerup', () => { pressed = false; }, { passive: true });
  // (the editor clears the canvas's cursor for the tool's whenever its state changes: over a node it is put back)
  useEditor.subscribe(() => { if (over && host().canvas.style.cursor !== NODE_CURSOR) host().canvas.style.cursor = NODE_CURSOR; });
}
