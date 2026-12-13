// Hair mode's panel, its options and the Presets' Hair tab (ADR-0012; ui-spec.md §3, Hair): Style · Colour · Face ·
// Head · Look in Clay's CompactTabbedView. The hair is Clay's hair system's (Kobina's hair project, web-3D-hair-PoC):
// his styles and presets, a child's added (src/human/hair/styles.ts), grown in the hair's worker and put on any head
// (src/human/hair/runtime.ts). His viewer's panes are brought in as they are (Kobina, 20 Nov 2026), their numbers in
// his units and ranges (his viewer/editing.ts):
// - Style: the style's settings (his Hair tab): the fade, the texture, the length and volume, the cornrows and braids,
//   the sections, the start point, the part; then his library, the last group (Kobina, 20 Nov 2026): a find box, the
//   styles by sex first (male, female, children) and his sections inside, each folding, the folds kept for the session.
// - Colour: one melanin colour (his pigment model), the shine and the dye (his Look tab's), the parts' own colours.
// - Face: the brows, the lashes, the moustache, the beard and the sideburns, in that order (Kobina, 26 Nov 2026) (his
//   panes for each): a style (his presets, None first), the hair (length, coil, frizz, relaxing, density), the shape;
//   the brows' slits on both or one.
// - Hairline: the hairline (his presets as picks, his sliders) and the ears' clear zone (his Head tab), the hair's zone
//   and its outline drawn on the skin while it is open.
// - Look: whether the hair answers to gravity, the wind (his Look tab's, the rest left out) and his views (beauty to
//   the cards view).
// A pick or a release is one undo step (model.ts: hairSet); a drag regrows as it goes (hairLive: the worker takes the
// latest, under a second a grow). What is drawn (gravity, the wind, the view) is the editor's, not the character's.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../ui/CompactTabbedView';
import { button, buttons, custom, group, note, select, toggle, type Items, type Option } from '../ui/panel/items';
import { COLOR_PRESETS, DYE_PRESETS, hairBaseColor } from '../../hair/vendor/hair/color';
import {
  DEFAULT_ORIGIN, DEFAULT_PART, DEFAULT_SECTIONS, DEFAULT_SHAPE, FADE_PRESETS, SECTION_PATTERNS, STRAND_TYPES, resolvedBraids, resolvedFade, resolvedPart,
  styleTexture, type BraidSettings, type FadeParams, type PartParams, type ShapeParams, type StyleSettings, type TextureParams,
} from '../../hair/vendor/hair/settings';
import {
  BEARD_PRESETS, BROW_PRESETS, CHIN_SHAPES, DEFAULT_BROWS, DEFAULT_LASHES, MOUSTACHE_PRESETS, beardPreset, browPreset, cloneFaceConfig, moustachePreset, setOutlineSymmetric,
  type BeardParams, type BrowParams, type FaceOutline, type FacePart, type MoustacheParams,
} from '../../hair/vendor/head/face';
import {
  DEFAULT_EARS, DEFAULT_SIDEBURNS, HAIRLINE_PRESETS, SIDEBURN_PRESETS, hairlineCurve, sideburnPreset, sideburnPresetOf, type HairlineShape, type SideburnShape,
} from '../../hair/vendor/head/scalp';
import { hairSections } from '../../hair/vendor/viewer/library';
import { STYLES } from '../../hair/vendor/hair/styles';
import type { HairColor, HairStyle } from '../../hair/vendor/hair/style';
import type { HairColour, HairLibraryRef, HumanDNA } from '../../human/dna.gen';
import { BEARD_FROM_AGE, DEFAULT_DYE, faceOf, hairColourOf, scalpOf, scalpShadeOf, shineOf, styleOf, type HairDyeDna } from '../../human/hair/dna';
import { HUMAN_STYLES, hairStyle } from '../../human/hair/styles';
import { HAIR_VIEWS } from '../../human/hair/draw';
import type { HairScalp, HairlineDna } from '../../human/hair/protocol';
import { OWN_HAIRLINE, hairlineBase, hairlineMoved, hairlineShape, ownShape, pointsMoved, savedOwn, scalpConfigOf, withPoints } from '../../human/hair/hairline';
import { HairlineNodes, type ScalpMode } from '../../human/hair/hairlineNodes';
import { FaceNodes } from '../../human/hair/faceNodes';
import { ParamField } from '../ui/panel/paramField';
import { useHuman, type HairPatch, type HumanEditor } from './model';
import './hair.css';

export const HAIR_TOOL_DEF = {
  id: 'hair' as const, icon: 'chm.hair', label: 'Hair', key: 'G',
  hint: 'Clay\'s hair system on the head: the style, its colour, the face\'s hair, the hairline, gravity and the views',
};

export function hairHint(): string {
  return 'Pick a style or drag a value: the hair regrows as you go (under a second) · a pick or a release is one undo step';
}

type HairTab = 'style' | 'colour' | 'face' | 'head' | 'look';
/** what is being shaped by points on the head or the face (his headEditor.ts's and faceEditor.ts's modes): the
 *  hairline's, the ears' zone, the sideburns' corners, a beard's, a moustache's or the brows' outline */
type PointsMode = 'none' | ScalpMode | FacePart;
/** the panel's own state, for the session: the tab, the library's folds (by section key; absent is open) and its
 *  find box, the hairline's view on the skin (its zone and outline, the head's hair hidden), what is being shaped by
 *  points, and whether the hair shows while the sideburns or the face's outlines are (his "Show hair while editing") */
const useHairUi = create<{ tab: HairTab; libOpen: Record<string, boolean>; libFind: string; hlZone: boolean; hlHide: boolean; points: PointsMode; showHair: boolean }>(() => ({
  tab: 'style', libOpen: {}, libFind: '', hlZone: true, hlHide: false, points: 'none', showHair: false,
}));

/** what is drawn, the editor's (his Look tab's, kept): gravity, the view. The wind is the world's one (src/core/wind.ts),
 *  set in the status bar (WindControl.tsx) */
export const useHairLook = create<{ gravity: boolean; view: number }>(() => ({ gravity: true, view: 0 }));
/** the look onto the stage's hair (when the window's stage is ready, and on every change): the window's, so the status
 *  bar's wind blows the hair with the Hair panel shut */
export function useHairLookSync(editor: HumanEditor, ready = true): void {
  useEffect(() => {
    if (!ready) return;
    const put = () => {
      const h = editor.stage?.hair, l = useHairLook.getState();
      if (!h) return;
      h.gravity = l.gravity;
      if (h.hairView !== l.view) h.setView(l.view);
      editor.stage?.redraw();
    };
    put();
    return useHairLook.subscribe(put);
  }, [editor, ready]);
}

/** where the library's thumbnails are (tools/sandbox-server.mjs: his viewer's, rendered by his scripts/thumbs.mjs) */
const THUMBS = '/__hair-thumbs/';

type Extra = Record<string, unknown>;
const ex = (r: HairLibraryRef | undefined): Extra => (r ?? { slot: '' }) as Extra;
const toColour = (c: HairColor): HairColour => [c.melanin, c.redness, c.grey];
const fromColour = (c: HairColour): HairColor => ({ melanin: c[0], redness: c[1], grey: c[2] });
/** a hair colour as it looks (his fibre's colour on a swatch: lifted, in sRGB) */
export function hairCss(c: HairColor): string {
  const [r, g, b] = hairBaseColor(c);
  const grey = c.grey;
  const s = (v: number) => Math.round(Math.min(1, Math.pow(Math.pow(v, 0.7) * 0.8 * (1 - grey * 0.6) + 0.5 * grey * 0.6, 1 / 2.2)) * 255);
  return `rgb(${s(r)}, ${s(g)}, ${s(b)})`;
}
const same = (a: HairColor, b: HairColor) => Math.abs(a.melanin - b.melanin) < 0.01 && Math.abs(a.redness - b.redness) < 0.01 && Math.abs(a.grey - b.grey) < 0.01;

// ---- his sliders: [field, label, min, max, step, unit, hint], min, max and step in the unit shown
const UNIT = {
  mm: { scale: 1000, suffix: ' mm', precision: 1 },
  mm0: { scale: 1000, suffix: ' mm', precision: 0 },
  deg: { scale: 180 / Math.PI, suffix: '°', precision: 0 },
  pct: { scale: 100, suffix: '%', precision: 0 },
  x: { scale: 1, suffix: '×', precision: 2 },
  n: { scale: 1, suffix: '', precision: 2 },
  int: { scale: 1, suffix: '', precision: 0 },
} as const;
type Unit = keyof typeof UNIT;
type Def<K extends string = string> = readonly [K, string, number, number, number, Unit, string];

/** one of his sliders as ours: the value and the one it resets to in his units (metres, radians), `patch` the DNA's
 *  change for a value; live while dragged, one undo step on release */
function field(editor: HumanEditor, at: string, [k, label, min, max, step, unit, hint]: Def, value: number, base: number,
  patch: (v: number) => HairPatch | null, disabled = false) {
  const u = UNIT[unit];
  const put = (v: number, live: boolean, what = label) => {
    const p = patch(v);
    if (!p) return;
    if (live) editor.hairLive(p); else void editor.hairSet(what, p);
  };
  return custom(`${at}-${k}`, () => (
    <ParamField label={label} value={value * u.scale} min={min} max={max} def={base * u.scale} step={step} precision={u.precision} suffix={u.suffix} hint={hint} disabled={disabled}
      onLive={(x) => put(x / u.scale, true)} onCommit={(x) => put(x / u.scale, false)} onReset={() => put(base, false, `Reset ${label.toLowerCase()}`)} />
  ));
}

/** the hair's status (the grow under way, the last one's numbers), polled while shown */
function useHairStatus(editor: HumanEditor) {
  const read = () => {
    const h = editor.stage?.hair;
    return h ? { ...h.status, growing: h.growing } : null;
  };
  const [s, setS] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setS(read()), 300);
    return () => clearInterval(id);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}

// ---- the tab
export function HairPanel({ editor }: { editor: HumanEditor }) {
  const tab = useHairUi((u) => u.tab);
  const tabs: CompactTab[] = [
    { id: 'style', label: 'Style', icon: <Icon name="chm.styleHair" size={12} />, title: 'The style (his library), and its settings: fade, texture, length, braids, part', content: <Style editor={editor} /> },
    { id: 'colour', label: 'Colour', icon: <Icon name="chm.tone" size={12} />, title: 'One melanin colour for the hair, its shine and dye; the parts\' own colours', content: <Colour editor={editor} /> },
    { id: 'face', label: 'Face', icon: <Icon name="chm.faceHair" size={12} />, title: 'The brows, the lashes, the moustache, the beard and the sideburns', content: <Face editor={editor} /> },
    // (his Head tab, named for what it holds: "Head" with an ear for its glyph did not read as the hairline's place)
    { id: 'head', label: 'Hairline', icon: <HairlineGlyph />, title: 'The hairline: its presets and sliders, drawn on the head while open; the ears\' clear zone', content: <Head editor={editor} /> },
    { id: 'look', label: 'Look', icon: <Icon name="chm.studio" size={12} />, title: 'Gravity and the views (beauty to the cards); the wind is in the status bar', content: <Look /> },
  ];
  return <CompactTabbedView tabs={tabs} activeId={tab} onActiveChange={(id) => useHairUi.setState({ tab: id as HairTab })} ariaLabel="Hair kinds" className="chm-preset-tabs" />;
}

