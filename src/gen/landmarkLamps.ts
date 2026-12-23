// A hand-built model's lamps (public/data/v1/landmarks/<id>.lights.json, written by pipeline/accra_pipeline/beach.py
// write_lamps for the beach bars): the real lights by the camera are made of them (src/render/lights/bars.ts), and the
// light they give the model itself is worked into it as it is loaded (wasm/accra-gen lamplight.rs), for where no real
// light reaches: past Quality.lightsRadius, and everywhere on Low.

/** where it is (east, north, metres up), its reach (m), candela, its radius (m); a flood has the way it faces (a compass
 *  heading; null: it is no flood), the degrees it looks down and its colour (K; 0 a warm bulb's) too: a cone, not a bulb;
 *  and how far above it an upper floor stops its light (m) */
export type LampRow = [x: number, y: number, z: number, reach: number, cd: number, radius?: number, heading?: number | null, down?: number, colour?: number, under?: number];

/** the models that have such a list */
export const LAMPED = /-beach$/;
/** a flood's cone: the half angles (degrees) where it starts to fade and where it is gone */
export const FLOOD = { inner: 30, outer: 74 } as const;
const RAD = Math.PI / 180;

export function lampList(dataRoot: string, id: string): Promise<LampRow[]> {
  return LAMPED.test(id) ? fetch(`${dataRoot}landmarks/${id}.lights.json`).then((r) => (r.ok ? r.json() as Promise<LampRow[]> : [])).catch(() => []) : Promise.resolve([]);
}

/** the lamps as the kernel takes them (lamplight.rs LAMP: eleven floats each, in the scene) */
export function lampRows(rows: LampRow[]): Float32Array {
  const out = new Float32Array(rows.length * 11);
  rows.forEach(([x, y, z, reach, cd, radius = 0.05, heading, down = 0], i) => {
    const h = (heading ?? 0) * RAD, q = Math.cos(down * RAD);
    out.set([x, z, -y, reach, cd, radius, ...(heading == null ? [0, 0, 0] : [Math.sin(h) * q, -Math.sin(down * RAD), -Math.cos(h) * q]),
      Math.cos(FLOOD.outer * RAD), Math.cos(FLOOD.inner * RAD)], i * 11);
  });
  return out;
}
