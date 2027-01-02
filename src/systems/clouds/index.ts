// The door for clouds (../door.ts): ours, none, or a developer's own, in the same menu and by the same way in. What ours are is with our sky (src/sky, High and Ultra); what anybody
// else's are is drawn here, whoever's they are: over our sky or the plain one, in what is mirrored, and as shade on the ground, on every preset.
//
//   drawn    the sky as the eye sees it, at Quality.cloudLayer of the picture's size, laid over the sky behind everything; its rows that can show sky and no others, and
//            not again while the eye stands still but every third frame
//   mirrored the six sides of the sky from where the eye is, one a frame after something changed (the sun, what is set), into the light everything is lit by and what cars mirror
//   shade    ./shade.ts
//
// With ours or none in use all of this rests: no picture is made and no pass is run (the shade's comparison a pixel stays, in a project that may have some).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { into } from '../../core/frame/picture';
import { OUTSIDE, SUN, plan } from '../../core/frame/plan';
import type { Quality } from '../../core/quality';
import { wind, windToward } from '../../core/wind';
import type { Lighting } from '../../render/lighting';
import { mainCull } from '../../render/mainCull';
import type { Sky } from '../../render/sky';
import { lowestSkyRow } from '../../render/skyRows';
import { memory } from '../../stream/memory';
import { Door, type System } from '../door';
import { NOISE, VERT } from './glsl';
import { cloudsOf, type Air, type CloudsRun, type View } from './own';
import { SHADE_SIDE, type CloudShade } from './shade';

export const CLOUDS = 'clay', NO_CLOUDS = 'none';
export interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; lighting: Lighting | null; q: Quality; shade: CloudShade | null; /** how much of the sky the weather has covered */ cover(): number }

/** the plain sky is painted brighter beside its sun than a real one, and white in it has to be as much brighter */
const PLAIN = 1.5;
/** a side of what is mirrored (px) */
const SIDE = 128;
/** their colour over what is behind them, gone into the haze over the last three degrees above the horizon: nothing of theirs is under it */
const LAY = (light: string, way: string): string => `${light} varying vec3 vWay; void main() {
  vec4 c = ${way}; float a = c.a * smoothstep(0.0, 0.06, normalize(vWay).y); if (a <= 0.002) discard; gl_FragColor = vec4(c.rgb / c.a, a);`;
const OVER = { transparent: false, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

/** a table of noise for everybody's clouds, made on the graphics card the first time some are used */
function noiseOf(renderer: THREE.WebGLRenderer): THREE.Texture {
  const n = 64, to = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  to.texture.wrapS = to.texture.wrapT = to.texture.wrapR = THREE.RepeatWrapping;
  const uZ = { value: 0 }, m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: NOISE, uniforms: { uZ }, depthTest: false, depthWrite: false }), quad = new FullScreenQuad(m);
  const draw = (r: THREE.WebGLRenderer): void => quad.render(r);
  for (let z = 0; z < n; z++) { uZ.value = (z + 0.5) / n; into(renderer, to, z, draw, renderer); }
  m.dispose(); memory.add('cloud noise', n * n * n * 2);
  return to.texture;
}

