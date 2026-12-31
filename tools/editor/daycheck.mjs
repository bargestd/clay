// A day in the editor, played by a script in the real game: some of every kind of row changed, hidden, moved, deleted, copied,
// undone and redone, and the world as Save would write it. The document of operations (wasm/clay-doc) must hold the very same
// world after every step, nothing may have been changed past it (src/data/worldEdits.ts), and an undo takes back only this
// person's own. Nothing is written: whatever a page sends that writes is stopped.
//   node tools/editor/daycheck.mjs [--base=http://localhost:5173/] [--against=<another build's address>] [--out=<folder>]
// (--against: the same day played there too, and the two worlds byte for byte the same)
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://localhost:5173/', browser = await launchGpuBrowser();
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

/** the same day on a page of `url`: the world in the morning, at night, with the night undone and done again */
async function day(url, own) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(), said = [];
  page.on('console', (m) => { if (m.type() === 'error') said.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => said.push(e.message.slice(0, 300)));
  await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })));
  await page.goto(`${url}?q=low&veg=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5478,-0.1925,60,0,-35`);
  await page.waitForFunction(() => window.__accra?.editor?.host, null, { timeout: 120000, polling: 200 });
  await page.evaluate(async () => { await window.__accra.editor.setOpen(true); await window.__accra.idle(60000); });
  const got = await page.evaluate(async (own) => {
    const ed = window.__accra.editor, S = () => ed.store.getState(), W = ed.host.worldEdits, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const bare = (w) => { const { savedAt: _, ...rest } = w; return JSON.stringify(rest, null, 1); }, world = () => bare(JSON.parse(ed.snapshot()));
    // the blocks with most edits of their own opened, for the rows of what is in them
    const keys = Object.entries(W.data.blocks).map(([k, b]) => [k, JSON.stringify(b).length]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3).map((e) => e[0]);
    S().isolate(keys);
    await window.__accra.idle(60000); await wait(2500);
    const morning = world(), wrong = [], did = [];
    // (told only what was said to have changed, it holds the same things; and as a Save looks at it, the same bytes)
    const eq = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && !!a && !!b && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => k in b && eq(a[k], b[k])));
    const holds = () => { W.file.tell(); const d = bare(W.data), same = eq(JSON.parse(W.file.doc.text()), JSON.parse(d)); W.file.changes(true); return same && W.file.doc.text() === d; };
    if (own) W.file.untouched();
    const rows = Object.keys(S().entities).sort(), picked = {};
    for (const id of rows) { const e = S().entities[id], k = `${e.kind}|${e.data.src ?? e.data.part ?? id.split(':')[0].replace(/[\d-].*/, '')}`, l = (picked[k] ??= []); if (l.length < 3) l.push(id); }
    // (new things are named by chance: the same chance on both builds, and nobody else draws from it)
    let n = 7, at = 1.7e12; const next = () => { n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff; return n / 0x7fffffff; };
    const chance = Math.random, uuid = crypto.randomUUID.bind(crypto), now = Date.now;
    const step = async (what, id, f) => {
      n = ++at % 0x7fffffff;
      Math.random = next; crypto.randomUUID = () => `u-${Math.floor(next() * 1e9)}-${Math.floor(next() * 1e9)}`; Date.now = () => at;
      try { f(); } catch (e) { did.push(`${what} ${id}: ${e.message}`); } finally { Math.random = chance; crypto.randomUUID = uuid; Date.now = now; }
      await wait(24);
      if (own && !holds()) wrong.push(`${what} ${id}`);
    };
    const change = (id, patch) => () => { const e = S().entities[id]; if (!e) return; S().pushHistory('day'); S().updateEntity(id, patch(e)); };
    let steps = 0;
    for (const k of Object.keys(picked).sort()) {
      const [a, b, c] = picked[k];
      await step('move', a, change(a, (e) => ({ position: [e.position[0] + 1.5, e.position[1], e.position[2] - 2] }))); steps++;
      if (b) { await step('hide', b, change(b, (e) => ({ visible: !e.visible }))); steps++; }
      if (c) {
        await step('name', c, change(c, (e) => ({ name: `${e.name} day` })));
        await step('copy', c, () => S().duplicateEntities([c])); steps += 2;
      }
      if (b) { await step('delete', b, () => S().removeEntities([b])); steps++; }
      if (steps % 3 === 0) { await step('undo', k, () => S().undo()); await step('redo', k, () => S().redo()); }
      if (steps % 4 === 0) await step('undo', k, () => S().undo());
    }
    const settled = async (what) => { await wait(2000); const w = world(); if (own && !holds()) wrong.push(what); return w; };
    const night = await settled('night');
    S().undoSteps(60); const undone = await settled('undone');
    S().redoSteps(60); const again = await settled('again');
    const out = { morning, night, undone, again, wrong, did, kinds: Object.keys(picked), rows: rows.length, steps };
    if (!own) return out;
    out.changes = W.file.changes().length;
    out.ops = JSON.parse(W.file.doc.ops(0)).length;
    // somebody else's change to a row comes in between two of ours: undo takes ours back and leaves theirs
    const id = rows.find((i) => S().entities[i]?.kind === 'landmark'), e0 = S().entities[id], as = (e) => `${e.position[0]} ${e.rotation[1]} ${e.name} ${e.data.theirs}`;
    S().pushHistory('ours'); S().updateEntity(id, { position: [e0.position[0] + 5, e0.position[1], e0.position[2]] });
    const e1 = S().entities[id];
    S().takeTheirs({ [id]: { ...e1, name: 'theirs', data: { ...e1.data, theirs: 1 } }, 'theirs:new': { ...e0, id: 'theirs:new', kind: 'group', parentId: null, name: 'new', data: {} } });
    S().pushHistory('ours 2'); S().updateEntity(id, { rotation: [0, 1, 0] });
    S().undo(); S().undo();
    const back = as(S().entities[id]), kept = !!S().entities['theirs:new'];
    S().redo(); S().redo();
    out.theirs = [back === `${e0.position[0]} ${e0.rotation[1]} theirs 1`, kept, as(S().entities[id]) === `${e0.position[0] + 5} 1 theirs 1`, !!S().entities['theirs:new']];
    return out;
  }, own);
  await ctx.close();
  return { ...got, said };
}