// ---- the library: his thumbnails (a card without one shows its name)
interface ThumbItem { id: string; name: string; hint?: string }
function Thumb({ tab, item, on, onPick, small }: { tab: string; item: ThumbItem; on: boolean; onPick(id: string): void; small?: boolean }) {
  const [img, setImg] = useState(true);
  return (
    <button type="button" role="radio" aria-checked={on} className={`chm-thumb ${on ? 'on' : ''} ${small ? 'small' : ''}`} title={item.hint ?? item.name} onClick={() => onPick(item.id)}
      ref={on && small ? (el) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined}>
      {img && tab ? <img src={`${THUMBS}${tab}/${item.id}.png`} alt="" loading="lazy" draggable={false} onError={() => setImg(false)} /> : <span className="chm-thumb-none" aria-hidden="true">{item.name.slice(0, 1)}</span>}
      <span className="chm-thumb-name">{item.name}</span>
    </button>
  );
}
function ThumbGrid({ tab, sections, now, onPick, label }: { tab: string; sections: { title: string; items: ThumbItem[] }[]; now: string; onPick(id: string): void; label: string }) {
  return (
    <div className="chm-thumbs" role="radiogroup" aria-label={label}>
      {sections.map((s) => (
        <div key={s.title} className="chm-thumbs-sec">
          {s.title && <div className="chm-row-label">{s.title}</div>}
          <div className="chm-thumbs-grid">{s.items.map((it) => <Thumb key={it.id} tab={tab} item={it} on={now === it.id} onPick={onPick} />)}</div>
        </div>
      ))}
    </div>
  );
}
/** one row of a part's styles, scrolled to the one in use */
function ThumbStrip({ tab, items, now, onPick, label }: { tab: string; items: ThumbItem[]; now: string; onPick(id: string): void; label: string }) {
  return (
    <div className="chm-thumb-strip" role="radiogroup" aria-label={label}>
      {items.map((it) => <Thumb key={it.id} tab={tab} item={it} on={now === it.id} onPick={onPick} small />)}
    </div>
  );
}

