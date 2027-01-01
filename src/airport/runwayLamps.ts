// A runway's lamps as points (docs/research/flying/reports/flying.md, "The runway"): where each stands and what it shows from either way is wasm/accra-flight lamps.rs; what one sees of it is worked out
// in the vertex shader: a lamp throws its light along the runway, and the glide path's four turn from red to white by the eye's own height over them.
// Cost: one draw of about 1,100 points, each no more than a few pixels; not drawn beyond 20 km. By day only the strong ones are seen (the glide path's and the lights before the runway).
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { Flight } from '../wasm/flight/accra_flight.js';

export interface RunwayAt { east: number; north: number; /** the way it runs from there (rad, clockwise from north) */ way: number; long: number; wide: number; level: number }
export class RunwayLamps {
  readonly points: THREE.Points; private readonly u = { uNight: { value: 0 }, uTall: { value: 900 } };
  /** `ground`: how high the ground is under each, where it is not level */
  constructor(at: RunwayAt, ground?: (x: number, y: number) => number) {
    const all = Flight.lamps(at.east, at.north, at.way, at.long, at.wide, at.level); if (ground) for (let i = 0; i < all.length; i += 8) all[i + 2] += ground(all[i], all[i + 1]) - at.level; const r = new THREE.InterleavedBuffer(all, 8), g = new THREE.BufferGeometry();
    g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(r, 4, 0)); g.setAttribute('aShows', new THREE.InterleavedBufferAttribute(r, 4, 4)); g.setDrawRange(0, r.count);
    // (three asks for a `position` to size by; the shader reads aAt, in the world's own axes)
    const s = at.long / 2, mid = new THREE.Vector3(at.east + Math.sin(at.way) * s, at.level, -(at.north + Math.cos(at.way) * s)); g.boundingSphere = new THREE.Sphere(mid, s + 800); memory.add('runway', r.array.byteLength);
    const m = new THREE.ShaderMaterial({ name: 'runway-lamps', uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `
      attribute vec4 aAt, aShows; uniform float uNight, uTall; varying vec3 vC;
      vec3 shade(float k) { return k < 0.5 ? vec3(0.0) : k < 1.5 ? vec3(1.0, 0.93, 0.78) : k < 2.5 ? vec3(1.0, 0.55, 0.08) : k < 3.5 ? vec3(0.08, 1.0, 0.42) : vec3(1.0, 0.05, 0.03); }
      void main() {
        vec3 at = vec3(aAt.x, aAt.z, -aAt.y), to = cameraPosition - at; float d = length(to), flat_ = length(to.xz); vec2 way = vec2(sin(aAt.w), -cos(aAt.w)); float c = dot(to.xz, way) / max(flat_, 1e-3);
        float k = c > 0.0 ? aShows.x : aShows.y, beam = smoothstep(0.05, 0.6, abs(c)) * 0.9 + 0.1, strong = aShows.z;
        vec3 col; if (aShows.x > 4.5) { float up = atan(to.y, flat_) - aShows.w; col = mix(vec3(1.0, 0.03, 0.02), vec3(1.0, 0.95, 0.9), smoothstep(-0.0005, 0.0005, up)); beam = smoothstep(0.25, 0.6, c); } else col = shade(k);
        float day = strong > 2.0 ? 0.9 : strong > 1.05 ? 0.35 : 0.0, on = mix(day, 1.0, uNight) * beam;
        vec4 p = projectionMatrix * viewMatrix * vec4(at, 1.0); gl_Position = p; float px = uTall * projectionMatrix[1][1] * 0.5 * 0.34 * sqrt(strong) / max(p.w, 0.1), least = strong > 2.0 ? 4.5 : 2.2;
        gl_PointSize = clamp(px, least, 22.0); vC = col * on * (1.6 + 1.4 * strong) * min(1.0, px / least * 0.5 + 0.5) * exp(-d / 9000.0); if (on < 0.01 || col.r + col.g < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`, fragmentShader: `varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - r) * (1.0 - r), 1.0); }` });
    this.points = new THREE.Points(g, m); this.points.name = 'runway_lamps';
  }
  update(night: boolean, tall: number): void { this.u.uNight.value = night ? 1 : 0; this.u.uTall.value = tall; }
}
