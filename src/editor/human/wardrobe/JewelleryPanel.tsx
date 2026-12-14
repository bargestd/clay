// The Wardrobe's Jewellery (Kobina, 28 Nov 2026: "let's add jewellery c tab to wardrobe d tab. there are some in
// '/Volumes/Arx 1T/clothing/Accesories'"): the places on the body, by where they are (the ears, the face, the neck, the
// wrists, each hand's fingers, the navel), a row each, closed at first, as the Outfit's layers are. Open, a place
// shows the pieces that go there (the drive's, as made: jewellery/jewel.ts, packed by import.mjs) and, worn, its metal,
// its stones, its size and its move and turn over the fit. A pair's places (the ears, the nostrils, the brows, the
// wrists, the fingers) are set together unless Both sides is off: the right wears the left's mirror. What is worn is
// the character's (the DNA's wardrobe: one undo step a change); a field's drag shows as it goes and is kept on release.
// Under them, Fit for everyone: how the piece sits at this spot on everyone who wears it (Kobina, 14 Dec 2026: "rings
// and jewelry will need a fitting by me maybe to place and size them well"), by its fields or the picture's gizmo,
// saved for the library (jewellery.ts: Kobina's fits).
import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, Undo2 } from 'lucide-react';
import { Icon } from '@sculptor/ui/icons';
import { TRANSFORM_TOOLS } from '../../gizmo';
import { Toggle } from '@sculptor/ui/controls';
import { Panel } from '../../ui/panel/Panel';
import { custom, note, type Items } from '../../ui/panel/items';
import * as J from '../../../human/wardrobe/jewellery/jewel';
import { ParamField } from '../../ui/panel/paramField';
import { useHuman, type HumanEditor } from '../model';
import type { WardrobeDriver } from './driver';
import { JewelGizmo, loadJewelFits, revertJewelFits, saveJewelFits, setJewelFit, jewelIndex, thumbOf, useJewelFit, useJewellery, type JewelTool } from './jewellery';
import './jewellery.css';
import './shoes.css';

const GROUPS = ['Ears', 'Face', 'Neck', 'Wrists', 'Left hand', 'Right hand', 'Body'] as const;
const KIND_TITLES: Record<J.JewelKind, string> = { ring: 'Rings', bracelet: 'Bracelets', earring: 'Earrings', stud: 'Studs', chain: 'Chains', piercing: 'Piercings' };

// (the colours kept linear, as three's; the pickers' sRGB)
const toS = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const toL = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const css = (c: J.RGB) => `#${c.map((x) => Math.round(Math.min(1, Math.max(0, toS(x))) * 255).toString(16).padStart(2, '0')).join('')}`;
const lin = (s: string): J.RGB => [1, 3, 5].map((i) => toL(parseInt(s.slice(i, i + 2), 16) / 255)) as J.RGB;
const same = (a?: J.RGB, b?: J.RGB) => !!a && !!b && a.every((x, i) => Math.abs(x - b[i]) < 1e-3);

/** the places' order, for a list kept the same however it is set */
const ORDER = new Map(J.PLACES.map((p, i) => [p.id, i]));
const sorted = (l: J.WornJewel[]) => [...l].sort((a, b) => (ORDER.get(a.place) ?? 0) - (ORDER.get(b.place) ?? 0));

