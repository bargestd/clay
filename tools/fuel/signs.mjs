// The fuel companies' signs -> public/textures/fuel-signs.ktx2 (2048 x 4096; src/fuel/atlas.ts says what is where), all drawn here as
// vector art (Kobina, 1 Jan 2027: the real companies' names and marks give way to the city's own twelve). BoilMax after his own
// billboard (pipeline/cache/ads/art/bb_boilmax.jpeg); the other eleven are ours.
//   node tools/fuel/signs.mjs [--png=<where the sheet goes as a picture too>] [--only-png]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { cellSize, COMPANIES, DRAWINGS } from '../../src/fuel/atlas.ts';

const ROOT = new URL('../..', import.meta.url).pathname, FONTS = `${ROOT}pipeline/cache/fonts/`;
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);

/** the lettering: open fonts the billboards use already (pipeline/cache/fonts, all under the Open Font License) */
const FACES = { Archivo: 'ArchivoBlack-Regular', Anton: 'Anton-Regular', Slab: 'AlfaSlabOne-Regular', Bangers: 'Bangers-Regular', Bebas: 'BebasNeue-Regular', Brush: 'CaveatBrush-Regular', Marker: 'PermanentMarker-Regular',
  Playfair: 'PlayfairDisplay-VariableFont_wght', Jakarta: 'PlusJakartaSans-VariableFont_wght', Grotesk: 'SpaceGrotesk-VariableFont_wght' };
const css = Object.entries(FACES).map(([n, f]) => `@font-face{font-family:'${n}';src:url(data:font/ttf;base64,${readFileSync(`${FONTS}${f}.ttf`).toString('base64')});font-weight:100 900}`).join('\n');

const P = Math.PI * 2;
/** words as wide as `w` at most, standing on (x, y) */
const say = (t, x, y, size, font, fill, o = {}) => `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${o.wt ?? 400}" fill="${fill}" text-anchor="${o.at ?? 'start'}"${o.w ? ` textLength="${o.w}" lengthAdjust="spacingAndGlyphs"` : ''}${o.ls ? ` letter-spacing="${o.ls}"` : ''}${o.line ? ` stroke="${o.line}" stroke-width="${o.lw}" stroke-linejoin="round" paint-order="stroke"` : ''}${o.skew ? ` transform="translate(${x} ${y}) skewX(${-o.skew}) translate(${-x} ${-y})"` : ''}>${t}</text>`;
const star = (cx, cy, r, fill, more = '', q = 0.42) => `<path d="${Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * P - P / 4, l = k % 2 ? r * q : r; return `${k ? 'L' : 'M'}${(cx + l * Math.cos(a)).toFixed(2)} ${(cy + l * Math.sin(a)).toFixed(2)}`; }).join('')}Z" fill="${fill}" stroke-linejoin="round" ${more}/>`;
/** a drop of fuel, its point up, `h` high, its foot's middle at (x, y) */
const dropD = (x, y, h) => `M${x} ${y - h}C${x + h * 0.1} ${y - h * 0.72} ${x + h * 0.36} ${y - h * 0.55} ${x + h * 0.36} ${y - h * 0.34}A${h * 0.36} ${h * 0.34} 0 0 1 ${x - h * 0.36} ${y - h * 0.34}C${x - h * 0.36} ${y - h * 0.55} ${x - h * 0.1} ${y - h * 0.72} ${x} ${y - h}Z`;

