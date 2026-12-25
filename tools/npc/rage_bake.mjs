// Road rage's clips (Kobina, 25 Oct 2026: "we'll need road rage animations: 1. drivers with humans (char and NPC)
// 2. human and humans"), from Mixamo's motion capture as the walks are (tools/npc/mixamo_bake.mjs: its bake, its
// settings: on Remy, FBX binary, without skin, 30 frames a second, no keyframe reduction; the files in
// tools/npc/mixamo/fbx, out of git, as Mixamo's terms ask).
//
// They are the game's alone: the game draws its people from live bones (src/game/draw.ts), so a clip of theirs is
// read only by the game worker, which adds it to its clips after the people's (wasm/accra-phys gesture.rs plays it,
// from the waist up over what the legs are doing, or whole). They stay out of the street's clip
// texture. What this writes is a source: tools/npc/clips.py packs it into clips.game.bin.
//
//   node tools/npc/rage_bake.mjs [--out=public/data/v1/npc/src] [--only=rageYell,shove] [--dry] [--stand-in]
//
// Writes rage.bin (half floats, a frame the rig's 18 bones x 12: each bone's 3 x 4 skinning matrix by rows, as
// the baked rows' rig columns) and rage.json { nb, fps, clips: [{ name, row, len, kind, whole, seated, stride, hold?,
// path?, src }] }. Each faces the way it faced at its start (mixamo_bake.mjs, kind 'once').
// --stand-in bakes every clip from a walk already here, to try the path before Mixamo's files are.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, loadRig } from './gait_bake.mjs';
import { FBX, bakeClip, boneScales } from './mixamo_bake.mjs';

// name: the game's; file: in tools/npc/mixamo/fbx (downloaded 25 Oct 2026 on Mixamo's Ch01, its rest read from the
// file, so any of its characters does); src: Mixamo's name; whole: the whole body (a shove, a jump back), else from
// the waist up; seated: a driver's, at the wheel; to: its last frame; pose: a still pose, held this many seconds. All
// one-offs: a gesture that goes on is played again.
export const RAGE = [
  { name: 'rageArms', file: 'rageArms', src: 'Angry Gesture' },
  { name: 'rageFist', file: 'rageFist', src: 'Shake Fist' },
  { name: 'rageYell', file: 'rageYell', src: 'Yelling' },
  { name: 'ragePoint', file: 'ragePoint', src: 'Angry Point' },
  // (Mixamo's take is 21 s of one argument: its first 10)
  { name: 'rageArgue', file: 'rageArgue', src: 'Standing Arguing', to: 300 },
  // (Mixamo has no one shoving: its pose "Pushing With Both Hands", a lunge, faded in and out, reads as one)
  { name: 'shove', file: 'shove', src: 'Male Action Pose (Pushing With Both Hands)', whole: true, pose: 0.8 },
  { name: 'shoved', file: 'shoved', src: 'Shove Reaction (Standing Reaction To Shove)', whole: true },
  { name: 'startle', file: 'startle', src: 'Dodging Back (Jumping Backwards Dodge)', whole: true },
  { name: 'seatRage', file: 'seatRage', src: 'Sitting Angry (Sitting Highly Aggravated)', seated: true },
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
  const standIn = 'stand-in' in a;
  const rig = loadRig();
  const scales = boneScales(rig);
  const parts = [], clips = [];
  let row = 0, failed = 0;
  for (const c of RAGE) {
    if (only && !only.has(c.name)) continue;
    const file = standIn ? 'walkStop' : c.file;
    if (!fs.existsSync(path.join(FBX, `${file}.fbx`))) { console.log(`${c.name}: no ${file}.fbx in tools/npc/mixamo/fbx (Mixamo's "${c.src}")`); failed++; continue; }
    const { data, out, fail } = bakeClip({ name: c.name, file, kind: 'once', src: c.src, ...(standIn ? {} : { from: c.from, to: c.to }) }, rig, scales);
    if (fail.length) { console.log(`${c.name}: ${fail.join('; ')}`); failed++; continue; }
    parts.push(data);
    // (stride: the metres it carries the body, which the game moves the person by over it, as a jump back; hold: a
    // still pose's seconds)
    // (path: where a whole one carries the body, at nine points through it, x its left, z ahead: the game moves the
    // person along it)
    const carry = c.whole && out.dist > 0.2 ? { path: out.path } : {};
    clips.push({ name: c.name, row, len: out.n, kind: 'once', whole: !!c.whole, seated: !!c.seated, stride: +out.dist.toFixed(3), ...(c.pose ? { hold: c.pose } : {}), ...carry, src: c.src });
    console.log(`${c.name.padEnd(10)} ${String(out.n).padStart(4)} frames  ${(out.n / 30).toFixed(2)} s  ${c.whole ? 'whole' : c.seated ? 'seated' : 'waist up'}  carries ${out.dist.toFixed(2)} m${c.pose ? `, a pose held ${c.pose} s` : ''}`);
    row += out.n;
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const buf = Buffer.alloc(total * 2);
  let o = 0;
  for (const p of parts) for (let i = 0; i < p.length; i++, o += 2) buf.writeUInt16LE(half(p[i]), o);
  if (a.dry) { console.log(`\ndry run: nothing written (${row} frames, ${(buf.length / 1024).toFixed(0)} kB)`); return; }
  if (failed) { console.log(`\n${failed} clip(s) missing or failed: nothing written`); process.exitCode = 1; return; }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'rage.bin'), buf);
  fs.writeFileSync(path.join(outDir, 'rage.json'), JSON.stringify({ nb: rig.nb, fps: 30, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, 'rage.bin'))} (${row} frames, ${(buf.length / 1024).toFixed(0)} kB) and rage.json`);
}

main();
