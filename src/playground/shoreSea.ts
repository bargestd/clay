// The sea on the shore's page (src/playground/shore.tsx, dev only): a wash of our own along the beach's waterline, back and
// forth (wasm/accra-shore wash.rs StandIn), for the sand alone.
import type { EffectComposer } from 'postprocessing';
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { DATA_ROOT, type Manifest } from '../data/manifest';
import { shoreNow } from '../shore/clock';
import type { AssetPlace, WorldEditsData } from '../data/worldEdits';
import { Frame } from '../geo/frame';
import type { CoastGrid, TerrainData, TerrainSampler } from '../gen/terrainSampler';
import type { Flags } from '../render/flags/flags';
import type { GpuSea } from '../render/gpuocean';
import type { SharedUniforms } from '../render/materials';
import type { PlacedAssets } from '../render/placedAssets';
import { setPlaceInit } from '../render/placeWorker';
import type { Floods } from '../render/shore/boats';
import type { SplashLight, Splashes } from '../render/shore/splash';
import type { Sky } from '../render/sky';
import type { TerrainRenderer } from '../render/terrain';
import type { BoatRuns } from '../render/water/boatRuns';
import type { Floats } from '../render/water/floats';
import { hullUniforms } from '../render/water/hullGlsl';
import { placePlainSea, plainSea, plainSeaWeather } from '../render/water/plainSea';
import type { PlainSurf } from '../render/water/plainSurf';
import { PlainUnder } from '../render/water/plainUnder';
import { PlainFresh } from '../render/water/plainFresh';
import { onSeaExtent, setSeaRing } from '../render/water/seaExtent';
import { seaShow } from '../render/water/seaParts';
import { Shore } from '../sea/live';
import type { HullHoleRec } from '../shore/boats';
import type { SPt } from '../shore/settings';
import type { TerrainMaps } from '../workers/protocol';
import init, { StandIn } from '../wasm/shore/accra_shore.js';
import { LakeLevel, type LakeWater } from '../render/gpuocean/lakeThings';

/** m inland of the waterline at local (x, y), by the coast's field; NaN off it */
export function inland(c: CoastGrid, x: number, y: number): number {
  const u = (x - c.bounds[0]) / c.res - 0.5, v = (c.bounds[3] - y) / c.res - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
  const at = (a: number, b: number) => { const l = c.rows[b * 4], r = c.rows[b * 4 + 1]; return a < l || a >= r ? NaN : c.data[c.rows[b * 4 + 2] + (a - l) * 4]; };
  return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
}
export async function standIn(coast: CoastGrid, o: SPt, along: SPt, up: SPt) {
  const { memory } = await init(), cols = new Float32Array(160 * 4);
  for (let k = 0; k < 160; k++) {
    // (from the middle of the beach's view, a metre apart, each let down to where the field is nought)
    let x = o[0] + (k - 80) * along[0], y = o[1] + (k - 80) * along[1];
    for (let n = 0; n < 12; n++) { const d = inland(coast, x, y); if (!(Math.abs(d) < 60)) break; x -= up[0] * d * 0.9; y -= up[1] * d * 0.9; }
    cols.set([x, -y, up[0], -up[1]], k * 4);
  }
  const s = new StandIn(cols);
  let view = new Float32Array(0);
  return {
    time: 0,
    step(dt: number) { this.time += dt; s.step(this.time); },
    block() { if (view.buffer !== memory.buffer) view = new Float32Array(memory.buffer, s.block(), s.len()); return view; },
  };
}

