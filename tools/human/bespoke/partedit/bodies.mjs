// The part editor's bodies (Kobina, 29 Nov 2026: the garments' pieces "edited on the body, posable"): a line's
// reference body at rest (the frame its copy's pieces are in) and in each of the QA's poses, written for the editor
// (src/editor/human/partedit) to draw the body and carry the pieces with it.
//   node tools/human/bespoke/partedit/bodies.mjs [<out dir>]     (default .cache/partedit)
// Each sex (women 0, men 1) one file, partedit-body.<sex>.bin: a header (JSON, its length first as a u32), then the
// rest's points (f32 ×3), the triangles (u32 ×3), and each pose's points (f32 ×3) in the header's order.
import { mkdirSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../../../', import.meta.url).pathname;
process.chdir(ROOT);
const { referenceOf } = await import(`${ROOT}tools/human/bespoke/lib.mjs`);
const { POSES } = await import(`${ROOT}src/human/wardrobe/import/qa.ts`);
const out = process.argv[2] ?? `${ROOT}.cache/partedit`;
mkdirSync(out, { recursive: true });
for (const [sex, name] of [[0, 'women'], [1, 'men']]) {
  const { ctx } = referenceOf('adult', sex);
  const { js, H, W } = ctx;
  const rest = Float32Array.from(ctx.ref.pos), tri = Uint32Array.from(ctx.ref.tri);
  const poses = [['standing', []], ...POSES];
  const posed = [];
  for (const [, turns] of poses) {
    const m = js.wardrobe_street_pose(H, JSON.stringify(turns));
    H.pose(m, 2);
    posed.push(Float32Array.from(js.wardrobe_body_pose(H, m, 2)));
  }
  W.set(ctx.ref.pos);
  const head = Buffer.from(JSON.stringify({ sex: name, points: rest.length / 3, triangles: tri.length / 3, poses: poses.map(([p]) => p) }));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const pad = Buffer.alloc((4 - ((4 + head.length) % 4)) % 4, 32);
  const parts = [len, head, pad, Buffer.from(rest.buffer), Buffer.from(tri.buffer), ...posed.map((p) => Buffer.from(p.buffer))];
  writeFileSync(`${out}/partedit-body.${name}.bin`, Buffer.concat(parts));
  const d = posed[0].reduce((m, v, i) => Math.max(m, Math.abs(v - rest[i])), 0);
  console.log(name, rest.length / 3, 'points', tri.length / 3, 'triangles;', poses.length, 'poses; standing off the rest by', (d * 1000).toFixed(2), 'mm');
}
