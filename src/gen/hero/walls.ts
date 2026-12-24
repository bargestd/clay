// The walls of an authored building as the editor has them (Kobina, 18 Dec 2026: "some buildings are made of concrete but
// currently there isn't a way to customise their concrete look"): another colour, or concrete with a look of its own.
// A spec says its walls by colour (src/hero/types.ts), so the edit swaps those colours as the surfaces are set
// (src/gen/hero/build.ts setOpaque): a colour takes the place of the building's main wall colour, its accents kept;
// concrete of every wall's, its faces sent to a stream of their own for the concrete program (src/gen/structs.ts). The
// small parts beside them (reveals, sills in the wall's colour) take the concrete's plain colour.
import type { HeroSpec, ProceduralOverride, Skin } from '../../hero/types';
import type { Stream, WallSwap } from './out';

/** claddings hung on a wall: they stay when the walls are made concrete, unless they are all the building has */
const HUNG = new Set(['acp', 'metal', 'louvre', 'ribbed']);

function wallOf(s: Skin): string | null {
  switch (s.kind) {
    case 'punched': case 'solid': return s.wall;
    case 'ribbon': return s.band;
    case 'frame': return s.frame;
    case 'shops': return s.pier;
    default: return null;
  }
}

/** what the edit makes of the spec's wall colours; null when it leaves them alone. `to`: the concrete walls' stream (null:
 *  the concrete's plain colour only, the small parts' job and the presets without the concrete program) */
export function wallSwap(spec: HeroSpec, ov: ProceduralOverride | undefined, to: Stream | null): WallSwap | null {
  if (!ov?.wall) return null;
  // each wall colour with how many sides and storeys have it, the most of them the building's main one
  const share = new Map<string, number>(), hung = new Set<string>();
  const add = (s: Skin, w: number) => {
    const c = wallOf(s);
    if (!c) return;
    share.set(c, (share.get(c) ?? 0) + w);
    if ('finish' in s && s.finish && HUNG.has(s.finish)) hung.add(c);
  };
  const rules = [...spec.skin, ...(spec.tiers ?? []).flatMap((t) => t.skin ?? [])];
  for (const r of rules) add(r.skin, (r.floors ? r.floors[1] - r.floors[0] + 1 : spec.floors) * (r.sides ? 0.5 : 1));
  if (!share.size) return null;
  const main = [...share].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const hex = new Map<string, string>([[main, ov.wall]]);
  if (ov.wallMat !== 'concrete') return { hex, to: null };
  for (const c of share.keys()) if (!hung.has(c)) hex.set(c, ov.wall);
  return { hex, to };
}
