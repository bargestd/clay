// A light's settings as the panes show them (src/render/lights/doc.ts FIELDS, KINDS): the playground's, the world editor's and the model
// editor's, for a light placed on its own, one a model carries and one copy's. What a change is written to is the caller's `edit`.
import { check, color, custom, row, section, select, slider, text, toggle, type Items } from '../ui/panel/items';
import { FIELDS, KINDS, type LightDoc, type Vec3 } from '../../render/lights/doc';
import { LAMPS, LAMP_NAMES, isTorch, type LampName } from '../../render/lights/fixtures';
import './lights.css';

export interface LightPane {
  edit(patch: Partial<LightDoc>): void;
  /** the fields this copy has of its own, where a model has others */
  own: ReadonlySet<string>;
  /** candela straight ahead */
  candela(l: LightDoc): number;
  /** the sliders' span for east, north and up: least, most, step */
  place: readonly [number, number, number][];
}

/** one field of a light as the pane shows it */
function field(k: keyof LightDoc, l: LightDoc, { edit, own: has, candela, place }: LightPane): Items {
  const f = FIELDS[k]!, own = has.has(k), label = own ? `${f.label} •` : f.label, hint = f.what + (own ? ' This copy has its own.' : ''), v = l[k];
  // (a round light has no way it faces, but its lamp has)
  const aimed = (k === 'bearing_deg' || k === 'down_deg') && l.lamp !== 'none';
  if (f.types && !f.types.includes(l.type) && !aimed) return [];
  if ((k === 'mount' || k === 'finish') && l.lamp === 'none') return [];
  if (k === 'mount_m' && (l.lamp === 'none' || l.mount === 'none' || l.mount === 'fixed')) return [];
  if (k === 'finish') return [check('A colour of its own', !!l.finish, (on) => edit({ finish: on ? '#2f4a3a' : '' }), { hint }), l.finish && color('Lamp colour', l.finish, (x) => edit({ finish: x }))];
  if (k === 'lamp') return [select(label, l.lamp, LAMP_NAMES.map((value) => ({ value, label: LAMPS[value].label })), (x) => { const t = LAMPS[x as LampName].type; edit({ lamp: x as LampName, ...(x !== 'none' && t !== l.type ? { type: t } : {}), ...(x !== 'none' && l.mount === 'none' && !isTorch(x) ? { mount: 'fixed' } : {}) }); }, { hint: 'What the light is seen to be. A lamp made for another shape of light brings that shape.' })];
  if (k === 'at_m') return [0, 1, 2].map((i) => slider(`${['East', 'North', 'Up'][i]}`, l.at_m[i], place[i], (x) => { const at = [...l.at_m] as Vec3; at[i] = x; edit({ at_m: at }); }, { suffix: 'm', hint, scrub: true }));
  if (k === 'colour') return [check('A colour of its own', !!l.colour, (on) => edit({ colour: on ? '#ffd9a0' : '' }), { hint }), l.colour && color('Colour', l.colour, (x) => edit({ colour: x }))];
  if (k === 'kelvin' && l.colour) return [];
  if (f.log) return [custom('lumens', () => <label className="li-lumens" title={hint}><span>{label}</span><b>{l.lumens.toLocaleString()} lm</b>
    <input type="range" min={0} max={Math.log10(f.max!)} step={0.005} value={Math.log10(l.lumens)} aria-label="Light (lumens)" onChange={(e) => edit({ lumens: +(10 ** +e.target.value).toPrecision(3) })} /></label>),
    row('Straight ahead', `${Math.round(candela(l)).toLocaleString()} cd`)];
  if (f.of) return [select(label, v as string, f.of.map((o) => ({ value: o, label: o.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) })), (x) => edit({ [k]: x }), { hint })];
  if (typeof v === 'boolean') return [toggle(label, v, (x) => edit({ [k]: x }), { hint })];
  if (typeof v === 'number') return [slider(f.unit ? `${label}` : label, v, [f.min!, f.max!, f.step], (x) => edit({ [k]: x }), { suffix: f.unit, hint })];
  return [text(label, String(v), (x) => edit({ [k]: x }))];
}
const NAMES: Record<string, string> = { light: 'Light', lamp: 'Lamp and what holds it', shape: 'Shape and beam', where: 'Where', shadow: 'What stops it', when: 'When and how it burns', look: 'How the lamp looks' };
/** a light's settings, by group. `fixed`: what is said of what stops its light */
export function lightSections(l: LightDoc, p: LightPane, fixed: string): Items {
  return Object.entries(NAMES).map(([g, title]) => {
    const items = (Object.keys(FIELDS) as (keyof LightDoc)[]).filter((k) => FIELDS[k]!.group === g).flatMap((k) => field(k, l, p));
    if (g === 'shadow') items.push(row('Fixed to', l.stop === 'none' ? 'not looked for' : fixed));
    return items.some(Boolean) && section(title, items, { open: g !== 'look' });
  });
}
export const KIND_OPTIONS = Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label }));
