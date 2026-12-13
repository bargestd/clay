// Head mode's panel, options and picture overlay (ADR-0009; ui-spec.md, Head): the four tools' properties, and the
// identity check the bake reports. The work on the picture is head.ts's.
// Transform's panel (Kobina, 20 Nov 2026): each feature with a slider under it, then Nose, Lips and Chin, Clay's people
// window's lists as sliders (faceSettings.ts: directions over the landmarks' sculpt, read back from it, so a dot
// dragged shows in them). Using a slider picks its feature on the face, as pressing one of its dots picks it here.
// 21 Nov 2026: the four tools are compact tabs, in the toolbar's order (Transform, Sculpt, Teeth & Eye, Face blend): a
// tab picks its tool, as the toolbar does, and the toolbar's pick shows its tab. Transform's features are one row
// each, label, slider, reset; a feature with two sides (an eye, a brow, a cheek, an ear) is one row, its L and R
// sliders each with its own reset.
// 24 Nov 2026: the eyes and the ears have groups of their own under Transform (Eye, Ear: faceSettings.ts
// EYE_SIDE_FIELDS, EAR_SIDE_FIELDS), their DNA's own per-side fields, so neither moves anything but itself; their
// rows leave Transform's list. The third tab is Teeth & Eyeball, the head's hair hidden while it is open.
import { Fragment, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../ui/CompactTabbedView';
import { button, buttons, custom, group, note, section, type Items } from '../ui/panel/items';
import { DNA_RANGES, FACE_REGIONS, type HumanDNA } from '../../human/dna.gen';
import { ParamField } from '../ui/panel/paramField';
import { ResetIcon } from '../ui/ResetIcon';
import { EYE_SHAPES, EYE_SPACINGS, FACE_FIELDS, FACE_GROUPS, faceFrame, featureSetting, fieldValue, isEyeShape, readSettings, sideFields, sidePath, sideValue, withEyeShape, withField, withSides, writeSettings, type EyeShape, type FaceField, type FaceFrame, type FaceSetting, type Side, type SideField, type SideGroup } from './faceSettings';
import { LASH_CARDS, REGION_TITLES, SLOT_AT, TEETH_FROM_AGE, lashesOf, setDots, useHead, type HeadTool } from './head';
import { useHuman, type HumanEditor } from './model';
import { lipRgb } from '../../human/skin';
import { RefImagesPanel } from './RefImagesPanel';

/** the Head tools, in the toolbar's order and the tabs' (`tab`: the tab's own shorter name) */
export const HEAD_TOOL_DEFS: { id: HeadTool; icon: string; label: string; tab?: string; key?: string; hint: string }[] = [
  { id: 'transform', icon: 'chm.transform', label: 'Transform', key: 'T', hint: 'move a feature (an eye, the nose, the mouth, the jaw…); ⇧ scales it, Alt turns it' },
  { id: 'sculpt', icon: 'chm.sculpt', label: 'Sculpt', key: 'S', hint: 'drag the face\'s landmarks; symmetry mirrors each move to the other side' },
  { id: 'mouth', icon: 'chm.mouth', label: 'Teeth & Eyeball', hint: 'the lash set and the teeth, seen through a section of the head, the hair out of the way' },
  { id: 'head-blend', icon: 'chm.faceBlend', label: 'Face blend', hint: 'blend a region of the face toward one of three presets: press a region and drag toward a slot' },
];

export function headHint(t: HeadTool): string {
  if (t === 'head-blend') return 'Press a region of the face and drag toward a slot: the region takes more of that preset';
  if (t === 'transform') return 'Drag a feature\'s dot: it moves · ⇧ drag scales it · Alt drag turns it · X symmetry';
  if (t === 'sculpt') return 'Drag a dot: the face follows as near as a real face can · X symmetry';
  return 'The head cut down the middle: the teeth and tongue inside, the eyeballs in their sockets (the hair hidden meanwhile)';
}

const mm = (x: number) => `${(x * 1000).toFixed(1)}`;
const sideOf = (id: string) => (id.endsWith('-l') ? 'left' : id.endsWith('-r') ? 'right' : '');
const pretty = (id: string) => id.replace(/-[lr]$/, '').replace(/-/g, ' ');

/** keep a DNA from the Head panel: one undo step */
const keep = (editor: HumanEditor, label: string, f: (d: HumanDNA) => HumanDNA) => {
  const d = useHuman.getState().dna;
  if (d) void editor.commit(label, f(d));
};

// ---- the tab
export function HeadPanel({ editor }: { editor: HumanEditor }) {
  const s = useHuman(useShallow((x) => ({ mode: x.mode, tool: x.headTool, dna: x.dna })));
  if (!s.dna) return null;
  const pick = (t: HeadTool) => useHuman.setState({ mode: 'head', headTool: t });
  const tabs: CompactTab[] = HEAD_TOOL_DEFS.map((t) => ({
    id: t.id, label: t.tab ?? t.label, icon: <Icon name={t.icon} size={12} />,
    title: `${t.label}${t.key ? ` (${t.key})` : ''}: ${t.hint}`,
    content: t.id === s.tool ? <HeadToolPane editor={editor} tool={t.id} /> : null,
  }));
  return <CompactTabbedView tabs={tabs} activeId={s.tool} onActiveChange={(id) => pick(id as HeadTool)} ariaLabel="Head tools" className="chm-preset-tabs" />;
}

/** a tool's tab: its settings, and the identity check the bake reports */
function HeadToolPane({ editor, tool }: { editor: HumanEditor; tool: HeadTool }) {
  const s = useHuman(useShallow((x) => ({ mode: x.mode, dna: x.dna, report: x.report, manifest: x.manifest })));
  const h = useHead();
  if (!s.dna) return null;
  const dna = s.dna;
  const def = HEAD_TOOL_DEFS.find((t) => t.id === tool)!;
  const symmetry = custom('symmetry', () => (<>
    <label className="switch-row mdl-sw" title="Mirror each move to the other side (X)"><span>Symmetry</span>
      <button type="button" role="switch" aria-checked={h.symmetry} className={`sw${h.symmetry ? ' on' : ''}`} onClick={() => useHead.setState({ symmetry: !h.symmetry })}><i /></button></label>
    <DotsSwitch dots={h.dots} />
  </>));
  const [aMin, aMax, aDef] = DNA_RANGES['face.asymmetry'];
  const asymmetry = custom('asymmetry', () => (
    <ParamField label="Asymmetry" value={dna.face.asymmetry} min={aMin} max={aMax} def={aDef} step={0.01} precision={2}
      hint="How much of the presets' own unevenness the face keeps: 0 symmetric, 1 all of it"
      onLive={(v) => editor.preview({ ...dna, face: { ...dna.face, asymmetry: v } })}
      onCommit={(v) => keep(editor, 'Asymmetry', (d) => ({ ...d, face: { ...d.face, asymmetry: v } }))}
      canReset={dna.face.asymmetry !== aDef} onReset={() => keep(editor, 'Asymmetry', (d) => ({ ...d, face: { ...d.face, asymmetry: aDef } }))} />
  ));
  let body: Items = [];
  if (tool === 'head-blend') body = blendItems(editor, dna, s.manifest?.presets.map((p) => p.id) ?? []);
  else if (tool === 'transform') body = transformItems(editor, dna, symmetry);
  else if (tool === 'sculpt') body = sculptItems(editor, dna, symmetry, asymmetry);
  else body = mouthItems(editor, dna);
  const f = s.report?.face;
  return <Panel body items={[
    // (the panel open while another mode has the picture: its tool, a click away)
    s.mode !== 'head' && note(<>The picture is with another tool. <button type="button" className="chm-link" onClick={() => useHuman.setState({ mode: 'head', headTool: tool })}>Use {def.label}</button> to work on the face.</>, { inline: true }),
    ...body,
    f && group('Identity', [
      custom('identity', () => (
        <dl className="chm-facts">
          <dt>From the mean</dt><dd>{f.identityD.toFixed(2)} <span>(whitened)</span></dd>
          <dt>Nearest source</dt><dd className={f.pushed ? 'chm-warn' : ''}>{f.nearestSource < 0 ? 'none' : f.nearestSource.toFixed(2)} <span>(kept ≥ {f.dMin.toFixed(1)})</span></dd>
          <dt>Sculpt</dt><dd>{Object.keys(dna.face.sculpt).length ? `${f.sculptMissMm.toFixed(2)} mm from the dots, at worst` : 'none'}</dd>
        </dl>
      )),
      f.pushed && note('This face came too near a source identity: the bake moved it out to the minimum distance.', { tone: 'warn', inline: true }),
      note('Until the face library (Phase 4b) the sources are 32 synthetic identities, so the check runs end to end.', { tone: 'tip' }),
    ], { key: 'head-identity', open: false }),
    custom('ref-images', () => <RefImagesPanel editor={editor} />),
  ]} />;
}

// ---- Blend: the slots, and each region's blend
function blendItems(editor: HumanEditor, dna: HumanDNA, presets: string[]): Items {
  const { slots, region } = useHead.getState();
  const setSlot = (i: number, id: string) => {
    const next = [...slots] as [string, string, string];
    next[i] = id;
    useHead.setState({ slots: next });
  };
  return [
    group('Slots', [custom('slots', () => (
      <div className="chm-slots">
        {slots.map((id, i) => (
          <label key={i} className="chm-slot">
            <span className={`chm-slot-dot chm-slot-${i}`}>{i + 1}</span>
            <select value={id} onChange={(e) => setSlot(i, e.target.value)} aria-label={`Slot ${i + 1}`}>
              <option value="">Empty</option>
              {presets.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        ))}
      </div>
    )), !slots.some(Boolean) && note('Put a preset in a slot, then drag a region of the face toward it.', { tone: 'tip' })], { key: 'blend-slots' }),
    group('Regions', FACE_REGIONS.map((r) => custom(`region-${r}`, () => {
      const list = dna.face.regionBlends[r] ?? [];
      return (
        <div className={`chm-region ${region === r ? 'on' : ''}`}>
          <span className="chm-region-name">{REGION_TITLES[r]}</span>
          <span className="chm-region-mix">{list.length ? list.map((w) => `${w.presetId} ${Math.round(w.weight * 100)}%`).join(' · ') : <em>as the face</em>}</span>
          <button type="button" className="veh-ghost" disabled={!list.length} title={`The ${REGION_TITLES[r].toLowerCase()} as the rest of the face`}
            aria-label={`Reset the ${REGION_TITLES[r].toLowerCase()}`} onClick={() => keep(editor, `Reset the ${REGION_TITLES[r].toLowerCase()}`, (d) => {
              const regionBlends = { ...d.face.regionBlends };
              delete regionBlends[r];
              return { ...d, face: { ...d.face, regionBlends } };
            })}><Icon name="chm.reset" size={13} /></button>
        </div>
      );
    })), { key: 'blend-regions' }),
    note('A region takes its own shape controls from the presets it is dragged toward; the rest of the face stays.', { tone: 'tip' }),
  ];
}

// ---- Transform: the features, each with its slider; then Nose, Lips and Chin
/** a feature picked (a slider used, a preset taken): its dots marked on the face (head.ts follows useHead) */
const pickFeature = (id: string) => { if (useHead.getState().feature !== id) useHead.setState({ feature: id }); };

/** a face setting's slider (faceSettings.ts): live while dragged, one undo step on release; using it picks its feature */
function SettingField({ editor, frame, list, values, i, title, name, bare, inset }: { editor: HumanEditor; frame: FaceFrame | null; list: readonly FaceSetting[]; values: number[]; i: number; title: string; name?: string; bare?: boolean; inset?: string }) {
  const s = list[i];
  const to = (d: HumanDNA, v: number) => (frame ? writeSettings(frame, list, d, { [s.id]: v }) : d);
  const label = `${title}: ${(name ?? s.label).toLowerCase()}`;
  const named = bare || !!inset;
  return (
    <div className="chm-setting" onPointerDownCapture={() => pickFeature(s.feature)}>
      <ParamField label={inset ?? name ?? s.label} value={values[i]} min={s.min} max={s.max} def={s.def} step={s.step} precision={s.precision} suffix={s.suffix} bare={!inset && bare} inset={!!inset}
        hint={frame ? `${named ? `${title}, ${name ?? s.label}: ` : ''}${s.hint}` : `${s.hint} (once the face has baked)`} disabled={!frame}
        onLive={(v) => { pickFeature(s.feature); const d = useHuman.getState().dna; if (d && frame) editor.preview(to(d, v)); }}
        onCommit={(v) => { pickFeature(s.feature); keep(editor, label, (d) => to(d, v)); }} />
    </div>
  );
}

/** a DNA field among a group's settings (faceSettings.ts FACE_FIELDS): a bake's field previews the bake while
 *  dragged, the skin's sets the shader's uniforms (no bake); one undo step on release; its presets as buttons over it */
function FieldRow({ editor, f, title }: { editor: HumanEditor; f: FaceField; title: string }) {
  const v = useHuman((x) => (x.dna ? fieldValue(x.dna, f.path) : 0));
  const [min, max, def] = DNA_RANGES[f.path];
  const label = `${title}: ${f.label.toLowerCase()}`;
  const live = (x: number) => {
    pickFeature(f.feature);
    const d = useHuman.getState().dna;
    if (!d) return;
    if (f.skin) editor.skinLive({ [f.path.slice('skin.'.length)]: x });
    else editor.preview(withField(d, f.path, x));
  };
  const commit = (x: number, what = label) => { pickFeature(f.feature); keep(editor, what, (d) => withField(d, f.path, x)); };
  const near = (x: number) => Math.abs(v - x) < 0.0005;
  return (
    <div className="chm-setting" onPointerDownCapture={() => pickFeature(f.feature)}>
      {f.presets && (
        <div className="chm-expr-grid chm-face-presets chm-face-presets-3" role="group" aria-label={f.label}>
          {f.presets.map((p) => (
            <button key={p.name} type="button" className={`chm-expr-btn${near(p.value) ? ' on' : ''}`} aria-pressed={near(p.value)} title={`${p.name}: ${p.hint}`}
              onClick={() => commit(p.value, `${title}: ${p.name.toLowerCase()}`)}>{p.name}</button>
          ))}
        </div>
      )}
      {f.path === 'skin.lipColor'
        ? <LipColour editor={editor} label={f.label} hint={f.hint} value={v} min={min} max={max} def={def} onLive={live} onCommit={(x) => commit(x)} />
        : f.shown
          ? <ParamField label={f.label} value={f.shown.to(v)} min={f.shown.min} max={f.shown.max} def={f.shown.def} step={f.shown.step} precision={f.shown.precision} suffix={f.shown.suffix} hint={f.hint}
            onLive={(x) => live(f.shown!.from(x))} onCommit={(x) => commit(f.shown!.from(x))} />
          : <ParamField label={f.label} value={v} min={min} max={max} def={def} step={0.01} precision={2} hint={f.hint}
            onLive={live} onCommit={(x) => commit(x)} />}
    </div>
  );
}

/** the lip colour's slider: its path from pale pink to deep brown, as the lips would show on this skin, the handle
 *  where it is now; no number (Kobina, 21 Nov 2026: "why can't I move the lips color slide without a number slider").
 *  A press or a drag puts the colour under the pointer, live (the skin's uniforms), the release keeps it (one undo
 *  step); ← → a step of 0.05 (⇧ 0.25), Home / End the ends; a double-click and the reset button go back to the
 *  skin's own */
function LipColour({ editor, label, hint, value, min, max, def, onLive, onCommit }: {
  editor: HumanEditor; label: string; hint: string; value: number; min: number; max: number; def: number;
  onLive(v: number): void; onCommit(v: number): void;
}) {
  const skin = useHuman((x) => x.dna?.skin);
  const id = useId();
  const strip = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<number | null>(null);
  // (the press's pointer, the value it started from: the store has the live value meanwhile, the colour shown)
  const drag = useRef({ pid: -1, v: value, from: value }).current;
  const j = editor.stage?.skinJson;
  if (!skin || !j) return null;
  const stops = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((t) => `${hexOf(lipRgb(j, skin, t))} ${((t + 1) / 2) * 100}%`);
  const now = held ?? value;
  const at = (now - min) / (max - min);
  const round = (x: number) => Math.round(Math.min(max, Math.max(min, x)) * 100) / 100;
  const valueAt = (clientX: number) => {
    const r = strip.current!.getBoundingClientRect();
    return round(min + ((clientX - r.left) / Math.max(1, r.width)) * (max - min));
  };
  const show = (x: number) => { drag.v = x; setHeld(x); onLive(x); };
  const end = (keep: boolean) => {
    if (drag.pid < 0) return;
    drag.pid = -1;
    setHeld(null);
    if (keep && Math.abs(drag.v - drag.from) >= 0.005) onCommit(drag.v); else onLive(drag.from);
  };
  const step = (e: ReactKeyboardEvent) => {
    const big = e.shiftKey ? 0.25 : 0.05;
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? value + big : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? value - big
      : e.key === 'Home' ? min : e.key === 'End' ? max : null;
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    const x = round(to);
    if (x !== value) { onLive(x); onCommit(x); }
  };
  const words = (x: number) => (x <= -0.75 ? 'pale pink' : x <= -0.25 ? 'rosy' : x < 0.25 ? 'as the skin gives' : x < 0.75 ? 'warm brown' : 'deep brown');
  return (
    <div className="chm-param">
      <div className="acc-scrub acc-scrub--dock" title={hint}>
        <div className="scrubby-field scrubby-field--inline">
          <span id={id} className="scrubby-label">{label}</span>
          <div ref={strip} className={`chm-lip-strip${held !== null ? ' is-drag' : ''}`} role="slider" tabIndex={0} aria-labelledby={id}
            aria-valuemin={min} aria-valuemax={max} aria-valuenow={now} aria-valuetext={`${now.toFixed(2)}, ${words(now)}`}
            title={`${label}: ${words(now)} (${now.toFixed(2)}) · drag, or click a place on it · double-click: the skin's own`}
            style={{ background: `linear-gradient(90deg, ${stops.join(', ')})` }}
            onPointerDown={(e) => {
              if (e.button !== 0 || drag.pid >= 0) return;
              e.preventDefault();
              strip.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
              try { strip.current?.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
              drag.pid = e.pointerId;
              drag.from = value;
              show(valueAt(e.clientX));
            }}
            onPointerMove={(e) => { if (e.pointerId === drag.pid) { const x = valueAt(e.clientX); if (x !== drag.v) show(x); } }}
            onPointerUp={(e) => { if (e.pointerId === drag.pid) end(true); }}
            onPointerCancel={(e) => { if (e.pointerId === drag.pid) end(false); }}
            onLostPointerCapture={(e) => { if (e.pointerId === drag.pid) end(true); }}
            onKeyDown={(e) => { if (e.key === 'Escape' && drag.pid >= 0) { e.preventDefault(); e.stopPropagation(); const p = drag.pid; drag.pid = -1; try { strip.current?.releasePointerCapture(p); } catch { /* released */ } setHeld(null); onLive(drag.from); } else step(e); }}
            onDoubleClick={() => { if (Math.abs(value - def) >= 0.005) { onLive(def); onCommit(def); } }}>
            <i style={{ left: `${at * 100}%` }} />
          </div>
        </div>
      </div>
      <button type="button" className="chm-icon" title={`Reset to the skin's own (${def})`} disabled={Math.abs(value - def) < 0.005}
        onClick={() => { onLive(def); onCommit(def); }}>
        <ResetIcon size={13} />
      </button>
    </div>
  );
}
const hexOf = (c: readonly number[]) => `#${c.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`;

function transformItems(editor: HumanEditor, dna: HumanDNA, symmetry: Items[number]): Items {
  const face = editor.face;
  if (!face) return [];
  const { feature, symmetry: sym } = useHead.getState();
  const frame = faceFrame(face, editor.landmarks, editor.faceScale());
  const resetFeature = (id: string) => keep(editor, `Reset ${id}`, (d) => {
    const f = face.features.find((x) => x.id === id)!;
    const m = useHead.getState().symmetry && f.mirror ? face.features.find((x) => x.id === f.mirror) : undefined;
    const sculpt = { ...d.face.sculpt };
    for (const l of [...f.landmarks, ...(m?.landmarks ?? [])]) delete sculpt[l];
    return { ...d, face: { ...d.face, sculpt } };
  });
  return [
    group('Transform', [
      symmetry,
      custom('features', () => {
        // (a feature with two sides is one row, its left then its right; a side without its twin, a row of its own)
        const rows: (typeof face.features)[] = [];
        for (const f of face.features) {
          if (SIDE_FEATURES.has(f.id.replace(/-[lr]$/, ''))) continue;
          const twin = f.mirror ? face.features.find((x) => x.id === f.mirror) : undefined;
          if (twin && sideOf(f.id) === 'right') continue;
          rows.push(twin && sideOf(f.id) === 'left' ? [f, twin] : [f]);
        }
        return (
          <ul className="chm-features chm-features-rows">
            {rows.map((sides) => {
              const pair = sides.length > 1, first = sides[0];
              const movedOf = (f: (typeof sides)[number]) => f.landmarks.some((l) => dna.face.sculpt[l]);
              const on = sides.some((f) => f.id === feature);
              return (
                <li key={first.id} className={`${pair ? 'pair' : ''}${on ? ' on' : ''}`}>
                  <button type="button" className="chm-feature" onClick={() => useHead.setState({ feature: on ? null : first.id })}
                    title={`${first.title}: ${pair ? 'each side\'s' : 'its'} ${first.landmarks.length} landmarks move together (click to mark ${pair ? 'the left' : 'it'} on the face)`}>
                    {first.title}{sides.some(movedOf) && <span className="chm-moved" title="Moved">•</span>}
                  </button>
                  {sides.map((f) => {
                    const side = sideOf(f.id);
                    const title = `${f.title}${side ? ` (${side})` : ''}`;
                    const st = featureSetting(face, f.id, sym);
                    // the jaw's and the chin's are Chin's own settings: read with the rest of Chin, so both sliders agree
                    const g = st && FACE_GROUPS.find((x) => x.settings.some((y) => y.id === st.id));
                    const list = g ? g.settings : st ? [st] : [];
                    const i = st ? list.findIndex((y) => y.id === st.id) : -1;
                    return (
                      <Fragment key={f.id}>
                        {st && i >= 0
                          ? <SettingField editor={editor} frame={frame} list={list} values={frame ? readSettings(frame, list, dna.face.sculpt) : list.map((y) => y.def)} i={i} title={title} name={st.label}
                            bare={!pair} inset={pair ? (side === 'left' ? 'L' : 'R') : undefined} />
                          : <span className="chm-setting" />}
                        <button type="button" className="veh-ghost chm-frow-reset" disabled={!movedOf(f)} title={`${title}: back as the face has it`} aria-label={`Reset ${title.toLowerCase()}`}
                          onClick={() => resetFeature(f.id)}><Icon name="chm.reset" size={13} /></button>
                      </Fragment>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        );
      }),
    ], { key: 'transform' }),
    note('Drag one of the feature\'s dots: it moves in the view\'s plane. ⇧ + drag up or down scales it; Alt + drag turns it about the view. Its slider follows.', { tone: 'tip' }),
    ...sideGroups(editor, dna),
    ...settingGroups(editor, dna, frame),
  ];
}

/** the features with groups of their own (Eye, Ear), out of Transform's list */
const SIDE_FEATURES = new Set(['eye', 'ear']);
const SIDES: readonly Side[] = ['l', 'r'];
const featureOf = (g: SideGroup, side: Side) => `${g === 'eyeShape' ? 'eye' : 'ear'}-${side}`;

/** an eye's or an ear's field on one side: its slider (inset L or R) and its reset. With symmetry on, the other side
 *  follows (the tilt mirrored) */
function SideSlider({ editor, g, side, f, title }: { editor: HumanEditor; g: SideGroup; side: Side; f: SideField; title: string }) {
  const v = useHuman((x) => (x.dna ? sideValue(x.dna, g, side, f.key) : 0));
  const sym = useHead((h) => h.symmetry);
  const [min, max, def] = DNA_RANGES[sidePath(g, side, f.key)];
  const label = `${title} (${side === 'l' ? 'left' : 'right'}): ${f.label.toLowerCase()}`;
  const feature = featureOf(g, side);
  const to = (d: HumanDNA, x: number) => withSides(d, g, side, { [f.key]: x }, sym);
  const live = (x: number) => { pickFeature(feature); const d = useHuman.getState().dna; if (d) editor.preview(to(d, x)); };
  const commit = (x: number) => { pickFeature(feature); keep(editor, label, (d) => to(d, x)); };
  const sh = f.shown;
  return (<>
    <div className="chm-setting" onPointerDownCapture={() => pickFeature(feature)}>
      <ParamField label={side === 'l' ? 'L' : 'R'} inset value={sh ? sh.to(v) : v} min={sh ? sh.min : min} max={sh ? sh.max : max} def={sh ? sh.def : def}
        step={sh ? sh.step : f.step} precision={sh ? sh.precision : f.precision} suffix={sh ? sh.suffix : f.suffix}
        hint={`${title}, ${f.label} (${side === 'l' ? 'the face\'s left' : 'the face\'s right'}${sym ? ', the other side with it' : ''}): ${f.hint}`}
        onLive={(x) => live(sh ? sh.from(x) : x)} onCommit={(x) => commit(sh ? sh.from(x) : x)} />
    </div>
    <button type="button" className="veh-ghost chm-frow-reset" disabled={Math.abs(v - def) < 1e-4} title={`${label}: back as the face has it${sym ? ' (both sides)' : ''}`}
      aria-label={`Reset ${label}`} onClick={() => commit(def)}><Icon name="chm.reset" size={13} /></button>
  </>);
}

/** an eye's or an ear's fields, a row each: the left and the right slider, each with its reset */
function SideRows({ editor, g }: { editor: HumanEditor; g: SideGroup }) {
  const feature = useHead((h) => h.feature);
  const title = g === 'eyeShape' ? 'Eye' : 'Ear';
  return (
    <ul className="chm-features chm-features-rows chm-side-rows">
      {sideFields(g).map((f) => {
        const on = feature === featureOf(g, 'l') || feature === featureOf(g, 'r');
        return (
          <li key={f.key} className={`pair${on ? ' on' : ''}`}>
            <button type="button" className="chm-feature" title={`${f.label}: ${f.hint} (click to mark the ${title.toLowerCase()}s on the face)`}
              onClick={() => useHead.setState({ feature: on ? null : featureOf(g, 'l') })}>{f.label}</button>
            {SIDES.map((side) => <SideSlider key={side} editor={editor} g={g} side={side} f={f} title={title} />)}
          </li>
        );
      })}
    </ul>
  );
}

/** an eye shape's buttons (both eyes): on while both eyes have its values */
function EyeShapes({ editor, list, label }: { editor: HumanEditor; list: readonly EyeShape[]; label: string }) {
  const dna = useHuman((x) => x.dna);
  if (!dna) return null;
  return (
    <div className="chm-expr-grid chm-face-presets" role="group" aria-label={label}>
      {list.map((x) => {
        const on = isEyeShape(dna, x);
        return (
          <button key={x.name} type="button" className={`chm-expr-btn${on ? ' on' : ''}`} aria-pressed={on} title={`${x.name}: ${x.hint} (both eyes; ${label.toLowerCase()} only)`}
            onClick={() => { pickFeature('eye-l'); keep(editor, `Eyes: ${x.name.toLowerCase()}`, (d) => withEyeShape(d, x)); }}>{x.name}</button>
        );
      })}
    </div>
  );
}

/** Eye and Ear: each side's own fields (the DNA's face.eyeShape, face.earShape), the eye shapes as buttons */
function sideGroups(editor: HumanEditor, dna: HumanDNA): Items {
  const reset = (g: SideGroup, what: string) => buttons(button(`Reset the ${what}`, () => keep(editor, `Reset the ${what}`, (d) => {
    const face = { ...d.face };
    delete face[g];
    return { ...d, face };
  }), { title: `Every ${what.slice(0, -1)} setting back to as the face has it, both sides (one undo step)` }));
  const set = (g: SideGroup) => !!dna.face[g] && Object.keys(dna.face[g]!).length > 0;
  return [
    group('Eye', [
      section('Shape', [custom('eye-shapes', () => <EyeShapes editor={editor} list={EYE_SHAPES} label="Eye shapes" />)], { key: 'eye-shape' }),
      section('Spacing', [custom('eye-spacings', () => <EyeShapes editor={editor} list={EYE_SPACINGS} label="Eye spacing" />)], { key: 'eye-spacing' }),
      custom('eye-rows', () => <SideRows editor={editor} g="eyeShape" />),
      set('eyeShape') && reset('eyeShape', 'eyes'),
      note('On the face: an eye\'s corner dots set its width, its lid dots its height, its centre dot its place (up, down, in, out); ⇧ + drag scales it, Alt + drag turns it. Only the eye moves.', { tone: 'tip' }),
    ], { key: 'face-eye' }),
    group('Ear', [
      custom('ear-rows', () => <SideRows editor={editor} g="earShape" />),
      set('earShape') && reset('earShape', 'ears'),
      note('On the face: an ear\'s top dot sets its upper outwardness, its lobe dot the whole ear\'s, either one dragged up, down, forward or back moves it; ⇧ + drag sizes it, Alt + drag turns it. Only the ear moves.', { tone: 'tip' }),
    ], { key: 'face-ear' }),
  ];
}

/** Nose, Lips and Chin: Clay's people window's settings, its nose shapes and chin types as buttons */
function settingGroups(editor: HumanEditor, dna: HumanDNA, frame: FaceFrame | null): Items {
  return FACE_GROUPS.map((g) => {
    const values = frame ? readSettings(frame, g.settings, dna.face.sculpt) : g.settings.map((s) => s.def);
    const near = (i: number, v: number) => Math.abs(values[i] - v) < g.settings[i].step * 0.5;
    // (the group's DNA fields: the lips' own and their colour)
    const fields = g.sections.flatMap((sec) => sec.ids).map((id) => FACE_FIELDS[id]).filter((f): f is FaceField => !!f);
    const changed = g.settings.some((s, i) => !near(i, s.def)) || fields.some((f) => fieldValue(dna, f.path) !== DNA_RANGES[f.path][2]);
    const field = (id: string) => {
      const i = g.settings.findIndex((s) => s.id === id);
      if (i >= 0) return custom(`${g.id}-${id}`, () => <SettingField editor={editor} frame={frame} list={g.settings} values={values} i={i} title={g.title} />);
      const f = FACE_FIELDS[id];
      return f && custom(`${g.id}-${id}`, () => <FieldRow editor={editor} f={f} title={g.title} />);
    };
    const p = g.presets;
    // (a preset's fields: its values for the group's DNA fields, the nose's top width and hump)
    const fieldsOf = (x: { values: Readonly<Record<string, number>> }) => fields.filter((f) => x.values[f.id] !== undefined);
    const presets = p && custom(`${g.id}-presets`, () => (
      <div className="chm-expr-grid chm-face-presets" role="group" aria-label={p.title}>
        {p.list.map((x) => {
          const on = g.settings.every((s, i) => x.values[s.id] === undefined || near(i, x.values[s.id]))
            && fieldsOf(x).every((f) => Math.abs(fieldValue(dna, f.path) - x.values[f.id]) < 0.005);
          return (
            <button key={x.name} type="button" className={`chm-expr-btn${on ? ' on' : ''}`} aria-pressed={on} disabled={!frame} title={`${x.name}: ${p.hint}`}
              onClick={() => {
                pickFeature(g.settings.find((s) => x.values[s.id] !== undefined)?.feature ?? g.settings[0].feature);
                keep(editor, `${g.title}: ${x.name.toLowerCase()}`, (d) => {
                  const withFields = fieldsOf(x).reduce((y, f) => withField(y, f.path, x.values[f.id]), d);
                  return frame ? writeSettings(frame, g.settings, withFields, x.values) : withFields;
                });
              }}>{x.name}</button>
          );
        })}
      </div>
    ));
    const defaults = Object.fromEntries(g.settings.map((s) => [s.id, s.def]));
    return group(g.title, [
      ...g.sections.map((sec) => section(sec.title, [sec.presets && presets, ...sec.ids.map(field)], { key: `${g.id}-${sec.title}` })),
      changed && buttons(button(`Reset the ${g.title.toLowerCase()}`, () => keep(editor, `Reset the ${g.title.toLowerCase()}`, (d) => {
        const back = fields.reduce((x, f) => withField(x, f.path, DNA_RANGES[f.path][2]), d);
        return frame ? writeSettings(frame, g.settings, back, defaults) : back;
      }),
        { title: `Every ${g.title.toLowerCase()} setting back to as the face has it (one undo step); dots dragged by hand beyond them stay` })),
      g.note && note(g.note, { tone: 'tip' }),
    ], { key: `face-${g.id}` });
  });
}

// ---- Sculpt: the landmarks moved
function sculptItems(editor: HumanEditor, dna: HumanDNA, symmetry: Items[number], asymmetry: Items[number]): Items {
  const face = editor.face;
  const { landmark } = useHead.getState();
  const moved = Object.entries(dna.face.sculpt);
  return [
    group('Sculpt', [symmetry, asymmetry], { key: 'sculpt' }),
    landmark && face && note(`${pretty(landmark)}${sideOf(landmark) ? ` (${sideOf(landmark)})` : ''}: ${face.text[landmark] ?? ''}`, { inline: true }),
    group(`Moved · ${moved.length}`, [
      custom('moved', () => (moved.length ? (
        <ul className="chm-pins">
          {moved.map(([id, v]) => (
            <li key={id}><span>{pretty(id)}{sideOf(id) && <em> {sideOf(id)}</em>} <em>{mm(v[0])}, {mm(v[1])}, {mm(v[2])} mm</em></span>
              <button type="button" className="veh-ghost" title="Back as the face has it" aria-label={`Reset ${id}`} onClick={() => keep(editor, `Reset ${id}`, (d) => {
                const sculpt = { ...d.face.sculpt };
                delete sculpt[id];
                return { ...d, face: { ...d.face, sculpt } };
              })}><Icon name="x" size={12} /></button></li>
          ))}
        </ul>
      ) : <p className="hint">Nothing sculpted. Drag a dot on the face.</p>)),
      moved.length > 0 && buttons(button('Reset the sculpt', () => keep(editor, 'Reset the sculpt', (d) => ({ ...d, face: { ...d.face, sculpt: {} } })), { title: 'Every landmark back as the face has it (one undo step)' })),
    ], { key: 'sculpt-moved' }),
    note('A dot goes where it is dropped as near as a real face can: the move is solved into the face\'s identity, and the dots nearby hold.', { tone: 'tip' }),
  ];
}

// ---- Teeth & Eyelashes
function mouthItems(editor: HumanEditor, dna: HumanDNA): Items {
  const lashes = lashesOf(dna);
  const setLashes = (c: string) => keep(editor, c === 'none' ? 'No eyelashes' : `Eyelashes ${c.slice(-2)}`, (d) => ({ ...d, eyelashes: { ...d.eyelashes, cards: c } }));
  const [tMin, tMax, tDef] = DNA_RANGES['mouth.teethColor'];
  const baby = dna.body.age < TEETH_FROM_AGE;
  return [
    group('Eyelashes', [
      custom('lashes', () => (
        <div className="chm-seg" role="radiogroup" aria-label="Eyelashes">
          {[...LASH_CARDS, 'none'].map((c) => {
            const on = (lashes ?? 'none') === c;
            return <button key={c} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => setLashes(c)}
              title={c === 'none' ? 'No eyelashes' : `MakeHuman's lash set ${c.slice(-2)}`}>{c === 'none' ? 'None' : c.slice(-2)}</button>;
          })}
        </div>
      )),
      note('These lash cards stand in until Phase 8 brings Clay\'s hair system\'s strand lashes and its presets.', { tone: 'tip' }),
    ], { key: 'lashes' }),
    group('Teeth', [
      custom('teeth-colour', () => (
        <ParamField label="Shade" value={dna.mouth.teethColor} min={tMin} max={tMax} def={tDef} step={0.01} precision={2} hint="0 white … 1 yellowed; the years add to it, a child's teeth are whiter"
          onLive={(v) => editor.teethLive(v)}
          onCommit={(v) => keep(editor, 'Teeth shade', (d) => ({ ...d, mouth: { ...d.mouth, teethColor: v } }))}
          canReset={dna.mouth.teethColor !== tDef} onReset={() => keep(editor, 'Teeth shade', (d) => ({ ...d, mouth: { ...d.mouth, teethColor: tDef } }))} />
      )),
      baby && note(`No teeth before ${TEETH_FROM_AGE * 12} months: they show from then (milk and mixed teeth wait for a child's set: a child's are this set, whiter).`, { inline: true }),
      note('The set is MakeHuman\'s base teeth and tongue; alignment waits for a second set.', { tone: 'tip' }),
    ], { key: 'teeth' }),
  ];
}

// ---- Blend's slots over the picture
export function BlendSlots() {
  const thumbs = useHuman((s) => s.thumbs);
  const { slots, dragging } = useHead(useShallow((h) => ({ slots: h.slots, dragging: h.dragging })));
  return (
    <div className={`chm-blend-slots ${dragging ? 'dragging' : ''}`} aria-hidden="true">
      {slots.map((id, i) => (
        <div key={i} className={`chm-blend-slot chm-slot-${i} ${id ? '' : 'empty'}`} style={{ left: `${SLOT_AT[i][0] * 100}%`, top: `${SLOT_AT[i][1] * 100}%` }}>
          {id && thumbs[id] ? <img src={thumbs[id]} alt="" /> : <span>{id ? id : `Slot ${i + 1}`}</span>}
          {id && <b>{id}</b>}
        </div>
      ))}
    </div>
  );
}

// ---- the top bar while a Head tool is in hand
export function HeadOptions({ tool }: { tool: HeadTool }) {
  const { symmetry, dots } = useHead(useShallow((h) => ({ symmetry: h.symmetry, dots: h.dots })));
  const t = HEAD_TOOL_DEFS.find((x) => x.id === tool)!;
  return (<>
    <span className="chm-opt"><Icon name={t.icon} size={14} /><span>{t.label}</span></span>
    {(tool === 'sculpt' || tool === 'transform') && (<>
      <label className="switch-row mdl-sw" title="Mirror each move to the other side (X)"><span>Symmetry</span>
        <button type="button" role="switch" aria-checked={symmetry} className={`sw${symmetry ? ' on' : ''}`} onClick={() => useHead.setState({ symmetry: !symmetry })}><i /></button></label>
      <DotsSwitch dots={dots} />
    </>)}
  </>);
}

/** the landmark dots on the face, shown or hidden (Kobina, 21 Nov 2026: "i want a toggle for the sculpting dots
 *  gizmo"); hidden, the face is all there is to see and the dots take no drag. D toggles them; remembered */
export function DotsSwitch({ dots }: { dots: boolean }) {
  return (
    <label className="switch-row mdl-sw" title={`The landmark dots on the face (D): ${dots ? 'shown, drag one to sculpt' : 'hidden, nothing to drag'}`}><span>Dots</span>
      <button type="button" role="switch" aria-checked={dots} className={`sw${dots ? ' on' : ''}`} onClick={() => setDots(!dots)}><i /></button></label>
  );
}
