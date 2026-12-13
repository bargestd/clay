// The placed shoes' auto fit at the age slider's stops (Kobina, 28 Nov 2026: "let's work on fitting them on the age
// stops we have on the age slider, starting with adults and teens"). For each stop (shoe.ts SHOE_STOPS: 14, 20, 30,
// 45, 65, 85) the body at that age (sex 0.5, wardrobe_bodies.rs's "stop" bodies) is baked in the crate, each shoe
// packed by import.mjs fitted to its left foot (shoe.ts autoFit: sized to the foot stood in it with room at the toes,
// the foot pitched to its insole, the hips lifted onto it, the toes squeezed to its toe box) and written to
// fits/<model>.json, a stop set by hand in the editor (auto false) kept unless --force; the pack's fits.json with it.
//
// Then each fit is looked at: the body posed as the editor poses it (the stance's street pose, the toes bent back,
// the corrected skin), the toes squeezed, the skin inside the shoes hidden as the editor hides it, drawn from the
// front, the left and the back at the adults' stop and the teens' (fit-30.png, fit-14.png), and every stop from the
// left (stops.png); the numbers in fit.json.
//
//   node tools/human/wardrobe/shoes/fit.mjs [model,model...] [--force] [--view=model@age]
//
// (--view: that fit drawn large from the left, the front, the back and above the toes, into fit-view.png in the
// current folder)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import * as L from '../lib.mjs';
import { js, wasm, human, RIG, read, tsModule } from '../runtime_node.mjs';
import { SHOES, FITS, sources } from './import.mjs';
import { triangleColours } from './look.mjs';

const S = await tsModule('src/human/wardrobe/shoes/shoe.ts');
const { heelToes } = await tsModule('src/human/wardrobe/runtime/heel.ts');
const { extraQuats } = await tsModule('src/human/rig/full.ts');
const { renderTopology } = await tsModule('src/human/contract.ts');
const DOCS = here('docs/adam/wardrobe/shoes');

const args = process.argv.slice(2), force = args.includes('--force'), only = args.find((a) => !a.startsWith('--'))?.split(',');
const view = args.find((a) => a.startsWith('--view='))?.slice(7).split('@');
const models = sources().map((s) => s.id).filter((id) => !only || only.includes(id));
const shoes = Object.fromEntries(models.map((id) => {
  const manifest = JSON.parse(readFileSync(`${SHOES}/${id}/shoe.json`, 'utf8')), b = readFileSync(`${SHOES}/${id}/mesh.bin`);
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return [id, { manifest, sides: S.readShoeMesh(buf, manifest) }];
}));

