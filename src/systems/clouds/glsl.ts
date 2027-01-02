// What a developer's clouds are written against (public/clay/scripts.md "Clouds of your own"): the same names whatever the preset and whichever sky is behind them.
import type { Prop } from '../../script/files';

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
// 0 to 1, another in each place of the picture: where a walk through the cloud begins, so that its steps do not show as slices
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
// how far along the way the air is that high, over a round earth (m); below 0: it is never met
float reach(vec3 from, vec3 way, float height) {
  float R = 6360000.0, r = R + from.y, b = r * way.y, c = (from.y - height) * (2.0 * R + from.y + height), d = b * b - c;
  if (d < 0.0) return -1.0;
  d = sqrt(d); return c < 0.0 ? -c / (b + d) : (b < 0.0 ? c / (d - b) : -1.0);
}`;
export const TAKEN = new Set(['time', 'night', 'cover', 'drift', 'sun', 'sunLight', 'skyLight', 'noise', 'puff', 'fbm', 'reach', 'grain', 'clouds', 'shade', 'main', 'color', 'uRays', 'uEye', 'uMap', 'vUv', 'out', 'in',
  'float', 'int', 'bool', 'vec2', 'vec3', 'vec4', 'mat3', 'sample', 'texture', 'if', 'for', 'return', 'const', 'uniform', 'varying', 'attribute', 'input', 'output', 'filter', 'half', 'fixed', 'common', 'active', 'smooth', 'flat', 'switch', 'default']);

const TYPE: Partial<Record<Prop['type'], string>> = { number: 'float', yes: 'bool', color: 'vec3', choice: 'int' };
export const typeOf = (p: Prop): string | undefined => TYPE[p.type];

export const VERT = /* glsl */ `in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const head = (props: Record<string, Prop>, numbers: Record<string, number>): string => `precision highp float; precision highp int;
in vec2 vUv; out vec4 clOut;
${Object.entries(numbers).map(([k, v]) => `#define ${k} ${v}`).join('\n')}
${AIR}
${Object.entries(props).filter(([, p]) => typeOf(p)).map(([k, p]) => `uniform ${typeOf(p)} ${k};`).join('\n')}
${TOOLS}
`;
/** theirs is numbered from 1, so what the compiler says is of their own lines */
const own = (code: string): string => `#line 1 1\n${code}\n#line 1 0\n`;

/** the sky as some eye sees it: their colour and how much is covered, kept with the colour taken times that */
export const viewOf = (code: string, props: Record<string, Prop>, numbers: Record<string, number>): string => `${head(props, numbers)}uniform mat3 uRays; uniform vec3 uEye;
${own(code)}
void main() {
  vec3 way = normalize(uRays * vec3(vUv * 2.0 - 1.0, 1.0));
  vec4 c = clouds(uEye, way); float a = clamp(c.a, 0.0, 1.0);
  // (not a number, or no end of light: nothing there, or the whole picture would go with it)
  clOut = a > 0.0 && c.r < 1e4 && c.g < 1e4 && c.b < 1e4 ? vec4(max(c.rgb, 0.0) * a, a) : vec4(0.0);
}`;
/** how much of the sun they keep from each place on the ground: what they say of it, or what stands between it and the sun in the clouds themselves */
export const shadeOf = (code: string, shade: string | undefined, height: number, props: Record<string, Prop>, numbers: Record<string, number>): string => `${head(props, numbers)}uniform vec3 uMap;
${own(code)}
${shade ? `#line 1 2\n${shade}\n#line 1 0\n` : ''}
void main() {
  vec2 at = uMap.xy + vUv * uMap.z;
  float a = ${shade ? `shade(at + sun.xz / max(sun.y, 0.05) * float(${height}))` : 'clouds(vec3(at.x, 0.0, at.y), sun).a'};
  clOut = vec4(a > 0.0 ? min(a, 1.0) : 0.0, 0.0, 0.0, 1.0);
}`;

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