// ------------------------------------------------------------------ the marks, each 100 x 100
const gear = (cx, cy, r, n, fill) => { const pts = []; for (let k = 0; k < n; k++) for (const [d, l] of [[-0.3, 0.8], [-0.2, 1], [0.2, 1], [0.3, 0.8]]) { const a = ((k + d) / n) * P + P / 4; pts.push(`${(cx + r * l * Math.cos(a)).toFixed(2)} ${(cy + r * l * Math.sin(a)).toFixed(2)}`); } return `<path d="M${pts.join('L')}Z" fill="${fill}"/>`; };
const FLAME = 'M47 3C52 14 69 24 67 40C72 36 74 30 73 24C84 36 86 50 82 62C78 76 66 84 50 84C33 84 20 74 18 58C16 46 22 38 28 31C28 37 29 41 32 44C34 28 50 22 47 3Z';
const MARK = {
  boilmax: () => `<g transform="translate(5.500 5.500) scale(.89)"><defs><linearGradient id="bm1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7941d"/><stop offset=".55" stop-color="#e5301e"/><stop offset="1" stop-color="#c81e1e"/></linearGradient>
    <linearGradient id="bm2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".5" stop-color="#ffc21a"/><stop offset="1" stop-color="#f58a12"/></linearGradient></defs>
    <g stroke="#ffc21a" stroke-width="7" stroke-linejoin="round">${gear(50, 62, 36, 8, '#d8261c')}<path d="${FLAME}" fill="#d8261c"/></g>${gear(50, 62, 36, 8, '#d8261c')}
    <path d="${FLAME}" fill="url(#bm1)"/><path d="${dropD(50, 82, 50)}" fill="url(#bm2)" stroke="#d8261c" stroke-width="2"/><path d="M38 66a13 12 0 0 0 9 10" stroke="#fff2c0" stroke-width="3" fill="none" stroke-linecap="round"/></g>`,
  // a till receipt, and the sum under its double line not in yet
  subtotal: () => `<circle cx="50" cy="50" r="47" fill="#c9203c"/><path d="M28 14H72V82l-5.5-5-5.5 5-5.5-5-5.5 5-5.5-5-5.5 5-5.5-5-5.5 5Z" fill="#fff"/>
    <g stroke="#27408b" stroke-width="4" stroke-linecap="round"><path d="M35 26H52M60 26H65M35 36H48M60 36H65M35 46H54M60 46H65"/></g><path d="M35 55H65M35 60H65" stroke="#c9203c" stroke-width="2.4"/>${say('?', 50, 75.5, 15, 'Archivo', '#c9203c', { at: 'middle' })}`,
  // the shell, and who lives in it
  snail: () => { let d = ''; for (let k = 0; k <= 90; k++) { const t = k / 90, a = t * P * 2.15 + 0.9, r = 30 * (1 - t) ** 0.92; d += `${k ? 'L' : 'M'}${(62 + r * Math.cos(a)).toFixed(2)} ${(46 + r * Math.sin(a)).toFixed(2)}`; }
    return `<path d="M14 48L8 30M15 48L24 31" fill="none" stroke="#d81f26" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.5" cy="27" r="5" fill="#d81f26"/><circle cx="25" cy="28" r="5" fill="#d81f26"/>
    <path d="M5 87C2 74 9 70 13 62C11 54 11 48 14 44C22 42 25 52 27 62C32 74 44 76 58 76H84C91 77 96 82 97 88Z" fill="#fbc70a" stroke="#d81f26" stroke-width="5" stroke-linejoin="round"/><circle cx="62" cy="46" r="32" fill="#fbc70a" stroke="#d81f26" stroke-width="5.5"/><path d="${d}" fill="none" stroke="#d81f26" stroke-width="6" stroke-linecap="round"/>`; },
  // one of five
  onestar: () => `${star(50, 44, 37, '#f5a81c', 'stroke="#1d4fa8" stroke-width="6"')}${say('1', 50, 57, 33, 'Archivo', '#1d4fa8', { at: 'middle' })}<g>${[0, 1, 2, 3, 4].map((k) => star(18 + k * 16, 90, 7.4, k ? 'none' : '#f5a81c', `stroke="#1d4fa8" stroke-width="2"`)).join('')}</g>`,
  // a serval: all ears
  bushcat: () => `<path d="M16 6C10 26 12 44 17 56C18 78 34 95 50 95C66 95 82 78 83 56C88 44 90 26 84 6C73 12 64 22 60 32C54 30 46 30 40 32C36 22 27 12 16 6Z" fill="#1c7a46"/><path d="M21 17C18 31 20 41 24 48C27 41 31 36 34 33C31 26 27 21 21 17ZM79 17C82 31 80 41 76 48C73 41 69 36 66 33C69 26 73 21 79 17Z" fill="#f4b43a"/>
    <path d="M27 55C33 50 41 52 44 60C37 64 30 62 27 55ZM73 55C67 50 59 52 56 60C63 64 70 62 73 55Z" fill="#ffd84a"/><ellipse cx="36.500" cy="57.300" rx="2" ry="4.600" fill="#0e2e1b"/><ellipse cx="63.500" cy="57.300" rx="2" ry="4.600" fill="#0e2e1b"/>
    <path d="M44 72H56L50 78Z" fill="#cf2431"/><path d="M50 78V82M50 82C47 87 42 87 39 84M50 82C53 87 58 87 61 84" stroke="#f4efe2" stroke-width="2.600" fill="none" stroke-linecap="round"/><path d="M34 75L10 70M34 79L11 81M66 75L90 70M66 79L89 81" stroke="#f4efe2" stroke-width="2" stroke-linecap="round"/><path d="M44 36L46 46M50 34V46M56 36L54 46" stroke="#0e2e1b" stroke-width="3" stroke-linecap="round"/>`,
  // the fuel, so called
  allegedly: () => `<rect x="4" y="4" width="92" height="92" rx="20" fill="#1b4c9b"/><path d="${dropD(50, 84, 62)}" fill="#f08a1c"/>${[[12, 0], [72, 180]].map(([x, t]) => `<g transform="translate(${x + 8} ${t ? 30 : 32}) rotate(${t}) translate(-8 -10)"><path d="M0 20V10C0 4 3 0 8 0V4C5.500 5 4.500 7 4.500 9H8V20ZM10 20V10C10 4 13 0 18 0V4C15.500 5 14.500 7 14.500 9H18V20Z" fill="#fff"/></g>`).join('')}${say('*', 50, 82, 40, 'Archivo', '#1b4c9b', { at: 'middle' })}`,
  // a litre, give or take
  skimps: () => `<circle cx="50" cy="50" r="47" fill="#c8102e"/><path d="M39 12H61V24L70 36V82C70 86 67 89 63 89H37C33 89 30 86 30 82V36L39 24Z" fill="#fff"/><path d="M35 47H65V81C65 83 64 84 62 84H38C36 84 35 83 35 81Z" fill="#f5c400"/><path d="M35 47C40 43 45 51 50 47C55 43 60 51 65 47V56H35Z" fill="#f5c400"/><path d="M28 38H72" stroke="#c8102e" stroke-width="2.600" stroke-dasharray="5 3"/>${say('1 L', 74, 41.5, 8.5, 'Archivo', '#fff')}`,
  // out of petrol, and sorry about it
  petrosorry: () => `<path d="${dropD(50, 95, 88)}" fill="#e3242b" stroke="#1d3f8f" stroke-width="5" stroke-linejoin="round"/><circle cx="38" cy="59" r="5" fill="#fff"/><circle cx="62" cy="59" r="5" fill="#fff"/><path d="M30 51L42 47M70 51L58 47" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/><path d="M36 82C41 72 59 72 64 82" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="${dropD(69, 76, 13)}" fill="#8fd0ff"/>`,
  // down in one
  gulp: () => `<circle cx="50" cy="50" r="47" fill="#f58220"/><path d="M16 46C26 34 74 34 84 46C82 74 68 88 50 88C32 88 18 74 16 46Z" fill="#0b2f6e"/><path d="M22 47C34 41 66 41 78 47L76 54C62 50 38 50 24 54Z" fill="#fff"/><path d="M30 76C36 66 64 66 70 76C64 84 58 88 50 88C42 88 36 84 30 76Z" fill="#e8412b"/><path d="${dropD(50, 72, 40)}" fill="#ffc83a"/><circle cx="33" cy="25" r="5" fill="#0b2f6e"/><circle cx="67" cy="25" r="5" fill="#0b2f6e"/>`,
  // do not disturb
  zzzen: () => `<circle cx="50" cy="50" r="47" fill="#13753a"/><path d="M58 16A35 35 0 1 0 84 62A29 29 0 0 1 58 16Z" fill="#f3efd9"/><path d="M28 56C31 61 38 61 41 56" stroke="#13753a" stroke-width="3.600" fill="none" stroke-linecap="round"/>${say('z', 56, 58, 24, 'Archivo', '#f3efd9')}${say('z', 68, 42, 19, 'Archivo', '#f3efd9')}${say('z', 77, 28, 14, 'Archivo', '#f3efd9')}`,
  // as credit is bought, a little at a time
  topup: () => `<rect x="18" y="4" width="64" height="92" rx="12" fill="#22262b"/><rect x="25" y="13" width="50" height="66" rx="4" fill="#ffcf1f"/><path d="M50 20L69 41H58V58H42V41H31Z" fill="#d71f26"/><path d="M33 64H67V73H33Z" fill="none" stroke="#22262b" stroke-width="2.600"/><path d="M35.500 66.500H42V70.500H35.500Z" fill="#d71f26"/><circle cx="50" cy="87.500" r="4" fill="#ffcf1f"/>`,
  // four leaves of it
  goodluck: () => `<circle cx="50" cy="50" r="47" fill="#b8161f"/><g fill="#f6c445">${[0, 90, 180, 270].map((t) => `<path transform="rotate(${t + 45} 50 48)" d="M50 46C38 38 35 26 42 20C46 17 50 20 50 24C50 20 54 17 58 20C65 26 62 38 50 46Z"/>`).join('')}</g><path d="M50 48C52 64 56 74 66 82" stroke="#f6c445" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="50" cy="48" r="3.600" fill="#b8161f"/>`,
};

