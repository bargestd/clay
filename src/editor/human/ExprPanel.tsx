// Expression mode's panel, options and transport (ADR-0010; ui-spec.md, Expression): Presets · ARKit · Visemes in
// Clay's CompactTabbedView, idle life, and the clips (the presets' cycle, talk). The state and the driver are expr.ts's.
import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../ui/CompactTabbedView';
import { button, buttons, custom, group, note, section, type Items } from '../ui/panel/items';
import { ageCap } from '../../human/expressions';
import { ParamField } from '../ui/panel/paramField';
import { ARKIT_REGIONS, PRESET_TITLES, VISEME_SOUNDS, askedWeights, shapeLabel, useExpr, type Clip, type ExprTab } from './expr';
import { useHuman, type HumanEditor } from './model';

export const EXPR_TOOL_DEF = {
  id: 'expr' as const, icon: 'chm.expr', label: 'Expression', key: 'E',
  hint: 'presets at an intensity, the 52 ARKit shapes, visemes; idle life and the expression cycle',
};

export function exprHint(): string {
  return 'Pick a preset and its intensity, set the ARKit shapes, or a viseme · I idle life · Space plays the cycle';
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

// ---- the tab: the three kinds, each with the life group under its own items
export function ExprPanel({ editor }: { editor: HumanEditor }) {
  const tab = useExpr((u) => u.tab);
  if (!editor.topologyNow()?.expressions) return null;
  const tabs: CompactTab[] = [
    { id: 'presets', label: 'Presets', icon: <Icon name="chm.presets" size={12} />, title: 'The presets, at an intensity', content: <Presets editor={editor} /> },
    { id: 'arkit', label: 'ARKit', icon: <Icon name="chm.parameters" size={12} />, title: 'The 52 ARKit shapes, by region: a layer over the preset and viseme', content: <Arkit editor={editor} /> },
    { id: 'visemes', label: 'Visemes', icon: <Icon name="chm.talk" size={12} />, title: 'The 15 visemes: the mouth\'s shapes for speech', content: <Visemes editor={editor} /> },
  ];
  return <CompactTabbedView tabs={tabs} activeId={tab} onActiveChange={(id) => useExpr.setState({ tab: id as ExprTab })} ariaLabel="Expression kinds" className="chm-preset-tabs" />;
}

/** under each tab's own items: idle life and the clips, the age's cap, what is asked */
function lifeItems(editor: HumanEditor): Items {
  const info = editor.topologyNow()?.expressions;
  const age = useHuman.getState().dna?.body.age ?? 30;
  const cap = info ? ageCap(info, age) : 1;
  return [
    group('Life', [custom('idle', () => <IdleSwitch />), custom('clips', () => <ClipButtons />)], { key: 'expr-life' }),
    cap < 1 && note(`At ${Math.round(age)} the expressions are held to ${pct(cap)}: a child's face, the same rig, its intensity limited. Blinks and looks are free.`, { inline: true }),
    group('On show', [custom('on-show', () => <OnShow editor={editor} />)], { key: 'expr-on-show', open: false }),
  ];
}

function IdleSwitch() {
  const idle = useExpr((u) => u.idle);
  return (
    <label className="switch-row mdl-sw" title="Idle life (I): blinks, small eye movements and breathing, seeded by the character; in any mode"><span>Idle life</span>
      <button type="button" role="switch" aria-checked={idle} className={`sw${idle ? ' on' : ''}`} onClick={() => useExpr.setState({ idle: !idle })}><i /></button></label>
  );
}

const CLIPS: { id: Clip; label: string; icon: string; title: string }[] = [
  { id: 'cycle', label: 'Cycle', icon: 'chm.cycle', title: 'The presets in turn, each held then eased into the next (Space)' },
  { id: 'talk', label: 'Talk', icon: 'chm.talk', title: 'Talk: visemes in a seeded run, at the viseme strength' },
];
export function playClip(c: Clip): void {
  const u = useExpr.getState();
  useExpr.setState(u.clip === c ? { clip: 'none', clipNow: '' } : { clip: c, clipT0: performance.now(), clipNow: '' });
}

function ClipButtons() {
  const clip = useExpr((u) => u.clip);
  return (
    <div className="chm-seg" role="radiogroup" aria-label="Clips">
      {CLIPS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={clip === c.id} className={clip === c.id ? 'on' : ''} title={c.title} onClick={() => playClip(c.id)}>
          <Icon name={clip === c.id ? 'chm.pause' : c.icon} size={13} /><span>{c.label}</span>
        </button>
      ))}
    </div>
  );
}

