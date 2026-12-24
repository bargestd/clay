// Levels: the person as the game draws them at each of its levels (src/human/ladder.ts), what each part costs in
// triangles, and the body cut again live to any budget (Kobina, 20 Dec 2026: "there isn't a way for me to remesh and see
// how much I can remesh and still keep detail. i want to be able to view adam at game LODs and do manual tuning and
// see"). A budget dragged cuts the pack's body in its worker (wasm/accra-human/src/cut.rs, about 0.13 s) and the clothes'
// hides with it; the hair is grown again at its own. Save writes tools/human/levels.json and makes the pack's levels
// from it (tools/human/levels.mjs, through the dev server's /__levels); the same file and command do it without the window.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { Panel } from '../ui/panel/Panel';
import { button, buttons, custom, group, note, row, toggle, type Items } from '../ui/panel/items';
import { ParamField } from '../ui/panel/paramField';
import { HIDDEN_LEVEL, LADDER } from '../../human/ladder';
import { FULL_HAIR, hairMost, setHairMost } from '../../human/hair/lod';
import { CUT_LEVELS, CUT_PARTS, PERSON_MOST, type CutLevel, type CutPart, type HairBudget, type LevelFile, type LevelSpec } from '../../human/levelSpec';
import type { PartCount } from '../../human/figure';
import { PACK_URL, useHuman, type HumanEditor } from './model';
import { useWardrobe } from './wardrobe/driver';

export const LEVELS_TOOL_DEF = {
  id: 'levels' as const, icon: 'chm.levels', label: 'Levels', key: 'V',
  hint: 'the person as the game draws them at each level, what each part costs, and the body remeshed to any budget',
};
export const levelsHint = (): string => 'Shift 0–4 shows a level · drag a budget: the body is cut again as you go · Save makes the game\'s levels from it';

/** the levels drawn (the last is not) */
export const SHOWN_LEVELS = LADDER.slice(0, HIDDEN_LEVEL).map((_, i) => i);
export const LEVEL_NAMES = ['Editor', 'Close', 'Near', 'Middle', 'Far'];

interface LevelsUi {
  /** the ladder's level on show */
  level: number;
  /** the budgets now and as saved (null: not read yet) */
  spec: LevelSpec | null;
  saved: LevelSpec | null;
  hair: HairBudget;
  hairSaved: HairBudget;
  fullHair: boolean;
  cutMs: number;
  saving: boolean;
  error: string;
  /** each level's triangles as last shown for this person */
  seen: Partial<Record<number, number>>;
}
export const useLevels = create<LevelsUi>(() => ({ level: 0, spec: null, saved: null, hair: hairMost(), hairSaved: hairMost(), fullHair: false, cutMs: 0, saving: false, error: '', seen: {} }));
const set = useLevels.setState, get = useLevels.getState;

/** a level shown */
export const showLevel = (level: number): void => set({ level: Math.max(0, Math.min(HIDDEN_LEVEL - 1, level)) });

async function readSpec(): Promise<void> {
  if (get().spec) return;
  try {
    const r = await fetch(new URL('levels.json', new URL(PACK_URL, location.href)), { cache: 'no-store' });
    if (!r.ok) throw new Error(`levels.json: HTTP ${r.status}`);
    const j = await r.json() as { levels: { name: CutLevel; budget: LevelSpec[CutLevel] }[] };
    const spec = Object.fromEntries(j.levels.map((l) => [l.name, l.budget])) as LevelSpec;
    set({ spec, saved: structuredClone(spec), hair: hairMost(), hairSaved: hairMost(), error: '' });
  } catch (e) { set({ error: e instanceof Error ? e.message : String(e) }); }
}

const recut = async (editor: HumanEditor, spec: LevelSpec): Promise<void> => {
  set({ spec, error: '' });
  try { const ms = await editor.recut(spec); if (ms !== null) set({ cutMs: ms }); }
  catch (e) { set({ error: e instanceof Error ? e.message : String(e) }); }
};
/** one budget set and the body cut to it */
export const setBudget = (editor: HumanEditor, level: CutLevel, part: CutPart, v: number): Promise<void> => {
  const s = get().spec;
  return s ? recut(editor, { ...s, [level]: { ...s[level], [part]: Math.max(0, Math.round(v)) } }) : Promise.resolve();
};
const setHair = (editor: HumanEditor, b: Partial<HairBudget>): void => {
  setHairMost(b);
  set({ hair: hairMost() });
  editor.regrowHair();
};
async function save(): Promise<void> {
  const { spec, hair } = get();
  if (!spec) return;
  set({ saving: true, error: '' });
  try {
    const r = await fetch('/__levels', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spec, hair } satisfies LevelFile) });
    if (!r.ok) throw new Error((await r.text()).slice(0, 300) || `HTTP ${r.status}`);
    set({ saved: structuredClone(spec), hairSaved: { ...hair } });
  } catch (e) { set({ error: `Not saved: ${e instanceof Error ? e.message : String(e)}` }); }
  finally { set({ saving: false }); }
}