try {
  const runs = args.against ? await Promise.all([day(base, true), day(args.against, false)]) : [await day(base, true)], [a, b] = runs, WHEN = ['morning', 'night', 'undone', 'again'];
  if (args.out) {
    await mkdir(args.out, { recursive: true });
    for (const [i, r] of runs.entries()) for (const k of WHEN) await writeFile(join(args.out, `${i ? 'other' : 'own'}-${k}.json`), r[k]);
    await writeFile(join(args.out, 'said.json'), JSON.stringify(runs.map(({ said, did, kinds, wrong }) => ({ said, did, kinds, wrong })), null, 1));
  }
  console.log(`     ${a.steps} edits of ${a.kinds.length} kinds of row (${a.rows} rows); ${a.changes} parts of the file changed, ${a.ops} operations`);
  check(a.night !== a.morning, 'the day changed the world');
  check(!a.wrong.length, `the document holds the same world, byte for byte, after every step${a.wrong.length ? `: ${a.wrong.length} not, ${a.wrong.slice(0, 8).join('; ')}` : ''}`);
  check(!a.said.some((t) => /without a word/.test(t)), 'nothing was changed past the document');
  // (a thing put back into a list of its block goes to the end of it: the same things, in another order)
  const sorted = (t) => JSON.stringify(JSON.parse(t), (_, v) => (Array.isArray(v) && v.every((x) => x?.id !== undefined) ? [...v].sort((p, q) => (String(p.id) < String(q.id) ? -1 : 1)) : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((p, q) => (p[0] < q[0] ? -1 : 1))) : v));
  check(sorted(a.again) === sorted(a.night), 'undone and done again: the same things as at night');
  check(a.theirs.every(Boolean), `an undo takes back this person's own and leaves another's (${a.theirs.join()})`);
  if (b) for (const k of WHEN) check(a[k] === b[k], `${k}: the same world as the other build, byte for byte (${(a[k].length / 1e6).toFixed(1)} MB)`);
  const own = [...new Set(a.said.filter((t) => !b?.said.includes(t)))];
  if (own.length) console.log('     errors said:', own.slice(0, 8));
  if (a.did.length) console.log('     could not:', a.did.slice(0, 8));
} catch (e) { console.log('FAIL', e.message); bad++; } finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all right');
process.exit(bad ? 1 : 0);