/** what the panel asks for, shape by shape (before the age's cap and the clips) */
function OnShow({ editor }: { editor: HumanEditor }) {
  const u = useExpr();
  const info = editor.topologyNow()?.expressions;
  if (!info) return null;
  const w = Object.entries(askedWeights(info, u)).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]);
  const ex = useHuman.getState().exprMs;
  return (
    <dl className="chm-facts">
      {w.length ? w.map(([k, v]) => <Row key={k} k={k} v={pct(v)} />) : <><dt>Asked</dt><dd>nothing: the face at rest</dd></>}
      {ex > 0 && <><dt>Carry</dt><dd>{ex.toFixed(1)} ms <span>(the {info.shapes.length} shapes onto this character)</span></dd></>}
    </dl>
  );
}
const Row = ({ k, v }: { k: string; v: ReactNode }) => <><dt>{k}</dt><dd>{v}</dd></>;

// ---- Presets
function Presets({ editor }: { editor: HumanEditor }) {
  const { preset, intensity } = useExpr(useShallow((u) => ({ preset: u.preset, intensity: u.intensity })));
  useHuman((s) => Math.round(s.dna?.body.age ?? 30));
  const info = editor.topologyNow()?.expressions;
  if (!info) return null;
  const items: Items = [
    custom('expr-presets', () => (
      <div className="chm-expr-grid" role="radiogroup" aria-label="Expression presets">
        {Object.keys(info.presets).map((id) => {
          const on = (preset ?? 'neutral') === id;
          const facs = Object.entries(info.presets[id].facs).map(([au, v]) => `${au} ${v}`).join(', ');
          return (
            <button key={id} type="button" role="radio" aria-checked={on} className={`chm-expr-btn${on ? ' on' : ''}`}
              title={`${PRESET_TITLES[id] ?? id}${facs ? `: ${facs}` : ': the face at rest'}`} onClick={() => useExpr.setState({ preset: id === 'neutral' ? null : id })}>
              {PRESET_TITLES[id] ?? id}
            </button>
          );
        })}
      </div>
    )),
    custom('expr-intensity', () => (
      <ParamField label="Intensity" value={intensity} min={0} max={1} def={1} step={0.01} precision={2} hint="How far the preset goes: 0 at rest, 1 the full expression"
        onLive={(v) => useExpr.setState({ intensity: v })} onCommit={(v) => useExpr.setState({ intensity: v })} onReset={() => useExpr.setState({ intensity: 1 })} />
    )),
    note('The presets are FACS action units turned into ARKit weights (expressions.json); the correctives for common pairs follow on their own.', { tone: 'tip' }),
    ...lifeItems(editor),
  ];
  return <Panel body items={items} />;
}

// ---- ARKit: the 52, by region
function Arkit({ editor }: { editor: HumanEditor }) {
  const arkit = useExpr((u) => u.arkit);
  useHuman((s) => Math.round(s.dna?.body.age ?? 30));
  const info = editor.topologyNow()?.expressions;
  if (!info) return null;
  const names = info.shapes.filter((s) => s.kind === 'arkit').map((s) => s.name);
  const setW = (n: string, v: number) => {
    const next = { ...useExpr.getState().arkit };
    if (v > 0) next[n] = v; else delete next[n];
    useExpr.setState({ arkit: next });
  };
  const moved = Object.keys(arkit).length;
  const items: Items = [
    ...ARKIT_REGIONS.map((r) => {
      const list = names.filter((n) => r.test.test(n));
      const on = list.filter((n) => arkit[n]).length;
      return section(`${r.title}${on ? ` · ${on}` : ''}`, list.map((n) => custom(`ak-${n}`, () => (
        <ParamField label={shapeLabel(n)} value={arkit[n] ?? 0} min={0} max={1} def={0} step={0.01} precision={2} hint={n}
          onLive={(v) => setW(n, v)} onCommit={(v) => setW(n, v)} onReset={() => setW(n, 0)} />
      ))), { open: on > 0, key: `ak-${r.id}` });
    }),
    moved > 0 && buttons(button('Reset the shapes', () => useExpr.setState({ arkit: {} }), { title: 'Every ARKit slider back to 0 (the preset and viseme stay)' })),
    note('The sliders add over the preset and viseme. Correctives fire on their own at the product of their pair.', { tone: 'tip' }),
    ...lifeItems(editor),
  ];
  return <Panel body items={items} />;
}

