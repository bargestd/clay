// The door for the weather (../door.ts): ours, whose rain, haze, wind and lightning are numbers on its row, or a developer's own, which says each frame what the air is like. What either asks
// for is made by the same hands: src/render/weather.ts has the rain, the wet, the haze and the flashes; what falls that is not rain is ./own.ts's; what lies on the ground is with the
// clouds' shade (../clouds/shade.ts), in every surface's own sum.
//
// Another's is laid over the row's, never into it: with Clay's again, or none, everything is as the row has it, the wind and our clouds' cover too.
//
// Cost: with ours in use, a comparison a frame. Another's: its own frame(), one draw for what falls while any does.
import * as THREE from 'three';
import { windToward, setWind, wind } from '../../core/wind';
import type { Quality } from '../../core/quality';
import type { Lighting } from '../../render/lighting';
import { mainCull } from '../../render/mainCull';
import type { Sky } from '../../render/sky';
import type { Weather, WeatherSays } from '../../render/weather';
import type { AirIn } from '../air';
import type { CloudShade } from '../clouds/shade';
import { Door } from '../door';
import { weatherOf, type WeatherAsk, type WeatherRun, type WeatherSaid } from './own';

export const WEATHER_OURS = 'clay';
export interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; lighting: Lighting | null; q: Quality; shade: CloudShade | null; about: AirIn; weather(): Weather; hour(): number }

const part = (v: unknown, or: number | undefined, most = 1): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : or);
/** a number somebody else has too, while this one is set over it: theirs is kept, also where they change it meanwhile, and put back */
class Over {
  private was: number | null = null; private mine = 0;
  constructor(private readonly get: () => number, private readonly put: (v: number) => void) {}
  set(v: number | undefined): void {
    const now = this.get();
    if (v === undefined) { if (this.was !== null) { if (now === this.mine) this.put(this.was); this.was = null; } return; }
    if (this.was === null || now !== this.mine) this.was = now;
    if (now !== v) this.put(v);
    this.mine = this.get();
  }
}

export function weatherIn({ renderer, scene, camera, sky, lighting, q, shade, about, weather, hour }: In) {
  const door = new Door<WeatherRun>('weather', WEATHER_OURS, weatherOf({ renderer, preset: q.preset, air: about.air, noise: about.noise }))
    .add({ id: WEATHER_OURS, name: 'Clay’s weather', about: 'Rain, haze, wind and lightning, as they are set here', props: {}, start: () => ({ set() { /* its fields are its row's: src/render/skyLook.ts */ }, stop() { /* `frame` lays the row's again */ } }) });
  const ask: WeatherAsk = { time: 0, dt: 0, hour: 0, night: false, x: 0, y: 0, z: 0, props: {} }, says: WeatherSays = {}, dust = new THREE.Color(), lies = new THREE.Color(), way = { x: 0, z: 0 }, size = new THREE.Vector2();
  const shape = (): { coverage: number } | null => lighting?.vsky?.system.state?.cloud.shape ?? null;
  const speed = new Over(() => wind.speed, (v) => setWind({ speed: v })), from = new Over(() => wind.from, (v) => setWind({ from: v })), cover = new Over(() => shape()?.coverage ?? 0, (v) => { const s = shape(); if (s) s.coverage = v; });
  let shown: WeatherRun | null = null, version = -1, dustSaid = '', liesSaid = '', now: WeatherSaid = {};
  const rest = (): void => { weather().says(null); speed.set(undefined); from.set(undefined); cover.set(undefined); shade?.lie(lies, 0); now = {}; };

  /** before the weather's own frame */
  function frame(dt: number): void {
    const run = door.running?.frame ? door.running : null;
    if (run !== shown) { if (shown) rest(); shown = run; version = -1; ask.time = 0; if (run?.falls) scene.add(run.falls.mesh); }
    if (!run) return;
    try {
      if (version !== door.version) { version = door.version; ask.props = door.values(); }
      const p = camera.position; ask.time += dt; ask.dt = dt; ask.hour = hour(); ask.night = sky.night; ask.x = p.x; ask.y = p.y; ask.z = p.z;
      now = run.frame!(ask) ?? {};
      says.rain = part(now.rain, 0); says.dust = part(now.haze, 0); says.cover = part(now.cover, undefined); says.wet = part(now.wet, undefined); says.lightning = now.lightning === true;
      if (typeof now.hazeColor === 'string') { if (now.hazeColor !== dustSaid) dust.set(dustSaid = now.hazeColor); says.dustColour = dust; } else says.dustColour = undefined;
      weather().says(says);
      speed.set(part(now.wind, undefined, 90)); from.set(typeof now.windFrom === 'number' && Number.isFinite(now.windFrom) ? ((now.windFrom % 360) + 360) % 360 : undefined);
      // (our own clouds gather with it; by night their look is the night's)
      if (lighting?.vsky && !sky.night) cover.set(says.cover);
      const c = now.groundColor ?? '#f4f7fb'; if (c !== liesSaid) lies.set(liesSaid = c);
      shade?.lie(lies, part(now.ground, 0)!);
      if (run.falls) { windToward(way); renderer.getDrawingBufferSize(size); run.falls.go(dt, mainCull.sealed ? 0 : part(now.falls, 1)!, way.x * wind.speed, way.z * wind.speed, camera, size.y); }
    } catch (e) { door.fell(e); }
  }
  return { door, frame, /** for the checks */ stats: () => ({ at: door.at, says: shown ? now : null, falling: shown?.falls?.mesh.visible ? shown.falls.most : 0, rain: shown ? says.rain : weather().state.rain, wind: wind.speed }) };
}
export type Weathers = ReturnType<typeof weatherIn>;