export function JewelleryPanel({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const dna = useHuman((s) => s.dna);
  const index = useJewellery((s) => s.index);
  const busy = useJewellery((s) => s.busy), error = useJewellery((s) => s.error);
  const [open, setOpen] = useState<string[]>([]);
  const [both, setBoth] = useState(true);
  useEffect(() => { void jewelIndex(); }, []);
  if (!dna) return null;
  const worn = J.jewelleryOf(dna.wardrobe);
  const at = (place: string) => worn.find((w) => w.place === place);
  const entry = (id: string) => index?.find((e) => e.id === id);

  /** the jewellery kept with the character (one undo step) */
  const keep = (label: string, next: J.WornJewel[]) => {
    void driver.jewellery.wear(next);
    const d = useHuman.getState().dna;
    if (d) void editor.commit(label, { ...d, wardrobe: J.withJewellery(d.wardrobe, next) });
  };
  /** the places a change at `p` goes to: its twin's too with Both sides on, when the twin wears the same (a pick: any) */
  const placesOf = (p: J.PlaceDef, pick: boolean) => {
    const twin = both && p.twin ? p.twin : null;
    return twin && (pick || at(twin)?.piece === at(p.id)?.piece) ? [p.id, twin] : [p.id];
  };
  const pick = (p: J.PlaceDef, piece: string | null) => {
    const ids = placesOf(p, true), cur = at(p.id);
    const next = worn.filter((w) => !ids.includes(w.place));
    if (piece) for (const id of ids) {
      const was = at(id);
      // (the same piece keeps its settings; another keeps the colours chosen)
      if (was?.piece === piece) next.push(was);
      else next.push({ place: id, piece, ...(cur?.metal ? { metal: cur.metal } : {}), ...(cur?.stone ? { stone: cur.stone } : {}) });
    }
    const name = piece ? entry(piece)?.name ?? piece : '';
    keep(piece ? `Wear ${name} (${ids.length > 1 ? `both: ${p.title.replace(/^(Left|Right) /, '').toLowerCase()}` : p.title.toLowerCase()})` : `Take off the ${p.title.toLowerCase()}'s`, sorted(next));
  };
  const patched = (p: J.PlaceDef, patch: Partial<J.WornJewel>) => {
    const ids = placesOf(p, false);
    return worn.map((w) => {
      if (!ids.includes(w.place)) return w;
      const o: J.WornJewel = { ...w, ...patch };
      for (const k of Object.keys(patch) as (keyof J.WornJewel)[]) if (patch[k] === undefined) delete o[k];
      return o;
    });
  };
  /** a setting changed: shown as it goes (`live`: a field's drag, a colour picker's), kept when let go */
  const set = (p: J.PlaceDef, label: string, patch: Partial<J.WornJewel>, live = false) => {
    if (live) { void driver.jewellery.wear(patched(p, patch), true); return; }
    keep(label, patched(p, patch));
  };

  const row = (p: J.PlaceDef) => {
    const w = at(p.id), e = w ? entry(w.piece) : undefined, isOpen = open.includes(p.id), id = `chm-jw-${p.id.replace('.', '-')}`;
    const offer = (index ?? []).filter((x) => x.wear.includes(p.spot));
    return (
      <div key={p.id} role="group" aria-label={p.title} className={`chm-wd-layer${isOpen ? ' open' : ''}${w ? ' chm-jw-worn' : ''}`}>
        <button type="button" className="chm-wd-layer-head" aria-expanded={isOpen} aria-controls={id}
          onClick={() => setOpen(isOpen ? open.filter((x) => x !== p.id) : [...open, p.id])}>
          <Icon name="chevronDown" size={12} className="chm-wd-layer-chev" />
          <b>{p.title}</b>
          <span>{w ? e?.name ?? w.piece : 'None'}</span>
        </button>
        {isOpen && (
          <div id={id} className="chm-wd-layer-body">
            <Pieces offer={offer} value={w?.piece ?? null} onPick={(piece) => pick(p, piece)} />
            {w && e && <Settings place={p} w={w} e={e} set={set} />}
            {w && e && (
              <FitFields editor={editor} driver={driver} place={p} piece={w.piece} name={e.name}
                gizmoAt={p.side === 'R' ? (p.twin && at(p.twin)?.piece === w.piece ? p.twin : null) : p.id} />
            )}
          </div>
        )}
      </div>
    );
  };

  const items: Items = [
    custom('status', () => (
      <p className={`chm-wd-status${error ? ' bad' : ''}`} role="status">
        <Icon name="chm.jewellery" size={13} /> {error || (!index ? 'Loading the jewellery…' : busy ? 'Placing the jewellery…'
          : worn.length ? `${worn.length} piece${worn.length > 1 ? 's' : ''} worn` : `Nothing worn: ${index.length} pieces to pick from, a place on the body each`)}
      </p>
    )),
    custom('both', () => (
      <Toggle label="Both sides" value={both} title="A pair's places set together (the ears, the nostrils, the brows, the wrists, the fingers): the right wears the left's mirror"
        onChange={setBoth} />
    )),
    ...GROUPS.map((g) => custom(`group-${g}`, () => (
      <div className="chm-jw-group">
        <div className="chm-jw-group-head">{g}</div>
        <div className="chm-wd-layers" role="list" aria-label={g}>
          {J.PLACES.filter((p) => p.group === g).map((p) => <div role="listitem" key={p.id}>{row(p)}</div>)}
        </div>
      </div>
    ))),
    worn.length > 0 && custom('clear', () => (
      <button type="button" className="chm-link" onClick={() => keep('Take off the jewellery', [])}><Icon name="chm.clear" size={12} /> Take off all the jewellery</button>
    )),
    note('Each piece is worn as made, rigid, at its place: a ring is sized to its finger, a bracelet to the wrist, a chain hangs round the neck to the shoulders; it moves with its bone in a pose. It is saved with the character and placed again each time the body changes.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

/** the pieces that go at a place, a picture each, by kind, and none */
function Pieces({ offer, value, onPick }: { offer: J.JewelIndexEntry[]; value: string | null; onPick: (piece: string | null) => void }) {
  const kinds = [...new Set(offer.map((e) => e.kind))];
  return (
    <div className="chm-jw-pieces">
      <button type="button" className={`chm-jw-none${value === null ? ' on' : ''}`} aria-pressed={value === null} onClick={() => onPick(null)}>None</button>
      {kinds.map((k) => (
        <div key={k} className="chm-jw-kind">
          <div className="chm-jw-kind-head">{KIND_TITLES[k]}</div>
          <div className="chm-jw-grid" role="radiogroup" aria-label={KIND_TITLES[k]}>
            {offer.filter((e) => e.kind === k).map((e) => (
              <button key={e.id} type="button" role="radio" aria-checked={e.id === value} className={`chm-jw-cell${e.id === value ? ' on' : ''}`}
                title={`${e.name}: ${e.triangles.toLocaleString()} triangles`} onClick={() => onPick(e.id)}>
                <img src={thumbOf(e)} alt="" width={48} height={48} loading="lazy" />
                <span>{e.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {!offer.length && <div className="chm-jw-kind-head">No pieces for this place yet</div>}
    </div>
  );
}

type SetFn = (p: J.PlaceDef, label: string, patch: Partial<J.WornJewel>, live?: boolean) => void;

/** a worn piece's metal, stones, size, move and turn */
function Settings({ place: p, w, e, set }: { place: J.PlaceDef; w: J.WornJewel; e: J.JewelIndexEntry; set: SetFn }) {
  const ring = p.spot === 'finger' || p.spot === 'wrist';
  const v3 = (a: J.V3 | undefined, i: number, x: number): J.V3 => { const o = [...(a ?? [0, 0, 0])] as J.V3; o[i] = x; return o; };
  const zero = (a: J.V3) => a.every((x) => Math.abs(x) < 1e-9);
  const moveOf = (i: number, mm: number) => { const a = v3(w.at, i, mm / 1000); return { at: zero(a) ? undefined : a }; };
  const turnOf = (i: number, deg: number) => { const a = v3(w.turn, i, deg); return { turn: zero(a) ? undefined : a }; };
  // (a ring's and a bracelet's: along the finger or the arm, and round it; elsewhere across, up and out of the skin)
  const moves: [number, string, string][] = ring
    ? [[1, 'Along', 'Moved along the finger (toward its tip) or the arm (toward the hand)']]
    : [[0, 'Across', 'Moved across, toward the body\'s side (mirrored on the right)'], [1, 'Up', 'Moved up'], [2, 'Out', p.spot === 'neck' ? 'Moved forward' : 'Moved out of the skin']];
  const turns: [number, string, string][] = ring
    ? [[1, 'Round', 'Turned round the finger or the arm']]
    : [[0, 'Tilt', 'Tilted about its across'], [1, 'Turn', 'Turned about its up'], [2, 'Spin', 'Spun about its out']];
  const fitted = w.size === undefined && !w.at && !w.turn;
  return (
    <div className="chm-jw-settings">
      {e.metal && (
        <Swatches label="Metal" options={J.METALS} value={w.metal} onPick={(c, live) => set(p, `Metal of the ${p.title.toLowerCase()}'s`, { metal: c }, live)} />
      )}
      {e.stone && (
        <Swatches label="Stones" options={J.STONES} value={w.stone} onPick={(c, live) => set(p, `Stones of the ${p.title.toLowerCase()}'s`, { stone: c }, live)} />
      )}
      {!e.metal && !e.stone && <p className="chm-jw-own-note">Worn in its own colours, as made (its maps')</p>}
      <ParamField label="Size" value={w.size ?? 1} def={1} min={0.5} max={2} step={0.01} precision={2} suffix="×" inset
        hint={p.spot === 'finger' ? 'The band made bigger or smaller (1: as made); its hole always goes round the finger' : ring ? 'Its size over the fit (1: sized to the skin it goes round)' : 'Its size over the size it was made at'}
        onLive={(v) => set(p, '', { size: v }, true)} onCommit={(v) => set(p, `Size of the ${p.title.toLowerCase()}'s`, { size: Math.abs(v - 1) < 1e-6 ? undefined : v })}
        onReset={() => set(p, `Size of the ${p.title.toLowerCase()}'s`, { size: undefined })} />
      {moves.map(([i, label, hint]) => (
        <ParamField key={`m${i}`} label={label} value={1000 * (w.at?.[i] ?? 0)} def={0} min={-20} max={20} step={0.1} precision={1} suffix=" mm" inset hint={hint}
          onLive={(v) => set(p, '', moveOf(i, v), true)} onCommit={(v) => set(p, `Move the ${p.title.toLowerCase()}'s`, moveOf(i, v))}
          onReset={() => set(p, `Move the ${p.title.toLowerCase()}'s`, moveOf(i, 0))} />
      ))}
      {turns.map(([i, label, hint]) => (
        <ParamField key={`t${i}`} label={label} value={w.turn?.[i] ?? 0} def={0} min={-180} max={180} step={1} precision={0} suffix="°" inset hint={hint}
          onLive={(v) => set(p, '', turnOf(i, v), true)} onCommit={(v) => set(p, `Turn the ${p.title.toLowerCase()}'s`, turnOf(i, v))}
          onReset={() => set(p, `Turn the ${p.title.toLowerCase()}'s`, turnOf(i, 0))} />
      ))}
      {!fitted && (
        <button type="button" className="chm-link" title="Its size, move and turn as fitted" onClick={() => set(p, `Fit the ${p.title.toLowerCase()}'s again`, { size: undefined, at: undefined, turn: undefined })}>As fitted</button>
      )}
    </div>
  );
}

/** the metals or the stones offered, and a picker for any other (shown as it is dragged, kept when it closes: one
 *  undo step); none picked: the piece's own */
function Swatches({ label, options, value, onPick }: { label: string; options: readonly { id: string; name: string; rgb: J.RGB }[]; value?: J.RGB; onPick: (c: J.RGB | undefined, live?: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  // (the picker's own change, when it closes: React's onChange is its every input)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => onPick(lin(el.value));
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, [onPick]);
  const other = value && !options.some((o) => same(o.rgb, value));
  return (
    <div className="chm-jw-swatches" role="radiogroup" aria-label={label}>
      <span className="chm-jw-swatches-head">{label}</span>
      <button type="button" role="radio" aria-checked={!value} className={`chm-jw-own${!value ? ' on' : ''}`} title="As made" onClick={() => onPick(undefined)}>As made</button>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={same(o.rgb, value)} title={o.name} aria-label={o.name}
          className={`chm-jw-swatch${same(o.rgb, value) ? ' on' : ''}`} style={{ background: css(o.rgb) }} onClick={() => onPick(o.rgb)} />
      ))}
      <label className={`chm-jw-pick${other ? ' on' : ''}`} title={`Another ${label.toLowerCase() === 'metal' ? 'metal' : 'stone'} colour`}>
        <input ref={ref} key={css(value ?? options[0].rgb)} type="color" defaultValue={css(value ?? options[0].rgb)} aria-label={`${label}: another colour`}
          onInput={(e) => onPick(lin(e.currentTarget.value), true)} />
      </label>
    </div>
  );
}

/** what each of the gizmo's tools does to the fit (Clay's transform tools, their names and icons as its toolbar's) */
const FIT_HINTS: Record<JewelTool, string> = {
  move: 'The piece moved over its place: its arrows along the piece\'s own axes, its squares two ways at once',
  rotate: 'The piece turned about its own middle',
  scale: 'The piece made bigger or smaller (any handle: its size, the same every way)',
};
const FIT_TOOLS = TRANSFORM_TOOLS.filter((t): t is typeof t & { id: JewelTool } => t.id in FIT_HINTS)
  .map((t) => ({ id: t.id, label: t.label.replace(/ \(.\)$/, '').replace('Stretch', 'Size'), hint: FIT_HINTS[t.id] }));

/** the picture's gizmo while a tool is in hand for this place (the stage's panel tool) */
function FitHandles({ editor, driver, place }: { editor: HumanEditor; driver: WardrobeDriver; place: string | null }) {
  const tool = useJewelFit((s) => s.tool), on = useJewelFit((s) => s.place);
  const mine = tool && place && on === place ? tool : null;
  useEffect(() => {
    const st = editor.stage;
    if (!mine || !place || !st) return;
    const z = new JewelGizmo(st, driver.jewellery, mine, place);
    st.panelTool = z;
    return () => { if (st.panelTool === z) st.panelTool = null; z.dispose(); };
  }, [mine, place, editor, driver]);
  return null;
}

/**
 * Fit for everyone: how this piece sits at this spot on everyone who wears it (its seat: jewel.ts SEAT as coded, with
 * Kobina's fit over it), its move, turn and size, by the fields or the gizmo; As coded puts this spot's back, As saved
 * every fit, Save writes them for the library. A pair's places share their fit: the right wears the left's mirror.
 */
function FitFields({ editor, driver, place: p, piece, name, gizmoAt }: { editor: HumanEditor; driver: WardrobeDriver; place: J.PlaceDef; piece: string; name: string; gizmoAt: string | null }) {
  const fits = useJewelFit((s) => s.fits), saved = useJewelFit((s) => s.saved), busy = useJewelFit((s) => s.busy), error = useJewelFit((s) => s.error);
  const tool = useJewelFit((s) => s.tool), toolAt = useJewelFit((s) => s.place);
  useEffect(() => { void loadJewelFits(); }, []);
  // (the gizmo put away with the section)
  useEffect(() => () => { if (useJewelFit.getState().place === p.id) useJewelFit.setState({ tool: null, place: null }); }, [p.id]);
  if (!fits) return <div className="chm-jw-settings"><span className="chm-shoe-note">Loading the fits…</span></div>;
  const spot = p.spot, coded = J.SEAT[spot]?.[piece] ?? {}, own = fits.pieces[piece]?.[spot], seat: J.Seat = { ...coded, ...own };
  const dirty = JSON.stringify(fits) !== saved;
  const put = (o: J.Seat, live: boolean) => setJewelFit(driver.jewellery, piece, spot, o, live);
  /** one of the seat's numbers set: kept as Kobina's, or let go where it is the coded one again */
  const with1 = (k: 'size' | 'tilt', v: number | undefined): J.Seat => {
    const o = { ...own };
    if (v === undefined || Math.abs(v - (coded[k] ?? (k === 'size' ? 1 : 0))) < 1e-9) delete o[k];
    else o[k] = v;
    return o;
  };
  const with3 = (k: 'at' | 'turn', i: number, v: number): J.Seat => {
    const a = [...(seat[k] ?? [0, 0, 0])] as J.V3, c = coded[k] ?? [0, 0, 0], o = { ...own };
    a[i] = v;
    if (a.every((x, j) => Math.abs(x - c[j]) < 1e-9)) delete o[k];
    else o[k] = a;
    return o;
  };
  const limb = spot === 'finger' || spot === 'wrist';
  const MOVES: [string, string][] = limb
    ? [['Side', 'Moved to the side, across the finger or the arm'], ['Along', 'Moved along the finger (toward its tip) or the arm (toward the hand)'], ['Out', 'Moved out from the back of the finger or the arm']]
    : [['Across', 'Moved across, toward the body\'s side (mirrored on the right)'], ['Up', 'Moved up'], ['Out', spot === 'neck' ? 'Moved forward' : 'Moved out of the skin']];
  const TURNS: [string, string][] = limb
    ? [['Tilt', 'Tilted about the side way'], ['Round', 'Turned round the finger or the arm'], ['Rock', 'Rocked about the out way']]
    : [['Tilt', 'Tilted about its across'], ['Turn', 'Turned about its up'], ['Spin', 'Spun about its out']];
  const at = seat.at ?? [0, 0, 0], turn = seat.turn ?? [0, 0, 0], c = { at: coded.at ?? [0, 0, 0], turn: coded.turn ?? [0, 0, 0] };
  const mine = !!own && Object.keys(own).length > 0;
  return (
    <div className="chm-jw-settings chm-shoe-fit">
      <FitHandles editor={editor} driver={driver} place={gizmoAt} />
      <div className="panel-sub">Fit for everyone</div>
      <span className="chm-shoe-note">
        How {name} sits at the {p.title.toLowerCase().replace(/^(left|right) /, '')} on everyone who wears it{mine ? ' (fitted by hand)' : ' (as coded)'}. The wearer's own size, move and turn above go over it.
        {p.twin ? ' Both sides share it: the right wears the left\'s mirror.' : ''}
      </span>
      <div className="chm-seg chm-shoe-tools" role="group" aria-label="The gizmo in the picture">
        {FIT_TOOLS.map((t) => {
          const on = tool === t.id && toolAt === gizmoAt;
          return (
            <button key={t.id} type="button" className={on ? 'on' : ''} aria-pressed={on} disabled={!gizmoAt}
              title={gizmoAt ? t.hint : 'The gizmo stands on the left one: wear the same piece there'}
              onClick={() => useJewelFit.setState(on ? { tool: null, place: null } : { tool: t.id, place: gizmoAt })}>
              <Icon name={t.id} size={12} /> {t.label}
            </button>
          );
        })}
      </div>
      <ParamField label="Size" value={seat.size ?? 1} def={coded.size ?? 1} min={0.3} max={3} step={0.005} precision={3} suffix="×" inset
        hint={limb ? 'Its size over the fit to the skin it goes round' : 'Its size over the size it was made at'}
        onLive={(v) => put(with1('size', v), true)} onCommit={(v) => put(with1('size', v), false)} onReset={() => put(with1('size', undefined), false)} />
      {MOVES.map(([label, hint], i) => (
        <ParamField key={`m${i}`} label={label} value={1000 * at[i]} def={1000 * c.at[i]} min={-30} max={30} step={0.1} precision={1} suffix=" mm" inset hint={hint}
          onLive={(v) => put(with3('at', i, v / 1000), true)} onCommit={(v) => put(with3('at', i, v / 1000), false)} onReset={() => put(with3('at', i, c.at[i]), false)} />
      ))}
      {TURNS.map(([label, hint], i) => (
        <ParamField key={`t${i}`} label={label} value={turn[i]} def={c.turn[i]} min={-180} max={180} step={0.5} precision={1} suffix="°" inset hint={hint}
          onLive={(v) => put(with3('turn', i, v), true)} onCommit={(v) => put(with3('turn', i, v), false)} onReset={() => put(with3('turn', i, c.turn[i]), false)} />
      ))}
      <div className="chm-shoe-actions">
        <button type="button" className="chm-link" disabled={!mine} title={`${name} at this spot back to its seat as coded`}
          onClick={() => setJewelFit(driver.jewellery, piece, spot, null, false)}><RotateCcw size={12} /> As coded</button>
        <button type="button" className="chm-link" disabled={!dirty} title="Every piece's fit back to as saved" onClick={() => revertJewelFits(driver.jewellery)}><Undo2 size={12} /> As saved</button>
        <button type="button" className="chm-link" disabled={!dirty || busy} title="Every piece's fit written (the jewellery's fits.json, in the pack and in the source)"
          onClick={() => { void saveJewelFits(); }}><Save size={12} /> {busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
      </div>
      {error && <span className="chm-shoe-note warn">{error}</span>}
    </div>
  );
}
