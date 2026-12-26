// The People window's Hair tab (Kobina, 19 Nov 2026: "bring it in as our new hair system ... removing the old hairs we
// had and the tooling around it. and replacing the tooling with the new one"): the street's sixteen hairstyle slots
// (src/hair/slots.ts: a man's eight, a woman's eight) as cards with his thumbnails, his hair editor in the window's
// picture (his project's viewer, served on the street's own heads by the dev server: tools/vite.hair.ts), and in the
// panel the slot's style, how common it is, everyone's four hair colours and the bake.
//
// The hand-over: his viewer keeps what it is doing in localStorage ('hair-groom-v1', his viewer/groomStore.ts), and the
// dev server serves it from the editor's own origin, so the two share it. Opening a slot writes the slot's style's
// settings and grooming and the head's hairline there before his viewer starts; each time his viewer keeps a change (the
// window's `storage` event), the style it shows, that style's settings and grooming and the hairline come back into the
// slot (the Hair row's record, an undo step). Nothing of his viewer is changed for it.
//
// A colour or a weight shows in the street at once (src/hair/library.ts); a style, its settings, its grooming or the
// hairline once the street's hair is baked again (Bake: tools/hair/bake.ts on the dev server, about 10 s, then the
// street swaps it in: src/npc/life.ts reloadHair). Save keeps the record (world edits, settings.hair), which the bake
// reads when it is run by hand.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { STYLES, styleById } from '../../hair/vendor/hair/styles';
import { hairSections } from '../../hair/vendor/viewer/library';
import { normalizeScalpConfig } from '../../hair/vendor/head/scalp';
import { hairBaseColor } from '../../hair/vendor/hair/color';
import type { HairColor } from '../../hair/vendor/hair/style';
import { COLOUR_DEFAULTS, COLOUR_NAMES, HAIR_SLOTS, SLOT_DEFAULTS, SLOT_ROLES, colourArray, colourKey, coloursFrom, headScalp, slotKey, slotSex, slotString, slotsFrom, type HairSlot } from '../../hair/slots';
import { host } from '../host';
import { setData, setDataStep } from './props';
import { button, buttons, custom, group, note, section, select, slider, sub, type Items } from './panel/items';
import './hairTab.css';
import { useKeeps } from '../frame/listFind';

/** the Hair row's entity (src/editor/modules/hair.tsx) */
export const HAIR = 'hair';
const STORE = 'hair-groom-v1', FORMAT = 'web-3d-hair-groom';

const record = (): Record<string, unknown> => useEditor.getState().entities[HAIR]?.data ?? {};
const slotNow = (k: number): HairSlot => slotsFrom(record())[k];
export const styleName = (id: string): string => styleById(id)?.name ?? id;
const thumb = (id: string): string => `/__hair/thumbs/hair/${id}.png`;

/** a slot written to the record: its key taken away when it is as it came (the record holds changes only) */
function writeSlot(k: number, s: HairSlot, step: string | null): void {
  const d = SLOT_DEFAULTS[k];
  const plain = s.style === d.style && s.weight === d.weight && JSON.stringify(s.settings) === JSON.stringify(d.settings ?? {}) && !s.edits.length && !s.scalp;
  const st = useEditor.getState(), e = st.entities[HAIR];
  if (!e) return;
  if (step) st.pushHistory(step);
  if (plain) {
    if (e.data[slotKey(k)] === undefined) return;
    const data = { ...e.data };
    delete data[slotKey(k)];
    st.updateEntity(HAIR, { data });
  } else setData(HAIR, slotKey(k), slotString(s));
}

/** a slot groomed past its style as it comes (its own settings beyond the slot's defaults, edits or a scalp) */
const slotGroomed = (k: number, s: HairSlot): boolean =>
  JSON.stringify(s.settings) !== JSON.stringify(SLOT_DEFAULTS[k].settings ?? {}) || s.edits.length > 0 || !!s.scalp;

