// The water in pieces: drops thrown off where a stream breaks up and splashed back where it lands, mist over the
// splashes and at a geyser's crown, and (into the pool's simulation) the points where the drops hit the water.
// Every one is an instance with two numbers, its nozzle's row and a seed; the vertex shader does the rest from the
// clock: launch, break-up, flight under gravity and air drag (small drops slow and drift with the wind sooner), the
// motion blur of a 1/90 s exposure, the light (the sun's glint, forward scattering towards the sun, the rainbow at 42
// degrees from the antisolar point, the uplights at night). The CPU sets a few uniforms a frame.
//
// Instances are ordered so that any prefix is an even sample of the whole (nozzles by their share, phases spread), so
// a far fountain draws a prefix and the survivors are drawn larger: the cost follows the fountain's size on screen.
// Cost: 4 vertices a drop, its pixels (a streak 1.5 px wide or more); mist: 4 vertices and a soft puff of pixels each.
import * as THREE from 'three';
import { COMMON } from './glsl';

/** where a drop is and how it moves, from its nozzle and seed; `alive` 0 when it has landed or has no water */
const DROP_STATE = /* glsl */ `
  attribute vec2 aDrop;
  uniform float uDropSize;
  struct Drop { vec3 p; vec3 v; float rad; float alive; vec4 pr; vec4 t0; vec4 t1; vec4 t3; float ly; vec4 r; };

  Drop dropAt(float now) {
    Drop d;
    int i = int(aDrop.x + 0.5);
    float seed = aDrop.y;
    vec4 t0 = noz(i, 0), t1 = noz(i, 1), t2 = noz(i, 2), t3 = noz(i, 3), t4 = noz(i, 4);
    vec4 t5 = noz(i, 5), t6 = noz(i, 6), t7 = noz(i, 7), t8 = noz(i, 8), t9 = noz(i, 9), t10 = noz(i, 10), t11 = noz(i, 11);
    vec4 r = rand4(uint(i) * 7919u + 17u, uint(seed * 16777216.0));
    vec4 q = rand4(uint(seed * 16777216.0) ^ 0x55aa55u, uint(i) + 3u);
    float kind = t0.w, kCol = t4.z, aer = t2.w;
    bool splash = r.x < t9.y;
    // its size: most drops small, a few large; the larger fall faster and feel the wind less
    float mm = mix(0.6, 3.2, r.y * r.y) * t9.x;
    float vtd = 3.2 * pow(mm, 0.62);
    float kd = G / vtd;
    vec3 p, v; float s; vec4 pr;
    if (!splash) {
      float P = (t4.w * 1.2 + 0.4) * (0.85 + 0.3 * r.z);
      float age = fract(now / P + seed) * P;
      float tL = now - age;
      pr = prog(t2.x, t9.w, tL - t2.y);
      s = pr.x;
      vec3 v0 = t1.xyz * (t1.w * s);
      vec3 p0 = t0.xyz;
      // a sheet's drops leave all along its rim or lip
      if (kind > 2.5) {
        vec3 sdir, sacross; float slip;
        sheetStart(i, t0, t1, t2, t8, t11, q.w, p0, sdir, sacross, slip);
        v0 = sdir * (t1.w * s * slip);
      }
      // where it leaves the column (the stream's break-up, spread a little either way)
      float aB = t4.y * 2.0 * apexTime(v0.y, kCol) * mix(0.55, 1.05, q.x);
      // (a sheet sheds drops from its lower part: a glass one only near its foot, white water all the way down)
      if (kind > 2.5) aB = t4.w * mix(mix(0.8, 0.25, t2.w), 1.0, q.x) * (0.5 + 0.5 * s);
      aB = min(aB, age);
      vec3 vtc = termVel(kCol, 0.15);
      vec3 pB = dragPos(p0, v0, vtc, kCol, aB);
      vec3 vB = dragVel(v0, vtc, kCol, aB);
      // thrown off: mostly sideways, harder the more air the stream carries
      vec3 rd = sphereDir(q.yz);
      rd.y *= 0.55;
      vec3 dv = rd * (t4.x * t1.w * s * (0.25 + 0.75 * r.w));
      float b = age - aB;
      p = dragPos(pB, vB + dv, termVel(kd, 1.0), kd, b);
      v = dragVel(vB + dv, termVel(kd, 1.0), kd, b);
      // hidden while still in the column (the column draws it there), except a spray's, which has little column
      d.alive = step(0.004, b + step(1.5, kind) * step(kind, 2.5));
    } else {
      // splashed up where the stream comes down: a crown of small drops
      float P = 0.55 + 0.5 * r.z;
      float age = fract(now / P + seed) * P;
      float tS = now - age;
      pr = prog(t2.x, t9.w, tS - t4.w * 0.8 - t2.y);
      s = pr.x;
      vec2 c = t5.xy;
      vec2 home = t10.xz;
      // an arc lands nearer at lower speed (its range goes with the speed squared); a geyser's water falls round it
      vec2 at = t0.xz + (home - t0.xz) * (kind < 0.5 ? s * s : 1.0);
      float ang = q.y * 2.0 * PI, rr = sqrt(q.z);
      if (kind > 4.5) {
        // a weir's line: out from its lip as far as the water carries
        vec2 face = normalize(t1.xz + 1e-5), along = vec2(-face.y, face.x);
        at = t0.xz + along * (q.y * 2.0 - 1.0) * t2.z + face * (lipOut(i, q.y * 2.0 - 1.0) + t10.w * (0.55 + 0.45 * s) + (rr - 0.5) * 0.25);
      } else if (kind > 2.5) {
        // a sheet's ring
        vec2 dir2 = vec2(cos(ang), sin(ang));
        at = t0.xz + dir2 * mix(t2.z, t10.w, 0.85 + 0.15 * s) + dir2 * (rr - 0.5) * 0.15;
      } else at += vec2(cos(ang), sin(ang)) * rr * t10.w * s;
      float y0 = landY(at, t5, t6, t7, t8);
      mm *= 0.6; vtd = 3.2 * pow(mm, 0.62); kd = G / vtd;
      vec3 v0 = vec3(cos(ang + (q.x - 0.5)), 0.0, sin(ang + (q.x - 0.5))) * (0.3 + 1.4 * r.w) + vec3(0.0, 0.8 + 2.6 * q.x * q.x, 0.0);
      // (higher the further the water fell to it: a crown off a jet's arc, a burst at the foot of a fall)
      v0 *= sqrt(max(s, 0.0)) * mix(0.6, 1.2, t2.w) * clamp(sqrt(max(t0.y - y0, 0.1) / 2.0), 0.6, 2.4);
      p = dragPos(vec3(at.x, y0, at.y), v0, termVel(kd, 1.0), kd, age);
      v = dragVel(v0, termVel(kd, 1.0), kd, age);
      d.alive = 1.0;
    }
    d.ly = landY(p.xz, t5, t6, t7, t8);
    d.alive *= step(0.03, s) * step(d.ly, p.y);
    d.p = p; d.v = v; d.rad = mm * 0.001 * uDropSize; d.pr = pr; d.t0 = t0; d.t1 = t1; d.t3 = t3; d.r = r;
    return d;
  }
`;

