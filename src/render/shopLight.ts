// The daylight the shops' insides are lit by (src/render/shopStock.ts), from the lighting's own sun and sky: set once a frame
// with the lights (nine numbers; src/render/lighting/index.ts), nothing while Quality.shopRoom is 0.
import * as THREE from 'three';
import { shopStockUniforms } from './shopStock';

const SKY = new THREE.Color();

export const shopLight = {
  on: false,
  /** the one set of uniforms every shop in the city shares */
  u: shopStockUniforms(),
  /** `sun`: its position towards it from the origin, as the lighting keeps it */
  set(sun: { position: THREE.Vector3; color: THREE.Color; intensity: number }, hemi: THREE.HemisphereLight): void {
    const u = this.u, up = Math.max(0, u.uShopSunDir.value.copy(sun.position).normalize().y);
    u.uShopSun.value.copy(sun.color).multiplyScalar(sun.intensity);
    // (a wall's share of the sky: the hemisphere's, half sky and half ground, about doubled by the sky's environment, and
    // what the sunlit street throws up)
    SKY.copy(hemi.color).lerp(hemi.groundColor, 0.5).multiplyScalar(hemi.intensity * 2);
    u.uShopSky.value.copy(u.uShopSun.value).multiplyScalar(0.2 * up).add(SKY);
  },
};
