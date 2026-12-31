// Falling rain with depth (Quality.rainLook; Kobina, 24 Dec 2026: "no realistic rain droplets"). Four parts, all worked out in the
// shaders from a number and the clock, so nothing is done on the processor a frame but a few uniforms:
// - near drops, within 8 m: one instanced draw. Each a short clear streak as long as it falls in a camera's shutter, fine in a drizzle and
//   thick in a downpour, brighter at its two edges than through its middle, as water drawn out thin is. All streaks add only what the picture
//   behind them lacks of white (CLEAR), so they are plain before a dark hull and hardly there before a pale sky, and keep the colour behind them
//   (laid over it they were solid white sticks: 24 Dec 2026);
// - the rain further off: one to three open tubes round the camera (9, 21 and 46 m), each drop in a cell of its own, finer and closer
//   the further out; they stand at their real distance, so a wall or a boat hides what falls behind it;
// - sheets: how thick it falls goes with a slow noise that the wind carries, the same for all of them;
// - the veil: the haze drawn in (weather.ts), a grey laid over the far sea (one draw), and a low grey sky laid over the sky's own pixels, for one draw at the far plane.
// Colours are the fog's, so they go with the hour. (TypeScript: uniforms and three.js objects only.)
import * as THREE from 'three';

const NEAR = 16, TUBES = [[8, 0.06], [19, 0.1], [44, 0.16]] as const;
/** how fast it falls (m/s) and how big a drop is, by how hard it rains: a drizzle's hang in the wind */
const COMMON = /* glsl */ `
  uniform vec3 uCam; uniform float uTime; uniform vec2 uWind; uniform float uRain;
  // under a roof one can go beneath (Rain.under): where it starts and one over its reach (east, north), what its map's heights are over, and the map
  uniform vec4 uRoofAt; uniform float uRoofUp; uniform highp sampler2D tRoof;
  bool dry(vec3 p) {
    if (uRoofAt.z == 0.0) return false;
    vec2 q = (vec2(p.x, -p.z) - uRoofAt.xy) * uRoofAt.zw;
    return q == clamp(q, 0.0, 1.0) && p.y < uRoofUp + 25.5 * textureLod(tRoof, q, 0.0).r;
  }
  float big() { return smoothstep(0.08, 0.75, uRain); }
  float falls() { return mix(3.0, 9.0, big()); }
  // the sheets: 0.35 to 1 of the rain, in bands some twenty to sixty metres wide that go with the wind
  float sheet(vec2 p) {
    vec2 q = p - (uWind * 1.1 + vec2(0.6, 0.3)) * uTime;
    float n = sin(q.x * 0.11 + 1.7 * sin(q.y * 0.043)) + sin(q.y * 0.137 + 1.3 * sin(q.x * 0.061 + 2.0)) + 0.7 * sin((q.x + q.y) * 0.27 + 2.0 * sin(q.x * 0.09));
    return mix(0.85, 0.675 + 0.12 * n, big());
  }`;
const SEEN = /* glsl */ `
  uniform vec2 uOver; uniform highp sampler2D tDepth; uniform vec3 uGrey;
  // (drawn after the sea: against the scene's depth by hand, and none of it under the water)
  void hidden(float y) { if (uOver.x > 0.5 && (y < uOver.y || texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z)) discard; }`;

/** a roof the rain stops at: its ceiling's heights over `up` (R8, 0.1 m a step, 0 none) from (x, y) east and north, so many metres wide and deep */
export interface Roof { map: THREE.Texture; x: number; y: number; w: number; h: number; up: number }

