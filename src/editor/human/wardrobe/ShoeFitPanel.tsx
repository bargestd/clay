// A placed shoe's Shoe fit section (the Garment tab's Outfit settings, wornSections): its fit at the age stop the body
// is at, by its fields or the picture's gizmo (shoes.ts ShoeGizmo: Clay's own, its Move, Turn and Stretch), fitted again by the auto fit,
// back to the fits as saved, or saved (Kobina, 28 Nov 2026: "addd tooling and gizmos for manually editing the fitting
// (position, rotation, sizing) and saving"). A fit is the left foot's; the right wears its mirror.
import { useEffect } from 'react';
import { Save, Undo2, WandSparkles } from 'lucide-react';
import { TRANSFORM_TOOLS } from '../../gizmo';
import { Icon } from '@sculptor/ui/icons';
import { SHOE_STOPS, fitAt, type ShoeFit, type V3 } from '../../../human/wardrobe/shoes/shoe';
import { ParamField } from '../../ui/panel/paramField';
import type { HumanEditor } from '../model';
import type { WardrobeDriver } from './driver';
import { ShoeGizmo, useShoeFit, type ShoeTool } from './shoes';
import './shoes.css';

/** Clay's transform tools (their names and icons as its toolbar's; their keys are the window's own here: M is the
 *  measurements), with what each does to the fit */
const HINTS: Record<ShoeTool, string> = {
  move: 'The left shoe moved: its arrows along its own axes (red across, green up, blue along), its squares in two ways at once',
  rotate: 'The left shoe turned about its back: the red ring pitches it, the green turns its toes in or out, the blue rolls it',
  scale: 'The left shoe stretched: red its width, green its height, blue its length; the yellow cube its size',
};
const TOOLS = TRANSFORM_TOOLS.filter((t): t is typeof t & { id: ShoeTool } => t.id in HINTS)
  .map((t) => ({ id: t.id, label: t.label.replace(/ \(.\)$/, ''), hint: HINTS[t.id] }));