// ------------------------------------------------------------------ the names, each with its mark at its head: 1000 x 240
const withMark = (c, words) => `<svg x="0" y="4" width="232" height="232" viewBox="0 0 100 100">${MARK[c]()}</svg>${words}`;
const NAME = {
  boilmax: () => withMark('boilmax', `<g>${say('Boil', 262, 178, 170, 'Archivo', '#ffffff', { w: 330, skew: 12, line: '#c81e1e', lw: 34 })}${say('Max', 596, 178, 170, 'Archivo', '#ffc21a', { w: 350, skew: 12, line: '#c81e1e', lw: 34 })}${say('Boil', 262, 178, 170, 'Archivo', '#ffffff', { w: 330, skew: 12 })}</g>`),
  subtotal: () => withMark('subtotal', `${say('Sub', 262, 158, 168, 'Jakarta', '#27408b', { wt: 800, w: 292 })}${say('total', 560, 158, 168, 'Jakarta', '#c9203c', { wt: 800, w: 400 })}<path d="M560 192H960M560 212H960" stroke="#27408b" stroke-width="9"/>`),
  snail: () => withMark('snail', `${say('Snail', 264, 184, 196, 'Jakarta', '#d81f26', { wt: 800, w: 560, ls: 2 })}`),
  onestar: () => withMark('onestar', `${say('ONE STAR', 262, 176, 158, 'Playfair', '#1d4fa8', { wt: 900, w: 720 })}`),
  bushcat: () => withMark('bushcat', `${say('BUSH', 268, 192, 200, 'Anton', '#ffffff', { w: 318 })}${say('CAT', 618, 192, 200, 'Anton', '#ffd84a', { w: 250 })}`),
  allegedly: () => withMark('allegedly', `${say('\u201cAllegedly\u201d', 258, 168, 158, 'Playfair', '#ffffff', { wt: 800, w: 730, skew: 9 })}`),
  skimps: () => withMark('skimps', `${say('SKIMP', 264, 186, 180, 'Slab', '#ffffff', { w: 560 })}${say('s', 834, 186, 110, 'Slab', '#ffffff', { w: 70 })}`),
  petrosorry: () => withMark('petrosorry', `${say('Petro', 258, 170, 148, 'Grotesk', '#ffffff', { wt: 700, w: 350 })}${say('sorry', 618, 170, 148, 'Brush', '#ffffff', { w: 330 })}`),
  gulp: () => withMark('gulp', `${say('GULP', 264, 196, 212, 'Archivo', '#0b2f6e', { w: 600 })}<path d="M880 60C900 96 900 140 880 184M916 40C946 92 946 152 916 204" stroke="#0b2f6e" stroke-width="13" fill="none" stroke-linecap="round"/>`),
  zzzen: () => withMark('zzzen', `${say('z', 262, 182, 118, 'Archivo', '#13753a')}${say('z', 340, 182, 152, 'Archivo', '#13753a')}${say('z', 440, 182, 190, 'Archivo', '#13753a')}${say('en', 566, 182, 190, 'Archivo', '#22262b')}`),
  topup: () => withMark('topup', `${say('Top', 262, 178, 178, 'Archivo', '#ffffff', { w: 322 })}${say('Up', 612, 150, 178, 'Archivo', '#ffcf1f', { w: 222 })}<path d="M880 176V82M846 114L880 76L914 114" stroke="#ffcf1f" stroke-width="22" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`),
  goodluck: () => withMark('goodluck', `${say('Good Luck', 262, 172, 150, 'Slab', '#f6c445', { w: 700 })}`),
};

