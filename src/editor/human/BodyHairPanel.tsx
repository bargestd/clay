// Body Hair mode's panel and its options (PROMPT §8; ui-spec.md §3, Body hair): the regions in Clay's
// CompactTabbedView (Torso · Limbs · Hands and feet), each with its density, length and direction, by the age and the
// sex until one is set (src/human/hair/body.ts). The strands are built from the follicles at once (a few ms), so a
// drag shows as it goes; a release is one undo step (model.ts: hairSet).
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../ui/CompactTabbedView';
import { custom, group, note, type Items } from '../ui/panel/items';
import type { BodyHair, BodyHairRegion, HumanDNA } from '../../human/dna.gen';
import { MAX_LENGTH, REGIONS, bodyHairColourOf, bodyHairDefault, bodyHairOrderOf } from '../../human/hair/body';
import { baseLayerRequired } from '../../human/contract';
import { ParamField } from '../ui/panel/paramField';
import { hairCss } from './HairPanel';
import { useHuman, type HumanEditor } from './model';

export const BODY_HAIR_TOOL_DEF = {
  id: 'bodyHair' as const, icon: 'chm.bodyHair', label: 'Body hair', key: 'B',
  hint: 'The body\'s hair by region: the chest, the abdomen, the back, the shoulders, the arms, the forearms, the legs, the hands and the feet',
};

export function bodyHairHint(): string {
  return 'Drag a value: the body\'s hair regrows as you go · a region follows the age and sex until you set it · a release is one undo step';
}

type Tab = 'torso' | 'limbs' | 'digits';
const useBodyHairUi = create<{ tab: Tab }>(() => ({ tab: 'torso' }));

const NAMES: Record<BodyHairRegion, string> = {
  chest: 'Chest', abdomen: 'Abdomen', back: 'Back', shoulders: 'Shoulders', arms: 'Upper arms', forearms: 'Forearms', legs: 'Legs', hands: 'Hands', feet: 'Feet',
};
const HINTS: Record<BodyHairRegion, string> = {
  chest: 'Over the sternum and the pectorals, thinning to the sides; flows down and outward',
  abdomen: 'A trail on the midline down to the base layer, a little across the belly',
  back: 'Down and outward; a man\'s comes late, in his thirties and after',
  shoulders: 'The tops of the shoulders and the deltoids; out and down',
  arms: 'The upper arm, more on its outside; down to the elbow',
  forearms: 'More on the back of the forearm; up to the elbow, where the upper arm\'s meets it',
  legs: 'The thighs and the shins; down',
  hands: 'The backs of the hands and the first joints of the fingers; never the palms',
  feet: 'The tops of the feet and the first joints of the toes; never the soles',
};
const TABS: Record<Tab, BodyHairRegion[]> = { torso: ['chest', 'abdomen', 'back', 'shoulders'], limbs: ['arms', 'forearms', 'legs'], digits: ['hands', 'feet'] };

/** the region's hair now (its own, or the age's) and the age's */
function regionOf(dna: HumanDNA, r: BodyHairRegion): { now: BodyHair; def: BodyHair; own: boolean } {
  const def = bodyHairDefault(r, dna.body.age, dna.body.sex);
  const own = dna.bodyHair?.[r];
  return { now: own ? { density: own.density, length: own.length, direction: own.direction ?? 0 } : def, def, own: !!own };
}
function withRegion(dna: HumanDNA, r: BodyHairRegion, v: BodyHair | null): Pick<HumanDNA, 'bodyHair'> {
  const next = { ...dna.bodyHair };
  if (v) next[r] = v; else delete next[r];
  return { bodyHair: next };
}

/** the body hair's numbers (the last build's), polled while shown */
function useBodyStatus(editor: HumanEditor) {
  const read = () => { const h = editor.stage?.hair; return h ? { body: h.status.body, ms: h.status.bodyMs } : null; };
  const [s, setS] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setS(read()), 300);
    return () => clearInterval(id);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}

