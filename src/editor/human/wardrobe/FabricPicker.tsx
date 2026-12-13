// The fabric picker (Kobina, 25 Nov: "how do I change fabric?"): the fabric in use as a swatch with its name, and on a
// press the library's swatches by group (fabrics.ts), three a row (Kobina, 27 Nov: "make the grid max 3 items per row
// and larger"), each a 6 cm square of the cloth at its real scale (its tile as drawn, the wearer's scale in) in its own
// colours, as photographed (27 Nov: "the fabrics should be in color to make it easy to see": the library's swatch.jpg,
// tools/human/bespoke/fabric.mjs; an entry without one in the garment's colour, as before), with a search over the
// names. Worn, a fabric is still drawn in the garment's colour unless it keeps its own, so the one in use is shown so
// on the picker's button. Make's Cloth group and a worn garment's Cloth section in the Outfit settings both use it.
import { useEffect, useMemo, useState } from 'react';
import { GROUP_TITLES, fabricIndex, fabricIndexNow, offersNow, type FabricGroup, type Offered } from '../../../human/wardrobe/look/fabrics';
import { FABRICS_URL } from '../../../human/wardrobe/look/detail';

/** the cloth a swatch shows (m) */
const SWATCH_M = 0.06;
/** what a swatch's tip says of a fabric that isn't CC0 (Binary Cloth's and the Sketchfab garments', added at
 *  Kobina's own risk, 27 Nov): its source and that it isn't free */
const notFree = (o: Offered) => `${o.f.source.startsWith('binarycloth:') ? 'Binary Cloth via Fab.com: no licence stated' : o.f.source.startsWith('sketchfab:') ? 'From a Sketchfab garment\'s textures: no licence stated' : o.f.licence ?? 'No licence stated'}; not free, not CC0`;

/** an entry's picture: its swatch in its own colours (`own`, where it has one), else its colour map (greyed, unless it
 *  keeps its colours) */
const pictureOf = (o: Offered, own: boolean) => new URL(`${o.f.name}/${own && !o.f.colour && o.f.swatch ? 'swatch' : 'diff'}.jpg`, new URL(FABRICS_URL, location.href)).href;
/** whether its picture in the list is in its own colours (else it is greyed, and tinted with the garment's) */
const inColour = (o: Offered) => o.f.colour || !!o.f.swatch;

function Swatch({ o, tint, scale, on, onPick }: { o: Offered; tint: string; scale: number; on: boolean; onPick?: () => void }) {
  // (its tile as the garment draws it: the library's at the entry's scale, the wearer's in; as a share of the swatch,
  // so it holds at any size)
  const tx = o.f.tileM[0] * o.scale * scale, ty = o.f.tileM[1] * o.scale * scale;
  const size = `${(100 * tx) / SWATCH_M}% ${(100 * ty) / SWATCH_M}%`;
  // (in the list, in its own colours; the one in use, inside the picker's own button, as the garment wears it: in the
  // garment's colour unless it keeps its own. A greyed one in the list lifted, so a dark cloth's weave still shows)
  const own = onPick ? inColour(o) : o.f.colour;
  const style = { backgroundImage: `url(${pictureOf(o, own)})`, backgroundSize: size, backgroundColor: own ? '#ffffff' : onPick ? `color-mix(in srgb, ${tint} 40%, #e8e8e8)` : tint };
  // (the one in use: a picture, not a button)
  if (!onPick) return <span className="chm-fab-swatch" style={style} title="As the garment wears it" />;
  return (
    <button type="button" className={`chm-fab-swatch${on ? ' on' : ''}`} aria-pressed={on} onClick={onPick} style={style}
      title={`${o.title} (${o.f.weave}): a ${SWATCH_M * 100} cm square${o.f.colour ? ', worn in its own colours' : inColour(o) ? ' as photographed; worn in the garment\'s colour' : ''}${o.f.cc0 === false ? `. ${notFree(o)}` : ''}`} />
  );
}

type RGB = [number, number, number];
const css = (c: RGB) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
const rgbOf = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;

/** a fabric in its own colours, each of its colours a picker of its own (Kobina, 27 Nov: "all the fabrics that have
 *  multiple colors should list them separately so that they can be customised properly"): `name` its library entry
 *  (its palette, most of the cloth first), `value` the colours as chosen (undefined: `made`, the colours it was made
 *  in, else its own), told each change as the whole list; nothing for a fabric drawn in the garment's colour */
