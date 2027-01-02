// The shade clouds lay on the world: how much of the sun they keep from each place, as a picture from above (Quality.cloudShade: its side in pixels; 0: none), read by every surface
// the sun lights. No material asks for it: it is in three's own sum of the sun's light (getSunLightInfo, getDirectionalLightInfo), put there before the first material is made, and
// each program is told once where the picture is, as the lamps' shadows are (src/render/lights/shadowPool.ts). Only in a project whose clouds are somebody's own; the city has none of it.
//
// A place reads it where its line to the sun meets the ground (height 0), so a roof and the street under it are shaded by the cloud that is between each and the sun.
// What lies on the ground (a weather's snow, ash, sand: ../weather) is said in the same way and kept in the same numbers: a colour, and how much of it, on what faces up.
//
// Cost: a comparison a pixel for each while there is none; one texture reading a pixel where there is. The picture is drawn about once a second and moved with the wind in between.
import * as THREE from 'three';
import { memory } from '../../stream/memory';

/** how much ground it holds, from side to side (m), and the block of numbers' place */
export const SHADE_SIDE = 8000;
const POINT = 5;
const KINDS = '#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON )';
const SAY = `${KINDS}
layout(std140) uniform ClayShade { vec4 clMap; vec4 clWay; vec4 clLie; };
uniform highp sampler2D clShade;
float cloudShade(); float clLies(vec3 n);
#endif
`;
const SUM = /* glsl */ `
float cloudShade() {
  if (clMap.w <= 0.0) return 1.0;
  vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec2 q = (p.xz - clWay.xy * p.y - clMap.xy) * clMap.z, e = abs(q - 0.5) * 2.0;
  return 1.0 - clMap.w * (1.0 - smoothstep(0.8, 1.0, max(e.x, e.y))) * textureLod(clShade, q, 0.0).r;
}
float clAt(ivec2 i) { uvec2 q = uvec2(i) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; return float(n >> 8) / 16777216.0; }
float clSmooth(vec2 p) { vec2 c = floor(p), f = p - c; f = f * f * (3.0 - 2.0 * f); ivec2 i = ivec2(c); return mix(mix(clAt(i), clAt(i + ivec2(1, 0)), f.x), mix(clAt(i + ivec2(0, 1)), clAt(i + ivec2(1, 1)), f.x), f.y); }
// how much of this place is under what lies: on what faces up first, in patches that join
float clLies(vec3 n) {
  float up = dot(n, viewMatrix[1].xyz);
  if (up < 0.3) return 0.0;
  vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix); float far = length(vViewPosition);
  float high = clSmooth(p.xz * 0.37) * 0.5 + clSmooth(p.xz * 1.3 + 7.0) * 0.3 + mix(clSmooth(p.xz * 6.1), 0.5, smoothstep(15.0, 60.0, far)) * 0.2;
  return smoothstep(0.0, 0.3, clLie.w * 1.35 - high) * smoothstep(0.3, 0.3 + 0.5 * (1.1 - 0.6 * clLie.w), up);
}
`;
// (a material with CLAY_WATER in its defines is water, or under it: nothing lies on it)
const LIE = `${KINDS}
#ifndef CLAY_WATER
if (clLie.w > 0.0) { float a = clLies(normal); diffuseColor.rgb = mix(diffuseColor.rgb, clLie.rgb, a);
#ifdef STANDARD
  roughnessFactor = mix(roughnessFactor, 0.9, a); metalnessFactor *= 1.0 - a;
#endif
}
#endif
#endif
`;

export class CloudShade {
  readonly map: THREE.WebGLRenderTarget;
  private readonly block: WebGLBuffer;
  private readonly now = new Float32Array(12);

  /** before anything else touches the chunks (the lamps' are made over them) and before the first material's program */
  constructor(private readonly renderer: THREE.WebGLRenderer, size: number) {
    const C = THREE.ShaderChunk as unknown as Record<string, string>, by = `\n${KINDS}\nlight.color *= cloudShade();\n#endif\n`;
    if (!C.lights_pars_begin.includes('ClayShade')) {
      C.lights_pars_begin = SAY + C.lights_pars_begin.replace('light.color = sunLight.color;', (m) => m + by).replace('light.color = directionalLight.color;', (m) => m + by);
      // (after the place on the surface is said, which each of these does or comes after)
      for (const k of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment', 'lights_phong_pars_fragment', 'lights_toon_pars_fragment']) C[k] += SUM;
      for (const k of ['lights_physical_fragment', 'lights_lambert_fragment', 'lights_phong_fragment', 'lights_toon_fragment']) C[k] = LIE + C[k];
    }
    this.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, depthBuffer: false });
    memory.add('cloud shade', size * size);
    const gl = renderer.getContext() as WebGL2RenderingContext;
    this.block = gl.createBuffer()!;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.block); gl.bufferData(gl.UNIFORM_BUFFER, 48, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    renderer.initRenderTarget(this.map);
    this.bind();
    const told = new WeakSet<WebGLProgram>(), use = gl.useProgram.bind(gl), unit = this.unit;
    gl.useProgram = (p: WebGLProgram | null) => {
      use(p);
      if (!p || told.has(p)) return;
      told.add(p);
      const b = gl.getUniformBlockIndex(p, 'ClayShade'), t = gl.getUniformLocation(p, 'clShade');
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, POINT);
      if (t) gl.uniform1i(t, unit);
    };
  }
  private get unit(): number { const gl = this.renderer.getContext(); return (gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number) - 4; }
  /** the picture and the numbers on their places (again after somebody's own drawing, which may have used them) */
  bind(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    gl.activeTexture(gl.TEXTURE0 + this.unit);
    gl.bindTexture(gl.TEXTURE_2D, (this.renderer.properties.get(this.map.texture) as { __webglTexture: WebGLTexture }).__webglTexture);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, POINT, this.block);
    this.renderer.resetState();
  }
  /** its corner (x, z; m), the way to the sun as so many metres across for each one up, and how much of the sun is at stake (0: none of this) */
  say(x: number, z: number, wx: number, wz: number, much: number): void {
    const n = this.now;
    if (much <= 0 ? n[3] === 0 : n[0] === x && n[1] === z && n[3] === much && n[4] === wx && n[5] === wz) return;
    n[0] = x; n[1] = z; n[2] = 1 / SHADE_SIDE; n[3] = Math.max(0, much); n[4] = wx; n[5] = wz;
    this.send();
  }
  /** what lies on the ground: its colour, and how much, 0 to 1 */
  lie(c: THREE.Color, much: number): void {
    const n = this.now; if (much <= 0 ? n[11] === 0 : n[8] === c.r && n[9] === c.g && n[10] === c.b && n[11] === much) return;
    n[8] = c.r; n[9] = c.g; n[10] = c.b; n[11] = Math.max(0, much); this.send();
  }
  private send(): void {
    const n = this.now, gl = this.renderer.getContext() as WebGL2RenderingContext;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.block); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, n); gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  }
}
