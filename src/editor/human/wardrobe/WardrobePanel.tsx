// The Wardrobe tab (I1, I2, I3; Kobina: a dock tab of the Adam window, the bottom-left group beside Presets).
// Its views: the Outfit (the layers alone, in their order, each a row a click anywhere on picks, with its garments'
// comboboxes: a top and a bottom on each stacking slot; ADR-0041, Kobina's flow of 25 Nov), the Make section
// (MakePanel.tsx) and the Importer (ImporterPanel.tsx). A picked layer's settings are the Garment tab's, on the right
// (GarmentPanel.tsx): its garments' colours, print, tuck, the whole garment's ring and each opening's, with handles in
// the picture (wornSections here, gizmo.ts); the Fit's numbers and overlays are its too. An outfit change is one undo
// step (model.ts commit: the DNA's `wardrobe`); a ring's drag shows as it goes (a fit a frame or so) and is kept on
// release.
//
// Under 18 the base slot is the built-in base layer's, locked: it is always worn, and every garment goes over it
// (W12). No control here can take it off; the outfit's validation puts it back if a saved outfit lacks it.
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../../ui/CompactTabbedView';
import { button, buttons, custom, group, note, row, section, slider, toggle, type Items } from '../../ui/panel/items';
import type { HumanDNA } from '../../../human/dna.gen';
import { ART_SIDES, BASE_LAYER_SLOT, baseLayerRequired, type ArtSide, type GarmentArt, type GarmentRingEdit, type Outfit, type OutfitItem } from '../../../human/contract';
import { bandOf, categorySpec, fillsOf, stacks, wearable } from '../../../human/wardrobe/format/registry';
import { plainName } from '../../../human/wardrobe/format/versions';
import { Toggle } from '@sculptor/ui/controls';
import type { LayerSlot, RGB } from '../../../human/wardrobe/format/types';
import { RING_REST, type RingPlace } from '../../../human/wardrobe/runtime/cloth';
import { ParamField } from '../../ui/panel/paramField';
import { useHuman, type HumanEditor } from '../model';
import { useWardrobe, type ClothRow, type WardrobeDriver } from './driver';
import { ImporterPanel } from './ImporterPanel';
import { JewelleryPanel } from './JewelleryPanel';
import { UniformsPanel } from './UniformsPanel';
import { MakePanel, madeStiffness, setMadeStiffness, useMake } from './MakePanel';
import { pickLayer, toggleLayer, useGarmentTab, type WardrobeTab } from './garmentTab';
import { Combobox, type ComboOption } from '../../ui/Combobox';
import { GarmentPicture } from './thumbs';
import { RingGizmo, type RingTool } from './gizmo';
import { TRANSFORM_TOOLS } from '../../gizmo';
import { PRINTS, ZONE_KEYS, artFor, artSides, artSpots, smallImage, zoneNames } from '../../../human/wardrobe/look/paint';
import { DRAPED, PRESET_OUTFITS, ROOM_RANGE, WEIGHT_RANGE, drapedOutfit, drapes, asManifest, cssRgb, outfitOf, pantsWorn, presetItems, refsOf, rgbCss, wardrobeOf, withGarment } from '../../../human/wardrobe/look/library';
import type { GarmentColour } from '../../../human/wardrobe/look/view';
import './wardrobe.css';
import { FabricColours, FabricPicker } from './FabricPicker';
import { keyOfFabric, offersNow } from '../../../human/wardrobe/look/fabrics';
import { liveCategory } from '../../../human/wardrobe/runtime/live';
import { SETTLE_SOFT } from '../../../human/wardrobe/runtime/fitter';
import { useLive, useMadeCloth, usePins } from './live';
import { putMadeCloth } from './making';
import { PinTool, pinSizeStep, pinsAfter, type GarmentHit } from './pins';
import { ScrubField } from '../../ui/ScrubField';
import type { GarmentDrape, GarmentPin } from '../../../human/contract';
import { ShoeFitFields } from './ShoeFitPanel';
import { project } from '../../../data/project';

export const WARDROBE_TOOL_DEF = {
  id: 'wardrobe' as const, icon: 'chm.wardrobe', label: 'Wardrobe', key: 'C',
  hint: 'Clothes that fit any body at any age: a garment a slot, its tints, its tuck and its rings; the fit\'s overlays; the importer',
};

export function wardrobeHint(): string {
  return 'Pick a garment for a slot: it is fitted to this body at once · a ring\'s drag shows as it goes · a change is one undo step';
}

/** the slots in the layers' order, and what each holds */
export const SLOTS: { slot: LayerSlot; title: string; hint: string }[] = [
  { slot: 'base', title: 'Base', hint: 'Next to the skin: underwear, a vest, leggings' },
  { slot: 'inner', title: 'Inner', hint: 'A shirt, a T-shirt, trousers, shorts: the everyday layer' },
  { slot: 'mid', title: 'Mid', hint: 'Over the inner layer: a jumper, a waistcoat' },
  { slot: 'outer', title: 'Outer', hint: 'Over everything: a jacket, a coat' },
  { slot: 'feet', title: 'Feet', hint: 'Shoes, sandals, boots: the heel sets the ankle' },
  { slot: 'head', title: 'Head', hint: 'A cap, a hat: the hair inside it is hidden, the hair below it kept' },
  { slot: 'face', title: 'Face', hint: 'Glasses: placed by the face\'s landmarks, the temples to the ears' },
];
const PART_TITLES: Record<string, string> = { top: 'Top', bottom: 'Bottom' };

export const pct = (x: unknown) => (typeof x === 'number' ? `${(x * 100).toFixed(x < 0.01 ? 2 : 1)} %` : '–');
export const mm = (x: unknown) => (typeof x === 'number' ? `${(x * 1000).toFixed(1)} mm` : '–');

/** the outfit with item `k`'s fields changed */
const withItem = (o: Outfit, k: number, patch: Partial<OutfitItem>): Outfit => ({ items: o.items.map((i, j) => (j === k ? { ...i, ...patch } : i)) });

export function useOutfit(): { dna: HumanDNA | null; outfit: Outfit } {
  const dna = useHuman((s) => s.dna);
  return { dna, outfit: dna ? outfitOf(dna) : { items: [] } };
}

/** the outfit kept with the character: one undo step; `step` false from a slider, into the step its drag opened */
export function keep(editor: HumanEditor, label: string, o: Outfit, step = true): void {
  const dna = useHuman.getState().dna;
  if (dna) void editor.commit(label, { ...dna, wardrobe: wardrobeOf(dna, o) }, step);
}

// ---- the Outfit view
function Status({ driver }: { driver: WardrobeDriver }) {
  const w = useWardrobe(useShallow((s) => ({ worker: s.worker, fitting: s.fitting, ms: s.ms, error: s.error, n: s.worn.length, libraryError: s.libraryError })));
  void driver;
  const text = w.libraryError ? `The library: ${w.libraryError}` : w.error ? w.error
    : w.worker === 'loading' ? 'Loading the wardrobe…' : w.fitting ? 'Fitting…'
      : w.n ? `${w.n} garment${w.n > 1 ? 's' : ''} fitted to this body in ${Math.round(w.ms)} ms` : 'Nothing worn: pick a garment for a slot';
  return <p className={`chm-wd-status${w.error || w.libraryError ? ' bad' : ''}`} role="status"><Icon name="chm.wardrobe" size={13} /> {text}</p>;
}

/** a category's heading in a picker's list */
const CATEGORY_TITLES: Record<string, string> = {
  'top.longSleeve': 'Long sleeves', 'top.shortSleeve': 'Short sleeves', 'top.sleeveless': 'Sleeveless', dress: 'Dresses', onepiece: 'One-pieces',
  'bottom.trousers': 'Trousers', 'bottom.shorts': 'Shorts', 'bottom.skirt': 'Skirts', 'base.top': 'Base tops', 'base.bottom': 'Base bottoms',
  footwear: 'Shoes', 'headwear.hat': 'Hats', eyewear: 'Glasses',
};
const LINE_WORDS: Record<string, string> = { men: 'men\'s', women: 'women\'s', unisex: 'unisex', toddler: 'toddler\'s' };

