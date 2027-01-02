// What a car mirrors (Kobina, 1 Jan 2027: "currently cars relect the sun and maybe the environment u no specular highlights like exists in the attached image"). The city's probe
// (probes.ts) is taken 35 m up, one for 400 m of city, with the sky as two colours: nothing in it has an edge or is bright, so nothing on a car did. This is the street itself from
// where a car stands: the real sky with its clouds (src/sky, in linear light, far brighter round the sun than anything under it), the walls, roofs and road round the eye in front of
// it, sharp. Two cubes, one shown while the other is taken, a face every other frame, and only when the eye has gone some metres; standing still it costs nothing.
// A car reads it for the spot it stands on, not for the one it was taken from (streetAt: as if the street were a round room), so what it mirrors runs along its side as it drives.
//
// Cost (perf-gate; M3 Pro, High, a street): a face 0.2 ms of the page's time and some 30 draws at 256 x 256; at 60 km/h 25 faces a second.
// Per pixel of a near car: one cube fetch in place of two or four of the city probe's. Quality.carMirror: the face's side in pixels, 0: none of this, the city's probe as before.
import * as THREE from 'three';
import { NO_PROBE_LAYER } from './probes';
import { plan } from '../../core/frame/plan';
import { memory } from '../../stream/memory';
import type { VolumetricSky } from '../../sky/volumetricSky';

/** what the vehicles' programs read: the cube; where it was taken and whether there is one (w); its side in pixels, how much its bright parts are lifted, the room's radius (m), and how much of it all a coat of paint gives back (1: as real lacquer); and how many times that from the street itself, which is what a
 *  car's sides see and dim beside the sky (on a screen the line where wall and road meet along a door would not show) */
export const MIRROR = { uStreet: { value: null as THREE.Texture | null }, uStreetAt: { value: new THREE.Vector4(0, 0, 0, 0) }, uStreetK: { value: new THREE.Vector4(256, 1.2, 16, 1) }, uStreetSide: { value: 1 } };

/** `street(world place, way, roughness)`: what is mirrored there. As sharp as the surface is smooth, and never finer than a pixel of the screen. The bright parts (the sky round the sun,
 *  clouds, a wall in full sun) are lifted: a screen has a hundredth of the light a real street has between its shade and its sky, and it is that which makes a highlight */
export const MIRROR_GLSL = /* glsl */ `
  uniform samplerCube uStreet; uniform vec4 uStreetAt, uStreetK; uniform float uStreetSide;
  vec3 street(vec3 wp, vec3 r, float rough) {
    vec3 o = wp - uStreetAt.xyz; float R = uStreetK.z;
    o *= min(1.0, 0.7 * R / max(length(o), 1e-3));
    float b = dot(o, r);
    vec3 d = normalize(o + r * (sqrt(max(b * b - dot(o, o) + R * R, 0.0)) - b));
    vec3 dx = dFdx(d), dy = dFdy(d);
    float a = max(1.27 * rough * rough, 0.64 * sqrt(max(dot(dx, dx), dot(dy, dy))));
    vec3 c = textureLod(uStreet, d, log2(max(a * uStreetK.x, 1.0))).rgb;
    // (in a sharp picture alone: a rough one is the mean of all round it, and lifted it was white whatever the metal's colour)
    return c * (1.0 + uStreetK.y * smoothstep(1.0, 5.0, dot(c, vec3(0.3, 0.59, 0.11))) * (1.0 - smoothstep(0.1, 0.35, a)));
  }`;

/** how far the eye goes before the street is taken again (m), and how high over the ground a car's sides are */
const GONE = 4, HIGH = 1.1;
/** the least time between two takings of it (ms): from 10 m/s up this is what says when, or at 90 km/h a face was drawn in every other frame */
const REST = 400;
/** how much of the street is in it (m): past that the sky's own horizon. A wall 300 m off is under a pixel of it */
const FAR = 350;
/** above this the eye is over the roofs, where the spot below it may be inside a house: the city's probe then */
const TOP = 14;

