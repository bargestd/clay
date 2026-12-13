// Eyes mode's panel and options (ADR-0011 §Eyes; ui-spec.md §3, Eyes): the iris's colour and pattern, the pupil, the
// limbal ring and the sclera. Every value is the DNA's eyes, drawn by the shader alone (src/human/eyes.ts): a drag is
// live (no bake), the release one undo step (model.ts: eyesLive, eyesSet). Coming into Eyes frames the eyes.
import { Icon } from '@sculptor/ui/icons';
import { Color as ColorField } from '@sculptor/ui/controls';
import { Panel } from '../ui/panel/Panel';
import { button, buttons, custom, group, note, type Items } from '../ui/panel/items';
import type { Color, HumanEyes } from '../../human/dna.gen';
import { DNA_DEFAULT } from '../../human/dna.gen';
import { IRIS_PATTERNS, IRIS_PATTERN_TITLES, IRIS_SWATCHES, type IrisPattern } from '../../human/eyes';
import { ParamField } from '../ui/panel/paramField';
import { useHuman, type HumanEditor } from './model';

export const EYES_TOOL_DEF = {
  id: 'eyes' as const, icon: 'chm.eyes', label: 'Eyes', key: 'Y',
  hint: 'the iris\'s colour and pattern, the pupil, the limbal ring, the sclera',
};

export function eyesHint(): string {
  return 'Drag a value or pick a colour: the eyes follow as you drag · the release is one undo step';
}

const D = DNA_DEFAULT.eyes;
const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
const unhex = (h: string): Color => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/** an eyes field in percent: live while dragged, one undo step on release, reset to the DNA's default */
function EyesField({ editor, k, label, hint }: { editor: HumanEditor; k: 'pupil' | 'limbalRing' | 'scleraTint'; label: string; hint: string }) {
  const v = useHuman((s) => s.dna?.eyes[k] ?? D[k]);
  return (
    <ParamField label={label} value={v * 100} min={0} max={100} def={D[k] * 100} step={1} precision={0} suffix="%" hint={hint}
      onLive={(x) => editor.eyesLive({ [k]: x / 100 })} onCommit={(x) => void editor.eyesSet(label, { [k]: x / 100 })}
      onReset={() => void editor.eyesSet(`Reset ${label.toLowerCase()}`, { [k]: D[k] })} />
  );
}

export function EyesPanel({ editor }: { editor: HumanEditor }) {
  const age = useHuman((s) => s.dna?.body.age ?? 30);
  const items: Items = [
    group('Iris', [
      custom('iris-colour', () => <IrisColour editor={editor} />),
      custom('iris-pattern', () => <IrisPattern editor={editor} />),
    ], { key: 'eyes-iris' }),
    group('Pupil and ring', [
      custom('pupil', () => <EyesField editor={editor} k="pupil" label="Pupil" hint="The pupil's size: 2 mm (bright light) to 8 mm (dark) of the 11.7 mm iris" />),
      custom('limbal', () => <EyesField editor={editor} k="limbalRing" label="Limbal ring" hint="The dark ring at the iris's edge: strongest in the young" />),
    ], { key: 'eyes-pupil' }),
    group('Sclera', [
      custom('sclera', () => <EyesField editor={editor} k="scleraTint" label="Tint" hint="0 clear white … 1 yellowed, its veins up" />),
    ], { key: 'eyes-sclera' }),
    note(age < 3 ? 'A baby\'s sclera shows bluer (thin, over the choroid); it whitens by 3.'
      : age >= 55 ? `At ${Math.round(age)} the arcus shows: a grey ring inside the iris's edge, stronger with the years.`
      : 'With the age: a baby\'s sclera bluer, the arcus (a grey ring inside the iris\'s edge) from 55.', { inline: true }),
    buttons(button(<><Icon name="chm.lookEyes" size={13} /> Look at the eyes</>, () => editor.stage?.frameEyes(), { title: 'Frame the eyes close' })),
    note('The iris is drawn over the eyeball by the shader, from the colour and the pattern; the tear film\'s shine sits on a cornea\'s curve, so the catchlight is where a real one would be.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

function IrisColour({ editor }: { editor: HumanEditor }) {
  const c = useHuman((s) => s.dna?.eyes.irisColor ?? D.irisColor);
  const set = (label: string, irisColor: Color) => void editor.eyesSet(label, { irisColor });
  return (<>
    <ColorField label="Colour" value={hex(c)} onChange={(h) => set('Iris colour', unhex(h))} />
    <div className="chm-swatches" role="radiogroup" aria-label="Iris colours">
      {IRIS_SWATCHES.map((s) => {
        const on = hex(c) === hex(s.c);
        return <button key={s.name} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} style={{ background: hex(s.c) }}
          title={s.name} aria-label={s.name} onClick={() => set(`Iris: ${s.name.toLowerCase()}`, s.c)} />;
      })}
    </div>
  </>);
}

function IrisPattern({ editor }: { editor: HumanEditor }) {
  const p = useHuman((s) => s.dna?.eyes.irisPattern ?? D.irisPattern);
  const now: IrisPattern = (IRIS_PATTERNS as readonly string[]).includes(p) ? (p as IrisPattern) : 'default';
  return (
    <div className="chm-seg chm-seg-wrap" role="radiogroup" aria-label="Iris pattern">
      {IRIS_PATTERNS.map((k) => {
        const [title, hint] = IRIS_PATTERN_TITLES[k];
        return <button key={k} type="button" role="radio" aria-checked={now === k} className={now === k ? 'on' : ''} title={hint}
          onClick={() => void editor.eyesSet(`Iris pattern: ${title.toLowerCase()}`, { irisPattern: k } as Partial<HumanEyes>)}>{title}</button>;
      })}
    </div>
  );
}

// ---- the top bar while Eyes is in hand
export function EyesOptions(_: { editor: HumanEditor }) {
  const e = useHuman((s) => s.dna?.eyes ?? D);
  const p = (IRIS_PATTERNS as readonly string[]).includes(e.irisPattern) ? IRIS_PATTERN_TITLES[e.irisPattern as IrisPattern][0] : 'Default';
  const name = IRIS_SWATCHES.find((s) => hex(s.c) === hex(e.irisColor))?.name;
  return (<>
    <span className="chm-opt"><Icon name="chm.eyes" size={14} /><span>Eyes</span></span>
    <span className="veh-hint" title="The iris on show"><i className="chm-swatch" style={{ background: hex(e.irisColor) }} /> {name ?? hex(e.irisColor)} · {p}</span>
  </>);
}