/** a slot's (and a part's) garment: a combobox with a search over what this body can wear, by category */
function Picker({ editor, driver, slot, part }: { editor: HumanEditor; driver: WardrobeDriver; slot: LayerSlot; part: string | null }) {
  const library = useWardrobe((s) => s.library);
  const switches = useWardrobe((s) => s.switches);
  const { dna, outfit } = useOutfit();
  if (!dna || !library) return null;
  const band = bandOf(dna.body.age);
  const lib = (id: string) => driver.garment(id);
  const fits = library.filter((g) => g.layer === slot && (!part || categorySpec(g.category).part === part));
  // (only what this body can wear: its band, its line and sex, and never an adult-only shape under 18; D3, D4)
  const mine = fits.filter((g) => wearable(asManifest(g), { age: dna.body.age, sex: dna.body.sex }));
  const at = outfit.items.findIndex((i) => i.slot === slot && (!part || (lib(i.garment) && categorySpec(lib(i.garment)!.category).part === part)));
  const on = at >= 0 ? outfit.items[at] : undefined;
  // (the outfit's garment worn at this age as its band's version or a stand-in: that one shown; versions.ts)
  const as = switches.find((x) => x.item === at)?.to ?? null;
  const label = part ? PART_TITLES[part] ?? part : 'Garment';
  const title = `${SLOTS.find((s) => s.slot === slot)?.title ?? slot}${part ? ` ${label.toLowerCase()}` : ''}`;
  const options: ComboOption[] = [
    { value: '', label: 'None', picture: <GarmentPicture id={null} /> },
    // (the outfit's garment for another age: kept in the character, not worn on this body)
    ...(on && !as && !mine.some((g) => g.id === on.garment) ? [{ value: on.garment, label: lib(on.garment)?.name ?? on.garment, detail: `not for ${band ?? 'this age'}`, disabled: true, hint: 'Kept in the outfit, not worn at this age', picture: <GarmentPicture id={on.garment} /> }] : []),
    // (its line beside it: the men's and the unisex crew tee share a name; "men" or "unisex" typed finds them. A name
    // two of them share carries its line in the label too: in the detail alone the men's and the unisex V-neck tees
    // read as the same one twice, Kobina's 26 Nov)
    // (the recipes' variants under their own heading, last, each with its kind: recipe.ts variantOf; Kobina, 27 Nov:
    // "let's do something with making a new class of outfit garments from these recipes")
    // (and a uniform's under Uniforms, last: tools/human/wardrobe/uniforms; Kobina, 28 Nov 2026)
    ...[...mine.filter((g) => !g.variantOf && !g.uniform), ...mine.filter((g) => g.variantOf && !g.uniform), ...mine.filter((g) => g.uniform)].map((g) => ({
      value: g.id, label: g.line && mine.some((x) => x !== g && x.name === g.name) ? `${g.name} (${LINE_WORDS[g.line] ?? g.line})` : g.name,
      group: g.uniform ? 'Uniforms' : g.variantOf ? 'Variants' : CATEGORY_TITLES[g.category] ?? g.category,
      detail: [(g.variantOf || g.uniform) && (CATEGORY_TITLES[g.category] ?? g.category), g.line && LINE_WORDS[g.line], g.qa === 'fail' ? 'QA fail' : g.qa === 'warn' ? 'QA warn' : ''].filter(Boolean).join(' · ') || undefined,
      picture: <GarmentPicture id={g.id} />,
    })),
  ];
  return (
    <div className="chm-wd-pick" title={`${title}: ${mine.length} garment${mine.length === 1 ? '' : 's'} made for ${band ?? 'this age'}${fits.length > mine.length ? ` (${fits.length - mine.length} more for other bodies)` : ''}`}>
      {part && <span>{label}</span>}
      <Combobox ariaLabel={title} value={as ?? on?.garment ?? ''} options={options} placeholder="None" empty="No garment matches" views="chm-outfit"
        onChange={(v) => {
          const g = library.find((x) => x.id === v) ?? null;
          keep(editor, g ? `Wear ${g.name}` : `Take off the ${title.toLowerCase()}`, withGarment(outfit, slot, part, g, lib));
        }} />
    </div>
  );
}

// ---- a worn garment's sections (each collapsible): its colours, its print, its tuck, the whole garment's ring and
// each opening's (a pair, both legs' or both cuffs', edited as one: its width, depth, size and height shared, its place
// and turn each side's own). Kobina, 21 Nov: "rotation settings to all"; "entry width and depth for pants, shorts,
// hats"; "leg exit width and depth for pants, shorts"; "waist side (bottom edge) width and depth for shirts".

/** an opening's rings as the wearer knows them */
interface RingGroup { key: string; title: string; hint: string; rings: string[] }
const RING_TITLES: Record<string, [string, string]> = {
  neck: ['Neck', 'The neckline'],
  hem: ['Hem (bottom edge)', 'The bottom edge at the waist side: its width and depth'],
  cuff: ['Cuffs', 'Both sleeves\' ends'],
  sleeve: ['Sleeve ends', 'Both sleeves\' ends'],
  armhole: ['Armholes', 'Both armholes'],
  waist: ['Waist (entry)', 'Where the legs go in: the waistband\'s width and depth'],
  ankle: ['Leg openings (exit)', 'Where the feet come out, both legs'],
  leg: ['Leg openings (exit)', 'Both legs\' hems'],
  rim: ['Entry (rim)', 'Where the head goes in: the rim\'s width and depth'],
  collar: ['Collars', 'Both shoes\' openings'],
};
const SIDE: Record<string, string> = { L: 'Left', R: 'Right' };

function ringGroups(names: string[]): RingGroup[] {
  const out: RingGroup[] = [{ key: 'whole', title: 'Whole garment', hint: 'The whole garment: moved, turned, sized, longer or shorter', rings: ['whole'] }];
  for (const n of names) {
    if (n === 'whole') continue;
    const base = n.split('.')[0];
    const had = out.find((g) => g.key === base);
    if (had) { had.rings.push(n); continue; }
    const [title, hint] = RING_TITLES[base] ?? [base.charAt(0).toUpperCase() + base.slice(1), `The ${base} opening`];
    out.push({ key: base, title, hint, rings: [n] });
  }
  return out;
}

const restOf = (e: GarmentRingEdit | undefined): GarmentRingEdit => [...(e ?? RING_REST)].map((x, i) => x ?? (i >= 6 ? 1 : 0)) as GarmentRingEdit;
const atRest = (e: GarmentRingEdit) => e.every((x, i) => x === (RING_REST[i] ?? 1));

/** the item's rings with `edits` put in (a ring back at rest dropped) */
function withRings(o: Outfit, k: number, edits: Record<string, GarmentRingEdit>): Outfit {
  const it = o.items[k], next = { ...(it.rings ?? {}) };
  for (const [n, e] of Object.entries(edits)) { if (atRest(e)) delete next[n]; else next[n] = e; }
  return withItem(o, k, { rings: Object.keys(next).length ? next : undefined });
}

/** Clay's transform tools for a ring's gizmo (their names and icons as its toolbar's; their keys are the window's own
 *  here: M is the measurements), with what each does to the ring */
const RING_HINTS: Record<RingTool, string> = {
  move: 'Clay\'s gizmo on the ring in the picture: moved up and down its axis, across and forward',
  rotate: 'Clay\'s gizmo on the ring in the picture: tilted (red), turned about its axis (green), rolled (blue)',
  scale: 'Clay\'s gizmo on the ring in the picture: its width (red) or depth (blue) alone, a whole garment\'s length (green); the yellow cube its size',
};
const RING_TOOLS = TRANSFORM_TOOLS.filter((t): t is typeof t & { id: RingTool } => t.id in RING_HINTS)
  .map((t) => ({ id: t.id, label: t.label.replace(/ \(.\)$/, ''), hint: RING_HINTS[t.id] }));

