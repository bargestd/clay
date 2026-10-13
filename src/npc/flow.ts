// The far tier of traffic: moving dots on the major roads beyond the radius vehicles are simulated in, out to
// Quality.flowRadius. By day vehicle-coloured specks lying on the road, by night a white point coming towards the
// viewer and a red one going away. Nothing is simulated: the simulation's worker lays out one record per straight
// piece of a lane (wasm/accra-sim/src/flow.rs) when the camera has moved 250 m, and the vertex shader places a dot on
// each piece from the simulation's clock. A dot is a place on a conveyor that runs on from piece to piece and from one
// road section into the next; whether a place holds a vehicle, and its colour and size, is a hash of the place's
// number, so a vehicle keeps both all along its road.
//
// Cost (perf-gate): one draw of two triangles a record (5,400 to 18,000 records by preset: 216 to 720 kB), blended, no
// depth write, no shadow, no pass of its own. Per frame on the main thread: where the simulated disc is centred, the
// size of a pixel and the light (a dozen multiplications). Per layout (every several seconds): the buffer the worker
// sent becomes the attribute's array and the records in use are uploaded once; the buffer before goes back to the
// worker, so nothing is allocated. Off (flowRadius 0, no traffic): not constructed. Above roadMaxAgl: not drawn, and
// the worker lays nothing out.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { HAZE_FOG, HAZE_PARS, type SharedUniforms } from '../render/materials';
import { FLOW_REC, type SimFlow } from './layout';

/** flow.rs MARGIN: a layout reaches this far beyond what is shown, so the camera can move before the next one */
const MARGIN = 350;
/** the simulated disc leads the camera by this many seconds of its velocity (veh.rs spawn_vehicles, flow.rs LEAD) */
const LEAD = 1.5;
/** veh.rs PAINT, TROTRO and TRUCK: the paint of cars (16: whites, silvers and greys first, then black, blues, the odd
 *  red, green or gold), of trotros (8) and of trucks and buses (6); the last two entries are not used */
const PAINT = [0xe8e8e4, 0xdcdcd8, 0xf0efe8, 0xb9bcc0, 0xa3a7ab, 0x8b8f94, 0x5d6166, 0x2a2c30, 0x141517, 0x1b2a4a, 0x2c4a78, 0x7a1a1c, 0x9b2420, 0x355a3c,
  0xb49a5c, 0x6f7f8c,
  0xeceae2, 0xe4e0d2, 0xf2f0e8, 0xe0b422, 0x2f62a8, 0x2e7a4e, 0xd8d4c4, 0xc8372c,
  0xd8d6d0, 0x2a4f8a, 0x8a1c1c, 0xc98a1e, 0x3c6a4a, 0xbfbab0, 0x808080, 0x808080];

/** Records the layer holds at most on this preset: 3.6 a metre of radius, which the densest places measured (Kwame
 *  Nkrumah Circle, Kaneshie) just fill; where more pieces lie in range the nearest are kept and the dots end sooner.
 *  0 = no far traffic: no traffic at all, or a radius that leaves no ring beyond the simulated one. */
export function flowCap(q: Quality): number {
  return q.traffic > 0 && q.flowRadius >= q.trafficRadius * 1.5 ? Math.round(q.flowRadius * 3.6) : 0;
}

export interface FlowOptions {
  q: Quality; shared: SharedUniforms; scene: THREE.Scene;
  /** the layer the street-life meshes are drawn on */
  layer: number;
  /** the simulation's clock at the frame (LifeUniforms.uLifeTime, the same object: dots and vehicles share time) */
  time: { value: number };
  /** the sun light's position (LifeOptions.sun()): the light itself is found in the scene by it */
  sun: THREE.Vector3;
}

