// Where the game's canvas sits on the page, in CSS pixels. In play mode it is the window; with the editor open its
// docks and bars take the edges and the canvas is what is left (src/editor/GameViewport.tsx). Everything that turns
// a pointer into a ray or a point into a pixel reads this rather than the window's size. main.ts keeps it current on
// every resize of the canvas.
export const viewRect = { x: 0, y: 0, w: innerWidth, h: innerHeight };

/** measure the canvas again (after the window or the editor's layout changed) */
export function measureView(canvas: HTMLCanvasElement): void {
  const r = canvas.getBoundingClientRect();
  viewRect.x = r.left;
  viewRect.y = r.top;
  viewRect.w = Math.max(1, r.width);
  viewRect.h = Math.max(1, r.height);
}
