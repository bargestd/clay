// The outdoors of the airport's pages: 24 km of ground with an apron, taxiways and a runway, plain blocks to fly over, the runway's lamps, the game's own sky, light and post. First the jet's page's (1 Jan 2027),
// shared since one walks out of the terminal into the jet (src/airport/depart.ts). Axes: east, north; the runway runs north to south at x 260. In the city none of this is used: the city is there.
// Cost: the ground one draw, the town one, the lamps one; the sky, shadows and post are the game's.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { Lighting } from '../render/lighting';
import { mainCull } from '../render/mainCull';
import type { SharedUniforms } from '../render/materials';
import { Sky } from '../render/sky';
import { compileAheadFor } from '../render/warm';
import { wearNoiseTexture } from '../render/wearNoise';
import { flightReady } from './fly';
import { RunwayLamps, type RunwayAt } from './runwayLamps';

export const RUNWAY = { east: 260, north: 1701.5, way: Math.PI, long: 3403, wide: 61, level: 0 } as const;
/** west, east, then (south is more) north and south: what is paved about the stands */
/** how the field lies in the page's own axes: turned (rad, counter-clockwise), then moved; its level */
export interface Lie { turn: number; east: number; north: number; level: number }
const PLAIN: Lie = { turn: 0, east: 0, north: 0, level: 0 };
/** the runway in the page's axes */
export function runwayAt(l: Lie = PLAIN): RunwayAt { const s = Math.sin(l.turn), c = Math.cos(l.turn); return { ...RUNWAY, east: RUNWAY.east * c - RUNWAY.north * s + l.east, north: RUNWAY.east * s + RUNWAY.north * c + l.north, way: RUNWAY.way - l.turn, level: l.level }; }
export type Pave = readonly [west: number, east: number, north: number, south: number];
/** cast slabs, each its own shade, tar in the joints; `own`: one stand's painted line at the middle, oil where its jet stands */
function groundOf(pave: Pave, own: boolean): THREE.Mesh {
  const apron = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  apron.onBeforeCompile = (s) => {
    s.uniforms.uN = { value: wearNoiseTexture() }; s.uniforms.uPave = { value: new THREE.Vector4(...pave) }; s.uniforms.uOwn = { value: own ? 1 : 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; uniform sampler2D uN; uniform vec4 uPave; uniform float uOwn; vec4 gn(vec2 p) { return textureLod(uN, p, 0.0); }').replace('#include <color_fragment>', `
      vec2 p = vG.xz, sl = floor(p / 6.0), e = (0.5 - abs(fract(p / 6.0) - 0.5)) * 6.0, fw = fwidth(p) + 1e-4; float own = fract(sin(dot(sl, vec2(12.98, 78.23))) * 4375.5), near = clamp(1.3 - fw.x * 12.0, 0.0, 1.0);
      vec3 c = vec3(0.215, 0.208, 0.195) * (0.90 + 0.16 * own); c *= 0.86 + 0.28 * gn(p * 0.013).r; c *= 0.93 + 0.14 * gn(p * 0.17).g; c *= 1.0 + near * 0.34 * (gn(p * 2.7).b - 0.5) * gn(p * 0.9).r * 1.6;
      float j = max(clamp((0.011 + fw.x * 0.5 - e.x) / fw.x, 0.0, 1.0) * min(1.0, 0.022 / fw.x), clamp((0.011 + fw.y * 0.5 - e.y) / fw.y, 0.0, 1.0) * min(1.0, 0.022 / fw.y)); c = mix(c, vec3(0.045), j * 0.85);
      float oil = 0.0; { vec2 a = p - vec2(2.3, -27.5), b = p - vec2(-2.3, -27.5), d = p - vec2(0.0, -20.0); float n = gn(p * 0.31).a; oil = max(smoothstep(1.5, 0.2, length(a) + n), max(smoothstep(1.5, 0.2, length(b) + n), 0.6 * smoothstep(2.6, 0.4, length(d) + n * 1.6))); } c *= 1.0 - 0.42 * oil * uOwn;
      float line = clamp((0.075 - abs(p.x)) / fw.x + 0.5, 0.0, 1.0) * step(-2.5, p.y); float stop = clamp((0.10 - abs(p.y + 2.5)) / fw.y + 0.5, 0.0, 1.0) * step(abs(p.x), 1.2); c = mix(c, vec3(0.62, 0.40, 0.03), max(line, stop) * uOwn * (0.62 + 0.3 * gn(p * 0.7).g));
      // beyond the stand: grass and bare laterite, the taxiway, the runway with its marks (the real ones come with the city)
      vec2 rw = vec2(p.x - 260.0, p.y); float pave = step(uPave.x, p.x) * step(p.x, uPave.y) * step(uPave.z, p.y) * step(p.y, uPave.w), link = max(step(abs(p.y + 60.0), 11.5) * step(0.0, p.x) * step(p.x, 260.0), step(abs(p.x - 130.0), 11.5) * step(abs(p.y), 1740.0)), run = step(abs(rw.x), 30.5) * step(abs(rw.y), 1701.5), shoulder = step(abs(rw.x), 38.0) * step(abs(rw.y), 1712.0);
      link = max(link, max(step(abs(p.y - 1690.0), 11.5), step(abs(p.y + 1690.0), 11.5)) * step(130.0, p.x) * step(p.x, 260.0)); float hard = max(max(pave, link), shoulder);
      if (hard < 0.5) { vec2 r = mat2(0.829, 0.559, -0.559, 0.829) * p; float a = gn(p * 0.0031).r * 0.5 + gn(r * 0.00083).g * 0.5, b = gn(r * 0.041).b, d = gn(p * 0.43).g; c = mix(vec3(0.060, 0.082, 0.026), vec3(0.155, 0.098, 0.052), smoothstep(0.42, 0.66, a + (b - 0.5) * 0.35)) * (0.78 + 0.44 * mix(0.5, d, near * 0.7 + 0.3)); }
      else if (pave < 0.5) { c = vec3(0.078, 0.078, 0.080) * (0.80 + 0.28 * gn(p * 0.011).g + 0.12 * gn(p * 0.21).r); if (run < 0.5 && shoulder > 0.5) c *= 1.25;
        float along = 1701.5 - abs(rw.y), x = abs(rw.x), w = 0.0; vec2 q = fw * 0.5 + 0.001;
        float rub = exp(-pow((along - 420.0) / 210.0, 2.0)) * exp(-pow((x - 3.6) / 3.0, 2.0)) * (0.6 + 0.5 * gn(vec2(p.x * 0.9, p.y * 0.012)).r);
        if (run > 0.5) { c *= 1.0 - 0.62 * rub;
          w = max(w, smoothstep(q.x, -q.x, abs(rw.x) - 0.45) * step(60.0, along) * step(fract(rw.y / 50.0), 0.6));                             // the middle's dashes
          w = max(w, smoothstep(q.x, -q.x, abs(x - 29.6) - 0.45));                                                                                // the edges
          w = max(w, step(6.0, along) * step(along, 36.0) * step(1.8, x) * step(x, 27.0) * smoothstep(0.0, q.x / 3.6 + 0.02, 0.25 - abs(fract((x - 1.8) / 3.6) - 0.25) ) );  // the threshold's bars
          w = max(w, step(300.0, along) * step(along, 345.0) * step(9.0, x) * step(x, 18.0));                                                    // the aiming point
          for (int k = 1; k < 5; k++) { if (k == 2) continue; float i = float(k); w = max(w, step(150.0 * i, along) * step(along, 150.0 * i + 22.5) * step(9.0, x) * step(x, 9.0 + 3.0 * (i < 1.5 ? 3.0 : i < 3.5 ? 2.0 : 1.0))); }
        } else if (shoulder < 0.5) { float y = min(abs(p.x - 130.0) + 1e3 * step(1690.0, abs(p.y)), min(abs(p.y + 60.0) + 1e3 * step(p.x, 152.0) * 0.0, min(abs(p.y - 1690.0), abs(p.y + 1690.0)))); c = mix(c, vec3(0.62, 0.40, 0.03), smoothstep(fw.x, 0.0, y - 0.09)); }
        c = mix(c, vec3(0.60, 0.60, 0.57), w * (0.72 + 0.28 * gn(p * 0.6).b) * (1.0 - 0.55 * rub)); }
      float skid = exp(-pow((abs(abs(p.x) - 2.11) - 0.33) / 0.13, 2.0)) * step(-22.0, p.y) * 0.18 * uOwn; c *= 1.0 - skid; diffuseColor.rgb = c;`);
  };
  apron.customProgramCacheKey = () => 'plane-apron-5';
  const ground = new THREE.Mesh(new THREE.CircleGeometry(24000, 96).rotateX(-Math.PI / 2), apron); ground.receiveShadow = true; ground.name = 'apron'; return ground;
}
function town(): THREE.InstancedMesh {
  const n = 6000, b = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n), m = new THREE.Matrix4(), e = new THREE.Euler(), at = new THREE.Vector3(), s = new THREE.Vector3(), r = new THREE.Quaternion(), c = new THREE.Color(); let seed = 7; const any = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { let x = 0, z = 0; do { const a = any() * 6.283, d = 500 + any() ** 1.4 * 7500; x = 260 + Math.cos(a) * d; z = Math.sin(a) * d; } while (Math.abs(x - 200) < 420 && Math.abs(z) < 4200); x = Math.round(x / 34) * 34; z = Math.round(z / 30) * 30; const tall = any() > 0.985; s.set(9 + any() * 12, tall ? 24 + any() * 50 : 3.4 + any() * 7, 9 + any() * 12); m.compose(at.set(x, 0, z), r.setFromEuler(e.set(0, any() * 0.2, 0)), s); b.setMatrixAt(i, m); b.setColorAt(i, c.setHSL(0.07 + any() * 0.05, 0.12 + any() * 0.25, 0.42 + any() * 0.35)); }
  b.castShadow = b.receiveShadow = true; b.name = 'pg_blocks'; b.computeBoundingSphere(); return b;
}

export class Field {
  readonly scene = new THREE.Scene(); readonly sky: Sky; lamps!: RunwayLamps; readonly runway: RunwayAt; lighting: Lighting | null = null; hour = 16;
  /** what the game's materials share (src/render/materials) */ readonly shared: SharedUniforms;
  constructor(private readonly renderer: THREE.WebGLRenderer, readonly camera: THREE.PerspectiveCamera, private readonly q: Quality, pave: Pave, own: boolean, private readonly lie: Lie = PLAIN) {
    const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2); blank.needsUpdate = true;
    this.shared = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-500, 500, 0.001, 0.001) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
    this.sky = new Sky(renderer, this.scene, this.shared); this.sky.fog.near = 9000; this.sky.fog.far = 40000; this.runway = runwayAt(lie);
    const land = new THREE.Group(); land.rotation.y = lie.turn; land.position.set(lie.east, lie.level, -lie.north); land.add(groundOf(pave, own), town()); this.scene.add(land);
  }
  /** the game's light, shadows and post, where the preset has them */
  async light(): Promise<void> { await flightReady(); this.lamps = new RunwayLamps(this.runway); this.scene.add(this.lamps.points); if (!this.q.light) return; const l = this.lighting = await (await import('../render/lighting')).createLighting({ renderer: this.renderer, scene: this.scene, camera: this.camera, sky: this.sky, q: this.q }); l.setGround(() => this.lie.level); compileAheadFor(this.renderer, () => l.post.composer.inputBuffer); }
  get night(): boolean { return this.hour >= 18.4 || this.hour < 5.9; }
  /** the daylight that comes into a jet, by the fill light here: with the game's lighting that is a small share beside its sun and its surroundings; on Low it is all there is */
  get fill(): number { return this.lighting ? 3.4 : 0.9; }
  get sun(): THREE.Light { return this.lighting?.sun ?? this.sky.sun; }
  setHour(h: number): void {
    // (Accra's sun: near enough to straight up at noon)
    this.hour = h; const night = this.night, l = this.lighting, t = (h - 12.1) / 6, el = Math.max(4, 78 * Math.cos((t * Math.PI) / 2)), az = t < 0 ? 100 - 40 * (1 + t) * 0.5 : 262 + 40 * (1 - t) * 0.5;
    this.shared.uNight.value = night ? 1 : 0; this.sky.set(night); l?.setNight(night);
    if (l) l.setSunAngles(az, el); else { const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el); this.sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))); }
  }
  /** before what stands in it is made ready: the sky and the lamps about the eye */
  begin(): void { this.camera.updateMatrixWorld(); this.sky.follow(this.camera); this.lamps.update(this.night, this.renderer.domElement.height); }
  render(dt: number): void { const l = this.lighting; if (l) { l.update(this.camera.position.y); l.render(dt); } else { mainCull.begin(this.scene, this.camera); this.renderer.render(this.scene, this.camera); mainCull.end(); } }
  size(): void { this.lighting?.setSize(); }
}
