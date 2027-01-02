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
import { dayTime } from '../../render/dayTime';
import { airIn } from '../../systems/air';
import { cloudsIn } from '../../systems/clouds';
import { CloudShade } from '../../systems/clouds/shade';
import { skyIn } from '../../systems/sky';
import { weatherIn } from '../../systems/weather';

/** before the lamps are put in and anything is made: the shade clouds lay on the ground is in the sun's own sum */
export const shadeFor = (renderer: THREE.WebGLRenderer, q: Quality): CloudShade | null => (q.cloudLayer > 0 && q.cloudShade > 0 ? new CloudShade(renderer, q.cloudShade) : null);

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; shared: SharedUniforms; q: Quality; floor: Floor; lamps: { bind(on: boolean): void } | null; shade: CloudShade | null; ground(x: number, y: number): number }

export async function skyPack({ renderer, scene, camera, sky, shared, q, floor, lamps, shade, ground }: In) {
  // (before the first material's program is made, as in the city)
  setRainWet(q.rainWet);
  floor.wets((sh) => wetPatch(sh, shared));
  const lighting: Lighting | null = q.light ? await import('../../render/lighting').then((m) => m.createLighting({ renderer, scene, camera, sky, q })) : null;
  if (lighting) {
    lighting.local = lamps; lighting.setGround(ground);
    if (q.rainWet > 1) void import('../../render/poolMirror').then((m) => m.mirrorPools(lighting.post.composer, camera)).catch((e: unknown) => console.error('the puddles\' mirror', e));
  } else renderer.toneMapping = THREE.ACESFilmicToneMapping;
  viewCull.setMargin(q.viewCull);
  await drawn.start(scene, q.seen, renderer).catch((e: unknown) => console.error('the list of everything drawn', e));

  let made: Weather | null = null, step = 0;
  const weather = (): Weather => (made ??= new Weather(scene, shared, q.rain, q.rainLook)), sunWay = new THREE.Vector3();
  const about = airIn({ renderer, sky, lighting, cover: () => made?.now.cover ?? 0 }), on = { renderer, scene, camera, sky, lighting, q, about };
  const skies = skyIn(on), clouds = cloudsIn({ ...on, shade }), weathers = weatherIn({ ...on, shade, weather, hour: () => (sky.night ? 20.5 : dayTime() * 24) });
  skyIs(() => ({ sky, lighting, shared, weather }));
  return {
    lighting, weather, skies, clouds, weathers,
    /** the systems a project can have its own of, by the row that says which */
    doors: { sky: skies.door, clouds: clouds.door, weather: weathers.door },
    /** how hard it rains now, whoever's weather it is */
    rain: (): number => made?.now.rain ?? 0,
    /** what a saved world says of its sky, where no editor lays it */
    async lay(settings: Parameters<typeof laySky>[0]): Promise<void> { laySky(settings); await Promise.all([skies.door.lay(settings.sky), clouds.door.lay(settings.clouds), weathers.door.lay(settings.weather)]); },
    setSun(az: number, el: number): boolean { lighting?.setSunAngles(az, el); return !!lighting; },
    setNight(on: boolean): void { lighting?.setNight(on); },
    setSize(): void { lighting?.setSize(); },
    /** a frame, after the sky has gone to the camera and before the lamps: what falls, what is wet, how much of the sun comes through */
    frame(dt: number): void {
      step = dt;
      weathers.frame(dt);
      const p = camera.position, high = p.y - ground(p.x, -p.z), now = performance.now(), rain = made?.now.rain ?? 0;
      camera.updateMatrixWorld();
      plan.begin(camera.matrixWorld.elements, camera.projectionMatrix.elements, PICTURE | TIME | OUTSIDE | (sky.night ? NIGHT : SUN) | (rain > 0 ? RAIN : 0) | ((made?.rained ?? 0) > 0 ? WET : 0) | (high < 60 ? LOW : 0));
      viewCull.update(camera, lighting && lighting.sun.castShadow && lighting.sun.intensity > 0 ? sunWay.copy(lighting.sun.position).normalize() : null);
      made?.update(camera, dt, now);
      if (made && q.rainWet > 0) rainFrame(rain, made.rained, now / 1000, p, dt);
      lighting?.update(high);
      if (made && lighting) made.overcastLight(lighting.sun, sky.hemi, sky.night, dt);
      else if (made) { [sky.sun.intensity, sky.hemi.intensity] = sky.lit; made.overcastLight(sky.sun, sky.hemi, sky.night, dt); }
      about.frame(dt); skies.frame(); clouds.frame();
    },
    /** the picture; the lamps are bound round it */
    draw(): void {
      if (lighting) { lighting.render(step); return; }
      lamps?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lamps?.bind(false);
    },
  };
}
export type SkyPack = Awaited<ReturnType<typeof skyPack>>;
