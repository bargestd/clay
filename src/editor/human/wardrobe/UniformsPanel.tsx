// The Wardrobe's Uniforms (Kobina, 28 Nov 2026: "maybe make this a new class of outfits in a new c tab in our
// wardrobe, so that we can later add other professional apparel"): a service's or a trade's outfits, by kind (the
// Police first), each uniform's colours in a row and its styles under them; a style picked puts its whole outfit on
// in that colour (its shirt and trousers, its shoes, its headwear, its prints placed), in place of what is worn, one
// undo step. The list is tools/human/wardrobe/uniforms/import.mjs's (public/data/v1/npc/uniforms/index.json); the
// garments are the library's (the Bespoke recipes with a `uniform`, the placed shoes, the uniform's accessories), each
// worn for the bands its uniform is made for (the Ghana police's: adults). The Outfit and its settings change any of it.
import { useEffect, useState } from 'react';
import { Panel } from '../../ui/panel/Panel';
import { button, buttons, custom, note, type Items } from '../../ui/panel/items';
import type { Outfit, OutfitItem } from '../../../human/contract';
import { bandOf, wearable } from '../../../human/wardrobe/format/registry';
import type { RGB } from '../../../human/wardrobe/format/types';
import { useHuman, type HumanEditor } from '../model';
import { useWardrobe, type WardrobeDriver } from './driver';
import { asManifest, outfitOf, rgbCss, wardrobeOf } from '../../../human/wardrobe/look/library';
import './uniforms.css';

export const UNIFORMS_URL = '/data/v1/npc/uniforms/';

/** a uniform as the tab lists it: its colours, its styles and an outfit for each style in each colour it comes in;
 *  with an `undershirt` (its name: the police's round neck, Kobina 28 Nov: "in some instances they wear round necks
 *  underneath"), each set's `under`, worn with it while the uniform's switch is on; with `women`, the same set cut for
 *  a woman (the police's: each garment copied from its model onto the women's reference), worn by a body of sex under
 *  0.5 */
export interface Uniform {
  id: string; name: string; kind: string; bands: string[];
  colours: { id: string; name: string; swatch: RGB }[];
  styles: { id: string; name: string; hint: string }[];
  undershirt?: string;
  sets: { style: string; colour: string; items: OutfitItem[]; under?: OutfitItem; women?: { items: OutfitItem[]; under?: OutfitItem } }[];
}

let loading: Promise<Uniform[]> | null = null;
/** the uniforms' list (fetched once a window; none when it is missing: the tool not run yet) */
export function loadUniforms(): Promise<Uniform[]> {
  loading ??= fetch(new URL('index.json', new URL(UNIFORMS_URL, location.href)))
    .then((r) => (r.ok ? r.json() as Promise<{ version: number; uniforms: Uniform[] }> : null))
    .then((j) => (j?.version === 1 ? j.uniforms : []))
    .catch(() => []);
  return loading;
}

/** an outfit's garments, as a set to compare (the ids alone: a set worn and then recoloured is still that set) */
const idsOf = (items: OutfitItem[]) => items.map((i) => i.garment).sort().join('|');
/** a set's colour as worn: the shirt's tint or fabric matches the colour's set */
const sameLook = (a: OutfitItem[], b: OutfitItem[]) => JSON.stringify(a.map((i) => [i.garment, i.tint ?? null, i.fabric ?? null]).sort()) === JSON.stringify(b.map((i) => [i.garment, i.tint ?? null, i.fabric ?? null]).sort());

