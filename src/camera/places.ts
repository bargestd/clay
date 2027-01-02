// What the area the camera is in sets of it, where whoever plays is the camera itself (an exported game, src/player; a project played in
// the editor): seeing wider or closer, and shaken. Farther back, higher or stood somewhere needs somebody to look at, and is the game's own
// (src/game/kit/cameras.ts). And the shake of whatever else asks for it there (src/camera/shake.ts).
//
// Nothing is fetched while no area sets the camera and nothing shakes. Cost: under 1 us a frame, a look at who is where ten times a second.
import type { PerspectiveCamera } from 'three';
import { packCameras } from '../game/kit/cameras';
import type { Places } from '../wasm/camera/clay_camera.js';
import { shaking } from './shake';

export interface CameraSet { /** once a frame, after the camera is set */ frame(dt: number): void; /** as it was before */ end(): void }
/** `strength`: Quality.cameraShake */
export function cameraPlaces(camera: PerspectiveCamera, list: Parameters<typeof packCameras>[0], ground: (x: number, y: number) => number, strength: number): CameraSet {
  const { areas, views } = packCameras(list, ground);
  let p: Places | null = null, own = 0, was = false, over = false;
  shaking.allow(strength);
  if (views.length) void Promise.all([import('../wasm/camera/clay_camera.js'), shaking.start()]).then(async ([m]) => { await m.default(); if (over) return; p = new m.Places(); p.set(areas, views); }).catch((e: unknown) => console.error('the camera\'s areas', e));
  const see = (fov: number): void => { if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); } };
  return {
    frame(dt) {
      if (p) {
        const { x, y, z } = camera.position, on = p.step(x, y, z, dt);
        if (on || was) {
          if (!was) own = camera.fov;
          was = on;
          see(Math.min(110, Math.max(15, own + p.wide()))); shaking.hold(p.shake());
        }
      }
      shaking.frame(camera, dt);
    },
    end() { over = true; if (was) see(own); was = false; p?.free(); p = null; shaking.hold(0); },
  };
}
