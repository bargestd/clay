// The command line's commands (src/ui/console.ts draws it: the ` key while playing, in the editor's build). A system adds
// its own with `command`: what is typed after the name comes as words, and what it returns is written back.
//
//   command({ name: 'horn', args: '<seconds>', help: 'sounds the horn', run: ([s]) => { ...; return 'done'; } });
export interface Command {
  name: string;
  /** what goes after it, as it is shown */
  args?: string;
  help: string;
  run(words: string[], line: string): string | void | Promise<string | void>;
  /** what the word being typed could be (the words before it are given) */
  words?(before: string[]): readonly string[];
}
const all = new Map<string, Command>();
export function command(c: Command): void { all.set(c.name, c); }
export const commands = (): Command[] => [...all.values()].sort((a, b) => a.name.localeCompare(b.name));

/** a line split into words; "in quotes" is one */
export const wordsOf = (line: string): string[] => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

export async function runLine(line: string): Promise<{ ok: boolean; text: string }> {
  const [name, ...words] = wordsOf(line);
  if (!name) return { ok: true, text: '' };
  const c = all.get(name.toLowerCase());
  if (!c) { const near = commands().filter((x) => x.name.startsWith(name[0].toLowerCase())).map((x) => x.name); return { ok: false, text: `There is no command "${name}".${near.length ? ` Did you mean ${near.join(', ')}?` : ''} Type help for all of them.` }; }
  try { return { ok: true, text: (await c.run(words, line.trim().slice(name.length).trim())) ?? '' }; }
  catch (e) { return { ok: false, text: e instanceof Error ? e.message : String(e) }; }
}
/** what could go where the line ends now */
export function complete(line: string): { from: number; words: string[] } {
  const at = line.search(/\S*$/), last = line.slice(at).toLowerCase(), before = wordsOf(line.slice(0, at));
  const pool = before.length ? all.get(before[0].toLowerCase())?.words?.(before.slice(1)) ?? [] : commands().map((c) => c.name);
  const starts = pool.filter((w) => w.toLowerCase().startsWith(last)), holds = pool.filter((w) => !w.toLowerCase().startsWith(last) && w.toLowerCase().includes(last));
  return { from: at, words: [...starts, ...holds].slice(0, 12) };
}
/** a word that has to be a number */
export function num(w: string | undefined, what: string): number {
  const v = Number(w);
  if (w === undefined || w === '' || !Number.isFinite(v)) throw new Error(`${what} has to be a number${w ? `, not "${w}"` : ''}.`);
  return v;
}
