// Shared spec helpers for the route streets (Kobina, 15 Oct 2026: Kantamanto to Achimota Mall, Korle Bu to West Hills
// Mall). Most buildings along Accra's commercial roads are one of a few kinds: two- to five-storey blocks of rendered
// block with punched windows over a row of shops, colonial shophouses under deep hipped sheet roofs, glass offices,
// unfinished frames, sheds and warehouses. Each helper turns a short description of what Street View shows into a
// full spec, so a street's file reads as one line per building and every street uses the same vocabulary. The name
// comes second (`''` for none), as tools/hero/name_index.py reads it for Fly-to.
import type { Balconies, Canopy, Finish, Glass, HeroSpec, Hex, PunchedSkin, RoofSpec, Side, Skin, SkinRule } from './types';

/** Glazing as seen from the street. */
export type WinKind = 'clear' | 'dark' | 'blue' | 'green' | 'bronze' | 'mirror' | 'louvre';

const GLASS: Record<WinKind, Glass> = {
  clear: { tint: '#56656c', refl: 0.3 },
  dark: { tint: '#262c31', refl: 0.45 },
  blue: { tint: '#2f5b86', refl: 0.5 },
  green: { tint: '#3f6e62', refl: 0.45 },
  bronze: { tint: '#5a4632', refl: 0.5 },
  mirror: { tint: '#7d95a3', refl: 0.75 },
  louvre: { tint: '#4b5a60', refl: 0.25 },
};

export const glass = (k: WinKind, extra: Partial<Glass> = {}): Glass => ({ ...GLASS[k], ...extra });

/** What a building looks like from the street, in the terms its spec needs. */
export interface Look {
  floors: number;
  /** storey heights (m): upper floors default 3.2, the ground floor 3.6 (4.2 with shops) */
  floorH?: number;
  groundH?: number;
  wall: Hex;
  finish?: Finish;
  /** ledges, window surrounds, pilasters, coping (default the wall colour) */
  trim?: Hex;
  /** windows: glazing, size (m), one per `module` metres (default 3.0), sill height (default 0.9) */
  win?: WinKind;
  winW?: number;
  winH?: number;
  module?: number;
  perModule?: number;
  sill?: number;
  frame?: Hex;
  bars?: Hex;
  /** string courses at the floor lines, surrounds round the windows, pilasters between the bays (trim colour) */
  ledges?: boolean;
  surrounds?: boolean;
  pilasters?: boolean;
  /** sides with windows (the street fronts); other sides get a few small windows (default every side) */
  front?: Side;
  /** sides that are blank (party walls, a gable end against a neighbour) */
  blank?: Side;
  /** ground floor: shops along the front (`true`) or along these sides */
  shops?: boolean | Side;
  shopModule?: number;
  shutters?: Hex[];
  /** the share of shops with their shutters down (default 0.3) and of glazed shopfronts (default 0.15): a row of lock-ups
   *  is closed 0.9, glazed 0; a showroom row closed 0, glazed 0.9 */
  shopsClosed?: number;
  shopsGlazed?: number;
  /** awnings over the shops: colours (one or several) and their depth (default 1.4 m) */
  awnings?: Hex[];
  awningD?: number;
  /** a flat concrete canopy (slab) over the ground floor of the front */
  canopy?: { depth: number; colour?: Hex };
  /** an arcade or colonnade of the front: columns `depth` out from the facade at `module` */
  arcade?: { depth: number; module?: number; colour?: Hex; arch?: boolean };
  balcony?: { sides?: Side; floors?: [number, number]; every?: number; w?: number; depth?: number; rail?: Balconies['rail']; colour?: Hex; slab?: Hex; round?: number };
  /** ground-floor wall colour when it differs (a dado, a painted base) */
  base?: Hex;
  /** roof: flat with a parapet (default), or pitched and drawn by the roof kernel over the walls */
  roof?: 'flat' | 'hip' | 'gable' | 'skillion';
  roofColour?: Hex;
  roofMat?: 'sheet' | 'tile' | 'concrete';
  pitch?: number;
  eaves?: number;
  parapet?: number;
  /** roof plant: water tanks and stair heads as a small box or two */
  plant?: number;
  /** instead of `roof`: a barrel vault (or `n` side by side), or a row of gabled bays (folded-plate, sawtooth) */
  vault?: NonNullable<RoofSpec['vault']>;
  gables?: NonNullable<RoofSpec['gables']>;
  /** anything else of the spec, merged last */
  extra?: Partial<HeroSpec>;
}

