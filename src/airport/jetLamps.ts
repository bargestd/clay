// An aircraft's own lamps at night (Kobina, 1 Jan 2027: "fix the missing thing"): red and green at the wing tips, white behind, the red beacons while its engines run, white flashes once it moves off,
// the landing lights with its wheels down. Where each is and the way it shows is wasm/accra-flight lamps.rs `craft`; each is a point, its light in the vertex shader.
// Cost: one draw of nine points an aircraft, a few pixels each, and none at all by day on a stand. One program for all of them.
import * as THREE from 'three';
import { Flight } from '../wasm/flight/accra_flight.js';

const VERT = /* glsl */ `
  attribute vec4 aAt, aGlow, aWay; uniform vec4 uOn; uniform vec2 uSee; uniform float uTime; varying vec3 vC; varying float vSmall;
  void main() {
    vec3 at = (modelMatrix * vec4(aAt.xyz, 1.0)).xyz, to = cameraPosition - at; float d = length(to); to /= max(d, 1e-3);
    // (round its own line: how far to the side, not how far up, for the tips' and the tail's)
    vec3 here = normalize(transpose(mat3(modelMatrix)) * to); if (aAt.w < 0.5) here = normalize(vec3(here.x, here.y * 0.35, here.z));
    float seen = smoothstep(aWay.w - 0.03, aWay.w + 0.04, dot(here, aWay.xyz)), t = fract(uTime / 1.15), on = uOn.x;
    if (aAt.w > 2.5) { on = uOn.w; seen *= seen; } else if (aAt.w > 1.5) on = uOn.z * (step(t, 0.045) + step(0.14, t) * step(t, 0.185)); else if (aAt.w > 0.5) { float b = (fract(uTime / 1.3 + 0.4) - 0.5) * 9.0; on = uOn.y * exp(-b * b); }
    on *= seen * aGlow.w; vec4 p = projectionMatrix * viewMatrix * vec4(at + to * 0.12, 1.0); gl_Position = p;
    float px = uSee.y * projectionMatrix[1][1] * 0.5 * 0.30 * sqrt(aGlow.w) / max(p.w, 0.1), least = 3.2; gl_PointSize = clamp(px, least, 26.0); vSmall = smoothstep(7.0, 3.5, px);
    vC = aGlow.rgb * on * uSee.x * 3.4 * min(1.0, px / least * 0.5 + 0.5) * exp(-d / 9000.0); if (on < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`, FRAG = /* glsl */ `varying vec3 vC; varying float vSmall; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(vC * mix(k * k * (0.45 + 1.6 * k * k * k), k, vSmall), 1.0); }`;
const made: (THREE.BufferGeometry | undefined)[] = [];
function points(jumbo: boolean): THREE.BufferGeometry {
  const k = jumbo ? 1 : 0, had = made[k]; if (had) return had; const all = Flight.craft_lamps(jumbo), b = new THREE.InterleavedBuffer(all, 12), g = made[k] = new THREE.BufferGeometry();
  g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('aGlow', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('aWay', new THREE.InterleavedBufferAttribute(b, 4, 8)); g.setDrawRange(0, b.count);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, jumbo ? -35 : -18), jumbo ? 42 : 24); return g;
}
export class JetLamps {
  readonly points: THREE.Points; private readonly on = new THREE.Vector4(); private readonly see = new THREE.Vector2(); private readonly time = { value: 0 };
  constructor(jumbo: boolean) {
    const m = new THREE.ShaderMaterial({ name: 'jet-lamps', uniforms: { uOn: { value: this.on }, uSee: { value: this.see }, uTime: this.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT, fragmentShader: FRAG });
    this.points = new THREE.Points(points(jumbo), m); this.points.name = 'jet_lamps'; this.points.visible = false;
  }
  /** once a frame: `runs` its engines, `moves` it has left its stand, `lands` its landing lights */
  update(night: boolean, runs: boolean, moves: boolean, lands: boolean, time: number, tall: number): void { this.on.set(night ? 1 : 0, runs ? 1 : 0, moves ? 1 : 0, lands ? 1 : 0); this.see.set(night ? 1 : 0.4, tall); this.time.value = time; this.points.visible = night || runs; }
}