export function cloudsIn({ renderer, scene, camera, sky, lighting, q, shade, cover }: In) {
  const air: Air = { time: { value: 0 }, drift: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunLight: { value: new THREE.Color() }, skyLight: { value: new THREE.Color() }, night: { value: 0 }, cover: { value: 0 } };
  let table: THREE.Texture | null = null;
  const vsky = lighting?.vsky ?? null, still = (): CloudsRun => ({ set() { /* its fields are its row's: src/render/skyLook.ts */ }, stop() { /* `frame` has our sky leave them out */ } });
  const door = new Door<CloudsRun>('clouds', CLOUDS, cloudsOf({ renderer, preset: q.preset, air, noise: () => (table ??= noiseOf(renderer)) }));
  const mine: System<CloudsRun>[] = [
    { id: CLOUDS, name: 'Clay’s clouds', about: 'Worked out in depth, with the sun through them. Drawn on High and Ultra; Low and Medium have a plain sky', props: {}, start: still },
    { id: NO_CLOUDS, name: 'None', about: 'A clear sky', props: {}, start: still },
  ];
  door.add(...mine);

  // ---- as the eye sees them
  const seen = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }), view: View = { to: seen, face: 0, eye: new THREE.Vector3(), rays: new THREE.Matrix3() }, size = new THREE.Vector2();
  // (four readings round each place, three points across in all: what grain() scatters, they gather)
  const uPx = { value: new THREE.Vector4() }, uT = { value: seen.texture }, uRays = { value: new THREE.Matrix3() };
  const lay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, uniforms: { uT, uRays, uPx },
    vertexShader: 'varying vec2 vAt; varying vec3 vWay; uniform mat3 uRays; void main() { vAt = position.xy * 0.5 + 0.5; vWay = uRays * vec3(position.xy, 1.0); gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `${LAY('uniform sampler2D uT; uniform vec4 uPx; varying vec2 vAt;', '(texture2D(uT, vAt + uPx.xy) + texture2D(uT, vAt - uPx.xy) + texture2D(uT, vAt + uPx.zw) + texture2D(uT, vAt - uPx.zw)) * 0.25')}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  // (after everything solid and the sky itself, before the haze at the horizon; in no probe's picture and no click's)
  lay.name = 'skyclouds'; lay.renderOrder = 1e6 + 0.5; lay.visible = false;
  lay.frustumCulled = false; // core: it is the whole picture's far plane, wherever the camera looks
  if (vsky) lay.layers.set(vsky.layer);
  scene.add(lay);

  // ---- as what shines sees them: a box of the sky round it
  let box: THREE.WebGLCubeRenderTarget | null = null, side = 6, asked = '';
  const around = new THREE.ShaderMaterial({ ...OVER, side: THREE.BackSide, depthTest: false, uniforms: { uBox: { value: null as THREE.Texture | null } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
    fragmentShader: `${LAY('uniform samplerCube uBox;', 'textureLod(uBox, vWay, 0.0)')} }` });
  const shell = new THREE.BoxGeometry(2, 2, 2), inEnv = new THREE.Mesh(shell, around), inStreet = new THREE.Scene().add(new THREE.Mesh(shell, around));
  for (const m of [inEnv, inStreet.children[0]]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 1; } // core: the box is round the eye, always in the picture
  sky.envScene.add(inEnv);
  let eyes: THREE.CubeCamera | null = null;
  const boxed = (): THREE.WebGLCubeRenderTarget => {
    if (!box) {
      box = new THREE.WebGLCubeRenderTarget(SIDE, { type: THREE.HalfFloatType, depthBuffer: false }); around.uniforms.uBox.value = box.texture; memory.add('clouds mirrored', SIDE * SIDE * 6 * 8);
      eyes = new THREE.CubeCamera(0.1, 10, box); eyes.coordinateSystem = renderer.coordinateSystem; eyes.updateCoordinateSystem(); eyes.updateMatrixWorld(true);
    }
    return box;
  };
  const showBox = (on: boolean): void => {
    if (!on && !inEnv.visible) return;
    inEnv.visible = inStreet.children[0].visible = on;
    // (the light everything is lit by is made from that sky again)
    sky.set(sky.night); lighting?.street?.invalidate();
  };
  const overStreet = (cam: THREE.Camera): void => renderer.render(inStreet, cam);
  if (lighting?.street) lighting.street.over = (to, face, cam) => { if (inEnv.visible) into(renderer, to, face, overStreet, cam); };

  /** the way through each place of a camera's picture: turn * (x / f + .., y / f + .., -1) */
  const raysOf = (c: THREE.Camera, to: THREE.Matrix3): void => {
    const p = c.projectionMatrix.elements;
    to.set(1 / p[0], 0, p[8] / p[0], 0, 1 / p[5], p[9] / p[5], 0, 0, -1).premultiply(turn.setFromMatrix4(c.matrixWorld));
  };
  const turn = new THREE.Matrix3(), toward = { x: 0, z: 0 }, corner = new THREE.Vector2(), was = new THREE.Vector2();
  const look = plan.part('own clouds', { needs: OUTSIDE, gone: 0.5, turned: 0, every: 3 }), ground = plan.part('cloud shade', { needs: OUTSIDE | SUN, gone: SHADE_SIDE / 32, every: 60 });
  let row = 2, memo = 0;

  function frame(dt: number): void {
    const t = Math.min(dt, 0.1), s = (lighting?.sun ?? sky.sun) as THREE.Light;
    // (the wind carries them whoever's they are, so a change of them does not begin the sky again)
    air.time.value += t; windToward(toward); air.drift.value.x += toward.x * wind.speed * t; air.drift.value.y += toward.z * wind.speed * t;
    // (our own are our sky's: with any others in use, or none, it is drawn without)
    if (vsky && vsky.clouds !== (door.at === CLOUDS)) { vsky.clouds = !vsky.clouds; lighting?.street?.invalidate(); }
    const run = door.running, on = !!run?.draw && q.cloudLayer > 0;
    if (!on) { if (lay.visible || inEnv.visible) { lay.visible = false; side = 6; asked = ''; showBox(false); } shade?.say(0, 0, 0, 0, 0); return; }
    air.sun.value.copy(s.position).normalize(); air.night.value = sky.night ? 1 : 0; air.cover.value = cover();
    // (a white cloud full in the sun gives back the sun's light over pi; in its shade, the sky's own)
    air.sunLight.value.copy(s.color).multiplyScalar((s.intensity * (lighting ? 1 : PLAIN)) / Math.PI); air.skyLight.value.copy(sky.hemi.color).multiplyScalar((sky.lit[1] * 1.6) / Math.PI);
    try {
      if (!mainCull.sealed) { eye(run!); mirror(run!); }
      lie(run!);
    } catch (e) { door.fell(e); } 
  }
  function eye(run: CloudsRun): void {
    renderer.getDrawingBufferSize(size); const w = Math.max(1, Math.round(size.x * q.cloudLayer)), h = Math.max(1, Math.round(size.y * q.cloudLayer));
    if (seen.width !== w || seen.height !== h) { seen.setSize(w, h); uPx.value.set(0.9 / w, 0.4 / h, -0.4 / w, 0.9 / h); memory.add('own clouds', w * h * 8 - memo); memo = w * h * 8; look.forget(); }
    row = lowestSkyRow(camera); lay.visible = row <= 1;
    raysOf(camera, uRays.value);
    if (row > 1 || !look.due(door.version)) return;
    const y = Math.max(0, Math.floor((row * 0.5 + 0.5) * h) - 2);
    seen.scissor.set(0, y, w, h - y); seen.scissorTest = y > 0;
    view.to = seen; view.face = 0; view.eye.copy(camera.position); view.rays.copy(uRays.value); run.draw!(view);
  }
  function mirror(run: CloudsRun): void {
    const a = air.sun.value, now = `${door.version} ${a.x.toFixed(2)} ${a.y.toFixed(2)} ${a.z.toFixed(2)} ${air.night.value} ${air.cover.value.toFixed(1)}`;
    if (now !== asked && side >= 6) { asked = now; side = 0; }
    if (side >= 6) return;
    view.to = boxed(); view.face = side; view.eye.copy(camera.position); raysOf(eyes!.children[side] as THREE.Camera, view.rays); run.draw!(view);
    if (++side === 6) showBox(true);
  }
  function lie(run: CloudsRun): void {
    if (!shade) return;
    // (gone as the sun comes down to the horizon, where a cloud's shade is as long as the country)
    const d = air.sun.value, much = run.shade && !sky.night ? THREE.MathUtils.smoothstep(d.y, 0.06, 0.16) : 0;
    if (much <= 0) { shade.say(0, 0, 0, 0, 0); return; }
    const wx = d.x / d.y, wz = d.z / d.y, px = SHADE_SIDE / shade.map.width;
    if (ground.due(`${door.version} ${d.x.toFixed(3)} ${d.z.toFixed(3)}`)) {
      // (by whole pixels of it, so that what does not move does not swim)
      corner.set(Math.round((camera.position.x - wx * camera.position.y - SHADE_SIDE / 2) / px) * px, Math.round((camera.position.z - wz * camera.position.y - SHADE_SIDE / 2) / px) * px);
      was.copy(air.drift.value); run.shade!(shade.map, corner.x, corner.y, SHADE_SIDE);
    }
    shade.say(corner.x + air.drift.value.x - was.x, corner.y + air.drift.value.y - was.y, wx, wz, much);
  }
  return { door, frame, /** for the checks */ stats: () => ({ at: door.at, seen: lay.visible ? [seen.width, seen.height] : null, row, mirrored: inEnv.visible, shade: shade?.map.width ?? 0 }) };
}
export type Clouds = ReturnType<typeof cloudsIn>;