// ---- the hair library: by sex first (his styles' category: men's and Afro-textured men's, women's and Afro-textured
// women's; a child's its own), his sections inside; a find box over the names, the descriptions, the sections and the
// sexes, a word's start matching (so "male" is not in "female"); each heading folds, the folds the session's
type Sex = 'male' | 'female' | 'child';
const SEXES: [Sex, string, string][] = [
  ['male', 'Male', 'Men\'s cuts, and the Afro-textured men\'s: fades, waves, twists, locs, braids'],
  ['female', 'Female', 'Women\'s styles, and the Afro-textured women\'s: natural, puffs, braids, locs, presses'],
  ['child', 'Children', 'A newborn\'s down, a toddler\'s curls or wisps'],
];
const sexOf = (s: HairStyle): Sex => s.category === 'women' || s.category === 'afro-women' ? 'female' : 'male';
interface LibItem extends ThumbItem { find: string }
interface LibSection { key: string; title: string; items: LibItem[] }
interface LibGroup { key: string; sex: Sex; title: string; hint: string; sections: LibSection[] }
/** words as the find box compares them: lower case, unaccented, between spaces */
const findText = (s: string): string => ` ${s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const findWords = (q: string): string[] => findText(q).trim().split(' ').filter(Boolean);
let libGroups: LibGroup[] | null = null;
/** the library's groups (made once: the styles are fixed) */
function library(): LibGroup[] {
  if (libGroups) return libGroups;
  const byId = new Map(STYLES.map((s) => [s.id, s])), secs = hairSections(STYLES);
  libGroups = SEXES.map(([sex, title, hint]) => {
    const item = (s: HairStyle, section: string): LibItem => ({
      id: s.id, name: s.name, hint: s.description, find: findText(`${s.name} ${s.id} ${s.description ?? ''} ${section} ${title} ${(s.category ?? '').replace('afro', 'afro textured')}`),
    });
    const sections: LibSection[] = sex === 'child'
      ? [{ key: 'child/baby', title: 'Baby & toddler', items: HUMAN_STYLES.map((s) => item(s, 'baby toddler child kid')) }]
      : secs.map((sec) => ({ key: `${sex}/${sec.title}`, title: sec.title, items: sec.items.flatMap((it) => { const s = byId.get(it.id); return s && sexOf(s) === sex ? [item(s, sec.title)] : []; }) }))
        .filter((sec) => sec.items.length > 0);
    return { key: sex, sex, title, hint, sections };
  });
  return libGroups;
}

function FoldHead({ title, count, open, on, hint, top, onToggle, searching }: { title: string; count: number; open: boolean; on: boolean; hint?: string; top?: boolean; onToggle(): void; searching: boolean }) {
  return (
    <button type="button" className={`chm-lib-head${top ? ' top' : ''}${on ? ' has-on' : ''}`} aria-expanded={open} disabled={searching} title={searching ? 'Clear the search to fold' : hint} onClick={onToggle}>
      {!searching && (open ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />)}
      <span className="chm-lib-title">{title}</span>
      {on && !open && <i className="chm-lib-dot" title="The style in use is in here" />}
      <span className="chm-lib-count">{count}</span>
    </button>
  );
}

/** the library: the find box, then each sex and its sections, folding (open unless folded; all open while finding) */
function HairLibrary({ now, onPick }: { now: string; onPick(id: string): void }) {
  const q = useHairUi((u) => u.libFind), folds = useHairUi((u) => u.libOpen);
  const words = findWords(q), searching = words.length > 0;
  const groups = library().map((g) => ({
    ...g, sections: g.sections.map((s) => ({ ...s, items: searching ? s.items.filter((it) => words.every((w) => it.find.includes(` ${w}`))) : s.items })).filter((s) => s.items.length > 0),
  })).filter((g) => g.sections.length > 0);
  const isOpen = (k: string) => searching || folds[k] !== false;
  const fold = (k: string) => useHairUi.setState((u) => ({ libOpen: { ...u.libOpen, [k]: u.libOpen[k] === false } }));
  const clear = () => useHairUi.setState({ libFind: '' });
  const count = (g: { sections: LibSection[] }) => g.sections.reduce((n, s) => n + s.items.length, 0);
  const has = (items: LibItem[]) => items.some((it) => it.id === now);
  const grid = (s: LibSection, label: string) => (
    <div className="chm-thumbs-grid" role="radiogroup" aria-label={label}>{s.items.map((it) => <Thumb key={it.id} tab="hair" item={it} on={now === it.id} onPick={onPick} />)}</div>
  );
  return (
    <div className="chm-lib">
      <label className="chm-find chm-lib-find" title="Find a style by its name, its description, its section or the sex it is cut for">
        <Search size={13} aria-hidden="true" />
        <input type="search" placeholder="Find a style" value={q} aria-label="Find a hairstyle"
          onChange={(e) => useHairUi.setState({ libFind: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); clear(); } }} />
        {q && <button type="button" className="chm-lib-clear" title="Clear the search" aria-label="Clear the search" onClick={clear}><X size={12} /></button>}
      </label>
      {searching && <div className="chm-lib-found" aria-live="polite">{groups.length ? `${groups.reduce((n, g) => n + count(g), 0)} found` : ''}</div>}
      {!groups.length && (
        <div className="chm-lib-empty" role="status">
          <b>No style matches “{q.trim()}”.</b>
          <span>Try a name (buzz, bob, locs), a section (fades, braids, long) or male, female, children.</span>
          <button type="button" onClick={clear}>Clear the search</button>
        </div>
      )}
      {groups.map((g) => {
        const open = isOpen(g.key), all = g.sections.flatMap((s) => s.items);
        return (
          <section key={g.key} className="chm-lib-sex" aria-label={g.title}>
            <FoldHead top title={g.title} count={all.length} open={open} on={has(all)} hint={g.hint} searching={searching} onToggle={() => fold(g.key)} />
            {open && (g.sections.length === 1 && g.sex === 'child' ? grid(g.sections[0], `${g.title}: ${g.sections[0].title}`) : g.sections.map((s) => {
              const so = isOpen(s.key);
              return (
                <div key={s.key} className="chm-lib-sec">
                  <FoldHead title={s.title} count={s.items.length} open={so} on={has(s.items)} searching={searching} onToggle={() => fold(s.key)} />
                  {so && grid(s, `${g.title}: ${s.title}`)}
                </div>
              );
            }))}
          </section>
        );
      })}
    </div>
  );
}
/** a part's presets as picks, its None first and called so (his beard's none is "Clean shaven", in among the stubble) */
function noneFirst(items: ThumbItem[], hint: string): ThumbItem[] {
  const none = items.find((it) => it.id === 'none');
  return none ? [{ ...none, name: 'None', hint }, ...items.filter((it) => it !== none)] : items;
}

// ---- Style
const BY_AGE = '';
/** the style asked for (its id, 'none', or '' by the age) */
const askedOf = (dna: HumanDNA): string => {
  const e = ex(dna.hair);
  return typeof e.style === 'string' && e.style ? e.style : dna.hair.slot ?? '';
};
/** the head's hair with the style `id` ('' by the age, 'none'); its own settings go (they were the last style's) */
function withStyle(dna: HumanDNA, id: string): HairPatch {
  const { style: _style, settings: _settings, ...rest } = ex(dna.hair);
  return { hair: { ...(rest as HairLibraryRef), slot: id } };
}
function settingsOf(dna: HumanDNA): StyleSettings { return (ex(dna.hair).settings as StyleSettings | undefined) ?? {}; }
function withSettings(dna: HumanDNA, s: StyleSettings): HairPatch { return { hair: { ...dna.hair, settings: s } }; }
const pickStyle = (editor: HumanEditor, dna: HumanDNA, v: string) =>
  void editor.hairSet(v === BY_AGE ? 'Hair: by the age' : v === 'none' ? 'Hair: none' : `Hair: ${hairStyle(v)?.name ?? v}`, withStyle(dna, v));

const FADE_DEFS: Def<keyof FadeParams>[] = [
  ['height', 'Height', -10, 80, 1, 'mm0', 'Top of the blend above the top of the ear, at the sides'],
  ['blend', 'Blend', 3, 90, 1, 'mm0', 'How tall the gradient is, below that line'],
  ['drop', 'Drop', 0, 1, 0.05, 'n', '0: level round the head · 1: it follows the hairline down behind the ear'],
  ['burst', 'Burst', 0, 1, 0.05, 'n', '0: by height · 1: in an arc round the ear'],
  ['bottom', 'Bottom length', 0, 6, 0.1, 'mm', 'At the bottom of the gradient: 0 is skin'],
  ['top', 'Top length', 1, 25, 0.5, 'mm', 'Where the clippers hand over to the top'],
  ['connect', 'Connect', 0, 50, 1, 'mm0', 'Over how much height the hair reaches its full length: 0 is disconnected (an undercut)'],
  ['curve', 'Gradient', 0.4, 2.5, 0.05, 'n', '1 even · above 1 stays short for longer · below 1 lengthens early'],
];
const TEXTURE_DEFS: Def<keyof TextureParams>[] = [
  ['curl', 'Curl', 0, 1, 0.01, 'n', 'Straight 0 · wavy 0.35 · curly 0.65 · coily 1'],
  ['curlSize', 'Curl size', 3, 50, 0.5, 'mm', 'A curl\'s width: ~30 mm loose waves, ~12 ringlets, ~5 tight coils'],
  ['frizz', 'Frizz', 0, 1, 0.02, 'n', 'Unruly strands: 0 sleek, 1 frizzy'],
  ['clump', 'Clumping', 0, 1, 0.02, 'n', 'How strongly strands gather into locks'],
  ['relax', 'Relaxed', 0, 200, 2, 'pct', 'Relaxer or heat: up to 100% it uncoils, lengthens and glosses; past it, sleeker still'],
];
const SHAPE_DEFS: Def<keyof ShapeParams>[] = [
  ['length', 'Length', 0.4, 2, 0.02, 'x', 'A multiple of the style\'s own length'],
  ['volume', 'Volume', 0.2, 2.5, 0.02, 'x', 'A multiple of the style\'s own volume'],
  ['density', 'Fullness', 0.4, 2, 0.02, 'x', 'How much hair: more cards, more locs, braids or twists, a denser coat'],
  ['hold', 'Hold', 0.25, 3, 0.05, 'x', 'How firmly it keeps its shape against gravity: low hangs, high is stiff, as with gel'],
];
const BRAID_DEFS: Def<keyof BraidSettings>[] = [
  ['count', 'Rows', 2, 24, 1, 'int', 'Number of braids, counted out from the middle of the head'],
  ['spacing', 'Spacing', 9, 40, 0.2, 'mm', 'From one braid to the next'],
  ['size', 'Braid size', 4, 34, 0.2, 'mm', 'A braid\'s width'],
  ['thickness', 'Height', 0.3, 1, 0.02, 'n', 'How far a braid stands off the scalp, as a share of its width'],
  ['frequency', 'Weave', 18, 90, 1, 'int', 'Links per metre along the braid: more is a tighter, finer weave'],
  ['tail', 'Tail', 0, 250, 2, 'mm0', 'The free tail\'s length'],
  ['baseLength', 'Base hair length', 0.15, 1, 0.01, 'x', 'How far out from each braid the hair at its base grows: ×1 reaches the part'],
  ['baseWave', 'Base hair waviness', 0, 1, 0.05, 'n', 'How wavy the hair at the braids\' base is'],
];
const PART_DEFS: Def<keyof PartParams>[] = [
  ['x', 'Position', -65, 65, 1, 'mm0', 'Where it meets the front hairline (+ the character\'s left)'],
  ['angle', 'Angle', -45, 45, 1, 'deg', '0 runs straight back; + swings outwards toward the back'],
  ['length', 'Length', 0, 180, 2, 'mm0', 'How far back it runs from the hairline'],
  ['width', 'Hard part', 0, 5, 0.1, 'mm', 'A shaved line\'s width: 0 is a combed part'],
  ['zigzag', 'Zig-zag', 0, 12, 0.5, 'mm', 'How far the line swings to each side'],
  ['comb', 'Comb away', 0, 1, 0.05, 'n', 'How strongly the hair is combed away from it'],
];
const PARTS: [string, string, number | null][] = [['none', 'None', null], ['right', 'Right', -0.036], ['middle', 'Middle', 0], ['left', 'Left', 0.036]];

function Style({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const asked = askedOf(dna), id = styleOf(dna), style = id ? hairStyle(id) : undefined;
  const st = settingsOf(dna);
  const set = (s: StyleSettings) => withSettings(dna, s);
  // (the library last, Kobina, 20 Nov 2026: the style's settings first, the styles to pick from under them)
  const items: Items = [
    custom('hair-now', () => <HairNow editor={editor} />),
    style?.description && note(style.description, { inline: true }),
    ...(style ? settingsGroups(editor, dna, style, st, set) : []),
    style && buttons(button('Reset this style\'s settings', () => void editor.hairSet('Reset the style\'s settings', set({})), { title: 'Back to the style as it comes' })),
    !style && note('No hair on the head: pick a style in the library below.', { inline: true }),
    note('The hair is grown on Clay\'s hair system\'s head and put on this one: each strand\'s root on the skin under it, the cards warped with the head; it follows the expressions, the drag and, posed, gravity.', { tone: 'tip' }),
    group('Library', [
      custom('hair-basic', () => <BasicPick editor={editor} dna={dna} asked={asked} />),
      custom('hair-library', () => <HairLibrary now={asked} onPick={(v) => pickStyle(editor, dna, v)} />),
    ], { key: 'hair-library' }),
  ];
  return <Panel body items={items} />;
}

/** by the age, or none */
function BasicPick({ editor, dna, asked }: { editor: HumanEditor; dna: HumanDNA; asked: string }) {
  return (
    <div className="chm-seg" role="radiogroup" aria-label="Hair by the age or none">
      {[[BY_AGE, 'By the age'], ['none', 'None']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={asked === v} className={asked === v ? 'on' : ''}
        title={v === BY_AGE ? 'A newborn\'s down, a toddler\'s curls or wisps; none from four' : 'No hair on the head'} onClick={() => pickStyle(editor, dna, v)}>{l}</button>)}
    </div>
  );
}

/** his Hair tab: the style's settings, folded into it by his resolveStyle */
function settingsGroups(editor: HumanEditor, dna: HumanDNA, style: NonNullable<ReturnType<typeof hairStyle>>, st: StyleSettings, set: (s: StyleSettings) => HairPatch): Items {
  // the fade: the style's own, one of his, none, or his sliders over one
  const fade = resolvedFade(style, st), fadeBase = style.fade ?? FADE_PRESETS.mid.fade!;
  const fadeKey = st.fade === undefined ? '' : st.fade === null ? 'none' : Object.entries(FADE_PRESETS).find(([, p]) => JSON.stringify(p.fade) === JSON.stringify(st.fade))?.[0] ?? 'custom';
  const fadeOptions: Option[] = [{ value: '', label: `The style's own (${style.fade ? 'a fade' : 'none'})` }, ...Object.entries(FADE_PRESETS).map(([k, p]) => ({ value: k, label: p.name })),
    ...(fadeKey === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])];
  // the texture: his strand types or his sliders over the style's own
  const tex = { ...styleTexture(style), ...st.texture }, texBase = styleTexture(style);
  const typeKey = Object.entries(STRAND_TYPES).find(([, t]) => (Object.keys(t.texture) as (keyof TextureParams)[]).every((k) => Math.abs(t.texture[k] - tex[k]) < 1e-6))?.[0] ?? 'custom';
  const softBase = style.softness ?? 0.15 + 0.65 * Math.min(1, tex.curl / 0.9);
  const shape: ShapeParams = { ...DEFAULT_SHAPE, ...style.shape, ...st.shape };
  const braids = resolvedBraids(style, st), braidBase = resolvedBraids(style, {}), laid = !!style.braids?.layout;
  const sections = { ...DEFAULT_SECTIONS, ...st.sections }, origin = { ...DEFAULT_ORIGIN, ...st.origin };
  const part = resolvedPart(style, st) ?? { ...DEFAULT_PART }, partOn = (part.length ?? 0) > 0.004;
  const partKey = !partOn ? 'none' : PARTS.find(([, , x]) => x !== null && Math.abs(part.x - x) < 0.0005)?.[0] ?? '';
  return [
    group('Fade', [
      select('Type', fadeKey, fadeOptions, (v) => {
        const { fade: _f, ...rest } = st;
        if (v === 'custom') return;
        void editor.hairSet('Hair fade', set(v === '' ? rest : { ...rest, fade: FADE_PRESETS[v].fade }));
      }, { hint: 'The clipper\'s fade at the sides and the nape' }),
      ...FADE_DEFS.map((d) => field(editor, 'fade', d, fade?.[d[0]] ?? fadeBase[d[0]], fadeBase[d[0]],
        (v) => set({ ...st, fade: { ...(fade ?? fadeBase), ...(st.fade ?? {}), [d[0]]: v } }), !fade)),
    ], { key: 'hair-fade' }),
    group('Texture', [
      select('Strand type', typeKey, [...Object.entries(STRAND_TYPES).map(([k, t]) => ({ value: k, label: t.name })), ...(typeKey === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])], (v) => {
        if (v === 'custom') return;
        const t = STRAND_TYPES[v];
        void editor.hairSet(`Hair: ${t.name}`, set({ ...st, texture: { ...t.texture }, softness: t.softness }));
      }, { hint: 'The usual hair types 1 to 4: picking one sets the whole texture' }),
      ...TEXTURE_DEFS.map((d) => field(editor, 'tex', d, tex[d[0]], texBase[d[0]], (v) => set({ ...st, texture: { ...st.texture, [d[0]]: v } }))),
      field(editor, 'tex', ['softness', 'Softness', 0, 1, 0.02, 'n', '0 glossy … 1 matte and soft'], st.softness ?? softBase, softBase, (v) => set({ ...st, softness: v })),
    ], { key: 'hair-texture' }),
    group('Length & volume', SHAPE_DEFS.map((d) => field(editor, 'shape', d, shape[d[0]], style.shape?.[d[0]] ?? 1, (v) => set({ ...st, shape: { ...st.shape, [d[0]]: v } }))),
      { key: 'hair-shape' }),
    braids && braidBase && group('Cornrows & braids', BRAID_DEFS.map((d) => field(editor, 'braid', d, braids[d[0]], braidBase[d[0]],
      (v) => set({ ...st, braids: { ...st.braids, [d[0]]: d[0] === 'count' ? Math.round(v) : v } }), !laid && (d[0] === 'count' || d[0] === 'spacing'))), { key: 'hair-braids' }),
    style.locs && group('Sections & roots', [
      select('Parting', sections.pattern, SECTION_PATTERNS.map(([v, l]) => ({ value: v, label: l })), (v) => void editor.hairSet('Hair parting', set({ ...st, sections: { ...st.sections, pattern: v as typeof sections.pattern } })),
        { hint: 'The sections\' shape: square boxes, bricks, diamonds or freeform' }),
      field(editor, 'sec', ['size', 'Section size', 9, 45, 0.5, 'mm', 'Small sections: many slim ropes · large: a few thick ones'], sections.size, DEFAULT_SECTIONS.size, (v) => set({ ...st, sections: { ...st.sections, size: v } })),
      field(editor, 'sec', ['line', 'Part line', 0, 4, 0.1, 'mm', 'The bare lines between sections'], sections.line, DEFAULT_SECTIONS.line, (v) => set({ ...st, sections: { ...st.sections, line: v } })),
    ], { key: 'hair-sections', open: false }),
    group('Start point', [
      field(editor, 'origin', ['x', 'Left ↔ right', -60, 60, 1, 'mm0', 'Where the hair radiates from on top: + the character\'s left'], origin.x, 0, (v) => set({ ...st, origin: { ...st.origin, x: v } })),
      field(editor, 'origin', ['z', 'Back ↔ front', -70, 90, 1, 'mm0', 'Where the hair radiates from on top: + forward'], origin.z, 0, (v) => set({ ...st, origin: { ...st.origin, z: v } })),
    ], { key: 'hair-origin', open: false }),
    group('Part', [
      custom('part-pick', () => (
        <div className="chm-seg" role="radiogroup" aria-label="Part">
          {PARTS.map(([k, l, x]) => <button key={k} type="button" role="radio" aria-checked={partKey === k} className={partKey === k ? 'on' : ''} onClick={() => {
            const p = x === null ? { ...st.part, length: 0 } : { ...st.part, x, length: (part.length ?? 0) > 0.004 ? part.length : 0.1 };
            void editor.hairSet(`Part: ${l.toLowerCase()}`, set({ ...st, part: p }));
          }}>{l}</button>)}
        </div>
      )),
      ...PART_DEFS.map((d) => field(editor, 'part', d, part[d[0]] ?? 0, (style.part?.[d[0]] ?? DEFAULT_PART[d[0]]) ?? 0,
        (v) => set({ ...st, part: { ...st.part, [d[0]]: v } }), !partOn && d[0] !== 'length')),
    ], { key: 'hair-part', open: false }),
  ];
}

/** what is on the head: the style, and the grow */
function HairNow({ editor }: { editor: HumanEditor }) {
  const st = useHairStatus(editor);
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const id = styleOf(dna), name = id ? hairStyle(id)?.name ?? id : 'No hair';
  const by = askedOf(dna) === BY_AGE;
  return (
    <p className="chm-hair-now">
      <i className="chm-swatch" style={{ background: hairCss(hairColourOf(dna)) }} />
      <b>{name}</b>{by && id ? ' · by the age' : ''}
      <span className="hint">{st?.error ? ` · ${st.error}` : st?.growing ? ' · growing…' : st && st.growMs > 0 ? ` · ${Math.round(st.growMs)} ms, ${(st.strands + st.face).toLocaleString()} strands, ${st.cardTris.toLocaleString()} card triangles` : ''}</span>
    </p>
  );
}

