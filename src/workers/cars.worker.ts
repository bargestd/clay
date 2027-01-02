// The street's vehicles' models made ready once at load: their packed files fetched here and every level the preset draws taken
// apart by wasm/accra-cars (src/npc/carLevels.ts), the arrays moved to the page (src/npc/assets.ts loadVehicles starts this
// worker and ends it when they are back). The kernel is fetched and compiled while the page still reads the models' list.
import init, { Level, wear_tile } from '../wasm/cars/accra_cars.js';
import { buffersOf, carArrays, type CarArrays, type CarsAnswer, type CarsAsk } from '../npc/carLevels';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
const wasm = init();
wasm.catch(() => {});   // (told when it is asked for something)
scope.onmessage = async (e: MessageEvent<CarsAsk>) => {
  try {
    const { files, asks } = e.data, c = { mem: (await wasm).memory, k: new Level() }, sizes: number[] = [], made: CarArrays[] = [];
    // (each file's levels as it comes, and its bytes let go)
    await Promise.all(files.map(async (url, f) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      const buf = await r.arrayBuffer();
      sizes[f] = buf.byteLength;
      asks.forEach((a, i) => { if (a.file === f) made[i] = carArrays(c, buf, a.parts, a.size, a.how); });
    }));
    const wear = e.data.wear ? wear_tile(e.data.wear) : undefined;
    scope.postMessage({ sizes, made, wear } satisfies CarsAnswer, [...made.flatMap(buffersOf), ...(wear ? [wear.buffer as ArrayBuffer] : [])]);
  } catch (err) { scope.postMessage({ error: err instanceof Error ? err.message : String(err) }); }
};