const CLEAR = { blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

export class Rain {
  /** what falls: drawn with the scene, or on top of the sea's pass (weather.ts over) */
  readonly object = new THREE.Group();
  /** the low grey sky: always with the scene */
  readonly sky: THREE.Mesh;

  constructor(drops: number, u: Record<string, THREE.IUniform>) {
    this.object.name = 'weather_rain';
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.instanceCount = drops;
    this.add(quad, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...CLEAR,
      vertexShader: /* glsl */ `${COMMON}
        varying vec2 vA; varying float vY, vK;
        uint mixed(uint n) { n = (n ^ 61u) ^ (n >> 16); n *= 9u; n ^= n >> 4; n *= 0x27d4eb2du; return n ^ (n >> 15); }
        float h1(inout uint s) { s = mixed(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
        void main() {
          uint s = uint(gl_InstanceID) * 747796405u + 7u;
          vec3 h = vec3(h1(s), h1(s), h1(s)); float g = h1(s), size = h1(s);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = vec2(0.0); vY = 0.0; vK = 0.0;
          float B = ${NEAR.toFixed(1)}, w0 = falls() * mix(0.8, 1.15, size);
          vec3 drift = vec3(uWind.x, -w0, uWind.y);
          vec3 p = h * B + drift * uTime;
          p = uCam + (fract((p - uCam) / B) - 0.5) * B;
          // (lighter rain and between the sheets: fewer)
          if (g > mix(0.35, 1.0, uRain) * sheet(p.xz) || dry(p)) return;
          float d = distance(p, cameraPosition);
          vec3 dir = normalize(drift), side = normalize(cross(dir, cameraPosition - p));
          // a drop of half a millimetre to four, as long as it falls in a hundredth of a second; never under a pixel wide, and then as much fainter
          float wide = mix(0.0005, 0.0019, big()) * mix(0.7, 1.3, size), px = d * 2.0 / (projectionMatrix[1][1] * 720.0), shown = max(wide, 0.55 * px);
          vec3 w = p + side * position.x * shown + dir * (position.y - 0.5) * length(drift) * mix(0.009, 0.014, size);
          vA = vec2(position.x, position.y);
          vK = min(1.0, 1.6 * wide / shown) * smoothstep(0.7, 1.7, d) * (1.0 - smoothstep(${(NEAR * 0.36).toFixed(2)}, ${(NEAR * 0.5).toFixed(2)}, d));
          vY = w.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `${SEEN}
        varying vec2 vA; varying float vY, vK;
        void main() {
          hidden(vY);
          float e = vA.x * vA.x, ends = smoothstep(0.0, 0.18, vA.y) * (1.0 - smoothstep(0.7, 1.0, vA.y));
          // (water drawn out: it bends the sky above into its edges, and its middle is nearly clear)
          gl_FragColor = vec4(uGrey * 1.5, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb *= ends * (1.0 - e * e * e) * mix(0.22, 0.85, e) * vK;
        }` }), 51);
    const tubes = drops < 2000 ? 1 : drops < 5000 ? 2 : 3;
    for (let k = 0; k < tubes; k++) {
      const [r, cell] = TUBES[tubes === 1 ? 1 : k], tube = new THREE.CylinderGeometry(1, 1, 2, 32, 1, true);
      this.add(tube, new THREE.ShaderMaterial({ uniforms: { ...u, uR: { value: new THREE.Vector2(r, cell) } }, transparent: true, depthWrite: false, side: THREE.BackSide, ...CLEAR,
        vertexShader: /* glsl */ `${COMMON}
          uniform vec2 uR; varying vec3 vP; varying float vThick;
          void main() {
            vec3 p = position * vec3(uR.x, uR.x * 1.3, uR.x);
            vThick = sheet(uCam.xz + p.xz);
            // (leant as the wind leans the rain)
            p.xz -= uWind / falls() * p.y;
            vP = vec3(position.xz, position.y * uR.x * 1.3 + uCam.y);
            gl_Position = projectionMatrix * viewMatrix * vec4(uCam + p, 1.0);
          }`,
        fragmentShader: /* glsl */ `${COMMON}${SEEN}
          uniform vec2 uR; varying vec3 vP; varying float vThick;
          uniform mat4 projectionMatrix;
          // how far off a depth is (m, along the look)
          float off(float d) { return d >= 1.0 ? 1e6 : projectionMatrix[3][2] / (2.0 * d - 1.0 + projectionMatrix[2][2]); }
          vec4 h4(ivec2 c) { uvec2 q = uvec2(c) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; uvec4 r = n * uvec4(1u, 747796405u, 2891336453u, 1181783497u); r ^= r >> 13; return vec4(r >> 8) / 16777216.0; }
          void main() {
            hidden(vP.z);
            if (dry(vec3(uCam.x + vP.x, vP.z, uCam.z + vP.y))) discard;
            float x = atan(vP.y, vP.x) * uR.x / uR.y, px = fwidth(vP.z) / uR.y;
            // (the seam at the back of the turn: a whole number of columns round, so none is cut)
            float round = floor(6.28319 * uR.x / uR.y); x = (atan(vP.y, vP.x) / 6.28319 + 0.5) * round;
            float col = floor(x), a = 0.0, v = falls(), tall = v * 0.075;
            vec4 c = h4(ivec2(int(col), 7));
            float y = (vP.z + v * mix(0.88, 1.12, c.x) * uTime) / tall + c.y * 64.0, row = floor(y);
            vec4 h = h4(ivec2(int(col), int(row)));
            // one drop a cell, where it is in it, and how much of a pixel it fills
            float on = step(h.x, mix(0.4, 0.96, uRain) * vThick), wide = mix(0.0009, 0.0022, big()) / uR.y * 1.6, w = max(wide, 0.6 * px);
            float u = abs(x - col - 0.15 - 0.7 * h.y) / w, t = (y - row - 0.6 * h.z) / 0.3;
            a = on * max(0.0, 1.0 - u * u) * smoothstep(0.0, 0.25, t) * (1.0 - smoothstep(0.6, 1.0, t)) * clamp(wide / w, 0.0, 1.0) * mix(0.6, 1.0, h.w);
            // (looking up or down a tube there is no streak to see)
            a *= 1.0 - smoothstep(0.65, 0.95, abs(vP.z - uCam.y) / (uR.x * 1.3));
            // and what is too fine to be seen one by one: the sheet itself, a breath of grey
            float mist = 0.13 * uRain * vThick * smoothstep(12.0, 40.0, uR.x) * (1.0 - smoothstep(0.4, 0.95, abs(vP.z - uCam.y) / (uR.x * 1.3)));
            // (it comes on over the first twelve metres that lie behind it: at once, it drew a hard curve across a beach seen from 20 m up. Without the
            // sea's pass that depth is not to be had: there by how high over the sea this is)
            if (mist > 0.0) mist *= uOver.x > 0.5 ? smoothstep(0.0, 12.0, off(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r) - off(gl_FragCoord.z)) : smoothstep(0.0, 10.0, vP.z);
            a = max(0.8 * a, mist);
            if (a < 0.004) discard;
            gl_FragColor = vec4(uGrey * 1.3, 1.0);
            #include <colorspace_fragment>
            gl_FragColor.rgb *= a;
          }` }), 50 - k);
    }
    // the haze leaves a tenth of what is far to be seen: in a downpour the sea's far edge goes too. Laid on the sea, at the sea's own distance, so
    // that land standing before it hides it (on the tubes it drew a line across a dune, 24 Dec 2026)
    // (its rim stands up a hair over the horizon, where the far crests do: they stayed as one dark line ruled across the grey)
    const veil = new THREE.RingGeometry(1, 2, 48, 13), at = veil.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i), l = Math.hypot(x, y), r = 20 * Math.pow(1e4, l - 1); at.setXYZ(i, (x / l) * r, l > 1.99 ? 0.014 * r : 0, (y / l) * r); }
    this.add(veil, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform vec3 uCam; uniform vec2 uOver; uniform float uRain; varying vec3 vD;
        void main() {
          vD = vec3(position.x, uOver.y - uCam.y + position.y, position.z);
          // (its depth a tenth nearer than the sea: the plain sheet does not fight it; and never past the far plane)
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vD, 1.0 / 0.9);
          gl_Position.z = min(gl_Position.z, 0.999999 * gl_Position.w);
          if (uRain < 0.1 || uOver.y > uCam.y) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOver; uniform highp sampler2D tDepth; uniform vec3 uGrey; uniform float uRain; varying vec3 vD;
        void main() {
          if (uOver.x > 0.5 && texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z) discard;
          // (seen from up in the air, through less of it: the higher the eye the farther)
          float off = length(vD) / (4000.0 * pow(0.045, sqrt(uRain)) - 4.0 * min(vD.y, 0.0)), a = smoothstep(0.15, 1.5, off) * smoothstep(0.1, 0.5, uRain);
          if (a < 0.004) discard;
          gl_FragColor = vec4(uGrey, a);
          #include <colorspace_fragment>
        }` }), 47);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `${COMMON}
        uniform vec3 uGrey; varying vec3 vD;
        float h2(vec2 p) { uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; return float(n >> 8) / 16777216.0; }
        float noise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.0), f.x), f.y); }
        void main() {
          vec3 d = normalize(vD);
          float up = max(d.y, 0.0);
          // the underside of the rain cloud, some four hundred metres up: darker in its bellies, all one grey towards the horizon
          vec2 p = d.xz / (up + 0.12) * 1.6 + uWind * uTime * 0.004;
          float n = 0.55 * noise(p + 40.0) + 0.3 * noise(p * 2.3 + 90.0) + 0.15 * noise(p * 5.1 + 130.0);
          float lit = mix(1.0, mix(0.62, 1.02, n), smoothstep(0.02, 0.3, up));
          gl_FragColor = vec4(uGrey * lit, smoothstep(0.0, 0.3, uRain) * 0.97);
          #include <colorspace_fragment>
        }` }));
    this.sky.name = 'weather_rainsky';
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 1;
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material, order: number): void {
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.object.add(mesh);
  }
}