// ---- the body at a stop: baked, its street rig, its feet
const h = human(false), bodies = L.bodies(), labels = L.contract.labels;
const base = read('base.bin'), { src } = renderTopology(base.buffer.slice(base.byteOffset, base.byteOffset + base.byteLength));
const bones = RIG.bones.map((b) => b.name);
const FOOT = [[L.REGION['foot.L'], L.REGION['toes.L']], [L.REGION['foot.R'], L.REGION['toes.R']]];
function stop(age) {
  const r = JSON.parse(h.set_dna(`{"schemaVersion":1,"body":{"age":${age},"sex":0.5}}`));
  if (!r.ok) throw new Error(`age ${age}: ${JSON.stringify(r)}`);
  h.bake();
  const pos = bodies.find((b) => b.label === `stop ${age}y 0.5`).pos;
  const morphed = js.wardrobe_body_morphed(h, pos.length / 3);
  let d = 0;
  for (let i = 0; i < pos.length; i++) d = Math.max(d, Math.abs(morphed[i] - pos[i]));
  if (d > 1e-5) throw new Error(`age ${age}: the bake is ${d} m off wardrobe-bodies.bin`);
  // (the render's rest: the bind, read before the street is baked, which leaves the street's rest there instead)
  const nv = h.vertex_count(), rest = new Float32Array(wasm.memory.buffer, h.position_ptr(), 3 * nv).slice();
  const index = new Uint32Array(wasm.memory.buffer, h.index_ptr(), h.index_count()).slice();
  h.bake_street(); h.prepare_pose();
  const r48 = new Float32Array(wasm.memory.buffer, h.street_ptr(), 3 * 48).slice(), fromRest = Float32Array.from(h.street_from_rest());
  const joints = new Float32Array(wasm.memory.buffer, h.joints_ptr(), 3 * h.joint_count()).slice();
  // (each foot's vertices: the base's for the frame and the fit, the render's for the picture)
  const baseFeet = FOOT.map((rs) => { const o = []; for (let v = 0; v < pos.length / 3; v++) if (rs.includes(labels[v])) o.push(v); return Uint32Array.from(o); });
  const renderOf = (rs) => { const o = []; for (let v = 0; v < Math.min(nv, src.length); v++) if (rs.includes(labels[src[v]])) o.push(v); return Uint32Array.from(o); };
  const renderFeet = FOOT.map(renderOf);
  // (what a shoe presses and hides: the feet and the shins, a heel's counter or a high top's collar over the ankle)
  const renderLegs = FOOT.map((rs, k) => renderOf([...rs, L.REGION[k ? 'shin.R' : 'shin.L']]));
  // (the frames where the editor stands the body at rest: the street's rest pose, the feet carried there)
  const K0 = S.footMaps(S.stanceStreet(r48, fromRest, 0, 0), fromRest);
  const balls = ['L', 'R'].map((sd, k) => S.apply(K0[k], S.toeJoints(joints, RIG.bones, sd)));
  const frames = [S.footFrame(S.mapPoints(pos, baseFeet[0], K0[0]), false, balls[0]), S.footFrame(S.mapPoints(pos, baseFeet[1], K0[1]), true, balls[1])];
  const stance = (side) => (pitch) => S.stancer(frames[side], side === 1, K0[side], S.footMaps(S.stanceStreet(r48, fromRest, pitch, 0), fromRest)[side]);
  const footPts = (side) => { const vs = baseFeet[side], o = new Float32Array(3 * vs.length); vs.forEach((v, i) => o.set(pos.subarray(3 * v, 3 * v + 3), 3 * i)); return o; };
  return { age, pos, r48, fromRest, rest, index, nv, baseFeet, renderFeet, renderLegs, frames, K0, stance, footPts };
}

