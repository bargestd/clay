// The box scripts are written in, tried by hand in a project of its own: coloured, completed, what is wrong said, followed, renamed across
// files, put right, and a colour scheme brought in.   node tools/editor/codecheck.mjs [--shots=folder]   (editor and clay-host built)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { codeBox } from './codebox.mjs';

const ROOT = resolve(import.meta.dirname, '../..'), KEY = 'c'.repeat(32), SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8), tmp = await mkdtemp(join(tmpdir(), 'clay-code-')), P = join(tmp, 'projects/mine');
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
let bad = 0, host, browser; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
const DOOR = `import { Script, prop } from 'clay/script';
import { ease } from './ease.js';

/** a door that opens */
export default class Door extends Script {
  static props = { speed: prop.number(45), paint: prop.color('#ff8800') };

  update(dt) {
    this.thing.tern += ease(this.props.speed * dt, 0.5);
    const far = ease(1, 2);
  }
}
`, EASE = '/** softer at both ends */\nexport function ease(value, amount) {\n  return value * amount;\n}\n';
const XML = '<scheme name="Night shift" version="142" parent_scheme="Darcula"><colors><option name="CARET_ROW_COLOR" value="101010" /></colors><attributes><option name="TEXT"><value><option name="FOREGROUND" value="eeeeee" /><option name="BACKGROUND" value="10203" /></value></option><option name="DEFAULT_KEYWORD"><value><option name="FOREGROUND" value="ff0000" /><option name="FONT_TYPE" value="1" /></value></option></attributes></scheme>';
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await mkdir(join(P, 'scripts'), { recursive: true });
  await writeFile(join(P, 'scripts/door.js'), DOOR); await writeFile(join(P, 'scripts/ease.js'), EASE); await writeFile(join(tmp, 'night.icls'), XML);
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${ROOT}`, `--projects=${join(tmp, 'projects')}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok) => host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }));
  check((await fetch(`${base}/__code`)).status === 403, 'the help is for who holds the key');
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: SHOTS ? 1.5 : 1 })).newPage(), wrong = []; page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => wrong.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
  const shot = (n) => (SHOTS ? page.screenshot({ path: join(SHOTS, `code-${n}.png`) }) : 0), box = codeBox(page), foot = page.locator('.ck-foot'), pick = page.locator('.ck-pick'), MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 });
  await page.locator('.fr-docs .fr-ib').first().click(); await page.getByText('Scripts', { exact: true }).last().click(); await page.getByRole('button', { name: 'door', exact: true }).click(); await box.waitFor();

  const inkOf = (t) => box.at.evaluate((e, t) => { const w = document.createTreeWalker(e, 4); let n; while ((n = w.nextNode())) if (n.data === t) return getComputedStyle(n.parentElement).color; }, t);
  check(await box.text() === DOOR, 'the file as it is'); check(await until(async () => (await foot.innerText()).includes('1 error')), 'a name that is not there is said to be wrong');
  const inks = await Promise.all(['class', "'./ease.js'", '45', 'Door', 'dt'].map(inkOf)); check(new Set(inks).size === 5 && inks.every(Boolean), `each kind of word in its own colour (${inks.join(' ')})`); await shot('1');
  await box.on('tern'); check(await until(async () => { await box.press('Alt+Enter'); await pick.waitFor({ timeout: 700 }); return (await pick.innerText()).includes('turn'); }), 'Alt Enter offers the name that was meant'); await shot('2');
  await page.keyboard.press('Enter'); check(await until(async () => (await box.text()).includes('this.thing.turn +=') && !(await foot.innerText()).includes('error')), 'and puts it in: nothing is wrong any more');
  await page.keyboard.press('End'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('this.thing.', { delay: 25 });
  const list = page.locator('.cm-tooltip-autocomplete'); check(await until(async () => (await list.innerText()).includes('distanceTo')), 'after a dot, what the thing has'); await shot('3');
  await page.keyboard.type('dis', { delay: 40 }); await page.waitForTimeout(250); await page.keyboard.press('Enter'); check(await until(async () => (await box.text()).includes('this.thing.distanceTo()') && await page.locator('.ck-sig').count() === 1), 'taken with Enter: called, and what it takes is shown'); await shot('4');
  await page.keyboard.press('Escape'); await page.keyboard.press(`${MOD}+${MOD === 'Meta' ? 'Backspace' : 'y'}`); check(!(await box.text()).includes('distanceTo'), 'the line deleted with its key');
  await box.on('this'); await box.press('Shift+F6'); await page.waitForTimeout(400); check(await pick.count() === 0, '`this` is nothing to rename');
  await box.on('ease', 2); await box.press('Shift+F6'); await pick.waitFor(); await page.keyboard.type('soften'); await page.keyboard.press('Enter');
  check(await until(async () => (await foot.innerText()).includes('Renamed in 2 files') && (await box.text()).split('soften').length === 4), 'a name renamed in both files') || console.log(await foot.innerText(), await box.text());
  await box.on('soften', 1); await box.press(`${MOD}+b`); check(await until(async () => await box.at.getAttribute('aria-label') === 'ease.js' && (await box.text()).includes('function soften(value')), 'to where it is made, in the other file');
  await page.waitForTimeout(400); await box.press('Alt+F7'); await pick.waitFor(); check(/Used 4 times/.test(await pick.innerText()), 'where it is used') || console.log(await pick.innerText()); await shot('5'); await page.keyboard.press('Escape');
  await page.keyboard.press(MOD === 'Meta' ? 'Meta+[' : 'Control+Alt+ArrowLeft'); check(await until(async () => await box.at.getAttribute('aria-label') === 'door.js'), 'and back');
  await box.at.focus(); await page.keyboard.press(`${MOD}+s`); check(await until(async () => (await readFile(join(P, 'scripts/ease.js'), 'utf8')).includes('soften') && (await readFile(join(P, 'scripts/door.js'), 'utf8')).includes('soften')), 'both saved with the key');
  await box.at.focus(); await page.keyboard.press('Shift'); await page.waitForTimeout(60); await page.keyboard.press('Shift'); await pick.waitFor(); await page.keyboard.type('dupl'); check((await pick.locator('button').first().innerText()).includes('Duplicate'), 'Shift twice finds anything, and says its key'); await shot('6');
  const n = await box.lines.count(); await page.keyboard.press('Enter'); check(await until(async () => await box.lines.count() === n + 1), 'and does it'); await page.keyboard.press(`${MOD}+z`); check(await box.lines.count() === n, 'undone');
  // Find and Replace, laid out as WebStorm's
  const F = page.locator('.ck-find'), N = F.locator('.ck-n'), cnt = (t) => until(async () => (await N.innerText()).trim() === t), was = await box.text(), B = (name) => F.getByRole('button', { name, exact: true }), R = MOD === 'Meta' ? 'Meta+r' : 'Control+r';
  await box.fill('// wing Wing\nconst wing = 1;\nconst Wing = "wing", WING = wing, wings = 2;\n'); await page.keyboard.press(R); await F.waitFor(); await page.waitForTimeout(150); await shot('7a');
  await F.getByLabel('Search', { exact: true }).fill('wing'); check(await cnt('1/8'), 'Find counts what is found, and stands on the first') || console.log(await N.innerText()); await shot('7');
  await page.keyboard.press('Enter'); const two = await cnt('2/8'); await page.keyboard.press('Shift+Enter'); check(two && await cnt('1/8'), 'Enter to the next, Shift Enter back');
  await B('Capitals matter').click(); const caps = await cnt('1/5'); await B('Whole words').click(); check(caps && await cnt('1/4'), 'capitals, and whole words') || console.log(await N.innerText());
  await B('Where to look').click(); await shot('7b'); await F.getByText('Neither in comments nor in texts').click(); check(await cnt('1/2') , 'and only in the code itself') || console.log(await N.innerText());
  await B('Exclude').click(); check(await cnt('1/1') && await page.locator('.ck-out').count() === 1, 'one left out'); await B('Where to look').click(); await F.getByText('Anywhere').click(); await B('Whole words').click(); await B('Capitals matter').click(); check(/^\d\/7$/.test((await N.innerText()).trim()) || await cnt('7 results'), 'it stays left out');
  await F.getByLabel('Replace', { exact: true }).fill('tail'); await B('Keep the capitals of what was there').click(); await B('Replace all').click();
  check(await until(async () => await box.text() === '// tail Tail\nconst wing = 1;\nconst Tail = "tail", TAIL = tail, tails = 2;\n'), 'Replace all but that one, each with its capitals') || console.log(await box.text());
  await B('As a pattern (regular expression)').click(); await F.getByLabel('Search', { exact: true }).fill('(\\w+) = (\\d)'); await F.getByLabel('Replace', { exact: true }).fill('$1 = $2$2'); await page.waitForTimeout(150); if ((await N.innerText()).trim() !== '1/2') await page.keyboard.press('Enter'); check(await cnt('1/2'), 'a pattern') || console.log(await N.innerText()); await B('Replace', true).click();
  check(await until(async () => /const wing = 11;/.test(await box.text())) && await cnt('2/2'), 'one replaced by its pieces, and on to the next') || console.log(await box.text(), await N.innerText());
  await F.getByLabel('Search', { exact: true }).fill('(('); check(await cnt('Not a pattern'), 'what is no pattern is said'); await B('As a pattern (regular expression)').click(); await F.getByLabel('Search', { exact: true }).fill('');
  // under the code
  await page.locator('.ck-foot').getByText('2 spaces').click(); await pick.waitFor(); await page.keyboard.press('Escape'); await page.getByLabel('Lock it against typing').click(); await box.at.focus(); await page.keyboard.type('zz'); check(!(await box.text()).includes('zz'), 'locked: nothing typed gets in'); await shot('7c'); await page.getByLabel('Locked: open it to typing').click();
  await box.fill('function a() {\n  if (1) {\n    b();\n  }\n}\n'); await page.locator('.ck-foot').getByText('2 spaces').click(); await pick.getByText('Change the whole file to 4 spaces').click(); check(await box.text() === 'function a() {\n    if (1) {\n        b();\n    }\n}\n' && await page.locator('.ck-foot').getByText('4 spaces').count() === 1, 'the whole file set in by 4') || console.log(await box.text());
  await page.locator('.ck-foot').getByText('4 spaces').click(); await pick.getByText('2 spaces').first().click(); await box.fill(was); await page.keyboard.press(`${MOD}+f`); await F.waitFor(); await page.keyboard.press('Escape'); check(await until(async () => await page.locator('.ck-search').count() === 0), 'Escape shuts Find');

  await page.locator('.ck-scheme').selectOption(''); await page.locator('.fr-inks').waitFor(); await page.waitForTimeout(400); await shot('8');
  await page.locator('input[type=file][accept*=icls]').setInputFiles(join(tmp, 'night.icls')); await page.getByRole('radio', { name: /Night shift/ }).waitFor();
  const back = () => page.locator('.ck-box .cm-editor').evaluate((e) => getComputedStyle(e).backgroundColor);
  check(await until(async () => await back() === 'rgb(1, 2, 3)' && await inkOf('class') === 'rgb(255, 0, 0)'), 'a scheme of WebStorm’s brought in, and used') || console.log(await back(), await inkOf('class'));
  await page.getByRole('radio', { name: /GitHub Light/ }).click(); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await shot('9');
  check(!wrong.length, 'no errors on the page') || console.log(wrong.slice(0, 5));
} catch (e) { check(false, `it got to the end: ${e.message}`); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
