// A texture let go for good: off the GPU, and never sent to it again.
//
// three's shadow pass draws every mesh with no depth material of its own with one depth material it shares, and sets
// that one's map from each mesh's material; but the map's uniform is set only when the material has a map, so after a
// garment's draw it keeps the garment's map. A mesh with none drawn next (the ground, a kerb) binds it again: a
// texture disposed meanwhile was made again on the GPU and sent again, and kept for good, the one who disposed it
// gone (13 Dec 2026, Adam at scale: the crowd sent from L4 to L2 and back four times kept two or three 256 px fabric
// copies more each round, 8 of them made again by the shadow pass). A texture's version at 0 is one three never sends
// (WebGLTextures.setTexture2D): a stale uniform binds nothing there for that draw instead.

import type * as THREE from 'three';

/** `t` off the GPU for good (its owner makes another if it is wanted again) */
export function retireTexture(t: THREE.Texture): void {
  t.dispose();
  t.version = 0;
}
