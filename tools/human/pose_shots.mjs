// node tools/human/pose_shots.mjs [--base=<url>] [--sets=rom,ik,retarget] [--ages=1,4,...]
// Phase 9's acceptance (PLAN.md: "ROM shots at ages 1-80"), in the Adam window's own page, on the stage's own
// posed body (the worker's skin, the full rig, the posed base layer under 18):
// - rom: each joint at its age's limits (src/human/rig/limits.ts), ages 1, 4, 10, 18, 30, 50 and 80, six poses an
//   age: the shoulders' flexion; the shoulders' and hips' abduction; the hip's and knee's flexion with the other hip's
//   extension and the ankles; the trunk's and neck's flexion with the elbows'; their extension with the shoulders';
//   their rotation with the forearms' and wrists';
// - ik: the solvers (src/human/rig/ik.ts) on a man of 30 and a girl of 6: both hands on a held box, a foot on a step
//   and the other on a slope (the sole on its normal), the head and eyes on the camera, and a reach past the arm's
//   limits (the hand stops where they hold it);
// - retarget: the adult's walk on a man of 30, a child of 4 (walk, run) and a woman of 80 (the old walk), four times a
//   cycle from the side, by the legs with the feet locked, the slide numbers in the labels.
// Out: single shots in docs/adam/phase-9/shots/ (not kept in git), a contact sheet a set
// (docs/adam/phase-9/<set>.png), and shots.json (each age's limits, the IK's reach and timings, the slides).
// Exits non-zero on a page error.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4299, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4299/';
}
const out = here('docs/adam/phase-9/shots');
mkdirSync(out, { recursive: true });

// [age, sex, melanin, face preset]
const AGES = [[1, 0.5, 0.85, 0], [4, 0.3, 0.6, 1], [10, 0.8, 0.9, 2], [18, 0, 0.45, 3], [30, 1, 0.75, 4], [50, 0.2, 0.3, 5], [80, 0.9, 0.95, 6]]
  .filter(([a]) => !opt('ages') || opt('ages').split(',').map(Number).includes(a));
const SIDE = -Math.PI / 2;
// each pose: [bone, axis, which]; `which` lo or hi (the range's ends), out (a limb's away from the body: the left's
// high end, the right's low: their ranges are mirrored)
const ROM = [
  { id: 'reach', label: 'shoulder flexion', yaw: 0.85, near: 1.35, lift: 0.13, set: [['upperArmL', 'x', 'lo'], ['upperArmR', 'x', 'lo']] },
  { id: 'abduct', label: 'shoulder; hip abduction', yaw: 0, near: 1.35, lift: 0.13, set: [['upperArmL', 'z', 'out'], ['upperArmR', 'z', 'out'], ['thighL', 'z', 'out'], ['thighR', 'z', 'out']] },
  { id: 'legs', label: 'hip; knee flexion; extension', yaw: SIDE, set: [['thighL', 'x', 'lo'], ['shinL', 'x', 'hi'], ['footL', 'x', 'lo'], ['thighR', 'x', 'hi'], ['footR', 'x', 'hi']] },
  { id: 'fold', label: 'trunk; neck flexion; elbows', yaw: SIDE, set: [['spine', 'x', 'hi'], ['chest', 'x', 'hi'], ['neck', 'x', 'hi'], ['head', 'x', 'hi'], ['forearmL', 'x', 'lo'], ['forearmR', 'x', 'lo']] },
  { id: 'arch', label: 'trunk; neck extension; shoulders', yaw: SIDE, set: [['spine', 'x', 'lo'], ['chest', 'x', 'lo'], ['neck', 'x', 'lo'], ['head', 'x', 'lo'], ['upperArmL', 'x', 'hi'], ['upperArmR', 'x', 'hi']] },
  { id: 'turn', label: 'trunk; neck turn; wrists', yaw: 0.35, set: [['spine', 'y', 'hi'], ['chest', 'y', 'hi'], ['neck', 'y', 'hi'], ['head', 'y', 'hi'], ['forearmL', 'x', 'lo'], ['forearmR', 'x', 'lo'], ['handL', 'z', 'hi'], ['handR', 'z', 'out']] },
];

