// The modelled railway track's CPU side (src/rail/trackPick.ts), off the main thread: the file read and laid out once,
// the pieces round the camera picked when it has moved, each row's heights taken from the ground as the terrain draws
// it (its own TerrainSampler and the road chunks' ground laid flat, as the page's), and taken again where a road chunk's
// ground changes under a row already sent. The page (src/rail/track.ts) only hands the bytes to WebGL.
import { Crossings, withMade, type CrossingFile, type RailMade } from '../rail/crossings';
import { initGround } from '../gen/groundKernel';
import { RoadBed, TerrainSampler } from '../gen/terrainSampler';
import { BATCHES, CAP, TrackPick, type TrackFile, type TrackIn, type TrackOut } from '../rail/trackPick';

const scope = self as unknown as { postMessage(m: TrackOut, t?: Transferable[]): void; onmessage: ((e: MessageEvent<TrackIn>) => void) | null };

let pick: TrackPick | null = null;
let terrain: TerrainSampler | null = null;
let near = 0, mid = 0, far = 0, stones = 0;
/** the arrays to write the next pick into (the page sends each pick's back with the camera after) */
const spare: Float32Array[] = [];
/** beds that came before the file was in */
const early: { ci: number; cj: number; tile: Float32Array | null }[] = [];
let detail: readonly number[] = [0, 0, 0, 0];
/** a road chunk's side (m): src/gen/terrainSampler.ts BED_N x MESH_STEP */
const CHUNK = 500;

/** the city's own track and crossings, which the editor's railway is added to */
let city: TrackFile | null = null, cityX: CrossingFile | null = null;
function lay(made: RailMade | null): void {
  const f = withMade(cityX, made), x = f && new Crossings(f), was = pick;
  // (a new crossing on the city's track is left to its table's panel, as the pipeline's: the track's own gaps, `x`, by where each is on its line)
  pick = new TrackPick(made?.lines.length ? { ...city!, lines: [...city!.lines, ...made.lines] } : city!, terrain!.k, x?.w); was?.free();
}
const take = (): Float32Array => spare.pop() ?? new Float32Array(CAP * 4);

function bed(ci: number, cj: number, tile: Float32Array | null): void {
  terrain!.bed!.set(ci, cj, tile);
  if (!pick) return;
  // (rows already sent over this chunk: taken again, the mesh corners' triangles round its edge included)
  const x0 = detail[0] + ci * CHUNK, y0 = detail[1] + cj * CHUNK, { rows, data, feet } = pick.again(x0, y0, x0 + CHUNK, y0 + CHUNK, 8, stones > 0);
  if (data) scope.postMessage({ type: 'rows', rows, data, feet }, feet ? [data.buffer, feet.buffer] : [data.buffer]);
}

scope.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      await initGround();
      terrain = new TerrainSampler(m.terrain, true);
      terrain.bed = new RoadBed(m.terrain.detail.bounds);
      detail = m.terrain.detail.bounds;
      near = m.near; mid = m.mid; far = m.far; stones = m.stones ?? 0;
      let f = m.file;
      if (!f) {
        const res = await fetch(m.url);
        if (!res.ok) throw new Error(`track: ${m.url} ${res.status}`);
        f = (await res.json()) as TrackFile;
      }
      // (down to the road at the sunk level crossings: src/rail/crossings.ts)
      city = f; cityX = m.crossings ? await Crossings.file(m.crossings) : null; lay(m.made ?? null);
      for (const b of early.splice(0)) terrain.bed.set(b.ci, b.cj, b.tile);
      scope.postMessage({ type: 'ready', rows: pick!.rows });
    } else if (m.type === 'made') {
      if (!terrain || !city) return;
      lay(m.made); scope.postMessage({ type: 'ready', rows: pick!.rows });
    } else if (m.type === 'file') {
      if (!terrain) return;
      const x = m.crossings?.crossings.length ? new Crossings(m.crossings) : null, was = pick;
      pick = new TrackPick(m.file, terrain.k, x?.w); was?.free();
      scope.postMessage({ type: 'ready', rows: pick.rows });
    } else if (m.type === 'bed') {
      if (!terrain || !pick) early.push(m);
      else bed(m.ci, m.cj, m.tile);
    } else if (m.type === 'cam') {
      for (const b of m.back) if (b.length === CAP * 4) spare.push(b);
      if (!pick) return;
      // (positions from a point the camera keeps near, so the floats stay small)
      const ox = Math.round(m.x / 256) * 256, oy = Math.round(m.y / 256) * 256;
      const bufs: Float32Array[] = [];
      for (let i = 0; i < BATCHES * 3; i++) bufs.push(take());
      const { counts, rows, data, feet } = pick.pick(m, ox, oy, near, mid, far, stones, bufs);
      const tr: Transferable[] = bufs.map((b) => b.buffer);
      if (feet) tr.push(feet.buffer);
      if (data) tr.push(data.buffer);
      scope.postMessage({ type: 'pick', ox, oy, counts, bufs, rows, data, feet }, tr);
    }
  } catch (err) {
    scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
