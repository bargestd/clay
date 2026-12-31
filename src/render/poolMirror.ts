// What stands about mirrored in the water the rain leaves on the ground (Quality.rainWet 2, High and Ultra; asked for on 24 Dec 2026: the
// puddles were flat pale cut-outs). The ground's own shader gives a puddle the sky (rainWet.ts GREY) and says in the picture's alpha how much
// of a pixel stands under water (its MARK); this pass goes over those pixels alone, sends the eye's ray off the water, ruffled by the same
// drops' rings, through the picture's depth, and lays what it meets over the sky there.
//
// Its place is just after the scene is drawn: the sea's own pass, after it, makes the alpha plain again.
//
// Cost: nothing (no pass, no memory) till water stands on the ground, some three and a half minutes into a downpour. Then a copy of the
// picture at half its size, and one look at that copy a pixel; where there is a puddle within 50 m, 9 hashes for its rings and at most 33
// looks at the depth and four at the copy. No blur, no history: rings break a mirror up anyway. (TypeScript: GPU calls alone.)
import * as THREE from 'three';
import { Pass, type EffectComposer } from 'postprocessing';
import { memory } from '../stream/memory';
import { LOW, OUTSIDE, plan } from '../core/frame/plan';
import { rainFallen, rainPars, RAIN_POOLS, rainUniforms, rainWet } from './rainWet';

const FAR = 50;
const VERT = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** half the picture's size, a pixel for four, and how much of it is puddle in place of its alpha */
const COPY = /* glsl */ `
  uniform sampler2D tScene; in vec2 vUv; out vec4 o;
  void main() { vec4 c = texelFetch(tScene, ivec2(gl_FragCoord.xy) * 2, 0); o = vec4(min(c.rgb, vec3(12.0)), c.a > 0.9035 && c.a < 0.976 ? clamp((c.a - 0.9) / 0.07, 0.0, 1.0) : 0.0); }`;
const frag = (): string => /* glsl */ `
  uniform sampler2D tCopy; uniform highp sampler2D tDepth; uniform mat4 uProj, uProjInv, uCam; uniform float uPx;
  in vec2 vUv; out vec4 o;
  ${rainPars()}
  vec3 seen(vec2 uv) { vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, texture(tDepth, uv).r * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
  void main() {
    float pool = texture(tCopy, vUv).a;
    if (pool < 0.02) discard;
    vec3 P = seen(vUv); float d = length(P);
    if (d > ${FAR.toFixed(1)}) discard;
    vec3 V = mat3(uCam) * (P / d);
    vec2 g = 0.4 * rwRings(V.xz * d + uRainAt.xz, d * uPx / sqrt(max(-V.y, 0.08)));
    vec3 N = normalize(vec3(-g.x, 1.0, -g.y)), R = reflect(V, N);
    if (R.y < 0.0) R.y = -R.y;
    float F = 0.02 + 0.98 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0);
    vec3 Rv = transpose(mat3(uCam)) * R;
    // (steps that grow: a can stands a hand from its own feet in the water, a hut ten metres off)
    // (each pixel's begin at a place of its own: with the same steps for all, what is thinner than a step where the ray crosses it, a horse's slanting leg, its
    // tail, was met in one band of rows and missed in the next, and stood in the water in blocks, 25 Dec 2026)
    float own = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = (0.03 + 0.004 * d) * (1.0 + 0.26 * own), dt = t, hit = 0.0, was = -1.0; vec2 at = vUv, in_ = vec2(0.0);
    for (int i = 0; i < 22; i++) {
      vec3 Q = P + Rv * t;
      if (Q.z > -0.05) break;
      vec4 s = uProj * vec4(Q, 1.0); vec2 uv = s.xy / s.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
      float dz = seen(uv).z - Q.z;
      // (it has gone behind something in this step: where, by halves and then along the line between the last two. By halves alone the letters on a
      // hull stood in the water in blocks; and what lies far before the ray there it has passed behind, not met: taken as met it made a comb of her bow)
      if (dz > 0.002 * d && was <= 0.002 * d) {
        float a = t - dt, b = t, da = was, db = dz;
        for (int j = 0; j < 7; j++) {
          float m = 0.5 * (a + b); vec3 M = P + Rv * m; vec4 q = uProj * vec4(M, 1.0);
          float e = seen(q.xy / q.w * 0.5 + 0.5).z - M.z;
          if (e > 0.0) { b = m; db = e; } else { a = m; da = e; }
        }
        // (what the ray comes up behind it has not met, but passed under. How far behind is asked some pixels in from the edge: at the very edge her side turns
        // away from the eye, its depth is another from column to column, and her bow ended in teeth. And it fades)
        vec4 qb = uProj * vec4(P + Rv * b, 1.0); vec2 ub = qb.xy / qb.w * 0.5 + 0.5;
        // (three places in from it, and a wide fade: the edge goes in steps of a pixel, and by one place alone every step was a stripe in the puddle. Where the
        // thing is over before that, a drop's splash say, there is nothing to pass behind: taken as met, a splash hung a white bar under itself)
        float len = max(length((ub - vUv) * vec2(textureSize(tDepth, 0))), 5.0), thick = 0.1 + 0.02 * d, in3 = 0.0;
        for (int j = 1; j < 4; j++) {
          vec3 M = P + Rv * (b * (1.0 + 4.0 * (float(j) - 0.5 + own) / len)); vec4 qm = uProj * vec4(M, 1.0);
          float over = seen(qm.xy / qm.w * 0.5 + 0.5).z - M.z; in3 += over < -0.5 * thick ? 0.0 : 1.0 - smoothstep(0.1, 1.5, over / thick);
        }
        hit = mix(1.0, in3 / 3.0, smoothstep(0.03, 0.2, -da));
        if (hit > 0.0) {
          vec4 q = uProj * vec4(P + Rv * mix(a, b, clamp(-da / max(db - da, 1e-5), 0.0, 1.0)), 1.0);
          vec2 z = vec2(textureSize(tDepth, 0)), w = (ub - vUv) * z;
          at = q.xy / q.w * 0.5 + 0.5; in_ = w / max(length(w), 1.0) * smoothstep(0.03, 0.2, -da) / z; break;
        }
      }
      was = dz; dt *= 1.26; t += dt;
    }
    if (hit <= 0.0) discard;
    vec2 e = smoothstep(vec2(0.0), vec2(0.06), at) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - at);
    // (what lies there already has the sky's share in it, F of the way: a little more than F takes it out again)
    float k = pool * hit * e.x * e.y * smoothstep(${FAR.toFixed(1)}, ${(FAR * 0.6).toFixed(1)}, d) * clamp(0.03 + 1.7 * F, 0.0, 0.96);
    vec3 c = texture(tCopy, at + in_).rgb;
    // (over an outline, where what the ray had before it was far off, the colour is four from inside it: on the line itself the half-size copy holds half of what
    // lies behind, and the line goes in steps of a pixel: a boat's foot stood in the water as a pale comb, and its puddles were hatched)
    if (in_ != vec2(0.0)) c = 0.25 * (c + texture(tCopy, at + in_ * 3.0).rgb + texture(tCopy, at + in_ * 5.0).rgb + texture(tCopy, at + in_ * 7.0).rgb);
    o = vec4(c * k, k);
  }`;

