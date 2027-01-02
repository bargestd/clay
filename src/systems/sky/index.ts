// The door for the sky itself (../door.ts): ours, two plain colours, or a developer's own, in the same menu and by the same way in. What ours is is src/render/sky.ts and, on High and Ultra,
// src/sky; any other is drawn here, on every preset: behind everything as the eye sees it, in the light everything is lit by, in what is mirrored, and as the haze far off.
//
//   drawn    once a frame, on the pixels nothing else took and no others (one draw at the far plane, after everything solid)
//   lights   the colour and strength of the sky's light and of the haze are read off a small picture of it (512 places), a moment after it or the sun changed, and not waited for;
//            or they are what its `light()` says
//   by hand  six pictures round the eye, one a frame after a change (Quality.skyBox)
//
// With another in use ours rests, both of them: nothing of it is drawn or baked, and its clouds, which are part of it, go with it. With ours in use none of this is made.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { into } from '../../core/frame/picture';
import type { Quality } from '../../core/quality';
import type { Lighting } from '../../render/lighting';
import { SKY_LAYER } from '../../render/lighting/probes';
import { mainCull } from '../../render/mainCull';
import type { Sky, SkyGives } from '../../render/sky';
import { memory } from '../../stream/memory';
import type { AirIn } from '../air';
import { Door, type System } from '../door';
import { raysOf, type View } from '../hand';
import { toScreen } from '../shader';
import { MOST, skyOf, type SkyRun } from './own';

export const SKY_OURS = 'clay';
export interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; lighting: Lighting | null; q: Quality; about: AirIn }
/** the small picture of it: round, and from the horizon up by equal shares of the sky */
const W = 32, H = 16;
/** what of it goes into the light and the mirrors: a sun's disc drawn in it is the sun's own light already */
const LIT = 6;

/** two plain colours and a glow round the sun: a sky for a drawn world, and the least that one can be */
const COLOURS = {
  name: 'Two colours', about: 'One colour overhead, one at the horizon, and a glow round the sun. The same on every preset',
  shader: `vec3 sky(vec3 from, vec3 way) {
  vec3 c = mix(horizon, top, pow(clamp(way.y, 0.0, 1.0), 1.0 / (0.6 + 2.4 * blend)));
  float s = max(dot(way, sun), 0.0);
  return mix(c, c * 0.05, night) + (1.0 - night) * glow * glowColour * (pow(s, 12.0) * 0.5 + pow(s, 700.0) * 4.0) * smoothstep(-0.06, 0.02, sun.y);
}`,
};

/** Below the horizon, past the floor's edge, there is no ground to cover the sky: the haze's own colour, gathering over the last three degrees above it so that no line shows. One draw at the far
 *  plane, of the pixels nothing else took */
