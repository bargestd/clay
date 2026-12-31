// The People window's modes (Kobina, 18 Nov 2026: "let's make that the clothes view/mode and add the modes for rigging,
// posing, and animations preview"; src/editor/ui/HumansLibrary.tsx): their names, their tools, and the pieces of their
// panels and bars that are components of their own: the bones as a tree, the weights' colour scale, the saved poses,
// and the clip's transport (first frame, a frame back, play, a frame on, the frame's slider).
import { useState } from 'react';
import { Blend, Brush, ChevronFirst, Eraser, Layers, Palette, Pause, Pencil, Play, Plus, Save, StepBack, StepForward, Trash2 } from 'lucide-react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { DRAWN, drawn } from '../frame/drawn';
import { BONES, PARENT } from '../../npc/pose';
import { SHOWN, boneTitle } from '../../rig/skeleton';
import type { SavedPose } from '../rig/poseRow';
import type { BrushMode } from '../rig/paint';

export type Mode = 'clothes' | 'rig' | 'pose' | 'anim';
export const MODES: readonly { id: Mode; title: string; hint: string }[] = [
  { id: 'clothes', title: 'Clothes', hint: 'What they wear: the main character\'s garments sized by their rings; a street person\'s look in the picture' },
  { id: 'rig', title: 'Rig', hint: 'The skeleton and which bones move each part of the body: pick a bone to see its share, paint it on the main character' },
  { id: 'pose', title: 'Pose', hint: 'Pose the body bone by bone: turn a bone, drag a hand, a foot or the hips, keep poses by name' },
  { id: 'anim', title: 'Animations', hint: 'Play the clips: walks, runs, starts, stops, turns and standing; step through one frame by frame' },
];

registerIcon('ppl.bone', drawn(DRAWN.rig));
registerIcon('ppl.paint', Brush);
registerIcon('ppl.add', Plus);
registerIcon('ppl.take', Eraser);
registerIcon('ppl.smooth', Blend);
registerIcon('ppl.layers', Layers);
registerIcon('ppl.play', Play);
registerIcon('ppl.pause', Pause);
registerIcon('ppl.first', ChevronFirst);
registerIcon('ppl.back', StepBack);
registerIcon('ppl.fwd', StepForward);
registerIcon('ppl.stand', drawn(DRAWN.pose));
registerIcon('ppl.keep', Save);
registerIcon('ppl.name', Pencil);
registerIcon('ppl.bin', Trash2);
registerIcon('ppl.feet', drawn(DRAWN.foot));
registerIcon('ppl.colours', Palette);

/** the tools of a mode besides the camera's (their icons where they are not the tool's own id) */
export interface ModeTool { id: string; label: string; key: string; icon?: string }
export const RIG_TOOLS: readonly ModeTool[] = [
  { id: 'select', label: 'Pick a bone (V): click a bone in the picture', key: 'v' },
  { id: 'paint', label: 'Paint weights (B): give the body under the brush more of the picked bone; Shift takes away; [ and ] size the brush', key: 'b', icon: 'ppl.paint' },
];
export const POSE_TOOLS: readonly ModeTool[] = [
  { id: 'select', label: 'Pick a bone (V): click a bone in the picture', key: 'v' },
  { id: 'move', label: 'Move (M): drag the hips, a hand or a foot; the arm or leg follows', key: 'm' },
  { id: 'rotate', label: 'Turn (R): turn the picked bone about its joint', key: 'r' },
];

export const BRUSH_MODES: readonly { id: BrushMode; title: string; icon: string; hint: string }[] = [
  { id: 'add', title: 'Add', icon: 'ppl.add', hint: 'More of the picked bone under the brush (Shift: take away)' },
  { id: 'sub', title: 'Take away', icon: 'ppl.take', hint: 'Less of the picked bone under the brush: the other bones there take it up' },
  { id: 'smooth', title: 'Smooth', icon: 'ppl.smooth', hint: 'Even out every bone\'s share under the brush with its neighbours\'' },
];

/** how deep a bone hangs in the skeleton */
const depth = (b: number): number => (PARENT[b] < 0 ? 0 : 1 + depth(PARENT[b]));
/** the bones in the order a tree lists them: each after what it hangs from */
const ORDER: number[] = (() => {
  const out: number[] = [];
  const walk = (b: number) => { out.push(b); for (const c of SHOWN) if (PARENT[c] === b) walk(c); };
  for (const b of SHOWN) if (PARENT[b] < 0) walk(b);
  return out;
})();

