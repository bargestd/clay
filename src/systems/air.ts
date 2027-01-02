// What the air is like now, once for every system that asks (a sky, clouds, weather: ./sky, ./clouds, ./weather): the sun and its light, the sky's own, the hour, how much of the sky is
// covered, how far the wind has carried what it carries; and one table of noise for all of their shaders, made the first time one is used.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { into } from '../core/frame/picture';
import { wind, windToward } from '../core/wind';
import type { Lighting } from '../render/lighting';
import type { Sky } from '../render/sky';
import { memory } from '../stream/memory';
import { NOISE, VERT } from './shader';

/** for whoever draws with it (three's axes: x east, y up, z south) */
export interface Air { time: { value: number }; drift: { value: THREE.Vector2 }; sun: { value: THREE.Vector3 }; sunLight: { value: THREE.Color }; skyLight: { value: THREE.Color }; night: { value: number }; cover: { value: number } }
/** the plain sky is painted brighter beside its sun than a real one, and white in it has to be as much brighter */
const PLAIN = 1.5;

/** a table of noise for everybody's clouds, made on the graphics card the first time some are used */
function noiseOf(renderer: THREE.WebGLRenderer): THREE.Texture {
  const n = 64, to = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  to.texture.wrapS = to.texture.wrapT = to.texture.wrapR = THREE.RepeatWrapping;
  const uZ = { value: 0 }, m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: NOISE, uniforms: { uZ }, depthTest: false, depthWrite: false }), quad = new FullScreenQuad(m);
  const draw = (r: THREE.WebGLRenderer): void => quad.render(r);
  for (let z = 0; z < n; z++) { uZ.value = (z + 0.5) / n; into(renderer, to, z, draw, renderer); }
  m.dispose(); memory.add('cloud noise', n * n * n * 2);
  return to.texture;
}

export function airIn({ renderer, sky, lighting, cover }: { renderer: THREE.WebGLRenderer; sky: Sky; lighting: Lighting | null; /** how much of the sky the weather has covered */ cover(): number }) {
  const air: Air = { time: { value: 0 }, drift: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunLight: { value: new THREE.Color() }, skyLight: { value: new THREE.Color() }, night: { value: 0 }, cover: { value: 0 } };
  const toward = { x: 0, z: 0 };
  let table: THREE.Texture | null = null;
  return {
    air, noise: (): THREE.Texture => (table ??= noiseOf(renderer)),
    /** a frame, before any of them. The wind carries whatever it is, so another in its place does not begin again */
    frame(dt: number): void {
      const t = Math.min(dt, 0.1), s = (lighting?.sun ?? sky.sun) as THREE.Light;
      air.time.value += t; windToward(toward); air.drift.value.x += toward.x * wind.speed * t; air.drift.value.y += toward.z * wind.speed * t;
      air.sun.value.copy(s.position).normalize(); air.night.value = sky.night ? 1 : 0; air.cover.value = cover();
      // (something white full in the sun gives back the sun's light over pi; in the shade, the sky's own)
      air.sunLight.value.copy(s.color).multiplyScalar((s.intensity * (lighting ? 1 : PLAIN)) / Math.PI); air.skyLight.value.copy(sky.hemi.color).multiplyScalar((sky.lit[1] * 1.6) / Math.PI);
    },
  };
}
export type AirIn = ReturnType<typeof airIn>;