const total = (c: PartCount[]) => c.reduce((a, x) => a + x.triangles, 0);

/** the triangles drawn now, part by part, read while the panel shows */
function useCounts(editor: HumanEditor): PartCount[] {
  const [c, setC] = useState<PartCount[]>([]);
  const last = useRef('');
  useEffect(() => {
    const read = () => {
      const n = editor.stage?.counts() ?? [], key = JSON.stringify(n);
      if (key === last.current) return;
      last.current = key;
      setC(n);
      const { level, seen } = get();
      set({ seen: { ...seen, [level]: total(n) } });
    };
    read();
    const id = setInterval(read, 400);
    return () => clearInterval(id);
  }, [editor]);
  // (another person, another outfit: the other levels' counts were the last one's)
  const baked = useHuman((s) => s.baked);
  useEffect(() => { last.current = ''; set({ seen: {} }); }, [baked]);
  return c;
}

const PART_TITLES: Record<CutPart, [string, string, [number, number]]> = {
  head: ['Head', 'The head and neck', [60, 12000]], hands: ['Hands', 'Both hands, with the fingers', [20, 8000]], feet: ['Feet', 'Both feet, with the toes', [20, 5000]],
  body: ['Body', 'The trunk, the arms and the legs', [150, 12000]], eyes: ['Eyes', 'Both eyeballs (0: none)', [0, 1500]], teeth: ['Teeth', 'Both rows (0: none)', [0, 4000]],
  tongue: ['Tongue', '0: none', [0, 600]], lashes: ['Lashes', 'One set of lash cards, drawn where the lash strands are not (0: none)', [0, 600]],
  face: ['Face first', 'How much more the shape of the face counts than the rest of the head when it is thinned', [1, 20]],
};
const HAIR_KIND = ['editor', 'close', 'street'] as const;

function LevelRow() {
  const { level, seen } = useLevels(useShallow((s) => ({ level: s.level, seen: s.seen })));
  return (
    <div className="chm-levels" role="radiogroup" aria-label="Level">
      {SHOWN_LEVELS.map((i) => (
        <button key={i} type="button" role="radio" aria-checked={level === i} className={level === i ? 'on' : ''} onClick={() => showLevel(i)}
          title={`L${i} ${LEVEL_NAMES[i]}: drawn for a person ${LADDER[i].px} pixels tall or more on the screen (Shift ${i})`}>
          <b>L{i}</b><span>{LEVEL_NAMES[i]}</span><i>{seen[i] ? seen[i]!.toLocaleString() : `${LADDER[i].px} px +`}</i>
        </button>
      ))}
    </div>
  );
}

function Budget({ editor, level, part }: { editor: HumanEditor; level: CutLevel; part: CutPart }) {
  const { v, was } = useLevels(useShallow((s) => ({ v: s.spec?.[level][part] ?? 0, was: s.saved?.[level][part] ?? 0 })));
  const [title, hint, [min, max]] = PART_TITLES[part];
  return (
    <ParamField label={title} hint={hint} value={v} def={was} min={min} max={Math.max(max, was)} step={part === 'face' ? 1 : 10} precision={0} suffix={part === 'face' ? '×' : ''}
      resetTitle="Back to the saved budget" onLive={(x) => void setBudget(editor, level, part, x)} onCommit={(x) => void setBudget(editor, level, part, x)} />
  );
}

/** every body budget of the level scaled together: how far it goes before the detail does */
function Overall({ editor, level }: { editor: HumanEditor; level: CutLevel }) {
  const { spec, saved } = useLevels(useShallow((s) => ({ spec: s.spec, saved: s.saved })));
  if (!spec || !saved) return null;
  const parts = CUT_PARTS.filter((p) => p !== 'face'), sum = (s: LevelSpec) => parts.reduce((a, p) => a + s[level][p], 0);
  const put = (v: number) => {
    const from = sum(saved) || 1, k = v / from;
    void recut(editor, { ...spec, [level]: { ...spec[level], ...Object.fromEntries(parts.map((p) => [p, Math.round(saved[level][p] * k)])) } });
  };
  return <ParamField label="Whole body" hint="Every part below scaled together, in the saved shares" value={sum(spec)} def={sum(saved)} min={150} max={36000} step={50} precision={0} onLive={put} onCommit={put} />;
}