// ------------------------------------------------------------------ the shops: 496 x 112, lettering on clear
const SHOP_NAME = { boilmax: ['MaxiMart', 'Archivo', '#ffffff'], subtotal: ['Plus VAT', 'Jakarta', '#27408b'], snail: ['Slow Food', 'Brush', '#d81f26'], onestar: ['The Complaints Desk', 'Playfair', '#1d4fa8'], bushcat: ['Cat Nap Café', 'Brush', '#ffffff'], allegedly: ['Shop*', 'Playfair', '#ffffff'],
  skimps: ['Half Loaf', 'Slab', '#ffffff'], petrosorry: ['Sorry, Closed', 'Grotesk', '#ffffff'], gulp: ['Chop & Gulp', 'Archivo', '#0b2f6e'], zzzen: ['Snooze Bar', 'Jakarta', '#13753a'], topup: ['Credit & Achumɔ', 'Anton', '#ffffff'], goodluck: ['Try Your Luck', 'Slab', '#f6c445'] };
const shop = (c) => { const [t, f, ink] = SHOP_NAME[c]; return say(t, 248, 82, 76, f, ink, { at: 'middle', wt: 800, ...(t.length > 9 ? { w: 476 } : {}) }); };
const small = (t, more = '') => `<rect x="2" y="2" width="492" height="108" rx="10" fill="#1d3f8f"/><rect x="9" y="9" width="478" height="94" rx="6" fill="none" stroke="#fff" stroke-width="4"/>${say(t, 248, 79, 66, 'Jakarta', '#ffffff', { at: 'middle', wt: 800 })}${more}`;

