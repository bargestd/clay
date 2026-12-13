// Rig, Pose and Anim modes' panels and options (ADR-0013; ui-spec.md §3). The work is pose.ts's; these draw it.
// - Rig (R): the bones as a tree (the fingers' joints too) and the picked one's skin weights over the body, the
//   skeleton over the body, the full rig's numbers, the age's joint limits, a joint's range swept.
// - Pose (J): Rest, T or A to start from; a bone picked in the view or the tree, turned by its rings at the joint or
//   its fields, within the age's limits; each limb FK or IK (the goal and its pole dragged in the view), the fingers,
//   the twists, the toes and the palm, the face's joints, the look; mirror, copy a side, poses kept by name (Clay's
//   People window's list too).
// - Anim (A): Clay's clips on this body, listed by how they were made, retargeted by its legs, the feet locked through
//   their contacts, measured. Playing, stepping and scrubbing are the bar's under the view (AnimBar.tsx).
import { useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { Panel } from '../ui/panel/Panel';
import { button, buttons, check, custom, group, note, row, select, sub, toggle, type Items } from '../ui/panel/items';
import { B, CONTROLS, N_BONE, type Bone } from '../../npc/pose';
import { boneTitle, turnLabels } from '../rig/skeleton';
import { ParamField } from '../ui/panel/paramField';
import { LIMITED, measured } from '../../human/rig/limits';
import { LIMB_BONES, LIMBS, type Limb } from '../../human/rig/ik';
import { EXTRA_GROUPS, FACE_JOINTS, GAZE } from '../../human/rig/full';
import { useHuman } from './model';
import { savedPoses, usePose, type PoseEditor } from './pose';
import { BoneTree, WeightScale, streetBoneTitle } from './BoneTree';
import { clipGroups, clipLabel } from './AnimBar';
import type { Skin } from '../../human/protocol';

export const RIG_TOOL_DEF = { id: 'rig' as const, icon: 'chm.rig', label: 'Rig', key: 'R', hint: 'the skeleton, the full rig, the age\'s joint limits, a joint\'s range swept' };
export const POSE_TOOL_DEF = { id: 'pose' as const, icon: 'chm.pose', label: 'Pose', key: 'J', hint: 'bones within the age\'s limits, FK or IK per limb, fingers, twists, the face\'s joints, the look; poses by name' };
export const ANIM_TOOL_DEF = { id: 'anim' as const, icon: 'chm.anim', label: 'Anim', key: 'A', hint: 'Clay\'s clips on this body, retargeted by its legs, the feet locked' };

export function rigHint(): string { return 'Click a joint or a bone in the tree to pick it: its weights show on the body · its limits at this age show in the panel · Sweep moves it through its range'; }
export function poseHint(): string { return 'Click a joint to pick its bone · drag a ring at it to turn it within its range · drag an IK goal (orange) or its pole (yellow) · drag elsewhere to orbit'; }
export function animHint(): string { return 'Space plays or pauses · , and . step a frame · drag the timeline to scrub · the grid moves under the feet as the body would travel'; }

const LIMB_TITLES: Record<Limb, string> = { handL: 'Left arm', handR: 'Right arm', footL: 'Left leg', footR: 'Right leg' };
const AXES = ['X', 'Y', 'Z'] as const;
const SKINS: { value: Skin; label: string }[] = [
  { value: 'corrected', label: 'Full rig, correctives' }, { value: 'full', label: 'Full rig' }, { value: 'dq', label: 'Dual quaternions' }, { value: 'street', label: 'Street (18 bones)' },
];
const fmt = (x: number) => `${x >= 0 ? '' : '−'}${Math.abs(Math.round(x))}°`;

// ---- Rig
export function RigPanel({ pe }: { pe: PoseEditor }) {
  const s = usePose();
  const dna = useHuman((x) => x.dna);
  const age = dna?.body.age ?? 30, sex = dna?.body.sex ?? 0.5;
  const lim = pe.limitsNow();
  const bone = s.bone && (LIMITED as readonly string[]).includes(s.bone) ? s.bone : 'upperArmL';
  const bl = lim?.[bone];
  const labels = turnLabels(B[bone]);
  const m = (k: Parameters<typeof measured>[0]) => Math.round(measured(k, age, sex));
  const picked = pe.pickedStreet();
  const items: Items = [
    group('Bones', [
      custom('tree', () => <BoneTree fingers picked={picked} hover={s.hover} counts={pe.boneCounts()} onPick={(b) => pe.pickStreet(b)} onHover={(b) => usePose.setState({ hover: b })} />),
      toggle('Weights on the body', s.weights, (v) => usePose.setState({ weights: v }), { hint: 'The picked bone\'s share of each part of the body in colour, a hand\'s with its fingers\': the street skin, four bones a vertex (what the game skins with)' }),
      ...(s.weights ? [custom('scale', () => <WeightScale />)] : []),
      ...(s.weights ? [note(picked === null ? 'Pick a bone, here or at its joint in the view, to see its weights.' : `${streetBoneTitle(picked)}: ${(pe.boneCounts()?.[picked] ?? 0).toLocaleString()} vertices move with it.`, { inline: true })] : []),
    ], { key: 'rig-bones' }),
    group('Skeleton', [
      toggle('Show the skeleton', s.skeleton, (v) => usePose.setState({ skeleton: v }), { hint: 'The street rig\'s 18 bones and the fingers\' 30 over the body' }),
      row('Full rig', `${s.rig?.bones.length ?? 163} bones · street 18 + fingers 30`),
      row('Skinning', '8 influences a vertex here · 4 in the game (ADR-0013)'),
      select('Skin', s.skin, SKINS, (v) => usePose.setState({ skin: v as Skin }), { hint: 'How the full rig skins the pose: its correctives on (the editor\'s), off, dual quaternions, or Clay\'s street program' }),
    ], { key: 'rig-skeleton' }),
    group(`Joint limits at ${Math.round(age)}`, [
      select('Bone', bone, LIMITED.map((b) => ({ value: b, label: boneTitle(B[b]) })), (v) => usePose.setState({ bone: v as Bone, finger: null })),
      ...(bl ? [0, 1, 2].map((i) => row(labels[i], `${fmt([bl.x, bl.y, bl.z][i][0])} … ${fmt([bl.x, bl.y, bl.z][i][1])} (${AXES[i]})`)) : [note('No limits for this bone.')]),
      toggle('Limits on', s.limitsOn, (v) => usePose.setState({ limitsOn: v }), { hint: 'Poses, IK and clips kept within this age\'s ranges' }),
      custom('measured', () => (
        <div className="chm-rom">
          <div><span>Shoulder flexion</span><b>{m('shoulderFlex')}°</b></div>
          <div><span>Elbow flexion</span><b>{m('elbowFlex')}°</b></div>
          <div><span>Hip flexion · extension</span><b>{m('hipFlex')}° · {m('hipExt')}°</b></div>
          <div><span>Knee flexion · extension</span><b>{m('kneeFlex')}° · {m('kneeExt')}°</b></div>
          <div><span>Ankle up · down</span><b>{m('ankleDF')}° · {m('anklePF')}°</b></div>
          <div><span>Forearm turn (sup. · pron.)</span><b>{m('supination')}° · {m('pronation')}°</b></div>
        </div>
      )),
    ], { key: 'rig-limits' }),
    group('Range of motion', [
      select('Axis', String(s.sweep?.axis ?? 0), [0, 1, 2].map((i) => ({ value: String(i), label: `${labels[i]} (${AXES[i]})` })), (v) => s.sweep && usePose.setState({ sweep: { bone, axis: Number(v) as 0 | 1 | 2 } })),
      buttons(
        button(<><Icon name={s.sweep ? 'chm.pause' : 'chm.play'} size={13} /> {s.sweep ? 'Stop' : 'Sweep'}</>, () => {
          if (s.sweep) { usePose.setState({ sweep: null }); pe.settle(); } else usePose.setState({ sweep: { bone, axis: 0 } });
        }, { title: 'Move the bone from its low limit to its high and back, every 4 s', active: !!s.sweep }),
      ),
    ], { key: 'rig-sweep' }),
    note('Limits by age and sex: the CDC\'s range of motion study (Soucie et al. 2011) for the measured joints, newborns\' (Waugh et al. 1983) under five, adult norms (AAOS) for the rest with their change by age. ADR-0013.', { tone: 'tip' }),
  ];
  return <Panel body items={items} />;
}

// ---- Pose
export function PosePanel({ pe }: { pe: PoseEditor }) {
  const s = usePose();
  const [name, setName] = useState('');
  const saved = Object.keys(savedPoses());
  const lim = pe.limitsNow();
  const bone = s.bone;
  const turn = (b: Bone, i: number, label: string) => {
    const now = pe.turnOf(b), l = lim?.[b], r = l ? [l.x, l.y, l.z][i] : [-180, 180];
    const setAxis = (v: number, live: boolean) => pe.edit(live, () => { const t = pe.turnOf(b); t[i] = v; pe.setTurn(b, t); });
    return <ParamField key={`${b}${i}`} label={label} value={now[i]} min={Math.min(r[0], now[i])} max={Math.max(r[1], now[i])} def={0} step={0.5} precision={1} suffix="°"
      hint={l ? `${boneTitle(B[b])}, ${AXES[i]}: ${fmt(r[0])} … ${fmt(r[1])} at this age` : undefined}
      onLive={(v) => setAxis(v, true)} onCommit={(v) => setAxis(v, false)} />;
  };
  const control = (key: string) => {
    const c = CONTROLS.find((x) => x.key === key)!;
    const v = s.pose.v[key] ?? c.def;
    const put = (x: number, live: boolean) => pe.edit(live, () => pe.setPose({ ...s.pose, v: { ...s.pose.v, [key]: x } }));
    return <ParamField key={key} label={c.label.replace(/ \(°\)$/, '')} value={v} min={c.range[0]} max={c.range[1]} def={c.def} step={c.range[2]} precision={1} suffix="°" hint={c.hint}
      onLive={(x) => put(x, true)} onCommit={(x) => put(x, false)} />;
  };
  const extra = (key: string, side: 'L' | 'R') => {
    const g = EXTRA_GROUPS.find((x) => x.key === key)!, k = `${key}${side}`, v = s.extras[k] ?? 0;
    const put = (x: number, live: boolean) => pe.edit(live, () => usePose.setState({ extras: { ...s.extras, [k]: x } }));
    return <ParamField key={k} label={`${g.label.replace(/ \(°\)$/, '')}, ${side === 'L' ? 'left' : 'right'}`} value={v} min={g.range[0]} max={g.range[1]} def={0} step={0.5} precision={1} suffix="°" hint={g.hint}
      onLive={(x) => put(x, true)} onCommit={(x) => put(x, false)} />;
  };
  const face = (key: string, label: string, min: number, max: number, suffix = '', hint?: string) => {
    const v = s.face[key] ?? 0;
    const put = (x: number, live: boolean) => pe.edit(live, () => usePose.setState({ face: { ...s.face, [key]: x } }));
    return <ParamField key={key} label={label} value={suffix ? v : v * 100} min={suffix ? min : min * 100} max={suffix ? max : max * 100} def={0} step={suffix ? 0.5 : 1} precision={suffix ? 1 : 0} suffix={suffix || '%'} hint={hint}
      onLive={(x) => put(suffix ? x : x / 100, true)} onCommit={(x) => put(suffix ? x : x / 100, false)} />;
  };
  const limb = (l: Limb) => {
    const g = s.pose.ik?.[l], on = !!g?.on;
    return custom(`ik-${l}`, () => (
      <div className="chm-ik">
        <div className="chm-ik-row">
          <span>{LIMB_TITLES[l]}</span>
          <div className="chm-seg" role="radiogroup" aria-label={`${LIMB_TITLES[l]}: FK or IK`}>
            <button type="button" role="radio" aria-checked={!on} className={!on ? 'on' : ''} title="Forward kinematics: the bones' own turns" onClick={() => on && pe.setIK(l, false)}>FK</button>
            <button type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} title="Inverse kinematics: the hand or foot to its goal (taken where it is now)" onClick={() => !on && pe.setIK(l, true)}>IK</button>
          </div>
        </div>
        {on && g && <>
          <ParamField label="Weight" value={(g.weight ?? 1) * 100} min={0} max={100} def={100} step={1} precision={0} suffix="%" hint="How far toward the goal: 0 the FK pose, 100 at the goal"
            onLive={(x) => pe.edit(true, () => pe.setGoal(l, { weight: x / 100 }))} onCommit={(x) => pe.setGoal(l, { weight: x / 100 })} />
          {l.startsWith('foot') && <label className="chm-check"><input type="checkbox" checked={!!g.ground} onChange={(e) => pe.setGoal(l, { ground: e.target.checked ? [0, 1, 0] : undefined })} /> On the ground (the sole flat on it)</label>}
        </>}
      </div>
    ));
  };
  const ikOf = bone ? LIMBS.find((l) => s.pose.ik?.[l]?.on && (l === bone || LIMB_BONES[l].includes(bone))) : undefined;
  const items: Items = [
    // the poses to start from (Clay's People window's: as modelled, T, A); the whole pose goes, the goals with it
    custom('starts', () => (
      <div className="chm-starts" role="group" aria-label="Start from">
        <span>Start from</span>
        <button type="button" title="As modelled: standing, the arms down (the whole pose goes, IK goals too)" onClick={() => pe.start('rest')}>Rest</button>
        <button type="button" title="The arms straight out to the sides (the whole pose goes, IK goals too)" onClick={() => pe.start('T')}>T pose</button>
        <button type="button" title="The arms half way out (the whole pose goes, IK goals too)" onClick={() => pe.start('A')}>A pose</button>
      </div>
    )),
    group('Bone', [
      custom('tree', () => <BoneTree picked={bone ? B[bone] : null} hover={s.hover !== null && s.hover < N_BONE ? s.hover : null} onPick={(b) => pe.pickStreet(b)} onHover={(b) => usePose.setState({ hover: b })} />),
      ...(bone && (LIMITED as readonly string[]).includes(bone) ? turnLabels(B[bone]).map((lab, i) => custom(`t${i}`, () => turn(bone, i, lab))) : []),
      note(!bone ? 'Pick a bone here or at its joint in the view: rings at the joint turn it, each over the range it has at this age.'
        : ikOf ? `${LIMB_TITLES[ikOf]} is on IK: its bones follow the goal (drag it in the view, or set it to FK below).`
          : 'Drag a ring at the joint to turn the bone about that axis: each spans the turn\'s range at this age, the dot is the turn now.', { inline: true }),
      toggle('Limits on', s.limitsOn, (v) => usePose.setState({ limitsOn: v }), { hint: 'Every turn kept within this age\'s ranges (Rig shows them); off, the rings go all the way round' }),
    ], { key: 'pose-bone' }),
    group('IK and FK', LIMBS.map(limb), { key: 'pose-ik' }),
    group('Body', ['spineBend', 'spineSide', 'spineTwist', 'headTurn', 'headNod', 'headTilt'].map((k) => custom(k, () => control(k))), { key: 'pose-body', open: false }),
    group('Twist', (['upperArmL', 'handL', 'thighL', 'upperArmR', 'handR', 'thighR'] as Bone[]).map((b) => custom(`tw-${b}`, () => turn(b, 1, `${boneTitle(B[b])} twist`))), { key: 'pose-twist', open: false }),
    group('Fingers', CONTROLS.filter((c) => c.group === 'Fingers').map((c) => custom(c.key, () => control(c.key))), { key: 'pose-fingers', open: false }),
    group('Toes and palm', EXTRA_GROUPS.flatMap((g) => (['L', 'R'] as const).map((sd) => custom(`${g.key}${sd}`, () => extra(g.key, sd)))), { key: 'pose-extra', open: false }),
    group('Face joints', [
      ...FACE_JOINTS.map((j) => custom(j.key, () => face(j.key, j.label, j.range[0], j.range[1], '', j.hint))),
      custom('gazeYaw', () => face('gazeYaw', 'Gaze aside', -GAZE.aside, GAZE.aside, '°', 'The eyes to their left (+) or right')),
      custom('gazePitch', () => face('gazePitch', 'Gaze up', -GAZE.down, GAZE.up, '°', 'The eyes up (+) or down')),
    ], { key: 'pose-face', open: false }),
    group('Look', [
      toggle('Look at the camera', s.look === 'camera', (v) => usePose.setState({ look: v ? 'camera' : 'off' }), { hint: 'The head and eyes follow the view: saccades, the head after them, a blink on a big shift' }),
      check('Eyes only', s.eyesOnly, (v) => usePose.setState({ eyesOnly: v }), { hint: 'The head stays; the eyes turn as far as they reach' }),
    ], { key: 'pose-look' }),
    group('Pose', [
      buttons(
        button(<><Icon name="flip" size={13} /> Mirror</>, () => pe.mirror(), { title: 'The pose the other way round' }),
        button('Left → right', () => pe.copySide('L'), { title: 'The left side\'s turns on the right too' }),
        button('Right → left', () => pe.copySide('R'), { title: 'The right side\'s turns on the left too' }),
        button('Reset', () => pe.reset(), { title: 'Back to the A pose (as the toolbox\'s Reset pose)' }),
      ),
      custom('save', () => (
        <div className="chm-save-pose">
          <input type="text" value={name} placeholder="Name this pose" aria-label="Pose name" onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { pe.save(name.trim()); setName(''); } }} />
          <button type="button" disabled={!name.trim()} onClick={() => { pe.save(name.trim()); setName(''); }}>Save</button>
        </div>
      )),
      ...saved.map((n) => custom(`saved-${n}`, () => (
        <div className="chm-saved-pose">
          <button type="button" className="chm-saved-name" title="Pose the body so" onClick={() => pe.load(n)}>{n}</button>
          <button type="button" className="chm-saved-x" title={`Remove ${n}`} aria-label={`Remove ${n}`} onClick={() => pe.remove(n)}><Icon name="x" size={12} /></button>
        </div>
      ))),
      note('Saved poses go into Clay\'s People window\'s list too (its Pose mode reads them), the solved turns; the goals, toes, palm and face stay with the character\'s row.', { inline: true }),
    ], { key: 'pose-pose' }),
    select('Skin', s.skin, SKINS, (v) => usePose.setState({ skin: v as Skin })),
    note(`Solve ${s.ms.solve.toFixed(2)} ms here · pose ${s.ms.worker.toFixed(1)} ms in the worker`, { inline: true }),
  ];
  return <Panel body items={items} />;
}

