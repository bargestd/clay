// The hero's house and his dock where they stand, on the sea's page (playground/surf.html?home=1): the game's own modules (src/home), put on the real ground before the real sea.
import type * as THREE from 'three';
import type { Quality } from '../core/quality';
import { Dock } from '../home/dock';
import { House, houseReach } from '../home/house';
import { HOME } from '../home/place';
import type { SharedUniforms } from '../render/materials';

export async function surfHome(scene: THREE.Scene, renderer: THREE.WebGLRenderer, shared: SharedUniforms, q: Quality): Promise<{ house: House; dock: Dock; update(camera: THREE.Camera, dt: number): void }> {
  const house = await House.make(scene, renderer, shared, HOME, houseReach(q), q.shadowCascades > 0), dock = new Dock(scene, shared, house, q.shadowCascades > 0);
  return { house, dock, update: (c, dt) => { house.update(c, dt, shared.uNight.value); dock.update(c, shared.uNight.value); } };
}