// ------------------------------------------------------------------ figures of light, seven bars each
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function led(t, x, y, h, on, off) {
  const w = h * 0.54, b = h * 0.12, g = h * 0.02, hh = h / 2; let out = '', at = x;
  const bar = (x0, y0, x1, y1) => { const v = x0 === x1, r = b / 2; return v ? `M${x0} ${y0 + g}l${r} ${r}V${y1 - g - r}l${-r} ${r}l${-r} ${-r}V${y0 + g + r}Z` : `M${x0 + g} ${y0}l${r} ${-r}H${x1 - g - r}l${r} ${r}l${-r} ${r}H${x0 + g + r}Z`; };
  for (const ch of t) {
    if (ch === '.') { out += `<circle cx="${at + b * 0.4}" cy="${y + h - b * 0.5}" r="${b * 0.62}" fill="${on}"/>`; at += b * 1.7; continue; }
    const q = { a: [0, 0, w, 0], b: [w, 0, w, hh], c: [w, hh, w, h], d: [0, h, w, h], e: [0, hh, 0, h], f: [0, 0, 0, hh], g: [0, hh, w, hh] };
    for (const [k, [a, b0, c, d]] of Object.entries(q)) out += `<path d="${bar(at + a, y + b0, at + c, y + d)}" fill="${SEG[ch].includes(k) ? on : off}"/>`;
    at += w + b * 1.9;
  }
  return `<g transform="translate(${x} ${y}) skewX(-5) translate(${-x} ${-y})">${out}</g>`;
}
const PRICES = [['SUPER', '14.87'], ['DIESEL', '15.49'], ['V-MAX', '16.99']];
const price = (on, off, ink) => `<rect width="496" height="496" fill="#101215"/>${PRICES.map(([n, v], k) => { const y = 12 + k * 162; return `<rect x="10" y="${y}" width="476" height="148" rx="8" fill="#050607" stroke="#2c3036" stroke-width="3"/>${say(n, 26, y + 38, 31, 'Jakarta', ink, { wt: 800 })}${led(v, 176, y + 30, 86, on, off)}${say('₵ / LITRE', 26, y + 126, 20, 'Jakarta', '#8b929b', { wt: 700 })}`; }).join('')}`;

