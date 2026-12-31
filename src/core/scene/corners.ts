// Whether a material's shader leaves its corners where the geometry has them: read from the shader's own text as it goes to the GPU, once a shader, so nothing has to be remembered of a new
// material (src/core/scene). One that writes `transformed` (or the place on the screen) in any way three's own parts do not is taken to put them somewhere else.
import type * as THREE from 'three';

/** what three writes there itself: the corner as it is; morphs, bones and displacement maps (things with those are never judged by their corners) */
const OWN = [/vec3 transformed = (vec3\( ?position ?\)|position);/g, /transformed \*= morphTargetBaseInfluence;/g, /if \( morphTargetInfluences\[ i \] != 0\.0 \) transformed \+= [^;]*;/g, /transformed = \( bindMatrixInverse \* skinned \)\.xyz;/g,
  /transformed \+= normalize\( objectNormal \) \* \( texture2D\( displacementMap[^;]*;/g];
const MOVES = /\btransformed(\s*\.\s*[xyzrgb]+)?\s*([-+*/]?=)(?!=)|\bvec3\s+[^;=]*,\s*transformed\s*=/;
// (a copy thrown away, off the picture or into one point; and one brought nearer the eye by a share of the way: where it is seen it is where it was)
const HARMLESS = [/gl_Position = vec4\( ?[-\d., ]+ ?\);/g, /\btransformed = vec3\( ?0\.0 ?\);/g, /mvPosition\.xyz \*= 0\.99\d*;/g, /gl_Position\.z\s*[-+*]?=(?!=)[^;]*;/g,
  /vec4 mvPosition = vec4\( transformed, 1\.0 \);/g, /mvPosition = (batchingMatrix|instanceMatrix|modelViewMatrix) \* mvPosition;/g];
const PLACE = /gl_Position = projectionMatrix \* mvPosition;/g, ANY = /\b(gl_Position|mvPosition)(\.[xyzw]+)?\s*[-+*/]?=(?!=)/;
/** what a shader says of the line that moves a corner, on that line itself: `core: room 2` (no farther than that, m) or `core: corners a b c d` (they are in those attributes, a face an instance), each in a comment */
const SAYS = /[^\n]*\/\* core: (room|corners) ([^*]+) \*\/[^\n]*/g;
export interface Corners { /** how far from where the geometry has them (m) */ room: number; /** the attributes that hold a face's own four */ of?: string[] }
/** null: nobody knows where they are put */
export function read(vertex: string): Corners | null {
  const c: Corners = { room: 0 };
  let s = vertex.replace(SAYS, (_, what: string, v: string) => { if (what === 'room') c.room += parseFloat(v); else c.of = v.trim().split(/\s+/); return ''; });
  s = s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''); if (!/void main\s*\(/.test(s)) return null;
  for (const r of OWN) s = s.replace(r, ''); for (const r of HARMLESS) s = s.replace(r, '');
  if (!s.includes('gl_Position = projectionMatrix * mvPosition;')) return null;
  return ANY.test(s.replace(PLACE, '')) || MOVES.test(s) ? null : c;
}

const told = new WeakMap<WebGLShader, Corners | null>(), known = new WeakMap<THREE.Material, Corners | null>();
let renderer: THREE.WebGLRenderer | null = null;
/** how many shaders have gone by: what was not known may be now */
export let shaders = 0;
export function readShaders(r: THREE.WebGLRenderer): void {
  if (renderer) return; renderer = r;
  const gl = r.getContext() as WebGL2RenderingContext, send = gl.shaderSource;
  gl.shaderSource = function (this: WebGL2RenderingContext, s: WebGLShader, text: string) { if (text.includes('gl_Position')) { told.set(s, read(text)); shaders++; } send.call(gl, s, text); };
}
/** where a material's shader puts its corners; null: nobody knows; undefined: it has not been compiled yet */
export function corners(m: THREE.Material): Corners | null | undefined {
  const k = known.get(m); if (k !== undefined) return k;
  const p = (renderer?.properties.get(m) as { currentProgram?: { vertexShader?: WebGLShader } } | undefined)?.currentProgram?.vertexShader, v = p ? told.get(p) : undefined; if (v === undefined) return undefined;
  known.set(m, v); return v;
}
