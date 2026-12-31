import * as THREE from 'three';

/** The ground is not drawn where an opening has marked the stencil (an open drain, a pool, a lake let into it): what is in the opening shows */
export function stencilCut(m: THREE.Material): void {
  m.stencilWrite = true;                 // enables the stencil test in three.js
  m.stencilWriteMask = 0x00;
  m.stencilRef = 1;
  m.stencilFunc = THREE.NotEqualStencilFunc;
}
/** what an opening is marked with: drawn before the ground, into the stencil alone */
export const openingMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
  colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilWriteMask: 0xff,
});