/** the notices on a column: no smoking, engine off, no phones, and how to get help */
const notices = () => {
  const ban = (x, y, pic) => `<g transform="translate(${x} ${y})"><circle r="74" fill="#fff" stroke="#d0121b" stroke-width="17"/>${pic}<path d="M-50 -50L50 50" stroke="#d0121b" stroke-width="15"/></g>`;
  return `<rect width="496" height="496" rx="14" fill="#f5f5f2"/><rect x="8" y="8" width="480" height="480" rx="10" fill="none" stroke="#d0121b" stroke-width="7"/>
  ${ban(128, 118, '<path d="M-44 8H30V22H-44ZM34 8H44V22H34Z" fill="#222"/><path d="M40 0C40 -14 26 -12 28 -26" stroke="#222" stroke-width="6" fill="none"/>')}${ban(368, 118, '<rect x="-20" y="-42" width="40" height="84" rx="7" fill="#222"/><rect x="-14" y="-32" width="28" height="48" fill="#fff"/>')}
  ${say('SWITCH OFF ENGINE', 248, 268, 42, 'Jakarta', '#d0121b', { at: 'middle', wt: 800, w: 420 })}<path d="M36 290H460" stroke="#999" stroke-width="3"/>${say('NO SMOKING · NO PHONES', 248, 332, 30, 'Jakarta', '#222', { at: 'middle', wt: 700, w: 410 })}${say('Stay with your vehicle', 248, 372, 28, 'Jakarta', '#444', { at: 'middle', wt: 600 })}
  <rect x="26" y="394" width="444" height="78" rx="8" fill="#d0121b"/>${say('FIRE  192', 248, 450, 50, 'Archivo', '#fff', { at: 'middle', w: 320 })}`;
};
/** a pump's own face (wasm/accra-fuel): the readouts, the keys, the card's slot, and under them the grades. 496 x 496: laid on its console */
const pumpFace = () => `<rect width="496" height="496" fill="#191b1e"/><rect x="14" y="12" width="468" height="238" rx="10" fill="#0c0d0f" stroke="#34383e" stroke-width="4"/>
  ${[['AMOUNT  ₵', '200.00'], ['LITRES', '13.45']].map(([n, v], k) => `<rect x="30" y="${26 + k * 84}" width="436" height="74" rx="5" fill="#b9c6ae"/>${say(n, 42, 50 + k * 84, 17, 'Jakarta', '#2b3129', { wt: 800 })}${led(v, v.length > 5 ? 226 : 268, 38 + k * 84, 50, '#20251f', '#aab79f')}`).join('')}
  <rect x="150" y="196" width="316" height="44" rx="4" fill="#b9c6ae"/>${say('₵ / LITRE', 42, 226, 17, 'Jakarta', '#cfd4da', { wt: 700 })}${led('14.87', 314, 203, 30, '#20251f', '#aab79f')}
  <rect x="26" y="272" width="176" height="206" rx="8" fill="#2a2e33"/>${Array.from({ length: 12 }, (_, k) => { const t = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'][k], x = 40 + (k % 3) * 51, y = 286 + Math.floor(k / 3) * 46; return `<rect x="${x}" y="${y}" width="44" height="39" rx="5" fill="${t === 'C' ? '#c23a2c' : t === 'OK' ? '#2f8f4a' : '#d9dcdf'}"/>${say(t, x + 22, y + 28, 23, 'Jakarta', t === 'C' || t === 'OK' ? '#fff' : '#22262b', { at: 'middle', wt: 800 })}`; }).join('')}
  <rect x="222" y="272" width="140" height="120" rx="8" fill="#2a2e33"/><rect x="238" y="322" width="108" height="9" rx="4" fill="#050607"/>${say('CARD', 292, 302, 21, 'Jakarta', '#dfe3e7', { at: 'middle', wt: 800 })}<rect x="250" y="340" width="84" height="38" rx="4" fill="#4b5158"/><circle cx="430" cy="332" r="46" fill="#ffcf1f"/><circle cx="430" cy="332" r="31" fill="#c9181e" stroke="#8d0f14" stroke-width="4"/>${say('STOP', 430, 340, 20, 'Jakarta', '#fff', { at: 'middle', wt: 800 })}
  <rect x="222" y="408" width="260" height="70" rx="6" fill="#f1f1ee"/>${say('0 – 10 bar', 236, 436, 20, 'Jakarta', '#333', { wt: 700 })}${say('Checked 11/26', 236, 464, 20, 'Jakarta', '#8a2a20', { wt: 700 })}<path d="M390 418H468V468H390Z" fill="#dcdcd6" stroke="#777" stroke-width="2"/><path d="M398 426v34M404 426v34M411 426v34M415 426v34M423 426v34M429 426v34M437 426v34M442 426v34M449 426v34M458 426v34" stroke="#222" stroke-width="3"/>`;

