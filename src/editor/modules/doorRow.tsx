// A row whose system can be somebody's own (src/systems/door.ts: the sky, the clouds, the weather): the menu of those there are, what the one picked can have set, whose it is and what is
// wrong with it, and a new one to start from. One for all of them; a door that comes later takes it as it is.
import { useEffect, useState, type ReactNode } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { SettingValue } from '../../data/worldEdits';
import { askName } from '../frame/Ask';
import { host } from '../host';
import { add, goLine, listScriptsOnce, useScripts } from '../scripts/play';
import { openScripts } from '../scripts/Scripts';
import { starterText } from '../scripts/starters';
import { button, buttons, custom, note, type Items } from '../ui/panel/items';
import { setDataStep } from '../ui/props';
import type { Field, SettingsSpec } from './settings';

type Row = 'sky' | 'clouds' | 'weather';
/** what it is called, and where a new one begins: one of ../scripts/starters, and which of its own is picked */
const NEW: Record<Row, { one: string; starter: string; name: string; file: string }> = {
  sky: { one: 'sky', starter: 'sky', name: 'dusk', file: 'sky' },
  clouds: { one: 'clouds', starter: 'clouds', name: 'puffs', file: 'clouds' },
  weather: { one: 'weather', starter: 'weather', name: 'snow', file: 'weather' },
};
const doorOf = (row: Row) => host().doors?.()[row] ?? null;
/** ours is the one in use (or this world has no door for it: the city) */
export const ours = (row: Row): boolean => { const d = doorOf(row); return !d || d.asked === '' || d.asked === 'clay'; };

/** which one: first on its row */
export const whichField = (row: Row, label: string): Field[] => (host().doors?.() ? [{ k: 'system', label, type: 'choice', group: 'Which', get options() { return doorOf(row)!.list.map((s) => ({ value: s.id, label: s.file ? `${s.name} · ${s.file}` : s.name })); }, get: () => 'clay', set() { /* laid */ } }] : []);

/** what can be set for the one picked, as it says itself */
function ownFields(row: Row): Field[] {
  const d = doorOf(row), s = d?.get(d.asked); if (!d || !s) return [];
  return Object.entries(s.props).filter(([, p]) => p.type !== 'thing').map(([k, p]): Field => {
    const at = Number(p.start);
    return { k: `${s.id}.${k}`, label: `${p.label ?? k[0].toUpperCase() + k.slice(1)}${p.unit ? ` (${p.unit})` : ''}`, hint: p.hint, group: s.name, type: p.type === 'yes' ? 'bool' : p.type as 'number', min: p.min ?? Math.min(0, at * 4), max: p.max ?? Math.max(1, at * 4), step: p.step ?? 0.01,
      options: p.list?.map((value) => ({ value, label: value })), get: () => p.start as SettingValue, set() { /* taken with the rest: laid */ } };
  });
}
function Picked({ row }: { row: Row }): ReactNode {
  const d = doorOf(row), [, tick] = useState(0);
  useEffect(() => { if (!d) return; const off = d.on(() => tick((n) => n + 1)); void d.find(); return off; }, [d]);
  return null;
}
function whose(row: Row): Items {
  const d = doorOf(row); if (!d) return [];
  const s = d.get(d.asked), file = d.asked.includes(':') ? d.asked.split(':')[0] : '', { bad } = d;
  return [
    custom('door', () => <Picked row={row} />),
    bad && note(`${bad.file ? `${bad.file}${bad.line ? `, line ${bad.line}` : ''}: ` : ''}${bad.text}`, { tone: 'warn' }),
    s?.about && note(s.about, { inline: true }),
    buttons(!!file && button('Open the script', () => { openScripts(file); if (bad?.line) void goLine(file, bad.line); }), button(`New ${NEW[row].one}`, () => void fresh(row))),
  ];
}
/** one to start from, in a script of its own named by whoever makes it, and picked */
async function fresh(row: Row): Promise<void> {
  await listScriptsOnce();
  const { one, starter, name, file: like } = NEW[row], files = (): readonly string[] => useScripts.getState().files;
  let n = 1; const meant = (): string => (n > 1 ? `${like}-${n}` : like); while (files().includes(`${meant()}.js`)) n++;
  askName({ title: `New ${one}`, does: 'Create', meant: meant(), end: '.js', note: 'A script of this project that makes it. Change it, and it changes here', tidy: (v) => v.toLowerCase().replace(/\s+/g, '-'),
    issue: (v) => (!/^(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*$/.test(v) ? 'Small letters, numbers and dashes' : files().includes(`${v}.js`) ? 'There is one of that name' : ''),
    make: (v) => void (async () => {
      const file = `${v}.js`; await add(file, starterText(starter, ''));
      // (what it makes is what is looked at now: the script is a click away)
      if (files().includes(file)) { setDataStep(row, 'system', `${file}:${name}`, `New ${one}`); useEditor.getState().setStatus(`${file} makes the ${one} now`); }
    })() });
}
/** the rest of such a row */
export const doorParts = (row: Row): Pick<SettingsSpec, 'more' | 'laid' | 'items'> => ({ more: () => ownFields(row), laid: (d) => { void doorOf(row)?.lay(d); }, items: () => whose(row) });