function BodyNow({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  const st = useBodyStatus(editor);
  if (!dna) return null;
  const own = Object.keys(dna.bodyHair ?? {}).length;
  const terminal = REGIONS.some((r) => bodyHairOrderOf(dna).regions[r].density > 0.005);
  return (
    <p className="chm-hair-now">
      <i className="chm-swatch" style={{ background: hairCss(bodyHairColourOf(dna)) }} />
      <b>{terminal ? (own ? `${own} region${own > 1 ? 's' : ''} set` : 'By the age and sex') : 'Vellus alone'}</b>
      <span className="hint">{st && st.body > 0 ? ` · ${st.body.toLocaleString()} strands, ${Math.round(st.ms)} ms` : ''}</span>
    </p>
  );
}

/** the quick looks: every region by the age, none, lighter or fuller than the age's */
function Looks({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const set = (label: string, f: ((d: BodyHair) => BodyHair) | null) => {
    const next: HumanDNA['bodyHair'] = {};
    if (f) for (const r of REGIONS) next[r] = f(bodyHairDefault(r, dna.body.age, dna.body.sex));
    void editor.hairSet(label, { bodyHair: next });
  };
  const looks: [string, string, ((d: BodyHair) => BodyHair) | null][] = [
    ['By the age', 'Body hair: by the age and sex', null],
    ['Smooth', 'Body hair: smooth', (d) => ({ ...d, density: 0 })],
    ['Light', 'Body hair: light', (d) => ({ ...d, density: d.density * 0.45, length: d.length * 0.8 })],
    ['Hairy', 'Body hair: hairy', (d) => ({ ...d, density: Math.min(1, d.density * 1.7 + 0.08), length: Math.min(1, d.length * 1.35) })],
  ];
  const by = Object.keys(dna.bodyHair ?? {}).length === 0;
  return (
    <div className="chm-seg chm-seg-wrap" role="group" aria-label="Body hair looks">
      {looks.map(([name, label, f]) => (
        <button key={name} type="button" className={!f && by ? 'on' : ''} aria-pressed={!f && by} title={label} onClick={() => set(label, f)}>{name}</button>
      ))}
    </div>
  );
}

function Region({ editor, region }: { editor: HumanEditor; region: BodyHairRegion }) {
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const { now, def, own } = regionOf(dna, region);
  const name = NAMES[region];
  const put = (patch: Partial<BodyHair>) => withRegion(dna, region, { ...now, ...patch });
  const mm = (l: number) => MAX_LENGTH[region] * (0.12 + 0.88 * l) * 1000;
  const field = (k: keyof BodyHair, label: string, scale: number, min: number, max: number, suffix: string, hint: string) => (
    <ParamField label={label} value={(now[k] ?? 0) * scale} min={min} max={max} def={(def[k] ?? 0) * scale} step={1} precision={0} suffix={suffix} hint={hint}
      onLive={(v) => editor.hairLive(put({ [k]: v / scale }))}
      onCommit={(v) => void editor.hairSet(`${name} hair ${label.toLowerCase()}`, put({ [k]: v / scale }))}
      onReset={() => void editor.hairSet(`Reset ${name.toLowerCase()} hair ${label.toLowerCase()}`, put({ [k]: def[k] ?? 0 }))} />
  );
  return (<>
    {field('density', 'Density', 100, 0, 100, '%', `${HINTS[region]}. How much terminal hair grows: 100 a hairy man's (the fine vellus is the age's)`)}
    {field('length', 'Length', 100, 0, 100, '%', `Now ${mm(now.length).toFixed(0)} mm at its longest (${mm(0).toFixed(0)}–${mm(1).toFixed(0)} mm)`)}
    {field('direction', 'Direction', 90, -90, 90, '°', 'A turn of the region\'s natural flow about the skin')}
    {own && (
      <button type="button" className="chm-link" onClick={() => void editor.hairSet(`${name} hair: by the age`, withRegion(dna, region, null))}>
        <Icon name="chm.reset" size={12} /> By the age and sex
      </button>
    )}
  </>);
}

function RegionsTab({ editor, tab }: { editor: HumanEditor; tab: Tab }) {
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  const items: Items = [
    custom('body-now', () => <BodyNow editor={editor} />),
    custom('body-looks', () => <Looks editor={editor} />),
    ...TABS[tab].map((r) => group(`${NAMES[r]}${dna.bodyHair?.[r] ? '' : ' · by the age'}`, [custom(`region-${r}`, () => <Region editor={editor} region={r} />)], { key: `body-${r}` })),
    tab === 'torso' && dna.body.age < 15 && note(`At ${dna.body.age < 1 ? 'under one' : Math.round(dna.body.age)} the body has its vellus alone by default: terminal hair comes with puberty.`, { inline: true }),
    tab !== 'digits' && baseLayerRequired(dna.body.age) && note('Under 18 the base layer is always worn, and no hair grows under it.', { inline: true }),
    note('Strands on the skin, bound to its triangles as the beard\'s are: on any body, turned with the skin however the arms hang. Their colour is the hair\'s (or the beard\'s own), greying later than the head.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- the tab
export function BodyHairPanel({ editor }: { editor: HumanEditor }) {
  const tab = useBodyHairUi((u) => u.tab);
  const tabs: CompactTab[] = [
    { id: 'torso', label: 'Torso', icon: <Icon name="chm.body" size={12} />, title: 'The chest, the abdomen, the back and the shoulders', content: <RegionsTab editor={editor} tab="torso" /> },
    { id: 'limbs', label: 'Limbs', icon: <Icon name="chm.bodyHair" size={12} />, title: 'The upper arms, the forearms and the legs', content: <RegionsTab editor={editor} tab="limbs" /> },
    { id: 'digits', label: 'Hands, feet', icon: <Icon name="chm.measurements" size={12} />, title: 'The backs of the hands and the tops of the feet', content: <RegionsTab editor={editor} tab="digits" /> },
  ];
  return <CompactTabbedView tabs={tabs} activeId={tab} onActiveChange={(id) => useBodyHairUi.setState({ tab: id as Tab })} ariaLabel="Body hair regions" className="chm-preset-tabs" />;
}

// ---- the top bar while Body hair is in hand
export function BodyHairOptions({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  const st = useBodyStatus(editor);
  if (!dna) return null;
  return (<>
    <span className="chm-opt"><Icon name="chm.bodyHair" size={14} /><span>Body hair</span></span>
    <span className="veh-hint" title="The body's hair on show"><i className="chm-swatch" style={{ background: hairCss(bodyHairColourOf(dna)) }} /> {st && st.body ? `${st.body.toLocaleString()} strands` : 'none'}</span>
  </>);
}
