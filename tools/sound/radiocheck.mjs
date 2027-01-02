// The car radio (src/sound/radio) tried on its own page (playground/radio.html) in a muted browser, with stations of test tones and song files it makes itself: nothing with no
// songs; the stations on the clock across a turn of the dial; how it sounds from each place; the horn, a pause, a dead battery, a wreck; one stream, two in a lap; which
// vehicles have one; a radio passing; the player's own songs added, kept over a reload, refused with a reason, removed. The dev server runs; ffmpeg makes the songs.
//   node tools/sound/radiocheck.mjs [--base=http://127.0.0.1:5391]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5391', dir = mkdtempSync(join(tmpdir(), 'radio-'));
const make = (name, hz, s, ...more) => { execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=f=${hz}:d=${s}`, ...more, join(dir, name)]); return join(dir, name); };
const tags = ['-metadata', 'title=Blue water', '-metadata', 'artist=The Test Band'];
const songs = [
  make('a.mp3', 440, 20, '-b:a', '96k', ...tags), make('b.flac', 550, 12, ...tags), make('c.opus', 660, 9, '-c:a', 'libopus', ...tags),
  make('Somebody - Low tide.wav', 330, 6), make('e.ogg', 880, 7, '-c:a', 'libopus', ...tags), make('f.m4a', 770, 8, ...tags), make('g.aac', 500, 5),
];
const broken = join(dir, 'broken.mp3'), empty = join(dir, 'empty.ogg'), text = join(dir, 'notes.mp3');
writeFileSync(broken, Buffer.from(Array.from({ length: 30000 }, (_, i) => (i * 7919) % 251))); writeFileSync(empty, ''); writeFileSync(text, 'not a song');

// (muted at the browser: the graph runs, nothing is heard)
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
const say = (ok, what, v = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', what, v); };
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }), page = await ctx.newPage(), asked = [];
  await page.routeWebSocket(/.*/, () => {});
  page.on('pageerror', (e) => say(false, 'page error', e.message));
  page.on('request', (r) => { if (/sound\/music/.test(r.url()) || r.resourceType() === 'media') asked.push(r.url()); });
  const open = async (q) => { await page.goto(`${base}/playground/radio.html?ui=0&${q}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__radio?.ready(), null, { timeout: 60000 }); };
  const run = (f, a) => page.evaluate(f, a), set = (o) => run((o) => __radio.set(o), o);
  const look = () => run(() => { const r = __radio.radio, d = r.decks[r.k]; return { at: performance.now() / 1000, now: r.now, streams: r.streams, ctx: r.context?.state ?? 'none', el: d?.el.currentTime ?? 0, card: { is: __radio.face.card.is, name: __radio.face.card.name, song: __radio.face.card.song }, ...__radio.level() }; });
  // (the loudest of a second: the tones are plucked)
  const loud = async () => { let m = { rms: 0, hz: 0 }; for (let i = 0; i < 8; i++) { const l = await run(() => __radio.level()); if (l.rms > m.rms) m = l; await wait(0.12); } return m; };
  const heard = async (o) => { await set(o); await wait(1); return (await loud()).rms; };

  // ---- no songs
  await open('tones=0'); await wait(1.2);
  let l = await look();
  say(l.card.is === 'none' && l.streams === 0 && l.ctx === 'none', 'no songs: says so, no stream, no sound graph', JSON.stringify(l.card));
  say(asked.length === 1 && asked[0].endsWith('stations.json'), 'and one request', asked.map((u) => u.split('/').pop()).join());

  // ---- the stations on the clock
  await open('tones=1'); await page.waitForFunction(() => __radio.radio.now?.playing, null, { timeout: 10000 }); await wait(0.5);
  l = await look();
  say(l.streams === 1 && Math.abs(l.el - l.now.from) < 0.25, 'a station plays, where its clock is', `${l.now.title} ${l.now.from.toFixed(2)} s in, the stream at ${l.el.toFixed(2)}`);
  const plan = () => run(() => { const s = __radio.radio.station, c = __radio.radio.clock(); return { id: s.id, c, next: [0, 7, 20, 60, 400].map((d) => { const a = s.at(c + d); return [a.song.title, +a.from.toFixed(2)]; }) }; });
  const a = await plan();
  await run(() => __radio.radio.tune(1)); await wait(0.15);
  const mid = await look(); await wait(6.5);
  const other = await look();
  await run(() => __radio.radio.tune(-1)); await wait(1.6);
  const back = await look(), due = await run(([id, c]) => { const r = __radio.radio, s = r.dial.find((s) => s.id === id), d = r.clock(); const x = s.at(d); return { passed: d - c, title: x.song.title, from: x.from }; }, [a.id, a.c]);
  const inA = a.next[0][1] + due.passed, same = back.now.title === a.next[0][0];
  say(mid.card.is === 'tuning' && other.now.station !== a.id, 'turned: tuning, then the other station', `${other.now.station}, ${other.now.title}`);
  say(back.now.station === a.id && (same ? Math.abs(back.now.from - inA) < 0.6 : inA > 30) && Math.abs(back.el - back.now.from) < 0.3, 'and back: further on by the time away', `${due.passed.toFixed(1)} s later ${back.now.title} at ${back.now.from.toFixed(1)} (was ${a.next[0][0]} at ${a.next[0][1]}), the stream at ${back.el.toFixed(2)}`);
  const order = await run(() => __radio.radio.dial.map((s) => { const c = 1.8e9, out = []; let t = c; for (let i = 0; i < 40; i++) { const x = s.at(t); out.push(x.song.title); t += x.left + 0.01; } return { n: s.row.tracks.length, twice: out.some((v, i) => i && v === out[i - 1]), all: new Set(out).size }; }));
  say(order.every((o) => !o.twice && o.all === o.n), 'forty songs of each: never one twice running, and all of them', JSON.stringify(order));

  // ---- how it sounds
  await run(() => { __radio.setSetting('volume.music', 1); __radio.setSetting('volume.radio', 1); });
  const eyes = await heard({ view: 'eyes' }), behind = await heard({ view: 'behind' }), shut = await heard({ view: 'beside', away: 3, door: 0 }), wide = await heard({ door: 1 }), far = await heard({ away: 15 }), gone = await heard({ away: 40 });
  say(eyes > behind && eyes > wide && wide > shut && wide > far && gone < 0.001, 'loudest from the eyes, less with the camera behind; beside it more with a door open than shut; fainter far, gone at 40 m', [eyes, behind, wide, shut, far, gone].map((v) => v.toFixed(4)).join(' '));
  const inside = await heard({ view: 'eyes', door: 0 });
  await set({ horn: true }); await wait(0.5); const horn = (await loud()).rms; await set({ horn: false }); await wait(1);
  say(horn < inside * 0.85 && horn > inside * 0.35, 'a little under the horn', `${inside.toFixed(4)} to ${horn.toFixed(4)}`);
  await run(() => __radio.setSetting('volume.radio', 0.3)); await wait(0.8); const soft = (await loud()).rms; await run(() => __radio.setSetting('volume.radio', 1));
  await run(() => __radio.setSetting('volume.music', 0)); await wait(1.4); const mute = await look(); await run(() => __radio.setSetting('volume.music', 1)); await wait(1.2);
  say(soft < inside * 0.6 && mute.streams === 0 && (await look()).streams === 1, 'its own volume; none at Music 0, and no stream; back again', `${soft.toFixed(4)}, ${mute.streams} streams`);

  // ---- a pause, off, a dead battery, a wreck, out of the car
  const p0 = await look(); await set({ paused: true }); await wait(3); const p1 = await look(); await set({ paused: false }); await wait(1); const p2 = await look();
  say(p1.ctx === 'suspended' && p1.streams === 0 && (p2.now.title !== p0.now.title || p2.now.from - p0.now.from < (p2.at - p0.at) - 2.2), 'a pause stands it still, clock and all', `${p0.now.from.toFixed(1)} then ${p2.now.from.toFixed(1)} after ${(p2.at - p0.at).toFixed(1)} s`);
  const rests = async (o, what) => { await set(o); await wait(2.2); const x = await look(); say(x.streams === 0 && x.ctx === 'suspended', what, JSON.stringify(x.card)); await set({ engine: 1, burnt: false, kind: 'car', view: 'eyes' }); await wait(1.3); };
  await rests({ engine: 0 }, 'the battery dead: nothing, and the graph asleep'); await rests({ burnt: true }, 'burnt out: nothing');
  for (const k of ['moto', 'quad', 'bicycle', 'jet']) await rests({ kind: k, view: 'behind' }, `no radio on a ${k}`);
  await set({ kind: 'boat', view: 'behind' }); await wait(1.5); say((await look()).streams === 1, 'the fishing boat has one'); await set({ kind: 'car', view: 'eyes' }); await wait(1);
  await run(() => __radio.radio.toggle()); await wait(1.5); l = await look(); say(l.card.is === 'off' && l.streams === 0 && l.ctx === 'suspended', 'off: no stream, the graph asleep');
  // ---- somebody else's
  await set({ view: 'beside', away: 60, kind: 'bicycle' }); await run(() => __radio.pass('trotro')); let most = 0, hears = 0;
  for (let i = 0; i < 24; i++) { await wait(0.4); const s = (await look()).streams; most = Math.max(most, s); hears += +(s > 0); }
  await wait(2); l = await look(); say(most === 1 && hears > 3 && hears < 20 && l.streams === 0 && l.ctx === 'suspended', 'a trotro passing: one stream while it is near, none after', `${(hears * 0.4).toFixed(1)} s`);
  await set({ kind: 'car', view: 'eyes' }); await wait(0.5); await run(() => __radio.radio.toggle()); await wait(1);

  // ---- one song over the next
  let lap = 0, lost = 0, was = (await look()).now?.title, turns = 0;
  for (let i = 0; i < 400 && turns < 1; i++) { const x = await look(); lap = Math.max(lap, x.streams); lost += +(x.streams === 0); if (x.now && x.now.title !== was) turns++; was = x.now?.title ?? was; await wait(0.15); }
  for (let i = 0; i < 12; i++) { const x = await look(); lap = Math.max(lap, x.streams); lost += +(x.streams === 0); await wait(0.15); }
  await wait(1.2); l = await look();
  say(turns === 1 && lap === 2 && lost === 0 && l.streams === 1 && Math.abs(l.el - l.now.from) < 0.3, 'the next song laps over the last: two streams, then one, never none', `${l.now.title} at ${l.now.from.toFixed(2)}, the stream at ${l.el.toFixed(2)}`);

  // ---- the player's own
  const kept = () => run(async () => { const r = indexedDB.open('accra.radio', 1); const db = await new Promise((k) => { r.onsuccess = () => k(r.result); }); const n = (s) => new Promise((k) => { const c = db.transaction(s).objectStore(s).count(); c.onsuccess = () => k(c.result); }); const v = [await n('songs'), await n('bytes')]; db.close(); return v; });
  const words = (s) => page.locator(s).allInnerTexts(), titles = () => words('.rm-title');
  await run(() => __radio.kit.show('music')); await page.waitForSelector('.rm');
  say((await words('.rm-none')).length === 1, 'My music: empty, and says what can be added');
  const sent = []; page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  await page.locator('.rm input[type=file]').first().setInputFiles([...songs, broken, empty, text]); await page.waitForFunction(() => /added/.test(document.querySelector('.rm-say')?.textContent ?? ''), null, { timeout: 30000 });
  const list = await words('.rm-song'), fails = await words('.rm-bad li');
  say(list.length >= 5 && list.some((t) => /Blue water\s+The Test Band\s+0:20/.test(t)) && list.some((t) => /Low tide\s+Somebody\s+0:06/.test(t)), 'songs added, their tags or their names read, their lengths', `${list.length} of ${songs.length}: ${list.map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`);
  say(['broken.mp3', 'empty.ogg', 'notes.mp3'].every((n) => fails.some((f) => f.startsWith(n))), 'files that are no songs are refused with a reason', fails.join(' | '));
  say(sent.length === 0, 'nothing sent anywhere', sent.join());
  await page.locator('.rm input[type=file]').first().setInputFiles([songs[0]]); await page.waitForFunction(() => /already/.test(document.querySelector('.rm-say')?.textContent ?? '')); say((await titles()).length === list.length, 'the same file again is not kept twice', (await words('.rm-say')).join());
  const k0 = await kept();
  await open('tones=1'); await run(() => __radio.library.open()); await run(() => __radio.kit.show('music')); await page.waitForSelector('.rm-song');
  say((await titles()).length === list.length && String(await kept()) === String(k0), 'still there after a reload', String(k0));
  await run(() => { const f = __radio.library.songs.find((s) => s.name === 'a.mp3').file; __radio.radio.play(f); __radio.kit.show(null); }); await wait(2.2);
  l = await look(); const pitch = (await loud()).hz; say(l.now?.station === 'mine' && l.now.title === 'Blue water' && Math.abs(pitch - 440) < 8, 'one of them played on the radio', `${Math.round(pitch)} Hz, ${l.card.name}`);
  await run(() => __radio.radio.skip(1)); await wait(1.6); say((await look()).now.title !== '' && Math.abs((await loud()).hz - 440) > 20, 'and the next after it', `${Math.round((await loud()).hz)} Hz`);
  await run(() => __radio.kit.show('music')); await page.waitForSelector('.rm-song');
  const gone1 = await run(() => { const s = __radio.library.songs.find((s) => s.name === 'a.mp3'); document.querySelector(`[data-key="x${s.file}"]`).click(); return s.bytes; }); await wait(0.5);
  const k1 = await kept(), used = await run(() => __radio.library.room().then((r) => r.used));
  say(k1[0] === k0[0] - 1 && k1[1] === k0[1] - 1 && (await titles()).length === list.length - 1, 'one removed: its entry and its bytes', `${gone1} bytes freed, ${used} left`);
  await page.locator('.rm-foot button').click(); const sure = (await words('.rm-foot button')).join(); await page.locator('.rm-foot button').click(); await page.waitForSelector('.rm-none');
  say(/sure/i.test(sure) && String(await kept()) === '0,0' && !(await run(() => __radio.radio.dial.some((s) => s.mine))), 'all removed, asked first; their station gone', `"${sure}"`);
  await wait(1); l = await look(); say(l.now?.station !== 'mine' && l.streams <= 1, 'and the radio is at a station again', l.card.name);

  // ---- what it costs
  await run(() => { Object.assign(__radio.cost, { radio: 0, instruments: 0, n: 0 }); __radio.kit.show(null); }); await wait(5);
  const c = await run(() => ({ ...__radio.cost })); console.log(`a frame on the page: radio ${((c.radio / c.n) * 1000).toFixed(1)} µs, instruments ${((c.instruments / c.n) * 1000).toFixed(1)} µs (${c.n} frames)`);
} catch (e) { say(false, 'stopped', e.stack); } finally { await browser.close(); rmSync(dir, { recursive: true, force: true }); }
console.log(bad ? `${bad} wrong` : 'all well');
process.exit(bad ? 1 : 0);