// ---- the cards
/** the sixteen slots as cards (his thumbnail of each one's style), men's then women's; a click opens the window on it
 *  (or `onPick`) */
export function HairCards({ selected, onPick, open }: { selected?: number; onPick?: (slot: number) => void; open?: (slot: number) => void }) {
  const rec = useEditor((s) => s.entities[HAIR]?.data);
  const slots = slotsFrom(rec), keep = useKeeps();
  const card = (k: number) => {
    const s = slots[k], groomed = slotGroomed(k, s);
    if (!keep(styleName(s.style), groomed ? 'groomed' : '')) return null;
    return (
      <button key={k} type="button" className={`face-card ${selected === k ? 'on' : ''}`} title={`${styleName(s.style)} (the ${SLOT_ROLES[k]} slot)${groomed ? ', groomed' : ''}: click to edit`}
        onClick={() => (onPick ?? open)?.(k)}>
        <img src={thumb(s.style)} alt="" draggable={false} />
        <span className="face-card-name">{styleName(s.style)}</span>
        {groomed && <span className="face-card-sub">groomed</span>}
      </button>
    );
  };
  return (
    <div className="face-cards">
      <h4>Men</h4>
      <div className="face-grid">{[0, 1, 2, 3, 4, 5, 6, 7].map(card)}</div>
      <h4>Women</h4>
      <div className="face-grid">{[8, 9, 10, 11, 12, 13, 14, 15].map(card)}</div>
    </div>
  );
}

// ---- his editor in the picture
/** what his viewer keeps, with the slot's style's settings and grooming and its hairline in (his own user styles, face
 *  and skin kept as they were) */
function handTo(k: number, s: HairSlot): void {
  let had: Record<string, unknown> = {};
  try { had = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, unknown>; } catch { /* none, or not his */ }
  const file = {
    format: FORMAT, version: 2, scalp: s.scalp ?? headScalp(slotSex(k)), face: had.face, skin: typeof had.skin === 'string' ? had.skin : null,
    styles: had.styles && typeof had.styles === 'object' ? had.styles : {},
    settings: { [s.style]: s.settings }, edits: { [s.style]: s.edits },
  };
  try { localStorage.setItem(STORE, JSON.stringify(file)); } catch { /* storage off: his viewer starts as he made it */ }
}

/** a street head's own scalp as his viewer keeps it: a slot with this has none of its own */
const plainScalp = { m: JSON.stringify(normalizeScalpConfig(headScalp('m'))), f: JSON.stringify(normalizeScalpConfig(headScalp('f'))) };

/** what his viewer has kept, as the slot: the style it shows, its settings and grooming, the hairline (none when the
 *  head's own) */
function takeFrom(k: number, frame: HTMLIFrameElement | null, raw: string | null): HairSlot | null {
  if (!raw) return null;
  let file: { format?: string; scalp?: unknown; settings?: Record<string, unknown>; edits?: Record<string, unknown> };
  try { file = JSON.parse(raw) as typeof file; } catch { return null; }
  if (file.format !== FORMAT) return null;
  const was = slotNow(k);
  // (the style his library shows picked: his viewer keeps no "current style", so it is read off his cards)
  let style = was.style;
  try {
    const on = frame?.contentDocument?.querySelector<HTMLElement>('.lib-pane[data-lib="hair"] .card.on')?.dataset.id;
    if (on && styleById(on)) style = on;
  } catch { /* not loaded */ }
  const settings = (file.settings?.[style] ?? {}) as HairSlot['settings'];
  const edits = (Array.isArray(file.edits?.[style]) ? file.edits![style] : []) as HairSlot['edits'];
  let scalp: HairSlot['scalp'];
  try { const n = normalizeScalpConfig(file.scalp as never); if (JSON.stringify(n) !== plainScalp[slotSex(k)]) scalp = n; } catch { scalp = was.scalp; }
  return { style, weight: was.weight, settings, edits, ...(scalp ? { scalp } : {}) };
}

