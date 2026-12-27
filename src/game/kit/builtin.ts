// The commands every game of the engine has. What belongs to one game (its places by name) is given to `builtIn`.
import { clearFaults, faults, faultText } from '../../core/faults';
import { getParam, paramDefs, setParam } from '../params';
import { command, commands, num } from './commands';
import type { GameKit } from './index';
import { AUTO, dropSave, saves, slotName } from './saves';
import { screens } from './screens';
import { settings, settingOf, setSetting } from './settings';
import { SHAPE_KINDS } from './shapes';
import { cell, tableOf, tables } from './tables';
import type { GamePlayground } from '../playground';
import type { Place } from './protocol';

export interface Around {
  kit: GameKit; pg: GamePlayground;
  /** a place by its name, or the nearest to what was typed; the names that begin so */
  find(name: string): { x: number; y: number; name: string } | null;
  names(begin: string): string[];
  /** where the player is, or the view */
  here(): Place;
  models(): string[];
  clock(): string;
  /** the view's frame rate and the like, in a line */
  stats(): string;
}
const cap = (s: string, n = 24): string => { const l = s.split('\n'); return l.length > n ? `${l.slice(0, n).join('\n')}\n… and ${l.length - n} more` : s; };

export function builtIn(a: Around): void {
  const { kit, pg } = a;
  command({ name: 'help', args: '[command]', help: 'every command, or what one does', words: () => commands().map((c) => c.name), run: ([n]) => {
    const l = n ? commands().filter((c) => c.name === n) : commands();
    if (!l.length) throw new Error(`There is no command "${n}".`);
    const w = Math.max(...l.map((c) => `${c.name} ${c.args ?? ''}`.length));
    return l.map((c) => `${`${c.name} ${c.args ?? ''}`.padEnd(w + 2)}${c.help}`).join('\n');
  } });
  command({ name: 'go', args: '<place> | <x> <y>', help: 'puts the player at a place by its name, or at local metres east and north', words: (b) => a.names(b.join(' ')), run: (w, line) => {
    const xy = w.length === 2 && w.every((v) => Number.isFinite(Number(v))), p = xy ? { x: Number(w[0]), y: Number(w[1]), name: w.join(', ') } : a.find(line);
    if (!p) throw new Error(`No place is called "${line}".`);
    kit.place({ x: p.x, y: null, z: -p.y, heading: 0 });
    return `Going to ${p.name}`;
  } });
  command({ name: 'spawn', args: '<vehicle>', help: 'a vehicle a few metres ahead', words: () => a.models(), run: async ([m]) => {
    const l = a.models(), model = l.find((x) => x === m) ?? l.find((x) => m && x.toLowerCase().includes(m.toLowerCase()));
    if (!model) throw new Error(m ? `No vehicle is called "${m}".` : 'Which vehicle?');
    const h = a.here();
    return await kit.spawn(model, { x: h.x + Math.sin(h.heading) * 6, y: null, z: h.z - Math.cos(h.heading) * 6, heading: h.heading + Math.PI / 2 }) ? `A ${model}` : `There is no room for a ${model} there, or the ground is not in yet.`;
  } });
  command({ name: 'time', args: '[hour]', help: 'the time of day, 0 to 24 (18.5 or 18:30)', run: ([h]) => {
    if (h) { const m = /^(\d{1,2}):(\d{2})$/.exec(h); setParam('world.hour', m ? Number(m[1]) + Number(m[2]) / 60 : num(h, 'The hour')); }
    return `It is ${a.clock()}`;
  } });
  const SKIES: Record<string, number> = { dry: 0, drizzle: 0.25, rain: 0.6, storm: 1 };
  command({ name: 'weather', args: 'dry | drizzle | rain | storm', help: 'how hard it rains', words: () => Object.keys(SKIES), run: ([w]) => {
    if (w && !(w in SKIES)) throw new Error(`Not a weather: ${w}. It is one of ${Object.keys(SKIES).join(', ')}.`);
    if (w) setParam('world.rain', SKIES[w]);
    return `Rain ${getParam('world.rain')}`;
  } });
  command({ name: 'slow', args: '<share>', help: 'how fast time goes in the game: 1 as it is, 0.1 a tenth, 0 stopped', run: ([v]) => { const k = num(v, 'The share'); pg.time(k > 0 ? Math.min(2, k) : pg.scale, k <= 0); return k > 0 ? `Time at ${Math.min(2, k)}` : 'Time stands still: "slow 1" lets it go'; } });
  command({ name: 'set', args: '<name> [value]', help: 'a player\'s setting, a value of the world, a number of the physics or a graph\'s variable (graph/variable)',
    words: () => [...settings().map((s) => s.key), ...paramDefs().map((p) => p.key), ...(pg.info?.defs ?? []).map((d) => d.key)], run: async ([k, v]) => {
      if (!k) throw new Error('Set what?');
      const s = settingOf(k), p = paramDefs().find((x) => x.key === k);
      if (s) { if (v !== undefined) setSetting(k, v === 'yes' ? 1 : v === 'no' ? 0 : num(v, s.label)); const { setting } = await import('./settings'); return `${s.label}: ${setting(k)}`; }
      if (p) { if (v !== undefined) setParam(k, num(v, p.label)); return `${p.label}: ${getParam(k)} ${p.unit}`; }
      if (k.includes('/')) {
        const [g, n] = k.split('/'), was = (await kit.vars())[g]?.[n];
        if (was === undefined) throw new Error(`No graph has a variable ${k}.`);
        if (v !== undefined) kit.setVar(g, n, typeof was === 'number' ? num(v, n) : typeof was === 'boolean' ? v === 'yes' || v === 'true' : v, was);
        return `${k}: ${String((await kit.vars())[g]?.[n])}`;
      }
      const t = await kit.tunes();
      if (!(k in t)) { const like = [...settings().map((x) => x.key), ...paramDefs().map((x) => x.key), ...Object.keys(t)].filter((x) => x.toLowerCase().includes(k.toLowerCase())).slice(0, 5); throw new Error(`Nothing is called "${k}".${like.length ? ` Did you mean ${like.join(', ')}?` : ''}`); }
      if (v !== undefined) {
        if (!pg.info) { pg.ask(); await new Promise((r) => setTimeout(r, 200)); }
        const i = pg.info?.defs.findIndex((d) => d.key === k) ?? -1;
        if (i < 0) throw new Error('The physics has not answered: try again.');
        pg.set(i, num(v, k));
      }
      return `${k}: ${(await kit.tunes())[k]}`;
    } });
  command({ name: 'vars', args: '[graph]', help: 'the graphs\' variables as they are now', run: async ([g]) => {
    const all = Object.entries(await kit.vars()).filter(([id]) => !g || id.includes(g));
    return all.length ? cap(all.flatMap(([id, vs]) => Object.entries(vs).map(([n, v]) => `${id}/${n} = ${String(v)}`)).join('\n')) : 'No graph running has a variable.';
  } });
  command({ name: 'save', args: '[slot]', help: 'saves the game', run: async (_, line) => { const why = await kit.save(line || AUTO, true); if (why) throw new Error(`Not saved: ${why}.`); return `Saved in "${slotName(line || AUTO)}"`; } });
  command({ name: 'load', args: '[slot]', help: 'loads a saved game; with no name, the newest', words: () => saves().map((s) => s.slot), run: (_, line) => {
    const slot = line || saves()[0]?.slot;
    if (!slot || !kit.load(slot)) throw new Error('Nothing is saved there.');
    return `Loading "${slotName(slot)}"`;
  } });
  command({ name: 'saves', help: 'what is saved', run: () => saves().map((s) => `${slotName(s.slot)}  ${s.place}  ${new Date(s.at).toLocaleString()}`).join('\n') || 'Nothing is saved.' });
  command({ name: 'forget', args: '<slot>', help: 'throws a saved game away', words: () => saves().map((s) => s.slot), run: (_, line) => { if (!saves().some((s) => s.slot === line)) throw new Error(`Nothing is saved in "${line}".`); dropSave(line); return `"${line}" is gone`; } });
  command({ name: 'shapes', args: '[all | off | kind …]', help: 'the physics\' shapes drawn over the world', words: () => ['all', 'off', ...SHAPE_KINDS.map((k) => `"${k.name}"`)], run: (w) => {
    if (w[0] === 'off' || (!w.length && kit.shapes.on)) { kit.showShapes(false); return 'Shapes off'; }
    const bits = !w.length || w[0] === 'all' ? undefined : SHAPE_KINDS.reduce((b, k, i) => (w.some((x) => k.name.toLowerCase().includes(x.toLowerCase())) ? b | (1 << i) : b), 0);
    if (bits === 0) throw new Error(`Not a kind of shape: ${w.join(' ')}. They are ${SHAPE_KINDS.map((k) => k.name).join(', ')}.`);
    kit.showShapes(true, bits ?? (1 << SHAPE_KINDS.length) - 1);
    return 'Shapes on, 40 m round the player';
  } });
  command({ name: 'table', args: '<table> [row] [column]', help: 'what a table holds', words: ([t, r]) => (!t ? tables().map((x) => x.table) : !r ? tableOf(t)?.rows.map((x) => x.id) ?? [] : tableOf(t)?.columns.map((c) => c.name) ?? []), run: ([t, r, c]) => {
    if (!t) return tables().map((x) => `${x.table}  ${x.rows.length} rows  ${x.title ?? ''}`).join('\n') || 'There are no tables.';
    const f = tableOf(t), one = f?.rows.find((x) => x.id === r);
    if (!f) throw new Error(`There is no table "${t}".`);
    if (r && !one) throw new Error(`"${t}" has no row "${r}".`);
    if (c && !f.columns.some((x) => x.name === c)) throw new Error(`"${t}" has no column "${c}".`);
    if (c) return String(cell(t, r, c));
    return cap((one ? [one] : f.rows).map((x) => `${x.id}: ${f.columns.map((k) => `${k.name} ${String(cell(t, x.id, k.name))}`).join(', ')}`).join('\n'));
  } });
  command({ name: 'panel', args: '<panel> [off]', help: 'shows or hides an on-screen panel', words: () => screens().map((s) => s.screen), run: ([p, off]) => { if (!p) return screens().map((s) => s.screen).join('\n'); if (off) kit.hide(p); else if (!kit.show(p)) throw new Error(`There is no panel "${p}".`); return ''; } });
  command({ name: 'errors', args: '[clear]', help: 'what went wrong, the newest first', words: () => ['clear'], run: ([c]) => { if (c === 'clear') { clearFaults(); return 'Cleared'; } return faults().slice(0, 5).map(faultText).join('\n\n') || 'Nothing has gone wrong.'; } });
  command({ name: 'stats', help: 'the frame rate and what the game is doing', run: () => a.stats() });
}
