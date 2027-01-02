// What a developer's clouds are written against (public/clay/scripts.md "Clouds of your own"): ../shader.ts's names, and these two ways of asking theirs.
import type { Prop } from '../../script/files';
import { head, own } from '../shader';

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