/** his editor showing the level the street draws (his LOD 3: Kobina, "choose the lowest fidelity for now"), set on his
 *  own menu once his page is up, so he can change it there */
async function atStreetLevel(f: HTMLIFrameElement | null): Promise<void> {
  for (let k = 0; k < 40; k++) {
    const w = f?.contentWindow as (Window & { __hair?: unknown }) | null | undefined, sel = f?.contentDocument?.getElementById('lod') as HTMLSelectElement | null | undefined;
    if (w?.__hair && sel) {
      sel.value = '3';
      sel.dispatchEvent(new Event('change'));
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** his editor on the slot's head (the street's man or woman), handed the slot as it opens: opened again on another
 *  slot, or when a style is picked or set back here */
export function HairStage({ slot }: { slot: number }) {
  const gen = useHairUi((s) => s.gen);
  return <HairFrame key={`${slot}:${gen}`} slot={slot} gen={gen} />;
}

/** the narrowest page his editor's panels fit side by side on (px) */
const ROOM = 1240;
function HairFrame({ slot, gen }: { slot: number; gen: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => {
    const s = slotNow(slot);
    handTo(slot, s);
    return `/__hair/editor?head=${slotSex(slot)}&style=${encodeURIComponent(s.style)}&slot=${slot}&g=${gen}`;
  });
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== STORE || e.storageArea !== localStorage) return;
      const next = takeFrom(slot, frame.current, e.newValue);
      if (!next) return;
      const was = slotNow(slot);
      if (slotString(next) === slotString(was)) return;
      writeSlot(slot, next, next.style !== was.style ? `${styleName(was.style)}: now ${styleName(next.style)}` : `${styleName(next.style)}: groomed`);
    };
    addEventListener('storage', on);
    return () => removeEventListener('storage', on);
  }, [slot]);
  const wide = useHairUi((u) => u.wide);
  // (his panels lie over each other on a page narrower than this: between the list and the dock it is drawn smaller)
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: ROOM, h: 800 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (el.clientWidth) setSize({ w: el.clientWidth, h: el.clientHeight }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const k = Math.min(1, size.w / ROOM);
  return (
    <div ref={box} className={`hair-frame ${wide ? 'wide' : ''}`}>
      <iframe ref={frame} className="hair-editor" src={src} title="Hair editor" style={k < 1 ? { width: ROOM, height: size.h / k, transform: `scale(${k})`, transformOrigin: '0 0' } : undefined} onLoad={() => void atStreetLevel(frame.current)} />
      <button type="button" className="hair-wide-btn" title={wide ? 'His editor back in the window, the slots and the panel beside it' : 'His editor over the whole window, as his own page has it'}
        onClick={() => useHairUi.setState({ wide: !wide })}>{wide ? 'Back to the slots' : 'Wider'}</button>
    </div>
  );
}

// ---- the bake
interface BakeState { running: boolean; seq: number; ok: boolean | null; error: string; startedAt: number; finishedAt: number; tail: string[]; queued?: boolean }
/** the tab's own state: `gen` remounts his editor (a style picked here), the bake's state, what was last baked */
const useHairUi = create<{ gen: number; wide: boolean; bake: BakeState | null; baked: string; swapped: string }>(() => ({ gen: 0, wide: false, bake: null, baked: '', swapped: '' }));

/** what the bake makes the street's hair from (the styles, their settings and grooming, the hairlines: not the weights
 *  and colours, which show without it) */
const shapeSig = (rec: Record<string, unknown> | undefined): string => JSON.stringify(slotsFrom(rec).map((s) => [s.style, s.settings, s.edits, s.scalp ?? null]));

/** as the game started: the pack baked from the record as saved (src/hair/library.ts read it) */
export function hairBakedFrom(rec: Record<string, unknown> | undefined): void {
  if (!useHairUi.getState().baked) useHairUi.setState({ baked: shapeSig(rec) });
}

