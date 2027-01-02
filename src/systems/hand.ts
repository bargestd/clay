// A system drawn by hand: its start() is given the graphics card itself and draws each picture with WebGL (clouds, a sky). What it is told of each, and the card put back as it was after it.
import * as THREE from 'three';
import { into } from '../core/frame/picture';
import type { PresetName } from '../core/quality';
import type { Air } from './air';
import type { Values } from './door';

/** an eye: the picture to draw into, where it is, and the way through each place of the picture: rays * (x, y, 1), x and y from -1 to 1 */
export interface View { to: THREE.WebGLRenderTarget; face: number; eye: THREE.Vector3; rays: THREE.Matrix3 }
/** what draws: the card, the preset, and where their noise comes from */
export interface On { renderer: THREE.WebGLRenderer; preset: PresetName; air: Air; noise(): THREE.Texture }

const turn = new THREE.Matrix3();
/** the way through each place of a camera's picture: turn * (x / f + .., y / f + .., -1) */
export function raysOf(c: THREE.Camera, to: THREE.Matrix3): void {
  const p = c.projectionMatrix.elements;
  to.set(1 / p[0], 0, p[8] / p[0], 0, 1 / p[5], p[9] / p[5], 0, 0, -1).premultiply(turn.setFromMatrix4(c.matrixWorld));
}
/** what a start() is handed for each picture. The same object every time: its numbers are of that picture alone */
export interface HandView { width: number; height: number; eye: Float32Array; rays: Float32Array; time: number; drift: Float32Array; sun: Float32Array; sunLight: Float32Array; skyLight: Float32Array; night: number; cover: number; props: Values; x: number; z: number; side: number }
export type Hand = (on: { gl: WebGL2RenderingContext; preset: PresetName; quality: Record<string, number> }) => Made | Promise<Made>;
export interface Made { frame(v: HandView): void; shade?(v: HandView): void; stop?(): void }

export async function handOn(on: On, start: Hand, numbers: Record<string, number>, set: Values) {
  const { renderer, air } = on, gl = renderer.getContext() as WebGL2RenderingContext;
  const made = await start({ gl, preset: on.preset, quality: numbers });
  renderer.resetState();
  if (typeof made?.frame !== 'function') throw new Error('what start() gives back needs a frame(view) that draws');
  const v: HandView = { width: 0, height: 0, eye: new Float32Array(3), rays: new Float32Array(9), time: 0, drift: new Float32Array(2), sun: new Float32Array(3), sunLight: new Float32Array(3), skyLight: new Float32Array(3), night: 0, cover: 0, props: set, x: 0, z: 0, side: 0 };
  // (the graphics card's state is theirs to change as they like: all of it is put back)
  const theirs = (draw: (v: HandView) => void): void => { renderer.clear(); try { draw(v); } finally { renderer.resetState(); } };
  const hand = (to: THREE.WebGLRenderTarget, face: number, draw: (v: HandView) => void): void => {
    v.width = to.width; v.height = to.height; v.time = air.time.value; v.night = air.night.value; v.cover = air.cover.value;
    air.drift.value.toArray(v.drift); air.sun.value.toArray(v.sun); air.sunLight.value.toArray(v.sunLight); air.skyLight.value.toArray(v.skyLight);
    into(renderer, to, face, theirs, draw);
  };
  const frame = (x: HandView): void => made.frame(x), shade = (x: HandView): void => made.shade!(x);
  return {
    set(x: Values): void { v.props = x; },
    stop(): void { try { made.stop?.(); } finally { renderer.resetState(); } },
    draw(w: View): void { w.eye.toArray(v.eye); w.rays.toArray(v.rays); hand(w.to, w.face, frame); },
    shade: made.shade ? (to: THREE.WebGLRenderTarget, x: number, z: number, side: number): void => { v.x = x; v.z = z; v.side = side; hand(to, 0, shade); } : undefined,
  };
}