// ---- a fit on a body: posed as the editor poses it, the toes squeezed, the shoes placed, the skin inside them hidden
function dressed(b, shoe, fit) {
  const { manifest: m, sides } = shoe, Ls = m.measures.size[2];
  const st = S.stanceOf(fit, b.frames[0], m.model), pitch = st.pitch[0];
  const street = S.stanceStreet(b.r48, b.fromRest, pitch, st.lift);
  h.pose_extra(extraQuats(heelToes({}, st), bones));
  h.pose(street, 2);
  const posed = new Float32Array(wasm.memory.buffer, h.posed_position_ptr(), 3 * b.nv).slice();
  const K = S.footMaps(street, b.fromRest);
  const M = [S.placement(b.frames[0], fit, Ls, false), S.placement(b.frames[1], fit, Ls, true)];
  const moves = [0, 1].map((k) => S.squeezeMoves(S.mapPoints(b.rest, b.renderFeet[k], b.K0[k]), b.frames[k], fit, M[k], k === 1, b.K0[k]));
  // (the squeeze, made at rest, carried by the foot's turn)
  for (let k = 0; k < 2; k++) b.renderFeet[k].forEach((v, i) => {
    const d = moves[k].subarray(3 * i, 3 * i + 3), R = K[k];
    posed[3 * v] += R[0] * d[0] + R[4] * d[1] + R[8] * d[2]; posed[3 * v + 1] += R[1] * d[0] + R[5] * d[1] + R[9] * d[2]; posed[3 * v + 2] += R[2] * d[0] + R[6] * d[1] + R[10] * d[2];
  });
  // (the editor's stand-in for the pose against the pose: how far apart they put the feet)
  const stand = [0, 1].map((k) => S.stancer(b.frames[k], k === 1, b.K0[k], K[k]));
  let off = 0;
  for (let k = 0; k < 2; k++) b.renderFeet[k].forEach((v, i) => {
    const p = stand[k]([b.rest[3 * v] + moves[k][3 * i], b.rest[3 * v + 1] + moves[k][3 * i + 1], b.rest[3 * v + 2] + moves[k][3 * i + 2]]);
    const e = Math.hypot(p[0] - posed[3 * v], p[1] - posed[3 * v + 1], p[2] - posed[3 * v + 2]);
    if (process.env.STANDLOG && e > 0.01 && k === 0) console.log('v', b.age, L.contract.labels[src[v]], v, 'rest', Array.from(b.rest.subarray(3 * v, 3 * v + 3)).map((x) => x.toFixed(3)).join(','), 'stand-in', p.map((x) => x.toFixed(3)).join(','), 'posed', Array.from(posed.subarray(3 * v, 3 * v + 3)).map((x) => x.toFixed(3)).join(','));
    off = Math.max(off, e);
  });
  const scale = S.shoeScale(fit, b.frames[0], Ls) * Math.min(...fit.stretch);
  const mask = S.footHide(posed, b.index, b.index.length / 3, b.renderLegs, M, sides, m.measures, scale, !process.env.NOPRESS);
  const shoeMeshes = sides.map((sd, k) => {
    const pos = new Float32Array(sd.pos.length);
    for (let v = 0; v < sd.pos.length / 3; v++) pos.set(S.apply(M[k], sd.pos.subarray(3 * v, 3 * v + 3)), 3 * v);
    return { pos, tri: sd.index, color: triangleColours(`${SHOES}/${m.model}`, m, sd) };
  });
  const keep = [];
  let hidden = 0;
  for (let t = 0; t < b.index.length / 3; t++) { if ((mask[t >>> 5] >>> (t & 31)) & 1) { hidden++; continue; } keep.push(b.index[3 * t], b.index[3 * t + 1], b.index[3 * t + 2]); }
  // (the numbers: the heel and the ball over the insole, the toes' room)
  const inv = S.invert(M[0]), q = Array.from(b.renderFeet[0]).map((v) => S.apply(inv, posed.subarray(3 * v, 3 * v + 3)));
  const s = S.shoeScale(fit, b.frames[0], Ls);
  let under = 0, tip = -Infinity;
  for (const p of q) {
    tip = Math.max(tip, p[2]);
    const i = S.insoleAt(m.measures, p[2]);
    if (i !== null && p[2] > 0 && p[2] < Ls) under = Math.max(under, (i - p[1]) * s);
  }
  const room = m.measures.front === null ? null : (m.measures.front - tip) * s;
  return { body: { pos: posed, tri: Uint32Array.from(keep), color: L.SKIN }, shoes: shoeMeshes, hidden, standInMm: off * 1000, underMm: under * 1000, roomMm: room === null ? null : room * 1000, lift: st.lift, pitch: fit.foot.pitch };
}

// ---- fit every model at every stop
mkdirSync(FITS, { recursive: true });
const stops = S.SHOE_STOPS.map((a) => stop(a));
const report = {};
const fits = {};
for (const id of models) {
  const file = `${FITS}/${id}.json`, had = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  const out = { version: 1, model: id, stops: {} };
  for (const b of stops) {
    const kept = had?.stops?.[b.age];
    const log = process.env.FITLOG === `${id}@${b.age}` ? [] : undefined;
    out.stops[b.age] = kept && kept.auto === false && !force ? kept : S.autoFit(shoes[id].manifest.measures, b.frames[0], b.footPts(0), b.stance(0), { hide: shoes[id].sides[0].hide, box: shoes[id].sides[0].data.hide }, log);
    if (log) console.log(log.join('\n'));
  }
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  writeFileSync(`${SHOES}/${id}/fits.json`, `${JSON.stringify(out, null, 1)}\n`);
  fits[id] = out;
}