// ---- Colour
function Swatches({ now, onPick, label, hair }: { now: HairColor | null; onPick(c: HairColor | null): void; label: string; hair?: HairColor }) {
  return (
    <div className="chm-swatches" role="radiogroup" aria-label={label}>
      {hair && <button type="button" role="radio" aria-checked={!now} className={`chm-swatch-hair ${!now ? 'on' : ''}`} style={{ background: hairCss(hair) }}
        title="The hair's colour" aria-label="The hair's colour" onClick={() => onPick(null)}>=</button>}
      {COLOR_PRESETS.map((p) => {
        const on = !!now && same(now, p);
        return <button key={p.name} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} style={{ background: hairCss(p) }}
          title={p.name} aria-label={p.name} onClick={() => onPick({ melanin: p.melanin, redness: p.redness, grey: p.grey })} />;
      })}
    </div>
  );
}

const DYE_MODES: Option[] = [{ value: 'none', label: 'None' }, { value: 'tips', label: 'The tips' }, { value: 'top', label: 'The top' }, { value: 'all', label: 'All of it' }];

function Colour({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const own = dna.hair.colour, c = hairColourOf(dna);
  const id = styleOf(dna), style = id ? hairStyle(id) : undefined;
  const setOwn = (label: string, x: HairColor, live = false) => {
    const patch: HairPatch = { hair: { ...dna.hair, colour: toColour(x) } };
    if (live) editor.hairLive(patch); else void editor.hairSet(label, patch);
  };
  const plain = hairColourOf({ ...dna, hair: { ...dna.hair, colour: undefined } });
  const tone = (k: keyof HairColor, label: string, hint: string) => field(editor, 'colour', [k, label, 0, 100, 1, 'pct', hint], c[k], plain[k],
    (v) => ({ hair: { ...dna.hair, colour: toColour({ ...c, [k]: v }) } }));
  // the shine (his: roughness 0.55 − 0.37 shine); the style's own until one is set
  const shineBase = Math.min(1, Math.max(0, (0.55 - (style?.roughness ?? 0.32)) / 0.37)), shine = shineOf(dna);
  const e = ex(dna.hair);
  const dye: HairDyeDna = { ...DEFAULT_DYE, ...(e.dye as Partial<HairDyeDna> | undefined) };
  const withDye = (d: Partial<HairDyeDna>): HairPatch => ({ hair: { ...dna.hair, dye: { ...dye, ...d } } });
  const sideburns = { ...DEFAULT_SIDEBURNS, ...(e.sideburns as Partial<SideburnShape> | undefined) };
  const part = (k: 'eyebrows' | 'eyelashes' | 'facialHair', label: string) => {
    const r = dna[k] ?? { slot: '' };
    return custom(`part-${k}`, () => (<>
      <div className="chm-row-label">{label}</div>
      <Swatches label={`${label}: colour`} now={r.colour ? fromColour(r.colour) : null} hair={c}
        onPick={(x) => { const { colour: _c, ...rest } = r; void editor.hairSet(`${label} colour`, { [k]: x ? { ...rest, colour: toColour(x) } : rest } as HairPatch); }} />
    </>));
  };
  const items: Items = [
    toggle('From the skin and age', !own, (on) => {
      if (on) { const { colour: _c, ...rest } = dna.hair; void editor.hairSet('Hair colour: from the skin', { hair: rest as HairLibraryRef }); }
      else setOwn('Hair colour: its own', c);
    }, { hint: 'Darker skin, darker hair; fair skin fair, redder with more pheomelanin; lighter in a small child; greying from the thirties' }),
    custom('colour-presets', () => <Swatches label="Hair colours" now={own ? c : null} onPick={(x) => x && setOwn('Hair colour', x)} />),
    tone('melanin', 'Melanin', 'The pigment: platinum at 0 … jet black at 100'),
    tone('redness', 'Redness', 'Pheomelanin\'s share: ash at 0 … ginger and auburn up high'),
    tone('grey', 'Grey', 'The share of white strands'),
    field(editor, 'colour', ['shine', 'Shine', 0, 100, 1, 'pct', 'How glossy the fibre is: 0 matte … 100 a high shine (the style\'s own until set)'], shine ?? shineBase, shineBase,
      (v) => ({ hair: { ...dna.hair, shine: v } })),
    // (the hair's shade on the skin under it: 0, bare skin, unless set)
    field(editor, 'colour', ['scalpShade', 'Scalp shade', 0, 100, 1, 'pct', 'How much the hair darkens the skin under it (the scalp\'s, a beard\'s): 0 the skin bare under the strands … 100 the hair\'s tone painted on it'],
      scalpShadeOf(dna), 0, (v) => ({ hair: { ...dna.hair, scalpShade: v } })),
    group('Dye', [
      select('Dye', dye.mode, DYE_MODES, (v) => void editor.hairSet(v === 'none' ? 'No dye' : 'Hair dye', withDye({ mode: v as HairDyeDna['mode'] })),
        { hint: 'A colour dyed over the hair\'s own: the tips, the top, or all of it' }),
      dye.mode !== 'none' && custom('dye-swatches', () => (
        <div className="chm-swatches" role="radiogroup" aria-label="Dye colours">
          {DYE_PRESETS.map(([name, hex]) => <button key={hex} type="button" role="radio" aria-checked={dye.color.toLowerCase() === hex} className={dye.color.toLowerCase() === hex ? 'on' : ''}
            style={{ background: hex }} title={name} aria-label={name} onClick={() => void editor.hairSet(`Dye: ${name.toLowerCase()}`, withDye({ color: hex }))} />)}
          <label className="chm-dye-pick" title="A dye colour of your own"><input type="color" value={dye.color} aria-label="Dye colour"
            onChange={(ev) => editor.hairLive(withDye({ color: ev.target.value }))} onBlur={(ev) => void editor.hairSet('Dye colour', withDye({ color: ev.target.value }))} /></label>
        </div>
      )),
      dye.mode !== 'none' && field(editor, 'dye', ['reach', 'Reach', 5, 100, 1, 'pct', 'How far the dye reaches: from the tips up, or from the top down'], dye.reach, DEFAULT_DYE.reach,
        (v) => withDye({ reach: v }), dye.mode === 'all'),
    ], { key: 'hair-dye' }),
    group('Brows, lashes, beard and sideburns', [
      toggle('Take the hair\'s colour', dna.colorFromHair, (on) => void editor.hairSet(on ? 'Parts take the hair\'s colour' : 'Parts\' own colours', { colorFromHair: on })),
      !dna.colorFromHair && part('eyebrows', 'Brows'),
      !dna.colorFromHair && part('eyelashes', 'Lashes'),
      !dna.colorFromHair && part('facialHair', 'Beard and moustache'),
      !dna.colorFromHair && custom('part-sideburns', () => (<>
        <div className="chm-row-label">Sideburns</div>
        <Swatches label="Sideburns: colour" now={sideburns.color ?? null} hair={c} onPick={(x) => {
          const { color: _c, ...rest } = sideburns;
          void editor.hairSet('Sideburns colour', { hair: { ...dna.hair, sideburns: x ? { ...rest, color: x } : rest } });
        }} />
      </>)),
    ], { key: 'hair-parts' }),
    note('His pigment model: eumelanin and pheomelanin absorb as the fibre\'s cortex does; the grey is a share of white strands, not a tint.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- Face
const SIDEBURN_HAIR: Def<keyof SideburnShape>[] = [
  ['hairLength', 'Strand length', 0, 30, 0.2, 'mm', 'Its hair\'s length: 0 leaves it as the hairstyle cuts it'],
  ['frizz', 'Frizz', 0, 1, 0.02, 'n', 'Sleek and of one mind … kinked and unruly'],
  ['relax', 'Relaxed', 0, 200, 2, 'pct', 'Straightened by relaxer or heat'],
  ['fullness', 'Density', 0.1, 1, 0.05, 'n', 'How much hair'],
];
const SIDEBURN_SHAPE: Def<keyof SideburnShape>[] = [
  ['length', 'Length', 0, 110, 1, 'mm0', 'How far it reaches below the top of the ear'],
  ['width', 'Width', 4, 45, 0.5, 'mm', 'Its width in front of the ear'],
  ['taper', 'Taper', -1, 1, 0.05, 'n', 'How much it narrows toward the bottom (below 0 it flares)'],
  ['angle', 'Bottom angle', -50, 50, 1, 'deg', 'The bottom edge\'s slant: + lower at the front, pointed'],
  ['fade', 'Fade out', 0, 40, 0.5, 'mm', 'Over how much height it fades out at the bottom: 0 a blunt edge'],
];
const COIL_DEFS: Def<'curliness' | 'coilSize'>[] = [
  ['curliness', 'Curl', 0, 1, 0.02, 'n', 'How much the hair curls when it coils'],
  ['coilSize', 'Curl size', 1.5, 12, 0.1, 'mm', 'A curl\'s width'],
];
const BEARD_HAIR: Def<keyof BeardParams>[] = [
  ['length', 'Strand length', 0, 60, 0.2, 'mm', 'The hair\'s length at the chin'],
  ['sides', 'Length at the sides', 0, 1, 0.05, 'n', 'The cheeks\' and jaw\'s hair against the chin\'s'],
  ['frizz', 'Frizz', 0, 1, 0.02, 'n', 'Sleek … kinked and unruly'],
  ['relax', 'Relaxed', 0, 200, 2, 'pct', 'Straightened by relaxer or heat'],
  ['density', 'Density', 0.1, 1, 0.05, 'n', 'How many hairs grow'],
  ['fullness', 'Fullness', 0, 1, 0.05, 'n', 'How full the hair stands'],
  ['clump', 'Clumping', 0, 1, 0.05, 'n', 'How the hairs gather in tufts'],
  ['patchy', 'Patchiness', 0, 1, 0.05, 'n', 'Gaps where the beard grows thin'],
];
const BEARD_SHAPE: Def<keyof BeardParams>[] = [
  ['cheekLine', 'Cheek line', 0, 1, 0.02, 'n', 'How high the beard reaches on the cheeks'],
  ['neckLine', 'Neckline', 0, 1, 0.02, 'n', 'How low it reaches on the neck'],
  ['cheeks', 'Cheeks & jaw', 0, 1, 0.05, 'n', 'Hair on the cheeks and along the jaw'],
  ['chin', 'Chin', 0, 1, 0.05, 'n', 'Hair on the chin'],
  ['chinWidth', 'Chin width', 6, 45, 0.5, 'mm', 'The chin\'s patch\'s width'],
  ['reach', 'Along the jaw', 0, 1, 0.02, 'n', 'How far back along the jaw it reaches'],
  ['soulPatch', 'Soul patch', 0, 1, 0.05, 'n', 'The tuft under the lower lip'],
  ['softness', 'Edge softness', 0.8, 10, 0.2, 'mm', 'A crisp edge … a soft natural one'],
];
const BEARD_FADE: Def<keyof BeardParams>[] = [
  ['fade', 'Fade height', 0, 50, 0.5, 'mm', 'How high the beard fades up from its edge'],
  ['fadeTo', 'Fades from', 0, 6, 0.1, 'mm', 'The length the fade starts from'],
  ['neckFade', 'Neck taper', 0, 30, 0.5, 'mm', 'How the neck\'s hair tapers to skin'],
];
const MOUSTACHE_HAIR: Def<keyof MoustacheParams>[] = [
  ['length', 'Strand length', 0, 30, 0.2, 'mm', 'The hair\'s length'],
  ['frizz', 'Frizz', 0, 1, 0.02, 'n', 'Sleek … kinked and unruly'],
  ['relax', 'Relaxed', 0, 200, 2, 'pct', 'Straightened by relaxer or heat'],
  ['density', 'Density', 0.1, 1, 0.05, 'n', 'How many hairs grow'],
  ['fullness', 'Fullness', 0, 1, 0.05, 'n', 'How full the hair stands'],
  ['clump', 'Clumping', 0, 1, 0.05, 'n', 'How the hairs gather in tufts'],
];
const MOUSTACHE_SHAPE: Def<keyof MoustacheParams>[] = [
  ['thickness', 'Thickness', 0.15, 1, 0.05, 'n', 'How much of the upper lip it covers'],
  ['width', 'Width', -18, 16, 0.5, 'mm', 'Its ends, in from or past the mouth\'s corners'],
  ['droop', 'Droop', 0, 40, 1, 'mm0', 'How far its ends hang down (a horseshoe)'],
  ['curl', 'Ends turned up', 0, 24, 0.5, 'mm', 'A handlebar\'s turned-up ends'],
  ['lift', 'Above the lip', 0, 6, 0.2, 'mm', 'How far above the lip it stops'],
  ['down', 'Combed down', 0, 1, 0.05, 'n', 'Combed down over the lip'],
  ['gap', 'Gap under nose', 0, 8, 0.5, 'mm', 'A bare gap in the middle, under the nose'],
];
const BROW_HAIR: Def<keyof BrowParams>[] = [
  ['hairLength', 'Strand length', 0, 14, 0.2, 'mm', 'A brow hair\'s length'],
  ['frizz', 'Frizz', 0, 1, 0.02, 'n', 'Sleek … unruly'],
  ['relax', 'Relaxed', 0, 200, 2, 'pct', 'Straightened by relaxer or heat: the hairs lie sleek along the brow, longer and glossier'],
  ['brushUp', 'Brushed up', 0, 100, 2, 'pct', 'Brushed up and out and set, as laminated brows are'],
  ['density', 'Density', 0, 1, 0.05, 'n', 'How many hairs grow'],
];
const BROW_SHAPE: Def<keyof BrowParams>[] = [
  ['raise', 'Position', -12, 8, 0.2, 'mm', 'Where on the face the brows sit: how far above (+) or below (−) the face\'s own brow line. Kept when you pick another style'],
  ['thickness', 'Thickness', 2, 9, 0.2, 'mm', 'Half the brow\'s height at its inner end'],
  ['innerHeight', 'Inner height', 0.4, 2, 0.05, 'x', 'The inner end\'s height, as a share of what Thickness gives it, easing into the brow\'s own over its first third'],
  ['arch', 'Arch', 0, 12, 0.2, 'mm', 'How high the brow arches'],
  ['length', 'Length', 30, 60, 0.5, 'mm', 'From the inner end to the tail'],
  ['tilt', 'Tilt', -15, 15, 1, 'deg', 'The brow\'s slant'],
  ['spacing', 'Spacing', 8, 44, 0.5, 'mm', 'The gap between the brows'],
  ['tail', 'Tail drop', 0, 9, 0.2, 'mm', 'How far the tail drops'],
  ['slits', 'Slits', 0, 3, 1, 'int', 'Shaved slits through the brow'],
];
/** the brow's ends (Kobina, 21 Nov 2026): the inner edge's slant and roundness, and how each end thins out */
const BROW_ENDS: Def<keyof BrowParams>[] = [
  ['innerAngle', 'Inner angle', -65, 65, 1, 'deg', 'The inner edge\'s slant from upright, about its bottom: + its top leaning out toward the tail, − in toward the nose. The innermost hair stays where Spacing puts it. Each brow mirrors the other'],
  ['innerRound', 'Inner round', 0, 1, 0.05, 'n', 'How round the inner end is: 0 the straight (or slanted) edge, 1 a half circle'],
  ['innerFade', 'Inner fade', 0, 1, 0.05, 'n', 'A hard stop (0) or the hairs thinning out toward the inner end, over up to half the brow (1)'],
  ['outerFade', 'Tail fade', 0, 1, 0.05, 'n', 'A hard stop (0) or the hairs thinning out toward the tail, over up to half the brow (1)'],
];
const LASH_DEFS: Def<'length' | 'lower' | 'curl' | 'density'>[] = [
  ['length', 'Upper lashes', 0, 14, 0.2, 'mm', 'The upper lashes\' length'],
  ['lower', 'Lower lashes', 0, 9, 0.2, 'mm', 'The lower lashes\' length'],
  ['curl', 'Curl', 0, 1, 0.02, 'n', 'How far the upper lashes curl up'],
  ['density', 'Density', 0, 1, 0.05, 'n', 'How many lashes grow'],
];

/** a brow style: its numbers over the brows', all but where on the face they sit (`raise`: the face's, not the
 *  style's; Kobina, 21 Nov 2026) */
function pickBrows(editor: HumanEditor, dna: HumanDNA, v: string): void {
  const be = ex(dna.eyebrows), { style: _s, brows: own, ...rest } = be;
  const raise = (own as Partial<BrowParams> | undefined)?.raise;
  void editor.hairSet(`Brows: ${BROW_PRESETS[v].name.toLowerCase()}`, { eyebrows: { ...(rest as HairLibraryRef), slot: v === 'natural' ? '' : v, ...(raise ? { brows: { raise } } : {}) } });
}

const presetThumbs = (p: Record<string, { name: string; group?: string }>): ThumbItem[] => Object.entries(p).map(([id, x]) => ({ id, name: x.name, hint: x.group ? `${x.group} · ${x.name}` : x.name }));
/** a beard preset with the moustache it is worn with (his own numbers over either go); 'none' is the slot left empty,
 *  which is no beard at any age (dna.ts faceOf: nothing puts one back) */
function pickBeard(editor: HumanEditor, dna: HumanDNA, v: string): void {
  const { beard: _b, moustache: _m, moustacheParams: _p, ...rest } = ex(dna.facialHair);
  void editor.hairSet(v === 'none' ? 'No beard' : `Beard: ${BEARD_PRESETS[v].name.toLowerCase()}`, { facialHair: { ...(rest as HairLibraryRef), slot: v === 'none' ? '' : v } });
}
/** the brows' slits on both or on one (the character's own left: + x in his head space; grow.ts slitSides) */
type SlitSide = 'both' | 'left' | 'right';
const SLIT_SIDES: [SlitSide, string, string][] = [
  ['both', 'Both', 'Slits through both brows'],
  ['left', 'Left', 'The character\'s own left brow only (on your right as you face them)'],
  ['right', 'Right', 'The character\'s own right brow only (on your left as you face them)'],
];

/** his panes' hints on which points are which line's (his editing.ts facePane `lines`) */
const OUTLINE_LINES: Record<FacePart, string> = {
  beard: 'Amber points: the cheek line. Blue points: the neckline.',
  moustache: 'Amber points: the upper edge. Blue points: the lower edge.',
  brows: 'Amber points: the upper edge. Blue points: the lower edge.',
};
const PART_NAME: Record<FacePart, string> = { beard: 'Beard', moustache: 'Moustache', brows: 'Brows' };

function Face({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  const points = useHairUi((u) => u.points), showHair = useHairUi((u) => u.showHair);
  // (a part's outline is edited while the part is there: a beard taken off ends its points)
  const shown = dna ? faceOf(dna, styleOf(dna)).show : null;
  const facePart = (points === 'beard' || points === 'moustache' || points === 'brows') && shown?.[points] ? points : null;
  useScalpNodes(editor, dna && points === 'sideburns' && styleOf(dna) ? 'sideburns' : null);
  useFaceNodes(editor, facePart);
  useFaceEditView(editor, points === 'sideburns' || facePart ? points : 'none');
  if (!dna) return null;
  const age = dna.body.age, grown = age >= BEARD_FROM_AGE;
  const he = ex(dna.hair), be = ex(dna.eyebrows), le = ex(dna.eyelashes), fe = ex(dna.facialHair);
  const id = styleOf(dna), face = faceOf(dna, id).face;
  // sideburns (his scalp's: their shape and their hair)
  const sb: SideburnShape = { ...DEFAULT_SIDEBURNS, ...(he.sideburns as Partial<SideburnShape> | undefined) };
  const sbKey = sideburnPresetOf(sb) ?? 'custom';
  const withSb = (o: Partial<SideburnShape>): HairPatch => ({ hair: { ...dna.hair, sideburns: { ...(he.sideburns as object | undefined), ...o } } });
  // the beard and the moustache (the coil is theirs together)
  const beardId = dna.facialHair?.slot && BEARD_PRESETS[dna.facialHair.slot] ? dna.facialHair.slot : 'none';
  const beard: BeardParams = { ...beardPreset(beardId), ...(fe.beard as Partial<BeardParams> | undefined) }, beardBase = beardPreset(beardId);
  const mId = typeof fe.moustache === 'string' && MOUSTACHE_PRESETS[fe.moustache] ? fe.moustache : BEARD_PRESETS[beardId]?.moustache ?? 'none';
  const moustache: MoustacheParams = { ...moustachePreset(mId), ...(fe.moustacheParams as Partial<MoustacheParams> | undefined) }, mBase = moustachePreset(mId);
  const coil = face.beard.coil;
  const withBeard = (o: Partial<BeardParams>): HairPatch => ({ facialHair: { ...(dna.facialHair ?? { slot: '' }), beard: { ...(fe.beard as object | undefined), ...o } } });
  const withM = (o: Partial<MoustacheParams>): HairPatch => ({ facialHair: { ...(dna.facialHair ?? { slot: '' }), moustacheParams: { ...(fe.moustacheParams as object | undefined), ...o } } });
  // the brows and the lashes
  const browId = (typeof be.style === 'string' && be.style) || dna.eyebrows.slot || 'natural';
  const brows: BrowParams = { ...browPreset(BROW_PRESETS[browId] ? browId : 'natural'), ...(be.brows as Partial<BrowParams> | undefined) }, browBase = browPreset(BROW_PRESETS[browId] ? browId : 'natural');
  const withBrows = (o: Partial<BrowParams>): HairPatch => ({ eyebrows: { ...dna.eyebrows, brows: { ...(be.brows as object | undefined), ...o } } });
  const side = (be.brows as { slitSide?: unknown } | undefined)?.slitSide, slitSide: SlitSide = side === 'left' || side === 'right' ? side : 'both';
  const lashes = { ...DEFAULT_LASHES, ...(le.lashes as object | undefined) }, lashesOn = dna.eyelashes.slot !== 'none';
  const withLashes = (o: Extra): HairPatch => ({ eyelashes: { ...dna.eyelashes, lashes: { ...(le.lashes as object | undefined), ...o } } });
  // his "Show hair while editing", one choice in every pane that edits points
  const showHairToggle = toggle('Show hair while editing', showHair, (on) => useHairUi.setState({ showHair: on }), { hint: 'Amber: where hair grows. The yellow lines: the outline.' });
  // a part's outline on the face (his panes' Shape: "Edit outline on the face", Symmetric, "Reset outline points")
  const outlineItems = (part: FacePart): Items => {
    const on = points === part, outline = face[part].outline, name = PART_NAME[part];
    return [
      buttons(button(on ? 'Done editing outline' : 'Edit outline on the face', () => useHairUi.setState({ points: on ? 'none' : part }), {
        active: on, title: 'Drag the outline\'s points on the face itself (the hair hides meanwhile: Show hair while editing, below)',
      })),
      on && note(<>Drag a point to move the line there. <kbd>Shift</kbd>-click the face to add a point, <kbd>Alt</kbd>-click a point to remove it, double-click it for a sharp corner. {OUTLINE_LINES[part]}</>, { tone: 'tip', inline: true }),
      toggle('Symmetric', !outline?.other, (sym) => {
        const f = cloneFaceConfig(face);
        setOutlineSymmetric(f, part, sym);
        void editor.hairSet(sym ? `${name}: symmetric` : `${name}: each side its own`, outlinePatch(dna, part, f[part].outline));
      }, { hint: 'Both sides move together; off, each side has its own points' }),
      on && showHairToggle,
      outline && buttons(button('Reset outline points', () => void editor.hairSet(`${name}: outline points reset`, outlinePatch(dna, part, undefined)), { title: 'Back to the outline its sliders give it' })),
    ];
  };
  const sbOn = points === 'sideburns';
  const items: Items = [
    group('Brows', [
      custom('brow-thumbs', () => <ThumbStrip tab="brows" label="Brow styles" items={noneFirst(presetThumbs(BROW_PRESETS), 'No brows: shaved off')} now={browId}
        onPick={(v) => pickBrows(editor, dna, v)} />),
      select('Style', browId, presetThumbs(BROW_PRESETS).map((x) => ({ value: x.id, label: x.name })),
        (v) => pickBrows(editor, dna, v)),
      browId !== 'none' && field(editor, 'brow', BROW_HAIR[0], brows.hairLength, browBase.hairLength, (v) => withBrows({ hairLength: v })),
      browId !== 'none' && toggle('Coiled (nappy)', brows.coil, (on) => void editor.hairSet(on ? 'Brows coiled' : 'Brows straight', withBrows({ coil: on }))),
      ...(browId !== 'none' ? COIL_DEFS.map((d) => field(editor, 'brow', d, brows[d[0]], browBase[d[0]], (v) => withBrows({ [d[0]]: v }), !brows.coil)) : []),
      ...(browId !== 'none' ? BROW_HAIR.slice(1).map((d) => field(editor, 'brow', d, brows[d[0]] as number, browBase[d[0]] as number, (v) => withBrows({ [d[0]]: v }))) : []),
      browId !== 'none' && custom('brow-shape-h', () => <div className="chm-row-label">Shape</div>),
      ...(browId !== 'none' ? outlineItems('brows') : []),
      ...(browId !== 'none' ? BROW_SHAPE.map((d) => field(editor, 'brow', d, (brows[d[0]] ?? DEFAULT_BROWS[d[0]]) as number, (browBase[d[0]] ?? DEFAULT_BROWS[d[0]]) as number, (v) => withBrows({ [d[0]]: d[0] === 'slits' ? Math.round(v) : v }))) : []),
      browId !== 'none' && custom('brow-ends-h', () => <div className="chm-row-label">Ends</div>),
      ...(browId !== 'none' ? BROW_ENDS.map((d) => field(editor, 'brow', d, (brows[d[0]] ?? DEFAULT_BROWS[d[0]]) as number, (browBase[d[0]] ?? DEFAULT_BROWS[d[0]]) as number, (v) => withBrows({ [d[0]]: v }))) : []),
      browId !== 'none' && custom('brow-slit-side', () => (<>
        <div className="chm-row-label">Slits in</div>
        <div className="chm-seg" role="radiogroup" aria-label="Which brow has the slits">
          {SLIT_SIDES.map(([k, l, hint]) => <button key={k} type="button" role="radio" aria-checked={slitSide === k} className={slitSide === k ? 'on' : ''} disabled={brows.slits < 1}
            title={brows.slits < 1 ? 'Set the number of slits first' : hint} onClick={() => void editor.hairSet(k === 'both' ? 'Brow slits: both' : `Brow slits: the ${k}`, withBrows({ slitSide: k === 'both' ? undefined : k } as Partial<BrowParams>))}>{l}</button>)}
        </div>
        <p className="chm-hair-side-hint">The character's own left and right.</p>
      </>)),
      age < 8 && note(`At ${age < 1 ? 'under one' : Math.round(age)} the brows are faint, fine and short: they fill in through childhood.`, { inline: true }),
      buttons(button('Reset the brows\' settings', () => { const { brows: _b, ...rest } = be; void editor.hairSet('Reset brows', { eyebrows: rest as HairLibraryRef }); })),
    ], { key: 'hair-brows' }),
    group('Eyelashes', [
      toggle('Lashes', lashesOn, (on) => void editor.hairSet(on ? 'Lashes' : 'No lashes', { eyelashes: { ...dna.eyelashes, slot: on ? '' : 'none' } }), { hint: 'Strands, his: each lash on its lid, riding the blink' }),
      ...(lashesOn ? LASH_DEFS.map((d) => field(editor, 'lash', d, lashes[d[0]], DEFAULT_LASHES[d[0]], (v) => withLashes({ [d[0]]: v }))) : []),
    ], { key: 'hair-lashes' }),
    group('Moustache', !grown ? [note(`From ${BEARD_FROM_AGE}.`, { inline: true })] : [
      custom('m-thumbs', () => <ThumbStrip tab="moustache" label="Moustache styles" items={noneFirst(presetThumbs(MOUSTACHE_PRESETS), 'No moustache, whatever the beard')} now={mId}
        onPick={(v) => { const { moustache: _m, moustacheParams: _p, ...rest } = fe; void editor.hairSet(`Moustache: ${MOUSTACHE_PRESETS[v].name.toLowerCase()}`, { facialHair: { ...(rest as HairLibraryRef), slot: dna.facialHair?.slot ?? '', moustache: v } }); }} />),
      select('Style', typeof fe.moustache === 'string' ? fe.moustache : '', [{ value: '', label: 'The beard\'s own' }, { value: 'none', label: 'None' },
        ...Object.entries(MOUSTACHE_PRESETS).filter(([k]) => k !== 'none').map(([k, p]) => ({ value: k, label: `${p.group} · ${p.name}` }))],
        (v) => { const { moustache: _m, moustacheParams: _p, ...rest } = fe; void editor.hairSet('Moustache', { facialHair: { ...(rest as HairLibraryRef), slot: dna.facialHair?.slot ?? '', ...(v ? { moustache: v } : {}) } }); },
        { hint: 'His moustache presets, over the beard\'s own' }),
      ...MOUSTACHE_HAIR.slice(0, 1).map((d) => field(editor, 'm', d, moustache[d[0]] as number, mBase[d[0]] as number, (v) => withM({ [d[0]]: v }))),
      ...COIL_DEFS.map((d) => field(editor, 'm', d, moustache[d[0]], mBase[d[0]], (v) => withM({ [d[0]]: v }), !coil)),
      ...MOUSTACHE_HAIR.slice(1).map((d) => field(editor, 'm', d, moustache[d[0]] as number, mBase[d[0]] as number, (v) => withM({ [d[0]]: v }))),
      custom('m-shape-h', () => <div className="chm-row-label">Shape</div>),
      ...(mId !== 'none' ? outlineItems('moustache') : []),
      ...MOUSTACHE_SHAPE.map((d) => field(editor, 'm', d, moustache[d[0]] as number, mBase[d[0]] as number, (v) => withM({ [d[0]]: v }))),
      buttons(button('Reset the moustache\'s settings', () => { const { moustacheParams: _p, ...rest } = fe; void editor.hairSet('Reset moustache', { facialHair: rest as HairLibraryRef }); })),
    ], { key: 'hair-moustache' }),
    group('Beard', !grown ? [note(`No beard before ${BEARD_FROM_AGE}: at ${Math.round(age)} the face has its down alone.`, { inline: true })] : [
      custom('beard-thumbs', () => <ThumbStrip tab="beard" label="Beard styles" items={noneFirst(presetThumbs(BEARD_PRESETS), 'No beard and no moustache: clean shaven')} now={beardId}
        onPick={(v) => pickBeard(editor, dna, v)} />),
      select('Style', beardId, [{ value: 'none', label: 'None (clean shaven)' }, ...Object.entries(BEARD_PRESETS).filter(([k]) => k !== 'none').map(([k, p]) => ({ value: k, label: `${p.group} · ${p.name}` }))],
        (v) => pickBeard(editor, dna, v), { hint: 'His beard presets; a beard brings the moustache it is worn with, None takes both off' }),
      beardId !== 'none' && buttons(button('No beard', () => pickBeard(editor, dna, 'none'), { title: 'Take the beard and its moustache off (clean shaven)' })),
      ...BEARD_HAIR.slice(0, 2).map((d) => field(editor, 'beard', d, beard[d[0]] as number, beardBase[d[0]] as number, (v) => withBeard({ [d[0]]: v }))),
      toggle('Coiled (nappy)', coil, (on) => void editor.hairSet(on ? 'Beard coiled' : 'Beard straight', { facialHair: { ...(dna.facialHair ?? { slot: '' }), coil: on } }),
        { hint: 'The beard and the moustache coil (tightly curled): by default as the head\'s hair does' }),
      ...COIL_DEFS.map((d) => field(editor, 'beard', d, beard[d[0]], beardBase[d[0]], (v) => withBeard({ [d[0]]: v }), !coil)),
      ...BEARD_HAIR.slice(2).map((d) => field(editor, 'beard', d, beard[d[0]] as number, beardBase[d[0]] as number, (v) => withBeard({ [d[0]]: v }))),
      custom('beard-shape-h', () => <div className="chm-row-label">Shape</div>),
      ...(beardId !== 'none' ? outlineItems('beard') : []),
      ...BEARD_SHAPE.map((d) => field(editor, 'beard', d, beard[d[0]] as number, beardBase[d[0]] as number, (v) => withBeard({ [d[0]]: v }))),
      toggle('Joins the sideburns', beard.join, (on) => void editor.hairSet(on ? 'Beard joins the sideburns' : 'Beard apart from the sideburns', withBeard({ join: on }))),
      select('Chin shape', beard.chinShape, CHIN_SHAPES.map(([v, l]) => ({ value: v, label: l })), (v) => void editor.hairSet('Beard chin shape', withBeard({ chinShape: v as BeardParams['chinShape'] }))),
      custom('beard-fade-h', () => <div className="chm-row-label">Fade</div>),
      ...BEARD_FADE.map((d) => field(editor, 'beard', d, beard[d[0]] as number, beardBase[d[0]] as number, (v) => withBeard({ [d[0]]: v }))),
      buttons(button('Reset the beard\'s settings', () => { const { beard: _b, ...rest } = fe; void editor.hairSet('Reset beard', { facialHair: rest as HairLibraryRef }); })),
    ], { key: 'hair-beard' }),
    group('Sideburns', !id ? [note('The sideburns are the hairstyle\'s: pick a style first.', { inline: true })] : [
      custom('sb-thumbs', () => <ThumbStrip tab="sideburns" label="Sideburn styles" items={noneFirst(presetThumbs(SIDEBURN_PRESETS), 'No sideburns: the hair stops above the ear')} now={sbKey}
        onPick={(v) => void editor.hairSet(`Sideburns: ${SIDEBURN_PRESETS[v].name.toLowerCase()}`, { hair: { ...dna.hair, sideburns: sideburnPreset(v, sb) } })} />),
      select('Style', sbKey, [...presetThumbs(SIDEBURN_PRESETS).map((x) => ({ value: x.id, label: x.name })), ...(sbKey === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])],
        (v) => { if (v !== 'custom') void editor.hairSet(`Sideburns: ${SIDEBURN_PRESETS[v].name.toLowerCase()}`, { hair: { ...dna.hair, sideburns: sideburnPreset(v, sb) } }); }),
      ...SIDEBURN_HAIR.slice(0, 1).map((d) => field(editor, 'sb', d, sb[d[0]] as number, DEFAULT_SIDEBURNS[d[0]] as number, (v) => withSb({ [d[0]]: v }))),
      toggle('Coiled (nappy)', sb.coil, (on) => void editor.hairSet(on ? 'Sideburns coiled' : 'Sideburns straight', withSb({ coil: on })), { hint: 'Tightly curled hair instead of straight' }),
      ...COIL_DEFS.map((d) => field(editor, 'sb', d, sb[d[0]], DEFAULT_SIDEBURNS[d[0]], (v) => withSb({ [d[0]]: v }), !sb.coil)),
      ...SIDEBURN_HAIR.slice(1).map((d) => field(editor, 'sb', d, sb[d[0]] as number, DEFAULT_SIDEBURNS[d[0]] as number, (v) => withSb({ [d[0]]: v }))),
      custom('sb-shape-h', () => <div className="chm-row-label">Shape</div>),
      sb.length > 0.001 && sb.width > 0.001 && buttons(button(sbOn ? 'Done editing points' : 'Edit points on the head', () => useHairUi.setState({ points: sbOn ? 'none' : 'sideburns' }), {
        active: sbOn, title: 'Drag the sideburn\'s corners on the head itself (the hair hides meanwhile: Show hair while editing, below)',
      })),
      sbOn && note('Drag the three blue points: the sideburn\'s front edge at the temple, the front corner of its foot, and the foot\'s end at the ear.', { tone: 'tip', inline: true }),
      sbOn && showHairToggle,
      ...SIDEBURN_SHAPE.map((d) => field(editor, 'sb', d, sb[d[0]] as number, (SIDEBURN_PRESETS[sbKey]?.shape ?? DEFAULT_SIDEBURNS)[d[0]] as number, (v) => withSb({ [d[0]]: v }))),
      buttons(button('Reset sideburns', () => { const { sideburns: _s, ...rest } = he; void editor.hairSet('Reset sideburns', { hair: rest as HairLibraryRef }); })),
    ], { key: 'hair-sideburns' }),
  ];
  return <Panel body items={items} />;
}

// ---- Head: the hairline and the ears' zone (his Head tab)
const HAIRLINE_DEFS: Def<'forehead' | 'temples' | 'peak' | 'nape' | 'softness' | 'irregular'>[] = [
  ['forehead', 'Forehead height', -20, 20, 0.5, 'mm', 'Raises (+) or lowers (−) the front hairline, fading out by the temples'],
  ['temples', 'Temple recession', -12, 30, 0.5, 'mm', 'How deep the temple corners recede'],
  ['peak', 'Widow\'s peak', 0, 20, 0.5, 'mm', 'How far the middle of the hairline dips'],
  ['nape', 'Nape height', -25, 25, 0.5, 'mm', 'Raises (+) or lowers (−) the nape line'],
  ['softness', 'Edge softness', 1, 25, 0.5, 'mm', '~2 mm a crisp lineup … ~15 a soft natural edge'],
  ['irregular', 'Irregularity', 0, 4, 0.1, 'mm', 'How far a natural edge wanders: 0 razor-straight'],
];
const EAR_DEFS: Def<'height' | 'depth' | 'tilt' | 'dy' | 'dz'>[] = [
  ['height', 'Zone height', 15, 50, 0.5, 'mm', 'The cleared ellipse\'s half-height round the ear'],
  ['depth', 'Zone width', 10, 40, 0.5, 'mm', 'The cleared ellipse\'s half-depth'],
  ['tilt', 'Tilt', -35, 35, 1, 'deg', '+ the top leans back'],
  ['dy', 'Height on head', -40, 40, 0.5, 'mm', 'Up or down from the head\'s own ear'],
  ['dz', 'Front ↔ back', -40, 40, 0.5, 'mm', 'Forward or back from the head\'s own ear'],
];

/** the hairline's view on the skin while the tab is open (his Head tab's overlay: the zone where the head's hair grows,
 *  amber, and its outline), off again on leaving it */
function useHairlineView(editor: HumanEditor): void {
  const zone = useHairUi((u) => u.hlZone), hide = useHairUi((u) => u.hlHide);
  useEffect(() => {
    editor.stage?.hair.setHairlineView(zone, zone && hide);
    editor.stage?.redraw();
  }, [editor, zone, hide]);
  useEffect(() => () => { editor.stage?.hair.setHairlineView(false, false); editor.stage?.redraw(); }, [editor]);
}

/** the scalp's points on the head while they are edited (his headEditor.ts: the hairline's "Edit points on the head",
 *  "Place ears on the head", the sideburns' "Edit points on the head": hairlineNodes.ts), the stage's pointer theirs
 *  first; a drag regrows as it goes, a release is one undo step; the DNA's changes (an undo, a pick, a slider) put the
 *  nodes back */
function useScalpNodes(editor: HumanEditor, mode: ScalpMode | null): void {
  useEffect(() => {
    const st = editor.stage, base = st?.hair.scalpBase();
    if (!mode || !st || !base) return;
    const cfgOf = () => { const dna = useHuman.getState().dna; return scalpConfigOf(base, dna ? scalpOf(dna) : undefined); };
    const nodes = new HairlineNodes(st, cfgOf(), mode);
    nodes.onChange = (cfg, part, final, what) => {
      const dna = useHuman.getState().dna;
      if (!dna) return;
      const he = ex(dna.hair);
      let hair: HumanDNA['hair'];
      if (part === 'hairline') hair = { ...dna.hair, hairline: withPoints(he.hairline as HairlineDna | undefined, cfg.hairline) } as HumanDNA['hair'];
      else if (part === 'sideburns') {
        // (his corners move the shape's numbers: where it is, its width, its taper and the slant of its foot)
        const { back, width, top, taper, angle, length } = cfg.sideburns;
        hair = { ...dna.hair, sideburns: { ...(he.sideburns as object | undefined), back, width, top, taper, angle, length } } as HumanDNA['hair'];
      } else {
        const ears = (he.ears as HairScalp['ears']) ?? {};
        hair = { ...dna.hair, ears: { ...ears, dy: cfg.ears.y - base.ears.y, dz: cfg.ears.z - base.ears.z } } as HumanDNA['hair'];
      }
      const patch: HairPatch = { hair };
      if (final) void editor.hairSet(what, patch); else editor.hairLive(patch);
    };
    st.panelTool = nodes;
    const unsub = useHuman.subscribe((s, was) => { if (s.dna?.hair !== was.dna?.hair) nodes.set(cfgOf()); });
    return () => { unsub(); if (st.panelTool === nodes) st.panelTool = null; nodes.dispose(); };
  }, [editor, mode]);
}

/** a face's part's outline into the DNA (none: his starting points), the part's other numbers kept */
function outlinePatch(dna: HumanDNA, part: FacePart, outline: FaceOutline | undefined): HairPatch {
  const keep = (o: unknown) => {
    const { outline: _o, ...rest } = (o ?? {}) as Record<string, unknown>;
    return outline ? { ...rest, outline } : rest;
  };
  const fe = ex(dna.facialHair), be = ex(dna.eyebrows);
  if (part === 'beard') return { facialHair: { ...(dna.facialHair ?? { slot: '' }), beard: keep(fe.beard) } as HumanDNA['facialHair'] };
  if (part === 'moustache') return { facialHair: { ...(dna.facialHair ?? { slot: '' }), moustacheParams: keep(fe.moustacheParams) } as HumanDNA['facialHair'] };
  return { eyebrows: { ...dna.eyebrows, brows: keep(be.brows) } as HumanDNA['eyebrows'] };
}

/** a beard's, a moustache's or the brows' outline on the face while it is edited (his faceEditor.ts, his panes' "Edit
 *  outline on the face": faceNodes.ts), the stage's pointer theirs first; a drag regrows as it goes, a release is one
 *  undo step; the DNA's changes put the points back */
function useFaceNodes(editor: HumanEditor, part: FacePart | null): void {
  useEffect(() => {
    const st = editor.stage, base = st?.hair.scalpBase();
    const dna0 = useHuman.getState().dna;
    if (!part || !st || !base || !dna0) return;
    const now = (dna: HumanDNA) => ({ face: faceOf(dna, styleOf(dna)).face, scalp: scalpConfigOf(base, scalpOf(dna)) });
    const at = now(dna0);
    const nodes = new FaceNodes(st, part, at.face, at.scalp);
    nodes.onChange = (outline, final, what) => {
      const dna = useHuman.getState().dna;
      if (!dna) return;
      const patch = outlinePatch(dna, part, outline);
      if (final) void editor.hairSet(what, patch); else editor.hairLive(patch);
    };
    st.panelTool = nodes;
    const unsub = useHuman.subscribe((s, was) => { if (s.dna && s.dna !== was.dna) { const x = now(s.dna); nodes.set(x.face, x.scalp); } });
    return () => { unsub(); if (st.panelTool === nodes) st.panelTool = null; nodes.dispose(); };
  }, [editor, part]);
}

/** the view while the sideburns' corners or a face's outline are edited (his refreshView: the outline's view on, the
 *  hair hidden unless "Show hair while editing"), off again on leaving the tab */
function useFaceEditView(editor: HumanEditor, points: PointsMode): void {
  const show = useHairUi((u) => u.showHair);
  useEffect(() => {
    const h = editor.stage?.hair;
    if (!h) return;
    if (points === 'sideburns') h.setEditView(1, !show, false);
    else if (points === 'beard' || points === 'moustache' || points === 'brows') h.setEditView(2, !show, !show);
    else h.setEditView(0, false, false);
    editor.stage?.redraw();
  }, [editor, points, show]);
  useEffect(() => () => { editor.stage?.hair.setEditView(0, false, false); editor.stage?.redraw(); }, [editor]);
}

function Head({ editor }: { editor: HumanEditor }) {
  useHairlineView(editor);
  const dna = useHuman((s) => s.dna);
  const zone = useHairUi((u) => u.hlZone), hide = useHairUi((u) => u.hlHide), mode = useHairUi((u) => u.points);
  const edit = mode === 'hairline', earEdit = mode === 'ears';
  useScalpNodes(editor, dna && (edit || earEdit) ? mode as ScalpMode : null);
  if (!dna) return null;
  const he = ex(dna.hair), id = styleOf(dna);
  const hl = (he.hairline as HairlineDna | undefined) ?? {};
  const from = hairlineBase(hl), base = from.shape, shape = hairlineShape(hl);
  const moved = hairlineMoved(hl), points = pointsMoved(hl), own = hl.custom?.knots?.length ? hl.custom : undefined;
  const ears = (he.ears as HairScalp['ears']) ?? {};
  const earBase = { height: DEFAULT_EARS.height, depth: DEFAULT_EARS.depth, tilt: DEFAULT_EARS.tilt, dy: 0, dz: 0 };
  const put = (what: string, h: HairlineDna) => void editor.hairSet(what, { hair: { ...dna.hair, hairline: h } });
  // (a pick keeps the own saved one, to come back to)
  const keepOwn = own ? { custom: own } : {};
  const pickPreset = (v: string) => put(v === OWN_HAIRLINE ? 'Hairline: custom' : `Hairline: ${HAIRLINE_PRESETS[v].name.toLowerCase()}`, { preset: v, ...keepOwn });
  const setEdit = (mode: 'hairline' | 'ears', on: boolean) => useHairUi.setState(on ? { points: mode, hlZone: true, hlHide: true } : { points: 'none', hlHide: false });
  const saved = from.id === OWN_HAIRLINE && !moved;
  const items: Items = [
    note('The head\'s own hairline and ears: every hairstyle follows them.', { inline: true }),
    !id && note('No hair on the head: pick a style (Style tab) to see the hairline on it.', { tone: 'info' }),
    group('Hairline', [
      custom('hl-picks', () => <HairlinePicks now={from.id} edited={moved} own={own ? ownShape(own) : null} onPick={pickPreset} />),
      buttons(button(edit ? 'Done editing points' : 'Edit points on the head', () => setEdit('hairline', !edit), {
        active: edit, title: 'Drag the hairline\'s points on the head itself (the hair hides meanwhile: Hide the hair, below)',
      })),
      edit && note(<>Drag a point anywhere over the head. <kbd>Shift</kbd>-click the head to add one, <kbd>Alt</kbd>-click a point to take it out, double-click it for a sharp corner (a square). The three blue points shape the sideburn: its front edge at the temple, the front corner of its foot, and the foot's end at the ear.</>, { tone: 'tip', inline: true }),
      edit && toggle('Symmetric', !shape.left, (on) => put(on ? 'Hairline: symmetric' : 'Hairline: each side its own', withPoints(hl, on ? { knots: shape.knots } : { knots: shape.knots, left: shape.knots })),
        { hint: 'Both sides move together; off, each side has its own points (the middle of the forehead and the nape are both sides\')' }),
      buttons(button(own && !saved ? 'Save as custom (replaces yours)' : 'Save as custom', () => put('Hairline: saved as custom', savedOwn(hl)), {
        title: saved ? 'This is your custom hairline, as saved' : 'Keep this hairline (its points and its sliders) as the character\'s own: it is the Custom pick, under Yours, whatever else you pick',
      })),
      custom('hl-sliders-h', () => <div className="chm-row-label">{moved ? `${points ? 'Edited' : 'Moved'} from ${from.name}` : 'Adjust it'}</div>),
      ...HAIRLINE_DEFS.map((d) => field(editor, 'hl', d, hl[d[0]] ?? base[d[0]] ?? 0, base[d[0]] ?? 0, (v) => ({ hair: { ...dna.hair, hairline: { ...hl, [d[0]]: v } } }))),
      toggle('Show the hairline on the head', zone, (on) => useHairUi.setState({ hlZone: on }), { hint: 'While this tab is open: where the head\'s hair grows, tinted amber, and its edge, a bright line' }),
      zone && toggle('Hide the hair', hide, (on) => useHairUi.setState({ hlHide: on }), { hint: 'Take the head\'s hair away while you look at the line (the beard and brows stay)' }),
      buttons(button('Reset hairline', () => { const { hairline: _h, ...rest } = he; void editor.hairSet('Reset hairline', { hair: (own ? { ...rest, hairline: { custom: own } } : rest) as HairLibraryRef }); },
        { title: own ? 'Back to the natural hairline (your custom one is kept)' : 'Back to the natural hairline' })),
    ], { key: 'hair-hairline' }),
    group('Ears', [
      buttons(button(earEdit ? 'Done placing ears' : 'Place ears on the head', () => setEdit('ears', !earEdit), {
        active: earEdit, title: 'Drag the ears\' handle, or click the side of the head, to move the cleared zone round both ears',
      })),
      earEdit && note('Drag the blue handle, or click the side of the head, to move the ears\' zone there (both ears).', { tone: 'tip', inline: true }),
      ...EAR_DEFS.map((d) => field(editor, 'ears', d, ears[d[0]] ?? earBase[d[0]], earBase[d[0]], (v) => ({ hair: { ...dna.hair, ears: { ...ears, [d[0]]: v } } }))),
      buttons(button('Reset ears', () => { const { ears: _e, ...rest } = he; void editor.hairSet('Reset ears', { hair: rest as HairLibraryRef }); })),
    ], { key: 'hair-ears', open: earEdit ? true : false }),
    note('No hair grows in the ears\' zone; the hairline is where the scalp\'s hair starts, its edge softened by the edge softness.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- the hairline's presets as picks: each drawn from his curve (scalp.ts hairlineCurve: the preset's points and its
// sliders), the forehead from the front (his head space, in mm: the band from the brows to the crown's start, where
// the presets differ) with the hair above the line and the brows for scale; made once a preset
const HL_TOP = 100, HL_BOTTOM = 2, HL_HALF = 84;
/** the head's outline from the front (mm): an ellipse round the skull */
const HL_HEAD = { cy: 30, rx: 74, ry: 98 };
const hlHalf = (y: number) => HL_HEAD.rx * Math.sqrt(Math.max(0, 1 - ((y - HL_HEAD.cy) / HL_HEAD.ry) ** 2));
const hlPaths = new Map<string, string>();
/** the hair's shape above a hairline (svg y down: -mm): the line round the front, azimuth 0 to a quarter turn each
 *  side, then over the top of the head */
function hairlinePath(key: string, h: HairlineShape): string {
  const had = hlPaths.get(key);
  if (had) return had;
  const side = (s: 1 | -1) => {
    const c = hairlineCurve(h, s), out: [number, number][] = [];
    for (let i = 0; i < c.length; i += 2) {
      if (c[i] > Math.PI / 2) break;
      const y = c[i + 1] * 1000;
      out.push([s * Math.sin(c[i]) * hlHalf(y), y]);
    }
    return out;
  };
  const r = side(1), l = side(-1).reverse();
  const end = r[r.length - 1], start = l[0];
  const f = (v: number) => v.toFixed(1);
  const d = `M${[...l, ...r].map(([x, y]) => `${f(x)},${f(-y)}`).join('L')}A${HL_HEAD.rx},${HL_HEAD.ry} 0 ${end[1] < HL_HEAD.cy ? 1 : 0} 0 ${f(start[0])},${f(-start[1])}Z`;
  hlPaths.set(key, d);
  return d;
}
function HairlineSvg({ id, shape }: { id: string; shape: HairlineShape }) {
  const by = 13.5;
  return (
    <svg viewBox={`${-HL_HALF} ${-HL_TOP} ${HL_HALF * 2} ${HL_TOP - HL_BOTTOM}`} aria-hidden="true">
      <ellipse className="skin" cx={0} cy={-HL_HEAD.cy} rx={HL_HEAD.rx} ry={HL_HEAD.ry} />
      <path className="hair" d={hairlinePath(id, shape)} />
      {[-1, 1].map((s) => <path key={s} className="brow" d={`M${s * 12},${-by} Q${s * 30},${-by - 8} ${s * 50},${-by - 1}`} />)}
    </svg>
  );
}
function HairlinePicks({ now, edited, own, onPick }: { now: string; edited: boolean; own: HairlineShape | null; onPick(id: string): void }) {
  // (the character's own saved one first, under Yours; then his presets by his groups)
  const groups: [string, { id: string; name: string; shape: HairlineShape; key: string }[]][] = [];
  if (own) groups.push(['Yours', [{ id: OWN_HAIRLINE, name: 'Custom', shape: own, key: `${OWN_HAIRLINE}:${JSON.stringify([own.knots, own.left ?? null, own.forehead, own.temples, own.peak, own.nape])}` }]]);
  for (const [k, p] of Object.entries(HAIRLINE_PRESETS)) {
    const pick = { id: k, name: p.name, shape: p.shape, key: k };
    const g = groups.find(([t]) => t === p.group);
    if (g) g[1].push(pick); else groups.push([p.group, [pick]]);
  }
  return (
    <div className="chm-hl" role="radiogroup" aria-label="Hairline presets">
      {groups.map(([title, picks]) => (
        <div key={title} className="chm-hl-sec">
          <div className="chm-row-label">{title}</div>
          <div className="chm-hl-grid">
            {picks.map((p) => {
              const on = now === p.id;
              return (
                <button key={p.id} type="button" role="radio" aria-checked={on} className={`chm-hl-pick${on ? ' on' : ''}`} title={on && edited ? `${p.name}, edited` : p.name} onClick={() => onPick(p.id)}>
                  <HairlineSvg id={p.key} shape={p.shape} />
                  <span>{p.name}{on && edited ? ' *' : ''}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
/** the Hairline tab's glyph: a head with the hair above its line */
function HairlineGlyph() {
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round">
      <ellipse cx={6} cy={6.6} rx={4.3} ry={4.9} />
      <path d="M1.9 5.2 C3 3.2 4.4 4.3 6 4.3 S9 3.2 10.1 5.2" />
    </svg>
  );
}

// ---- Look: gravity, the wind, the views
function Look() {
  const l = useHairLook();
  const set = (o: Partial<typeof l>) => useHairLook.setState(o);
  const items: Items = [
    toggle('Hair answers to gravity', l.gravity, (on) => set({ gravity: on }), { hint: 'Posed, the hair hangs where down is: it swings round the head (never through it) and settles' }),
    // (the wind, the hair's and the clothes': its switch and its speed in the status bar, WindControl.tsx)
    note('The wind blows through the cards, the tips swaying most: its switch and its speed are in the status bar, for the hair and the clothes together.', { inline: true }),
    group('View', [
      custom('hair-views', () => (
        <div className="chm-seg chm-seg-wrap" role="radiogroup" aria-label="Hair view">
          {HAIR_VIEWS.map((v) => <button key={v.id} type="button" role="radio" aria-checked={l.view === v.id} className={l.view === v.id ? 'on' : ''} title={v.hint} onClick={() => set({ view: v.id })}>{v.name}</button>)}
        </div>
      )),
      note('The views are his viewer\'s: what the cards carry (the atlas, the occlusion, the direction) in place of their shading, and the cards themselves as quads.', { inline: true }),
    ], { key: 'hair-view' }),
  ];
  return <Panel body items={items} />;
}

// ---- the top bar while Hair is in hand
export function HairOptions({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  const st = useHairStatus(editor);
  if (!dna) return null;
  const id = styleOf(dna);
  return (<>
    <span className="chm-opt"><Icon name="chm.hair" size={14} /><span>Hair</span></span>
    <span className="veh-hint" title="The hair on show"><i className="chm-swatch" style={{ background: hairCss(hairColourOf(dna)) }} /> {id ? hairStyle(id)?.name ?? id : 'No hair'}{st?.growing ? ' · growing…' : ''}</span>
  </>);
}

// ---- the Presets' Hair tab: his library (styles, beards, moustaches, sideburns, brows) as his thumbnails; a pick is
// one undo step
export function HairPresets({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const asked = askedOf(dna), beardId = dna.facialHair?.slot || 'none', fe = ex(dna.facialHair), be = ex(dna.eyebrows);
  const browId = (typeof be.style === 'string' && be.style) || dna.eyebrows.slot || 'natural';
  // (each part's None in a row of its own, first: his beard's is "Clean shaven", among the stubble)
  const groupsOf = (p: Record<string, { name: string; group: string }>, noneHint: string) => {
    const g: Record<string, ThumbItem[]> = {};
    for (const [k, x] of Object.entries(p)) if (k !== 'none') (g[x.group] ??= []).push({ id: k, name: x.name });
    return [...(p.none ? [{ title: '', items: [{ id: 'none', name: 'None', hint: noneHint }] }] : []), ...Object.entries(g).map(([title, items]) => ({ title, items }))];
  };
  const items: Items = [
    custom('hair-now', () => <HairNow editor={editor} />),
    custom('hair-basic', () => <BasicPick editor={editor} dna={dna} asked={asked} />),
    group('Hairstyles', [custom('lib-hair', () => <HairLibrary now={asked} onPick={(v) => pickStyle(editor, dna, v)} />)], { key: 'lib-hair' }),
    group('Beards', dna.body.age < BEARD_FROM_AGE ? [note(`From ${BEARD_FROM_AGE}.`, { inline: true })] : [custom('lib-beard', () => (
      <ThumbGrid tab="beard" label="Beards" sections={groupsOf(BEARD_PRESETS, 'No beard and no moustache: clean shaven')} now={beardId}
        onPick={(v) => void editor.hairSet(v === 'none' ? 'No beard' : `Beard: ${BEARD_PRESETS[v].name.toLowerCase()}`, { facialHair: { slot: v === 'none' ? '' : v, ...(dna.facialHair?.colour ? { colour: dna.facialHair.colour } : {}), ...(fe.coil !== undefined ? { coil: fe.coil } : {}) } })} />
    ))], { key: 'lib-beard', open: false }),
    group('Moustaches', dna.body.age < BEARD_FROM_AGE ? [note(`From ${BEARD_FROM_AGE}.`, { inline: true })] : [custom('lib-m', () => (
      <ThumbGrid tab="moustache" label="Moustaches" sections={groupsOf(MOUSTACHE_PRESETS, 'No moustache, whatever the beard')} now={typeof fe.moustache === 'string' ? fe.moustache : BEARD_PRESETS[beardId]?.moustache ?? 'none'}
        onPick={(v) => { const { moustache: _m, moustacheParams: _p, ...rest } = fe; void editor.hairSet(`Moustache: ${MOUSTACHE_PRESETS[v].name.toLowerCase()}`, { facialHair: { ...(rest as HairLibraryRef), slot: dna.facialHair?.slot ?? '', moustache: v } }); }} />
    ))], { key: 'lib-m', open: false }),
    group('Brows', [custom('lib-brows', () => (
      <ThumbGrid tab="brows" label="Brows" sections={[{ title: '', items: noneFirst(presetThumbs(BROW_PRESETS), 'No brows: shaved off') }]} now={browId}
        onPick={(v) => pickBrows(editor, dna, v)} />
    ))], { key: 'lib-brows', open: false }),
  ];
  return <Panel body items={items} />;
}
