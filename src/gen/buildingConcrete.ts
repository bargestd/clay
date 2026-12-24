// A building's concrete (Quality.concrete; Kobina, 18 Dec 2026: "some buildings are made of concrete but currently there
// isn't a way to customise their concrete look"): its walls where their material is Concrete, and a flat roof's slab once
// its look is set (or its walls are concrete). The facade shader (src/render/materials.ts, CONC) draws them with the one
// concrete of src/surface/glsl.ts; the look rides in the building's openings record (src/gen/openings.ts, texels 12 to
// 14), so a building without one costs nothing more. Beyond the records' reach, and on Low and Medium, its walls are the
// plain colour here: the same concrete seen from afar.
import { aged, concreteOf, defaultConcrete, type ConcreteLook, type SurfaceLook } from '../surface/look';
import type { Hex } from '../hero/types';

/** what of a building is concrete (the record's flags) */
export const BC = { walls: 1, roof: 2 } as const;

/** a building's concrete with nothing set, from its id (its block's edit key, a placed one's record id) */
export const buildingConcrete = (id: string): ConcreteLook => defaultConcrete(`bld:${id}`, ['formwork', 'fence', 'formwork', 'panel', 'barrier']);

/** its concrete's colour from afar (the shader's own brightness for its age, tone and grime; src/surface/glsl.ts) */
export function concreteFar(look: SurfaceLook | null | undefined, id: string): Hex {
  const c = concreteOf(look, buildingConcrete(id)), a = aged(c.age).age;
  const lum = (0.34 + (0.2 - 0.34) * a) * (1 + c.tone * 0.4) * (1 - c.grime * 0.33);
  const g = c.growth * 0.12;
  const byte = (x: number) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, x)), 1 / 2.2)).toString(16).padStart(2, '0');
  return `#${byte(lum * 1.02 * (1 - g))}${byte(lum * (1 - g * 0.6))}${byte(lum * 0.94 * (1 - g))}`;
}