function RingFields({ editor, driver, k, group }: { editor: HumanEditor; driver: WardrobeDriver; k: number; group: RingGroup }) {
  const { outfit } = useOutfit();
  const on = useWardrobe((s) => s.ring);
  const it = outfit.items[k];
  const g = it ? driver.garment(it.garment) : undefined;
  if (!it || !g) return null;
  const all = group.rings, pair = all.length > 1;
  const field = (names: string[], i: number, label: string, scale: number, min: number, max: number, suffix: string, hint: string, precision = 1) => {
    const e0 = restOf(it.rings?.[names[0]]);
    const set = (v: number) => Object.fromEntries(names.map((n) => { const e = restOf(it.rings?.[n]); e[i] = v / scale; return [n, e]; }));
    const what = `${g.name}: ${pair && names.length === 1 ? `${SIDE[names[0].split('.')[1]] ?? names[0]} ` : ''}${group.title.replace(/ \(.*\)$/, '').toLowerCase()}'s ${label.toLowerCase()}`;
    return (
      <ParamField key={`${names.join('+')}-${i}`} label={label} value={(e0[i] ?? (i >= 6 ? 1 : 0)) * scale} def={(RING_REST[i] ?? 1) * scale} min={min} max={max}
        step={scale === 100 && i >= 6 ? 1 : scale === 1 ? 1 : 0.1} precision={precision} suffix={suffix} hint={hint} inset
        onLive={(v) => { void driver.refit(withRings(outfit, k, set(v))); }}
        onCommit={(v) => keep(editor, what, withRings(outfit, k, set(v)))}
        onReset={() => keep(editor, `${what}: reset`, withRings(outfit, k, set((RING_REST[i] ?? 1) * scale)))} />
    );
  };
  const place = (names: string[]) => (<>
    {field(names, 1, 'Across', 100, -10, 10, ' cm', 'Side to side')}
    {field(names, 2, 'Forward', 100, -10, 10, ' cm', 'Front to back')}
    {field(names, 3, 'Tilt', 1, -90, 90, '°', 'Turned about its width (forward and back)', 0)}
    {field(names, 4, 'Turn', 1, -90, 90, '°', 'Turned about its own axis', 0)}
    {field(names, 5, 'Roll', 1, -90, 90, '°', 'Turned about its depth (side to side)', 0)}
  </>);
  const editing = on?.garment === g.id && on.key === group.key;
  const edited = all.some((n) => it.rings?.[n]);
  return (
    <div className="chm-wd-ring">
      {field(all, 7, 'Width', 100, 50, 200, ' %', group.key === 'whole' ? 'Its width alone, side to side' : 'The opening\'s width alone (side to side; a cuff\'s front to back)', 0)}
      {field(all, 8, 'Depth', 100, 50, 200, ' %', group.key === 'whole' ? 'Its depth alone, front to back' : 'The opening\'s depth alone (front to back; a cuff\'s up and down)', 0)}
      {field(all, 6, 'Size', 100, 50, 200, ' %', 'Its size: the cloth around it eases with it', 0)}
      {field(all, 0, 'Height', 100, -15, 15, ' cm', 'Up and down along its axis')}
      {group.key === 'whole' && field(all, 9, 'Length', 100, 70, 130, ' %', 'The whole garment longer or shorter', 0)}
      {pair ? all.map((n) => <div key={n} className="chm-wd-side"><div className="panel-sub">{SIDE[n.split('.')[1]] ?? n}</div>{place([n])}</div>) : place(all)}
      <div className="chm-wd-ring-actions">
        {/* (Clay's gizmo on the ring in the picture, by Clay's transform tools; the one in hand again puts it away) */}
        {RING_TOOLS.map((t) => {
          const mine = editing && (on?.tool ?? 'move') === t.id;
          return (
            <button key={t.id} type="button" className={`chm-link${mine ? ' on' : ''}`} aria-pressed={mine} title={`${t.hint}${mine ? ' (again: put away)' : ''}`}
              onClick={() => useWardrobe.setState({ ring: mine ? null : { garment: g.id, ring: all[0], rings: all, key: group.key, tool: t.id } })}>
              <Icon name={t.id} size={12} /> {t.label}
            </button>
          );
        })}
        {edited && (
          <button type="button" className="chm-link" onClick={() => keep(editor, `${g.name}: ${group.title.toLowerCase()} as fitted`, withRings(outfit, k, Object.fromEntries(all.map((n) => [n, restOf(undefined)]))))}>
            <Icon name="chm.reset" size={12} /> As fitted
          </button>
        )}
      </div>
    </div>
  );
}

/** a tint slot's name as the panel says it: a recipe's colour block's (`block1`) "Colour block 1", a part's
 *  (`cloth.collar`) its part's, else its own */
const slotName = (name: string) => /^block\d$/.test(name) ? `Colour block ${name.slice(5)}` : name.startsWith('cloth.') ? name.slice(6).replace(/^./, (c) => c.toUpperCase()) : name;

function Colours({ editor, driver, k }: { editor: HumanEditor; driver: WardrobeDriver; k: number }) {
  const { outfit } = useOutfit();
  const it = outfit.items[k];
  const g = it ? driver.garment(it.garment) : undefined;
  if (!it || !g) return null;
  const names = zoneNames(g.category), most = names.length;
  const count = Math.min(most, it.colours?.count ?? 1);
  const slot = g.tintSlots[0];
  const main: RGB = slot ? (it.tint?.[slot.name] ?? slot.default) : [0.8, 0.8, 0.8];
  const zoneOf = (z: number): RGB => (z === 0 ? main : it.colours?.[ZONE_KEYS[z - 1]] ?? main);
  const setCount = (n: number) => keep(editor, `${g.name}: ${n} colour${n > 1 ? 's' : ''}`, withItem(outfit, k, { colours: n > 1 ? { ...(it.colours ?? {}), count: n } : undefined }));
  const setZone = (z: number, c: RGB) => {
    if (z === 0 && slot) keep(editor, `${g.name}: ${names[0].toLowerCase()} colour`, withItem(outfit, k, { tint: { ...(it.tint ?? {}), [slot.name]: c } }));
    else keep(editor, `${g.name}: ${names[z].toLowerCase()} colour`, withItem(outfit, k, { colours: { ...(it.colours ?? { count }), count, [ZONE_KEYS[z - 1]]: c } }));
  };
  return (
    <div className="chm-wd-colours">
      {most > 1 && (
        <div className="chm-seg" role="radiogroup" aria-label={`${g.name}: how many colours`} title="How many colours: the main, then its trims, its sleeves or legs (a hat's brim, a shoe's sole), a band across it">
          {names.map((_, i) => (
            <button key={i} type="button" role="radio" aria-checked={count === i + 1} className={count === i + 1 ? 'on' : ''} onClick={() => setCount(i + 1)}>{i + 1}</button>
          ))}
        </div>
      )}
      <div className="chm-wd-tints" role="group" aria-label={`${g.name}'s colours`}>
        {names.slice(0, count).map((n, z) => (
          <label key={n} className="chm-wd-tint" title={z === 0 && slot ? `${n} (${slot.class}): the street's palettes colour it by its class` : n}>
            <input type="color" value={rgbCss(zoneOf(z))} aria-label={`${g.name}: ${n}`} onChange={(e) => setZone(z, cssRgb(e.target.value))} />
            <span>{n}</span>
          </label>
        ))}
        {/* (a garment's other tint slots, its own materials': each its colour) */}
        {g.tintSlots.slice(1).map((t) => (
          <label key={t.name} className="chm-wd-tint" title={`${slotName(t.name)} (${t.class})`}>
            <input type="color" value={rgbCss(it.tint?.[t.name] ?? t.default)} aria-label={`${g.name}: ${slotName(t.name)}`}
              onChange={(e) => keep(editor, `${g.name}: ${slotName(t.name).toLowerCase()} colour`, withItem(outfit, k, { tint: { ...(it.tint ?? {}), [t.name]: cssRgb(e.target.value) } }))} />
            <span>{slotName(t.name)}</span>
          </label>
        ))}
      </div>
      {(it.tint || it.colours) && (
        <button type="button" className="chm-link" onClick={() => keep(editor, `${g.name}: its own colours`, withItem(outfit, k, { tint: undefined, colours: undefined }))}><Icon name="chm.reset" size={12} /> As made</button>
      )}
    </div>
  );
}

const ART0: GarmentArt = { image: PRINTS[0].id, side: 'front', x: 0, y: 0, size: 0.16, turn: 0, opacity: 1, tint: [1, 1, 1] };
/** a sleeve's print starts smaller (an upper arm's) */
const ART_SLEEVE_SIZE = 0.08;
const SIDE_NAMES: Record<ArtSide, string> = { front: 'Front', back: 'Back', sleeveL: 'Left sleeve', sleeveR: 'Right sleeve', shoulderL: 'Left shoulder', shoulderR: 'Right shoulder' };
/** a shoulder's print starts as a patch does, its middle under the seam (m: the police flag's, 3.2 cm under it) */
const ART_SHOULDER_Y = -0.042;

/** a worn garment's prints (Kobina, 27 Nov: "add support for back and sleeves"): one a placement, picked in the row
 *  (a dot where one is), each with its own print or image and its place on the cloth */