export class PoolMirror extends Pass {
  private readonly tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
  private readonly own = new THREE.Scene();
  private readonly take: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;
  private copy: THREE.WebGLRenderTarget | null = null;
  private readonly part = plan.part('the puddles\' mirror', { needs: OUTSIDE | LOW });
  constructor(private readonly view: THREE.PerspectiveCamera) {
    super('PoolMirrorPass');
    this.needsDepthTexture = true; this.needsSwap = false;
    const plain = { glslVersion: THREE.GLSL3, vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false } as const;
    this.take = new THREE.ShaderMaterial({ ...plain, uniforms: { tScene: { value: null } }, fragmentShader: COPY, blending: THREE.NoBlending });
    this.lay = new THREE.ShaderMaterial({ ...plain, fragmentShader: frag(), transparent: true,
      uniforms: { ...rainUniforms, tCopy: { value: null }, tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Matrix4() }, uPx: { value: 0.001 } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.tri.frustumCulled = false; this.own.add(this.tri);
  }
  /** its two programs, before the rain needs them */
  async warm(r: THREE.WebGLRenderer): Promise<void> {
    const to = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }), was = r.getRenderTarget();
    r.setRenderTarget(to);
    const l = [this.take, this.lay].map((m) => { this.tri.material = m; return r.compileAsync(this.own, this.view); });
    r.setRenderTarget(was);
    await Promise.all(l);
    to.dispose();
  }
  override setDepthTexture(t: THREE.Texture): void { this.lay.uniforms.tDepth.value = t; }
  override render(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget): void {
    // (a puddle within FAR of the eye is all it is laid on)
    if (rainFallen() > RAIN_POOLS && !this.part.due()) return;
    if (rainFallen() <= RAIN_POOLS) { if (this.copy) this.drop(); return; }
    const w = Math.max(2, from.width >> 1), h = Math.max(2, from.height >> 1);
    if (!this.copy || this.copy.width !== w || this.copy.height !== h) {
      this.drop();
      this.copy = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
      this.lay.uniforms.tCopy.value = this.copy.texture;
      memory.add('pool-mirror', (this.held = w * h * 8));
    }
    this.take.uniforms.tScene.value = from.texture;
    this.tri.material = this.take;
    r.setRenderTarget(this.copy);
    r.render(this.own, this.view);
    const u = this.lay.uniforms, v = this.view;
    (u.uProj.value as THREE.Matrix4).copy(v.projectionMatrix); (u.uProjInv.value as THREE.Matrix4).copy(v.projectionMatrixInverse); (u.uCam.value as THREE.Matrix4).copy(v.matrixWorld);
    u.uPx.value = (2 * Math.tan((v.fov * Math.PI) / 360)) / from.height;
    this.tri.material = this.lay;
    r.setRenderTarget(from);
    r.render(this.own, v);
  }
  private held = 0;
  private drop(): void { if (!this.copy) return; this.copy.dispose(); this.copy = null; memory.remove('pool-mirror', this.held); this.held = 0; }
  override dispose(): void { this.drop(); this.take.dispose(); this.lay.dispose(); super.dispose(); }
}
/** put in the chain right after the scene's own pass; nothing at Quality.rainWet under 2 */
export async function mirrorPools(c: EffectComposer, view: THREE.PerspectiveCamera): Promise<void> {
  if (rainWet() < 2) return;
  const p = new PoolMirror(view);
  c.addPass(p, 1);
  await p.warm(c.getRenderer());
}
