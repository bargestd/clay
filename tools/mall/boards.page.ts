// The mall's boards painted (tools/mall/boards.mjs runs this in the playground's page): the shops' names, the strips over their shelves, the menus, the
// aisles, the cinema's; and the shops' posters, each a picture of its own made from a brief (tools/mall/ads.py), fitted here into its place.
import * as THREE from 'three';
import shops from '../../src/mall/shops.json';

const AISLES = ['Rice & Oil', 'Tins & Tomato', 'Breakfast', 'Snacks', 'Drinks', 'Baby & Bath', 'Soap & Wash', 'Baking & Spice'];
/** a shop's menu: what it sells and for how many cedis */
const MENUS: Record<string, [string, number][]> = {
  '29A': [['Nation Bucket', 145], ['Two Piece & Regret', 58], ['Spicy Parliament', 72], ['Wing Commander', 49], ['Coleslaw (why?)', 15]],
  '29B': [['Margherita', 85], ['Chichinga Supreme', 110], ['Pineapple, sorry', 95], ['Kelewele Crust', 105], ['By the slice', 18]],
  '30-31': [['Jollof (correct)', 95], ['Banku & Tilapia', 140], ['Royal Fufu', 120], ['Goat Light Soup', 115], ['Table water', 45]],
  '32': [['Croissant-ish', 28], ['Pain au Cocoa', 32], ['Meat pie, chic', 25], ['Baguette, tall', 22], ['Le Coffee', 35]],
  '33': [['The Late One', 99], ['The Later One', 119], ['Cold on Arrival', 79], ['Extra Shito', 12], ['Apology Bread', 0]],
  '35': [['Not Wings', 52], ['Still Not Wings', 64], ['Thigh Society', 68], ['Drum Major', 59], ['Bun, empty', 14]],
  '62-64': [['Quarter & Shito', 62], ['Half & Shito', 108], ['Whole & Shito', 199], ['Just Shito', 20], ['Chips (& Shito)', 28]],
  '65': [['The Regret', 78], ['Double Regret', 112], ['Pizza Burger', 98], ['Fries', 26], ['Antacid', 5]],
  '68A': [['Our Own Bean Bar', 60], ['Same, imported', 180], ['Hot Cocoa', 38], ['Truffle x6', 125], ['Smell the pod', 0]],
  '68B': [['Perhaps the Fish', 165], ['Possibly Steak', 210], ['Soup, we think', 85], ['Dessert, if any', 70], ['The Bill', 999]],
  '140': [['The Queenmother', 88], ['Kingmaker, double', 124], ['The Destooler', 99], ['Royal Fries', 28], ['Libation (cola)', 18]],
  '69/70': [['Chale Latte', 34], ['Flat Tyre', 32], ['Trotro Espresso', 22], ['Iced Harmattan', 38], ['Just Milo', 25]],
};
/** the kiosks (wasm/accra-mall kiosk.rs), in its order: name, what they say, paper, ink, letters */
const KIOSKS: [string, string, string, string, string][] = [['Beat Face', 'Five minutes. New person.', '#123c2c', '#b8f5cf', 'CaveatBrush'], ['Case Closed', 'Covers for phones you will drop', '#101c4a', '#a9cbff', 'ArchivoBlack'], ['African Star', 'Hold one. Put it back.', '#f4f3ef', '#17181c', 'PlusJakartaSans'], ['Eau My', 'Smell expensive', '#17141a', '#e9c27c', 'PlayfairDisplay'], ['Quiet Please', 'Toys and books, in that order', '#f4a91f', '#3a1c08', 'AlfaSlabOne'], ['Loud & Wrong', 'Your neighbours will know the words', '#1b1a1d', '#ff8a4c', 'ArchivoBlack']];
/** the bank's own (wasm/accra-mall bank.rs): its counters from 1200, then the hall's signs, and what a cash machine shows */
const COUNTERS: [string, string][] = [['Deposits', 'We are very quick at these'], ['Withdrawals', 'Kindly state your reasons'], ['Enquiries', 'About other enquiries'], ['Bulk cash', 'Bring your own bag'], ['Position closed', 'Try the next one'], ['Position closed', 'Try the previous one']];
const SIGNS: [string, string][] = [['Customer service', 'Please sit. It will be a while.'], ['Queue starts here', 'And here. And there.'], ['Branch manager', 'By appointment, or by uncle']];
function bankBoard(g: CanvasRenderingContext2D, id: number, w: number, h: number): void {
  const red = '#6b1d2a', cream = '#fbeed3', gold = '#d9a441', serif = 'PlayfairDisplay', body = 'PlusJakartaSans', say = (t: string, x: number, y: number, px: number, most: number, c: string, face = body, weight = 700): void => { g.fillStyle = c; fitText(g, t, (p) => `${weight} ${p}px ${face}`, px, most); g.fillText(t, x, y); };
  g.fillStyle = red; g.fillRect(0, 0, w, h); g.textAlign = 'left';
  if (id < 1206) { const k = id - 1200, shut = k > 3; if (shut) { g.fillStyle = '#26262a'; g.fillRect(0, 0, w, h); } g.fillStyle = shut ? '#3a3a40' : gold; g.fillRect(0, 0, h * 0.92, h); g.textAlign = 'center'; say(String(k + 1), h * 0.46, h / 2 + 4, 96, h, shut ? '#8d8d94' : red, serif, 900); g.textAlign = 'left'; say(COUNTERS[k][0], h * 0.92 + 24, h * 0.4, 46, w - h * 0.92 - 44, shut ? '#b9b9bf' : cream); say(COUNTERS[k][1], h * 0.92 + 25, h * 0.75, 22, w - h * 0.92 - 44, shut ? '#8d8d94' : '#e9c987', body, 500); }
  else if (id < 1213) { const [a, b] = SIGNS[id - 1210]; g.fillStyle = gold; g.fillRect(0, h - 7, w, 7); say(a, 26, h * 0.4, 52, w - 52, cream, serif, 800); say(b, 27, h * 0.76, 22, w - 54, '#e9c987', body, 500); }
  else if (id === 1213) { g.fillStyle = '#0a0d12'; g.fillRect(0, 0, w, h); g.fillStyle = red; g.fillRect(0, 0, w, 34); say('Now serving', 20, 18, 20, 200, cream); g.textAlign = 'right'; say('Your ticket', w - 20, 18, 20, 200, cream); g.textAlign = 'left'; say('A 017', 20, 84, 76, 300, '#ffc24d', 'SpaceGrotesk'); g.textAlign = 'right'; say('A 893', w - 20, 84, 50, 220, '#7f8894', 'SpaceGrotesk'); }
  else if (id === 1214) { g.textAlign = 'center'; say('Last National Bank', w / 2, h * 0.4, 56, w - 50, cream, serif, 800); say('Cash at any hour, less the charge', w / 2, h * 0.78, 23, w - 60, '#e9c987', body, 600); }
  else {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#f7efe0'); sky.addColorStop(1, '#e6d5b8'); g.fillStyle = sky; g.fillRect(0, 0, w, h); g.fillStyle = red; g.fillRect(0, 0, w, 74); g.fillStyle = gold; g.fillRect(0, 74, w, 5); say('Last National Bank', 24, 39, 38, w - 48, cream, serif, 800);
    say('Please insert your card', 24, 124, 37, w - 48, '#33191d', body, 800); say('We already know your balance.', 24, 168, 25, w - 48, '#7a5a52', body, 500);
    ([['Withdraw', '₵5.00'], ['Balance', '₵10.00'], ['Regret', '₵20.00']] as const).forEach(([a, b], k) => { const y = 206 + k * 74; g.fillStyle = red; g.beginPath(); g.roundRect(24, y, w - 48, 60, 10); g.fill(); g.textAlign = 'left'; say(a, 46, y + 32, 31, 260, cream); g.textAlign = 'right'; say(b, w - 46, y + 32, 29, 160, gold); g.textAlign = 'left'; });
  }
}
/** the bureau that changes money (bank.rs `forex`): the day's rates, then its three places. Invented rates: they buy low, they sell high */
const RATES: [string, string, string, string][] = [['USD', 'US dollar', '10.40', '14.90'], ['GBP', 'Pound sterling', '13.10', '18.75'], ['EUR', 'Euro', '11.60', '16.80'], ['CFA', 'CFA franc, 1000', '17.20', '25.50'], ['NGN', 'Naira, 1000', '6.10', '9.95']];
const PLACES: [string, string][] = [['We buy', 'At a price you will remember'], ['We sell', 'At a price you will not forget'], ['Back later', 'Later than that']];
function bureauBoard(g: CanvasRenderingContext2D, id: number, w: number, h: number, s: { name: string; slogan: string; bg: string; fg: string; accent: string }): void {
  const body = 'PlusJakartaSans', mono = 'SpaceGrotesk', say = (t: string, x: number, y: number, px: number, most: number, c: string, face = body, weight = 700, to: CanvasTextAlign = 'left'): void => { g.textAlign = to; g.fillStyle = c; fitText(g, t, (p) => `${weight} ${p}px ${face}`, px, most); g.fillText(t, x, y); };
  if (id > 1220) { const k = id - 1221, shut = k === 2; g.fillStyle = shut ? '#26262a' : s.bg; g.fillRect(0, 0, w, h); g.fillStyle = shut ? '#3a3a40' : s.accent; g.fillRect(0, 0, h * 0.92, h); say(String(k + 1), h * 0.46, h / 2 + 4, 96, h, shut ? '#8d8d94' : s.bg, mono, 800, 'center'); say(PLACES[k][0], h * 0.92 + 24, h * 0.4, 46, w - h * 0.92 - 44, shut ? '#b9b9bf' : '#fff'); say(PLACES[k][1], h * 0.92 + 25, h * 0.75, 22, w - h * 0.92 - 44, shut ? '#8d8d94' : s.fg, body, 500); return; }
  g.fillStyle = '#07130c'; g.fillRect(0, 0, w, h); g.fillStyle = s.bg; g.fillRect(0, 0, w, 86); g.fillStyle = s.accent; g.fillRect(0, 86, w, 5); say(s.name, 34, 45, 50, 380, s.accent, mono, 800); say(s.slogan, w - 34, 47, 25, 500, s.fg, body, 600, 'right');
  say('Today, so far', 34, 120, 23, 400, '#7fa38e', body, 600); say('We buy ₵', 706, 120, 23, 220, '#7fa38e', body, 600, 'right'); say('We sell ₵', w - 34, 120, 23, 220, '#7fa38e', body, 600, 'right');
  RATES.forEach(([c, n, buy, sell], i) => { const y = 176 + i * 68; g.fillStyle = i % 2 ? '#07130c' : '#0d2116'; g.fillRect(16, y - 32, w - 32, 64); say(c, 34, y + 2, 46, 130, '#fff', mono, 700); say(n, 178, y + 3, 27, 300, '#a9c4b4', body, 500); say(buy, 706, y + 2, 50, 220, '#5df08e', mono, 700, 'right'); say(sell, w - 34, y + 2, 50, 220, '#ffb13b', mono, 700, 'right'); });
}
export const FACES: Record<string, string> = { heavy: 'ArchivoBlack', italic: 'PlusJakartaSans', round: 'PlusJakartaSans', thin: 'PlusJakartaSans', serif: 'PlayfairDisplay', slab: 'AlfaSlabOne', script: 'CaveatBrush', mono: 'SpaceGrotesk', tall: 'Anton', poster: 'BebasNeue', comic: 'Bangers', marker: 'PermanentMarker', lean: 'NotoSerifDisplay', plain: 'PlusJakartaSans' };
export const FILES: Record<string, string> = { ArchivoBlack: 'ArchivoBlack-Regular', PlusJakartaSans: 'PlusJakartaSans-VariableFont_wght', PlayfairDisplay: 'PlayfairDisplay-VariableFont_wght', AlfaSlabOne: 'AlfaSlabOne-Regular', CaveatBrush: 'CaveatBrush-Regular', SpaceGrotesk: 'SpaceGrotesk-VariableFont_wght', Anton: 'Anton-Regular', BebasNeue: 'BebasNeue-Regular', Bangers: 'Bangers-Regular', PermanentMarker: 'PermanentMarker-Regular', NotoSerifDisplay: 'NotoSerifDisplay-Italic-VariableFont_wdth,wght' };
/** posters that came with a strip of wall or a rough paper edge round them: drawn this much larger, the edge falls outside */
const TRIM: Record<number, number> = { 447: 1.07, 451: 1.05, 501: 1.05, 538: 1.09 };
/** the two strips over a trade's shelves */
const HEADS: [RegExp, [string, string]][] = [
  [/sports/, ['Run from it', 'New season, same knees']],
  [/photo/, ['Prints while you wait', 'Frames & albums']],
  [/souvenirs/, ['Carved this morning', 'Kente, probably']],
  [/appliances/, ['Keeps cold till the lights return', 'Generator sold separately']],
  [/^electronics/, ['Bigger than your wall', 'Cables. So many cables']],
  [/tailoring/, ['Fine cloth', 'Collected late']],
  [/toys/, ['Loud toys', 'Louder toys']],
  [/jewellery/, ['Gold', 'Also gold']],
  [/accessories/, ['Sparkle, briefly', 'Bags & bangles']],
  [/watches/, ['On my way', 'Five minutes']],
  [/books/, ['Set books', 'Books you will finish']],
  [/decor/, ['Lamps for looking at', 'Cushions, more']],
  [/homeware/, ['Pots that outlive you', 'Best plates']],
  [/pharmacy|clinic/, ['Prescriptions', 'Vitamins & hope']],
  [/beds/, ['Firm', 'Firmer']],
  [/bank|forex/, ['Next customer', 'Position closed']],
  [/bags/, ['Leather', 'Leather-ish']],
  [/family|trainers/, ['All sizes, some days', 'Was more, now less']],
  [/^shoes/, ['Try the left one', 'School & Sunday']],
  [/perfume/, ['For him, for her, for the room', 'New noses']],
  [/make-up|lashes/, ['Every shade', 'Try it on']],
  [/cosmetics/, ['From leaves', 'Also from leaves']],
  [/wigs|salon/, ['Lace, braids, bobs', 'Wash day everyday']],
  [/^wax print$/, ['New prints', 'Funeral, wedding, Friday']],
  [/empty/, ['Soon', 'Very soon']],
  [/menswear|shirts/, ['Sharp', 'Sharper']],
  [/jeans/, ['Slim, slimmer, ow', 'Straight leg, bent story']],
  [/fashion/, ['New in', 'Newer in']],
  [/./, ['New in', 'Trade in, trade up']],
];
/** a wall drawn by hand: what the place cooks, its words between, in ink and the shop's own two colours */
function mural(g: CanvasRenderingContext2D, w: number, h: number, s: (typeof shops)[number], menu: [string, number][], seed: number): void {
  let q = seed * 7919; const rnd = (): number => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; };
  const ink = '#26211f', a = s.bg === '#f5ebe0' || s.bg === '#f4f1de' || s.bg === '#ffd23f' ? s.accent : s.bg, b = s.accent === a || lum(s.accent) > 0.45 ? '#c2701c' : s.accent, t = s.trade;
  g.fillStyle = '#ded6c6'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.lineWidth = 2.6;
  const line = (p: number[][], close = false): void => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); }, disc = (x: number, y: number, r: number, c?: string): void => { g.beginPath(); g.arc(x, y, r, 0, 7); if (c) { g.fillStyle = c; g.fill(); } g.stroke(); }, blob = (c: string): void => { g.fillStyle = c; g.fill(); g.stroke(); };
  const DRAW: Record<string, () => void> = {
    slice: () => { line([[-34, -34], [34, -34], [0, 46]], true); blob('#f2c14e'); g.beginPath(); g.moveTo(-40, -34); g.bezierCurveTo(-42, -54, 42, -54, 40, -34); g.closePath(); blob('#c98a3d'); for (const [x, y] of [[-14, -18], [12, -14], [-1, 8]]) disc(x, y, 8, '#c0392b'); line([[18, -28], [22, -24]]); g.stroke(); },
    pie: () => { disc(0, 0, 44, '#c98a3d'); disc(0, 0, 36, '#f2c14e'); for (let i = 0; i < 7; i++) disc(Math.cos(i * 2.4) * (8 + i * 2.6), Math.sin(i * 2.4) * (8 + i * 2.6), 6.5, '#c0392b'); for (let i = 0; i < 4; i++) { const e = (i * Math.PI) / 4; line([[Math.cos(e) * -44, Math.sin(e) * -44], [Math.cos(e) * 44, Math.sin(e) * 44]]); g.stroke(); } },
    drum: () => { g.rotate(0.6); g.beginPath(); g.ellipse(0, -14, 25, 32, 0, 0, 7); blob('#c9762f'); line([[-6, 16], [-5, 40], [-11, 46], [-4, 52], [0, 47], [4, 52], [11, 46], [5, 40], [6, 16]], true); blob('#fff'); line([[-12, -24], [-8, -32], [2, -35]]); g.stroke(); },
    burger: () => { g.beginPath(); g.moveTo(-40, -6); g.bezierCurveTo(-40, -48, 40, -48, 40, -6); g.closePath(); blob('#d9943f'); g.beginPath(); g.moveTo(-42, 0); for (let i = 0; i < 7; i++) g.quadraticCurveTo(-36 + i * 12, i % 2 ? -6 : 14, -30 + i * 12, 3); g.stroke(); line([[-40, 8], [40, 8], [38, 19], [-38, 19]], true); blob('#6b3a21'); line([[-40, 25], [40, 25], [34, 42], [-34, 42]], true); blob('#d9943f'); for (const [x, y] of [[-16, -24], [2, -30], [18, -21], [-3, -17]]) { line([[x, y], [x + 4, y + 2]]); g.stroke(); } },
    cup: () => { line([[-22, -30], [22, -30], [16, 44], [-16, 44]], true); blob(a); line([[-26, -38], [26, -38], [26, -30], [-26, -30]], true); blob('#fff'); line([[4, -38], [10, -62], [20, -64]]); g.stroke(); line([[-19, -6], [19, -6], [18, 14], [-18, 14]], true); blob('#fff'); },
    mug: () => { line([[-30, -14], [26, -14], [20, 34], [-24, 34]], true); blob(a); g.beginPath(); g.arc(28, 6, 12, -1.5, 1.6); g.stroke(); for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * 13 - 2, -22); g.bezierCurveTo(i * 13 + 8, -32, i * 13 - 12, -38, i * 13, -50); g.stroke(); } },
    croissant: () => { g.beginPath(); g.moveTo(-46, 20); g.bezierCurveTo(-40, -44, 40, -44, 46, 20); g.bezierCurveTo(26, 0, -26, 0, -46, 20); blob('#d9943f'); for (const x of [-24, -9, 9, 24]) { line([[x, 3], [x * 1.25, -24 + Math.abs(x) * 0.35]]); g.stroke(); } },
    bean: () => { g.rotate(0.5); g.beginPath(); g.ellipse(0, 0, 17, 25, 0, 0, 7); blob('#6b3a21'); g.beginPath(); g.moveTo(0, -24); g.bezierCurveTo(12, -8, -12, 8, 0, 24); g.stroke(); },
    pod: () => { g.rotate(0.4); g.beginPath(); g.ellipse(0, 0, 24, 48, 0, 0, 7); blob('#c96a2b'); for (const x of [-12, 0, 12]) { g.beginPath(); g.ellipse(0, 0, Math.abs(x) + 0.1, 46, 0, x < 0 ? 1.57 : -1.57, x < 0 ? 4.71 : 1.57); g.stroke(); } },
    chilli: () => { g.beginPath(); g.moveTo(-32, -18); g.bezierCurveTo(-8, -34, 24, -6, 40, 28); g.bezierCurveTo(8, 18, -26, 12, -32, -18); blob('#c0392b'); g.beginPath(); g.moveTo(-32, -18); g.quadraticCurveTo(-42, -26, -40, -36); g.stroke(); },
    tomato: () => { disc(0, 4, 25, '#c0392b'); for (let i = 0; i < 5; i++) { const e = -1.57 + (i - 2) * 0.6; line([[0, -18], [Math.cos(e) * 17, -18 + Math.sin(e) * 13 + 6]]); g.stroke(); } },
    leaf: () => { g.beginPath(); g.moveTo(-30, 18); g.bezierCurveTo(-24, -26, 14, -28, 32, -22); g.bezierCurveTo(28, 10, 0, 26, -30, 18); blob('#5f8f3e'); line([[-38, 26], [18, -12]]); g.stroke(); },
    fish: () => { g.beginPath(); g.moveTo(-40, 0); g.bezierCurveTo(-16, -30, 22, -24, 34, 0); g.bezierCurveTo(22, 24, -16, 30, -40, 0); blob(b); line([[32, 0], [52, -17], [48, 0], [52, 17]], true); blob(b); disc(-24, -5, 3, '#fff'); for (const x of [-6, 8]) { g.beginPath(); g.arc(x, 0, 10, -1, 1); g.stroke(); } },
    pot: () => { line([[-34, -12], [34, -12], [26, 34], [-26, 34]], true); blob('#5b4a42'); line([[-40, -20], [40, -20], [40, -12], [-40, -12]], true); blob('#8a7468'); for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * 15, -28); g.bezierCurveTo(i * 15 + 9, -36, i * 15 - 9, -44, i * 15, -54); g.stroke(); } },
    forks: () => { for (const e of [-0.7, 0.7]) { g.save(); g.rotate(e); line([[0, 46], [0, -12]]); g.lineWidth = 5; g.stroke(); g.lineWidth = 2.6; if (e < 0) { line([[-9, -44], [-9, -18], [9, -18], [9, -44]]); g.stroke(); line([[0, -44], [0, -12]]); g.stroke(); } else { g.beginPath(); g.ellipse(0, -30, 10, 16, 0, 0, 7); blob('#fff'); } g.restore(); } },
    star: () => { const p: number[][] = []; for (let i = 0; i < 10; i++) { const e = (i * Math.PI) / 5 - 1.57, r = i % 2 ? 10 : 24; p.push([Math.cos(e) * r, Math.sin(e) * r]); } line(p, true); blob(b); },
  };
  const own = /pizza/.test(t) && !/burger/.test(t) ? ['slice', 'pie', 'tomato', 'leaf', 'chilli', 'cup', 'forks', 'slice'] : /burger/.test(t) ? ['burger', 'cup', 'slice', 'tomato', 'burger', 'star', 'chilli'] : /chicken/.test(t) ? ['drum', 'cup', 'chilli', 'drum', 'star', 'forks', 'leaf'] : /coffee/.test(t) ? ['mug', 'bean', 'croissant', 'bean', 'mug', 'star'] : /pastr/.test(t) ? ['croissant', 'mug', 'star', 'croissant', 'bean', 'forks'] : /choc/.test(t) ? ['pod', 'mug', 'bean', 'pod', 'star', 'bean'] : ['pot', 'fish', 'chilli', 'forks', 'tomato', 'leaf', 'pot'];
  const hands = ['CaveatBrush', 'PermanentMarker', 'AlfaSlabOne', 'BebasNeue', 'Bangers'], words = [s.name, ...menu.map(([n]) => n)];
  // (words and drawings by turns along two lines, the shop's own name across both in the middle)
  g.textAlign = 'center'; const put = (x: number, y: number, z: number, f: () => void): void => { g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.34); g.scale(z, z); f(); g.restore(); };
  const say = (t: string, x: number, y: number, px: number, most: number, k: number, c: string): void => { g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.14); g.fillStyle = c; fitText(g, t, (p) => `400 ${p}px ${hands[k % hands.length]}`, px, most); g.fillText(t, 0, 0); g.restore(); };
  let d = seed % own.length, n = 1; const draw = (x: number, y: number, z: number): void => put(x, y, z, DRAW[own[d++ % own.length]]);
  for (const side of [0, 1]) { const o = side ? 690 : 0; draw(o + 52, 66, 0.92); say(words[n++ % words.length], o + 180, 62, 42, 146, n + seed, ink); draw(o + 300, 78, 0.82); say(words[n++ % words.length], o + 98, 186, 38, 146, n + seed, side ? b : a); draw(o + 222, 178, 0.98); say(['CHALE!', 'EI!', 'SHARP', 'NYAM', 'SWEET', 'HOT!', 'AH!', 'OKAY'][(seed + side * 3) % 8], o + 291, 192, 32, 66, n + 3, ink); }
  fitText(g, s.name.toUpperCase(), (p) => `400 ${p}px AlfaSlabOne`, 78, 330); g.fillStyle = a; g.fillText(s.name.toUpperCase(), w / 2, 108); g.fillStyle = ink; fitText(g, s.slogan, (p) => `400 ${p}px CaveatBrush`, 38, 320); g.fillText(s.slogan, w / 2, 172); g.strokeStyle = b; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2 - 130, 208); g.bezierCurveTo(w / 2 - 40, 196, w / 2 + 40, 220, w / 2 + 130, 204); g.stroke();
  g.fillStyle = b; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(rnd() * w, rnd() < 0.5 ? 8 + rnd() * 14 : h - 8 - rnd() * 16, 1.5 + rnd() * 3, 0, 7); g.fill(); }
}
// ---- the cinema's: five films (tools/mall/films.mjs, whose stills are on their posters), the halls' numbers, what is on, the snack bar's menu
const FILM: { title: string[]; tag: string; small: string; face: string; a: string; b: string; id: string; rated: string }[] = [
  { id: 'jollof-wars', title: ['JOLLOF', 'WARS'], tag: 'THE RICE STRIKES BACK', small: 'One pot. Two countries. No survivors.', face: '400 %px AlfaSlabOne', a: '#ffc21a', b: '#8a1406', rated: '12' },
  { id: 'dumsor', title: ['DUMSOR'], tag: 'BRING YOUR OWN TORCH', small: 'From the people who promised it was fixed', face: '400 %px BebasNeue', a: '#f2f5ff', b: '#0a1230', rated: '15' },
  { id: 'fast-fufu', title: ['FAST &', 'FUFU'], tag: 'POUND FOR POUND', small: 'He pounds. She drives. Nobody washes the mortar.', face: 'italic 800 %px PlusJakartaSans', a: '#ff5a1f', b: '#1a0d08', rated: '12' },
  { id: 'last-trotro', title: ['The Last', 'Tro-tro'], tag: 'STILL WAITING. IN CINEMAS.', small: 'Winner: Longest Film, 1997', face: '700 %px PlayfairDisplay', a: '#e6e8d4', b: '#26301f', rated: 'PG' },
  { id: 'love-kaneshie', title: ['Love at', 'Kaneshie'], tag: 'FINAL PRICE', small: 'She sold tomatoes. He wanted three.', face: '400 %px CaveatBrush', a: '#ffe0e6', b: '#8c1c44', rated: 'U' },
];
const TIMES = ['10:30  13:00  16:10  19:20', '11:15  14:30  18:00  21:15', '10:00  12:20  17:40  20:50', 'IT IS COMING', '12:00  15:15  18:30  21:00'];
const SNACKS: [string, [string, number][]][] = [['POPCORN', [['Small (large)', 45], ['Large (bucket)', 70], ['Family (bath)', 120], ['Salt, sweet, shito', 5]]], ['DRINKS', [['Sobolo, iced', 25], ['Fizzy, any colour', 22], ['Asaana', 28], ['Water, imported here', 18]]]];
function filmBoard(g: CanvasRenderingContext2D, id: number, w: number, h: number, still: (id: string) => HTMLImageElement): void {
  const body = 'PlusJakartaSans', cover = (im: HTMLImageElement, x: number, y: number, ww: number, hh: number, at = 0.5): void => { const k = Math.max(ww / im.width, hh / im.height), sw = ww / k, sh = hh / k; g.drawImage(im, (im.width - sw) * at, (im.height - sh) / 2, sw, sh, x, y, ww, hh); };
  if (id < 15) {
    const f = FILM[id - 10], face = (p: number): string => f.face.replace('%', String(p)); g.imageSmoothingQuality = 'high'; cover(still(f.id), 0, 0, w, h, [0.5, 0.42, 0.55, 0.5, 0.45][id - 10]);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = mix(f.b, '#ffffff', 0.45); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const l = g.createLinearGradient(0, h * 0.3, 0, h); l.addColorStop(0, `${f.b}00`); l.addColorStop(0.45, `${f.b}cc`); l.addColorStop(1, f.b); g.fillStyle = l; g.fillRect(0, h * 0.3, w, h * 0.7); const t = g.createLinearGradient(0, 0, 0, h * 0.2); t.addColorStop(0, `${f.b}dd`); t.addColorStop(1, `${f.b}00`); g.fillStyle = t; g.fillRect(0, 0, w, h * 0.2);
    g.textAlign = 'center'; g.fillStyle = f.a; const px = Math.min(...f.title.map((s) => fitText(g, s, face, 118, w - 34))), y = h * 0.66 - (f.title.length - 1) * px * 0.42; f.title.forEach((s, i) => { g.font = face(px); g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 14; g.fillText(s, w / 2, y + i * px * 0.92); g.shadowBlur = 0; });
    fitText(g, f.tag, (p) => `800 ${p}px ${body}`, 20, w - 50); g.fillText(f.tag, w / 2, h * 0.835); g.globalAlpha = 0.85; fitText(g, f.small, (p) => `500 ${p}px ${body}`, 14, w - 40); g.fillText(f.small, w / 2, h * 0.88); g.font = `600 8.5px ${body}`; g.globalAlpha = 0.6; g.fillText('GOLDEN FOWL PICTURES  PRESENTS  A CHALE CITY FILM  MUSIC BY THE NEIGHBOURS', w / 2, h * 0.935); g.fillText('CATERING BY AUNTIE  LIGHTS WHEN AVAILABLE', w / 2, h * 0.958); g.globalAlpha = 1; g.strokeStyle = f.a; g.lineWidth = 1.5; g.strokeRect(w - 40, 14, 26, 20); g.font = `800 12px ${body}`; g.fillText(f.rated, w - 27, 25);
  } else if (id < 25) { const k = id - 20, f = FILM[k]; g.fillStyle = '#100c14'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc300'; g.fillRect(0, 0, 124, h); g.fillStyle = '#1a0b2e'; g.textAlign = 'center'; g.font = '900 104px ArchivoBlack'; g.fillText(String(k + 1), 62, h / 2 + 6); g.textAlign = 'left'; g.fillStyle = '#ffe9b0'; const t = f.title.join(' '); fitText(g, t, (p) => `800 ${p}px ${body}`, 46, w - 160); g.fillText(t, 144, 48); g.fillStyle = '#ff8a3c'; fitText(g, TIMES[k], (p) => `600 ${p}px ${body}`, 25, w - 160); g.fillText(TIMES[k], 144, 94); }
  else if (id === 30 || id === 33) {
    const wide = id === 33; g.fillStyle = '#120a1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc300'; g.textAlign = 'left'; g.font = `400 ${wide ? 25 : 42}px AlfaSlabOne`; g.fillText('NOW SHOWING', 18, wide ? 24 : 40); const top = wide ? 46 : 78, each = (h - top - 8) / 5;
    FILM.forEach((f, i) => { const y = top + i * each; cover(still(f.id), 18, y, each * 1.35, each - (wide ? 5 : 10)); g.fillStyle = '#ffe9b0'; const x = 30 + each * 1.35; const t = f.title.join(' '); fitText(g, t, (p) => `800 ${p}px ${body}`, wide ? 17 : 27, wide ? 190 : w - x - 14); if (wide) { g.fillText(t, x, y + each / 2 - 2); g.fillStyle = '#ff8a3c'; g.textAlign = 'right'; g.font = `600 16px ${body}`; g.fillText(TIMES[i], w - 16, y + each / 2 - 2); g.textAlign = 'left'; } else { g.fillText(t, x, y + each * 0.24); g.fillStyle = '#ff8a3c'; TIMES[i].split(/ {2}/).forEach((s, j) => { g.font = `600 18px ${body}`; g.fillText(s, x + (j % 2) * 74, y + each * (0.5 + (j >> 1) * 0.25)); }); } });
  } else { const [head, list] = SNACKS[id - 31]; g.fillStyle = '#2b0d3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc300'; g.fillRect(0, 0, w, 42); g.fillStyle = '#1a0b2e'; g.textAlign = 'left'; g.font = '400 28px AlfaSlabOne'; g.fillText(head, 16, 23); list.forEach(([n, p], j) => { const y = 64 + j * 34; g.textAlign = 'left'; g.fillStyle = '#fff3d6'; g.font = `700 24px ${body}`; g.fillText(n, 16, y); g.textAlign = 'right'; g.fillStyle = '#ffc94d'; g.fillText(`₵${p}`, w - 16, y); }); }
}
export const fitText = (g: CanvasRenderingContext2D, t: string, font: (px: number) => string, px: number, most: number): number => { g.font = font(px); const w = g.measureText(t).width; if (w > most) px *= most / w; g.font = font(px); return px; };
const headsOf = (trade: string): [string, string] => HEADS.find(([t]) => t.test(trade))![1];
const lum = (c: string): number => { const k = new THREE.Color(c); return k.r * 0.3 + k.g * 0.6 + k.b * 0.1; };
const mix = (a: string, b: string, t: number): string => `#${new THREE.Color(a).convertLinearToSRGB().lerp(new THREE.Color(b).convertLinearToSRGB(), t).convertSRGBToLinear().getHexString()}`;

/** `ids`: the boards the mall's rooms hold; the pictures (2048 square) and where each board is: [sheet, x, y, w, h] in parts of one */
export async function paint(ids: number[], side = 2048): Promise<{ sheets: string[]; cells: Record<number, number[]> }> {
  await Promise.all(Object.entries(FILES).map(async ([n, f]) => { const q = new FontFace(n, `url("/__fonts/${encodeURIComponent(f)}.ttf")`, { weight: '200 900' }); document.fonts.add(await q.load()); }));
  // ---- each board's place: rows of one height, sheet after sheet
  const size = (id: number): [number, number] => (id === 1215 ? [512, 436] : id === 1220 ? [1024, 512] : id >= 10 && id < 15 || id === 30 ? [341, 512] : id > 30 && id < 40 ? [512, 192] : id < 100 ? [512, 128] : id < 400 ? [512, 256] : id < 600 ? [512, 682] : id < 800 ? [512, 64] : id < 900 || id >= 1100 ? [512, 128] : [1024, 256]), all = [...new Set(ids)].filter((i) => Number.isFinite(i)).sort((a, b) => size(b)[1] - size(a)[1] || a - b);
  const sheets: HTMLCanvasElement[] = [], cells: Record<number, number[]> = {}; let x = 0, y = 0, row = 0;
  const fresh = (): void => { const c = document.createElement('canvas'); c.width = c.height = side; c.getContext('2d')!.scale(side / 2048, side / 2048); sheets.push(c); x = y = row = 0; }; fresh();
  const fit = fitText;
  const stills = new Map<string, HTMLImageElement>(); if (all.some((i) => i >= 10 && i < 40)) await Promise.all(FILM.map(async (f) => { const im = new Image(); im.src = `/__films/${f.id}.jpg`; await im.decode(); stills.set(f.id, im); }));
  const ads = new Map<number, HTMLImageElement>(); await Promise.all(all.filter((i) => i >= 400 && i < 600).map(async (i) => { const im = new Image(); im.src = `/__ads/${i}.webp`; await im.decode().catch(() => { throw new Error(`no picture for poster ${i}: tools/mall/ads.py has the briefs`); }); ads.set(i, im); }));
  for (const id of all) {
    const [w, h] = size(id); if (x + w > 2048) { x = 0; y += row; row = 0; } if (y + h > 2048) fresh(); row = Math.max(row, h);
    const g = sheets[sheets.length - 1].getContext('2d')!; cells[id] = [sheets.length - 1, (x + 0.75) / 2048, (y + 0.75) / 2048, (w - 1.5) / 2048, (h - 1.5) / 2048];
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.textBaseline = 'middle';
    const s = shops[id % 100], s0 = shops.find((x) => x.id === '39A')!, base = id - (id % 100), own = FACES[s.face] ?? 'PlusJakartaSans', body = 'PlusJakartaSans';
    if (id >= 10 && id < 40) filmBoard(g, id, w, h, (k) => stills.get(k)!);
    else if (id < 100) { g.fillStyle = '#0f6d8f'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd166'; g.fillRect(0, 0, 112, h); g.textAlign = 'center'; g.fillStyle = '#14213d'; g.font = '900 78px ArchivoBlack'; g.fillText(String(id + 1), 56, 70); g.textAlign = 'left'; g.fillStyle = '#fff'; fit(g, AISLES[id], (p) => `800 ${p}px ${body}`, 52, w - 150); g.fillText(AISLES[id], 132, 67); }
    else if (base === 100) {
      g.fillStyle = '#17181c'; g.fillRect(0, 0, w, h); g.fillStyle = s.bg; g.fillRect(0, 0, w, 46); g.fillStyle = s.fg; g.textAlign = 'left'; fit(g, s.name, (p) => `800 ${p}px ${own}`, 29, 205); g.fillText(s.name, 18, 25); g.textAlign = 'right'; fit(g, s.slogan, (p) => `500 ${p}px ${body}`, 17, 250); g.fillText(s.slogan, w - 18, 25);
      (MENUS[s.id] ?? []).forEach(([n, p], j) => { const yy = 70 + j * 39; g.textAlign = 'left'; g.fillStyle = '#f6f2e8'; g.font = `600 25px ${body}`; g.fillText(n, 18, yy); g.textAlign = 'right'; g.fillStyle = '#ffc94d'; g.fillText(p ? `₵${p}` : 'free', w - 18, yy); g.fillStyle = '#34363d'; g.fillRect(18, yy + 18, w - 36, 1); });
    } else if (base < 400) {
      const n = base === 300, [dish, price] = (MENUS[s.id] ?? [['Today only', 9]])[(id >> 1) % 3 % (MENUS[s.id]?.length ?? 1)], paper = n ? s.accent : s.bg, ink = lum(paper) > 0.3 ? '#1b1a1f' : '#fff8e7', words = (n ? `${dish}. ₵${price}.` : s.slogan).split(' '), lines: string[] = [''];
      g.fillStyle = paper; g.fillRect(0, 0, w, h); g.fillStyle = n ? s.bg : s.accent; g.beginPath(); g.arc(w * 0.97, h * 1.02, 88, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#fbf6ea'; g.strokeRect(11, 11, w - 22, h - 22);
      for (const v of words) { if ((lines[lines.length - 1] + v).length > 15) lines.push(''); lines[lines.length - 1] += `${v} `; } g.fillStyle = ink; g.textAlign = 'left'; const px = Math.min(78, 170 / lines.length);
      lines.forEach((l, j) => { g.font = `800 ${px}px ${own}`; g.fillText(l.trim(), 36, h / 2 - 12 + (j - (lines.length - 1) / 2) * px * 1.08, w - 80); }); g.font = `700 19px ${body}`; g.fillText(s.name.toUpperCase(), 36, h - 34);
    } else if (base < 600) { const im = ads.get(id)!, k = Math.max(w / im.width, h / im.height) * (TRIM[id] ?? 1); g.imageSmoothingQuality = 'high'; g.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
    } else if (id >= 1220) bureauBoard(g, id, w, h, s0);
    else if (id >= 1200) bankBoard(g, id, w, h);
    else if (id >= 1100) { const [n, say, bg, fg, face] = KIOSKS[id - 1100]; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; fit(g, n, (p) => `800 ${p}px ${face}`, 74, w - 50); g.fillText(n, w / 2, h / 2 - 10); g.globalAlpha = 0.85; fit(g, say, (p) => `600 ${p}px ${body}`, 19, w - 60); g.fillText(say, w / 2, h - 21); g.globalAlpha = 1; }
    else if (base >= 900) mural(g, w, h, s, MENUS[s.id] ?? [], id);
    else if (base < 800) { const k = base === 700, paper = k ? s.accent : s.bg, dark = lum(paper) > 0.75 ? mix(paper, '#d8cdb8', 0.3) : paper, t = headsOf(s.trade)[+k]; g.fillStyle = dark; g.fillRect(0, 0, w, h); g.fillStyle = lum(dark) > 0.32 ? '#1a191d' : '#fff9ee'; g.textAlign = 'center'; fit(g, t, (p) => `800 ${p}px ${k ? own : body}`, 34, w - 40); g.fillText(t, w / 2, h / 2 + 2); }
    else { g.fillStyle = s.bg; g.fillRect(0, 0, w, h); g.fillStyle = s.fg; g.textAlign = 'center'; fit(g, s.name, (p) => `800 ${p}px ${own}`, 70, w - 60); g.fillText(s.name, w / 2, h / 2 - 8); g.fillStyle = lum(s.accent) - lum(s.bg) > 0.08 || lum(s.bg) - lum(s.accent) > 0.08 ? s.accent : s.fg; fit(g, s.slogan, (p) => `600 ${p}px ${body}`, 18, w - 60); g.fillText(s.slogan, w / 2, h - 22); }
    g.restore(); x += w;
  }
  return { sheets: sheets.map((c) => c.toDataURL('image/png')), cells };
}