const VERTEX = /* glsl */ `
  attribute vec4 aA;          // the piece's start (x, height, z from the origin) and its distance along its conveyor
  attribute vec4 aB;          // the piece's end, and the lane's speed (m/s)
  attribute vec2 aC;          // the conveyor's spacing (m); seed * 256 + the share of its places that hold a vehicle (0 .. 255)
  uniform float uLifeTime; uniform float uNight; uniform float uFlowPx; uniform float uFlowFill;
  uniform vec3 uFlowOrigin; uniform vec3 uFlowLight; uniform vec2 uFlowCentre; uniform vec4 uFlowRange;
  uniform vec3 uFlowPaint[32];
  varying vec3 vCol; varying vec3 vHazeW; varying vec3 vQ;
  uint flowHash(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
  void main() {
    // (nothing to draw: outside the clip volume, as the other street-life shaders do)
    vCol = vec3(0.0); vHazeW = cameraPosition; vQ = vec3(0.0);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vec3 ab = aB.xyz - aA.xyz;
    float len = length(ab.xz), S = max(aC.x, 1.0);
    // the conveyor's places lie S apart and move with the clock: the first one at or beyond the piece's start. A piece
    // is never longer than S, so it is the only one that can be on it
    float w = aA.w - aB.w * uLifeTime;
    float n = ceil(w / S);
    float s = n * S - w;
    if (s >= len) return;
    float seed = floor(aC.y / 256.0);
    uint h = flowHash(uint(int(n)) * 0x9E3779B1u + uint(seed));
    // a place holds a vehicle by its number and the share taken; the last few come and go softly as the share moves
    float keep = (aC.y - seed * 256.0) * (uFlowFill * 1024.0 / 255.0) - float(h & 1023u);
    if (keep <= 0.0) return;
    vec3 P = aA.xyz + ab * (s / max(len, 0.01)) + uFlowOrigin;
    // in from where the simulated vehicles end, out towards the radius
    float d = length(P.xz - uFlowCentre);
    float fade = smoothstep(uFlowRange.x, uFlowRange.y, d) * (1.0 - smoothstep(uFlowRange.z, uFlowRange.w, d));
    fade *= min(1.0, keep / 24.0);
    if (fade < 0.004) return;
    vec3 rc = P - cameraPosition;
    vec3 cv = mat3(viewMatrix) * rc;
    // beside or behind the camera (a dot in view is hundreds of metres ahead): nothing, and no division by a depth near 0
    if (cv.z > -20.0) return;
    float px = -cv.z * uFlowPx;                                             // metres a pixel is, there
    vec3 along = ab / max(length(ab), 0.01);
    vec3 up = viewMatrix[1].xyz;                                            // the world's up, as the camera sees it
    float roof = 1.5;
    vec3 at = cv;
    if (uNight > 0.5) {
      // a point of light facing the viewer: head lamps coming towards, tail lamps going away
      float toward = dot(along.xz, -rc.xz) / max(length(rc.xz), 1.0);
      vCol = mix(vec3(4.0, 0.16, 0.06), vec3(6.4, 5.9, 5.0), smoothstep(-0.15, 0.15, toward));
      at.xy += position.xy * max(1.3, 1.1 * px);
    } else {
      // The simulation's mix on a main road (veh.rs spawn_at): okadas, trotros, trucks and buses, taxis (the four
      // corner panels in yellow tint the whole from afar), cars. Half length, half width, height
      float k = float((h >> 10) & 255u);
      uint c = h >> 18;
      vec3 hs = vec3(2.3, 0.92, 1.5);
      vec3 paint = uFlowPaint[int(c & 15u)];
      if (k < 26.0) hs = vec3(1.0, 0.4, 1.5);
      else if (k < 70.0) { hs = vec3(2.6, 0.95, 2.1); paint = uFlowPaint[16 + int(c & 7u)]; }
      else if (k < 83.0) { hs = vec3(4.6, 1.2, 3.2); paint = uFlowPaint[24 + int(c % 6u)]; }
      else if (k < 134.0) paint = mix(paint, vec3(0.86, 0.44, 0.02), 0.2);
      roof = hs.z;
      // lying on the road, turned along it; its far edge stands at the roof's height, so from low down the dot has
      // the vehicle's side and from above its plan
      vec3 side = vec3(-along.z, 0.0, along.x) / max(length(along.xz), 0.01);
      vec3 aV = mat3(viewMatrix) * along, sV = mat3(viewMatrix) * side;
      vec3 off = aV * (position.x * hs.x) + sV * (position.y * hs.y);
      if (dot(off.xy, up.xy) > 0.0) off += up * hs.z;
      at += off;
      // never under a pixel and a half across, along the road and across it as they lie on the screen: from far
      // off it is a speck that faces the viewer, not a sliver
      float la = length(aV.xy);
      vec2 dA = la > 1e-4 ? aV.xy / la : vec2(1.0, 0.0);
      vec2 dS = vec2(-dA.y, dA.x);
      float ls = dot(sV.xy, dS);
      if (ls < 0.0) { dS = -dS; ls = -ls; }
      float m = 0.75 * px;
      at.xy += dA * (position.x * max(0.0, m - hs.x * la)) + dS * (position.y * max(0.0, m - hs.y * ls));
      vCol = paint * uFlowLight * 0.8;                                      // (its glass and its sides are darker than its roof)
    }
    gl_Position = projectionMatrix * vec4(at, 1.0);
    // Its depth is one value for the whole dot: that of a point above its roof by a pixel and a bit. The road
    // surfaces are drawn with a polygon offset that brings them forward by about a pixel's size on the ground, more
    // than a vehicle is tall from afar, and the ground between a piece's ends can rise above the chord; so a dot is
    // seen wherever a point a few metres over its road is, and hidden behind whatever hides that
    vec4 over = projectionMatrix * vec4(cv + up * (roof + 1.3 * px + 1.0), 1.0);
    gl_Position.z = over.z / over.w * gl_Position.w;
    vHazeW = P;
    vQ = vec3(position.xy, fade);
  }`;