export function FabricColours({ name, value, made, onChange, label = 'Fabric colours' }: { name: string; value?: RGB[]; made?: RGB[]; onChange: (c: RGB[] | undefined) => void; label?: string }) {
  const [, setIn] = useState(0);
  useEffect(() => { if (!fabricIndexNow()) void fabricIndex().then(() => setIn((n) => n + 1)); }, []);
  const palette = fabricIndexNow()?.find((f) => f.name === name)?.palette ?? [];
  if (!palette.length) return null;
  const now = palette.map((p, i) => value?.[i] ?? made?.[i] ?? p.rgb);
  const own = palette.every((p, i) => now[i].every((x, j) => Math.abs(x - p.rgb[j]) < 1e-3));
  return (
    <div className="chm-fab-colours" role="group" aria-label={label}>
      <span className="chm-fab-colours-head">{label}</span>
      <div className="chm-wd-tints">
        {palette.map((p, i) => (
          <label key={i} className="chm-wd-tint" title={`${Math.round(p.share * 100)} % of the cloth: its colour ${css(p.rgb)} as photographed`}>
            <input type="color" value={css(now[i])} aria-label={`${label}: colour ${i + 1}`} onChange={(e) => onChange(now.map((c, k) => (k === i ? rgbOf(e.target.value) : c)))} />
            <span>{palette.length > 1 ? `Colour ${i + 1}` : 'Colour'}</span>
          </label>
        ))}
      </div>
      {value && made && <button type="button" className="chm-link" onClick={() => onChange(undefined)} title="Back to the colours it was made in">As made</button>}
      {!own && <button type="button" className="chm-link" onClick={() => onChange(made ? palette.map((p) => p.rgb) : undefined)} title="The fabric's own colours, as photographed">Its own colours</button>}
    </div>
  );
}

/** the picker: `value` the key in use ('' none), `tint` the garment's colour as CSS, `scale` the wearer's weave scale;
 *  `free`, the free fabrics alone (CC0: what a Bespoke garment may be packed in, the part editor's) */
export function FabricPicker({ value, tint, scale = 1, onPick, none = 'Plain (no fabric)', free = false }: { value: string; tint: string; scale?: number; onPick: (key: string) => void; none?: string | null; free?: boolean }) {
  const [open, setOpen] = useState(false), [find, setFind] = useState('');
  const [, setIn] = useState(0);
  useEffect(() => { if (!offersNow().length) void fabricIndex().then(() => setIn((n) => n + 1)); }, []);
  const all = offersNow();
  const cur = all.find((o) => o.key === value);
  const groups = useMemo(() => {
    const q = find.trim().toLowerCase();
    const shown = all.filter((o) => !o.hide && (!free || o.f.cc0 !== false) && (!q || o.title.toLowerCase().includes(q) || o.f.name.toLowerCase().includes(q) || o.f.source.toLowerCase().includes(q) || GROUP_TITLES[o.group].toLowerCase().includes(q)));
    const by = new Map<FabricGroup, Offered[]>();
    for (const g of Object.keys(GROUP_TITLES) as FabricGroup[]) by.set(g, []);
    for (const o of shown) by.get(o.group)!.push(o);
    return [...by.entries()].filter(([, l]) => l.length);
  }, [all, find, free]);
  return (
    <div className="chm-fab">
      <button type="button" className="chm-fab-cur" aria-expanded={open} onClick={() => setOpen(!open)}>
        {cur ? <Swatch o={cur} tint={tint} scale={scale} on={false} /> : <span className="chm-fab-swatch none" style={{ backgroundColor: tint }} />}
        <span className="chm-fab-name">{cur ? cur.title : value ? value : none ?? 'As made'}</span>
        <span className="chm-fab-more">{open ? 'Done' : 'Change'}</span>
      </button>
      {open && (
        <div className="chm-fab-list">
          <input className="chm-fab-find" placeholder="Find a fabric" value={find} onChange={(e) => setFind(e.target.value)} />
          {none !== null && (
            <button type="button" className={`chm-fab-plain${!value ? ' on' : ''}`} onClick={() => onPick('')}>{none}</button>
          )}
          {groups.map(([g, l]) => (
            <div key={g} className="chm-fab-group">
              <div className="chm-fab-head">{GROUP_TITLES[g]}</div>
              <div className="chm-fab-grid">
                {l.map((o) => (
                  <div key={o.key} className="chm-fab-cell">
                    <Swatch o={o} tint={tint} scale={scale} on={o.key === value} onPick={() => onPick(o.key)} />
                    {/* (an entry worn in its own colours said so: in the list it looks as its tinted twin does) */}
                    <span>{o.title}{o.f.colour && ' (own colours)'}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!groups.length && <div className="chm-fab-head">No fabric by that name</div>}
        </div>
      )}
    </div>
  );
}