// ---- Anim
export function AnimPanel({ pe }: { pe: PoseEditor }) {
  const s = usePose();
  const c = s.clips.find((x) => x.name === s.clip);
  // (a list for each way the clips were made; the one with the clip in hand shows it, the others ask for a pick)
  const lists: Items = clipGroups(s.clips).map((g) => {
    const has = g.clips.some((x) => x.name === s.clip);
    return sub(g.title, [
      select('Clip', has ? s.clip : '', [...(has ? [] : [{ value: '', label: `Pick one of ${g.clips.length}…` }]), ...g.clips.map((x) => ({ value: x.name, label: clipLabel(x) }))],
        (v) => { if (v) pe.setClip(v); }, { hint: g.hint, key: `clip-${g.id}` }),
    ], { key: `clips-${g.id}` });
  });
  const items: Items = [
    group('Clip', [
      ...(lists.length ? lists : [note('Loading the clips…', { inline: true })]),
      ...(c ? [row('Length', `${(c.len / pe.fps).toFixed(2)} s · ${c.len} frames · ${c.kind === 'loop' ? 'a loop' : 'once'}`)] : []),
      note('Play, stop, step and scrub it in the bar under the view; the menu at that bar\'s right has every clip too.', { inline: true }),
    ], { key: 'anim-clip' }),
    group('Retargeting', [
      toggle('By the legs', s.retarget, (v) => usePose.setState({ retarget: v }), { hint: 'The hips\' moves and the ground speed scaled by this body\'s legs over the rig\'s' }),
      toggle('Feet locked', s.footLock, (v) => usePose.setState({ footLock: v }), { hint: 'Each foot held where it came down through its contact, the leg solved to it' }),
      toggle('Limits on', s.limitsOn, (v) => usePose.setState({ limitsOn: v }), { hint: 'The clip kept within this age\'s ranges' }),
      ...(s.slide ? [
        row('Legs', `${s.slide.ratio.toFixed(2)}× the rig's · ${s.slide.speed.toFixed(2)} m/s`),
        row('Slide, unscaled', `${s.slide.unscaled.toFixed(1)} mm`),
        row('Slide, by the legs', `${s.slide.free.toFixed(1)} mm`),
        row('Slide, locked', `${s.slide.locked.toFixed(1)} mm`),
      ] : []),
      note('The slide: how far a planted ankle moves on the ground through its contact (the worst of a cycle\'s), at 120 Hz.', { inline: true }),
    ], { key: 'anim-retarget' }),
    group('Look', [
      toggle('Look at the camera', s.look === 'camera', (v) => usePose.setState({ look: v ? 'camera' : 'off' })),
      check('Eyes only', s.eyesOnly, (v) => usePose.setState({ eyesOnly: v })),
    ], { key: 'anim-look' }),
    note(`Pose ${s.ms.worker.toFixed(1)} ms in the worker`, { inline: true }),
  ];
  return <Panel body items={items} />;
}

// ---- the top bar while posing
export function PoseOptions({ mode }: { mode: 'rig' | 'pose' | 'anim' }) {
  const s = usePose();
  const age = useHuman((x) => x.dna?.body.age ?? 30);
  const picked = s.finger !== null ? N_BONE + s.finger : s.bone ? B[s.bone] : null;
  const what = mode === 'anim' ? `${s.clip}${s.playing ? ' ▶' : ''}` : mode === 'pose' ? (s.bone ? boneTitle(B[s.bone]) : 'no bone picked')
    : s.sweep ? `sweeping ${s.sweep.bone}` : picked !== null ? `${streetBoneTitle(picked)}${s.weights ? '\'s weights' : ''}` : 'skeleton';
  return (<>
    <span className="chm-opt"><Icon name={`chm.${mode}`} size={14} /><span>{mode === 'rig' ? 'Rig' : mode === 'pose' ? 'Pose' : 'Anim'}</span></span>
    {/* (not in Anim: the clip and its play are the bar's under the view; Kobina, 26 Nov: "remove it") */}
    {mode !== 'anim' && <span className="veh-hint">{what} · limits {s.limitsOn ? `at ${Math.round(age)}` : 'off'}</span>}
  </>);
}

