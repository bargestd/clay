// What a developer's shaders are written against, whatever they are of (clouds, a sky, what falls): the same names on every preset, the same numbers of the air, the same noise, and what
// the compiler says of them given with its line in their own file.
import * as THREE from 'three';
import type { PresetName } from '../core/quality';
import { Placed, type Prop } from '../script/files';
import type { Theirs, Values } from './door';

/** every name here is taken: a prop of theirs cannot have it */
const AIR = /* glsl */ `
uniform float time, night, cover;
uniform vec2 drift;
uniform vec3 sun, sunLight, skyLight;`;
const TOOLS = /* glsl */ `
uniform highp sampler3D clNoise;
const mat3 clTurn = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
// (two readings turned against each other, so that the table's own size never shows as a repeat)
vec2 clRead(vec3 p) { p *= 0.125; return (textureLod(clNoise, p, 0.0).rg + textureLod(clNoise, clTurn * p * 1.13 + 0.37, 0.0).rg) * 0.5; }
float noise(vec3 p) { return clamp((clRead(p).r - 0.5) * 1.5 + 0.5, 0.0, 1.0); }
float noise(vec2 p) { return noise(vec3(p, 0.5)); }
float puff(vec3 p) { return clamp((clRead(p).g - 0.35) * 1.6, 0.0, 1.0); }
float puff(vec2 p) { return puff(vec3(p, 0.5)); }
float fbm(vec3 p) {
  float s = 0.0, a = 0.533;
  for (int i = 0; i < 4; i++) { s += a * textureLod(clNoise, p * 0.125, 0.0).r; p = clTurn * p * 2.03 + 1.7; a *= 0.5; }
  return clamp((s - 0.5) * 1.5 + 0.5, 0.0, 1.0);
}
float fbm(vec2 p) { return fbm(vec3(p, 0.5)); }
// how far along the way the air is that high, over a round earth (m); below 0: it is never met
float reach(vec3 from, vec3 way, float height) {
  float R = 6360000.0, r = R + from.y, b = r * way.y, c = (from.y - height) * (2.0 * R + from.y + height), d = b * b - c;
  if (d < 0.0) return -1.0;
  d = sqrt(d); return c < 0.0 ? -c / (b + d) : (b < 0.0 ? c / (d - b) : -1.0);
}`;
// 0 to 1, another in each place of the picture: where a walk through the cloud begins, so that its steps do not show as slices
const GRAIN = 'float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }';
/** straight to the screen, where no pass after it makes light into colours: as every material does it there (three's own words, after theirs so that their names stand) */
export const SCREEN = `#undef saturate
${THREE.ShaderChunk.tonemapping_pars_fragment}
uniform float clTo;
vec3 clScreen(vec3 c) { if (clTo < 0.5) return c; c = ACESFilmicToneMapping(c); return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }`;
/** what SCREEN asks for, and whether this drawing goes to the screen itself (each time before it is drawn) */
export const screenSets = (renderer: THREE.WebGLRenderer): Record<string, THREE.IUniform> => ({ clTo: { value: 0 }, toneMappingExposure: { get value() { return renderer.toneMappingExposure; } } });
export const toScreen = (r: THREE.WebGLRenderer): number => (r.getRenderTarget() === null && r.toneMapping !== THREE.NoToneMapping ? 1 : 0);
export const TAKEN = new Set(['time', 'night', 'cover', 'drift', 'sun', 'sunLight', 'skyLight', 'noise', 'puff', 'fbm', 'reach', 'grain', 'clouds', 'shade', 'sky', 'fall', 'sway', 'main', 'color', 'uRays', 'uEye', 'uMap', 'vUv', 'out', 'in',
  'float', 'int', 'bool', 'vec2', 'vec3', 'vec4', 'mat3', 'sample', 'texture', 'if', 'for', 'return', 'const', 'uniform', 'varying', 'attribute', 'input', 'output', 'filter', 'half', 'fixed', 'common', 'active', 'smooth', 'flat', 'switch', 'default']);

const TYPE: Partial<Record<Prop['type'], string>> = { number: 'float', yes: 'bool', color: 'vec3', choice: 'int' };
export const typeOf = (p: Prop): string | undefined => TYPE[p.type];

export const VERT = /* glsl */ `in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** `corners`: for the shader of the corners, which has no place in the picture yet */
export const head = (props: Record<string, Prop>, numbers: Record<string, number>, corners = false): string => `precision highp float; precision highp int;
${corners ? '#define grain() 0.5' : 'in vec2 vUv; out vec4 clOut;'}
${Object.entries(numbers).map(([k, v]) => `#define ${k} ${v}`).join('\n')}
${AIR}
${Object.entries(props).filter(([, p]) => typeOf(p)).map(([k, p]) => `uniform ${typeOf(p)} ${k};`).join('\n')}
${TOOLS}
${corners ? '' : GRAIN}
`;
/** theirs is numbered from 1, so what the compiler says is of their own lines */
export const own = (code: string): string => `#line 1 1\n${code}\n#line 1 0\n`;