/** the picture's gizmo while a tool is in hand (the stage's panel tool) */
function ShoeHandles({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const tool = useShoeFit((s) => s.tool), stop = useShoeFit((s) => s.stop);
  useEffect(() => {
    const st = editor.stage;
    if (!tool || stop === null || !st) return;
    const z = new ShoeGizmo(st, driver.shoes, tool);
    st.panelTool = z;
    return () => { if (st.panelTool === z) st.panelTool = null; z.dispose(); };
  }, [tool, stop, editor, driver]);
  // (the gizmo put away with the section)
  useEffect(() => () => useShoeFit.setState({ tool: null }), []);
  return null;
}

export function ShoeFitFields({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const s = useShoeFit();
  const shoes = driver.shoes, L = shoes.placing?.frames[0].length ?? 0.25;
  if (!s.id || !s.fit) return <div className="chm-shoe-fit"><span className="chm-shoe-note">{s.error || (s.busy ? 'Loading the shoe…' : 'The shoe is not on yet.')}</span></div>;
  const fit = s.fit, stop = s.stop, saved = s.saved ? fitAt(JSON.parse(s.saved), stop ?? s.age) : fit;
  const dirty = JSON.stringify(s.fits) !== s.saved;
  const off = stop === null;
  const put = (patch: Partial<ShoeFit>, live: boolean) => shoes.setFit(patch, live);
  const v3 = (a: V3, i: number, x: number): V3 => { const o = [...a] as V3; o[i] = x; return o; };
  const field = (label: string, value: number, def: number, min: number, max: number, step: number, precision: number, suffix: string, hint: string,
    patch: (v: number) => Partial<ShoeFit>) => (
    <ParamField key={label} label={label} value={value} def={def} min={min} max={max} step={step} precision={precision} suffix={suffix} hint={hint} inset disabled={off}
      onLive={(v) => put(patch(v), true)} onCommit={(v) => put(patch(v), false)} onReset={() => put(patch(def), false)} />
  );
  const mm = 1000 * L;
  // (the stops either side of an age between them)
  const below = [...SHOE_STOPS].reverse().find((a) => a < s.age), above = SHOE_STOPS.find((a) => a > s.age);
  return (
    <div className="chm-shoe-fit">
      <ShoeHandles editor={editor} driver={driver} />
      <div className="chm-seg chm-shoe-stops" role="group" aria-label="Age stops">
        {SHOE_STOPS.map((a) => {
          const at = s.fits?.stops[String(a)];
          return (
            <button key={a} type="button" className={stop === a ? 'on' : ''} aria-pressed={stop === a}
              title={`The body at ${a}: its fit there${at ? (at.auto ? ' (the auto fit)' : ' (set by hand)') : ''}`}
              onClick={() => { void editor.set('body.age', a, 'Age'); }}>
              {a}{at && !at.auto ? '•' : ''}
            </button>
          );
        })}
      </div>
      {off ? (
        <span className="chm-shoe-note">At {s.age} the fit is read between the stops{below !== undefined ? ` ${below}` : ''}{below !== undefined && above !== undefined ? ' and' : ''}{above !== undefined ? ` ${above}` : ''}: pick a stop to edit it.</span>
      ) : (
        <span className="chm-shoe-note">{fit.auto ? 'The auto fit' : 'Set by hand'} at {stop}. The left shoe's fit; the right wears its mirror.</span>
      )}
      <div className="chm-seg chm-shoe-tools" role="group" aria-label="The gizmo in the picture">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className={s.tool === t.id ? 'on' : ''} aria-pressed={s.tool === t.id} disabled={off} title={t.hint}
            onClick={() => useShoeFit.setState({ tool: s.tool === t.id ? null : t.id })}>
            <Icon name={t.id} size={12} /> {t.label}
          </button>
        ))}
      </div>
      <div className="panel-sub">Size</div>
      {field('Size', fit.size, saved.size, 0.8, 1.8, 0.005, 3, '×', 'The shoe\'s length over the foot\'s', (v) => ({ size: v }))}
      {field('Width', 100 * fit.stretch[0], 100 * saved.stretch[0], 70, 140, 0.5, 1, ' %', 'Its width alone (across)', (v) => ({ stretch: v3(fit.stretch, 0, v / 100) }))}
      {field('Height', 100 * fit.stretch[1], 100 * saved.stretch[1], 70, 140, 0.5, 1, ' %', 'Its height alone', (v) => ({ stretch: v3(fit.stretch, 1, v / 100) }))}
      {field('Length', 100 * fit.stretch[2], 100 * saved.stretch[2], 70, 140, 0.5, 1, ' %', 'Its length alone, after its size', (v) => ({ stretch: v3(fit.stretch, 2, v / 100) }))}
      <div className="panel-sub">Place</div>
      {field('Across', fit.at[0] * mm, saved.at[0] * mm, -40, 40, 0.5, 1, ' mm', 'Its back\'s middle across the foot (+ out)', (v) => ({ at: v3(fit.at, 0, v / mm) }))}
      {field('Up', fit.at[1] * mm, saved.at[1] * mm, -40, 60, 0.5, 1, ' mm', 'Its sole over the floor', (v) => ({ at: v3(fit.at, 1, v / mm) }))}
      {field('Along', fit.at[2] * mm, saved.at[2] * mm, -80, 40, 0.5, 1, ' mm', 'Its back behind the heel (− back)', (v) => ({ at: v3(fit.at, 2, v / mm) }))}
      <div className="panel-sub">Turn</div>
      {field('Pitch', fit.turn[0], saved.turn[0], -60, 60, 0.1, 1, '°', 'Its toes up (+) or down', (v) => ({ turn: v3(fit.turn, 0, v) }))}
      {field('Yaw', fit.turn[1], saved.turn[1], -30, 30, 0.1, 1, '°', 'Its toes out (+) or in', (v) => ({ turn: v3(fit.turn, 1, v) }))}
      {field('Roll', fit.turn[2], saved.turn[2], -30, 30, 0.1, 1, '°', 'Its outer side up (+) or down', (v) => ({ turn: v3(fit.turn, 2, v) }))}
      <div className="panel-sub">Foot</div>
      {field('Foot pitch', fit.foot.pitch, saved.foot.pitch, 0, 60, 0.1, 1, '°', 'The foot\'s heel lifted (the toes bent back flat): a heel\'s stance', (v) => ({ foot: { ...fit.foot, pitch: v } }))}
      {field('Lift', fit.foot.lift * mm, saved.foot.lift * mm, 0, 200, 0.5, 1, ' mm', 'The body lifted onto the shoes\' soles', (v) => ({ foot: { ...fit.foot, lift: v / mm } }))}
      {field('Toe squeeze', 100 * fit.squeeze, 100 * saved.squeeze, 0, 50, 0.5, 1, ' %', 'The toes pressed together across (a pointed toe, a heel): the tips this much narrower', (v) => ({ squeeze: v / 100 }))}
      <div className="chm-shoe-actions">
        <button type="button" className="chm-link" disabled={off} title="This stop fitted again by the auto fit (the shoe's insole, toe box and back against this body's foot)"
          onClick={() => shoes.autoAtStop()}><WandSparkles size={12} /> Auto fit</button>
        <button type="button" className="chm-link" disabled={!dirty} title="Every stop back to the fits as saved" onClick={() => shoes.revert()}><Undo2 size={12} /> As saved</button>
        <button type="button" className="chm-link" disabled={!dirty || s.busy} title="Every stop's fit written (the shoe's fits.json, in the pack and in the source)"
          onClick={() => { void shoes.save(); }}><Save size={12} /> {s.busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
      </div>
      {s.error && <span className="chm-shoe-note warn">{s.error}</span>}
    </div>
  );
}
