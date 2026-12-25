// The body's own moves in the game (Kobina, 25 Oct 2026: "when they're knocked by a car they fall like a tree and get
// up like a tree", "jumping doesn't work; no crawling either which will be useful when climbing steep hills", "when I'm
// climbing a steep hill humans use their hands as aid"): getting up from the back and the front, a jump from standing
// and from a run, in the air, a landing, crawling on hands and knees and scrambling on all fours. From Mixamo's motion
// capture as the walks and the road rage are (tools/npc/mixamo_bake.mjs: its bake; on Mixamo's Ch01, FBX binary,
// without skin, 30 frames a second, no keyframe reduction; the files in tools/npc/mixamo/fbx, out of git, as Mixamo's
// terms ask).
//
// Like the road-rage pack (tools/npc/rage_bake.mjs) they are the game's alone, read by the game worker only, which adds
// them to its clips after the people's and the road rage's (wasm/accra-phys character.rs plays them): they stay out of
// the street's clip texture. What this writes is a source: tools/npc/clips.py packs it into clips.game.bin.
//
//   node tools/npc/moves_bake.mjs [--out=public/data/v1/npc/src] [--only=jump,crawl] [--dry]
//
// Writes moves.bin (half floats, a frame the rig's 18 bones x 12, as rage.bin) and moves.json { nb, fps, clips: [{ name,
// row, len, kind, whole, stride, path?, air?, marks?, src }] }: a one-off faces the way it faced at its start and records
// where it carries the body (path, nine points); a fixed one carries it in its frames; a loop's stride is the metres a
// cycle carries it.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, loadRig } from './gait_bake.mjs';
import { FBX, bakeClip, boneScales } from './mixamo_bake.mjs';

// name: the game's (src/workers/game.worker.ts MOVES finds them by it); file: in tools/npc/mixamo/fbx (downloaded 25
// Oct 2026); src: Mixamo's name and description, and its settings where not its defaults; kind: once or loop; from, to:
// the frames kept; air: a jump's frames where the feet leave the ground and come back to it.
export const MOVES = [
  // (Mixamo's get-ups lie still for 1.3 to 2 s first, which the ragdoll has just done, and stand a while after)
  { name: 'getUpBack', file: 'getUpBack', kind: 'once', from: 62, to: 182, src: 'Getting Up (Getting Up From Back), Injury Level 0' },
  { name: 'getUpFront', file: 'getUpFront', kind: 'once', from: 38, to: 178, src: 'Getting Up (Getting Up From Stomach)' },
  // (air: the frames the feet leave the ground and land again, of those kept)
  { name: 'jump', file: 'jump', kind: 'once', to: 66, air: [17, 36], src: 'Standing Jump (Jumping And Landing In Place)' },
  { name: 'runJump', file: 'runJump', kind: 'once', air: [21, 32], src: 'Standing Jump Running (Jumping While Running)' },
  { name: 'falling', file: 'falling', kind: 'loop', src: 'Falling Idle (Mid-Air Falling Idle)' },
  { name: 'landing', file: 'landing', kind: 'once', from: 9, src: 'Falling To Landing (Landing From Falling Idle)' },
  { name: 'crawl', file: 'crawl', kind: 'loop', src: 'Crawling (Crawling Forward On Hands And Knees), Emotion 50, Body Style 50' },
  { name: 'scramble', file: 'scramble', kind: 'loop', src: 'Running Crawl (Running On All Fours)' },
  // (getting into the driver's seat and out of it, the door and all, on the left as the game's cars have it: their
  // travel kept, which the game places by the car's seat (wasm/accra-phys board.rs); marks, the frames: the door opens
  // from (its latch) and to, the body goes from the ground into the seat (out: from the seat onto the ground) from and
  // to, the door shuts from and to (its slam). Read off contact sheets of the bake: in, the left hand at the handle by
  // 30 and the door pulled wide by 50, the right foot into the car at 60 and seated at 92, the left hand out to the
  // door from 104, pulled in 114 to 126; out, the left hand on the door at 18 and pushed out to 44, the left foot on the
  // ground at 54 and standing at 80, turned back to the car and the door pushed to from 114 to 132)
  { name: 'carIn', file: 'carEnter', kind: 'fixed', marks: [30, 50, 60, 92, 112, 128], src: 'Entering Car (Entering Into The Driverside Of A Car)' },
  { name: 'carOut', file: 'carExit', kind: 'fixed', marks: [18, 44, 46, 80, 114, 132], src: 'Exiting Car (Exiting Out Of The Driverside Of A Car)' },
  // (up a truck's steps to its door, facing it, a hand on either side of the door's frame: a ladder climbed a rung at a
  // time, the right foot first (a rung up by 9), the left past it (two up by 30), the right again from 39; its travel
  // kept, its hips 0.5 m higher at its end, which board.rs carries on with when it loops. Downloaded 30 Oct 2026)
  { name: 'ladderUp', file: 'ladderStep', kind: 'fixed', src: 'Climbing (Ladder Climb One Step At A Time), trimmed as Mixamo has it (48 frames)' },
];