// ---- the game's own sea (?wash=2), as the sea's page builds it (src/playground/surf.ts): gpuocean on High and Ultra, the plain
// sheet with its waves on Low and Medium, over the beds and the waves of the first set drawn there; none of what floats or lives
// in it. Laid before the ground is drawn (`lay`), then made (`sea`)
export interface RealSea {
  /** the sea block of the last frame (src/sea/live.ts), and the sea that reads the ripples, if there is one */
  block(on: boolean): Float32Array | null; level(x: number, z: number): number; water(): GpuSea['ocean'] | null; sea: GpuSea | null; low: PlainSurf | null; shore: Shore;
  /** a frame, before the passes, `dt` s on (0: held); `clear` how much of the sun comes through the cloud; `tide` over the mean sea is the hour's */
  frame(dt: number, sun: THREE.Vector3, rain: number, clear?: number): void;
  hour: number;
  /** canoes there, with whatever is wrong with them (src/shore/boats.ts) */
  boats(places: AssetPlace[], holes: HullHoleRec[]): Promise<void>;
  floods: Floods | null; assets: PlacedAssets | null; flags: Flags | null;
  /** the boats under way (src/render/water/boatRuns.ts), made the first time they are asked for; null where Quality.wakes is 0 */
  runs(): Promise<BoatRuns | null>;
  /** those drawn off this beach (surfFirst.json: two canoes, two jet skis), going or not */
  fleet(on: boolean): Promise<void>;
  under: BoatRuns | null;
  /** Low's and Medium's view from under the water, the sea's and the lagoon's (Quality.plainUnder, as main.ts has it), round the main view alone;
   *  null with gpuocean */
  dip: { before(t: number, sun: number): void; after(): void } | null;
  /** how high the waves stand off this beach, m; asked for, they are that high from now on */
  waves(high?: number): number;
}
export async function laySea(g: TerrainSampler, data: TerrainData, maps: TerrainMaps, q: Quality): Promise<Shore> {
  void setSeaRing(null, data, false);
  const world: WorldEditsData = { v: 1, settings: {}, blocks: {}, landmarks: {} };
  Object.assign(world, structuredClone((await import('./surfFirst.json')).default));
  return Shore.lay(g, data, maps, world, q.ocean === 0);
}
export async function realSea(shore: Shore, o: { data: TerrainData; ground: TerrainSampler; terrain: TerrainRenderer; scene: THREE.Scene; shared: SharedUniforms; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; composer: EffectComposer; sky: Sky; q: Quality; manifest: Manifest; classes: { classes: Uint8Array; w: number; h: number }; splashes: () => Splashes | null }): Promise<RealSea> {
  const { data, ground, terrain, scene, shared, camera, renderer, composer, sky, q } = o;
  onSeaExtent((x) => terrain.setSeaNodes(x.nodes));
  const sea = q.ocean < 2 ? null : await (await import('../render/gpuocean')).createGpuSea({ data, ground: () => ground.k, camera, composer, ao: null, fog: sky.fog, haze: shared.uHaze, quality: q.preset, scale: q.oceanScale, samples: 1,
    refraction: q.preset === 'ultra' ? 0.75 : 0.5, dive: q.underwater, envSteps: q.waterEnv, envOn: q.waterEnvOn, godSteps: q.godRays, surf: q.surf, lod: q.seaLod, plain: q.seaPlain, apart: q.seaWorker > 0, hulls: q.hulls, ripples: q.shoreWater > 0, wakes: q.wakes, shadow: null });
  await shore.stand(terrain, scene, shared, q.surf, !sea);
  const low = shore.low, hullU = q.hulls > 0 ? hullUniforms() : null, plane = plainSea(shared, terrain.u.uCurv, 11, low, hullU);
  plane.visible = !sea;
  scene.add(plane);
  terrain.setWaterOwned(sea !== null);
  const frame0 = new Frame(o.manifest.frame), detail = data.detail.bounds;
  setPlaceInit(() => ({ terrain: data, classes: { data: o.classes.classes, w: o.classes.w, h: o.classes.h, x0: detail[0], y1: detail[3] }, frame: { detail: frame0.detail, chunk: frame0.chunk, chunksX: frame0.chunksX, chunksY: frame0.chunksY }, dataRoot: DATA_ROOT }));
  let runRow: Float64Array | null = null, going = false, clock = shoreNow() * 1000, lagoon = false;
  shore.start(() => sea, () => Promise.resolve(), (row) => { runRow = row; if (going) void me.under?.set(row); });
  const lakeLevel = new LakeLevel(), lakeTex = (): THREE.Texture | null => sea?.inland?.ocean.texture ?? null;
  let assets: PlacedAssets | null = null, floats: Floats | null = null;
  const size = new THREE.Vector2(), sd = new THREE.Vector3(), top = { top: new THREE.Color(), horizon: new THREE.Color(), glow: 0.18 };
  // what floats, made once, the first time anything is put on the water
  let making: Promise<void> | null = null;
  const afloat = () => (making ??= (async () => {
    const [a, f, b, w, g] = await Promise.all([import('../render/placedAssets'), import('../render/water/floats'), import('../render/shore/boats'), import('../render/shore/washRibbon'), import('../render/flags/flags')]);
    a.registerAssetFiles([]);
    assets = me.assets = new a.PlacedAssets(scene, renderer, camera, ground, shared, q.placedAssets, false, q.kitTex, q.floodBodies > 0, q.assetLods);
    assets.waved = q.surf > 1;
    assets.pictures = q.fishPictures;
    floats = new f.Floats(q.buoyHz, q.hulls, hullU);
    if (q.flags > 0) {
      const flags = (me.flags = new g.Flags(scene, shared, q.flags, q.flagTex));
      assets.flagsOn = true;
      assets.onFlags = (l) => flags.setGroup('canoes', l);
      assets.flagsTo = flags;
      assets.onBuoy = () => flags.buoyChanged();
    }
    if (q.floodBodies > 0) me.floods = new b.Floods({ scene, assets, shared, most: q.floodBodies, floats: () => floats, splashes: o.splashes, tide: () => terrain.u.uTide.value, flags: me.flags, foam: w.foamPicture() });
  })());
  // (and the lagoon's own sheet there, src/render/water/inlandSurface.ts, laid with it the first time the eye is up; without it a swimmer hung dry over
  // its painted bed, 25 Dec 2026)
  let pond: THREE.Mesh | null = null, inLake = false;
  const layPond = async (): Promise<void> => {
    pond = await (await import('../render/water/inlandSurface')).inlandSurface(DATA_ROOT, { v: 1, settings: {}, blocks: {}, landmarks: {} }, terrain.u.uWater.value);
    if (pond) scene.add(pond);
  };
  const dive = sea || q.plainUnder <= 0 ? null : new PlainUnder(scene, sky.fog, shared.uHaze, q.plainUnder), fresh = dive ? new PlainFresh() : null;
  const me: RealSea = {
    sea, low, shore, hour: 9.5, floods: null, assets: null, flags: null, under: null, dip: null,
    async boats(places, holes) {
      await afloat();
      await me.floods?.set(places, holes);
      await assets!.set(places);
    },
    async runs() {
      if (q.wakes === 0) return null;
      await afloat();
      if (me.under) return me.under;
      const { BoatRuns } = await import('../render/water/boatRuns');
      const runs = (me.under = floats!.runs = new BoatRuns(assets!, q.wakes, q.hulls > 0, (x, y) => ground.heightAt(x, y), q.wakeSpray,
        { renderer, scene, view: camera, composer: q.preset === 'low' ? null : composer, light: () => sky as unknown as SplashLight, fog: () => sky.fog.color }));
      if (low) {
        const { WakeRibbons } = await import('../render/water/wakeRibbon');
        const w = new WakeRibbons(q.wakes, low.uniforms.uFoamTile.value as THREE.Texture, { uHaze: shared.uHaze, uCurv: terrain.u.uCurv }, 0x20);
        w.object.layers = plane.layers;
        scene.add(w.object);
        runs.ribbons = w;
      }
      return runs;
    },
    async fleet(on) { going = on; const r = on || me.under ? await me.runs() : null; await r?.set(on && runRow ? runRow : new Float64Array([0])); },
    waves(high) {
      const { things, styles } = shore.shape.now, set = (r: (typeof things.surf)[number]) => styles.find((k) => k.id === r.style)?.set ?? r.set, l = things.surf;
      if (high === undefined) return l.length ? set(l[0]).height : 0;
      // (each stretch its own numbers from now on: its style's, the ordinary waves and the sets as high as asked for)
      shore.shape.change({ things: { ...things, surf: l.map(({ style: _, ...r }, k) => { const s = set(l[k]); return { ...r, set: { ...s, height: high, sets: (high * s.sets) / Math.max(s.height, 0.01) } }; }) } });
      return high;
    },
    block: (on) => shore.block(sea, on, camera.position.x, camera.position.z),
    level: (x, z) => shore.level(sea, x, z),
    water: () => sea?.ocean ?? null,
    frame(dt, sun, rain, clear = 1) {
      const p = camera.position;
      shore.tide(dt, me.hour, sea, p.x, p.z);
      // (one clock, the sea's own, for all that floats: her drawing by uGrass.x, the water kept out of her, the water in her and her flags,
      // as the game has it. With the shore's for some of them she rocked out of step with her own cut, and a strip of sea lay in her: 24 Dec 2026)
      const now = (clock += dt * 1000), t = now / 1000;
      if (assets) {
        shared.uGrass.value.x = t;
        assets.update(p);
        me.flags?.update(p, 215, 4.5, t);
        me.floods?.frame(dt, t, p);
        floats?.frame(now, dt <= 0, assets, sea, p, sea ? 0 : low?.level, dt);
      }
      terrain.setSeaCull(p.y > 1 && (!sea || sea.ocean.visible) ? sea?.bedCull ?? (low ? -6 : -1) : -Infinity);
      sd.copy(sun).normalize();
      if (!sea && !lagoon && (p.y > 14 || (data.coast ? inland(data.coast, p.x, -p.z) : 0) > 55)) { lagoon = true; void layPond().catch((e: unknown) => console.warn('the lagoon', e)); }
      if (!sea) { placePlainSea(plane, p.x, p.z); plainSeaWeather(plane, clear, rain); if (low) { low.update(plane, dt, p.x, p.z, 4.5, -0.45, -0.9); shore.frame(null); } return; }
      renderer.getDrawingBufferSize(size);
      const u = (sky.mesh.material as THREE.ShaderMaterial).uniforms, day = Math.min(1, Math.max(0, (sd.y + 0.07) / 0.21));
      top.top = u.uTop.value as THREE.Color; top.horizon = u.uHorizon.value as THREE.Color;
      sea.ocean.gain = sea.pass.gain = sea.gain * (sea.nightGain + (1 - sea.nightGain) * day * day * (3 - 2 * day));
      sea.ocean.env = sea.env;
      sea.weather(clear, rain);
      shore.frame(sea);
      if (sea.on) sea.ocean.render(dt, camera, sd, top, size.x, size.y);
      // (the lagoon behind the beach: laid the first time the eye is up, or far enough back to see it; a bare dark bed until 24 Dec 2026)
      if (!lagoon && (p.y > 14 || (data.coast ? inland(data.coast, p.x, -p.z) : 0) > 55)) { lagoon = true; void sea.addInland({ ...o.classes, data, levels: [], waters: `${DATA_ROOT}water.json` }).catch((e: unknown) => console.error('the lagoon', e)); }
      const inl = sea.inland;
      let lake = false, underLake = false;
      if (inl) {
        inl.ocean.gain = sea.ocean.gain; inl.ocean.env = false;
        inl.ocean.render(dt, camera, sd, top, size.x, size.y);
        inl.looks.update(dt);
        // (the eye in it: its frame and murk are laid as the sea's are, from its own level: main.ts `underInland`)
        underLake = inl.ocean.visible && inl.ocean.camDepth > -0.2;
        terrain.setWater(inl.ocean.visible && !underLake ? inl.ocean.texture : null, size.x, size.y, inl.ocean.gain, camera);
        const y = q.lakeThings > 0 && inl.ocean.visible && !underLake ? lakeLevel.at(inl.scene, p, camera.matrixWorld) : NaN;
        lake = y === y;
        sea.pass.lake(lake ? lakeTex : null, inl.ocean.gain, inl.ocean.params as unknown as LakeWater, y);
      }
      sea.pass.enabled = lake || underLake || (sea.on && (sea.ocean.visible || sea.ocean.camDepth > -0.2));
      sea.pass.bare = false;
      const sunK = Math.max(0.1, Math.min(1, sd.y * 2.5)), op = sea.ocean.params as unknown as { uwCaustics: number };
      terrain.u.uCaust.value.set(sea.ocean.camDepth > 0 && q.surf < 2 ? op.uwCaustics * sunK : 0, t % 1000);
      sea.pass.look = sea.ocean.lookIn;
      sea.pass.under(sea.ocean.camDepth, sea.ocean.params as unknown as Parameters<typeof sea.pass.under>[1], sunK, sea.ocean, seaShow);
      sea.pass.env(sea.ocean.envDrawn);
      sea.shallows();
      sea.pass.seaOn = sea.on && sea.ocean.visible;
      if (inl && underLake) {
        sea.pass.source(inl.ocean.texture, inl.scene.levelAt(p.x, p.z));
        sea.pass.under(inl.ocean.camDepth, inl.ocean.params as unknown as Parameters<typeof sea.pass.under>[1], sunK, inl.ocean);
        sea.pass.env(false); sea.shallows(false); sea.pass.seaOn = true;
      } else sea.pass.source(null);
    },
  };
  if (dive && fresh) me.dip = {
    before(t, sun) {
      const p = camera.position, lake = fresh.frame(p, ground.heightAt(p.x, -p.z), t * 1000);
      inLake = p.y < lake;
      dive.begin(p, inLake ? lake : shore.level(null, p.x, p.z), t, sun, inLake);
      dive.bed(terrain, inLake);
      if (pond) pond.visible = !inLake;      // (it lies where the surface from below does)
    },
    after() { dive.end(); if (pond) pond.visible = true; },
  };
  return me;
}