export function UniformsPanel({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const dna = useHuman((s) => s.dna);
  const library = useWardrobe((s) => s.library);
  const [list, setList] = useState<Uniform[] | null>(null);
  const [colour, setColour] = useState<Record<string, string>>({});
  /** each uniform's undershirt switch (on unless turned off here, or the set worn without it) */
  const [under, setUnder] = useState<Record<string, boolean>>({});
  useEffect(() => { void loadUniforms().then(setList); }, []);
  void driver;
  if (!dna) return null;
  if (!list || !library) return <Panel body items={[note('Loading the uniforms…', { inline: true })]} />;
  if (!list.length) return <Panel body items={[note('No uniforms yet: tools/human/wardrobe/uniforms/import.mjs makes their list.', { inline: true })]} />;
  const outfit = outfitOf(dna), band = bandOf(dna.body.age);
  const who = { age: dna.body.age, sex: dna.body.sex };
  /** a uniform's sets as this body wears them: a woman's cut where the set has one */
  const cut = (u: Uniform): Uniform['sets'] => (dna.body.sex < 0.5 ? u.sets.map((st) => (st.women ? { ...st, ...st.women } : st)) : u.sets);
  /** the outfit kept with the character, in place of what was worn (the jewellery and the pants' choice kept) */
  const wear = (label: string, o: Outfit) => {
    const d = useHuman.getState().dna;
    if (d) void editor.commit(label, { ...d, wardrobe: wardrobeOf(d, o) });
  };
  const kinds = [...new Set(list.map((u) => u.kind))];
  const items: Items = kinds.flatMap((kind) => [
    custom(`uniforms-${kind}`, () => (
      <div className="chm-un-kind">
        <p className="chm-un-kind-head">{kind}</p>
        {list.filter((u) => u.kind === kind).map((u) => {
          // (its colour: the one picked here, else the one worn, else its first; a set worn with or without its
          // undershirt)
          const withU = (st: Uniform['sets'][number], on: boolean) => (on && st.under ? [...st.items, st.under] : st.items);
          const isWorn = (st: Uniform['sets'][number], on: boolean) => idsOf(withU(st, on)) === idsOf(outfit.items) && sameLook(withU(st, on), outfit.items);
          const sets = cut(u);
          const worn = sets.find((st) => isWorn(st, true) || isWorn(st, false));
          const c = colour[u.id] ?? worn?.colour ?? u.colours[0].id;
          const wornU = worn ? isWorn(worn, true) && !!worn.under : undefined;
          const onU = under[u.id] ?? wornU ?? true;
          const forAge = u.bands.includes(band ?? '');
          return (
            <div key={u.id} className="chm-un-uniform">
              <p className="chm-un-name">{u.name}<span>{u.bands.join(', ')}</span></p>
              <div className="chm-un-colours" role="radiogroup" aria-label={`${u.name}: its colour`}>
                {u.colours.map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={c === x.id} className={c === x.id ? 'on' : ''} title={x.name}
                    onClick={() => setColour({ ...colour, [u.id]: x.id })}>
                    <i style={{ background: rgbCss(x.swatch) }} aria-hidden />{x.name}
                  </button>
                ))}
              </div>
              {u.undershirt ? (
                <label className="chm-wd-check" title={`The ${u.undershirt.toLowerCase()} worn under the shirt, in the uniform's colour`}>
                  <input type="checkbox" checked={onU} onChange={(e) => setUnder({ ...under, [u.id]: e.target.checked })} />{u.undershirt} under the shirt
                </label>
              ) : null}
              <div className="chm-wd-presets">
                {u.styles.map((st) => {
                  const set = sets.find((x) => x.style === st.id && x.colour === c);
                  const cName = u.colours.find((x) => x.id === c)?.name ?? c;
                  const its = set ? withU(set, onU) : [];
                  const gs = its.map((i) => library.find((g) => g.id === i.garment));
                  const missing = its.filter((_, k) => !gs[k]).map((i) => i.garment);
                  const can = !!set && !missing.length && gs.every((g) => g && wearable(asManifest(g), who));
                  const on = !!set && worn === set && isWorn(set, onU);
                  const why = !set ? `Not made in ${cName.toLowerCase()}` : missing.length ? `Not in the library yet: ${missing.join(', ')}`
                    : !can ? `Made for ${u.bands.join(', ')}${forAge ? '' : `, not ${band ?? 'this age'}`}` : `${st.hint} (${cName.toLowerCase()})`;
                  return (
                    <button key={st.id} type="button" className={`chm-wd-preset${on ? ' on' : ''}`} aria-pressed={on} disabled={!can} title={why}
                      onClick={() => set && wear(`Wear the ${u.name} uniform: ${st.name.toLowerCase()}, ${cName.toLowerCase()}${onU && set.under ? `, ${u.undershirt?.toLowerCase()} under` : ''}`, { items: its.map((i) => ({ ...i })) })}>
                      <b>{st.name}</b><span>{can ? gs.filter((g) => g && g.layer !== 'feet' && g.layer !== 'head').map((g) => g!.name.replace(/ \((adult|teen|child|infant)\)$/, '')).join(' · ') : why}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    )),
  ]);
  // (the part editor, on the uniform garment worn: src/editor/human/partedit, Clay's Model editor lent the copy)
  const editable = outfit.items.map((i) => i.garment.split('/').pop() ?? '').find((id) => /^police-(shirt|trousers)/.test(id));
  items.push(buttons(button('Edit the pieces', () => { void import('../partedit/host').then((h) => h.openPartEditor(editable?.replace(/-women$/, ''), dna.body.sex < 0.5 ? 'women' : 'men')).catch((e: Error) => console.error('part editor', e)); },
    { title: 'The part editor: each piece of the garment worn (or the first police one) on the body, posable, with Clay\'s and Blender\'s tools' })));
  items.push(note('A style puts its whole outfit on in the colour picked, in place of what is worn. The Outfit and its settings change any of it (its colours, its prints, its tuck).', { tone: 'tip' }));
  return <Panel body items={items} />;
}
