// The car makers' own test of a panel, for the playgrounds: lit stripes mirrored in the paint in place of the street. On an even panel they run on in clean lines; where its normals are
// off they kink (docs/research/car-paint/README.md: this is how wasm/accra-cabin fair.rs was made and is checked). `dark`: nothing to mirror, only what the paint gives back of its own.
import * as THREE from 'three';
import { MIRROR } from '../render/lighting/street';

export type Mirrored = '' | 'stripes' | 'dark';
const made = new Map<Mirrored, THREE.CubeTexture>();
function cube(kind: Mirrored): THREE.CubeTexture {
  const was = made.get(kind); if (was) return was;
  const n = 256, H = THREE.DataUtils.toHalfFloat, one = H(1), lit = H(6), none = H(kind === 'dark' ? 0 : 0.02), faces: THREE.DataTexture[] = [];
  for (let f = 0; f < 6; f++) {
    const a = new Uint16Array(n * n * 4);
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
      const s = (2 * (x + 0.5)) / n - 1, t = (2 * (y + 0.5)) / n - 1, up = f === 2 ? 1 : f === 3 ? -1 : -t, l = Math.sqrt(1 + s * s + t * t), e = (Math.asin(up / l) / Math.PI) * 22.5;
      a[i] = a[i + 1] = a[i + 2] = kind === 'stripes' && e - Math.floor(e) < 0.5 ? lit : none; a[i + 3] = one;
    }
    const d = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.HalfFloatType); d.needsUpdate = true; faces.push(d);
  }
  const c = new THREE.CubeTexture(faces as unknown as HTMLImageElement[]); c.format = THREE.RGBAFormat; c.type = THREE.HalfFloatType; c.generateMipmaps = true; c.minFilter = THREE.LinearMipmapLinearFilter; c.magFilter = THREE.LinearFilter; c.needsUpdate = true;
  made.set(kind, c); return c;
}
// (the street's own is still taken as the eye goes about; what is held here is what the paint is given meanwhile)
let street = MIRROR.uStreet.value, at = MIRROR.uStreetAt.value.w, held: Mirrored = '';
export function mirrored(kind: Mirrored): void {
  const U = MIRROR.uStreet;
  if (!held && kind) { street = U.value; at = MIRROR.uStreetAt.value.w; Object.defineProperty(U, 'value', { configurable: true, enumerable: true, get: () => cube(held), set: (v: THREE.Texture | null) => { street = v; } }); }
  held = kind;
  if (kind) MIRROR.uStreetAt.value.w = 1; else { Object.defineProperty(U, 'value', { configurable: true, enumerable: true, writable: true, value: street }); MIRROR.uStreetAt.value.w = street ? 1 : at; }
}
