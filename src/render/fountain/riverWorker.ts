// The game's river worker: the fountain's build (vendor/river/build.ts, as its own worker.ts runs it) on the game's
// ground, with what lives in the rivers laid out round it (riverLife.ts, in Rust): their rocks before the build (the water
// reacts to them), the plants and fish after it. Its arrays handed over without copying.
import { BUILD_QUALITY, build, soloSlice, type BuildOut } from './vendor/river/build';
import { trashBuffers } from './vendor/river/trash';
import { setHostGround, type HostGround } from './vendor/river/ground';
import type { RiverWorld } from './vendor/river/model';
import { lifeOf, riverLifeReady, type LifeQuality, type RiverLife } from './riverLife';

/** the preset's trash on a dirty river: how much of what its settings ask for (x; 0 none); pixels across from which
 *  a piece is its own shape (a box under it; 0 always its own); how far (pixels) what drifts may move between steps
 *  (0 a step a frame). Quality.riverTrash, riverTrashLod, riverTrashJump */
export interface TrashQuality { amount: number; lod: number; jump: number }

export type LiveBuild = BuildOut & { life?: RiverLife };

self.onmessage = async (e: MessageEvent<{ world: RiverWorld; preset: string; sim: boolean; simOn: boolean; ground?: HostGround; life?: LifeQuality; trash?: TrashQuality; slice?: undefined } | { slice: { build: number; river: string; j: number } }>) => {
  // a reach of a storm drain's trash, asked for as the camera comes near it (vendor/river/build.ts soloSlice: 5 ms or so)
  if (e.data.slice) {
    const s = e.data.slice, trash = soloSlice(s.build, s.river, s.j);
    (self as unknown as Worker).postMessage({ slice: { ...s, trash } }, trash ? trashBuffers(trash) : []);
    return;
  }
  const d = e.data;
  if (d.ground) setHostGround(d.ground);
  const bq = BUILD_QUALITY[d.preset] ?? BUILD_QUALITY.high, ms = d.ground?.minStep ?? 0;
  await riverLifeReady();
  const lives = lifeOf(d.world), world: RiverWorld = { ...d.world, rocks: lives.rocks };
  // (a dirty river's trash: how much of what its settings ask for, by the game's preset: Quality.riverTrash)
  const q = { ...bq, ...(ms > bq.step ? { step: ms, coarse: Math.max(bq.coarse, ms) } : {}), ...(d.trash ? { trash: d.trash.amount } : {}) };
  const out: LiveBuild = build(world, q, d.sim, d.simOn);
  if (d.life && d.life.range > 0) out.life = lives.life(out, d.life);
  lives.free();
  // (the transfers the fountain's own worker makes, and the life's)
  const buf: ArrayBuffer[] = [];
  for (const t of out.tiles) buf.push(t.pos.buffer as ArrayBuffer, t.normal.buffer as ArrayBuffer, t.color.buffer as ArrayBuffer, t.water.buffer as ArrayBuffer, t.waterK.buffer as ArrayBuffer, t.bed0.buffer as ArrayBuffer, t.bed1.buffer as ArrayBuffer, t.bedS.buffer as ArrayBuffer, t.bedUV.buffer as ArrayBuffer, t.index.buffer as ArrayBuffer, ...(t.cut ? [t.cut.buffer as ArrayBuffer] : []), ...(t.shore ? [t.shore.buffer as ArrayBuffer] : []));
  for (const r of out.rivers) { buf.push(r.field.buffer as ArrayBuffer, r.field2.buffer as ArrayBuffer, r.rockFoam.buffer as ArrayBuffer, r.dye.buffer as ArrayBuffer, r.dyeLook.buffer as ArrayBuffer); for (const c of r.chunks) buf.push(c.pos.buffer as ArrayBuffer, c.flow.buffer as ArrayBuffer, c.riv.buffer as ArrayBuffer, c.index.buffer as ArrayBuffer, c.join.buffer as ArrayBuffer, ...(c.bank ? [c.bank.buffer as ArrayBuffer] : []));
    if (r.trash) buf.push(...trashBuffers(r.trash)); /* (a surface-only river's in reaches, each asked for on its own: soloSlice) */
  }
  for (const p of out.plunges) buf.push(p.mesh.pos.buffer as ArrayBuffer, p.mesh.flow.buffer as ArrayBuffer, p.mesh.riv.buffer as ArrayBuffer, p.mesh.join.buffer as ArrayBuffer, p.mesh.index.buffer as ArrayBuffer);
  if (out.grid.cutH) buf.push(out.grid.cutH.buffer as ArrayBuffer);
  buf.push(out.grid.h.buffer as ArrayBuffer, out.grid.water.buffer as ArrayBuffer, out.grid.fx.buffer as ArrayBuffer, out.grid.fz.buffer as ArrayBuffer, out.rocks.buffer as ArrayBuffer, out.rockWater.buffer as ArrayBuffer, out.rockWaterK.buffer as ArrayBuffer, out.boulders.buffer as ArrayBuffer, out.trees.buffer as ArrayBuffer);
  if (out.life) { for (const c of out.life.cells) buf.push(c.inst.buffer as ArrayBuffer); for (const f of out.life.fish) buf.push(f.inst.buffer as ArrayBuffer); }
  (self as unknown as Worker).postMessage(out, buf);
};
