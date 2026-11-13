// The pool: a height field of ripples simulated on the GPU (the wave equation on a small grid, walls that reflect,
// the pedestal an island), pushed where the drops land and where the streams come down; its surface drawn with the
// height and slope from it, the fine wind ripples on top, the probe's reflection, the sun's glitter (shadowed), and the
// floor seen through it bent and tinted by the depth of water; the floor and walls under it lit by caustics focused by
// the same ripples. A tier bowl's water has no simulation: it is churned by the water falling into it.
//
// Cost: the simulation, one pass over sim^2 texels a frame per pool in view (and one point a drop into it); the
// surface, its own pixels once (about a dozen fetches); caustics, one or three fetches a pixel of floor under water.
import * as THREE from 'three';
import { FULL_VERT } from './glsl';

export const MAX_ZONES = 24;
export const MAX_LAMPS = 16;

const SIM_FRAG = /* glsl */ `
  uniform sampler2D uPrev;
  uniform sampler2D uImp;
  uniform vec2 uTexel;
  uniform vec4 uBox;
  uniform vec4 uShape;     // centre x, z, shape (0 round, 1 rect), the pedestal's radius
  uniform vec2 uHalf;      // radius (round) or half x, half z (rect)
  uniform vec4 uZones[${MAX_ZONES}];   // x, z, radius, strength
  uniform vec4 uZoneB[${MAX_ZONES}];   // ring radius (0: a disc), how sparse its drops (0..1), a line's half length and
                                       // the angle it runs at (a weir's landing)
  uniform int uZoneN;
  uniform float uC;
  uniform float uDamp;
  uniform float uFrame;
  uniform float uFoamKeep;
  uniform float uImpGain;
  uniform float uCell2;
  uniform float uSpring;
  varying vec2 vUv;

  bool wet(vec2 uv) {
    vec2 d = uBox.xy + uv * uBox.zw - uShape.xy;
    float r = length(d);
    bool inside = uShape.z < 0.5 ? r < uHalf.x : (abs(d.x) < uHalf.x && abs(d.y) < uHalf.y);
    return inside && r > uShape.w;
  }
  float hash(vec2 p, float f) {
    uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u) ^ uvec2(uint(f) * 2654435761u);
    uint n = (q.x ^ q.y) * 1597334673u;
    return float(n >> 8u) * (1.0 / 16777216.0);
  }
  void main() {
    if (!wet(vUv)) { gl_FragColor = vec4(0.0); return; }
    vec4 c = texture(uPrev, vUv);
    vec2 dx = vec2(uTexel.x, 0.0), dz = vec2(0.0, uTexel.y);
    // the walls reflect: a neighbour outside the water counts as this one
    vec4 l = wet(vUv - dx) ? texture(uPrev, vUv - dx) : c;
    vec4 r = wet(vUv + dx) ? texture(uPrev, vUv + dx) : c;
    vec4 d = wet(vUv - dz) ? texture(uPrev, vUv - dz) : c;
    vec4 u = wet(vUv + dz) ? texture(uPrev, vUv + dz) : c;
    float lap = l.r + r.r + d.r + u.r - 4.0 * c.r;
    float h = c.r, v = c.g;
    v = (v + lap * uC) * uDamp;
    // the drops that came down here since the last step (a point each, drawn into uImp)
    vec4 imp = texture(uImp, vUv);
    float push = imp.r * uImpGain;
    float foamIn = imp.g * uImpGain;
    // where a stream or a curtain comes down: the water there is beaten all the time
    vec2 w = uBox.xy + vUv * uBox.zw;
    for (int k = 0; k < ${MAX_ZONES}; k++) {
      if (k >= uZoneN) break;
      vec4 z = uZones[k], zb = uZoneB[k];
      float dist = length(w - z.xy);
      if (zb.x > 0.0) dist = abs(dist - zb.x);
      if (zb.z > 0.0) {
        vec2 ld = vec2(cos(zb.w), sin(zb.w)), d = w - z.xy;
        dist = length(d - ld * clamp(dot(d, ld), -zb.z, zb.z));
      }
      float wt = exp(-dist * dist / max(z.z * z.z, 1e-4));
      if (wt < 0.01) continue;
      float n = hash(vUv / uTexel, uFrame + float(k) * 17.0);
      float sp = mix(0.6, 0.97, zb.y);
      push += z.w * wt * step(sp, n) * (n - sp) / (1.0 - sp) * 3.0;
      foamIn += z.w * wt * 0.25;
    }
    v -= push;
    // (a weak pull back to the rest level: the pushes are all downward, and without it the pool would sink)
    v -= h * uSpring;
    h = clamp((h + v) * 0.9995, -0.09, 0.09);
    // foam: made where water lands, spreads a little, fades
    float foam = (c.b * 0.76 + (l.b + r.b + d.b + u.b) * 0.06) * uFoamKeep + foamIn;
    // (a: the curvature, 1/m, for the caustics)
    gl_FragColor = vec4(h, v, min(foam, 2.0), lap / uCell2);
  }
`;