function Art({ editor, driver, k, places }: { editor: HumanEditor; driver: WardrobeDriver; k: number; places: RingPlace[] }) {
  const { outfit } = useOutfit();
  const [err, setErr] = useState('');
  const it = outfit.items[k];
  const arts = it?.art ?? [];
  const g0 = it ? driver.garment(it.garment) : undefined;
  const sides = g0 ? artSides(g0.category, places.map((p) => p.name)) : (['front'] as ArtSide[]);
  const [pick, setPick] = useState<ArtSide>(() => arts.find((x) => sides.includes(x.side))?.side ?? 'front');
  const g = it ? driver.garment(it.garment) : undefined;
  if (!it || !g) return null;
  const side = sides.includes(pick) ? pick : 'front';
  const a = arts.find((x) => x.side === side);
  const where = SIDE_NAMES[side].toLowerCase();
  /** the list with this placement's print put (or taken off), in the placements' order */
  const withArt = (next: GarmentArt | undefined) => {
    const list = [...arts.filter((x) => x.side !== side), ...(next ? [next] : [])].sort((p, q) => ART_SIDES.indexOf(p.side) - ART_SIDES.indexOf(q.side));
    return withItem(outfit, k, { art: list.length ? list : undefined });
  };
  const put = (label: string, next: GarmentArt | undefined) => keep(editor, `${g.name}: ${label}`, withArt(next));
  const live = (next: GarmentArt) => { void driver.refit(withArt(next)); };
  const shoulder = side.startsWith('shoulder');
  const start: GarmentArt = { ...ART0, side, ...(side.startsWith('sleeve') ? { size: ART_SLEEVE_SIZE } : shoulder ? { size: ART_SLEEVE_SIZE, y: ART_SHOULDER_Y } : {}) };
  const field = (key: 'x' | 'y' | 'size' | 'turn' | 'opacity', label: string, scale: number, min: number, max: number, suffix: string, hint: string, def: number, precision = 1) => a && (
    <ParamField key={`${side}-${key}`} label={label} value={a[key] * scale} def={def * scale} min={min} max={max} step={scale === 1 && key === 'turn' ? 1 : 0.5} precision={precision} suffix={suffix} hint={hint} inset
      onLive={(v) => live({ ...a, [key]: v / scale })} onCommit={(v) => put(`the ${where} print's ${label.toLowerCase()}`, { ...a, [key]: v / scale })}
      onReset={() => put(`the ${where} print's ${label.toLowerCase()}: reset`, { ...a, [key]: def })} />
  );
  const sleeve = side.startsWith('sleeve') || shoulder;
  const spots = artSpots(g.category, side, places);
  const near = (x: number, y: number) => Math.abs(x - y) < 0.004;
  const spotNow = a && spots.find((sp) => near(sp.x, a.x) && near(sp.y, a.y));
  return (
    <div className="chm-wd-art">
      <div className="chm-seg" role="radiogroup" aria-label={`${g.name}: where the print goes`}>
        {sides.map((sd) => {
          const has = arts.some((x) => x.side === sd);
          return (
            <button key={sd} type="button" role="radio" aria-checked={side === sd} className={side === sd ? 'on' : ''} title={has ? `${SIDE_NAMES[sd]}: printed` : `${SIDE_NAMES[sd]}: no print`} onClick={() => setPick(sd)}>
              {has && <span className="chm-wd-dot" aria-hidden />}{SIDE_NAMES[sd]}
            </button>
          );
        })}
      </div>
      <div className="chm-wd-prints" role="radiogroup" aria-label={`${g.name}: the ${where} print`}>
        <button type="button" role="radio" aria-checked={!a} className={!a ? 'on' : ''} onClick={() => put(`no ${where} print`, undefined)}>None</button>
        {PRINTS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={a?.image === p.id} className={a?.image === p.id ? 'on' : ''}
            onClick={() => put(`a ${p.name.toLowerCase()} print on the ${where}`, { ...(a ?? start), image: p.id, tint: a?.tint ?? [1, 1, 1] })}>{p.name}</button>
        ))}
        <label className={`chm-wd-upload${a && !a.image.startsWith('print:') ? ' on' : ''}`} title="An image of your own (PNG, JPEG, WebP): kept small in the outfit">
          <Icon name="chm.picture" size={12} /> Image…
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            smallImage(f).then((url) => { setErr(''); put(`an image print on the ${where}`, { ...(a ?? start), image: url, tint: undefined }); }).catch((x: unknown) => setErr(x instanceof Error ? x.message : String(x)));
          }} />
        </label>
      </div>
      {err && <p className="chm-wd-bad">{err}</p>}
      {spots.length > 0 && (
        <div className="chm-seg" role="radiogroup" aria-label={`${g.name}: the ${where} print's place`}>
          {spots.map((sp) => (
            <button key={sp.id} type="button" role="radio" aria-checked={spotNow === sp} className={spotNow === sp ? 'on' : ''}
              title={sp.id.startsWith('chest') ? `${sp.name}: the wearer's ${sp.id === 'chestL' ? 'left' : 'right'}, a logo's place` : sp.name}
              onClick={() => put(`the ${where} print: ${sp.name.toLowerCase()}`, { ...(a ?? start), x: sp.x, y: sp.y, size: sp.size })}>{sp.name}</button>
          ))}
        </div>
      )}
      {a && (<>
        {field('x', 'Across', 100, sleeve ? -10 : -25, sleeve ? 10 : 25, ' cm', sleeve ? 'Round the arm, front to back' : 'Side to side from the middle', 0)}
        {field('y', 'Up', 100, sleeve ? -30 : -40, sleeve ? 10 : 40, ' cm', shoulder ? 'Along the arm from the shoulder\'s seam: down toward the cuff below 0' : sleeve ? 'Along the arm: up toward the shoulder, down toward the cuff' : 'Up and down from the chest (a bottom\'s thigh, a hat\'s crown)', shoulder ? ART_SHOULDER_Y : 0)}
        {field('size', 'Size', 100, 2, sleeve ? 25 : 50, ' cm', 'Its longer side', sleeve ? ART_SLEEVE_SIZE : ART0.size)}
        {field('turn', 'Turn', 1, -180, 180, '°', 'Turned on the cloth', 0, 0)}
        {field('opacity', 'Opacity', 100, 0, 100, ' %', 'See-through to solid', 1, 0)}
        {a.tint && (
          <label className="chm-wd-tint" title="The print's colour">
            <input type="color" value={rgbCss(a.tint)} aria-label={`The ${where} print's colour`} onChange={(e) => put(`the ${where} print's colour`, { ...a, tint: cssRgb(e.target.value) })} />
            <span>Print colour</span>
          </label>
        )}
      </>)}
    </div>
  );
}

/** a worn garment's fabric (Kobina, 25 Nov: "how do I change fabric?"): the library's swatches, as made until one is
 *  picked, and its weave's size on this wearer; the editor's look alone (drawn at once, nothing made again) */
function fabricItems(editor: HumanEditor, driver: WardrobeDriver, k: number, it: OutfitItem): Items {
  const g = driver.garment(it.garment);
  if (!g?.fabric) return [];
  const made = keyOfFabric(g.fabric), main = g.tintSlots[0];
  const tint = rgbCss((main && it.tint?.[main.name]) ?? main?.default ?? [0.62, 0.62, 0.6]);
  return [
    custom(`fabric-${k}-${it.garment}`, () => <FabricPicker value={it.fabric ?? made} tint={tint} scale={it.fabricScale ?? 1} none={null}
      onPick={(v) => keep(editor, `${g.name}: fabric`, withItem(outfitNow(), k, { fabric: v === made ? undefined : v, fabricColours: undefined }))} />),
    // (a fabric in its own colours: each colour its picker)
    custom(`fabric-colours-${k}-${it.garment}-${it.fabric ?? made}`, () => (
      <FabricColours name={offersNow().find((o) => o.key === (it.fabric ?? made))?.f.name ?? ''} value={it.fabricColours} made={it.fabric === undefined ? g.fabric?.colours : undefined}
        onChange={(c) => keep(editor, `${g.name}: fabric colours`, withItem(outfitNow(), k, { fabricColours: c }))} />
    )),
    slider('Weave size', it.fabricScale ?? 1, [0.2, 3, 0.01], (v) => keep(editor, `${g.name}: weave size`, withItem(outfitNow(), k, { fabricScale: Math.abs(v - 1) < 0.005 ? undefined : Math.round(v * 100) / 100 }), false),
      { key: `fabric-scale-${k}`, history: `${g.name}: weave size`, hint: 'The weave finer (under 1) or coarser than the fabric\'s real size: each swatch is 4 cm of the cloth as drawn' }),
    (it.fabric !== undefined || it.fabricScale !== undefined || it.fabricColours !== undefined) && buttons(button('Fabric as made', () => keep(editor, `${g.name}: fabric as made`, withItem(outfitNow(), k, { fabric: undefined, fabricScale: undefined, fabricColours: undefined })), { title: 'Back to the fabric it was made in, at its own size and colours' })),
  ];
}

/** a worn garment's sections, collapsible: its colours, print, its fabric, tuck, the whole garment and each opening
 *  (its cloth's stiffness, weight and wrinkles: the Garment tab's Physics, PhysicsView) */
export function wornSections(editor: HumanEditor, driver: WardrobeDriver, k: number, it: OutfitItem, places: Record<string, RingPlace[]>): Items {
  const g = driver.garment(it.garment);
  if (!g) return [];
  const key = `${it.slot}-${g.id}`;
  // (a placed shoe, the drive's model as made: its fit at the age stops, no colours, cloth or rings)
  if (g.placed) {
    return [section('Shoe fit', [custom(`shoe-fit-${key}`, () => <ShoeFitFields editor={editor} driver={driver} />)],
      { open: true, key: `shoe-fit-${key}`, hint: 'Its fit at each age stop: its size, place and turn, the foot\'s stance in it and the toes\' squeeze; the picture\'s handles; saved for every stop' })];
  }
  const spec = categorySpec(g.category);
  const groups = ringGroups(places[g.id]?.map((p) => p.name) ?? ['whole']);
  return [
    g.tintSlots.length > 0 && section('Colours', [custom(`colours-${key}`, () => <Colours editor={editor} driver={driver} k={k} />)], { open: true, key: `colours-${key}`, hint: 'How many colours, and each one' }),
    artFor(g.category) && section(`Print${it.art?.length ? ` · ${it.art.length}` : ''}`, [custom(`art-${key}`, () => <Art editor={editor} driver={driver} k={k} places={places[g.id] ?? []} />)],
      { open: !!it.art?.length, key: `art-${key}`, hint: 'Prints on its front, its back and each sleeve: the Wardrobe\'s, or an image of your own' }),
    g.fabric && section(`Fabric${it.fabric !== undefined || it.fabricScale !== undefined || it.fabricColours !== undefined ? ' · edited' : ''}`, fabricItems(editor, driver, k, it),
      { open: true, key: `cloth-${key}`, hint: 'Its fabric and its weave\'s size (how its cloth bends, weighs and wrinkles: the Physics tab)' }),
    spec.tuckable && g.options.tuckable && custom(`tuck-${key}`, () => (
      <label className="switch-row mdl-sw" title={`Tucked into what is worn under it on ${it.slot}: the hem goes inside the waistband (the garment's own default: ${g.options.defaultTucked ? 'tucked' : 'out'})`}>
        <span><Icon name="chm.tuck" size={12} /> Tucked in</span>
        <button type="button" role="switch" aria-checked={!!it.tucked} className={`sw${it.tucked ? ' on' : ''}`}
          onClick={() => keep(editor, `${g.name}: ${it.tucked ? 'untucked' : 'tucked in'}`, withItem(outfitNow(), k, { tucked: !it.tucked }))}><i /></button>
      </label>
    )),
    ...groups.map((rg) => section(`${rg.title}${rg.rings.some((n) => it.rings?.[n]) ? ' · edited' : ''}`, [custom(`ring-${key}-${rg.key}`, () => <RingFields editor={editor} driver={driver} k={k} group={rg} />)],
      { key: `ring-${key}-${rg.key}`, hint: rg.hint, open: false })),
  ];
}

