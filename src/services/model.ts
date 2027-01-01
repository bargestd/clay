// A model made by wasm/accra-yard as three draws it, in the kit's own vertices (src/render/kit/material.ts) or a picture's.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import init, { type Model } from './wasm/accra_yard.js';

/** the module, once for the page (the pumps and workshops' places, their models: whoever asks first) */
export const yardReady: Promise<void> = init().then(() => undefined);
export type KitModelBuffers = Model;
/** `as`: 'kit' the kit's material, 'sign' a texture over one sign, 'glow' the same and how far each face is lit from behind. `who`: whose memory it is counted as */
export function modelGeometry(m: Model, who: string, as: 'kit' | 'sign' | 'glow' = 'kit'): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.positions(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normals(), 4, true));
  if (as === 'kit') { g.setAttribute('color', new THREE.BufferAttribute(m.colours(), 3, true)); g.setAttribute('aKUv', new THREE.BufferAttribute(m.uvs(), 2)); g.setAttribute('aKit', new THREE.BufferAttribute(m.kit(), 4)); }
  else { g.setAttribute('uv', new THREE.BufferAttribute(m.uvs(), 2)); if (as === 'glow') { const k = m.kit(); g.setAttribute('aGlow', new THREE.BufferAttribute(new Uint8Array(k.length / 4).map((_, i) => k[i * 4 + 3]), 1, true)); } }
  const idx = m.indices(); g.setIndex(new THREE.BufferAttribute(g.getAttribute('position').count < 65536 ? Uint16Array.from(idx) : idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); m.free();
  let bytes = 0; for (const a of Object.values(g.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength; memory.add(who, bytes + g.index!.array.byteLength);
  return g;
}
