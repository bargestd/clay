// Skin mode's panel and options (ADR-0011; ui-spec.md §3, Skin): Tone · Detail & Age · Marks · Makeup in Clay's
// CompactTabbedView. Every value is the DNA's skin, drawn by the shader alone: a drag is live (no bake), the release
// one undo step (model.ts: skinLive, skinSet).
// - Tone: one continuous space, no named tones: a 2D picker over melanin × hemoglobin drawn from the LUT at the
//   pheomelanin ratio (as the cheeks show it: the template's face offset), the three sliders, and a sampler (a picture,
//   or anywhere on screen where the browser has an eye dropper) that inverts the picked colour through the LUT.
//   Uneven tone: the template's mottling (patches of lighter and redder skin) on, or off for an even tone.
// - Detail & Age: roughness and age detail, the wrinkles at rest, and what the age does.
// - Marks: freckles, moles and blemishes (density and seed), and the age spots.
// The wrinkles and the age spots follow the age until set; set, they are the value shown (0 none: Kobina, 27 Nov 2026,
// "setting something to 0 should mean zero"), and the reset hands them back to the age.
// - Makeup: foundation, blush, eyeshadow, liner and lips, each a colour and an amount (skin-face.png's masks).
import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import { create } from 'zustand';
import { Icon } from '@sculptor/ui/icons';
import { Color as ColorField } from '@sculptor/ui/controls';
import { Panel } from '../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../ui/CompactTabbedView';
import { button, buttons, custom, group, note, toggle, type Items } from '../ui/panel/items';
import type { Color, HumanSkin, MakeupLayer, MakeupLayerName } from '../../human/dna.gen';
import { DNA_DEFAULT } from '../../human/dna.gen';
import { MAKEUP_LAYERS, ageSpotsOf, skinAge, skinRgb, toneOf, type SkinJson } from '../../human/skin';
import { ParamField } from '../ui/panel/paramField';
import { useHuman, type HumanEditor } from './model';

export const SKIN_TOOL_DEF = {
  id: 'skin' as const, icon: 'chm.skin', label: 'Skin', key: 'K',
  hint: 'tone (melanin, hemoglobin, pheomelanin), detail and age, marks, makeup',
};

export function skinHint(): string {
  return 'Drag in the tone picker or a value: the skin follows as you drag · the release is one undo step';
}

type SkinTab = 'tone' | 'detail' | 'marks' | 'makeup';
const useSkinUi = create<{ tab: SkinTab }>(() => ({ tab: 'tone' }));

const D = DNA_DEFAULT.skin;
const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
const unhex = (h: string): Color => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

// ---- the tab
export function SkinPanel({ editor }: { editor: HumanEditor }) {
  const tab = useSkinUi((u) => u.tab);
  const tabs: CompactTab[] = [
    { id: 'tone', label: 'Tone', icon: <Icon name="chm.tone" size={12} />, title: 'Melanin, hemoglobin and the pheomelanin ratio: one continuous space', content: <Tone editor={editor} /> },
    { id: 'detail', label: 'Detail', icon: <Icon name="chm.detail" size={12} />, title: 'Detail & Age: the surface\'s roughness, pores and fine lines, and what the age does', content: <Detail editor={editor} /> },
    { id: 'marks', label: 'Marks', icon: <Icon name="chm.marks" size={12} />, title: 'Freckles, moles, blemishes and age spots, each seeded', content: <Marks editor={editor} /> },
    { id: 'makeup', label: 'Makeup', icon: <Icon name="chm.makeup" size={12} />, title: 'Foundation, blush, eyeshadow, liner and lips', content: <Makeup editor={editor} /> },
  ];
  return <CompactTabbedView tabs={tabs} activeId={tab} onActiveChange={(id) => useSkinUi.setState({ tab: id as SkinTab })} ariaLabel="Skin kinds" className="chm-preset-tabs" />;
}