const FRAGMENT = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  ${HAZE_PARS}
  uniform float uNight;
  varying vec3 vCol; varying vec3 vHazeW; varying vec3 vQ;
  void main() {
    float a = vQ.z;
    // by night a soft round point, by day the whole quad
    if (uNight > 0.5) a *= 1.0 - smoothstep(0.3, 1.0, length(vQ.xy));
    if (a < 0.004) discard;
    gl_FragColor = vec4(vCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    ${HAZE_FOG}
    // laid over the road by day, added to the dark by night: one blend state, the colour arrives multiplied
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - uNight));
  }`;

export class FlowLayer {
  readonly mesh: THREE.Mesh;
  /** records at most, and the bytes they take on the GPU */
  readonly cap: number;
  readonly bytes: number;
  /** records in the buffer; layouts so far; the worker's time for the last one and the simulation's part of it (ms);
   *  the share of its wanted vehicles the near tier's cap leaves it: the dots are thinned by the same, eased towards
   *  it over a few seconds (uFlowFill), so that a new layout does not make a tenth of them vanish at once */
  readonly counts = { records: 0, layouts: 0, ms: 0, rustMs: 0, fill: 1 };
  private readonly geom = new THREE.InstancedBufferGeometry();
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private readonly u = {
    uFlowOrigin: { value: new THREE.Vector3() }, uFlowCentre: { value: new THREE.Vector2() }, uFlowRange: { value: new THREE.Vector4(0, 1, 2, 3) },
    uFlowPx: { value: 0.001 }, uFlowFill: { value: 1 }, uFlowLight: { value: new THREE.Vector3(1, 1, 1) }, uFlowPaint: { value: new Float32Array(PAINT.length * 3) },
  };
  private sun: THREE.Light | null = null;
  private hemi: THREE.HemisphereLight | null = null;

  constructor(private readonly o: FlowOptions) {
    const cap = this.cap = flowCap(o.q);
    this.bytes = cap * FLOW_REC * 4;
    const col = new THREE.Color();
    PAINT.forEach((hex, k) => col.setHex(hex).toArray(this.u.uFlowPaint.value, k * 3));
    for (const c of o.scene.children) {
      if ((c as THREE.Light).isLight && c.position === o.sun) this.sun = c as THREE.Light;
      else if ((c as THREE.HemisphereLight).isHemisphereLight) this.hemi = c as THREE.HemisphereLight;
    }
    // one quad, an instance a record: the buffer is the simulation's records as they are
    const g = this.geom;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const buffer = this.buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * FLOW_REC), FLOW_REC, 1);
    buffer.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    g.setAttribute('aC', new THREE.InterleavedBufferAttribute(buffer, 2, 8));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'life-flow',
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u, uLifeTime: o.time, uNight: o.shared.uNight, uHaze: o.shared.uHaze },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: true, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      // colour over what is there by its alpha, and the buffer's own alpha left alone (the glass reflections read it)
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const mesh = this.mesh = new THREE.Mesh(g, material);
    mesh.name = 'life_flow';
    mesh.frustumCulled = false;                  // its instances lie all round the camera
    mesh.matrixAutoUpdate = false;               // and are placed from their own origin (uFlowOrigin), not the mesh's
    mesh.layers.set(o.layer);
    // In the scene from the start, with no instances: three then fetches its program on the first frame, for the
    // buffer the scene is really drawn into, not on the frame the first dots arrive (no draw is issued for none)
    mesh.visible = true;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      const target = renderer.getRenderTarget(), u = this.u;
      u.uFlowPx.value = 2 / (camera.projectionMatrix.elements[5] * (target ? target.height : renderer.domElement.height));
      // What a standard material makes of a surface lying flat: the sun by its height, the hemisphere's sky and the
      // sky environment, over pi. Read from the lights themselves, so day, night and the lighting's looks carry over
      const s = this.sun, h = this.hemi, L = u.uFlowLight.value;
      const sy = s ? (Math.max(0, s.position.y) / (s.position.length() || 1)) * s.intensity / Math.PI : 0;
      const hi = h ? h.intensity / Math.PI + 0.45 * ((scene as THREE.Scene).environmentIntensity ?? 1) : 0;
      if (s && h) L.set(s.color.r * sy + h.color.r * hi, s.color.g * sy + h.color.g * hi, s.color.b * sy + h.color.b * hi);
    };
  }

  /** A new layout from the worker: its buffer becomes the attribute's array and the records in use are uploaded at
   *  the next draw. Returns the buffer it replaces, for the worker to fill next time. */
  take(m: SimFlow): ArrayBuffer | null {
    const b = this.buffer, q = this.o.q, c = this.counts;
    const n = Math.min(m.n, this.cap);
    let back: ArrayBuffer | null = null;
    if (m.buf.byteLength === b.array.byteLength) {
      back = b.array.buffer as ArrayBuffer;
      b.array = new Float32Array(m.buf);
    } else (b.array as Float32Array).set(new Float32Array(m.buf, 0, Math.min(n * FLOW_REC, m.buf.byteLength >> 2)));     // (a worker of another build)
    b.clearUpdateRanges();
    if (n > 0) {
      b.addUpdateRange(0, n * FLOW_REC);
      b.needsUpdate = true;
    }
    this.geom.instanceCount = n;
    this.u.uFlowOrigin.value.set(m.ox, 0, -m.oy);
    // in over the last tenth of the simulated radius; out over the last fifth of what is shown, which is the radius
    // unless the cap cut the layout short
    const end = Math.max(Math.min(q.flowRadius, m.reach - MARGIN), q.trafficRadius * 1.2);
    this.u.uFlowRange.value.set(q.trafficRadius * 0.9, q.trafficRadius, end * 0.8, end);
    if (c.layouts === 0) this.u.uFlowFill.value = m.fill;
    c.records = n; c.layouts++; c.ms = m.ms; c.rustMs = m.rustMs; c.fill = m.fill;
    return back;
  }

  /** Once a frame: where the simulated disc is centred (the camera, led by its velocity; three's axes), the share of
   *  places taken on its way to the last layout's, and whether anything is drawn (nothing above the vehicles' ceiling) */
  frame(dt: number, x: number, z: number, vx: number, vz: number, agl: number): void {
    const u = this.u;
    u.uFlowCentre.value.set(x + vx * LEAD, z + vz * LEAD);
    u.uFlowFill.value += (this.counts.fill - u.uFlowFill.value) * Math.min(1, dt * 0.6);
    const on = this.counts.records > 0 && agl < this.o.q.roadMaxAgl;
    if (this.mesh.visible !== on) this.mesh.visible = on;
  }
}