/** the bones as a tree: a click picks one (again: none); `counts`: how many vertices each moves */
export function BoneTree({ picked, hover, onPick, onHover, counts }: { picked: number | null; hover: number | null; onPick(b: number | null): void; onHover(b: number | null): void;
  counts?: ArrayLike<number> | null }) {
  return (
    <div className="rig-tree" role="tree" aria-label="Bones" onPointerLeave={() => onHover(null)}>
      {ORDER.map((b) => (
        <button key={b} type="button" role="treeitem" aria-selected={picked === b} className={`${picked === b ? 'on' : ''} ${hover === b ? 'over' : ''}`}
          style={{ paddingLeft: 8 + depth(b) * 12 }} title={`${boneTitle(b)} (${BONES[b]})`} onClick={() => onPick(picked === b ? null : b)} onPointerEnter={() => onHover(b)}>
          <Icon name="ppl.bone" size={13} /><span>{boneTitle(b)}</span>{counts && <small>{counts[b].toLocaleString()}</small>}
        </button>
      ))}
    </div>
  );
}

/** the weights' colours, none to all */
export function WeightScale() {
  return (
    <div className="rig-scale" title="The picked bone's share of each part of the body: grey none, blue a little, green half, red all of it">
      <i className="rig-scale-none" /><i className="rig-scale-bar" /><span>none</span><span>half</span><span>all</span>
    </div>
  );
}

/** the saved poses: a click stands the body in one; each can be kept again as the pose is now, named again or thrown
 *  away; the pose as it is now kept under a new name */
export function SavedPoses({ list, onApply, onKeep, onRename, onDelete, onAdd }: { list: SavedPose[]; onApply(i: number): void; onKeep(i: number): void; onRename(i: number, name: string): void;
  onDelete(i: number): void; onAdd(name: string): void }) {
  const [name, setName] = useState('');
  const [naming, setNaming] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const add = () => { const n = name.trim(); if (!n) return; onAdd(n); setName(''); };
  return (
    <div className="pose-saved">
      {list.length === 0 && <p className="pose-none">No pose kept yet.</p>}
      {list.map((p, i) => (
        <div key={`${i}:${p.name}`} className="pose-row">
          {naming === i ? (
            <input autoFocus value={draft} aria-label="Pose name" onChange={(e) => setDraft(e.target.value)} onBlur={() => setNaming(null)}
              onKeyDown={(e) => { if (e.key === 'Enter') { const n = draft.trim(); if (n) onRename(i, n); setNaming(null); } else if (e.key === 'Escape') setNaming(null); e.stopPropagation(); }} />
          ) : (
            <button type="button" className="pose-name" title={`Stand in "${p.name}"`} onClick={() => onApply(i)}><Icon name="ppl.stand" size={14} /><span>{p.name}</span></button>
          )}
          <button type="button" className="pose-act" title={`Keep the pose as it is now as "${p.name}"`} aria-label={`Keep as ${p.name}`} onClick={() => onKeep(i)}><Icon name="ppl.keep" size={13} /></button>
          <button type="button" className="pose-act" title="Name it again" aria-label={`Rename ${p.name}`} onClick={() => { setDraft(p.name); setNaming(i); }}><Icon name="ppl.name" size={13} /></button>
          <button type="button" className="pose-act" title={`Throw "${p.name}" away`} aria-label={`Delete ${p.name}`} onClick={() => onDelete(i)}><Icon name="ppl.bin" size={13} /></button>
        </div>
      ))}
      <div className="pose-add">
        <input value={name} placeholder="Name a new pose" aria-label="New pose name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); e.stopPropagation(); }} />
        <button type="button" disabled={!name.trim()} title="Keep the pose as it is now under this name" onClick={add}>Keep</button>
      </div>
    </div>
  );
}

/** the clip's transport: first frame, a frame back, play or pause, a frame on, and the frame's slider */
export function Transport({ playing, frame, len, onPlay, onSeek, onStep }: { playing: boolean; frame: number; len: number; onPlay(p: boolean): void; onSeek(f: number): void;
  onStep(d: number): void }) {
  const f = Math.min(len - 1, Math.floor(frame));
  return (
    <div className="veh-glass veh-options ppl-transport" role="group" aria-label="Clip">
      <button type="button" className="tool" title="The first frame" aria-label="First frame" onClick={() => onSeek(0)}><Icon name="ppl.first" /></button>
      <button type="button" className="tool" title="A frame back (,)" aria-label="A frame back" onClick={() => onStep(-1)}><Icon name="ppl.back" /></button>
      <button type="button" className={`tool ${playing ? 'tool-active' : ''}`} title={playing ? 'Pause (Space)' : 'Play (Space)'} aria-label={playing ? 'Pause' : 'Play'} aria-pressed={playing}
        onClick={() => onPlay(!playing)}><Icon name={playing ? 'ppl.pause' : 'ppl.play'} /></button>
      <button type="button" className="tool" title="A frame on (.)" aria-label="A frame on" onClick={() => onStep(1)}><Icon name="ppl.fwd" /></button>
      <input type="range" min={0} max={Math.max(1, len - 1)} step={1} value={f} aria-label="Frame" title="Drag to a frame of the clip" onChange={(e) => onSeek(Number(e.target.value))} />
      <span className="ppl-frame">{f + 1} / {len}</span>
    </div>
  );
}