const art = {
  ...Object.fromEntries(COMPANIES.flatMap((c) => [[`${c}-mark`, [100, 100, MARK[c]]], [`${c}-name`, [1000, 240, NAME[c]]], [`${c}-shop`, [496, 112, () => shop(c)]]])),
  'price-red': [496, 496, () => price('#ff3a22', '#23100e', '#f4f5f6')], 'price-white': [496, 496, () => price('#eaf3ff', '#15181c', '#f4f5f6')], notices: [496, 496, notices], 'pump-face': [496, 496, pumpFace],
  entry: [496, 112, () => small('ENTRY', '<path d="M30 56H84M66 38L86 56L66 74" stroke="#fff" stroke-width="10" fill="none"/>')], exit: [496, 112, () => small('EXIT', '<path d="M412 56H466M448 38L468 56L448 74" stroke="#fff" stroke-width="10" fill="none"/>')],
  service: [496, 112, () => small('SERVICE BAY')], air: [496, 112, () => small('AIR  ·  WATER')],
};

const svgs = Object.entries(DRAWINGS).map(([id, [cell, x0, y0, x1, y1]]) => {
  const [cw, ch] = cellSize(cell), k = cell < 16 ? cell : cell - 16, cx = cell < 16 ? (k % 4) * cw : (k % 2) * cw, cy = cell < 16 ? (k >> 2) * ch : 2048 + (k >> 1) * ch, [w, h, draw] = art[id];
  return `<svg x="${cx + x0}" y="${cy + y0}" width="${x1 - x0}" height="${y1 - y0}" viewBox="0 0 ${w} ${h}">${draw()}</svg>`;
}).join('\n');
const html = `<!doctype html><meta charset="utf-8"><style>${css} body{margin:0;background:transparent}</style><svg xmlns="http://www.w3.org/2000/svg" width="2048" height="4096" style="display:block">${svgs}</svg>`;
const dir = mkdtempSync(join(tmpdir(), 'fuel-signs-')), png = arg('png') ?? join(dir, 'sheet.png');
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 2048, height: 4096 } });
await page.setContent(html); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: png, omitBackground: true }); await b.close();
if (!process.argv.includes('--only-png')) {
  const out = `${ROOT}public/textures/fuel-signs.ktx2`;
  execFileSync(`${ROOT}pipeline/cache/tools/basis_universal/bin/basisu`, ['-ktx2', '-mipmap', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.0', '-output_file', out, png], { stdio: 'ignore' });
  console.log(`fuel-signs.ktx2: ${(readFileSync(out).length / 1e6).toFixed(2)} MB`);
}
writeFileSync(join(dir, 'sheet.html'), html);
console.log(png);
