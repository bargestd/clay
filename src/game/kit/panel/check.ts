// What is wrong with a panel, a piece or the theme, and where: for the editor's windows and the checks. (The game itself never needs it.)
import { MENU_SOUNDS } from '../../../sound/menu';
import { tableOf } from '../tables';
import { settingOf } from '../settings';
import { PARAM_BY_KEY } from '../../graph/params';
import { formatName, formula, givenOf, nameKey, textOf, WAYS, type Formula } from './formula';
import { ACTIONS, isMenu, KINDS, movesOf, NARROW, pieceOf, SCREEN_ID, screenOf, STEPS, STRETCHES, PLACES, themeNow, WHENS, type Look, type OwnValue, type Part, type PieceFile, type Rule, type ScreenFile, type Step, type Style, type Theme } from '../screens';

export interface ScreenIssue { at: string; message: string }
const COLOUR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i, NAMED = new Set(['none', 'ink', 'panel', 'soft', 'accent', 'onAccent', 'outline']);
const VALUE = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** what acts by itself: none of these stands in a button */
const ACTS = new Set(['button', 'slider', 'switch', 'choice', 'saves', 'keys', 'input', 'tabs', 'list', 'page']);

const badColour = (c: string | undefined, t: Theme): string | null => {
  if (c === undefined || c === '') return null; const [base, much] = c.trim().split(/\s+/);
  return (COLOUR.test(base) || NAMED.has(base) || Object.hasOwn(t.colours ?? {}, base)) && (much === undefined || /^\d{1,3}%$/.test(much)) ? null : `"${c}" is no colour: #rrggbb, or one of the theme's by its name`;
};
function checkLook(l: Look | undefined, t: Theme, say: (m: string) => void): void { if (!l) return; for (const k of ['bg', 'ink', 'edge'] as const) { const m = badColour(l[k], t); if (m) say(m); } { const m = badColour(l.shadow?.colour, t); if (m) say(m); } }
function checkStyle(s: Style | undefined, t: Theme, say: (m: string) => void, reads: (f: string, what: string) => void): void {
  if (!s) return; checkLook(s, t, say);
  for (const k of ['hover', 'press', 'focus', 'chosen', 'off'] as const) checkLook(s[k], t, say);
  for (const c of s.if ?? []) { reads(c.when, 'the look\'s condition'); checkLook(c.look, t, say); }
}
function checkOwn(list: readonly OwnValue[] | undefined, what: string, say: (m: string) => void): Map<string, OwnValue> {
  const own = new Map<string, OwnValue>();
  for (const v of list ?? []) {
    if (!VALUE.test(v.name)) say(`${what} is named with letters, digits and _, not "${v.name}"`); else if (own.has(v.name)) say(`${what} "${v.name}" is there twice`);
    if (typeof v.value !== (v.kind === 'number' ? 'number' : v.kind === 'yesno' ? 'boolean' : 'string')) say(`${what} "${v.name}" starts as something that is not ${v.kind === 'yesno' ? 'yes or no' : `a ${v.kind}`}`);
    own.set(v.name, v);
  }
  return own;
}
/** the pieces that hold, however deep, the one they are in */
function loops(id: string, parts: readonly Part[] | undefined, seen: string[] = []): boolean {
  return !!parts?.some((p) => (p.kind === 'piece' && p.piece && (p.piece === id || (!seen.includes(p.piece) && loops(id, pieceOf(p.piece)?.parts, [...seen, p.piece])))) || loops(id, p.parts, seen) || loops(id, p.empty, seen));
}

