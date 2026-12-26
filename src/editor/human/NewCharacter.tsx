// The New dialog (Kobina, 20 Nov 2026): a new character starts from a few basics asked first: its name, its sex, its
// age and its skin's tone. The rest is the defaults, shaped afterwards in Body, Head, Skin and the other modes.
// - Sex: female, between or male (the continuous blend's ends and middle; Body › Sex sets any value after).
// - Age: a stage of life (the Body's age presets) or the years typed. Under 18 the base layer is always worn.
// - Skin: tones across the skin model's melanin at its middle hemoglobin and pheomelanin share, drawn from the LUT
//   as on a cheek (no named tones), or the defaults.
// Enter creates, Esc cancels; Create is one undo step (model.ts create).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@sculptor/ui/icons';
import { skinRgb } from '../../human/skin';
import type { HumanEditor, NewCharacter } from './model';
import { useSkinJson } from './SkinPanel';

const SEXES = [{ v: 0, label: 'Female', hint: 'Female: the blend\'s female end' }, { v: 0.5, label: 'Between', hint: 'Between: half way, an androgynous body' }, { v: 1, label: 'Male', hint: 'Male: the blend\'s male end' }];
const AGES = [
  { label: 'Baby', value: 1 }, { label: 'Child', value: 6 }, { label: 'Teen', value: 14 }, { label: 'Young adult', value: 22 },
  { label: 'Adult', value: 30 }, { label: 'Middle-aged', value: 45 }, { label: 'Senior', value: 65 }, { label: 'Elderly', value: 80 },
];
/** the tones offered: melanin across the model, the middle hemoglobin, the pheomelanin share by depth (fairer skins a
 *  little warmer, as most are) */
const TONES = [0.04, 0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86, 0.96].map((m) => ({ melanin: m, hemoglobin: 0.5, pheomelaninRatio: 0.5 }));
const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

export function NewCharacterDialog({ editor, onClose }: { editor: HumanEditor; onClose(): void }) {
  const j = useSkinJson(editor);
  const [name, setName] = useState(() => editor.nextName());
  const [sex, setSex] = useState(0.5);
  const [age, setAge] = useState(30);
  const [tone, setTone] = useState(4);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const swatches = useMemo(() => TONES.map((t) => (j ? hex(skinRgb(j, t, true)) : `hsl(25 45% ${88 - t.melanin * 72}%)`)), [j]);
  const create = () => {
    if (busy) return;
    setBusy(true);
    const o: NewCharacter = { name, sex, age, skin: TONES[tone] };
    void editor.create(o).finally(onClose);
  };
  useEffect(() => { box.current?.querySelector<HTMLInputElement>('input')?.select(); }, []);
  // (over the whole editor, not in the list it is asked from)
  return createPortal(
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDownCapture={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
        else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); e.stopPropagation(); create(); }
      }}>
      <div className="veh-ask chm-new" role="dialog" aria-modal="true" aria-label="New character" ref={box}>
        <h3><Icon name="chm.human" size={16} /> New character</h3>
        <p>Start from the basics: the rest is shaped afterwards in Body, Head, Skin and the other modes.</p>
        <label className="chm-new-row"><span>Name</span>
          <input type="text" value={name} maxLength={64} onChange={(e) => setName(e.target.value)} aria-label="Name" /></label>
        <div className="chm-new-row"><span>Sex</span>
          <div className="chm-seg" role="radiogroup" aria-label="Sex">
            {SEXES.map((x) => <button key={x.label} type="button" role="radio" aria-checked={sex === x.v} className={sex === x.v ? 'on' : ''} title={x.hint} onClick={() => setSex(x.v)}>{x.label}</button>)}
          </div>
        </div>
        <div className="chm-new-row chm-new-age"><span>Age</span>
          <div className="chm-new-age-in">
            <div className="chm-seg chm-seg-wrap" role="radiogroup" aria-label="Age">
              {AGES.map((x) => <button key={x.label} type="button" role="radio" aria-checked={age === x.value} className={age === x.value ? 'on' : ''} title={`${x.value} years`} onClick={() => setAge(x.value)}>{x.label}</button>)}
            </div>
            <label className="chm-new-years"><input type="number" min={0} max={100} step={1} value={age} aria-label="Age in years"
              onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setAge(Math.min(100, Math.max(0, Math.round(v)))); }} /> years</label>
          </div>
        </div>
        {age < 18 && <p className="chm-new-note">Under 18, a plain base layer (a vest and shorts) is always worn, in the editor and in the game.</p>}
        <div className="chm-new-row"><span>Skin</span>
          <div className="chm-swatches chm-new-tones" role="radiogroup" aria-label="Skin tone">
            {swatches.map((c, i) => <button key={i} type="button" role="radio" aria-checked={tone === i} className={tone === i ? 'on' : ''} style={{ background: c }}
              title={`Melanin ${Math.round(TONES[i].melanin * 100)}%: fine-tune it in Skin (K)`} aria-label={`Tone ${i + 1} of ${TONES.length}`} onClick={() => setTone(i)} />)}
          </div>
        </div>
        <div className="veh-ask-btns">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="veh-ask-main" disabled={busy} onClick={create}>Create</button>
        </div>
      </div>
    </div>, document.querySelector('.fr-docw:not(.back)') ?? document.body);
}