const DROP_VERT = /* glsl */ `
  ${COMMON}
  ${DROP_STATE}
  uniform vec2 uRes;
  uniform float uShutter;
  uniform float uGain;
  varying vec2 vQ; varying float vHL; varying vec4 vCol;
  void main() {
    Drop d = dropAt(uTime);
    if (d.alive < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    mat4 vp = projectionMatrix * viewMatrix;
    vec4 cH = vp * vec4(d.p, 1.0);
    vec4 cT = vp * vec4(d.p - d.v * uShutter, 1.0);
    if (cH.w < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    if (cT.w < 0.05) cT = cH;
    vec2 half_ = uRes * 0.5;
    vec2 sH = cH.xy / cH.w * half_, sT = cT.xy / cT.w * half_;
    // its size on screen; a drop under a pixel and a half is drawn that wide and fainter (the same light)
    float rpx = d.rad * projectionMatrix[1][1] * half_.y / cH.w;
    float wpx = max(rpx, 0.75);
    float cover = min(1.0, (rpx * rpx) / (wpx * wpx));
    vec2 dd = sH - sT;
    float len = length(dd);
    vec2 dir = len > 1e-3 ? dd / len : vec2(1.0, 0.0);
    vec2 nrm = vec2(-dir.y, dir.x);
    float hl = len * 0.5;
    vec2 spx = (sH + sT) * 0.5 + dir * position.x * (hl + wpx) + nrm * position.y * wpx;
    gl_Position = vec4(spx / half_ * cH.w, cH.z, cH.w);
    vQ = vec2(position.x * (hl + wpx), position.y * wpx) / wpx;
    vHL = hl / wpx;
    // a streak spreads the drop's light along it
    float energy = (2.0 * wpx) / (len + 2.0 * wpx);
    // the light: the sun's glint (flickering as the drop wobbles), the forward glow towards the sun, the rainbow;
    // the sky and the ground in it; its nozzle's lamp at night
    vec3 toCam = normalize(cameraPosition - d.p);
    float c = dot(-uSunDir, toCam);
    float sunUp = smoothstep(-0.03, 0.05, uSunDir.y);
    float glint = 0.5 + 2.5 * step(0.8, fract(d.r.w * 13.0 + uTime * (2.0 + 6.0 * d.r.z)));
    vec3 lit = uSunCol * sunUp * (0.05 * hgN(c, 0.8) + 0.16 * glint + 0.5 * uRainbow * rainbow(c));
    lit += uSkyCol * 1.1 + uGroundCol * 0.25;
    lit += upLight(d.t3, d.pr, d.p.y - d.t0.y, 0.8 + 0.4 * d.t1.w * d.t1.w / (2.0 * G)) * 1.6;
    float a = min(1.0, 1.0 * cover * energy * uGain);
    vCol = vec4(lit * a, a);
  }
`;

