// The street lamps as lights (the light system, 10 Dec 2026): each lamp head of the street furniture (the city's, the
// road chunks' props, and those placed in the editor, src/traffic/placedPoles.ts, which come the same way) is a spot
// light at its lens, shining down and a little out over the road, sodium orange or LED white as its lens is.
//
// A road luminaire throws its light wide, so the road is lit evenly between poles: the cone is full out to 50 degrees
// from straight down and gone by 76, and the light on the ground falls with the cube of the angle's cosine by itself, so
// the pool is brightest under the head and fades out between poles as a real one does.
//
// The lamps' figures and the sums: wasm/accra-lights street.rs. Cost: on a chunk's change only (its lamps' records to the wasm, a few dozen floats a lamp); the frame's cost is the
// local lights' own (src/render/lights/index.ts).
import { broken } from '../../game/broken';
import type { LocalLights } from './index';

const NONE = new Float32Array(0);

/** hands each chunk's lamps to the local lights, and again for every chunk when something is knocked loose */
export class LampFeed {
  private readonly held = new Map<number, Float32Array>();

  constructor(private readonly lights: LocalLights, private readonly kit: boolean) {
    broken.onChange(() => { for (const [k, p] of this.held) this.send(k, p); });
  }

  set(chunkKey: number, props: Float32Array | null): void {
    if (!props || !props.length) {
      if (this.held.delete(chunkKey)) this.lights.set(this.key(chunkKey), null);
      return;
    }
    this.held.set(chunkKey, props);
    this.send(chunkKey, props);
  }

  private key(k: number): string { return `lamp:${k}`; }

  private send(k: number, props: Float32Array): void {
    this.lights.set(this.key(k), (m) => m.street_lamps(props, this.kit, (broken.count ? broken.knocked() : null) ?? NONE));
  }
}