/** a skin field: live while dragged, one undo step on release, reset to the DNA's default */
function SkinField({ editor, k, label, hint, def, pct = true }: { editor: HumanEditor; k: 'melanin' | 'hemoglobin' | 'pheomelaninRatio' | 'roughness' | 'ageDetail' | 'freckles'; label: string; hint: string; def?: number; pct?: boolean }) {
  const v = useHuman((s) => s.dna?.skin[k] ?? D[k]);
  const d = def ?? D[k];
  return (
    <ParamField label={label} value={pct ? v * 100 : v} min={0} max={pct ? 100 : 1} def={pct ? d * 100 : d} step={pct ? 1 : 0.01} precision={pct ? 0 : 2} suffix={pct ? '%' : undefined} hint={hint}
      onLive={(x) => editor.skinLive({ [k]: pct ? x / 100 : x })} onCommit={(x) => void editor.skinSet(label, { [k]: pct ? x / 100 : x })}
      onReset={() => void editor.skinSet(`Reset ${label.toLowerCase()}`, { [k]: d })} />
  );
}

type SkinScaleKey = 'pores' | 'poreSize' | 'detail' | 'detailBrightness' | 'subsurface';
const SCALE_DEF: Record<SkinScaleKey, number> = { pores: 1, poreSize: 1, detail: 1, detailBrightness: 0, subsurface: 1 };
/** one of the skin's optional surface values (the DNA leaves them out until set), shown as a percentage */
function SkinScale({ editor, k, label, hint, min = 0, max }: { editor: HumanEditor; k: SkinScaleKey; label: string; hint: string; min?: number; max: number }) {
  const def = SCALE_DEF[k];
  const v = useHuman((s) => s.dna?.skin[k] ?? def);
  return (
    <ParamField label={label} value={v * 100} min={min} max={max} def={def * 100} step={1} precision={0} suffix="%" hint={hint}
      onLive={(x) => editor.skinLive({ [k]: x / 100 })} onCommit={(x) => void editor.skinSet(label, { [k]: x / 100 })}
      onReset={() => void editor.skinSet(`Reset ${label.toLowerCase()}`, { [k]: def })} />
  );
}

/** a skin value the age gives until it is set (the wrinkles, the age spots): the age's shown while unset, the reset
 *  handing it back to the age */
function ByAgeField({ editor, k, label, hint, byAge }: { editor: HumanEditor; k: 'wrinkles' | 'ageSpots'; label: string; hint: string; byAge: number | null }) {
  const own = useHuman((s) => s.dna?.skin[k]);
  const v = own ?? byAge ?? 0;
  // (a click that moves nothing leaves it following the age)
  const same = (x: number) => own == null && Math.abs(x / 100 - (byAge ?? 0)) < 0.005;
  return (
    <ParamField label={label} value={v * 100} min={0} max={100} def={Math.round((byAge ?? 0) * 1000) / 10} canReset={own != null} step={1} precision={0} suffix="%"
      hint={`${hint}${own == null ? ' · now as the age gives' : ' · set: reset to follow the age'}`} disabled={byAge == null && own == null}
      onLive={(x) => { if (!same(x)) editor.skinLive({ [k]: x / 100 }); }} onCommit={(x) => { if (!same(x)) void editor.skinSet(label, { [k]: x / 100 }); }}
      onReset={() => void editor.skinSet(`${label} by age`, { [k]: undefined })} />
  );
}

/** the lines at rest the age gives (the stage's wrinkles.json), once it is in */
function useWrinklesByAge(editor: HumanEditor, age: number): number | null {
  const [, tick] = useState(0);
  const v = editor.stage?.wrinklesByAge(age) ?? null;
  useEffect(() => {
    if (v != null) return;
    const id = window.setInterval(() => { if (editor.stage?.wrinklesByAge(age) != null) { tick((t) => t + 1); window.clearInterval(id); } }, 250);
    return () => window.clearInterval(id);
  }, [editor, age, v]);
  return v;
}

