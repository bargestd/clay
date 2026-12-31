// The row the People window's Rig and Pose modes keep their work in (src/editor/modules/characterRig.tsx: under Street
// life in Layers): the pose being made, the poses saved by name, and the main character's painted weights
// (src/npc/heroRig.ts). A change here is a step of the editor's undo list, and Save writes the row to the world edits'
// settings.rig.
import { useEditor } from '@sculptor/state/store';
import { readPose, restPose, tidyPose, type PoseData } from '../../rig/skeleton';

export const RIG_ROW = 'characterRig';

/** a pose kept by name */
export interface SavedPose { name: string; pose: PoseData }

const data = (): Record<string, unknown> | null => useEditor.getState().entities[RIG_ROW]?.data ?? null;

// (the row holds its poses as text: read again only when the text is another)
let poseText = '', poseNow: PoseData = restPose(), listText = '', listNow: SavedPose[] = [];

/** the pose being made, from the row's data */
export function rowPose(d: Record<string, unknown> | null | undefined): PoseData {
  const t = typeof d?.pose === 'string' ? d.pose : '';
  if (t === poseText) return poseNow;
  poseText = t;
  try { poseNow = t ? readPose(JSON.parse(t)) : restPose(); } catch { poseNow = restPose(); }
  return poseNow;
}

/** the poses saved, from the row's data */
export function rowPoses(d: Record<string, unknown> | null | undefined): SavedPose[] {
  const t = typeof d?.poses === 'string' ? d.poses : '';
  if (t === listText) return listNow;
  listText = t;
  try {
    const x: unknown = t ? JSON.parse(t) : [];
    listNow = Array.isArray(x) ? x.filter((p): p is { name: string; pose: unknown } => !!p && typeof p === 'object' && typeof (p as { name?: unknown }).name === 'string')
      .map((p) => ({ name: p.name, pose: readPose(p.pose) })) : [];
  } catch { listNow = []; }
  return listNow;
}

function put(patch: Record<string, unknown>, label: string | null): void {
  const st = useEditor.getState(), cur = st.entities[RIG_ROW];
  if (!cur) return;
  if (label) st.pushHistory(label);
  const next: Record<string, unknown> = { ...cur.data, ...patch };
  for (const [k, v] of Object.entries(patch)) if (v === undefined || v === '') delete next[k];
  st.updateEntity(RIG_ROW, { data: next });
}

/** the pose being made, written (`label`: the undo step it opens; null: within a step already open, a drag's) */
export function writePose(p: PoseData, label: string | null): void {
  const t = tidyPose(p), rest = !Object.keys(t.v).length && !Object.keys(t.t).length && !t.at.some((x) => x !== 0);
  put({ pose: rest ? '' : JSON.stringify(t) }, label);
}

/** the saved poses, written as one undo step */
export function writePoses(list: SavedPose[], label: string): void {
  put({ poses: list.length ? JSON.stringify(list.map((p) => ({ name: p.name, pose: tidyPose(p.pose) }))) : '' }, label);
}

/** the main character's painted weights (a patch a level, src/npc/heroRig.ts; '' as packed), one undo step */
export function writeWeights(w: { w0: string; w1?: string }, label: string): void {
  put({ w0: w.w0, w1: w.w0 ? w.w1 ?? '' : '' }, label);
}

/** the row's pose and saved poses now */
export const poseNowOf = (): PoseData => rowPose(data());
export const posesNowOf = (): SavedPose[] => rowPoses(data());