const DROP_FRAG = /* glsl */ `
  varying vec2 vQ; varying float vHL; varying vec4 vCol;
  void main() {
    float x = clamp(vQ.x, -vHL, vHL);
    float d = length(vec2(vQ.x - x, vQ.y));
    float a = 1.0 - smoothstep(0.45, 1.0, d);
    gl_FragColor = vCol * a;
  }
`;

const MIST_VERT = /* glsl */ `
  ${COMMON}
  attribute vec2 aDrop;
  uniform float uGain;
  uniform float uMistSize;
  varying vec2 vUv; varying vec4 vCol; varying float vDepth; varying vec2 vTile; varying vec3 vWorld; flat varying float vWaterY;
  void main() {
    int i = int(aDrop.x + 0.5);
    float seed = aDrop.y;
    vec4 t0 = noz(i, 0), t1 = noz(i, 1), t2 = noz(i, 2), t3 = noz(i, 3), t4 = noz(i, 4);
    vec4 t5 = noz(i, 5), t6 = noz(i, 6), t7 = noz(i, 7), t8 = noz(i, 8), t9 = noz(i, 9), t10 = noz(i, 10), t11 = noz(i, 11);
    vec4 r = rand4(uint(i) * 131u + 7u, uint(seed * 16777216.0));
    float ms = t11.y > 0.0 ? t11.y : 1.0;
    float kind = t0.w, aer = t2.w;
    float P = 2.4 * (0.75 + 0.5 * r.x) * sqrt(ms);
    float age = fract(uTime / P + seed) * P, t = age / P;
    vec4 pr = prog(t2.x, t9.w, uTime - age - t4.w * 0.6 - t2.y);
    float s = pr.x;
    // born where the water comes down (and, for white water, at the crown too)
    float ang = r.y * 2.0 * PI, rr = sqrt(r.z);
    vec2 dir2 = vec2(cos(ang), sin(ang));
    vec3 at;
    bool crown = aer > 0.5 && r.w < 0.4 && kind > 0.5 && kind < 1.5;
    if (crown) {
      float vy = t1.y * t1.w * s;
      float h = (vy - G * apexTime(vy, t4.z)) / t4.z;
      at = t0.xyz + vec3(dir2.x * rr * 0.6, h * mix(0.75, 1.0, r.x), dir2.y * rr * 0.6) * vec3(s + 0.3, 1.0, s + 0.3);
    } else {
      vec2 xz;
      if (kind > 4.5) {
        vec2 face = normalize(t1.xz + 1e-5), along = vec2(-face.y, face.x);
        xz = t0.xz + along * (r.y * 2.0 - 1.0) * t2.z + face * (lipOut(i, r.y * 2.0 - 1.0) + t10.w * (0.6 + 0.4 * s) + (rr - 0.3) * 0.6);
      } else if (kind > 2.5) xz = t0.xz + dir2 * mix(t2.z, t10.w, 0.9) + dir2 * (rr - 0.5) * 0.3;
      else xz = t0.xz + (t10.xz - t0.xz) * (kind < 0.5 ? s * s : 1.0) + dir2 * rr * (t10.w * s + 0.2);
      at = vec3(xz.x, landY(xz, t5, t6, t7, t8), xz.y);
    }
    vec3 out_ = vec3(dir2.x, 0.0, dir2.y) * 0.7 * (1.0 - exp(-2.5 * age));
    vec3 p = at + out_ * ms + vec3(uWind.x, (0.22 + 0.25 * r.w) * ms, uWind.y) * age * 0.85;
    float size = uMistSize * ms * mix(0.25, 1.3, sqrt(t)) * (0.45 + 0.7 * s) * (crown ? 1.4 : 1.0);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    // (a puff as wide as it is far fills the screen: it fades out before then, the larger the sooner)
    float dens = s * sin(PI * t) * (0.6 + 0.4 * aer) * smoothstep(0.6 + size * 0.7, 2.2 + size * 2.2, -mv.z);
    float a = min(0.5, 0.035 * dens * uGain * pow(ms, 0.6));
    // (its quad only as wide as the part of it that shows: the fragment's alpha is a * exp(-3 r^2) * (0.45..1.35), so
    // past the r^2 where that is 1/400 it adds nothing. A faint puff covers a small part of its square, one that adds
    // nothing has no area at all: the mist is all overdraw, and most puffs are faint)
    float rq = sqrt(clamp(log(max(a * 1.35 * 400.0, 1.0)) / 3.0, 0.0, 1.0));
    float ang2 = r.x * 6.2832 + t * (r.z - 0.5);
    mat2 rot = mat2(cos(ang2), sin(ang2), -sin(ang2), cos(ang2));
    vec2 o = rot * position.xy * size * rq;
    mv.xy += o;
    vDepth = -mv.z;
    // (the corner in the world: the camera's right and up are the view matrix's first two rows)
    vWorld = p + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * o.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * o.y;
    vWaterY = landY(at.xz, t5, t6, t7, t8);
    gl_Position = projectionMatrix * mv;
    vec3 toCam = normalize(cameraPosition - p);
    float c = dot(-uSunDir, toCam);
    float sunUp = smoothstep(-0.03, 0.05, uSunDir.y);
    vec3 lit = uSunCol * sunUp * (0.05 * hgN(c, 0.72) + 0.12 + 1.2 * uRainbow * rainbow(c));
    lit += uSkyCol * 0.85 + uGroundCol * 0.2;
    lit += upLight(t3, pr, p.y - t0.y, 1.2) * 0.9;
    vCol = vec4(lit * a, a);
    vUv = position.xy * rq;
    vTile = r.zw;
  }
`;