/** the outfit now (outside a render) */
export function outfitNow(): Outfit { const d = useHuman.getState().dna; return d ? outfitOf(d) : { items: [] }; }

/** the picture's handles for the ring the panel edits (gizmo.ts), while one is chosen */
export function CanvasGizmo({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const ring = useWardrobe((s) => s.ring);
  useEffect(() => {
    const st = editor.stage;
    if (!ring || !st) return;
    const rings = ring.rings ?? [ring.ring];
    const k = () => outfitNow().items.findIndex((i) => i.garment === ring.garment);
    const state = () => {
      const places = useWardrobe.getState().places[ring.garment], it = outfitNow().items[k()];
      return places && it ? { places, edits: it.rings ?? {} } : null;
    };
    const g = driver.garment(ring.garment);
    const z = new RingGizmo(st, rings, ring.tool ?? 'move', state,
      (edits) => { const o = outfitNow(), i = k(); if (i >= 0) void driver.refit(withRings(o, i, edits)); },
      (edits, what) => { const o = outfitNow(), i = k(); if (i >= 0) keep(editor, `${g?.name ?? 'The garment'}: ${what} in the picture`, withRings(o, i, edits)); });
    st.panelTool = z;
    const un = [useHuman.subscribe((s, p) => { if (s.dna !== p.dna) z.update(); }), useWardrobe.subscribe((s, p) => { if (s.places !== p.places) z.update(); })];
    return () => { for (const u of un) u(); if (st.panelTool === z) st.panelTool = null; z.dispose(); };
  }, [ring, editor, driver]);
  return null;
}

/** a layer's row, collapsible (all closed at first): its head the layer's name and what is worn on it, its body its
 *  garments' pickers; a press or the focus anywhere on it picks it (its settings shown in the Garment tab's Outfit
 *  settings) */
function LayerRow({ editor, driver, slot, title, hint, worn, picked, open }: {
  editor: HumanEditor; driver: WardrobeDriver; slot: LayerSlot; title: string; hint: string; worn: string[]; picked: boolean; open: boolean;
}) {
  const parts = stacks(slot) ? ['top', 'bottom'] : [null];
  const id = `chm-wd-layer-${slot}`;
  return (
    <div role="group" aria-label={`The ${title.toLowerCase()} layer`} aria-current={picked || undefined} className={`chm-wd-layer${picked ? ' on' : ''}${open ? ' open' : ''}`}
      onPointerDownCapture={(e) => { if (e.currentTarget.contains(e.target as Node)) pickLayer(slot); }} onFocusCapture={() => { if (useGarmentTab.getState().layer !== slot) pickLayer(slot); }}>
      <button type="button" className="chm-wd-layer-head" aria-expanded={open} aria-controls={id} onClick={() => toggleLayer(slot)}
        title={`${hint}. ${open ? 'Close' : 'Open'} its pickers; its garments' settings are in the Garment tab's Outfit settings`}>
        <Icon name="chevronDown" size={12} className="chm-wd-layer-chev" />
        <b>{title}</b>
        <span>{worn.length ? worn.join(' · ') : 'nothing worn'}</span>
      </button>
      {open && (
        <div id={id} className="chm-wd-layer-body">
          {slot === BASE_LAYER_SLOT && <PantsSwitch editor={editor} driver={driver} />}
          {parts.map((part) => <Picker key={part ?? ''} editor={editor} driver={driver} slot={slot} part={part} />)}
        </div>
      )}
    </div>
  );
}

/** a base garment's bottom in the outfit (briefs, a bikini's): the pants are not worn under it */
const baseBottom = (o: Outfit, driver: WardrobeDriver) => o.items.some((i) => i.slot === BASE_LAYER_SLOT && fillsOf(driver.garment(i.garment)?.category ?? 'base.top').includes('bottom'));

/** the adults' pants (stage.ts setPants, baseLayer.ts PANTS): plain knit boxer shorts worn by default, taken off here
 *  (one undo step); drawn only where something of them shows, and none under briefs or a bikini bottom (Kobina's
 *  26 Nov) */
function PantsSwitch({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const { dna, outfit } = useOutfit();
  if (!dna) return null;
  const on = pantsWorn(dna), under = baseBottom(outfit, driver);
  return (
    <Toggle label={`Pants${under ? ' (not under the base bottom)' : ''}`} value={on}
      title="Plain knit boxer shorts under everything, worn by default: not drawn while trousers or shorts hide all of them, and none under briefs or a bikini bottom"
      onChange={(v) => { void editor.commit(v ? 'Put the pants on' : 'Take the pants off', { ...dna, wardrobe: wardrobeOf(dna, outfit, v) }); }} />
  );
}

function OutfitView({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const { dna, outfit } = useOutfit();
  const library = useWardrobe((s) => s.library);
  const issues = useWardrobe((s) => s.outfitIssues);
  const fitIssues = useWardrobe((s) => s.fitIssues);
  const switches = useWardrobe((s) => s.switches);
  const layer = useGarmentTab((s) => s.layer);
  const openLayers = useGarmentTab((s) => s.openLayers);
  if (!dna) return null;
  const minor = baseLayerRequired(dna.body.age);
  const lib = (id: string) => driver.garment(id);
  // (the outfit's items not worn on this body: validateOutfit's drops, kept in the outfit; said so in their row's head)
  const dropped = new Set(issues.filter((i) => i.item >= 0 && i.code !== 'tint').map((i) => i.item));
  // (each garment worn at this age as its band's version or a stand-in, or none: said once, versions.ts)
  const swapped = new Map(switches.map((s) => [s.item, s]));
  const versions = switches.filter((s) => s.how === 'version');
  /** an issue in the window's words: the garments by their names */
  const named = (m: string) => m.replace(/\b(?:artist|fixture|imported|drive|bespoke)\/[A-Za-z0-9/._-]+/g, (id) => lib(id)?.name ?? id);
  const items: Items = [
    custom('status', () => <Status driver={driver} />),
    !library && note('Loading the library…', { inline: true }),
    versions.length > 0 && note(`At ${Math.round(dna.body.age)} the outfit is worn in its ${bandOf(dna.body.age) ?? 'infant'} versions: ${versions.map((s) => plainName(lib(s.from)?.name ?? s.from)).join(', ')}. The garments chosen come back with their age.`, { inline: true, key: 'versions' }),
    ...switches.filter((s) => s.how !== 'version').map((s) => note(`${s.message}. Kept in the outfit: it comes back with its age.`, { tone: 'warn', inline: true, key: `switch-${s.item}` })),
    ...issues.filter((i) => i.code !== 'base-locked' && !swapped.has(i.item)).map((i, n) => note(`${named(i.message)}${i.code === 'band' ? ': kept in the outfit, not worn at this age' : ''}`, { tone: 'warn', inline: true, key: `issue-${n}` })),
    ...fitIssues.map((m, n) => note(m, { tone: 'warn', inline: true, key: `fit-issue-${n}` })),
    library && custom('layers', () => (
      <div className="chm-wd-layers" role="list" aria-label="The layers, skin outwards">
        {SLOTS.map((s) => (
          <div role="listitem" key={s.slot}>
            {s.slot === BASE_LAYER_SLOT && minor
              ? (
                <p className="chm-wd-lock" title="Under 18 the base layer is always worn, in the editor and in the game: every garment goes over it (W12)">
                  <Icon name="chm.lock" size={13} /> <b>Base layer</b> · always worn under 18
                </p>
              )
              : <LayerRow editor={editor} driver={driver} slot={s.slot} title={s.title} hint={s.hint} picked={layer === s.slot} open={openLayers.includes(s.slot)}
                worn={[...(s.slot === BASE_LAYER_SLOT && pantsWorn(dna) && !baseBottom(outfit, driver) ? ['Pants'] : []),
                  ...outfit.items.flatMap((i, k) => (i.slot === s.slot ? [`${lib(swapped.get(k)?.to ?? i.garment)?.name ?? i.garment}${dropped.has(k) ? ' (not worn)' : ''}`] : []))]} />}
          </div>
        ))}
      </div>
    )),
    outfit.items.length > 0 && custom('clear', () => (
      <button type="button" className="chm-link" onClick={() => keep(editor, 'Take off everything', { items: [] })}><Icon name="chm.clear" size={12} /> Take off everything{minor ? ' (the base layer stays)' : pantsWorn(dna) ? ' (the pants stay: their switch is in Base)' : ''}</button>
    )),
    note('Pick a layer to set its garments (their colours, print, tuck and rings) in the Garment tab on the right; how their cloth moves is its Physics tab. The outfit is saved with the character: it is fitted again to the body each time the body changes, at any age the garments are made for.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- the Fit view: each garment's numbers, and the overlays
export function OverlayControls() {
  const o = useWardrobe((s) => s.overlays);
  const put = (patch: Partial<typeof o>) => useWardrobe.setState({ overlays: { ...o, ...patch } });
  const colours: [GarmentColour, string, string, string][] = [
    ['material', 'Materials', 'chm.wardrobe', 'The garments as made, tinted'],
    ['strain', 'Strain', 'chm.strain', 'The fit\'s stretch a triangle: cool at rest, yellow past 0.25 (a warning), red past 0.5 (a failure)'],
    ['rigid', 'Rigid', 'chm.rigid', 'The rigid groups (buttons, soles, a brim), each its own colour; the cloth grey'],
  ];
  return (<>
    <span className="fmod-tools" role="radiogroup" aria-label="The garments' colours">
      {colours.map(([id, label, icon, hint]) => (
        <button key={id} type="button" role="radio" aria-checked={o.colour === id} className={o.colour === id ? 'on' : ''} title={hint} onClick={() => put({ colour: id })}>
          <Icon name={icon} size={13} /> {label}
        </button>
      ))}
    </span>
    <button type="button" className={`tool ${o.dots ? 'tool-active' : ''}`} aria-pressed={o.dots} title="Penetration: the garment's vertices inside the skin, as red dots over everything" onClick={() => put({ dots: !o.dots })}><Icon name="chm.dots" /></button>
    <button type="button" className={`tool ${o.hidden ? 'tool-active' : ''}`} aria-pressed={o.hidden} title="Hidden regions: the body's skin the outfit hides, tinted, with the garments see-through" onClick={() => put({ hidden: !o.hidden })}><Icon name="chm.hidden" /></button>
  </>);
}

/** how a garment sits: its one-time drape (settle.rs), worked out with the fit and kept; nothing of it runs after */
function DrapeItems(editor: HumanEditor, worn: readonly { id: string; name: string }[], outfit: Outfit): Items {
  const library = useWardrobe.getState().library;
  const lib = (id: string) => library?.find((g) => g.id === id);
  const can = worn.filter((w) => liveCategory(lib(w.id)?.category ?? '') && outfit.items.some((i) => i.garment === w.id));
  if (!can.length) return [];
  const all = (d: GarmentDrape | null) => keep(editor, d ? 'Clothes draped' : 'Clothes as fitted', drapedOutfit(outfitNow(), d, lib));
  return [
    group('Drape the clothes', [
      buttons(
        button('Drape all', () => all(DRAPED), { title: 'Every garment hung once on this body and kept so: it falls from where the body carries it, with a little room' }),
        button('As fitted', () => all(null), { title: 'Every garment back to its fitted shape' })),
      note('Worked out once, with the fit, and kept with the character. Nothing is simulated while the person moves.', { inline: true, key: 'drape-note' }),
    ], { key: 'drape-all', open: true }),
    ...can.map((w) => {
      const k = outfit.items.findIndex((i) => i.garment === w.id), d = outfit.items[k].drape;
      const put = (what: string, patch: Partial<GarmentDrape>) => {
        const n = outfitNow().items.findIndex((i) => i.garment === w.id);
        if (n < 0) return;
        const to = { fall: 0, room: 0, soft: SETTLE_SOFT, ...outfitNow().items[n].drape, ...patch };
        keep(editor, `${w.name}: ${what}`, withItem(outfitNow(), n, { drape: drapes(to) ? to : undefined }), false);
      };
      const label = (what: string) => `${w.name}: ${what}`;
      return group(`${w.name}${d ? ' · draped' : ''}`, [
        slider('Fall', Math.round((d?.fall ?? 0) * 100), [0, 100, 1], (v) => put('fall', { fall: v / 100 }),
          { key: `drape-fall-${w.id}`, history: label('fall'), suffix: ' %', hint: 'How far it hangs from where the body carries it: 0 as fitted, following the body under it; 100 % hanging free' }),
        slider('Room', Math.round((d?.room ?? 0) * 1000), [ROOM_RANGE[0] * 1000, ROOM_RANGE[1] * 1000, 1], (v) => put('room', { room: v / 1000 }),
          { key: `drape-room-${w.id}`, history: label('room'), suffix: ' mm', hint: 'How much looser (or, under 0, closer) it stands off the body than it was made' }),
        (d?.fall ?? 0) > 0 && slider('Softness', Math.round((d?.soft ?? SETTLE_SOFT) * 100), [0, 100, 1], (v) => put('softness', { soft: v / 100 }),
          { key: `drape-soft-${w.id}`, history: label('softness'), suffix: ' %', hint: 'How easily it folds as it falls: 0 a canvas, 100 % a fine crepe' }),
        d && buttons(button('As fitted', () => keep(editor, label('as fitted'), withItem(outfitNow(), k, { drape: undefined })), { title: 'This garment back to its fitted shape' })),
      ], { key: `drape-${w.id}`, open: true });
    }),
  ];
}

export function FitView({ editor }: { editor: HumanEditor }) {
  const worn = useWardrobe((s) => s.worn);
  const { outfit } = useOutfit();
  const ms = useWardrobe((s) => s.ms);
  const items: Items = [
    custom('overlays', () => <div className="chm-wd-overlays"><OverlayControls /></div>),
    !worn.length && note('Nothing worn yet: the numbers are each garment\'s fit to this body.', { inline: true }),
    ...DrapeItems(editor, worn, outfit),
    ...worn.map((w) => {
      const r = w.report ?? {};
      const placed = 'tipError' in r;
      const pen = typeof r.penetration === 'number' ? r.penetration : null;
      const fail = typeof r.fitStrainFailArea === 'number' ? r.fitStrainFailArea : null;
      const warn = typeof r.fitStrainWarnArea === 'number' ? r.fitStrainWarnArea : null;
      const rigid = typeof r.rigidRms === 'number' ? r.rigidRms : null;
      const bad = (pen ?? 0) > 0.005 || (fail ?? 0) > 0.005 || (rigid ?? 0) > 0.0005;
      return group(`${w.name}${bad ? ' · over a gate' : ''}`, placed ? [
        row('Scale', typeof r.scale === 'number' ? `${(r.scale * 100).toFixed(1)} %` : '–'),
        row('Temples', Array.isArray(r.tipError) ? `${(r.tipError as number[]).map((x) => (x * 1000).toFixed(1)).join(' / ')} mm from the ears` : '–'),
      ] : [
        row('Inside the skin', <span className={(pen ?? 0) > 0.005 ? 'chm-wd-bad' : ''} title="§14: at most 0.5 % of the vertices at rest">{pct(pen)}</span>),
        row('Strain past 0.5', <span className={(fail ?? 0) > 0.005 ? 'chm-wd-bad' : ''} title="§14: at most 0.5 % of the area; past 0.25 warns">{pct(fail)} of the area</span>),
        row('Strain past 0.25', `${pct(warn)} of the area`),
        row('Rigid RMS', <span className={(rigid ?? 0) > 0.0005 ? 'chm-wd-bad' : ''} title="§14: the rigid groups' shape kept to 0.5 mm">{mm(rigid)}</span>),
        row('Deepest', mm(r.deepest)),
      ], { key: `fit-${w.id}` });
    }),
    worn.length > 0 && note(`Fitted in ${Math.round(ms)} ms in the wardrobe's worker. The gates are §14's: penetration ≤ 0.5 % at rest, strain past 0.5 on ≤ 0.5 % of the area, rigid groups within 0.5 mm.`, { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- the Physics view (Kobina, 26 Nov: "make a new c tab in the garment d tab for these settings so they're not
// repeated"): the live cloth (ADR-0043) on or off, dropped again, its state; each worn garment's cloth: its stiffness,
// its weight and its wrinkles, its fabric's until set (the driver's ClothRow). The outfit's items keep them; the garment
// in hand in Make keeps its own for the session (a top's stiffness is its recipe's, made again when it rests). The wind
// is the status bar's.
/** the cloth's pins by hand: the outfit item's, or the garment in hand's */
function putCloth(editor: HumanEditor, r: ClothRow, what: string, edit: { pins?: GarmentPin[]; carry?: { opening: boolean; rest: boolean } }): void {
  // (the same as made kept as not given: so the item follows what Make saved with the garment; none of the saved pins
  // kept as [], so they stay taken away)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const patch: { pins?: GarmentPin[]; carry?: { opening: boolean; rest: boolean } } = {};
  if ('pins' in edit) patch.pins = !edit.pins || same(edit.pins, r.made.pins) || (!edit.pins.length && !r.made.pins.length) ? undefined : edit.pins;
  if ('carry' in edit) patch.carry = !edit.carry || same(edit.carry, r.made.carry) ? undefined : edit.carry;
  if (r.inHand) { putMadeCloth(patch, `${r.name}: ${what}`); return; }
  const k = outfitNow().items.findIndex((i) => i.garment === r.id);
  if (k >= 0) keep(editor, `${r.name}: ${what}`, withItem(outfitNow(), k, patch));
}

/** a click of the pin tool on a garment: a pin there, or the cloth freed there */
function pinAt(editor: HumanEditor, driver: WardrobeDriver, h: GarmentHit): void {
  const r = useWardrobe.getState().cloth[h.i], g = driver.fittedAt(h.i), { mode, size } = usePins.getState();
  if (!r?.live || !g || mode === 'off') return;
  const pins = pinsAfter(g, r.pins, h.uv, size, mode);
  putCloth(editor, r, pins.length > r.pins.length ? (mode === 'pin' ? 'a pin' : 'the cloth freed') : 'a pin taken away', { pins });
}

/** the pin tool in the picture while Pin or Unpin is chosen, and the pins shown while the Physics tab is (and wanted) */
function PinPicture({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const mode = usePins((p) => p.mode), show = usePins((p) => p.show);
  useEffect(() => {
    const st = editor.stage;
    if (!st || mode === 'off') return;
    const z = new PinTool(st, (ray) => driver.hitGarment(ray), () => {
      const p = usePins.getState();
      return { mode: p.mode === 'unpin' ? 'unpin' : 'pin', size: p.size };
    }, (h) => pinAt(editor, driver, h));
    st.panelTool = z;
    // (its size from the keys while pinning, as Clay's brushes': [ smaller, ] larger; the ring follows at once)
    const key = (e: KeyboardEvent) => {
      if ((e.key !== '[' && e.key !== ']') || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '')) return;
      e.preventDefault();
      e.stopPropagation();
      usePins.setState({ size: pinSizeStep(usePins.getState().size, e.key === ']' ? 1 : -1) });
    };
    addEventListener('keydown', key, true);
    const off = usePins.subscribe((p, q) => { if (p.size !== q.size) z.refresh(); });
    return () => { removeEventListener('keydown', key, true); off(); if (st.panelTool === z) st.panelTool = null; z.dispose(); };
  }, [editor, driver, mode]);
  // (shown while the tab is; the tool put away when it goes)
  useEffect(() => { driver.setPinsShown(show || mode !== 'off'); }, [driver, show, mode]);
  useEffect(() => () => { driver.setPinsShown(false); usePins.setState({ mode: 'off' }); }, [driver]);
  return null;
}

const PIN_MODES = [
  { id: 'off', label: 'Off', title: 'The picture as ever: a drag turns the view' },
  { id: 'pin', label: 'Pin', title: 'A click on a garment pins its cloth there: carried with the body, as the rules\' pins are' },
  { id: 'unpin', label: 'Unpin', title: 'A click on a pin by hand takes it away; elsewhere it frees the cloth the rules carry there' },
] as const;

export function PhysicsView({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const live = useLive();
  const rows = useWardrobe((s) => s.cloth);
  const pinUi = usePins();
  // (the garment in hand's: its recipe's stiffness, a top's, and the session's cloth)
  const recipe = useMake((s) => s.recipe);
  useMadeCloth();
  const sim = rows.filter((r) => r.live).length;
  const status = !live.on ? 'Off: each garment drawn as fitted (and draped once, in the Fit tab), moving with the body\'s skin.'
    : live.state === 'error' ? `The cloth stopped: ${live.error}` : live.state === 'making' ? 'Making the cloth…'
      : !rows.length ? 'Nothing worn.' : live.state === 'off' || !sim ? 'Nothing worn that hangs: shoes, hats and glasses stay as fitted.'
        : `${live.state === 'settled' ? 'Settled' : 'Moving'} · ${live.free.toLocaleString()} points · ${live.ms.toFixed(1)} ms a 60th of a second`;
  const garment = (r: ClothRow, n: number) => {
    const k = outfitNow().items.findIndex((i) => i.garment === r.id);
    if (!r.inHand && k < 0) return null;
    const bodice = r.inHand && r.remade ? madeStiffness() : null;
    void recipe;
    const now = { ...r.now, ...(bodice !== null ? { stiffness: bodice } : {}) };
    const made = useMadeCloth.getState();
    const edited = (['stiffness', 'weight', 'wrinkles'] as const).some((x) => (r.inHand ? made[x] : outfitNow().items[k]?.[x]) !== undefined);
    const label = (what: string) => `${r.name}: ${what}`;
    /** an edit: the outfit item's, or the garment in hand's */
    const put = (what: string, patch: { stiffness?: number; weight?: number; wrinkles?: number }) => {
      if (r.inHand) {
        if (patch.stiffness !== undefined && r.remade) setMadeStiffness(driver, patch.stiffness);
        const { stiffness, ...rest } = patch;
        putMadeCloth(r.remade ? rest : { ...rest, ...(stiffness !== undefined ? { stiffness } : {}) }, null);
      } else keep(editor, label(what), withItem(outfitNow(), k, patch), false);
    };
    const asMade = () => {
      if (r.inHand) { putMadeCloth({ stiffness: undefined, weight: undefined, wrinkles: undefined }, label('cloth as made')); return; }
      keep(editor, label('cloth as made'), withItem(outfitNow(), k, { stiffness: undefined, weight: undefined, wrinkles: undefined }));
    };
    const fabric = r.fabric ? offersNow().find((o) => o.key === r.fabric)?.title ?? r.fabric : null;
    const from = r.saved ? 'as saved with it in Make' : fabric ? `its fabric's (${fabric})` : r.remade ? 'its recipe\'s' : 'its kind\'s';
    // (its rules and pins its own, over what Make saved with it)
    const it = k >= 0 ? outfitNow().items[k] : undefined, ownHold = !r.inHand && r.saved && (it?.pins !== undefined || it?.carry !== undefined);
    const savedPins = !r.inHand && it?.pins === undefined && r.made.pins.length > 0;
    return group(`${r.name}${r.inHand ? ' · in hand' : ''}${edited ? ' · edited' : ''}`, [
      r.live && slider('Stiffness', now.stiffness, [0, 1, 0.01], (v) => put('stiffness', { stiffness: Math.round(v * 100) / 100 }),
        { key: `phys-stiff-${n}`, history: label('stiffness'), hint: `How its cloth bends: 0 soft as a fine jersey or a crepe, 0.3 a jersey, 0.5 a shirting, 0.75 a denim, 1 stiff as a canvas. ${r.remade ? 'A top is also made again on this body when it rests. ' : ''}As made: ${r.made.stiffness.toFixed(2)}, ${from}` }),
      r.live && slider('Weight', Math.round(now.weight), [WEIGHT_RANGE[0], WEIGHT_RANGE[1], 5], (v) => put('weight', { weight: Math.round(v) }),
        { key: `phys-weight-${n}`, history: label('weight'), suffix: ' g/m²', hint: `How heavy its cloth is, grams a square metre: a voile 60, a shirting 120, a jersey 170, a sweat 300, a denim 390, a coat's wool 450. Heavier hangs straighter, swings longer and the wind takes it less. As made: ${Math.round(r.made.weight)}, ${from}` }),
      slider('Wrinkles', now.wrinkles, [0, 2, 0.05], (v) => put('wrinkles', { wrinkles: Math.round(v * 100) / 100 }),
        { key: `phys-wrinkles-${n}`, history: label('wrinkles'), hint: 'Its creases: where its cloth is pushed together (at the elbows, the knees, the waist, as it moves and settles) and a little everywhere, and a made garment\'s folds at its joints. 0 none, 1 as made, 2 twice' }),
      !r.live && note('Not moved as cloth: it keeps its fitted shape.', { inline: true, key: `phys-still-${n}` }),
      edited && buttons(button('As made', asMade, { title: `Its cloth as made: ${from}` })),
      r.inHand && note('Saved with the garment when Make saves it: worn from the Outfit, it starts from these.', { inline: true, key: `phys-keep-${n}` }),
      r.live && section('Carried', [
        r.opening && toggle(`At its ${r.opening}`, r.carry.opening, (on) => putCloth(editor, r, on ? `carried at its ${r.opening}` : `not carried at its ${r.opening}`, { carry: { ...r.carry, opening: on } }),
          { key: `phys-open-${n}`, hint: `Its ${r.opening}'s band carried where it sits on the body (${r.opening === 'neckline' ? 'round the neck and over the shoulders' : 'round the waist'}), and a ${r.opening === 'neckline' ? 'collar\'s stand' : 'waistband'} sewn there whole, as stiff as it is. Off: it hangs from the rest alone, or falls` }),
        toggle('Where it rests on the body', r.carry.rest, (on) => putCloth(editor, r, on ? 'carried where it rests' : 'not carried where it rests', { carry: { ...r.carry, rest: on } }),
          { key: `phys-rest-${n}`, hint: 'Its cloth carried where it lies on the body facing up (the tops of the shoulders, a ledge of the hips). Off: it slides there as it will' }),
        row('Pins by hand', `${pinCount(r.pins)}${savedPins ? ', as saved' : ''}`, { key: `phys-pins-${n}` }),
        (r.pins.length > 0 || ownHold) && buttons(
          r.pins.length > 0 && button('Clear pins', () => putCloth(editor, r, 'pins cleared', { pins: [] }), { title: 'Its pins by hand and its freed spots taken away: carried by the rules alone' }),
          ownHold && button('As saved', () => putCloth(editor, r, 'holds and pins as saved', { pins: undefined, carry: undefined }), { title: 'Its rules and pins as Make saved them with the garment' })),
        !r.carry.opening && !r.carry.rest && !r.pins.some((p) => !p.off) && note('Nothing carries it: it is held at a few points of its top, so it does not fall away.', { inline: true, key: `phys-none-${n}` }),
      ], { key: `phys-carry-${r.id}` }),
    ], { key: `phys-${r.id}`, open: true });
  };
  const items: Items = [
    group('The cloth', [
      toggle('Cloth physics', live.on, (on) => useLive.setState({ on }), { hint: 'A look at the cloth moving, in this window only: off unless you turn it on, and never in the game, whose clothes are draped once (the Fit tab). The clothes hang from where the body carries them (a top from the shoulders, a bottom from the waist), fall under their weight, swing as the body moves and blow in the wind, every garment the same way. Off: each garment as fitted' }),
      buttons(button(<><Icon name="chm.reset" size={12} /> Drape again</>, () => driver.drapeAgain(), { title: 'The clothes back as fitted, to fall and settle again' })),
      note(status, { inline: true, tone: live.state === 'error' ? 'warn' : undefined, key: 'phys-status' }),
    ], { key: 'phys-cloth', open: true }),
    live.on && rows.some((r) => r.live) && group('Pins', [
      custom('pin-mode', () => (
        <div className="chm-seg" role="radiogroup" aria-label="The pin tool">
          {PIN_MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={pinUi.mode === m.id} className={pinUi.mode === m.id ? 'on' : ''} title={m.title}
              onClick={() => usePins.setState({ mode: m.id })}>
              {m.id !== 'off' && <Icon name={m.id === 'pin' ? 'chm.pin' : 'chm.unpin'} size={12} />}<span>{m.label}</span>
            </button>
          ))}
        </div>
      )),
      // (the tool's, not the character's: no undo step, as Clay's brushes' sizes)
      custom('pin-size', () => <ScrubField label="Pin size" value={Math.round(pinUi.size * 1000) / 10} min={1} max={15} step={0.5} suffix=" cm" history={false}
        hint="The radius a click pins or frees, on the cloth. While pinning, [ makes it smaller and ] larger" onChange={(v) => usePins.setState({ size: v / 100 })} />),
      toggle('Show pins', pinUi.show, (show) => usePins.setState({ show }), { key: 'pin-show', hint: 'The points of cloth carried, as dots on the garments: light blue by the rules, orange by hand (always shown while pinning)' }),
      note(pinUi.mode === 'off' ? 'Pin or Unpin, then click a garment. The cloth falls again from its new pins.' : `Click a garment to ${pinUi.mode === 'pin' ? 'pin it' : 'take a pin away, or free the cloth there'}: one undo step a click. [ and ] make the pin smaller or larger. Drag off the clothes, or hold ⌥, to turn the view.`, { inline: true, key: 'pin-how' }),
    ], { key: 'phys-pins', open: true }),
    ...rows.map(garment),
    !rows.length && note('Nothing worn yet: each garment\'s stiffness, weight and wrinkles are set here.', { inline: true }),
    note('The wind, for the hair and the clothes: its switch and its speed are in the status bar.', { tone: 'tip' }),
  ];
  return <><PinPicture editor={editor} driver={driver} /><Panel body items={items} /></>;
}

/** how many pins by hand, and freed spots */
function pinCount(pins: readonly GarmentPin[]): string {
  const on = pins.filter((p) => !p.off).length, off = pins.length - on;
  if (!pins.length) return 'none';
  return [on && `${on} pin${on > 1 ? 's' : ''}`, off && `${off} freed`].filter(Boolean).join(', ');
}

// ---- the tab
export function WardrobePanel({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  // (the view in hand is the Garment tab's to follow: GarmentPanel.tsx; the Fit is its own since ADR-0041)
  const tab = useGarmentTab((s) => s.wardrobeTab);
  const setTab = (t: WardrobeTab) => useGarmentTab.setState({ wardrobeTab: t });
  const tabs: CompactTab[] = [
    { id: 'outfit', label: 'Outfit', icon: <Icon name="chm.wardrobe" size={12} />, title: 'What the character wears, a garment a slot', content: <OutfitView editor={editor} driver={driver} /> },
    { id: 'make', label: 'Make', icon: <Icon name="chm.bake" size={12} />, title: 'Make a garment from a block: its shape, its parts and its fabric, made again as you change them and worn at once', content: <MakePanel editor={editor} driver={driver} /> },
    { id: 'import', label: 'Import', icon: <Icon name="chm.importer" size={12} />, title: 'Bring a garment in: read, align, detect, compute, try on, package', content: <ImporterPanel editor={editor} driver={driver} /> },
    { id: 'jewellery', label: 'Jewellery', icon: <Icon name="chm.jewellery" size={12} />, title: 'Rings, bracelets, earrings, piercings and chains, a place on the body each, worn as made', content: <JewelleryPanel editor={editor} driver={driver} /> },
    { id: 'uniforms', label: 'Uniforms', icon: <Icon name="chm.uniform" size={12} />, title: 'A service\'s or a trade\'s outfits (the Ghana police\'s first), each style worn whole in the colour picked', content: <UniformsPanel editor={editor} driver={driver} /> },
  ];
  // (in a project: what it has files for, and nothing that is packed by this repository's own tools)
  const has = project().id ? tabs.filter((t) => t.id === 'outfit') : tabs;
  return <CompactTabbedView tabs={has} activeId={has.some((t) => t.id === tab) ? tab : 'outfit'} onActiveChange={(id) => setTab(id as WardrobeTab)} ariaLabel="Wardrobe" className="chm-preset-tabs" />;
}

// ---- the top bar while the Wardrobe is in hand
export function WardrobeOptions() {
  const n = useWardrobe((s) => s.worn.length);
  return (<>
    <OverlayControls />
    <span className="veh-hint">{n ? `${n} worn` : 'nothing worn'}</span>
  </>);
}

// ---- the Presets tab's Clothing: the outfits library.ts makes (PRESET_OUTFITS, presetItems)
export function ClothingPresets({ editor }: { editor: HumanEditor }) {
  const library = useWardrobe((s) => s.library);
  const { dna, outfit } = useOutfit();
  if (!dna) return null;
  if (!library) return <Panel body items={[note('Loading the library…', { inline: true })]} />;
  const band = bandOf(dna.body.age);
  const minor = baseLayerRequired(dna.body.age);
  const items: Items = [
    custom('presets', () => (
      <div className="chm-wd-presets">
        {PRESET_OUTFITS.map((p) => {
          const its = presetItems(p, library, { age: dna.body.age, sex: dna.body.sex });
          const names = its.map((i) => library.find((g) => g.id === i.garment)?.name ?? i.garment);
          const on = its.length > 0 && JSON.stringify(refsOf({ items: its })) === JSON.stringify(refsOf(outfit));
          return (
            <button key={p.id} type="button" className={`chm-wd-preset${on ? ' on' : ''}`} aria-pressed={on} disabled={!its.length}
              title={its.length ? `${p.hint}: ${names.join(', ')}` : `Nothing in the library for ${band ?? 'this age'} yet`}
              onClick={() => keep(editor, `Dress: ${p.title.toLowerCase()}`, { items: its })}>
              <b>{p.title}</b><span>{its.length ? names.join(' · ') : `none for ${band ?? 'this age'}`}</span>
            </button>
          );
        })}
        <button type="button" className={`chm-wd-preset${outfit.items.length ? '' : ' on'}`} aria-pressed={!outfit.items.length} onClick={() => keep(editor, 'Take off everything', { items: [] })}>
          <b>Nothing</b><span>{minor ? 'the base layer stays: always worn under 18' : 'no clothes'}</span>
        </button>
      </div>
    )),
    note('Each outfit is made of the library\'s garments for this age (the best-checked first); the Wardrobe tab changes any of it.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}