function beyond(haze: THREE.Color): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uHaze: { value: haze } }, transparent: false, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vWay; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vWay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `uniform vec3 uHaze; varying vec3 vWay; void main() { float a = clamp((0.05 - normalize(vWay).y) / 0.05, 0.0, 1.0); a *= a; if (a <= 0.0) discard; gl_FragColor = vec4(uHaze, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  m.name = 'skybeyond'; m.renderOrder = 1e6 + 1;
  m.frustumCulled = false; // core: it is the whole picture's far plane, wherever the camera looks
  return m;
}

export function skyIn({ renderer, scene, camera, sky, lighting, q, about }: In) {
  const { air } = about, vsky = lighting?.vsky ?? null, make = skyOf({ renderer, preset: q.preset, air, noise: about.noise, side: q.skyBox });
  const mine: System<SkyRun> = { id: SKY_OURS, name: 'Clay’s sky', about: 'A real sky: the air worked out on High and Ultra, two colours on Low and Medium', props: {}, start: () => ({ set() { /* its fields are its rows': src/render/skyLook.ts */ }, stop() { /* `frame` has it rest */ } }) };
  const door = new Door<SkyRun>('sky', SKY_OURS, make).add(mine, make({ id: 'colours', file: '', what: COLOURS, props: {
    top: { type: 'color', start: '#3f7fd0', label: 'Overhead' }, horizon: { type: 'color', start: '#dbe8ee', label: 'At the horizon' }, blend: { type: 'number', start: 0.5, min: 0, max: 1, step: 0.01, label: 'How far the horizon reaches up' },
    glowColour: { type: 'color', start: '#ffd9a0', label: 'Round the sun' }, glow: { type: 'number', start: 0.5, min: 0, max: 2, step: 0.01, label: 'How strong that is' },
  } }));

  const nothing = new THREE.MeshBasicMaterial(), plane = new THREE.PlaneGeometry(2, 2), seen = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(plane, nothing), lit = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(plane, nothing);
  const said = (m: THREE.Material, to: number, most: number): void => {
    const u = (m as THREE.RawShaderMaterial).uniforms; u.clTo.value = to; u.clMost.value = most; (m as THREE.RawShaderMaterial).uniformsNeedUpdate = true;
  };
  seen.name = 'skyown'; seen.renderOrder = 1e6; seen.visible = lit.visible = false; lit.name = 'skyown';
  seen.frustumCulled = lit.frustumCulled = false; // core: it is the whole picture's far plane, wherever the camera looks
  // (only the eye's own picture has all its light: a probe's or a mirror's has the sun from the sun)
  seen.onBeforeRender = (r, _s, c, _g, m) => { const eye = c === camera; said(m, toScreen(r), eye ? 1e5 : LIT); };
  lit.onBeforeRender = (_r, _s, _c, _g, m) => said(m, 0, LIT);
  // (as ours is: for the eye where the volumetric one would be, and for the city's probe)
  if (vsky) seen.layers.set(vsky.layer);
  seen.layers.enable(SKY_LAYER);
  seen.raycast = () => { /* nothing to click on */ };
  const under = beyond(sky.fog.color); under.raycast = seen.raycast; under.visible = false;
  if (vsky) under.layers.set(vsky.layer);
  scene.add(seen, under);
  sky.envScene.add(lit);

  const inStreet = new THREE.Scene(), ofStreet = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(plane, nothing); inStreet.add(ofStreet);
  ofStreet.frustumCulled = false; ofStreet.onBeforeRender = lit.onBeforeRender; // core: a side of the sky's box is all sky
  const side = (cam: THREE.Camera): void => renderer.render(inStreet, cam);

  // ---- what it lights with
  let small: THREE.WebGLRenderTarget | null = null, quad: FullScreenQuad | null = null, reading = false, done = '', at = 0, turn = 0, gives: SkyGives = {};
  const px = new Uint8Array(W * H * 4), paint = (r: THREE.WebGLRenderer): void => quad!.render(r), mean = new THREE.Vector3(), low = new THREE.Vector3();
  const colour = (v: unknown): THREE.Color | undefined => (typeof v === 'string' ? new THREE.Color(v) : undefined), much = (v: unknown): number | undefined => (Number.isFinite(v) ? Math.max(0, v as number) : undefined);
  async function light(run: SkyRun): Promise<void> {
    const mineNow = ++turn;
    reading = true;
    try {
      const d = air.sun.value, s = run.light?.({ sun: [d.x, d.y, d.z], height: THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1))), night: sky.night, cover: air.cover.value, props: door.values() }) ?? {};
      small ??= new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); quad ??= new FullScreenQuad();
      quad.material = run.small!; into(renderer, small, 0, paint, renderer);
      await renderer.readRenderTargetPixelsAsync(small, 0, 0, W, H, px);
      if (mineNow !== turn || door.running !== run) return;
      mean.set(0, 0, 0); low.set(0, 0, 0); let all = 0;
      for (let i = 0; i < px.length; i += 4) {
        const row = Math.floor(i / 4 / W), y = (row + 0.5) / H, r = (px[i] / 255) ** 2 * MOST, g = (px[i + 1] / 255) ** 2 * MOST, b = (px[i + 2] / 255) ** 2 * MOST;
        mean.x += r * y; mean.y += g * y; mean.z += b * y; all += y;
        if (row === 0) { low.x += r / W; low.y += g / W; low.z += b / W; }
      }
      // (the fill is twice the mean of the sky, as ours is of its own; its strength apart from its colour, which the strongest of the three is 1 of)
      mean.multiplyScalar(2 / all); const top = Math.max(mean.x, mean.y, mean.z, 1e-4);
      gives = { sky: colour(s.sky) ?? new THREE.Color(mean.x / top, mean.y / top, mean.z / top), hemi: much(s.skylight) ?? top, haze: colour(s.haze) ?? new THREE.Color(low.x, low.y, low.z), ground: colour(s.ground), sun: much(s.sunlight), sunColour: colour(s.sun) };
      sky.setTheirs(gives); lighting?.probe?.invalidate();
    } catch (e) { if (door.running === run) door.fell(e); } finally { if (mineNow === turn) reading = false; }
  }

  // ---- drawn by hand: its box
  let eyes: THREE.CubeCamera | null = null, face = 6, boxed = '', kept = 0;
  const view: View = { to: null as unknown as THREE.WebGLRenderTarget, face: 0, eye: new THREE.Vector3(), rays: new THREE.Matrix3() };
  /** whether all six sides are as they should be */
  function box(run: SkyRun, key: string): boolean {
    if (!run.draw) return true;
    if (!eyes) { eyes = new THREE.CubeCamera(0.1, 10, run.box!); eyes.coordinateSystem = renderer.coordinateSystem; eyes.updateCoordinateSystem(); eyes.updateMatrixWorld(true); }
    if (face > 5) { if (!run.moves && boxed === key) return true; boxed = key; face = 0; }
    view.to = run.box!; view.face = face; view.eye.copy(camera.position); raysOf(eyes.children[face] as THREE.Camera, view.rays); run.draw(view);
    face++;
    return face > 5;
  }

  let shown: SkyRun | null = null;
  function show(run: SkyRun | null): void {
    const on = !!run;
    shown = run; done = ''; boxed = ''; face = 6; turn++; reading = false;
    memory.add('own sky', (run?.box ? q.skyBox * q.skyBox * 48 : 0) - kept); kept = run?.box ? q.skyBox * q.skyBox * 48 : 0;
    seen.material = lit.material = ofStreet.material = run?.look ?? nothing; lit.visible = on; sky.envSky.visible = !on;
    if (lighting) lighting.rest = on; else if (on) sky.mesh.layers.disable(0); else sky.mesh.layers.enable(0);
    if (lighting?.street) { lighting.street.draws = on ? (to, f, cam) => into(renderer, to, f, side, cam) : null; lighting.street.invalidate(); }
    if (!on) sky.setTheirs(null);
  }
  function frame(): void {
    const run = door.running?.look ? door.running : null;
    if (run !== shown) show(run);
    // (the editor's eye on the Sky hides whichever it is)
    seen.visible = !!run && sky.mesh.visible; under.visible = sky.mesh.visible && (run ? !run.round : !!vsky);
    if (!run) return;
    (run.look!.uniforms.uEye.value as THREE.Vector3).copy(camera.position);
    if (mainCull.sealed) return;
    try {
      const d = air.sun.value, key = `${door.version} ${d.x.toFixed(3)} ${d.y.toFixed(3)} ${d.z.toFixed(3)} ${air.night.value} ${air.cover.value.toFixed(1)}`, whole = box(run, key), now = performance.now();
      if (whole && key !== done && !reading && now - at > 200) { done = key; at = now; void light(run); lighting?.street?.sunAt(d); }
    } catch (e) { door.fell(e); }
  }
  return { door, frame, /** for the checks */ stats: () => ({ at: door.at, seen: seen.visible, fog: sky.fog.color.toArray(), hemi: sky.hemi.color.toArray().map((v) => v * sky.hemi.intensity), sun: sky.sun.intensity, rest: lighting?.rest ?? null, box: face }) };
}
export type Skies = ReturnType<typeof skyIn>;
