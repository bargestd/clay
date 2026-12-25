// The moves kit (tools/npc/mocap/bake.mjs; clips.kit.json, clips.kit.bin): crouching, squatting, old people's walks, jumps, vaults and
// climbs, as the physics is told of them (wasm/accra-phys character/traverse.rs set_kit). Read only where a page asks for it
// (GameRequest init `mocap`: the game's Quality.gameMoves, the playground's moves and hands pages).

/** the kit's clips in traverse.rs's order (its constants), as clips.kit.json has them, and what each is called on the page */
export const KIT: [name: string, title: string][] = [
  ['crouchIdle', 'Crouched, still'], ['crouchWalk', 'Crouched, walking'], ['crouchBack', 'Crouched, backwards'],
  ['squatIn', 'Squat, going down'], ['squatIdle', 'Squatting (man)'], ['squatIdleF', 'Squatting (woman)'], ['squatOut', 'Squat, getting up'],
  ['oldWalk', 'Old, slow walk'], ['oldShuffle', 'Old, shuffle'], ['oldIdle', 'Old, standing'], ['caneWalk', 'Stick, walking'], ['caneIdle', 'Stick, standing'],
  ['jumpFwd', 'Jump forward, standing'], ['jumpRun', 'Jump forward, running'], ['jumpDown', 'Jump down off a ledge'], ['diveRoll', 'Dive and roll'],
  ['vaultLowWalk', 'Vault 43 cm, walking'], ['vaultLowStand', 'Vault 43 cm, from standing'], ['vaultLowRun', 'Vault 43 cm, running'],
  ['vaultMidWalk', 'Vault 62 cm, walking'], ['vaultMidStand', 'Vault 62 cm, from standing'], ['vaultMidRun', 'Vault 62 cm, running'],
  ['vaultHighWalk', 'Vault 81 cm, walking'], ['vaultHighStand', 'Vault 81 cm, from standing'], ['vaultHighRun', 'Vault 81 cm, running'],
  ['vaultKong', 'Vault 81 cm, both hands'], ['vaultDive', 'Vault 81 cm, dived over'], ['vaultWideWalk', 'Vault 98 cm, walking'], ['vaultWideRun', 'Vault 98 cm, running'],
  ['climbOn', 'Up onto a ledge'], ['wallUp', 'Up a wall'], ['ladderClimb', 'Up a ladder'],
  ['flipBack', 'Back flip'], ['flipFront', 'Front flip'], ['flipSide', 'Side flip'],
];

/** floats a clip in set_kit (traverse.rs ACT_REC) */
const REC = 22;

/** what of clips.kit.json the kit is made from (past what every pack has: game.worker.ts RageMeta) */
export interface KitClip {
  name: string; len: number; stride: number; kind?: 'loop' | 'act' | 'leap';
  root?: number[]; ob?: { h: number; z0: number; z1: number }; lv?: number[]; foot?: number[]; end?: number;
  hands?: { L: number[] | null; R: number[] | null }; air?: number[]; drop?: number;
}

/** the kit's records and root tracks: `clips` the pack's, `index` each clip's place among the game's */
export function kitTable(clips: KitClip[], index: ReadonlyMap<string, number>): { recs: Float32Array; roots: Float32Array } {
  const recs = new Float32Array(KIT.length * REC).fill(-1), roots: number[] = [];
  KIT.forEach(([name], k) => {
    const c = clips.find((x) => x.name === name), at = index.get(name);
    if (!c || at === undefined) return;
    const hands = [...(c.hands?.L ?? [-1, -1]), ...(c.hands?.R ?? [-1, -1])];
    recs.set([at, c.len, c.kind === 'leap' ? 2 : c.kind === 'act' ? 1 : 0, c.ob?.h ?? 0, c.ob?.z0 ?? 0, c.ob?.z1 ?? 0, ...(c.lv ?? [0, 0, 0, 0]), ...hands, ...(c.air ?? [0, 0]),
      c.drop ?? 0, c.end ? 1 : 0, ...(c.foot ?? [0, 0]), c.stride, c.root ? roots.length : -1], k * REC);
    if (c.root) roots.push(...c.root);
  });
  return { recs, roots: new Float32Array(roots) };
}