// ---- look at them
const rows = { 30: [], 14: [] }, stopRows = [];
for (const id of models) {
  const shoe = shoes[id], stopRow = [];
  report[id] = {};
  for (const b of stops) {
    const fit = fits[id].stops[b.age], d = dressed(b, shoe, fit);
    report[id][b.age] = { size: fit.size, pitch: fit.foot.pitch, liftMm: +(d.lift * 1000).toFixed(1), squeeze: fit.squeeze, at: fit.at, hidden: d.hidden, underMm: +d.underMm.toFixed(1), toeRoomMm: d.roomMm === null ? null : +d.roomMm.toFixed(1), standInMm: +d.standInMm.toFixed(1) };
    const meshes = [d.body, ...d.shoes], f = b.frames[0];
    const side = { cx: 0, cy: 0.1 + d.lift * 0.5, cz: f.origin[2] + 0.45 * f.length, h: 0.3 + d.lift };
    stopRow.push({ img: L.render(meshes, { w: 170, h: 150, yaw: -90, frame: side }), label: `${b.age} ${fit.foot.pitch}d ${(d.lift * 1000).toFixed(0)}mm` });
    if (b.age === 30 || b.age === 14) {
      const both = { cx: 0, cy: 0.1 + d.lift * 0.5, cz: 0, h: 0.32 + d.lift }, legs = { cx: 0, cy: 0.3, cz: f.origin[2] + 0.45 * f.length, h: 0.66 };
      rows[b.age].push([
        { img: L.render(meshes, { w: 210, h: 190, yaw: 0, frame: both }), label: id },
        { img: L.render(meshes, { w: 210, h: 190, yaw: -90, frame: side }), label: `${fit.foot.pitch}d up ${(d.lift * 1000).toFixed(0)}mm` },
        { img: L.render(meshes, { w: 210, h: 190, yaw: 180, frame: both }), label: `x${fit.size.toFixed(2)} sq${fit.squeeze}` },
        { img: L.render(meshes, { w: 150, h: 190, yaw: -60, frame: legs }), label: `room ${d.roomMm === null ? 'open' : `${d.roomMm.toFixed(0)} mm`}` },
      ]);
    }
  }
  stopRows.push(stopRow);
  console.log(`${id}: ${stops.map((b) => { const r = report[id][b.age]; return `${b.age} ${r.pitch}°/${r.liftMm}mm/x${r.size}/sq${r.squeeze}/room ${r.toeRoomMm ?? '-'}/under ${r.underMm}/stand-in ${r.standInMm}`; }).join(' | ')}`);
}
if (view) {
  const b = stops.find((x) => x.age === Number(view[1])), fit = fits[view[0]]?.stops[view[1]];
  if (!b || !fit) throw new Error(`--view: no ${view.join('@')}`);
  const d = dressed(b, shoes[view[0]], fit), f = b.frames[0];
  const meshes = process.env.VIEW === 'shoe' ? d.shoes : process.env.VIEW === 'body' ? [d.body] : [d.body, ...d.shoes];
  const near = { cx: f.origin[0] + 0.02, cy: 0.06 + d.lift * 0.6, cz: f.origin[2] + 0.5 * f.length, h: 0.14 + d.lift };
  L.png(`${process.cwd()}/fit-view.png`, L.sheet([[
    { img: L.render(meshes, { w: 420, h: 360, yaw: -90, frame: near }), label: `${view.join('@')} left` },
    { img: L.render(meshes, { w: 420, h: 360, yaw: 90, frame: near }), label: 'inner side' },
  ], [
    { img: L.render(meshes, { w: 420, h: 360, yaw: -30, pitch: 35, frame: near }), label: 'over the toes' },
    { img: L.render(meshes, { w: 420, h: 360, yaw: 160, pitch: 15, frame: near }), label: 'back' },
  ]], `${view.join('@')}: ${JSON.stringify(fit)}`));
}
mkdirSync(DOCS, { recursive: true });
if (!only) {
  L.png(`${DOCS}/fit-30.png`, L.sheet(rows[30], 'Placed shoes at 30 (sex 0.5), auto fit: pitch (d), lift, size, squeeze'));
  L.png(`${DOCS}/fit-14.png`, L.sheet(rows[14], 'Placed shoes at 14 (sex 0.5), auto fit: pitch (d), lift, size, squeeze'));
  L.png(`${DOCS}/stops.png`, L.sheet(stopRows, 'Each shoe at the stops 14 to 85, from the left: age, pitch (d), lift'));
  writeFileSync(`${DOCS}/fit.json`, `${JSON.stringify(report, null, 1)}\n`);
} else {
  L.png(`${process.cwd()}/fit-some.png`, L.sheet([...rows[30], ...rows[14]], `${only.join(', ')} on 30 and 14`));
}