/** the noise's table, a slice at a time: r a smooth one, g round puffs; eight of each from side to side, and the last meets the first */
export const NOISE = /* glsl */ `precision highp float; precision highp int; in vec2 vUv; out vec4 clOut; uniform float uZ;
vec3 h(vec3 p) { uvec3 q = uvec3(ivec3(mod(p, 8.0)) + 7) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return vec3(uvec3(n, n * 16807u, n * 48271u) >> 8) / 16777215.0; }
void main() {
  vec3 p = vec3(vUv, uZ) * 8.0, i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float n = 0.0, d = 9.0;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), w = mix(1.0 - u, u, c); n += w.x * w.y * w.z * dot(h(i + c) * 2.0 - 1.0, f - c); }
  for (int k = 0; k < 27; k++) { vec3 c = vec3(float(k % 3), float((k / 3) % 3), float(k / 9)) - 1.0, o = c + h(i + c + 8.0) - f; d = min(d, dot(o, o)); }
  clOut = vec4(n * 0.75 + 0.5, 1.0 - sqrt(d), 0.0, 1.0);
}`;

const AT: Record<PresetName, number> = { low: 0, medium: 1, high: 2, ultra: 3 };
/** each preset's number, where one is said for all four */
export function numbersOf(q: unknown, preset: PresetName): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries((q ?? {}) as Record<string, unknown>)) {
    const n = Array.isArray(v) ? Number(v[Math.min(AT[preset], v.length - 1)]) : Number(v);
    if (!/^[a-z]\w*$/i.test(k) || TAKEN.has(k) || !Number.isFinite(n)) throw new Error(`quality: “${k}” is four numbers, for Low, Medium, High and Ultra, under a name that is free`);
    out[k] = n;
  }
  return out;
}
/** tried on its own first: what the compiler says is given with the line of their file it is about */
export function tried(gl: WebGL2RenderingContext, code: string, o: Theirs, parts: (string | undefined)[], vertex = false): void {
  const s = gl.createShader(vertex ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER)!;
  gl.shaderSource(s, `#version 300 es\n${code}`); gl.compileShader(s);
  const ok = gl.getShaderParameter(s, gl.COMPILE_STATUS) as boolean, log = gl.getShaderInfoLog(s) ?? '';
  gl.deleteShader(s);
  if (ok || gl.isContextLost()) return;
  const m = /ERROR: (\d+):(\d+): (.*)/.exec(log), part = m && parts[+m[1] - 1];
  if (!m || !part) throw new Error(log.trim() || 'the shader cannot be read');
  const from = o.text?.indexOf(part) ?? -1, line = from >= 0 ? o.text!.slice(0, from).split('\n').length + +m[2] - 1 : 0, said = `${m[3].replace(/^'([^']*)' : /, '“$1”: ')}${line ? '' : ` (line ${m[2]} of the shader)`}`;
  throw new Placed(o.file, line, said);
}

/** a prop cannot have a name the shader has already */
export function namesFit(props: Record<string, Prop>): void { for (const [k, p] of Object.entries(props)) if (!/^[a-z]\w*$/i.test(k) || TAKEN.has(k)) throw new Error(`“${k}” cannot be the name of a ${p.type} here: it is taken, or no name for one`); }
/** what is set, as the shader has it: the same uniforms each time */
export function setsOf(props: Record<string, Prop>): { uniforms: Record<string, THREE.IUniform>; take(v: Values): void } {
  const uniforms: Record<string, THREE.IUniform> = {};
  return { uniforms, take(v) {
    for (const [k, p] of Object.entries(props)) if (typeOf(p)) {
      const x = v[k], to = p.type === 'color' ? new THREE.Color(String(x)) : p.type === 'choice' ? Math.max(0, p.list?.indexOf(String(x)) ?? 0) : x;
      if (uniforms[k]) uniforms[k].value = to; else uniforms[k] = { value: to };
    }
  } };
}
/** made ready beside the game, which goes on meanwhile; wrong all the same (a name of three's own, say): said */
export async function ready(renderer: THREE.WebGLRenderer, l: THREE.Material[]): Promise<void> {
  const s = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2), gl = renderer.getContext();
  for (const m of l) s.add(new THREE.Mesh(g, m));
  await renderer.compileAsync(s, new THREE.OrthographicCamera());
  g.dispose();
  for (const m of l) {
    const p = (renderer.properties.get(m) as { currentProgram?: { program: WebGLProgram } }).currentProgram?.program;
    if (p && !gl.isContextLost() && !gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`the shader cannot be used: ${gl.getProgramInfoLog(p)?.trim() || 'its parts do not fit'}`);
  }
}