const MIST_FRAG = /* glsl */ `
  uniform sampler2D uNoise;
  uniform sampler2D uRefr;
  uniform vec2 uMistRes;
  varying vec2 vUv; varying vec4 vCol; varying float vDepth; varying vec2 vTile; varying vec3 vWorld; flat varying float vWaterY;
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0) discard;
    float n = texture(uNoise, vUv * 0.35 + vTile).r;
    float a = exp(-r2 * 3.0) * (0.45 + 0.9 * n);
    // (none under the water it rose from: the frame's copy is taken before the water is drawn)
    a *= smoothstep(vWaterY - 0.02, vWaterY + 0.3, vWorld.y);
    #ifdef SOFT
      // (fades where it meets the ground, a wall or the water instead of cutting a line in it)
      // (drawn at half resolution this is also what hides it behind the stone: there is no depth buffer)
      float scene = texture(uRefr, gl_FragCoord.xy / uMistRes).a;
      a *= clamp((scene - vDepth) / 0.5, 0.0, 1.0);
    #endif
    gl_FragColor = vCol * a;
  }
`;

const IMPACT_VERT = /* glsl */ `
  ${COMMON}
  ${DROP_STATE}
  uniform vec4 uBox;   // the simulation's area: min x, min z, size x, size z
  uniform float uPoolY;
  uniform float uDt;
  uniform float uTexels;
  uniform float uImpBoost;
  varying float vImp;
  void main() {
    Drop now_ = dropAt(uTime);
    Drop was = dropAt(uTime - uDt);
    // it went into this pool since the last step (down through the water, and the water there is the pool's)
    bool hit = was.p.y >= uPoolY && now_.p.y < uPoolY + 0.02 && abs(now_.ly - uPoolY) < 0.01 && was.alive > 0.5 && now_.alive < 0.5;
    if (!hit) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vImp = 0.0; return; }
    vec2 uv = (now_.p.xz - uBox.xy) / uBox.zw;
    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = 2.0;
    // what it brings: its mass and speed (a larger drop, a bigger ring)
    float m = now_.rad / max(uDropSize, 1e-3) * 1000.0;
    vImp = m * m * min(length(was.v), 9.0) * 0.00004 * uImpBoost;
  }
`;

