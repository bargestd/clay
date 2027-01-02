// Drawing into a picture that is not the screen: whatever was being drawn into is put back, also when the drawing fails. When it is needed at all is the plan's to say
// (./plan.ts: `plan.part(...).due(...)`); a system that draws off the screen asks there first and then draws through here, and keeps no render target to put back of its own.
import type * as THREE from 'three';

/** `draw(what)` into `to` (a side of a box, or a slice of a block: `face`). `what` is handed on, so that a frame need make no function */
export function into<T>(renderer: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget, face: number, draw: (what: T) => void, what: T): void {
  const was = renderer.getRenderTarget(), side = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  renderer.setRenderTarget(to, face);
  try { draw(what); } finally { renderer.setRenderTarget(was, side, level); }
}