let polling = 0;
async function bake(): Promise<void> {
  const rec = record(), out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rec)) if (/^[sc]\d+$/.test(k)) out[k] = v;
  const sig = shapeSig(rec);
  try {
    const r = await fetch('/__hair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(out) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const st = (await r.json()) as BakeState;
    useHairUi.setState({ bake: st });
    // (a bake ends with its number one up; this one ends after the one running, when it had to wait)
    const done = st.seq + (st.queued ? 2 : 1);
    clearInterval(polling);
    polling = window.setInterval(async () => {
      try {
        const s = (await (await fetch('/__hair')).json()) as BakeState;
        useHairUi.setState({ bake: s });
        if (s.seq < done) return;
        clearInterval(polling);
        if (!s.ok) return;
        useHairUi.setState({ baked: sig });
        const ok = await host().life()?.reloadHair();
        useHairUi.setState({ swapped: ok ? sig : '' });
      } catch { clearInterval(polling); }
    }, 1000);
  } catch (e) {
    useHairUi.setState({ bake: { running: false, seq: 0, ok: false, error: `the dev server did not take it (${e instanceof Error ? e.message : String(e)})`, startedAt: 0, finishedAt: 0, tail: [] } });
  }
}

function BakeNote() {
  const rec = useEditor((s) => s.entities[HAIR]?.data);
  const { bake: b, baked } = useHairUi();
  const due = shapeSig(rec) !== baked;
  const text = b?.running ? `Baking the street's hair… ${b.tail[b.tail.length - 1] ?? ''}`
    : b && b.ok === false ? `The bake failed: ${b.error}`
      : due ? 'The street still shows the hair as last baked: Bake to see the styles, settings and grooming changed here.'
        : b?.ok ? `Baked in ${((b.finishedAt - b.startedAt) / 1000).toFixed(1)} s; the street shows it.` : 'The street shows the hair as baked.';
  return <p className={`hair-bake ${b && b.ok === false ? 'warn' : ''}`}>{text}</p>;
}

// ---- the panel
const STYLE_OPTIONS = hairSections(STYLES).flatMap((sec) => sec.items.map((it) => ({ value: it.id, label: `${sec.title}: ${it.name}` })));

const colourNow = (k: number): HairColor => coloursFrom(record())[k];
function writeColour(k: number, c: HairColor, step: string | null): void {
  const d = COLOUR_DEFAULTS[k], v = colourArray(c);
  if (step) useEditor.getState().pushHistory(step);
  if (JSON.stringify(v) === JSON.stringify(colourArray(d))) {
    const st = useEditor.getState(), e = st.entities[HAIR];
    if (!e || e.data[colourKey(k)] === undefined) return;
    const data = { ...e.data };
    delete data[colourKey(k)];
    st.updateEntity(HAIR, { data });
  } else setData(HAIR, colourKey(k), v);
}
const swatch = (c: HairColor): string => `rgb(${hairBaseColor(c).map((x) => Math.round(255 * Math.pow(Math.min(1, x), 1 / 2.2))).join(',')})`;