// ---- Tone
function Tone({ editor }: { editor: HumanEditor }) {
  const j = useSkinJson(editor);
  const uneven = useHuman((s) => s.dna?.skin.unevenTone !== false);
  const items: Items = [
    custom('tone-picker', () => (j ? <TonePicker editor={editor} j={j} /> : <p className="hint">The skin's tables are loading…</p>)),
    custom('melanin', () => <SkinField editor={editor} k="melanin" label="Melanin" hint="The melanin in the skin: very fair to very deep, in even steps of lightness" />),
    custom('hemoglobin', () => <SkinField editor={editor} k="hemoglobin" label="Hemoglobin" hint="The blood under it: sallow to ruddy" />),
    custom('pheo', () => <SkinField editor={editor} k="pheomelaninRatio" label="Pheomelanin" hint="The melanin's red-yellow share: olive and ashen at 0, golden and warm up to red hair's skin at 1" />),
    toggle('Uneven tone', uneven, (on) => void editor.skinSet(on ? 'Uneven tone' : 'Even tone', { unevenTone: on ? undefined : false }),
      { hint: 'Patches of lighter and redder skin across the body, as real skin has. Off: an even tone, the lips, nipples, palms and the face\'s own shading kept' }),
    j && custom('tone-now', () => <ToneNow j={j} />),
    group('Sample a colour', [custom('sampler', () => (j ? <Sampler editor={editor} j={j} /> : null))], { key: 'skin-sampler', open: false }),
    note('A tone is a point in a spectral skin model (melanin, hemoglobin and the pheomelanin share): every human tone is reachable, and the body\'s own variation (lips, palms, the redness of nose and cheeks) comes from the shared template.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

export function useSkinJson(editor: HumanEditor): SkinJson | null {
  const [j, setJ] = useState<SkinJson | null>(editor.stage?.skinJson ?? null);
  useEffect(() => {
    if (j) return;
    const id = window.setInterval(() => { const x = editor.stage?.skinJson; if (x) { setJ(x); window.clearInterval(id); } }, 200);
    return () => window.clearInterval(id);
  }, [editor, j]);
  return j;
}

const PW = 256, PH = 128;
/** the 2D picker: melanin across, hemoglobin up, at the character's pheomelanin ratio, as the cheeks show it */
function TonePicker({ editor, j }: { editor: HumanEditor; j: SkinJson }) {
  const skin = useHuman((s) => s.dna?.skin ?? D);
  const cv = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ m: number; h: number } | null>(null);
  const pheo = Math.round(skin.pheomelaninRatio * 200) / 200;
  useEffect(() => {
    const c = cv.current?.getContext('2d');
    if (!c) return;
    const im = c.createImageData(PW, PH);
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const rgb = skinRgb(j, { melanin: (x + 0.5) / PW, hemoglobin: 1 - (y + 0.5) / PH, pheomelaninRatio: pheo }, true);
      const o = 4 * (y * PW + x);
      im.data[o] = rgb[0] * 255; im.data[o + 1] = rgb[1] * 255; im.data[o + 2] = rgb[2] * 255; im.data[o + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, [j, pheo]);
  const at = (e: RPointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const m = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), h = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height));
    return { m: Math.round(m * 1000) / 1000, h: Math.round(h * 1000) / 1000 };
  };
  const down = (e: RPointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = at(e);
    editor.skinLive({ melanin: drag.current.m, hemoglobin: drag.current.h });
  };
  const move = (e: RPointerEvent) => {
    if (!drag.current) return;
    drag.current = at(e);
    editor.skinLive({ melanin: drag.current.m, hemoglobin: drag.current.h });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d) void editor.skinSet('Skin tone', { melanin: d.m, hemoglobin: d.h });
  };
  const key = (e: RKeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const dm = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0, dh = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
    if (!dm && !dh) return;
    e.preventDefault();
    const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
    void editor.skinSet('Skin tone', { melanin: c(skin.melanin + dm), hemoglobin: c(skin.hemoglobin + dh) });
  };
  return (
    <div className="chm-tone">
      <div className="chm-tone-pad" role="slider" tabIndex={0} aria-label="Skin tone: melanin across, hemoglobin up"
        aria-valuetext={`melanin ${Math.round(skin.melanin * 100)}%, hemoglobin ${Math.round(skin.hemoglobin * 100)}%`}
        title="Drag: melanin across, hemoglobin up (arrows step, ⇧ ×10)" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
        <canvas ref={cv} width={PW} height={PH} />
        <i className="chm-tone-mark" style={{ left: `${skin.melanin * 100}%`, top: `${(1 - skin.hemoglobin) * 100}%` }} />
      </div>
      <div className="chm-tone-axes"><span>fair</span><span>melanin →</span><span>deep</span></div>
    </div>
  );
}

/** the tone on show: the cheek's and the body's colours */
function ToneNow({ j }: { j: SkinJson }) {
  const skin = useHuman((s) => s.dna?.skin ?? D);
  const face = hex(skinRgb(j, skin, true)), body = hex(skinRgb(j, skin, false));
  return (
    <dl className="chm-facts chm-tone-now">
      <dt>Cheek</dt><dd><i className="chm-swatch" style={{ background: face }} /> <code>{face}</code></dd>
      <dt>Body</dt><dd><i className="chm-swatch" style={{ background: body }} /> <code>{body}</code> <span>(the torso: the template's own place)</span></dd>
    </dl>
  );
}

interface EyeDropperCtor { new (): { open(): Promise<{ sRGBHex: string }> } }
/** pick a colour from a picture (a click averages 7 × 7 pixels) or the screen; the tone nearest it in the model */
function Sampler({ editor, j }: { editor: HumanEditor; j: SkinJson }) {
  const [pic, setPic] = useState<string | null>(null);
  const [got, setGot] = useState<{ hex: string; dE: number } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const dropper = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
  useEffect(() => () => { if (pic) URL.revokeObjectURL(pic); }, [pic]);
  useEffect(() => {
    if (!pic) return;
    const im = new Image();
    im.onload = () => {
      const c = cv.current;
      if (!c) return;
      const w = 280, h = Math.round((w * im.height) / im.width);
      c.width = w; c.height = Math.min(h, 360);
      c.getContext('2d', { willReadFrequently: true })?.drawImage(im, 0, 0, w, h);
    };
    im.src = pic;
  }, [pic]);
  const apply = (rgb: number[]) => {
    const t = toneOf(j, rgb, true);
    setGot({ hex: hex(rgb), dE: t.dE });
    void editor.skinSet('Skin tone from a sample', { melanin: round3(t.melanin), hemoglobin: round3(t.hemoglobin), pheomelaninRatio: round3(t.pheomelaninRatio) });
  };
  const click = (e: RMouseEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, r = c.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * c.width), y = Math.round(((e.clientY - r.top) / r.height) * c.height);
    const d = c.getContext('2d', { willReadFrequently: true })?.getImageData(Math.max(0, x - 3), Math.max(0, y - 3), 7, 7).data;
    if (!d) return;
    const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    const n = d.length / 4;
    apply(s.map((v) => v / n / 255));
  };
  return (
    <div className="chm-sampler">
      <div className="chm-seg">
        <button type="button" onClick={() => file.current?.click()} title="Open a picture, then click an evenly lit patch of skin (a cheek or forehead, out of shadow and shine)">
          <Icon name="chm.picture" size={13} /><span>Picture…</span></button>
        {dropper && <button type="button" title="Pick a colour anywhere on screen (a reference picture open in another window)"
          onClick={() => { new dropper().open().then((r) => apply(unhex(r.sRGBHex) as number[])).catch(() => {}); }}>
          <Icon name="chm.pick" size={13} /><span>From screen</span></button>}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setPic(URL.createObjectURL(f)); e.target.value = ''; }} />
      </div>
      {pic && <canvas ref={cv} className="chm-sample-pic" onClick={click} title="Click a patch of skin: the 7 × 7 pixels round it are averaged" />}
      {got && (
        <dl className="chm-facts">
          <dt>Picked</dt><dd><i className="chm-swatch" style={{ background: got.hex }} /> <code>{got.hex}</code></dd>
          <dt>Reached</dt><dd className={got.dE > 6 ? 'chm-warn' : ''}>ΔE {got.dE.toFixed(1)} {got.dE > 6 ? <span>(outside human skin, or the light's colour: the nearest tone is kept)</span> : <span>(the nearest tone, as on a cheek)</span>}</dd>
        </dl>
      )}
    </div>
  );
}
const round3 = (v: number) => Math.round(v * 1000) / 1000;

// ---- Detail & Age
function Detail({ editor }: { editor: HumanEditor }) {
  const age = useHuman((s) => s.dna?.body.age ?? 30);
  const ad = useHuman((s) => s.dna?.skin.ageDetail ?? D.ageDetail);
  const g = skinAge(age, ad);
  const wrByAge = useWrinklesByAge(editor, age);
  const wrOwn = useHuman((s) => s.dna?.skin.wrinkles);
  const surfaceMoved = useHuman((s) => (Object.keys(SCALE_DEF) as SkinScaleKey[]).some((k) => Math.abs((s.dna?.skin[k] ?? SCALE_DEF[k]) - SCALE_DEF[k]) > 1e-4));
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const items: Items = [
    custom('roughness', () => <SkinField editor={editor} k="roughness" label="Roughness" hint="The surface's sheen: oily and glossy at 0, dry and matte at 100%" />),
    custom('ageDetail', () => <SkinField editor={editor} k="ageDetail" label="Age detail" hint="How weathered the skin is for its age: the pores, the fine lines and the age spots, less or more" />),
    custom('wrinkles', () => <ByAgeField editor={editor} k="wrinkles" label="Wrinkles" byAge={wrByAge}
      hint="The face's lines at rest: the forehead, the frown, crow's feet, under the eyes, the nasolabial and marionette folds, round the lips and down the cheeks. 0 none at any age" />),
    group('Surface', [
      custom('pores', () => <SkinScale editor={editor} k="pores" label="Pores" max={200} hint="How deep the pores are, over what the age gives (100%)" />),
      custom('poreSize', () => <SkinScale editor={editor} k="poreSize" label="Pore size" min={25} max={400} hint="The size of the pores and the fine furrows: 100% life size, 400% the old, larger tile" />),
      custom('detail', () => <SkinScale editor={editor} k="detail" label="Detail" max={200} hint="The fine furrows' relief between the pores, over what the age gives (100%)" />),
      custom('detailBrightness', () => <SkinScale editor={editor} k="detailBrightness" label="Detail brightness" min={-100} max={100} hint="The pores' and furrows' tone: darker than the skin round them (−) or lighter (+)" />),
      custom('subsurface', () => <SkinScale editor={editor} k="subsurface" label="Subsurface" max={300} hint="How far the light reaches under the skin: 0 a hard, chalky falloff; more a softer, warmer glow at the shadow's edge" />),
      surfaceMoved && buttons(button(<><Icon name="chm.clear" size={13} /> Reset the surface</>, () => void editor.skinSet('Reset the skin\'s surface', { ...SCALE_DEF }), { title: 'Pores, pore size, detail, its brightness and the subsurface back to their defaults' })),
    ], { key: 'skin-surface' }),
    custom('age-facts', () => (
      <dl className="chm-facts">
        <dt>Age</dt><dd>{Math.round(age)} <span>(Body › Age)</span></dd>
        <dt>Wrinkles</dt><dd>{wrOwn != null ? `${pct(wrOwn)} set` : wrByAge != null ? `${pct(wrByAge)} by age` : '…'} <span>{wrOwn == null && (wrByAge ?? 0) < 0.005 ? '(none at rest before 35)' : ''}</span></dd>
        <dt>Surface</dt><dd>{pct(g.oldTile)} old <span>(the furrows longer and deeper, the pores wider)</span></dd>
        <dt>Pores</dt><dd>{pct(g.pores)} <span>{g.child > 0.5 ? '(a child\'s: almost none)' : ''}</span></dd>
        <dt>Detail</dt><dd>{pct(g.detail / 1.4)}</dd>
        <dt>Subsurface</dt><dd>{g.reach.toFixed(2)}× <span>{g.baby > 0.3 ? '(a baby\'s skin: further, pinker)' : ''}</span></dd>
      </dl>
    )),
    note('The age does the rest on its own: a baby\'s skin smooth, lighter and pinker, with a deeper glow; an old skin rougher and more varied, its thin skin redder, with age spots where the sun falls. An expression folds its own lines in too, deeper on a lined face.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- Marks
function Marks({ editor }: { editor: HumanEditor }) {
  const age = useHuman((s) => s.dna?.body.age ?? 30);
  const ad = useHuman((s) => s.dna?.skin.ageDetail ?? D.ageDetail);
  const spots = ageSpotsOf({ ageDetail: ad }, age);
  const items: Items = [
    custom('freckles', () => <SkinField editor={editor} k="freckles" label="Freckles" hint="Freckles where the sun falls (face, shoulders, arms): more and larger as it grows" />),
    group('Moles', [custom('moles', () => <SeededField editor={editor} k="moles" label="Moles" hint="Dark, round moles anywhere on the body (about 90 at 100%)" />)], { key: 'skin-moles' }),
    group('Blemishes', [custom('blemishes', () => <SeededField editor={editor} k="blemishes" label="Blemishes" hint="Red spots on the face, fewer on the chest, back and shoulders" />)], { key: 'skin-blemishes' }),
    group('Age spots', [custom('ageSpots', () => <ByAgeField editor={editor} k="ageSpots" label="Age spots" byAge={spots}
      hint="Flat brown spots where the sun falls (face, hands, shoulders), from 45 and more with age detail. 0 none at any age" />)], { key: 'skin-age-spots' }),
    note('Each mark is drawn from one shared field at the seed\'s own place: no texture per character. Scars and vitiligo wait for their DNA fields.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

function SeededField({ editor, k, label, hint }: { editor: HumanEditor; k: 'moles' | 'blemishes'; label: string; hint: string }) {
  const l = useHuman((s) => s.dna?.skin[k] ?? D[k]);
  const set = (patch: Partial<typeof l>, what: string) => void editor.skinSet(what, { [k]: { ...l, ...patch } } as Partial<HumanSkin>);
  return (<>
    <ParamField label="Density" value={l.density * 100} min={0} max={100} def={0} step={1} precision={0} suffix="%" hint={hint}
      onLive={(x) => editor.skinLive({ [k]: { ...l, density: x / 100 } } as Partial<HumanSkin>)} onCommit={(x) => set({ density: x / 100 }, `${label}' density`)}
      onReset={() => set({ density: 0 }, `Reset ${label.toLowerCase()}`)} />
    <div className="chm-seed">
      <span>Seed</span><code title="The marks' place in the shared field">{l.seed}</code>
      <button type="button" className="car-btn" title={`Other ${label.toLowerCase()}: a new seed`} onClick={() => set({ seed: (Math.random() * 4294967296) >>> 0 }, `${label}: a new seed`)}>
        <Icon name="chm.seed" size={13} /></button>
    </div>
  </>);
}

// ---- Makeup
const LAYER_TITLES: Record<MakeupLayerName, string> = { foundation: 'Foundation', blush: 'Blush', eyeshadow: 'Eyeshadow', eyeliner: 'Liner', lips: 'Lips' };
const LAYER_HINTS: Record<MakeupLayerName, string> = {
  foundation: 'An even tone over the face, fading at the jaw and hairline (matte)',
  blush: 'The cheeks\' apples, swept toward the temples (powder)',
  eyeshadow: 'The upper lids up toward the brows, and a smudge under the lower lashes (powder)',
  eyeliner: 'The upper lash line with a short wing, the waterline, a lighter line under the lower lashes',
  lips: 'Lipstick to hm08\'s own vermilion border (satin)',
};
const SWATCHES: Record<MakeupLayerName, string[]> = {
  foundation: [],
  blush: ['#e88a8a', '#d9706b', '#c4685a', '#b4534f', '#9c4a52', '#e0a18c'],
  eyeshadow: ['#8c6a52', '#5e4636', '#b08870', '#6d5a7a', '#3d3a46', '#c9a77c'],
  eyeliner: ['#141010', '#2d1f18', '#1c2638', '#3a2a22'],
  lips: ['#a8202c', '#c23a48', '#8a2436', '#b9605a', '#d07a76', '#5c1a24'],
};
const DEFAULT_COLOUR: Record<MakeupLayerName, string> = { foundation: '#c08a6a', blush: '#d9706b', eyeshadow: '#8c6a52', eyeliner: '#141010', lips: '#a8202c' };

function Makeup({ editor }: { editor: HumanEditor }) {
  const j = useSkinJson(editor);
  const any = useHuman((s) => MAKEUP_LAYERS.some((k) => (s.dna?.skin.makeup?.[k]?.amount ?? 0) > 0));
  const items: Items = [
    ...MAKEUP_LAYERS.map((k) => group(LAYER_TITLES[k], [custom(`mk-${k}`, () => <MakeupFields editor={editor} k={k} j={j} />)], { key: `skin-mk-${k}` })),
    any && buttons(button(<><Icon name="chm.clear" size={13} /> Clear the makeup</>, () => void editor.skinSet('Clear the makeup', { makeup: {} }), { title: 'Every layer off (their colours are forgotten)' })),
    note('Each layer is a colour over the skin by its amount, with its own finish. The places are the face\'s masks, the lips to hm08\'s own vermilion border and the liner to the lids\' margins.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

function MakeupFields({ editor, k, j }: { editor: HumanEditor; k: MakeupLayerName; j: SkinJson | null }) {
  const skin = useHuman((s) => s.dna?.skin ?? D);
  const l = skin.makeup?.[k];
  const own = (): Color => (j ? (skinRgb(j, skin, true) as Color) : unhex(DEFAULT_COLOUR[k]));
  const colourNow = l?.color ?? (k === 'foundation' ? own() : unhex(DEFAULT_COLOUR[k]));
  const layer = (patch: Partial<MakeupLayer>): Partial<HumanSkin> => ({ makeup: { ...skin.makeup, [k]: { color: colourNow, amount: l?.amount ?? 0, ...patch } } });
  const title = LAYER_TITLES[k];
  const swatches = k === 'foundation' && j
    ? [-0.12, -0.06, 0, 0.06, 0.12].map((dm) => hex(skinRgb(j, { ...skin, melanin: Math.min(1, Math.max(0, skin.melanin + dm)) }, true)))
    : SWATCHES[k];
  return (<>
    <ParamField label="Amount" value={(l?.amount ?? 0) * 100} min={0} max={100} def={0} step={1} precision={0} suffix="%" hint={LAYER_HINTS[k]}
      onLive={(x) => editor.skinLive(layer({ amount: x / 100 }))} onCommit={(x) => void editor.skinSet(`${title}: amount`, layer({ amount: x / 100 }))}
      onReset={() => void editor.skinSet(`${title} off`, layer({ amount: 0 }))} />
    <ColorField label="Colour" value={hex(colourNow)} onChange={(h) => void editor.skinSet(`${title}: colour`, layer({ color: unhex(h), amount: l?.amount || 0.6 }))} />
    <div className="chm-swatches" role="radiogroup" aria-label={`${title} colours`}>
      {swatches.map((h) => (
        <button key={h} type="button" role="radio" aria-checked={hex(colourNow) === h} className={hex(colourNow) === h ? 'on' : ''} style={{ background: h }}
          title={k === 'foundation' ? `${h}: a shade ${h === swatches[2] ? 'matching the skin' : 'off the skin\'s own'}` : h}
          onClick={() => void editor.skinSet(`${title}: colour`, layer({ color: unhex(h), amount: l?.amount || 0.6 }))} />
      ))}
    </div>
  </>);
}

// ---- the top bar while Skin is in hand
export function SkinOptions({ editor }: { editor: HumanEditor }) {
  const j = useSkinJson(editor);
  const skin = useHuman((s) => s.dna?.skin ?? D);
  const face = j ? hex(skinRgb(j, skin, true)) : null;
  const mk = MAKEUP_LAYERS.filter((k) => (skin.makeup?.[k]?.amount ?? 0) > 0).length;
  return (<>
    <span className="chm-opt"><Icon name="chm.skin" size={14} /><span>Skin</span></span>
    {face && <span className="veh-hint" title="The tone on show, as on the cheek"><i className="chm-swatch" style={{ background: face }} /> {face}</span>}
    {mk > 0 && <span className="veh-hint" title="Makeup layers on">{mk} makeup layer{mk > 1 ? 's' : ''}</span>}
  </>);
}
