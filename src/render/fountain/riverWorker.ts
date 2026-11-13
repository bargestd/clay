// The game's river worker: the fountain's build (vendor/river/build.ts, as its own worker.ts runs it) on the game's
// ground, with what lives in the rivers laid out round it (riverLife.ts): their rocks before the build (the water
// reacts to them), the plants and fish after it. Its arrays handed over without copying.
import { BUILD_QUALITY, build, type BuildOut } from './vendor/river/build';
import { setHostGround, type HostGround } from './vendor/river/ground';
import type { RiverWorld } from './vendor/river/model';
import { riverLife, riverRocks, type LifeQuality, type RiverLife } from './riverLife';

export type LiveBuild = BuildOut & { life?: RiverLife };

self.onmessage = (e: MessageEvent<{ world: RiverWorld; preset: string; sim: boolean; simOn: boolean; ground?: HostGround; life?: LifeQuality }>) => {
  const d = e.data;
  if (d.ground) setHostGround(d.ground);
  const bq = BUILD_QUALITY[d.preset] ?? BUILD_QUALITY.high, ms = d.ground?.minStep ?? 0;
  const world: RiverWorld = { ...d.world, rocks: riverRocks(d.world) };
  const out: LiveBuild = build(world, ms > bq.step ? { ...bq, step: ms, coarse: Math.max(bq.coarse, ms) } : bq, d.sim, d.simOn);
  if (d.life && d.life.range > 0) out.life = riverLife(world, out, d.life);
  // (the transfers the fountain's own worker makes, and the life's)
  const buf: ArrayBuffer[] = [];
  for (const t of out.tiles) buf.push(t.pos.buffer as ArrayBuffer, t.normal.buffer as ArrayBuffer, t.color.buffer as ArrayBuffer, t.water.buffer as ArrayBuffer, t.waterK.buffer as ArrayBuffer, t.bed0.buffer as ArrayBuffer, t.bed1.buffer as ArrayBuffer, t.bedS.buffer as ArrayBuffer, t.bedUV.buffer as ArrayBuffer, t.index.buffer as ArrayBuffer, ...(t.cut ? [t.cut.buffer as ArrayBuffer] : []), ...(t.shore ? [t.shore.buffer as ArrayBuffer] : []));
  for (const r of out.rivers) { buf.push(r.field.buffer as ArrayBuffer, r.field2.buffer as ArrayBuffer, r.rockFoam.buffer as ArrayBuffer, r.dye.buffer as ArrayBuffer, r.dyeLook.buffer as ArrayBuffer); for (const c of r.chunks) buf.push(c.pos.buffer as ArrayBuffer, c.flow.buffer as ArrayBuffer, c.riv.buffer as ArrayBuffer, c.index.buffer as ArrayBuffer, c.join.buffer as ArrayBuffer); }
  for (const p of out.plunges) buf.push(p.mesh.pos.buffer as ArrayBuffer, p.mesh.flow.buffer as ArrayBuffer, p.mesh.riv.buffer as ArrayBuffer, p.mesh.join.buffer as ArrayBuffer, p.mesh.index.buffer as ArrayBuffer);
  if (out.grid.cutH) buf.push(out.grid.cutH.buffer as ArrayBuffer);
  buf.push(out.grid.h.buffer as ArrayBuffer, out.grid.water.buffer as ArrayBuffer, out.grid.fx.buffer as ArrayBuffer, out.grid.fz.buffer as ArrayBuffer, out.rocks.buffer as ArrayBuffer, out.rockWater.buffer as ArrayBuffer, out.rockWaterK.buffer as ArrayBuffer, out.boulders.buffer as ArrayBuffer, out.trees.buffer as ArrayBuffer);
  if (out.life) { for (const c of out.life.cells) buf.push(c.inst.buffer as ArrayBuffer); for (const f of out.life.fish) buf.push(f.inst.buffer as ArrayBuffer); }
  (self as unknown as Worker).postMessage(out, buf);
};