const only = opt('sets', 'rom,ik,retarget').split(',');
const browser = await launchGpuBrowser({ uncapped: false });
const report = { rom: {}, ik: [], retarget: [], errors: [] };
const sheets = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => report.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`${m.type()}: ${m.text()}`); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  await page.waitForFunction(() => window.__human.editor.stage.skinJson != null, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.chm-view > :not(canvas) { visibility: hidden !important; }' });
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  const presets = await page.evaluate(() => window.__human.useHuman.getState().manifest.presets.map((p) => p.id));

  /** a body of `age` in a mode, its skeleton and limits in, its rest posed */
  const body = async ([age, sex, melanin, preset], mode) => {
    const dna = {
      ...dna0, body: { ...dna0.body, age, sex }, skin: { ...dna0.skin, melanin },
      face: presets.length ? { ...dna0.face, presetBlend: [{ presetId: presets[preset % presets.length], weight: 1 }], regionBlends: {} } : dna0.face,
      hair: { slot: '' }, facialHair: { slot: '' }, eyebrows: { slot: '' }, eyelashes: { slot: '' }, bodyHair: {},
    };
    await page.evaluate(({ dna, mode }) => {
      const H = window.__human;
      H.usePose.setState({ skeleton: false, limitsOn: true, look: 'off', pose: { v: {}, t: {}, at: [0, 0, 0] }, extras: {}, face: {}, playing: false });
      H.useHuman.setState({ mode });
      H.editor.preview(dna);
    }, { dna, mode });
    await page.waitForFunction(() => { const st = window.__human.useHuman.getState(); return st.baked === st.dna; }, null, { timeout: 30000 });
    await page.waitForFunction((text) => { const pe = window.__human.editor.poser; return pe?.rigFor === text && pe.rest && !window.__human.usePose.getState().busy && pe.applied > 0; }, JSON.stringify(dna), { timeout: 30000 });
    await settle();
  };
  /** nothing in flight, and no pose landed, for 400 ms (a request the new body's skeleton started may land late) */
  const settle = async () => {
    for (;;) {
      const n = await page.evaluate(() => window.__human.editor.poser.applied);
      await page.waitForTimeout(400);
      const again = await page.evaluate(() => ({ n: window.__human.editor.poser.applied, busy: window.__human.usePose.getState().busy }));
      if (again.n === n && !again.busy) return;
    }
  };
  /** a change to the pose store, then its pose landed on the stage */
  const pose = async (patch) => {
    const was = await page.evaluate((patch) => {
      const H = window.__human, pe = H.editor.poser, n = pe.applied;
      H.usePose.setState(patch);
      return n;
    }, patch);
    await page.waitForFunction((n) => window.__human.editor.poser.applied > n && !window.__human.usePose.getState().busy, was, { timeout: 30000 });
    await settle();
  };
  /** props drawn on the stage for a shot (a held box, a step, a slope): boxes, each [centre, size, turn about Z] */
  const props = async (list) => {
    await page.evaluate(async (list) => {
      const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /deps\/three\.js/.test(n));
      const THREE = await import(url), st = window.__human.editor.stage;
      for (const m of window.__props ?? []) { st.scene.remove(m); m.geometry.dispose(); }
      window.__props = list.map(({ at, size, turn = 0, color = 0x8c8275 }) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
        m.position.set(...at);
        m.rotation.z = turn;
        m.castShadow = m.receiveShadow = true;
        st.scene.add(m);
        return m;
      });
      st.invalidate();
    }, list);
  };
  const shoot = async (id, view) => {
    await page.evaluate((v) => {
      const st = window.__human.editor.stage;
      st.lighting = 'studio';
      st.view.yaw = 0;
      st.frame('body', true);
      st.lens = 50;
      st.view.dist *= v.near ?? 1.12;
      st.view.target.y += (v.lift ?? 0) * st.bounds.height;
      st.view.yaw = v.yaw ?? 0;
      st.view.pitch = v.pitch ?? st.view.pitch;
      st.from = st.to = null;
      st.invalidate();
    }, view);
    await page.waitForTimeout(view.wait ?? 500);
    const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const side = Math.min(box.width, box.height - 40);
    await page.screenshot({ path: `${out}/${id}.png`, clip: { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side } });
  };
  const sheet = (name, shots, cols) => {
    const file = here(`docs/adam/phase-9/${name}.png`);
    const py = spawnSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), file, ...shots.map((s) => `${out}/${s.id}.png`),
      `--labels=${shots.map((s) => s.label.replace(/,/g, ';')).join(',')}`, `--cols=${cols}`, '--thumb=280'], { stdio: 'inherit' });
    if (py.status === 0) { sheets.push(file); console.log(`${name}: ${file}`); }
  };

  if (only.includes('rom')) {
    const shots = [];
    for (const a of AGES) {
      await body(a, 'pose');
      const limits = await page.evaluate(() => window.__human.editor.poser.limitsNow());
      report.rom[a[0]] = { sex: a[1], limits, poses: {} };
      for (const p of ROM) {
        const t = {};
        for (const [bone, axis, which] of p.set) {
          const r = limits[bone][axis], k = which === 'lo' ? 0 : which === 'hi' ? 1 : bone.endsWith('R') ? 0 : 1;
          (t[bone] ??= [0, 0, 0])[{ x: 0, y: 1, z: 2 }[axis]] = r[k];
        }
        await pose({ pose: { v: {}, t, at: [0, 0, 0] } });
        const ms = await page.evaluate(() => window.__human.usePose.getState().ms);
        const id = `rom-${a[0]}-${p.id}`;
        await shoot(id, { yaw: p.yaw, near: p.near, lift: p.lift });
        report.rom[a[0]].poses[p.id] = { t, ms };
        shots.push({ id, label: `${a[0]} y: ${p.label}` });
        console.log(`  ${id}: ${Object.entries(t).map(([b, v]) => `${b} ${v.map((x) => Math.round(x)).join('/')}`).join(', ')}`);
      }
    }
    sheet('rom', shots, ROM.length);
  }

  if (only.includes('ik')) {
    const shots = [];
    for (const a of [[30, 1, 0.75, 4], [6, 0.1, 0.85, 7]]) {
      await body(a, 'pose');
      // goals from the body's own joints (its street rest): the shoulders, the hips, the ankles, the arm's and leg's lengths
      const J = await page.evaluate(() => {
        const r = window.__human.editor.poser.rest, j = (b) => [r[3 * b], r[3 * b + 1], r[3 * b + 2]];
        const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        return { shL: j(5), shR: j(8), hipL: j(11), hipR: j(14), ankL: j(13), ankR: j(16), arm: d(j(5), j(6)) + d(j(6), j(7)), leg: d(j(11), j(12)) + d(j(12), j(13)) };
      });
      const on = async (limbs) => {
        await page.evaluate((limbs) => { const pe = window.__human.editor.poser; for (const l of limbs) pe.setIK(l, true); }, limbs);
      };
      const goals = async (ik, extra = {}) => {
        await pose({ pose: await page.evaluate(({ ik, extra }) => {
          const p = window.__human.usePose.getState().pose, out = { ...p, ...extra, ik: { ...p.ik } };
          for (const [l, g] of Object.entries(ik)) out.ik[l] = { ...out.ik[l], ...g };
          return out;
        }, { ik, extra }) });
      };
      const reach = async () => page.evaluate(() => {
        const pe = window.__human.editor.poser, s = window.__human.usePose.getState();
        const t0 = performance.now(); pe.solved(); const ms = performance.now() - t0;
        return { ms, worker: s.ms.worker };
      });
      const tag = `${a[0]} y`, A = J.arm, L = J.leg;
      // both hands on a held box: in front of the chest, a box's width apart
      await body(a, 'pose');
      await on(['handL', 'handR']);
      const boxY = J.shL[1] - 0.35 * A, boxZ = 0.62 * A, half = 0.7 * Math.abs(J.shL[0]) + 0.06 * A, H = J.shL[1] / 0.82;
      await goals({ handL: { at: [half, boxY, boxZ] }, handR: { at: [-half, boxY, boxZ] } });
      // (the box between the palms, ahead of the wrists: the wrists' limits turn the hands with the forearms)
      await props([{ at: [0, boxY + 0.01 * H, boxZ + 0.05 * H], size: [2 * half - 0.04 * H, 0.12 * H, 0.15 * H], color: 0xb08d5c }]);
      await shoot(`ik-${a[0]}-box`, { yaw: 0.7 });
      await props([]);
      report.ik.push({ id: `ik-${a[0]}-box`, ...(await reach()) });
      shots.push({ id: `ik-${a[0]}-box`, label: `${tag}: hands on a held box` });
      // a foot on a step, the other on a slope (15° across), the hips lowered
      await body(a, 'pose');
      await on(['footL', 'footR']);
      const tilt = (15 * Math.PI) / 180;
      const stepAt = [J.ankL[0], J.ankL[1] + 0.22 * L, J.ankL[2] + 0.22 * L], slopeAt = [J.ankR[0] - 0.03 * L, J.ankR[1] + 0.02 * L, J.ankR[2] - 0.05 * L];
      const n = [-Math.sin(tilt), Math.cos(tilt), 0], h = J.ankR[1];
      await goals({ footL: { at: stepAt, ground: [0, 1, 0] }, footR: { at: slopeAt, ground: n } }, { at: [0, -0.06 * L, 0] });
      // (the step's top under the left sole; the slope through the ground point under the right ankle)
      const g = [slopeAt[0] - n[0] * (h + 0.01), slopeAt[1] - n[1] * (h + 0.01), slopeAt[2] - n[2] * (h + 0.01)];
      await props([
        { at: [stepAt[0] + 0.02 * L, (stepAt[1] - J.ankL[1]) / 2, stepAt[2] + 0.06 * L], size: [0.3 * L, stepAt[1] - J.ankL[1], 0.5 * L] },
        { at: g, size: [0.32 * L, 0.02, 0.55 * L], turn: tilt },
      ]);
      await shoot(`ik-${a[0]}-step`, { yaw: -0.6, near: 1.3, lift: -0.08, pitch: 0.2 });
      await props([]);
      report.ik.push({ id: `ik-${a[0]}-step`, ...(await reach()) });
      shots.push({ id: `ik-${a[0]}-step`, label: `${tag}: a step and a 15° slope` });
      // the head and the eyes on the camera, 55° aside and above
      await body(a, 'pose');
      await page.evaluate(() => window.__human.usePose.setState({ look: 'camera' }));
      await shoot(`ik-${a[0]}-look`, { yaw: 0.95, pitch: -0.25, wait: 2500 });
      shots.push({ id: `ik-${a[0]}-look`, label: `${tag}: looking at the camera` });
      // a reach past the arm (overhead and across): the limits hold the shoulder
      await body(a, 'pose');
      await on(['handR']);
      const want = [J.shL[0] * 0.4, J.shR[1] + 0.98 * A, 0.3 * A];
      await goals({ handR: { at: want } });
      const miss = await page.evaluate((want) => {
        const pe = window.__human.editor.poser, j = pe.joints[10];
        return Math.hypot(j[0] - want[0], j[1] - want[1], j[2] - want[2]);
      }, want);
      await shoot(`ik-${a[0]}-limit`, { yaw: -0.5 });
      report.ik.push({ id: `ik-${a[0]}-limit`, missMm: miss * 1000, ...(await reach()) });
      shots.push({ id: `ik-${a[0]}-limit`, label: `${tag}: past reach; ${Math.round(miss * 1000)} mm short` });
      console.log(`  ik ${tag}: ${report.ik.slice(-3).map((x) => `${x.id} ${x.ms.toFixed(2)} ms`).join(', ')}`);
    }
    sheet('ik', shots, 4);
  }

  if (only.includes('retarget')) {
    const shots = [];
    for (const [a, clip] of [[[30, 1, 0.75, 4], 'walk'], [[4, 0.4, 0.8, 1], 'walk'], [[4, 0.4, 0.8, 1], 'run'], [[80, 0.1, 0.9, 6], 'walkOld']]) {
      await body(a, 'anim');
      await page.waitForFunction(() => window.__human.usePose.getState().clips.length > 0, null, { timeout: 30000 });
      await page.evaluate((clip) => window.__human.usePose.setState({ clip, retarget: true, footLock: true, limitsOn: true, t: 0, look: 'off' }), clip);
      await page.waitForFunction((clip) => window.__human.usePose.getState().slide?.clip === clip || window.__human.usePose.getState().clip === clip, clip);
      await page.waitForTimeout(400);
      const info = await page.evaluate((clip) => {
        const s = window.__human.usePose.getState(), c = s.clips.find((x) => x.name === clip);
        return { len: c.len / 30, slide: s.slide };
      }, clip);
      for (let k = 0; k < 4; k++) {
        await pose({ t: (info.len * k) / 4 + 0.001 });
        const id = `retarget-${a[0]}-${clip}-${k}`;
        await shoot(id, { yaw: SIDE, near: 1.15 });
        const sl = info.slide;
        shots.push({ id, label: k === 0 && sl ? `${a[0]} y ${clip}: legs ${sl.ratio.toFixed(2)}x; ${sl.speed.toFixed(2)} m/s` : k === 1 && sl ? `slide: ${sl.unscaled.toFixed(1)} -> ${sl.free.toFixed(1)} -> ${sl.locked.toFixed(1)} mm` : `${a[0]} y ${clip} ${k}/4` });
      }
      report.retarget.push({ age: a[0], clip, ...info });
      console.log(`  ${a[0]} y ${clip}: ${JSON.stringify(info.slide)}`);
    }
    sheet('retarget', shots, 4);
  }
  writeFileSync(`${out}/shots.json`, `${JSON.stringify(report, null, 2)}\n`);
  if (report.errors.length) { console.error(report.errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