/** the slot's style and how common it is, everyone's colours, the bake */
export function hairItems(k: number): Items {
  const s = slotNow(k), name = styleName(s.style), man = k < 8;
  const rec = record();
  const sum = [...Array(8).keys()].reduce((a, j) => a + slotNow((man ? 0 : 8) + j).weight, 0);
  const groomed = slotGroomed(k, s);
  return [
    group('This slot', [
      section('Style', [
        note(`One of his hairstyles, grown on the street's ${man ? 'man' : 'woman'}. Groom it in his editor beside: its settings, brushes, razor and the hairline on the Head tab come back here as you work.`, { inline: true }),
        select('Style', s.style, STYLE_OPTIONS, (v) => {
          if (v === s.style) return;
          writeSlot(k, { style: v, weight: s.weight, settings: {}, edits: [] }, `${name}: now ${styleName(v)}`);
          useHairUi.setState((u) => ({ gen: u.gen + 1 }));
        }, { key: 'style', hint: 'A style picked here starts as he made it; one picked in his editor keeps what was done to it there.' }),
        groomed && buttons(button('Grooming as it came', () => {
          writeSlot(k, { style: s.style, weight: s.weight, settings: {}, edits: [] }, `${name}: as it came`);
          useHairUi.setState((u) => ({ gen: u.gen + 1 }));
        }, { title: 'This style\'s settings, grooming and hairline as he made them' })),
      ], { key: 'style' }),
      section('How common', [
        slider('Weight', s.weight, [0, 5, 0.1], (v) => writeSlot(k, { ...slotNow(k), weight: v }, null), {
          key: 'weight', history: `${name}: how common`,
          hint: `How often people get this slot, against the other seven ${man ? 'men\'s' : 'women\'s'} (0: never). The people dressed from now on: those already on the street keep theirs.`,
        }),
        note(`Of the ${man ? 'men' : 'women'}, about ${Math.round((100 * s.weight) / Math.max(0.01, sum))}% wear it (where a cap or a head load allows: this slot was the ${SLOT_ROLES[k]} one, and the street still treats it so).`, { inline: true }),
      ], { key: 'common' }),
      (s.style !== SLOT_DEFAULTS[k].style || s.weight !== SLOT_DEFAULTS[k].weight || groomed) && buttons(button('Slot as it came', () => {
        writeSlot(k, { style: SLOT_DEFAULTS[k].style, weight: SLOT_DEFAULTS[k].weight, settings: structuredClone(SLOT_DEFAULTS[k].settings ?? {}), edits: [] }, `Hair slot ${k + 1}: as it came`);
        useHairUi.setState((u) => ({ gen: u.gen + 1 }));
      })),
    ], { tone: 'plain', key: 'slot' }),
    group('Everyone\'s hair', [
      section('Hair colours', [
        note('Everyone\'s hair is one of these four (the people built here too), in his pigment model: how dark, how red, how grey.', { inline: true }),
        ...COLOUR_NAMES.map((label, c) => {
          const v = colourNow(c), changed = rec[colourKey(c)] !== undefined;
          const set = (part: keyof HairColor) => (x: number) => writeColour(c, { ...colourNow(c), [part]: x }, null);
          return sub(`${label}${changed ? ' •' : ''}`, [
            custom(`sw${c}`, () => <span className="hair-swatch" style={{ background: swatch(v) }} />),
            slider('Melanin', v.melanin, [0, 1, 0.01], set('melanin'), { key: `m${c}`, history: `Hair colour ${label.toLowerCase()}: melanin`, hint: 'How dark: eumelanin, 0 none to 1 black.' }),
            slider('Redness', v.redness, [0, 1, 0.01], set('redness'), { key: `r${c}`, history: `Hair colour ${label.toLowerCase()}: redness`, hint: 'The share of pheomelanin: warmer, redder.' }),
            slider('Grey', v.grey, [0, 1, 0.01], set('grey'), { key: `g${c}`, history: `Hair colour ${label.toLowerCase()}: grey`, hint: 'The share of grey strands.' }),
            changed && buttons(button('As it came', () => writeColour(c, { ...COLOUR_DEFAULTS[c] }, `Hair colour ${label.toLowerCase()}: as it came`))),
          ], { key: `c${c}` });
        }),
      ], { key: 'colours' }),
      section('The street\'s hair', [
        custom('bake', () => <BakeNote />),
        buttons(button('Bake', () => void bake(), { title: 'Grow the sixteen slots on the street\'s heads at the lowest level and put them in the street (tools/hair/bake.ts, about 10 s)' })),
      ], { key: 'bake' }),
    ], { tone: 'plain', key: 'everyone' }),
  ];
}

export { HAIR_SLOTS };