// ---- Visemes
function Visemes({ editor }: { editor: HumanEditor }) {
  const { viseme, strength } = useExpr(useShallow((u) => ({ viseme: u.viseme, strength: u.strength })));
  useHuman((s) => Math.round(s.dna?.body.age ?? 30));
  const info = editor.topologyNow()?.expressions;
  if (!info) return null;
  return <Panel body items={[
    custom('visemes', () => (
      <div className="chm-expr-grid chm-visemes" role="radiogroup" aria-label="Visemes">
        {Object.keys(info.visemes).map((id) => {
          const on = (viseme ?? 'sil') === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} className={`chm-expr-btn${on ? ' on' : ''}`} title={`${id}: ${VISEME_SOUNDS[id] ?? ''}`}
              onClick={() => useExpr.setState({ viseme: id === 'sil' ? null : id })}>{id}</button>
          );
        })}
      </div>
    )),
    custom('viseme-strength', () => (
      <ParamField label="Strength" value={strength} min={0} max={1} def={1} step={0.01} precision={2} hint="How far the mouth goes, for the viseme and for Talk"
        onLive={(v) => useExpr.setState({ strength: v })} onCommit={(v) => useExpr.setState({ strength: v })} onReset={() => useExpr.setState({ strength: 1 })} />
    )),
    note('Meta\'s 15 visemes as ARKit weights: Adam\'s own table, the street\'s talk clip draws on it.', { tone: 'tip' }),
    ...lifeItems(editor),
  ]} />;
}

// ---- the top bar while Expression is in hand
export function ExprOptions({ editor }: { editor: HumanEditor }) {
  const { preset, idle, clip } = useExpr(useShallow((u) => ({ preset: u.preset, idle: u.idle, clip: u.clip })));
  const age = useHuman((s) => s.dna?.body.age ?? 30);
  const info = editor.topologyNow()?.expressions;
  const cap = info ? ageCap(info, age) : 1;
  return (<>
    <span className="chm-opt"><Icon name="chm.expr" size={14} /><span>Expression</span></span>
    <span className="veh-hint">{clip === 'cycle' ? 'Cycle' : clip === 'talk' ? 'Talk' : PRESET_TITLES[preset ?? 'neutral']}</span>
    <label className="switch-row mdl-sw" title="Idle life (I): blinks, small eye movements and breathing"><span>Idle life</span>
      <button type="button" role="switch" aria-checked={idle} className={`sw${idle ? ' on' : ''}`} onClick={() => useExpr.setState({ idle: !idle })}><i /></button></label>
    <button type="button" className="car-btn" onClick={() => useExpr.setState({ preset: null, viseme: null, arkit: {}, clip: 'none', clipNow: '' })} title="Neutral, the face resting: no other preset, viseme, shapes or clip">Neutral</button>
    {cap < 1 && <span className="veh-hint" title="A child's expressions are held back by age (expressions.json, limits)">held to {pct(cap)}</span>}
  </>);
}

// ---- the transport, in the status bar's middle: the clips and idle life, in any mode
export function ExprTransport() {
  const { clip, clipNow, idle } = useExpr(useShallow((u) => ({ clip: u.clip, clipNow: u.clipNow, idle: u.idle })));
  return (
    <span className="chm-transport" role="toolbar" aria-label="Expression transport">
      {CLIPS.map((c) => (
        <button key={c.id} type="button" className={`status-tool-btn status-tool-wide ${clip === c.id ? 'on' : ''}`} aria-pressed={clip === c.id} title={c.title} onClick={() => playClip(c.id)}>
          <Icon name={clip === c.id ? 'chm.pause' : 'chm.play'} size={12} /><span className="status-tool-label">{c.label}</span>
        </button>
      ))}
      {clip === 'cycle' && clipNow && <span className="chm-clip-now">{PRESET_TITLES[clipNow] ?? clipNow}</span>}
      <button type="button" className={`status-tool-btn ${idle ? 'on' : ''}`} aria-pressed={idle} title="Idle life (I): blinks, small eye movements and breathing" onClick={() => useExpr.setState({ idle: !idle })}>
        <Icon name="chm.idle" size={13} /></button>
    </span>
  );
}
