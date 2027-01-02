// One of a developer's own cloud systems, made ready to run from what its script says: a shader (`shader`, and `shade` where they work the shade on the ground out
// themselves), or a picture they draw on the graphics card by hand (`start`). Either answers the same: how the sky looks from here, and how much of the sun is kept from the ground.
import { into } from '../../core/frame/picture';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Runs, System, Theirs, Values } from '../door';
import { handOn, type Hand, type On, type View } from '../hand';
import { namesFit, numbersOf, ready, setsOf, tried, VERT } from '../shader';
import { shadeOf, viewOf } from './glsl';

export interface CloudsRun extends Runs {
  /** our own are drawn with our sky and need none of this */
  draw?(v: View): void;
  /** how much of the sun is kept from a square of ground (its corner x, z and its side, m), into `to`; none: it lays no shade */
  shade?(to: THREE.WebGLRenderTarget, x: number, z: number, side: number): void;
}

/** checked, and a system like ours from then on */
export function cloudsOf(on: On): (o: Theirs) => System<CloudsRun> {
  return (o) => {
    const w = o.what as { name?: unknown; about?: unknown; shader?: unknown; shade?: unknown; height?: unknown; quality?: unknown; start?: unknown }, shader = typeof w.shader === 'string' ? w.shader : '', hand = typeof w.start === 'function' ? w.start as Hand : null;
    return {
      id: o.id, file: o.file, props: o.props, name: String(w.name || o.id.split(':')[1]), about: w.about ? String(w.about) : undefined,
      async start(set) {
        namesFit(o.props);
        const numbers = numbersOf(w.quality, on.preset);
        if (hand) return byHand(on, hand, numbers, set);
        if (!/\bvec4\s+clouds\s*\(/.test(shader)) throw new Error('clouds need a shader with “vec4 clouds(vec3 from, vec3 way)” in it, or a start() that draws them');
        const shade = typeof w.shade === 'string' ? w.shade : undefined;
        return byShader(on, o, shader, w.shade !== false, shade, Number(w.height) || 0, numbers, set);
      },
    };
  };
}

const plain = { blending: THREE.NoBlending, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, vertexShader: VERT } as const;
async function byShader(on: On, o: Theirs, code: string, shades: boolean, shade: string | undefined, height: number, numbers: Record<string, number>, set: Values): Promise<CloudsRun> {
  const { renderer, air } = on, { props } = o, gl = renderer.getContext() as WebGL2RenderingContext;
  const view = viewOf(code, props, numbers), ground = shades ? shadeOf(code, shade, height, props, numbers) : '';
  tried(gl, view, o, [code]); if (ground) tried(gl, ground, o, [code, shade]);
  const { uniforms: theirs, take } = setsOf(props);
  take(set);
  const all = { ...air, clNoise: { value: on.noise() }, ...theirs }, uRays = { value: new THREE.Matrix3() }, uEye = { value: new THREE.Vector3() }, uMap = { value: new THREE.Vector3() };
  const look = new THREE.RawShaderMaterial({ ...plain, fragmentShader: view, uniforms: { ...all, uRays, uEye } }), from = ground ? new THREE.RawShaderMaterial({ ...plain, fragmentShader: ground, uniforms: { ...all, uMap } }) : null;
  const quad = new FullScreenQuad(look);
  await ready(renderer, from ? [look, from] : [look]);
  const paint = (r: THREE.WebGLRenderer): void => quad.render(r);
  const run: CloudsRun = {
    set: take,
    stop() { look.dispose(); from?.dispose(); },
    draw(v) { uRays.value.copy(v.rays); uEye.value.copy(v.eye); quad.material = look; into(renderer, v.to, v.face, paint, renderer); },
  };
  if (from) run.shade = (to, x, z, side) => { uMap.value.set(x, z, side); quad.material = from; into(renderer, to, 0, paint, renderer); };
  return run;
}

const byHand = (on: On, start: Hand, numbers: Record<string, number>, set: Values): Promise<CloudsRun> => handOn(on, start, numbers, set);