/** float to IEEE half (round to nearest even; the clips' numbers are well inside half's range) */
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function half(v) {
  f32[0] = v;
  const x = u32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? s : s | ((m | 0x800000) >> (1 - e + 13));
  if (e >= 31) return s | 0x7c00;
  let h = s | (e << 10) | (m >> 13);
  const r = m & 0x1fff;
  if (r > 0x1000 || (r === 0x1000 && (h & 1))) h++;
  return h;
}

function main() {
  const a = args();
  const outDir = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src');
  const only = a.only ? new Set(a.only.split(',')) : null;
  const rig = loadRig();
  const scales = boneScales(rig);
  const parts = [], clips = [];
  let row = 0, failed = 0;
  for (const c of MOVES) {
    if (only && !only.has(c.name)) continue;
    if (!fs.existsSync(path.join(FBX, `${c.file}.fbx`))) { console.log(`${c.name}: no ${c.file}.fbx in tools/npc/mixamo/fbx (Mixamo's "${c.src}")`); failed++; continue; }
    const { data, out, fail } = bakeClip({ name: c.name, file: c.file, kind: c.kind, src: c.src, cycles: c.cycles, from: c.from, to: c.to }, rig, scales);
    if (fail.length) { console.log(`${c.name}: ${fail.join('; ')}`); failed++; continue; }
    parts.push(data);
    const once = c.kind === 'once', fixed = c.kind === 'fixed';
    clips.push({ name: c.name, row, len: out.n, kind: c.kind, whole: true, stride: +(once || fixed ? out.dist : out.stride).toFixed(3), ...(once ? { path: out.path } : {}),
      ...(c.air ? { air: c.air } : {}), ...(c.marks ? { marks: c.marks } : {}), src: c.src });
    console.log(`${c.name.padEnd(13)} ${String(out.n).padStart(4)} frames  ${(out.n / 30).toFixed(2)} s  ${c.kind}  ${once || fixed ? `carries ${out.dist.toFixed(2)} m` : `${out.stride.toFixed(2)} m a cycle, ${out.speed.toFixed(2)} m/s`}`);
    row += out.n;
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const buf = Buffer.alloc(total * 2);
  let o = 0;
  for (const p of parts) for (let i = 0; i < p.length; i++, o += 2) buf.writeUInt16LE(half(p[i]), o);
  if (a.dry) { console.log(`\ndry run: nothing written (${row} frames, ${(buf.length / 1024).toFixed(0)} kB)`); return; }
  if (failed) { console.log(`\n${failed} clip(s) missing or failed: nothing written`); process.exitCode = 1; return; }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'moves.bin'), buf);
  fs.writeFileSync(path.join(outDir, 'moves.json'), JSON.stringify({ nb: rig.nb, fps: 30, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, 'moves.bin'))} (${row} frames, ${(buf.length / 1024).toFixed(0)} kB) and moves.json`);
}

main();