const IMPACT_FRAG = /* glsl */ `
  varying float vImp;
  void main() { gl_FragColor = vec4(vImp, vImp * 6.0, 0.0, 1.0); }
`;

export interface DropUniforms { [k: string]: THREE.IUniform }

const premul = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

export function dropMaterial(u: DropUniforms): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, ...premul });
  m.name = 'fountain-drops';
  return m;
}

export function mistMaterial(u: DropUniforms, soft: boolean): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: MIST_VERT, fragmentShader: MIST_FRAG, ...premul, defines: soft ? { SOFT: '' } : {} });
  m.name = 'fountain-mist';
  return m;
}

export function impactMaterial(u: DropUniforms): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: IMPACT_VERT, fragmentShader: IMPACT_FRAG, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, transparent: true,
  });
  m.name = 'fountain-impact';
  return m;
}

/** a quad's corners as positions, instanced */
const quad = (): { pos: THREE.BufferAttribute; idx: THREE.BufferAttribute } => ({
  pos: new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  idx: new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1),
});
const QUAD = quad();

/** `n` instances shared out over nozzles by weight, ordered so that every prefix is an even sample of the whole */
export function spreadInstances(rows: number[], weights: number[], n: number): Float32Array {
  const out = new Float32Array(n * 2);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const cdf: number[] = [];
  let acc = 0;
  for (const w of weights) { acc += w / total; cdf.push(acc); }
  for (let k = 0; k < n; k++) {
    // golden-ratio sequences: the nozzle by its share, the phase in its life
    const u = (k * 0.6180339887 + 0.5) % 1;
    let j = 0;
    while (j < cdf.length - 1 && u > cdf[j]) j++;
    out[k * 2] = rows[j] ?? 0;
    out[k * 2 + 1] = (k * 0.7548776662 + 0.2) % 1;
  }
  return out;
}

export function dropMesh(inst: Float32Array, mat: THREE.ShaderMaterial, sphere: THREE.Sphere, order: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', QUAD.pos);
  g.setIndex(QUAD.idx);
  g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(inst, 2));
  g.instanceCount = inst.length / 2;
  g.boundingSphere = sphere.clone();
  const m = new THREE.Mesh(g, mat);
  m.matrixAutoUpdate = false;
  m.renderOrder = order;
  return m;
}

/** the drops as points, for the pool's simulation (shares the drops' instance buffer) */
export function impactPoints(drops: THREE.Mesh, mat: THREE.ShaderMaterial): THREE.Points {
  const src = drops.geometry as THREE.InstancedBufferGeometry;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  g.setAttribute('aDrop', src.getAttribute('aDrop'));
  g.instanceCount = src.instanceCount;
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  p.matrixAutoUpdate = false;
  return p;
}
