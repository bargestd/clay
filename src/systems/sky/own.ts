// One of a developer's own skies, made ready to run from what its script says: a shader (`shader`), or six pictures of it they draw on the graphics card by hand (`start`). Either comes to
// the same: one material that gives the sky's light along any way, for the eye, for what is lit and for what is mirrored.
import * as THREE from 'three';
import type { Runs, System, Theirs, Values } from '../door';
import { handOn, type Hand, type On, type View } from '../hand';
import { head, namesFit, numbersOf, own, ready, SCREEN, screenSets, setsOf, tried, VERT } from '../shader';

/** what light() is told, and what it may give back: colours as '#rrggbb', `sunlight` and `skylight` 1 as on a clear day */
export interface LightAsk { sun: [number, number, number]; height: number; night: boolean; cover: number; props: Values }
export interface LightSaid { sun?: string; sunlight?: number; sky?: string; ground?: string; skylight?: number; haze?: string }
export interface SkyRun extends Runs {
  /** none: our own sky, which src/render draws */
  look?: THREE.RawShaderMaterial;
  /** the upper half of it in small, for what it lights with */
  small?: THREE.RawShaderMaterial;
  light?(on: LightAsk): LightSaid | undefined;
  /** it has something to show under the horizon too: no haze is laid there */
  round?: boolean;
  /** drawn by hand: a side of its box; `moves`: for ever, not only after a change */
  draw?(v: View): void;
  moves?: boolean;
  box?: THREE.WebGLCubeRenderTarget;
}

/** how the small picture of it is kept: 8 bits a colour, up to this much light */
export const MOST = 8;
const LOOK = /* glsl */ `in vec3 position; uniform mat4 projectionMatrix, viewMatrix; out vec2 vUv; out vec3 clWay;
void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 0.5, 1.0); clWay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
// (not a number, or no end of light: nothing there, or the whole picture would go with it)
const ASK = /* glsl */ `vec3 clSky(vec3 way) { vec3 c = sky(uEye, way); return c.r < 1e5 && c.g < 1e5 && c.b < 1e5 ? max(c, 0.0) : vec3(0.0); }`;
export function skyOf(on: On & { /** Quality.skyBox */ side: number }): (o: Theirs) => System<SkyRun> {
  return (o) => {
    const w = o.what as { name?: unknown; about?: unknown; shader?: unknown; quality?: unknown; start?: unknown; light?: unknown; round?: unknown; moves?: unknown };
    const hand = typeof w.start === 'function' ? w.start as Hand : null, shader = typeof w.shader === 'string' ? w.shader : '';
    return {
      id: o.id, file: o.file || undefined, props: o.props, name: String(w.name || o.id.split(':')[1]), about: w.about ? String(w.about) : undefined,
      async start(set) {
        namesFit(o.props);
        const numbers = numbersOf(w.quality, on.preset);
        if (!hand && !/\bvec3\s+sky\s*\(/.test(shader)) throw new Error('a sky needs a shader with “vec3 sky(vec3 from, vec3 way)” in it, or a start() that draws it');
        const made = hand && await handOn(on, hand, numbers, set);
        const box = made ? new THREE.WebGLCubeRenderTarget(on.side, { type: THREE.HalfFloatType, depthBuffer: false }) : undefined;
        try {
          const code = made ? 'uniform samplerCube clBox;\nvec3 sky(vec3 from, vec3 way) { return textureLod(clBox, way, 0.0).rgb; }' : own(shader), { uniforms: theirs, take } = setsOf(o.props);
          take(set);
          const asks = `uniform vec3 uEye;\n${code}\n${ASK}\n`, top = head(o.props, numbers), gl = on.renderer.getContext() as WebGL2RenderingContext;
          const view = `${top}in vec3 clWay; uniform float clMost;\n${asks}${SCREEN}\nvoid main() { clOut = vec4(clScreen(min(clSky(normalize(clWay)), clMost)) + clTo * (grain() - 0.5) / 255.0, 1.0); }`;
          const small = `${top}${asks}void main() { float a = vUv.x * 6.2831853, r = sqrt(1.0 - vUv.y * vUv.y); clOut = vec4(sqrt(min(clSky(vec3(cos(a) * r, vUv.y, sin(a) * r)) / ${MOST}.0, 1.0)), 1.0); }`;
          tried(gl, small, o, [shader]);
          const all = { ...on.air, clNoise: { value: on.noise() }, ...theirs, uEye: { value: new THREE.Vector3() }, ...screenSets(on.renderer), clMost: { value: 1e5 }, clBox: { value: box?.texture ?? null } };
          const plain = { glslVersion: THREE.GLSL3, depthWrite: false, blending: THREE.NoBlending, uniforms: all } as const;
          const run: SkyRun = {
            look: new THREE.RawShaderMaterial({ ...plain, vertexShader: LOOK, fragmentShader: view }), small: new THREE.RawShaderMaterial({ ...plain, depthTest: false, vertexShader: VERT, fragmentShader: small }),
            round: w.round === true, moves: w.moves === true, box,
            light: typeof w.light === 'function' ? (x) => (w.light as (x: LightAsk) => LightSaid | undefined)(x) : undefined,
            set(v) { take(v); made?.set(v); },
            stop() { run.look!.dispose(); run.small!.dispose(); box?.dispose(); made?.stop(); },
            ...(made && { draw: (v: View) => made.draw(v) }),
          };
          await ready(on.renderer, [run.look!, run.small!]);
          return run;
        } catch (e) { box?.dispose(); made?.stop(); throw e; }
      },
    };
  };
}