const darker = (hex: Hex, k = 0.72): Hex => {
  const v = parseInt(hex.slice(1), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => Math.round(x * k));
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}` as Hex;
};

const SIDE_FRONT = (s: boolean | Side | undefined, front: Side | undefined): Side | undefined =>
  s === true ? front ?? 'longest' : s === false || s === undefined ? undefined : s;

/** The general building: rendered walls with punched windows, optional shops, balconies, awnings, pitched roof. */
export function bld(id: string, name: string, o: Look): HeroSpec {
  const trim = o.trim ?? o.wall;
  const fin = o.finish ?? 'render';
  const win: PunchedSkin = {
    kind: 'punched', wall: o.wall, finish: fin, module: o.module ?? 3.0, perModule: o.perModule,
    win: [o.winW ?? 1.2, o.winH ?? 1.4], sill: o.sill ?? 0.9, reveal: 0.15, frame: o.frame ?? '#3e4246',
    glass: glass(o.win ?? 'dark'), louvres: o.win === 'louvre' ? 6 : undefined, bars: o.bars,
    surround: o.surrounds ? { w: 0.12, d: 0.05, colour: trim } : undefined,
    ledge: o.ledges ? { d: 0.18, h: 0.22, colour: trim } : undefined,
    pilaster: o.pilasters ? { w: 0.4, d: 0.1, colour: trim } : undefined,
  };
  // the sides away from the street: fewer, smaller windows
  const back: PunchedSkin = { ...win, module: Math.max(4.5, (o.module ?? 3) * 1.6), perModule: 1, win: [0.9, 1.1], pilaster: undefined, surround: undefined };
  const skin: SkinRule[] = [];
  if (o.blank) skin.push({ sides: o.blank, skin: { kind: 'solid', wall: o.wall, finish: fin } });
  const shopSides = SIDE_FRONT(o.shops, o.front);
  const groundH = o.groundH ?? (shopSides ? 4.2 : 3.6);
  if (shopSides) {
    skin.push({ sides: shopSides, floors: [0, 0], skin: { kind: 'shops', module: o.shopModule ?? 3.4, pier: o.base ?? o.wall, finish: fin, shutters: o.shutters, openH: Math.min(3.0, groundH - 0.6),
      closed: o.shopsClosed, glazed: o.shopsGlazed } });
  }
  if (o.base) skin.push({ floors: [0, 0], skin: { ...win, wall: o.base } });
  if (o.front) skin.push({ sides: o.front, skin: win });
  skin.push({ skin: o.front ? back : win });
  const spec: HeroSpec = { id, ...(name ? { name } : {}), floors: o.floors, groundH, floorH: o.floorH ?? 3.2, skin };
  const canopies: Canopy[] = [];
  if (o.awnings && shopSides) canopies.push({ sides: shopSides, depth: o.awningD ?? 1.4, h: Math.min(3.1, groundH - 0.4), colour: o.awnings[0], colours: o.awnings, slope: 0.55, finish: 'fabric' });
  if (o.canopy) canopies.push({ sides: o.front ?? shopSides ?? 'longest', depth: o.canopy.depth, h: groundH - 0.35, t: 0.25, colour: o.canopy.colour ?? trim });
  if (canopies.length || o.arcade) {
    spec.ground = {
      ...(canopies.length ? { canopies } : {}),
      ...(o.arcade ? { arcade: [{ sides: o.front ?? 'longest', floors: 1, module: o.arcade.module ?? 3.4, depth: o.arcade.depth, colW: 0.4, colour: o.arcade.colour ?? trim, arch: o.arcade.arch }] } : {}),
    };
  }
  if (o.balcony) {
    const b = o.balcony;
    spec.balconies = [{ sides: b.sides ?? o.front ?? 'longest', floors: b.floors, every: b.every ?? 1, w: b.w ?? 1, depth: b.depth ?? 1.2, slab: b.slab ?? trim, rail: b.rail ?? 'solid', railColour: b.colour ?? trim, round: b.round }];
  }
  const pitched = o.roof && o.roof !== 'flat' && !o.vault && !o.gables;
  spec.roof = o.vault ? { vault: o.vault } : o.gables ? { gables: o.gables }
    : pitched ? { parapet: 0 } : { parapet: o.parapet ?? 0.9, coping: trim, ...(o.plant ? { plant: plantBoxes(o.plant, trim) } : {}) };
  if (pitched) {
    spec.procedural = {
      roof: o.roof, roofMat: o.roofMat ?? 'sheet', roofColour: o.roofColour ?? '#8b8d8c', wall: o.wall, pitch: o.pitch ?? (o.roofMat === 'tile' ? 0.45 : 0.22),
      overhang: o.eaves ?? 0.7, roofOnly: true,
    };
  }
  return o.extra ? { ...spec, ...o.extra } : spec;
}

function plantBoxes(n: number, colour: Hex) {
  const out = [{ w: 3.2, d: 2.6, h: 2.6, at: [-2.5, 0] as [number, number], colour }];
  if (n > 1) out.push({ w: 2.2, d: 2.2, h: 1.8, at: [3.0, 1.0] as [number, number], colour: '#2a2b2c' as Hex });
  return out;
}

/** A shophouse of central Accra: rendered walls under a deep hipped sheet roof, louvred or shuttered windows, pilasters,
 *  shops behind awnings on the street. Look's fields override these defaults. */
export function shophouse(id: string, name: string, o: Partial<Look> & { floors: number; wall: Hex }): HeroSpec {
  return bld(id, name, { roof: 'hip', roofColour: '#7b6f63', eaves: 0.9, win: 'louvre', winW: 1.1, winH: 1.5, module: 2.8, shops: true, pilasters: true, ledges: true, ...o });
}

/** A glass office: curtain wall over a lobby, flat roof with plant. */
export function office(id: string, name: string, o: { floors: number; glass: WinKind | Glass; mullion?: Hex; module?: number; floorH?: number; groundH?: number;
  spandrel?: Hex; fins?: { every: number; depth: number; colour: Hex }; ends?: Hex; endsSide?: Side; extra?: Partial<HeroSpec> }): HeroSpec {
  const g = typeof o.glass === 'string' ? glass(o.glass) : o.glass;
  const cw: Skin = { kind: 'curtain', module: o.module ?? 1.5, mullion: o.mullion ?? '#4a4f55', glass: g,
    ...(o.spandrel ? { spandrel: { h: 0.9, colour: o.spandrel } } : {}), ...(o.fins ? { fins: o.fins } : {}) };
  const skin: SkinRule[] = [];
  if (o.ends) skin.push({ sides: o.endsSide ?? 'shortest', skin: { kind: 'solid', wall: o.ends, finish: 'acp' } });
  skin.push({ skin: cw });
  const spec: HeroSpec = { id, ...(name ? { name } : {}), floors: o.floors, groundH: o.groundH ?? 4.5, floorH: o.floorH ?? 3.5, skin,
    roof: { parapet: 1.1, coping: o.ends ?? o.mullion ?? '#4a4f55', plant: [{ w: 6, d: 4, h: 2.8 }] } };
  return o.extra ? { ...spec, ...o.extra } : spec;
}

/** Ribbon windows between bands (1970s and 80s offices and banks). */
export function ribbons(id: string, name: string, o: { floors: number; band: Hex; glass?: WinKind; glassH?: number; floorH?: number; groundH?: number; finish?: Finish;
  bandD?: number; ends?: Hex; extra?: Partial<HeroSpec> }): HeroSpec {
  const skin: SkinRule[] = [];
  if (o.ends) skin.push({ sides: 'shortest', skin: { kind: 'solid', wall: o.ends, finish: o.finish ?? 'render' } });
  skin.push({ skin: { kind: 'ribbon', band: o.band, finish: o.finish ?? 'render', glassH: o.glassH ?? 1.5, sill: 0.9, module: 1.6, mullion: darker(o.band, 0.45), glass: glass(o.glass ?? 'dark'), bandD: o.bandD ?? 0.12 } });
  const spec: HeroSpec = { id, ...(name ? { name } : {}), floors: o.floors, groundH: o.groundH ?? 4.0, floorH: o.floorH ?? 3.4, skin, roof: { parapet: 1.0, coping: o.band } };
  return o.extra ? { ...spec, ...o.extra } : spec;
}

/** An unfinished concrete frame: columns and slabs, open floors, blockwork here and there. */
export function frame(id: string, floors: number, o: { infill?: Hex; frame?: Hex; floorH?: number; extra?: Partial<HeroSpec> } = {}): HeroSpec {
  const spec: HeroSpec = {
    id, floors, groundH: 3.6, floorH: o.floorH ?? 3.2,
    skin: [{ skin: { kind: 'frame', frame: o.frame ?? '#a39d91', finish: 'concrete', module: 4.5, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.5,
      infill: { kind: 'solid', wall: o.infill ?? '#7d776d', finish: 'concrete' } } }],
    roof: { parapet: 0, deck: '#8d887f' },
  };
  return o.extra ? { ...spec, ...o.extra } : spec;
}

/** Drawn by the roof kernel with these settings (houses, compounds, sheds, warehouses: the shell does them well). */
export function kernel(id: string, name: string, floors: number, wall: Hex, roofColour: Hex, o: { roof?: 'hip' | 'gable' | 'flat' | 'skillion'; roofMat?: 'sheet' | 'tile' | 'concrete';
  pitch?: number; floorH?: number; groundH?: number; eaves?: number; wallMat?: 'render' | 'block' | 'glass' | 'metal' } = {}): HeroSpec {
  return {
    id, ...(name ? { name } : {}), floors, groundH: o.groundH ?? 3.2, floorH: o.floorH ?? 3.1, skin: [],
    procedural: { roof: o.roof ?? 'hip', roofMat: o.roofMat ?? 'sheet', roofColour, wall, wallMat: o.wallMat ?? 'render', pitch: o.pitch, overhang: o.eaves },
  };
}

/** A warehouse or shed: plain walls (metal or block), a big low roof by the kernel. */
export function shed(id: string, name: string, h: number, wall: Hex, roofColour: Hex, o: { roof?: 'gable' | 'hip' | 'flat'; wallMat?: 'render' | 'block' | 'metal'; pitch?: number } = {}): HeroSpec {
  return kernel(id, name, 1, wall, roofColour, { roof: o.roof ?? 'gable', pitch: o.pitch ?? 0.15, groundH: h, wallMat: o.wallMat ?? 'metal', eaves: 0.5 });
}

/** Not drawn: a stale, duplicate or mistaken footprint (a market's stalls detected as one building, a tent, a bridge).
 *  The reason starts in lower case, so the name index leaves it out of Fly-to. */
export const skip = (id: string, why: string): HeroSpec => ({ id, name: why, skip: true, floors: 1, skin: [] });
