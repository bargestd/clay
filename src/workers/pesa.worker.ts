// The Pesa Link's models made once (wasm/accra-train pesa.rs, desk.rs, saloon.rs), off the page's thread, and handed over; the worker then ends. Asked for
// `saloon`, it makes the saloon alone (a second worker beside the first). With a `pack` (tools/train/bake.mjs) they are read, not made: the same models,
// brought down by the remesher.
import init, { pesa_bogie, pesa_car, pesa_desk, pesa_shell, Pack, SaloonMaker, type Model } from '../wasm/train/accra_train.js';
export interface PesaPart { places: Float32Array; normals: Int8Array; paint: Uint8Array; index: Uint16Array | Uint32Array }
/** what is wanted: `green` and `red` cars, their glass, the bogies under a cab and under the joint, at each level */
export interface PesaModels { car: [PesaPart, PesaPart][][]; bogie: PesaPart[][]; /** the desk near and plain: solid, then ink and glass */ desk: [PesaPart, PesaPart][]; shell: PesaPart[]; ms: number }
/** the saloon: each car's shell near and plain (solid; glass and signs), the two seats at three levels (`paint`: their pictures' places), the light each stands in, and
 *  the maps the sun is stopped by */
export interface SaloonModels { shell: [PesaPart, PesaPart][][]; seats: { places: Float32Array; normals: Int8Array; uvs: Uint16Array; index: Uint16Array }[]; light: Uint8Array[]; tops: Uint8Array; mask: Uint8Array; ms: number }
const part = (m: Model): PesaPart => {
  const places = m.places(), index = m.indices(), o = { places, normals: m.normals(), paint: m.paint(), index: places.length < 196605 ? Uint16Array.from(index) : index };
  m.free();
  return o;
};
const read = async (url: string): Promise<Pack> => { const [r] = await Promise.all([fetch(url), init()]); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return new Pack(new Uint8Array(await r.arrayBuffer())); };
/** the pack's `k`th model */
const from = (P: Pack, k: number): PesaPart => { const places = P.places(k), index = P.indices(k); return { places, normals: P.normals(k), paint: P.paint(k), index: places.length < 196605 ? Uint16Array.from(index) : index }; };
const bufs = (ps: PesaPart[]): ArrayBuffer[] => ps.flatMap((p) => [p.places.buffer, p.normals.buffer, p.paint.buffer, p.index.buffer]) as ArrayBuffer[];
self.onmessage = async (e: MessageEvent<{ levels: number; pack?: string } | { saloon: string; pack?: string }>) => {
  try {
    if ('saloon' in e.data) {
      const [r] = await Promise.all([fetch(e.data.saloon), init()]);
      if (!r.ok) throw new Error(`${e.data.saloon}: HTTP ${r.status}`);
      const file = new Uint8Array(await r.arrayBuffer()), P = e.data.pack ? await read(e.data.pack) : null, t = performance.now(), M = P ? SaloonMaker.seats_only(file) : new SaloonMaker(file);
      const shell = P ? [0, 1].map((red) => [0, 1].map((l) => [from(P, red * 4 + l * 2), from(P, red * 4 + l * 2 + 1)] as [PesaPart, PesaPart])) : [false, true].map((red) => [0, 1].map((l) => M.shell(red, l).map(part) as [PesaPart, PesaPart]));
      const seats = [0, 1, 2, 3, 4, 5].map((k) => ({ places: M.seat_places(k), normals: M.seat_normals(k), uvs: M.seat_uvs(k), index: Uint16Array.from(M.seat_indices(k)) }));
      const out: SaloonModels = { shell, seats, light: P ? [P.plain(0), P.plain(1)] : [M.seat_light(0), M.seat_light(1)], tops: P ? P.plain(2) : M.tops(), mask: P ? P.plain(3) : M.mask(), ms: Math.round(performance.now() - t) };
      self.postMessage(out, { transfer: [...bufs(shell.flat(2)), ...seats.flatMap((s) => [s.places.buffer, s.normals.buffer, s.uvs.buffer, s.index.buffer] as ArrayBuffer[]), ...out.light.map((l) => l.buffer as ArrayBuffer), out.tops.buffer as ArrayBuffer, out.mask.buffer as ArrayBuffer] });
      return;
    }
    await init();
    const P = e.data.pack ? await read(e.data.pack) : null, t = performance.now(), l = [...Array(e.data.levels).keys()], two = (P: Pack, k: number): [PesaPart, PesaPart] => [from(P, k), from(P, k + 1)];
    // (the pack's order: tools/train/bake.mjs JOBS)
    const car = P ? [0, 1].map((r) => l.map((k) => two(P, (r * 4 + k) * 2))) : [false, true].map((red) => l.map((k) => pesa_car(red, k).map(part) as [PesaPart, PesaPart])), bogie = P ? [0, 1].map((j) => l.map((k) => from(P, 16 + j * 4 + k))) : [false, true].map((j) => l.map((k) => part(pesa_bogie(j, k))));
    const desk = P ? [two(P, 24), two(P, 26)] : [0, 1].map((k) => pesa_desk(k).map(part) as [PesaPart, PesaPart]), shell = P ? [from(P, 28), from(P, 29)] : [false, true].map((r) => part(pesa_shell(r)));
    const out: PesaModels = { car, bogie, desk, shell, ms: Math.round(performance.now() - t) };
    self.postMessage(out, { transfer: bufs([...car.flat(2), ...bogie.flat(), ...desk.flat(), ...shell]) });
  } catch (err) { self.postMessage({ error: String(err) }); }
};
