// The app's own Help (src/editor/help), which reads the same files as the site: it opens from the Clay menu, every page is there and shows no
// mark it cannot draw, and a link goes to its page and its part.   node website/tools/help.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openClay, ROOT } from './clay.mjs';
const list = JSON.parse(readFileSync(join(ROOT, 'public/clay/help/index.json'), 'utf8')); let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, clay = await openClay();
setTimeout(() => { console.log('FAIL it did not end in 50 seconds'); clay.close().then(() => process.exit(1)); }, 50000).unref();
try {
  const p = await clay.page(1280, 800, 1); p.setDefaultTimeout(6000); await p.getByLabel('Name of the new project').fill('Help'); await p.getByRole('button', { name: 'New project', exact: true }).click(); await p.waitForURL(/\?p=/); await p.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 20000 });
  await p.getByRole('button', { name: 'Clay menu', exact: true }).click(); await p.getByRole('menuitem', { name: 'Help', exact: true }).click(); const text = p.locator('.hp-view .sc-guide'), row = (t) => p.getByRole('region', { name: 'Help' }).getByText(t, { exact: true }).first();
  await text.locator('h2').waitFor(); if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, 'help.png') });
  const wrong = [];
  for (const { id, title } of [...list, { id: 'scripts', title: 'Scripts' }, { id: 'plugins', title: 'Plugins' }]) {
    await row(title).click(); await p.waitForFunction((t) => document.querySelector('.hp-view .sc-guide h2')?.textContent === t, readFileSync(join(ROOT, 'public/clay', list.some((x) => x.id === id) ? `help/${id}.md` : `${id}.md`), 'utf8').split('\n')[0].replace(/^# /, ''), { timeout: 4000 }).catch(() => wrong.push(`${title} does not show`));
    const marks = await text.evaluate((e) => { const c = e.cloneNode(true); for (const x of c.querySelectorAll('pre, code')) x.remove(); return /\*\*|\]\(|^#+ |<kbd|<\/|^\|/m.exec(c.innerText)?.[0]; }); if (marks && id !== 'scripts' && id !== 'plugins') wrong.push(`${title} has "${marks}" in it`);
  }
  check(!wrong.length, `${list.length + 2} pages, each shown as it is meant${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
  await row('Placing things').click(); await text.getByRole('button', { name: 'import', exact: true }).click(); await p.waitForTimeout(300); check((await text.locator('h2').innerText()).startsWith('Importing'), `a link goes to its page (${await text.locator('h2').innerText()})`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); check(await p.locator('.hp-view').count() === 0, 'Esc closes it');
  // "A box with a roof, in a minute" (building-models.md), by the keys it names
  const see = (n) => process.env.SHOTS ? p.screenshot({ path: join(process.env.SHOTS, `model-${n}.png`) }) : null, mid = [640, 430], key = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(250); };
  await p.getByRole('button', { name: 'New or open', exact: true }).click(); await p.getByText('New model', { exact: true }).last().click(); await p.waitForTimeout(1500); await p.mouse.move(...mid);
  await key('Shift+r'); await p.mouse.click(...mid); await p.mouse.move(mid[0] + 90, mid[1] + 50, { steps: 4 }); await p.keyboard.type('4,3'); await key('Enter'); await see(1);
  const top = [668, 474]; await key('p'); await p.mouse.move(...top, { steps: 3 }); await p.mouse.down(); await p.mouse.move(top[0], top[1] - 70, { steps: 5 }); await p.keyboard.type('2.5'); await key('Enter'); await p.mouse.up(); await see(2); check(/pulled out 2\.5 m/.test(await p.innerText('body')), 'the box of the guide is pulled up by 2.5 m');
  const add = p.locator('[aria-label^="Add a shape"]').last(); await add.hover(); await p.mouse.down(); await p.waitForTimeout(700); await see(3); await p.mouse.up(); await p.getByText('Roof', { exact: true }).last().click(); await p.waitForTimeout(200);
  const up = [668, 400]; await p.mouse.move(up[0] - 50, up[1], { steps: 3 }); await p.mouse.down(); await p.mouse.move(up[0] + 60, up[1] + 10, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300); await p.mouse.move(up[0] + 60, up[1] - 40, { steps: 4 }); await p.waitForTimeout(200); await see(4); await p.mouse.click(up[0] + 60, up[1] - 40); await p.waitForTimeout(300); check(/Roof added/.test(await p.innerText('body')), 'the roof stands on it'); await key('b'); await p.mouse.move(700, 470); await see(5); await key('ControlOrMeta+s'); await p.waitForTimeout(800); await see(6); check(/is in the assets/.test(await p.innerText('body')), 'the model is in Assets');
  check(!p.errors.length, `no error ${p.errors.slice(0, 2).join(' | ')}`);
} catch (e) { bad++; console.log(`FAIL ${e.message}`); } finally { await clay.close(); }
console.log(bad ? `${bad} wrong` : 'ok'); process.exit(bad ? 1 : 0);