export class StreetMirror {
  private readonly cubes: THREE.WebGLCubeRenderTarget[];
  private readonly sky: THREE.WebGLCubeRenderTarget;
  private readonly cam: THREE.CubeCamera;
  private readonly back: THREE.Mesh;
  private readonly backScene = new THREE.Scene();
  private shown = 0;
  /** the face being taken (-1: none), and the sky's (6: all of it there) */
  private face = -1;
  private began = -1e9;
  private skyFace = 0;
  private beat = 0;
  /** one side of the sky as the sky's own code draws it, laid into the cube by its directions */
  private readonly side = new THREE.PerspectiveCamera(90, 1, 1, 10);
  private readonly lay: THREE.Mesh;
  private readonly layUni = { t: { value: null as THREE.Texture | null }, gain: { value: 1 }, ax: { value: new THREE.Matrix3() } };
  private readonly layScene = new THREE.Scene();
  private readonly moved = plan.part('street mirror', { gone: GONE });
  /** whoever draws more into the sky (src/systems/clouds), after each of its sides */
  over: ((to: THREE.WebGLCubeRenderTarget, face: number, cam: THREE.Camera) => void) | null = null;
  /** whoever draws the whole sky in our own's place (src/systems/sky): a side of it */
  draws: ((to: THREE.WebGLCubeRenderTarget, face: number, cam: THREE.Camera) => void) | null = null;
  /** faces taken, and the page's ms for the last */
  readonly timing = { faces: 0, faceMs: 0, skies: 0 };

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly vsky: VolumetricSky | null, size: number) {
    const make = (n: number, mips: boolean): THREE.WebGLCubeRenderTarget => new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cubes = [make(size, true), make(size, true)]; this.sky = make(256, false);
    this.cam = new THREE.CubeCamera(0.25, FAR, this.sky);
    // (the sky behind the street: a box round the eye, drawn first)
    this.back = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false, uniforms: { t: { value: this.sky.texture } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
      // (the sun's disc is the lamp of the scene, mirrored by its own sum: here its glow alone)
      fragmentShader: 'uniform samplerCube t; varying vec3 d; void main(){ gl_FragColor = vec4(min(textureLod(t, d, 0.0).rgb, vec3(6.0)), 1.0); }' }));
    this.back.frustumCulled = false; this.backScene.add(this.back);   // core: the box is round the eye, always in the picture
    const around = { side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false, vertexShader: (this.back.material as THREE.ShaderMaterial).vertexShader };
    this.lay = new THREE.Mesh(this.back.geometry, new THREE.ShaderMaterial({ ...around, uniforms: this.layUni,
      fragmentShader: 'uniform sampler2D t; uniform float gain; uniform mat3 ax; varying vec3 d; void main(){ vec3 p = d * ax; gl_FragColor = vec4(textureLod(t, p.xy / -p.z * 0.5 + 0.5, 0.0).rgb * gain, 1.0); }' }));
    this.lay.frustumCulled = false; this.layScene.add(this.lay);      // core: the box is round the eye, always in the picture
    MIRROR.uStreetK.value.x = size; memory.add('street mirror', size * size * 6 * 8 * 2 * 4 / 3 + 256 * 256 * 6 * 8 + 256 * 256 * 8 * 2.1);
  }

  /** one side of the sky into its cube */
  private skySide(eye: THREE.Camera, dt: number): boolean {
    if (this.draws) { const i = this.skyFace, cam = this.cam.children[i] as THREE.PerspectiveCamera; this.draws(this.sky, i, cam); this.over?.(this.sky, i, cam); return true; }
    const f = this.skyFace, d = new THREE.Vector3(f === 0 ? 1 : f === 1 ? -1 : 0, f === 2 ? 1 : f === 3 ? -1 : 0, f === 4 ? 1 : f === 5 ? -1 : 0), c = this.side, r = this.renderer;
    c.position.copy(eye.position); c.up.set(0, f === 2 || f === 3 ? 0 : 1, f === 2 || f === 3 ? 1 : 0); c.lookAt(d.add(eye.position)); c.updateMatrixWorld(true);
    const got = this.vsky!.square(dt, c, this.sky.width);
    if (!got) return false;
    this.layUni.t.value = got.texture; this.layUni.gain.value = got.gain; this.layUni.ax.value.setFromMatrix4(c.matrixWorld);
    const was = r.getRenderTarget(), wasFace = r.getActiveCubeFace(), wasMip = r.getActiveMipmapLevel(), clear = r.autoClear;
    r.autoClear = false; r.setRenderTarget(this.sky, f); r.render(this.layScene, this.cam.children[f] as THREE.PerspectiveCamera); this.over?.(this.sky, f, this.cam.children[f] as THREE.PerspectiveCamera); r.autoClear = clear; r.setRenderTarget(was, wasFace, wasMip);   // core: a face of the sky's cube, six in all, only after `invalidate` (the sun has moved three degrees)
    return true;
  }

  /** the sky is another (night, the sun has moved, a storm): it is taken again, and the street under it */
  invalidate(): void { this.skyFace = 0; this.moved.forget(); }
  /** the sun stands elsewhere: with the hours running it does in every frame, so the sky is taken again for every three degrees */
  sunAt(d: THREE.Vector3): void { this.sunIs.copy(d); if (this.skyFace === 6 && this.sunWas.angleTo(d) > 0.052) this.invalidate(); }
  private readonly sunWas = new THREE.Vector3(0, 1, 0); private readonly sunIs = new THREE.Vector3(0, 1, 0);

  /** after the frame's picture. `agl`: the eye's height over the ground */
  step(eye: THREE.Camera, ground: number, dt: number): void {
    const on = eye.position.y - ground < TOP;
    if (!on) { MIRROR.uStreetAt.value.w = 0; this.face = -1; this.moved.forget(); return; }
    if (this.cam.coordinateSystem !== this.renderer.coordinateSystem) { this.cam.coordinateSystem = this.renderer.coordinateSystem; this.cam.updateCoordinateSystem(); }
    if (this.skyFace < 6) {
      // (until the real sky is there, nothing: the city's probe is what a car mirrors)
      if (!this.draws && (!this.vsky?.active || !this.vsky.coloursReady)) return;
      if (this.skySide(eye, dt)) { this.skyFace++; this.timing.skies++; }
      if (this.skyFace === 6) { this.moved.forget(); this.sunWas.copy(this.draws ? this.sunIs : this.vsky!.sunDir); }
      return;
    }
    if (this.face < 0) {
      const now = performance.now(); if (now - this.began < REST || !this.moved.due()) return;
      this.face = 0; this.began = now; this.cam.position.set(eye.position.x, ground + HIGH, eye.position.z); this.cam.updateMatrixWorld(true);
    }
    if (this.beat++ & 1) return;
    const r = this.renderer, t0 = performance.now(), rt = this.cubes[1 - this.shown]!, cam = this.cam.children[this.face] as THREE.PerspectiveCamera;
    const was = r.getRenderTarget(), wasFace = r.getActiveCubeFace(), wasMip = r.getActiveMipmapLevel(), clear = r.autoClear;
    r.autoClear = false; cam.layers.set(0); cam.layers.disable(NO_PROBE_LAYER);
    rt.texture.generateMipmaps = false; r.setRenderTarget(rt, this.face); r.clear(true, true, true);   // core: a face of the cube, asked for by the plan's part 'street mirror', only once the eye has gone 4 m
    r.render(this.backScene, cam);
    // (the smaller pictures of it once, with the last face)
    rt.texture.generateMipmaps = this.face === 5;
    r.render(this.scene, cam);
    r.autoClear = clear; r.setRenderTarget(was, wasFace, wasMip);
    this.timing.faceMs = performance.now() - t0; this.timing.faces++;
    if (++this.face < 6) return;
    this.face = -1; this.shown = 1 - this.shown;
    MIRROR.uStreet.value = rt.texture; const p = this.cam.position; MIRROR.uStreetAt.value.set(p.x, p.y, p.z, 1);
  }

  dispose(): void { MIRROR.uStreetAt.value.w = 0; MIRROR.uStreet.value = null; for (const c of [...this.cubes, this.sky]) c.dispose(); this.back.geometry.dispose(); for (const m of [this.back, this.lay]) (m.material as THREE.Material).dispose(); }
}