const WATER_VERT = /* glsl */ `
  uniform sampler2D uSim;
  uniform vec4 uBox;
  varying vec3 vWorld; varying float vViewZ; varying vec2 vSim;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vSim = (w.xz - uBox.xy) / uBox.zw;
    #ifdef SIM
      w.y += texture(uSim, vSim).r;
    #endif
    vWorld = w.xyz;
    vec4 mv = viewMatrix * w;
    vViewZ = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform sampler2D uSim;
  uniform vec2 uSimTexel;
  uniform vec4 uBox;
  uniform sampler2D uRefr;
  uniform vec2 uRes;
  uniform samplerCube uEnv;
  uniform sampler2D uNormN;
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform vec3 uSkyCol;
  uniform vec3 uAbsorb;
  uniform vec3 uScatter;
  uniform float uAgitate;
  uniform float uNight;
  #ifdef FLOW
    uniform vec2 uFlow;       // the water's velocity (m/s)
    uniform float uFlowFoam;  // how much white it carries
    uniform vec3 uLip;        // z of a lip it runs to, how far before it the white builds, how much
  #endif
  #ifdef SHADOWS
    uniform sampler2DShadow uShadow;
    uniform mat4 uShadowMat;
    uniform vec2 uShadowTexel;
  #endif
  varying vec3 vWorld; varying float vViewZ; varying vec2 vSim;

  float sunShadow(vec3 w) {
    #ifdef SHADOWS
      vec4 sc = uShadowMat * vec4(w, 1.0);
      sc.xyz /= sc.w;
      if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
      float z = sc.z - 0.0006;
      #if SHADOWS > 1
        vec2 o = uShadowTexel * 0.75;
        return 0.25 * (texture(uShadow, vec3(sc.xy + vec2(-o.x, -o.y), z)) + texture(uShadow, vec3(sc.xy + vec2(o.x, -o.y), z))
          + texture(uShadow, vec3(sc.xy + vec2(-o.x, o.y), z)) + texture(uShadow, vec3(sc.xy + vec2(o.x, o.y), z)));
      #else
        return texture(uShadow, vec3(sc.xy, z));
      #endif
    #else
      return 1.0;
    #endif
  }

  void main() {
    vec3 N = vec3(0.0, 1.0, 0.0);
    float foam = 0.0;
    #ifdef SIM
      vec4 c = texture(uSim, vSim);
      float hx = texture(uSim, vSim + vec2(uSimTexel.x, 0.0)).r;
      float hz = texture(uSim, vSim + vec2(0.0, uSimTexel.y)).r;
      vec2 cell = uBox.zw * uSimTexel;
      N = normalize(vec3((c.r - hx) / cell.x, 1.0, (c.r - hz) / cell.y));
      foam = c.b;
    #endif
    vec3 toCam = cameraPosition - vWorld;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    // the wind's fine ripples, two layers drifting across each other, gone by the time a pixel holds many of them
    float fine = (0.3 + uAgitate) * (1.0 - smoothstep(12.0, 90.0, dist));
    #ifdef FLOW
      // a river: the ripples ride downstream; two phases half a period apart, crossfaded, so they never stretch
      float ph = fract(uTime * 0.2), wB = abs(ph * 2.0 - 1.0);
      vec2 xa = vWorld.xz - uFlow * ph * 5.0, xb = vWorld.xz - uFlow * fract(ph + 0.5) * 5.0 + 0.37;
      vec2 n1 = mix(texture(uNormN, xa * 0.37).rg, texture(uNormN, xb * 0.37).rg, wB) * 2.0 - 1.0;
      vec2 n2 = mix(texture(uNormN, xa * 1.21).rg, texture(uNormN, xb * 1.21).rg, wB) * 2.0 - 1.0;
      float lipNear = uLip.z * smoothstep(uLip.x - uLip.y, uLip.x, vWorld.z);
      fine *= 1.0 + 2.5 * lipNear;
      float streak = mix(texture(uNoise, xa * vec2(0.9, 0.25)).r, texture(uNoise, xb * vec2(0.9, 0.25)).r, wB);
      foam += (uFlowFoam + lipNear) * smoothstep(0.5, 0.85, streak);
    #else
      vec2 n1 = texture(uNormN, vWorld.xz * 0.37 + uTime * vec2(0.021, 0.013)).rg * 2.0 - 1.0;
      vec2 n2 = texture(uNormN, vWorld.xz * 1.21 - uTime * vec2(0.017, -0.031)).rg * 2.0 - 1.0;
    #endif
    N = normalize(N + vec3(n1.x + n2.x * 0.7, 0.0, n1.y + n2.y * 0.7) * 0.11 * fine);
    float ndv = max(dot(N, V), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    // reflection: the probe (the plaza and the sky round the fountain), and the sun's glitter where it is not shaded
    vec3 R = reflect(-V, N);
    // (the probe is a low-resolution cube: read it a little blurred, more where the water is churned)
    vec3 refl = textureLod(uEnv, R, 1.2 + 1.5 * clamp(foam + uAgitate, 0.0, 1.0)).rgb;
    float sh = sunShadow(vWorld);
    vec3 H = normalize(uSunDir + V);
    float nh = max(dot(N, H), 0.0), a2 = 0.0025;
    float dd = nh * nh * (a2 - 1.0) + 1.0;
    float D = a2 / (PI_ * dd * dd);
    vec3 glitter = uSunCol * min(D * F * 0.25, 60.0) * sh * step(0.0, uSunDir.y);
    // what is under it, bent by the surface, through the water's depth (a half-size copy of the frame, its depth in a)
    vec2 suv = gl_FragCoord.xy / uRes;
    vec3 Nv = mat3(viewMatrix) * N;
    vec2 off = Nv.xy * 0.045 / max(1.0, vViewZ * 0.12);
    vec4 bg = texture(uRefr, suv + off);
    if (bg.a < vViewZ) bg = texture(uRefr, suv);
    float path = max(bg.a - vViewZ, 0.0) * dist / max(vViewZ, 1e-3);
    vec3 T = exp(-uAbsorb * path);
    vec3 inLight = uSunCol * max(uSunDir.y, 0.0) * sh * 0.25 + uSkyCol * 0.6;
    vec3 refr = bg.rgb * T + uScatter * inLight * (1.0 - T);
    vec3 col = mix(refr, refl, F) + glitter;
    // churned water in a bowl, and the foam the simulation keeps where water lands
    float churn = uAgitate * 0.35;
    float fn = texture(uNoise, vWorld.xz * 1.7 + uTime * vec2(0.05, -0.04)).r;
    float fn2 = texture(uNoise, vWorld.xz * 4.3 - uTime * vec2(0.08, 0.06)).g;
    float fa = clamp((foam * 0.7 + churn) * (fn * 1.3 + fn2 * 0.6 - 0.35) * 1.4, 0.0, 0.9);
    vec3 foamCol = (uSunCol * max(dot(N, uSunDir), 0.0) * sh + uSkyCol * 0.9) * 0.85;
    col = mix(col, foamCol, fa);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** a pool's surface: a polar grid for a round one (rings close at the rim), a plain grid for a long one */
export function surfaceGeometry(shape: 'round' | 'rect', rx: number, rz: number, y: number, detail: number, hole = 0): THREE.BufferGeometry {
  if (shape === 'rect') {
    const g = new THREE.PlaneGeometry(rx * 2, rz * 2, Math.max(4, Math.round(detail * rx / Math.max(rx, rz))), Math.max(4, Math.round(detail * rz / Math.max(rx, rz))));
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  }
  const rings = Math.max(6, Math.round(detail / 2)), seg = Math.max(24, detail * 2);
  const pos: number[] = [], idx: number[] = [];
  const r0 = Math.max(hole, 0.02);
  for (let j = 0; j <= rings; j++) {
    const r = r0 + (rx - r0) * (j / rings);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export interface WaterShared {
  uRefr: THREE.IUniform; uRes: THREE.IUniform; uEnv: THREE.IUniform; uNormN: THREE.IUniform; uNoise: THREE.IUniform;
  uTime: THREE.IUniform; uSunDir: THREE.IUniform; uSunCol: THREE.IUniform; uSkyCol: THREE.IUniform; uNight: THREE.IUniform;
  uShadow: THREE.IUniform; uShadowMat: THREE.IUniform; uShadowTexel: THREE.IUniform;
}

export interface WaterLook {
  /** how the water takes the light per metre (r, g, b) and the colour of what it scatters back */
  absorb?: [number, number, number];
  scatter?: [number, number, number];
}

export function waterMaterial(shared: WaterShared, opts: { sim: boolean; shadows: number; agitate: number; box: THREE.Vector4; look?: WaterLook;
  flow?: { velocity: THREE.Vector2; foam: number; lip?: THREE.Vector3 } }): THREE.ShaderMaterial {
  const defines: Record<string, string> = { PI_: '3.14159265' };
  if (opts.sim) defines.SIM = '';
  if (opts.flow) defines.FLOW = '';
  if (opts.shadows) defines.SHADOWS = String(opts.shadows);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uSim: { value: null }, uSimTexel: { value: new THREE.Vector2(1, 1) }, uBox: { value: opts.box },
      uAbsorb: { value: new THREE.Vector3(...(opts.look?.absorb ?? [0.32, 0.075, 0.055])) }, uScatter: { value: new THREE.Color(...(opts.look?.scatter ?? [0.05, 0.16, 0.17])) },
      uAgitate: { value: opts.agitate },
      uFlow: { value: opts.flow?.velocity ?? new THREE.Vector2() }, uFlowFoam: { value: opts.flow?.foam ?? 0 }, uLip: { value: opts.flow?.lip ?? new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, defines,
  });
  m.name = 'fountain-water';
  return m;
}

/** the floor and walls under water: caustics on the sun's light (it reaches them through the moving surface), the
 *  water's tint on it, the band just over the water darkened wet, and the pool's lamps at night */
export interface UnderwaterParams {
  uSim: THREE.IUniform; uBox: THREE.IUniform; uWaterY: THREE.IUniform; uCaust: THREE.IUniform; uTime: THREE.IUniform;
  uSunDir: THREE.IUniform; uNight: THREE.IUniform; uLamps: THREE.IUniform; uLampCol: THREE.IUniform; uLampN: THREE.IUniform;
}

export function patchUnderwater(mat: THREE.MeshStandardMaterial, p: UnderwaterParams, caustics: number, sim: boolean): void {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, p);
    sh.defines = { ...(sh.defines ?? {}), CAUSTICS: String(caustics), ...(sim ? { UW_SIM: '' } : {}) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vWPos;
        uniform sampler2D uSim; uniform vec4 uBox; uniform float uWaterY; uniform sampler2D uCaust; uniform float uTime;
        uniform vec3 uSunDir; uniform float uNight;
        uniform vec4 uLamps[${MAX_LAMPS}]; uniform vec3 uLampCol[${MAX_LAMPS}]; uniform int uLampN;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        // wet just over the water where the splashes reach
        diffuseColor.rgb *= 1.0 - 0.38 * smoothstep(uWaterY + 0.16, uWaterY + 0.01, vWPos.y);`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        {
          float uw = smoothstep(uWaterY + 0.005, uWaterY - 0.03, vWPos.y);
          if (uw > 0.0) {
            float depth = max(uWaterY - vWPos.y, 0.0);
            // back up the refracted sunbeam to where it came through the surface
            vec3 rs = refract(-uSunDir, vec3(0.0, 1.0, 0.0), 0.75);
            vec3 q = vWPos - rs * (depth / max(-rs.y, 0.25));
            float caust = 1.0;
            #if CAUSTICS >= 1 && defined(UW_SIM)
              // where the surface is curved it focuses the light (brighter) or spreads it (darker)
              float curv = texture(uSim, (q.xz - uBox.xy) / uBox.zw).a;
              caust = clamp(1.0 / max(0.12, 1.0 + depth * curv * 0.3), 0.2, 4.0);
            #endif
            #if CAUSTICS >= 2
              // and the fine network the wind's ripples make, sharper the deeper the floor
              float c1 = texture(uCaust, q.xz * 0.42 + uTime * vec2(0.031, 0.017)).r;
              float c2 = texture(uCaust, q.xz * 0.33 - uTime * vec2(0.023, -0.027)).r;
              caust *= mix(1.0, min(c1, c2) * 3.2 + 0.25, smoothstep(0.03, 0.3, depth));
            #endif
            vec3 tr = exp(-vec3(0.32, 0.075, 0.055) * depth * 2.0);
            reflectedLight.directDiffuse *= mix(vec3(1.0), caust * tr, uw);
            reflectedLight.directSpecular *= 1.0 - uw;
            reflectedLight.indirectDiffuse *= mix(vec3(1.0), tr, uw);
          }
          // the pool's lamps at night: a pool of light round each on the floor and the walls
          if (uNight > 0.01) {
            vec3 add = vec3(0.0);
            for (int k = 0; k < ${MAX_LAMPS}; k++) {
              if (k >= uLampN) break;
              vec3 d = vWPos - uLamps[k].xyz;
              float r2 = dot(d, d);
              add += uLampCol[k] * uLamps[k].w * exp(-r2 * 1.6) / (1.0 + r2 * 2.0);
            }
            reflectedLight.indirectDiffuse += add * uNight * diffuseColor.rgb * 3.0;
          }
        }`);
  };
  mat.customProgramCacheKey = () => `underwater-${caustics}-${sim ? 1 : 0}`;
}

/** the simulation of one pool: two targets in turn, and one the drops are drawn into */
export class PoolSim {
  readonly targets: THREE.WebGLRenderTarget[];
  readonly impacts: THREE.WebGLRenderTarget;
  readonly material: THREE.ShaderMaterial;
  readonly box: THREE.Vector4;
  private cur = 0;
  private frame = 0;
  readonly nx: number;
  readonly nz: number;

  constructor(readonly res: number, box: THREE.Vector4, shape: { cx: number; cz: number; round: boolean; rx: number; rz: number; pedestal: number }) {
    this.box = box;
    const ratio = box.w / box.z;
    this.nx = res;
    this.nz = Math.max(16, Math.round(res * ratio));
    const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.targets = [new THREE.WebGLRenderTarget(this.nx, this.nz, opts), new THREE.WebGLRenderTarget(this.nx, this.nz, opts)];
    this.impacts = new THREE.WebGLRenderTarget(this.nx, this.nz, { ...opts, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    for (const t of [...this.targets, this.impacts]) t.texture.name = 'pool-sim';
    const zones: THREE.Vector4[] = [], zoneB: THREE.Vector4[] = [];
    for (let i = 0; i < MAX_ZONES; i++) { zones.push(new THREE.Vector4()); zoneB.push(new THREE.Vector4()); }
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPrev: { value: null }, uImp: { value: this.impacts.texture }, uTexel: { value: new THREE.Vector2(1 / this.nx, 1 / this.nz) },
        uBox: { value: box }, uShape: { value: new THREE.Vector4(shape.cx, shape.cz, shape.round ? 0 : 1, shape.pedestal) },
        uHalf: { value: new THREE.Vector2(shape.rx, shape.rz) }, uZones: { value: zones }, uZoneB: { value: zoneB }, uZoneN: { value: 0 },
        uC: { value: 0.3 }, uDamp: { value: 0.996 }, uFrame: { value: 0 }, uFoamKeep: { value: 0.985 }, uImpGain: { value: 1 }, uCell2: { value: 1 }, uSpring: { value: 0.003 },
      },
      vertexShader: FULL_VERT, fragmentShader: SIM_FRAG, depthTest: false, depthWrite: false,
    });
    this.material.name = 'pool-sim';
  }

  get texture(): THREE.Texture { return this.targets[this.cur].texture; }
  get bytes(): number { return this.nx * this.nz * 8 * 3; }
  get zones(): THREE.Vector4[] { return this.material.uniforms.uZones.value; }
  get zoneB(): THREE.Vector4[] { return this.material.uniforms.uZoneB.value; }
  set zoneCount(n: number) { this.material.uniforms.uZoneN.value = n; }

  /** one step: `quad` is a full-screen mesh whose material is swapped in; the impacts were drawn before */
  step(renderer: THREE.WebGLRenderer, quad: THREE.Mesh, cam: THREE.Camera, dt: number): void {
    const u = this.material.uniforms;
    // wave speed ~0.55 m/s (ripples from drops), damped to 1/e in about two seconds
    const cell = this.box.z / this.nx, c = 0.55 * dt / cell;
    u.uC.value = Math.min(0.45, c * c);
    u.uCell2.value = cell * cell;
    u.uDamp.value = Math.pow(0.996, dt * 120);
    u.uFoamKeep.value = Math.pow(0.975, dt * 120);
    u.uSpring.value = 0.003 * (dt * 120) * (dt * 120);
    u.uImpGain.value = Math.min(2, dt * 120);
    u.uFrame.value = this.frame++ & 0xffff;
    u.uPrev.value = this.targets[this.cur].texture;
    this.cur ^= 1;
    quad.material = this.material;
    renderer.setRenderTarget(this.targets[this.cur]);
    renderer.render(quad, cam);
  }

  dispose(): void { for (const t of [...this.targets, this.impacts]) t.dispose(); this.material.dispose(); }
}

/** water running down a wall's front face (the wall's own material, after patchUnderwater: it uses its vWPos): where
 *  the film runs the stone is darker and glossy, its slope rippled by water moving down at ~1.3 m/s, thicker in
 *  rivulets, white where it breaks over the stone; lit from its top at night. `level` 0: only the wet darkening */
export interface FilmParams {
  uFilm: THREE.IUniform; uFilmZ: THREE.IUniform; uFilmTop: THREE.IUniform; uFilmX: THREE.IUniform; uNormN: THREE.IUniform; uNoiseF: THREE.IUniform;
  /** ACCRA: the wall's centre and its yaw (cosine, sine) */
  uFilmRot: THREE.IUniform;
}

export function patchFilm(mat: THREE.MeshStandardMaterial, p: FilmParams, level: number): void {
  const before = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r);
    Object.assign(sh.uniforms, p);
    sh.defines = { ...(sh.defines ?? {}), FILM: String(level) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uFilm; uniform float uFilmZ; uniform float uFilmTop; uniform vec4 uFilmX;
        uniform vec4 uFilmRot;   // ACCRA: the wall's centre and its yaw's cosine and sine (system.ts)
        uniform sampler2D uNormN; uniform sampler2D uNoiseF;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        // the film: on the front face, in its x ranges, under its top
        // ACCRA: in the wall's own frame (a turned fountain's)
        vec2 fe = vWPos.xz - uFilmRot.xy;
        vec3 fW = vec3(uFilmRot.x + fe.x * uFilmRot.z - fe.y * uFilmRot.w, vWPos.y, uFilmRot.y + fe.x * uFilmRot.w + fe.y * uFilmRot.z);
        #define vWPos fW
        float inX = step(uFilmX.x, vWPos.x) * step(vWPos.x, uFilmX.y) + step(uFilmX.z, vWPos.x) * step(vWPos.x, uFilmX.w);
        float film = inX * step(abs(vWPos.z - uFilmZ), 0.01) * step(vWPos.y, uFilmTop) * uFilm;
        float riv = 0.5;
        #if FILM > 0
          if (film > 0.0) riv = texture(uNoiseF, vec2(vWPos.x * 0.9, vWPos.y * 0.04 + uTime * 0.01)).r;
        #endif
        diffuseColor.rgb *= 1.0 - 0.5 * film;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.86), film * smoothstep(0.66, 0.9, riv) * 0.35);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.05, film);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        #if FILM > 0
          if (film > 0.0) {
            // water moving down: features ride down the face (the coordinate climbs with time)
            vec2 fuv = vec2(vWPos.x * 1.1, (vWPos.y + uTime * 1.3) * 0.45);
            vec2 n1 = texture(uNormN, fuv).rg * 2.0 - 1.0;
            vec2 n2 = texture(uNormN, fuv * vec2(2.3, 1.7) + 0.31).rg * 2.0 - 1.0;
            vec3 tV = normalize(mat3(viewMatrix) * vec3(uFilmRot.z, 0.0, -uFilmRot.w)), bV = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));
            normal = normalize(normal + (tV * (n1.x + 0.6 * n2.x) + bV * (n1.y + 0.6 * n2.y)) * (0.22 + 0.25 * riv) * film);
          }
        #endif`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        // (washed by light from its top at night)
        totalEmissiveRadiance += film * uNight * vec3(0.55, 0.75, 1.0) * 0.5 * exp(-max(uFilmTop - vWPos.y, 0.0) * 0.7) * (0.6 + 0.8 * riv);`);
  };
  mat.customProgramCacheKey = () => `${key()}-film${level}`;
}
