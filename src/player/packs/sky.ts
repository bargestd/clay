// The Sky pack (src/data/packs.ts) over a project's world, in the editor and in the game exported from it: the engine's own weather, and on High
// and Ultra (Quality.light) its lighting: volumetric clouds, shadows in cascades, ambient occlusion, the grade. Nothing of it is made here:
// src/render/lighting, src/sky, src/render/weather.ts, driven as src/main.ts drives them. Fetched only where the pack is on (./index.ts).
//
// Cost: Low and Medium: a few comparisons a frame while it is dry; rain as Quality.rain and rainLook have it. High and Ultra: the lighting
// chain and the clouds by screen pixels (Quality.sky, skyScale, shadowCascades, ao), whatever the project's size.
import * as THREE from 'three';
import { LOW, NIGHT, OUTSIDE, PICTURE, RAIN, SUN, TIME, WET, plan } from '../../core/frame/plan';
import { drawn } from '../../core/scene';
import type { Quality } from '../../core/quality';
import type { Floor } from '../../render/floor';
import type { Lighting } from '../../render/lighting';
import { mainCull } from '../../render/mainCull';
import { wetPatch, type SharedUniforms } from '../../render/materials';
import { rainFrame, setRainWet } from '../../render/rainWet';
import type { Sky } from '../../render/sky';
import { laySky, skyIs } from '../../render/skyLook';
import { viewCull } from '../../render/viewCull';
import { Weather } from '../../render/weather';
import { cloudsIn } from '../../systems/clouds';
import { CloudShade } from '../../systems/clouds/shade';

/** before the lamps are put in and anything is made: the shade clouds lay on the ground is in the sun's own sum */
export const shadeFor = (renderer: THREE.WebGLRenderer, q: Quality): CloudShade | null => (q.cloudLayer > 0 && q.cloudShade > 0 ? new CloudShade(renderer, q.cloudShade) : null);

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; shared: SharedUniforms; q: Quality; floor: Floor; lamps: { bind(on: boolean): void } | null; shade: CloudShade | null; ground(x: number, y: number): number }

/** Below the horizon, past the floor's edge, there is no ground to cover the sky, and the clouds are not worked out there (volumetricSky.ts
 *  lowestSkyRow): the haze's own colour, as the plain sky has it, gathering over the last three degrees above it so that no line shows. One draw at the far plane, of the pixels nothing else took */
function beyond(haze: THREE.Color): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uHaze: { value: haze } }, transparent: false, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vWay; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vWay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: 'uniform vec3 uHaze; varying vec3 vWay; void main() { float a = clamp((0.05 - normalize(vWay).y) / 0.05, 0.0, 1.0); a *= a; if (a <= 0.0) discard; gl_FragColor = vec4(uHaze, a); }',
  }));
  m.name = 'skybeyond'; m.renderOrder = 1e6 + 1;
  m.frustumCulled = false; // core: it is the whole picture's far plane, wherever the camera looks
  return m;
}

export async function skyPack({ renderer, scene, camera, sky, shared, q, floor, lamps, shade, ground }: In) {
  // (before the first material's program is made, as in the city)
  setRainWet(q.rainWet);
  floor.wets((sh) => wetPatch(sh, shared));
  const lighting: Lighting | null = q.light ? await import('../../render/lighting').then((m) => m.createLighting({ renderer, scene, camera, sky, q })) : null;
  if (lighting) {
    lighting.local = lamps; lighting.setGround(ground);
    if (lighting.vsky) { const b = beyond(sky.fog.color); b.layers.set(lighting.vsky.layer); scene.add(b); }
    if (q.rainWet > 1) void import('../../render/poolMirror').then((m) => m.mirrorPools(lighting.post.composer, camera)).catch((e: unknown) => console.error('the puddles\' mirror', e));
  } else renderer.toneMapping = THREE.ACESFilmicToneMapping;
  viewCull.setMargin(q.viewCull);
  await drawn.start(scene, q.seen, renderer).catch((e: unknown) => console.error('the list of everything drawn', e));

  let made: Weather | null = null, step = 0;
  const weather = (): Weather => (made ??= new Weather(scene, shared, q.rain, q.rainLook)), sunWay = new THREE.Vector3();
  const clouds = cloudsIn({ renderer, scene, camera, sky, lighting, q, shade, cover: () => made?.state.cover ?? 0 });
  skyIs(() => ({ sky, lighting, shared, weather }));
  return {
    lighting, weather, clouds,
    /** what a saved world says of its sky, where no editor lays it */
    async lay(settings: Parameters<typeof laySky>[0]): Promise<void> { laySky(settings); await clouds.door.lay(settings.clouds); },
    setSun(az: number, el: number): boolean { lighting?.setSunAngles(az, el); return !!lighting; },
    setNight(on: boolean): void { lighting?.setNight(on); },
    setSize(): void { lighting?.setSize(); },
    /** a frame, after the sky has gone to the camera and before the lamps: what falls, what is wet, how much of the sun comes through */
    frame(dt: number): void {
      step = dt;
      const p = camera.position, high = p.y - ground(p.x, -p.z), now = performance.now(), rain = made?.state.rain ?? 0;
      camera.updateMatrixWorld();
      plan.begin(camera.matrixWorld.elements, camera.projectionMatrix.elements, PICTURE | TIME | OUTSIDE | (sky.night ? NIGHT : SUN) | (rain > 0 ? RAIN : 0) | ((made?.rained ?? 0) > 0 ? WET : 0) | (high < 60 ? LOW : 0));
      viewCull.update(camera, lighting && lighting.sun.castShadow && lighting.sun.intensity > 0 ? sunWay.copy(lighting.sun.position).normalize() : null);
      made?.update(camera, dt, now);
      if (made && q.rainWet > 0) rainFrame(rain, made.rained, now / 1000, p, dt);
      lighting?.update(high);
      if (made && lighting) made.overcastLight(lighting.sun, sky.hemi, sky.night, dt);
      else if (made) { [sky.sun.intensity, sky.hemi.intensity] = sky.lit; made.overcastLight(sky.sun, sky.hemi, sky.night, dt); }
      clouds.frame(dt);
    },
    /** the picture; the lamps are bound round it */
    draw(): void {
      if (lighting) { lighting.render(step); return; }
      lamps?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lamps?.bind(false);
    },
  };
}
export type SkyPack = Awaited<ReturnType<typeof skyPack>>;