export function LevelsPanel({ editor }: { editor: HumanEditor }) {
  useEffect(() => { void readSpec(); }, []);
  const s = useLevels();
  const counts = useCounts(editor), sum = total(counts);
  // (a garment counted by its id, said by its name)
  const library = useWardrobe((w) => w.library), worn = useWardrobe((w) => w.worn);
  const names = new Map([...(library ?? []), ...worn].map((g) => [g.id, g.name]));
  const body = LADDER[s.level].body, cut = body === 'editor' ? null : body as CutLevel;
  const kind = HAIR_KIND[Math.min(2, s.level)];
  const dirty = !!s.spec && (JSON.stringify(s.spec) !== JSON.stringify(s.saved) || JSON.stringify(s.hair) !== JSON.stringify(s.hairSaved));
  const over = s.level === 1 && sum > PERSON_MOST;
  const items: Items = [
    custom('levels', () => <LevelRow />),
    buttons(
      button('At its size', () => editor.stage?.frameAt(LADDER[s.level].px), { title: `Seen from where the game draws this level: the body ${LADDER[s.level].px} pixels tall` }),
      button('Close up', () => editor.stage?.frame('body'), { title: 'The body framed again' }),
    ),
    group('Triangles on show', [
      row('Whole person', <b className={over ? 'chm-over' : ''}>{sum.toLocaleString()}{s.level === 1 ? ` of ${PERSON_MOST.toLocaleString()}` : ''}</b>),
      ...counts.map((c) => row(names.get(c.name) ?? c.name, c.triangles.toLocaleString(), { key: c.name })),
    ], { key: 'counts' }),
    cut && s.spec ? group(`Remesh the body at L${s.level}`, [
      custom(`all-${cut}`, () => <Overall editor={editor} level={cut} />),
      ...CUT_PARTS.map((p) => custom(`${cut}-${p}`, () => <Budget editor={editor} level={cut} part={p} />)),
      s.cutMs > 0 && row('Last cut', `${Math.round(s.cutMs)} ms`),
      note('W shows the mesh over the skin.', { tone: 'tip' }),
    ], { key: 'cut' }) : group('Remesh the body', [note('L0 is the full body the others are cut from. Pick L1 to L4 to remesh.', { inline: true })], { key: 'cut' }),
    s.level <= 2 && group('Hair', [
      custom(`hair-${kind}`, () => (
        <ParamField label="Cards at most" hint={`The triangles the head's hair may take at ${kind === 'street' ? 'near' : kind}: a style over it is drawn with fewer, wider cards`} value={s.hair[kind]} def={s.hairSaved[kind]}
          min={500} max={60000} step={250} precision={0} onCommit={(v) => setHair(editor, { [kind]: v })} />
      )),
      s.level === 0 && toggle('Every strand', s.fullHair, (on) => { FULL_HAIR.on = on; set({ fullHair: on }); editor.regrowHair(); },
        { hint: 'The hair as it is grown, every strand a ribbon: to compare with, never drawn in the game. Up to a million triangles' }),
    ], { key: 'hair' }),
    s.error && note(s.error, { tone: 'warn', inline: true, key: 'error' }),
    custom('save', () => (
      <div className="chm-levels-save">
        <button type="button" className="car-btn" disabled={!dirty || s.saving} onClick={() => void save()} title="Writes tools/human/levels.json and makes the game's levels from it">{s.saving ? 'Saving…' : 'Save for the game'}</button>
        <button type="button" className="car-btn" disabled={!dirty || s.saving} onClick={() => { setHair(editor, s.hairSaved); if (s.saved) void recut(editor, structuredClone(s.saved)); }}>Back to saved</button>
      </div>
    )),
  ];
  return <Panel body items={items} />;
}

/** the top bar while Levels is in hand */
export function LevelsOptions() {
  const { level, seen } = useLevels(useShallow((s) => ({ level: s.level, seen: s.seen })));
  return <span className="veh-hint">L{level} {LEVEL_NAMES[level]}{seen[level] ? ` · ${seen[level]!.toLocaleString()} triangles` : ''}</span>;
}

// (the checks and scripts drive the panel's own functions: tools/human/budget.mjs)
export const levelsApi = { showLevel, setBudget, save, readSpec };