interface Of { parts: Part[]; own: Map<string, OwnValue>; /** a piece's settings; null: it is a panel */ given: Map<string, OwnValue> | null; id: string; logic?: Rule[]; t: Theme; name: string }
function checkParts(o: Of, out: ScreenIssue[]): void {
  const names = new Set<string>(), buttons = new Set<string>(), picks = new Map<string, string>(), { t } = o;
  const all = (ps: readonly Part[] | undefined, f: (p: Part) => void): void => { for (const p of ps ?? []) { f(p); all(p.parts, f); all(p.empty, f); } };
  all(o.parts, (p) => { if (p.name) names.add(p.name); if (p.kind === 'list' && p.pick) picks.set(p.pick.replace(/^panel\./, ''), nameKey(p.rows ?? '')); });
  /** whether what a formula reads is there */
  const reads = (at: string, what: string, f: Formula, inRow: boolean): void => {
    const say = (message: string): void => { out.push({ at, message: `${what}: ${message}` }); };
    if (f.wrong) { say(f.wrong); return; }
    for (const n of f.names) {
      const i = n.indexOf('.'), root = i < 0 ? n : n.slice(0, i), k = n.slice(i + 1);
      if (root === 'panel') { const j = k.indexOf('.'), a = j < 0 ? k : k.slice(0, j); if (o.given) say(`a piece has no values of a panel's: give it "${a}" as a setting of its own, and read in.${a}`); else if (!(j < 0 ? o.own.has(a) || picks.has(a) : picks.has(a))) say(j < 0 ? `this panel has no value "${a}"` : `no list chooses into "${a}"`); }
      else if (root === 'in') { if (!o.given) say('in. is for pieces: a panel is given nothing'); else if (!o.given.has(k)) say(`this piece has no setting "${k}"`); }
      else if (root === 'item') { if (!inRow) say('item. is a row\'s: it is there only inside a list'); }
      else if (root === 'setting') { if (!settingOf(k)) say(`there is no setting "${k}"`); }
      else if (root === 'table' && k !== '*') { const ps = k.split('.'); if (!ps.some((_, j) => j > 0 && tableOf(ps.slice(0, j).join('.'))) && !tableOf(k)) say(`there is no table "${ps[0]}"`); }
    }
  };
  const settable = (n: string | undefined): string | null => {
    if (!n) return 'it sets nothing yet: choose which value'; const k = nameKey(n), i = k.indexOf('.'), root = k.slice(0, i), name = k.slice(i + 1);
    if (root === 'in') return o.given?.has(name) ? null : `this piece has no setting "${name}"`;
    if (root === 'panel') return o.own.has(name) || picks.has(name) ? null : `this panel has no value "${name}"`; if (root === 'setting') return settingOf(name) ? null : `there is no setting "${name}"`;
    return root === 'game' && PARAM_BY_KEY.has(name) ? null : `"${n}" cannot be set from a panel: tell the game, or ask it`;
  };
  const steps = (l: readonly Step[] | undefined, at: string, inRow: boolean): void => { for (const k of l ?? []) {
    const say = (m: string): void => { out.push({ at, message: `Do, ${STEPS[k.do] ?? k.do}: ${m}` }); }, f = (x: string | undefined, what: string): void => { if (x) reads(at, what, formula(x), inRow); };
    if (!STEPS[k.do]) { say('there is no such thing to do'); continue; }
    if (k.do === 'set') { const m = settable(k.name); if (m) say(m); if (!k.to) say('to what?'); else f(k.to, 'Do, set to'); }
    if (k.do === 'open' && k.name !== o.id && !screenOf(k.name ?? '')) say(`there is no panel "${k.name ?? ''}"`);
    if (k.do === 'close' && k.name && !screenOf(k.name)) say(`there is no panel "${k.name}"`);
    if ((k.do === 'show' || k.do === 'hide' || k.do === 'focus' || k.do === 'move') && !names.has(k.name ?? '')) say(`no part here is called "${k.name ?? ''}"`);
    if (k.do === 'move' && !Object.hasOwn(movesOf(t), k.how?.how ?? '')) say(k.how?.how ? `the theme has no move "${k.how.how}"` : 'how?');
    if (k.do === 'tell' || k.do === 'ask') { if (!k.name) say('what is the message called?'); f(k.to, 'Do, with'); if (k.row && !picks.has(k.row.replace(/^panel\./, ''))) say(`no list chooses into "${k.row}"`); }
    if (k.do === 'ask') for (const n of [k.into, k.say]) if (n) { const m = settable(n); if (m) say(m); }
    if (k.do === 'if') { if (!k.is) say('if what?'); else f(k.is, 'Do, if'); }
    if (k.do === 'sound' && !(MENU_SOUNDS as readonly string[]).includes(k.name ?? '')) say(k.name ? `there is no menu sound "${k.name}"` : 'which?');
    if (k.do === 'wait' && !((k.secs ?? 0) > 0)) say('for how long?');
    if (k.do === 'act' && !(k.name ?? '').match(/:/) && !Object.hasOwn(ACTIONS, k.name ?? '')) say(`there is no action "${k.name}"`);
    steps(k.then, at, inRow); steps(k.else, at, inRow);
  } };
  const rules = (l: readonly Rule[] | undefined, at: string, inRow: boolean): void => { for (const r of l ?? []) {
    if (!WHENS[r.when]) out.push({ at, message: `When: there is no "${r.when as string}"` });
    if (r.when === 'every' && !((r.secs ?? 1) >= 0.05)) out.push({ at, message: 'When, every: at least a twentieth of a second' });
    if (r.when === 'true' && !r.is) out.push({ at, message: 'When something becomes so: what?' });
    if (r.is) reads(at, 'When', formula(r.is), inRow); if (r.if) reads(at, 'Only if', formula(r.if), inRow); steps(r.do, at, inRow);
  } };
  rules(o.logic, '', false);
  const go = (ps: readonly Part[], at: string, inRow: boolean, inButton: boolean): void => ps.forEach((p, i) => one(p, at ? `${at}.${i}` : String(i), inRow, inButton));
  const one = (p: Part, a: string, inRow: boolean, inButton: boolean): void => {
    const say = (message: string): void => { out.push({ at: a, message }); }, f = (x: string | undefined, what: string): void => { if (x) reads(a, what, formula(x), inRow); };
    if (!KINDS[p.kind]) { say(`there is no part called "${p.kind as string}"`); return; }
    if (inButton && ACTS.has(p.kind)) say('something to press inside something to press: neither keys nor a mouse could tell them apart');
    if (p.kind === 'button') {
      if (!p.name) say('a button needs a name: a graph hears it by that');
      else if (buttons.has(p.name)) say(`two buttons are called "${p.name}": a graph cannot tell them apart`);
      if (p.name) buttons.add(p.name);
      if (p.action?.startsWith('open:') && !screenOf(p.action.slice(5)) && p.action.slice(5) !== o.id) say(`it opens "${p.action.slice(5)}", and there is no such panel`);
    }
    if (p.text?.includes('{')) { const x = textOf(p.text); reads(a, 'The text', { get: () => undefined, names: x.names, wrong: x.wrong }, inRow); }
    f(p.when, 'Shown while'); f(p.off, 'Greyed out while'); f(p.on, 'Chosen while');
    if (p.kind === 'bar' || p.kind === 'ring') { f(p.bind, 'What it shows'); if (p.min !== undefined && p.max !== undefined && p.min === p.max) say('its least and its most are the same'); }
    if ((p.kind === 'slider' || p.kind === 'switch' || p.kind === 'choice') && /^(panel|in)\./.test(p.bind ?? '')) { const m = settable(p.bind); if (m) say(m); if (p.kind === 'choice' && !p.values?.length) say('a choice of nothing: say what there is to choose'); }
    if (p.kind === 'input') { const m = /^(panel|in)\./.test(p.bind ?? '') ? settable(p.bind) : 'a text box keeps what is typed in one of the panel\'s own values: choose which'; if (m) say(m); }
    if (p.kind === 'tabs') { const m = p.bind?.startsWith('panel.') ? settable(p.bind) : 'tabs keep which is open in one of the panel\'s own values: choose which'; if (m) say(m); if (!p.parts?.length) say('tabs with none in them'); const had = new Set<string>(); for (const c of p.parts ?? []) { if (!c.name) say('each tab needs a name'); else if (had.has(c.name)) say(`two tabs are called "${c.name}"`); had.add(c.name ?? ''); } }
    if (p.kind === 'list') {
      const k = nameKey(p.rows ?? ''); if (!p.rows) say('whose rows? a table\'s, or a list the game gives'); else if (k.startsWith('table.') ? !tableOf(k.slice(6)) : !k.startsWith('game.')) say(k.startsWith('table.') ? `there is no table "${k.slice(6)}"` : 'a list\'s rows come from a table (table.) or from the game (game.)');
      if (!p.parts?.length) say('a list needs one row made, to make the others like it');
      if (p.only) reads(a, 'Only those', formula(p.only), true); if (p.sort) reads(a, 'In order of', formula(p.sort), true);
      if (p.off) { const x = formula(p.off); if (x.wrong) say(x.wrong); }
      if (o.given && p.pick) say('a list in a piece cannot choose into a panel\'s value yet: keep the list in the panel, and make its row the piece');
    }
    if (p.kind === 'piece') {
      const q = pieceOf(p.piece); if (!q) say(p.piece ? `there is no piece "${p.piece}"` : 'which piece?');
      else { if (o.given && (q.piece === o.id || loops(o.id, q.parts))) say(`"${q.piece}" holds this piece: it would never end`); for (const [n, v] of Object.entries(p.set ?? {})) { if (!q.settings?.some((g) => g.name === n)) say(`the piece has no setting "${n}"`); reads(a, `Its ${n}`, givenOf(v), inRow); } for (const at_ of Object.keys(p.but ?? {})) if (!at_.split('.').reduce<Part | undefined>((x, k, j) => (j ? x?.parts?.[Number(k)] : q.parts[Number(k)]), undefined)) say(`what is different at ${at_} has no part there any more`); }
    }
    if (p.style && !Object.hasOwn(t.styles ?? {}, p.style)) say(`the theme has no style "${p.style}"`); if (p.each && !Object.hasOwn(t.styles ?? {}, p.each)) say(`the theme has no style "${p.each}"`);
    checkStyle(p.look, t, say, (x, w) => f(x, w)); checkStyle(p.eachLook, t, say, (x, w) => reads(a, w, formula(x), true)); { const m = badColour(p.tint, t); if (m) say(m); }
    if (p.pin && !([...PLACES, ...STRETCHES] as string[]).includes(p.pin.at)) say(`there is no place "${p.pin.at}"`);
    for (const v of [p.w, p.h]) if (typeof v === 'string' && !/^(fit|fill( \d+(\.\d+)?)?)$/.test(v)) say(`"${v}" is no size: a number, fit, or fill`);
    for (const m of Object.values(p.move ?? {})) if (m && !Object.hasOwn(movesOf(t), m.how)) say(`the theme has no move "${m.how}"`);
    if (p.narrow) for (const v of [p.narrow.w, p.narrow.h]) if (typeof v === 'number' && v > NARROW) say(`on a narrow screen it is ${v} px: more than there is`);
    rules(p.logic, a, inRow || p.kind === 'list');
    const pressed = inButton || p.kind === 'button' || (p.kind !== 'list' && !!p.logic?.some((r) => r.when === 'press') && p.kind !== 'input');
    if (p.parts) go(p.parts, a, inRow || p.kind === 'list', pressed); if (p.empty) p.empty.forEach((q, j) => one(q, `${a}.e${j}`, inRow, inButton));
  };
  go(o.parts, '', false, false);
}
/** what is wrong with one, by where in it ("2.0.1": the parts' numbers down to it) */
export function checkScreen(s: ScreenFile, t: Theme = themeNow()): ScreenIssue[] {
  const out: ScreenIssue[] = [];
  if (!SCREEN_ID.test(s.screen)) out.push({ at: '', message: `a panel's id is lower case, with dots and dashes, not "${s.screen}"` });
  checkParts({ parts: s.parts, own: checkOwn(s.values, 'a value', (message) => out.push({ at: '', message })), given: null, id: s.screen, logic: s.logic, t, name: 'panel' }, out);
  const all = JSON.stringify([s.parts, s.logic]);
  if (isMenu(s) && !s.esc && !/"action":"(close|resume|quit|photo|open:|load:)|"do":"(close|open)"|"do":"act"/.test(all)) out.push({ at: '', message: 'a menu with no way out: let Esc close it, or give it a button that does' });
  return out;
}
export function checkPiece(p: PieceFile, t: Theme = themeNow()): ScreenIssue[] {
  const out: ScreenIssue[] = [];
  if (!SCREEN_ID.test(p.piece)) out.push({ at: '', message: `a piece's id is lower case, with dots and dashes, not "${p.piece}"` });
  checkParts({ parts: p.parts, own: new Map(), given: checkOwn(p.settings, 'a setting', (message) => out.push({ at: '', message })), id: p.piece, t, name: 'piece' }, out);
  if (!p.parts.length) out.push({ at: '', message: 'a piece with nothing in it' });
  return out;
}
export function checkTheme(t: Theme): ScreenIssue[] {
  const out: ScreenIssue[] = [];
  for (const [n, c] of Object.entries(t.colours ?? {})) { if (!VALUE.test(n) || NAMED.has(n)) out.push({ at: n, message: `a colour needs a name of its own in letters and digits, not "${n}"` }); if (!COLOUR.test(c)) out.push({ at: n, message: `"${c}" is no colour: #rrggbb` }); }
  for (const [n, s] of Object.entries(t.styles ?? {})) checkStyle(s, t, (message) => out.push({ at: n, message: `${n}: ${message}` }), (f) => { const x = formula(f); if (x.wrong) out.push({ at: n, message: `${n}: ${x.wrong}` }); });
  for (const [n, f] of Object.entries(t.formats ?? {})) { if (!formatName(n)) out.push({ at: n, message: `a way of writing a number is named in letters and digits, and not as something formulas have already: "${n}"` }); if (!Object.hasOwn(WAYS, f.way)) out.push({ at: n, message: `${n}: there is no way "${f.way}"` }); }
  return out;
}
