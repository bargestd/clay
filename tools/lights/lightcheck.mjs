// The lights playground's functions and hands checked (playground/lights.html on :5411): what an agent calls, a copy against its
// model, undo, saving and loading, and the mouse: pick, add, box, place, every handle dragged. node tools/lights/lightcheck.mjs
import { launchGpuBrowser } from '../lib.mjs';
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:5411/playground/lights.html?fresh=1&q=medium&person=0');
await p.waitForFunction(() => window.__lights, null, { timeout: 60000 });
await p.evaluate(() => __lights.ready);
let bad = 0;
const ok = (n, v, got) => { if (!v) bad++; console.log(`${v ? 'ok  ' : 'BAD '} ${n}${v ? '' : ` ${JSON.stringify(got)}`}`); };
const r = await p.evaluate(() => {
  const k = __lights.book, o = {}, n0 = k.lights.length;
  o.kinds = k.kinds().length;
  o.every = k.place(k.kinds().map((x, i) => ({ kind: x.kind, at_m: [-20 + i * 1.5, 14, x.up_m] })));
  o.n = k.lights.length - n0; k.undo(); o.back = k.lights.length === n0;
  o.bad = k.place([{ kind: 'warm_bulb', at_m: [0, 0, 2] }, { kind: 'porch_tube', at_m: [1, 0, 2], brightness: 4 }]); o.none = k.lights.length === n0;
  o.badKind = k.place([{ kind: 'sun', at_m: [0, 0, 2] }]).refused[0];
  o.clamp = k.set([{ id: 'light-1', lumens: 1e9 }]); k.undo();
  k.set([{ id: 'post-1/head', kelvin: 2200 }]);
  o.copy = [k.get('post-1/head').kelvin, k.get('post-3/head').kelvin, Object.keys(k.changesOf('post-1/head'))];
  k.set([{ id: 'post-3/head', lumens: 9000 }], { on: 'model' });
  o.model = [k.get('post-1/head').lumens, k.get('post-1/head').kelvin, k.get('post-2/head').kelvin];
  k.apply(['post-1/head']); o.applied = [k.get('post-3/head').kelvin, Object.keys(k.changesOf('post-1/head')).length];
  k.set([{ id: 'kiosk-1/tube', at_m: [-8, -6.5, 2.2], kelvin: 3000 }]); o.moved = k.get('kiosk-1/tube').at_m;
  k.revert(['kiosk-1/tube'], ['at_m']); o.reverted = [k.get('kiosk-1/tube').at_m, k.get('kiosk-1/tube').kelvin];
  const was = JSON.stringify(k.save()), all = JSON.stringify(k.list()); k.load(JSON.parse(was)); o.same = JSON.stringify(k.save()) === was && JSON.stringify(k.list()) === all; o.bytes = was.length;
  o.planes = ['light-1', 'light-2', 'light-3', 'kiosk-1/tube', 'post-1/head'].map((i) => k.plane(k.get(i)));
  o.lux = k.measure({ at_m: [21, -10, 0] });
  k.setRoad('front_road', 0.75); o.dead = k.entities.filter((e) => k.dead(`${e.id}/head`)).map((e) => e.id);
  return o;
});
ok('45 kinds, each placed at once and undone', r.kinds === 45 && r.n === 45 && r.back, r);
ok('one bad field: nothing placed, and told what the fields are', !r.bad.ok && r.none && /no such field/.test(r.bad.refused[0]), r.bad);
ok('an unknown kind is told the kinds', /porch_tube/.test(r.badKind), r.badKind);
ok('a number out of range is brought in and said', r.clamp.ok && r.clamp.adjusted.length === 1, r.clamp);
ok("a copy's change is its own", r.copy[0] === 2200 && r.copy[1] === 4000 && r.copy[2].join() === 'kelvin', r.copy);
ok("the model's change reaches every copy, a copy's own stays", r.model.join() === '9000,2200,4000', r.model);
ok("a copy's made the model's", r.applied.join() === '2200,0', r.applied);
ok('an entity light moved and put back, its colour kept', r.moved.join() === '-8,-6.5,2.2' && r.reverted.join() === '-8.4,-6.65,2.3,3000', [r.moved, r.reverted]);
ok(`saved and loaded the same (${r.bytes} bytes)`, r.same);
ok('stops: tube at its wall, lantern on its table none, flood at its wall, street lamp none', !!r.planes[0] && !!r.planes[2] && !!r.planes[3] && !r.planes[4], r.planes);
ok('dead street lamps', r.dead.join() === 'post-2', r.dead);
// ---- the hands
await p.evaluate(() => { __lights.view('Compound'); });
await p.waitForTimeout(400);
const badge = (id) => p.evaluate((i) => __lights.badges().find((x) => x.id === i), id), sel = () => p.evaluate(() => document.querySelectorAll('.li-row.on').length);
await p.getByText('All lights', { exact: true }).first().click();
const c1 = await badge('light-2'), c2 = await badge('pier-1/bulb');
await p.mouse.click(c1.x, c1.y); await p.waitForTimeout(100);
const one = await sel();
await p.keyboard.down('Meta'); await p.mouse.click(c2.x, c2.y); await p.waitForTimeout(100); const two = await sel();
await p.mouse.click(c2.x, c2.y); await p.waitForTimeout(100); const less = await sel();
await p.mouse.move(30, 30); await p.mouse.down(); await p.mouse.move(400, 300); await p.mouse.move(860, 700); await p.mouse.up(); await p.keyboard.up('Meta'); await p.waitForTimeout(100);
const box = await sel();
ok('a click picks, ⌘ adds and takes out, ⌘ drag boxes', one === 1 && two === 2 && less === 1 && box > 5, [one, two, less, box]);
const drag = async (view, id, set) => {
  await p.evaluate(([v, i, s]) => { __lights.view(v); if (s) __lights.book.set([{ id: i, ...s }]); __lights.pick([i]); }, [view, id, set]);
  await p.waitForTimeout(150);
  for (const h of await p.evaluate(() => __lights.handles())) {
    if (!(h.x > 5 && h.x < 860 && h.y > 5 && h.y < 750)) { console.log(`     ${id} ${h.id}: off the view, not tried`); continue; }
    const was = await p.evaluate((i) => JSON.stringify(__lights.book.get(i)), id);
    await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + 14, h.y - 12, { steps: 3 }); await p.mouse.move(h.x + 30, h.y - 26, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(40);
    const now = await p.evaluate((i) => JSON.stringify(__lights.book.get(i)), id), A = JSON.parse(was), B = JSON.parse(now);
    const ch = Object.keys(B).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]));
    const sane = ch.length > 0 && B.at_m.every((v, i) => Math.abs(v - A.at_m[i]) < 6);
    ok(`${id} ${h.id}: ${ch.map((k) => `${k} ${A[k]} → ${B[k]}`).join(', ')}`, sane, { A, B });
    await p.evaluate(() => __lights.book.undo()); await p.waitForTimeout(1050 / 10);
    ok(`   one undo puts it back`, (await p.evaluate((i) => JSON.stringify(__lights.book.get(i)), id)) === was);
  }
};
await drag('Porch', 'light-1');
await drag('Side wall', 'light-3');
await drag('Side wall', 'light-3', { type: 'spot', beam_gone_deg: 40, beam_full_deg: 20, reach_m: 8 });
await drag('Lantern', 'light-2');
const n = await p.evaluate(() => { __lights.view('Porch'); __lights.pick([]); return __lights.book.lights.length; });
await p.getByRole('button', { name: 'Place it' }).click(); await p.mouse.click(700, 330); await p.waitForTimeout(150);
const made = await p.evaluate(() => { const l = __lights.book.lights.at(-1); return { n: __lights.book.lights.length, l, plane: __lights.book.plane(l) }; });
ok('placed on the wall by a click, its bulb and holder standing off it, its light stopped there', made.n === n + 1 && Math.abs(made.l.at_m[1] - 2.86) < 0.01 && !!made.plane, made);
ok('no errors on the page', !errs.length, errs);
console.log(bad ? `${bad} BAD` : 'all ok');
await b.close();
