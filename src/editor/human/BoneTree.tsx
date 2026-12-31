// The bones as a tree (Clay's People window's BoneTree and WeightScale, src/editor/ui/peopleModes.tsx, for this rig):
// - the street skeleton's bones, each under the one it hangs from: Clay's 18 but the prop, and in the Rig's list the
//   fingers' 30 joints under their hands (the street skin weights them: Topology.skin), each finger a chain;
// - a row with bones under it folds (the hands start folded); a click picks a bone, again none; the pointer over a row
//   lights its joint in the view (pose.ts drawSkeleton), and a joint under the pointer in the view lights its row;
// - `counts`: how many body vertices each bone moves, as Clay's shows them.
import { useState } from 'react';
import { Bone as BoneIcon, ChevronDown, ChevronRight } from 'lucide-react';
import { ALL_PARENT, B, BONES, FINGER_NAMES, N_BONE } from '../../npc/pose';
import { boneTitle } from '../../rig/skeleton';
import './anim.css';

/** a street bone's name in words: Clay's for the 18; a finger joint's side, finger and joint (1 at the hand) */
export function streetBoneTitle(b: number): string {
  if (b < N_BONE) return boneTitle(b);
  const k = b - N_BONE, f = FINGER_NAMES[Math.floor((k % 15) / 3)];
  return `${k < 15 ? 'Left' : 'Right'} ${f} ${(k % 3) + 1}`;
}
/** its name in the rig (Topology.skin's bones: rig.json street.bones) */
export function streetBoneName(b: number): string {
  if (b < N_BONE) return BONES[b];
  const k = b - N_BONE;
  return `${FINGER_NAMES[Math.floor((k % 15) / 3)]}${(k % 3) + 1}${k < 15 ? 'L' : 'R'}`;
}

/** each bone's children among the first `n` street bones (never the prop) */
function childrenOf(n: number): number[][] {
  const out: number[][] = Array.from({ length: n }, () => []);
  for (let c = 0; c < n; c++) if (c !== B.prop && ALL_PARENT[c] >= 0) out[ALL_PARENT[c]].push(c);
  return out;
}
const KIDS18 = childrenOf(N_BONE), KIDS48 = childrenOf(48);

export function BoneTree({ picked, hover, onPick, onHover, counts, fingers = false }: {
  picked: number | null; hover: number | null; onPick(b: number | null): void; onHover(b: number | null): void;
  counts?: ArrayLike<number> | null; fingers?: boolean;
}) {
  const kids = fingers ? KIDS48 : KIDS18;
  const [shut, setShut] = useState<ReadonlySet<number>>(() => new Set(fingers ? [B.handL, B.handR] : []));
  const fold = (b: number) => { const s = new Set(shut); if (!s.delete(b)) s.add(b); setShut(s); };
  // (depth first, each bone after what it hangs from; what hangs from a folded bone left out)
  const rows: { b: number; depth: number; has: boolean }[] = [];
  const walk = (b: number, depth: number) => {
    rows.push({ b, depth, has: kids[b].length > 0 });
    if (!shut.has(b)) for (const c of kids[b]) walk(c, depth + 1);
  };
  walk(B.hips, 0);
  return (
    <div className="chm-bones" role="tree" aria-label="Bones" onPointerLeave={() => onHover(null)}>
      {rows.map(({ b, depth, has }) => (
        <div key={b} role="treeitem" aria-level={depth + 1} aria-selected={picked === b} aria-expanded={has ? !shut.has(b) : undefined}
          className={`chm-bone ${picked === b ? 'on' : ''} ${hover === b ? 'over' : ''}`} style={{ paddingLeft: 2 + depth * 12 }}
          onPointerEnter={() => onHover(b)}>
          {has ? (
            <button type="button" className="chm-bone-fold" tabIndex={-1} aria-label={shut.has(b) ? `Show the bones under ${streetBoneTitle(b)}` : `Fold the bones under ${streetBoneTitle(b)}`}
              onClick={() => fold(b)}>{shut.has(b) ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</button>
          ) : <span className="chm-bone-fold" aria-hidden="true" />}
          <button type="button" className="chm-bone-pick" title={`${streetBoneTitle(b)} (${streetBoneName(b)})${picked === b ? ': click again to pick none' : ''}`}
            onClick={() => onPick(picked === b ? null : b)}>
            <BoneIcon size={13} /><span>{streetBoneTitle(b)}</span>{counts && <small>{counts[b].toLocaleString()}</small>}
          </button>
        </div>
      ))}
    </div>
  );
}

/** the weights' colours, none to all (the stage's weights view: stage.ts RIG_W_FRAG) */
export function WeightScale() {
  return (
    <div className="chm-wscale" title="The picked bone's share of each part of the body: grey none, blue a little, green half, red all of it">
      <i className="chm-wscale-none" /><i className="chm-wscale-bar" /><span>none</span><span>half</span><span>all</span>
    </div>
  );
}
