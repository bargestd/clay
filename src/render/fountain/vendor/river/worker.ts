// The river world's builder, off the main thread: a world in, everything it draws out (build.ts), its arrays handed
// over without copying.
import { BUILD_QUALITY, build, soloSlice, type BuildOut } from './build';
import { trashBuffers } from './trash'; // ACCRA
import type { RiverWorld } from './model';
import { setHostGround, type HostGround } from './ground';

self.onmessage = (e: MessageEvent<{ world: RiverWorld; preset: string; sim: boolean; simOn: boolean; ground?: HostGround; slice?: undefined } | { slice: { build: number; river: string; j: number } }>) => {
  // ACCRA: a reach of a surface-only river's trash, asked for as the camera comes near it (build.ts soloSlice)
  if (e.data.slice) {
    const s = e.data.slice, trash = soloSlice(s.build, s.river, s.j);
    (self as unknown as Worker).postMessage({ slice: { ...s, trash } }, trash ? trashBuffers(trash) : []);
    return;
  }
  // ACCRA: the game's ground round the rivers, when it sends one
  if (e.data.ground) setHostGround(e.data.ground);
  // ACCRA: a long river's ground grid coarsened to keep its size (the ground's minStep)
  const bq = BUILD_QUALITY[e.data.preset] ?? BUILD_QUALITY.high, ms = e.data.ground?.minStep ?? 0;
  const out: BuildOut = build(e.data.world, ms > bq.step ? { ...bq, step: ms, coarse: Math.max(bq.coarse, ms) } : bq, e.data.sim, e.data.simOn);
  const buf: ArrayBuffer[] = [];
  for (const t of out.tiles) buf.push(t.pos.buffer as ArrayBuffer, t.normal.buffer as ArrayBuffer, t.color.buffer as ArrayBuffer, t.water.buffer as ArrayBuffer, t.waterK.buffer as ArrayBuffer, t.bed0.buffer as ArrayBuffer, t.bed1.buffer as ArrayBuffer, t.bedS.buffer as ArrayBuffer, t.bedUV.buffer as ArrayBuffer, t.index.buffer as ArrayBuffer, ...(t.cut ? [t.cut.buffer as ArrayBuffer] : []), ...(t.shore ? [t.shore.buffer as ArrayBuffer] : []));
  for (const r of out.rivers) {
    buf.push(r.field.buffer as ArrayBuffer, r.field2.buffer as ArrayBuffer, r.rockFoam.buffer as ArrayBuffer, r.dye.buffer as ArrayBuffer, r.dyeLook.buffer as ArrayBuffer);
    for (const c of r.chunks) buf.push(c.pos.buffer as ArrayBuffer, c.flow.buffer as ArrayBuffer, c.riv.buffer as ArrayBuffer, c.index.buffer as ArrayBuffer, c.join.buffer as ArrayBuffer, ...(c.bank ? [c.bank.buffer as ArrayBuffer] : [])); // ACCRA: (a drain's sides)
    if (r.trash) buf.push(...trashBuffers(r.trash)); /* ACCRA: (a surface-only river's in reaches, each asked for on its own: soloSlice) */
  }
  for (const p of out.plunges) buf.push(p.mesh.pos.buffer as ArrayBuffer, p.mesh.flow.buffer as ArrayBuffer, p.mesh.riv.buffer as ArrayBuffer, p.mesh.join.buffer as ArrayBuffer, p.mesh.index.buffer as ArrayBuffer);
  if (out.grid.cutH) buf.push(out.grid.cutH.buffer as ArrayBuffer);
  buf.push(out.grid.h.buffer as ArrayBuffer, out.grid.water.buffer as ArrayBuffer, out.grid.fx.buffer as ArrayBuffer, out.grid.fz.buffer as ArrayBuffer, out.rocks.buffer as ArrayBuffer, out.rockWater.buffer as ArrayBuffer, out.rockWaterK.buffer as ArrayBuffer, out.boulders.buffer as ArrayBuffer, out.trees.buffer as ArrayBuffer);
  (self as unknown as Worker).postMessage(out, buf);
};
