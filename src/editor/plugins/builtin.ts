// The plugins that come with Clay: each in src/editor/ext/<name>, with a plugin.json and an index.ts whose default is what any plugin's
// main.js has. They run in the page, before the editor's own rows are made. Beside what every plugin is given, they have `clay.internal`:
// the editor's own hooks, which may change with any version and are given to no other. Found when Clay is built (import.meta.glob): one
// whose files are not there is simply not loaded (the plants stand on the vegetation, which is not in every build).
import { registerAccra } from '../accra';
import * as hooks from '../extensions';
import { readManifest } from '../../plugin/files';
import { Running } from '../../plugin/run';
import { fault } from '../../core/faults';
import { calls } from './host';

const kept = <A extends unknown[]>(p: Running, f: (...a: A) => () => void) => (...a: A): void => { p.off.push(f(...a)); };
const internal = (p: Running) => ({
  /** rows of a kind of its own, kept in the world file. It stays until the page is left: rows are not taken from under a world */
  module: registerAccra,
  blockGroup: kept(p, hooks.addBlockGroup), assetSection: kept(p, hooks.addAssetSection), toolBar: kept(p, hooks.addToolBar), strokeTool: kept(p, hooks.addStrokeTool),
  statusControl: kept(p, hooks.addStatusControl), settingsField: kept(p, hooks.addSettingsField),
});
export interface OwnClay {
  tools: { add(t: { id: string; name: string; icon?: string; hint?: string }): Promise<void> };
  internal: ReturnType<typeof internal>;
}
export const own: Running[] = [];
export function loadBuiltIn(): void {
  if (own.length) return;
  const code = import.meta.glob<{ default: (clay: OwnClay) => void }>('../ext/*/index.ts', { eager: true }), said = import.meta.glob<string>('../ext/*/plugin.json', { eager: true, query: '?raw', import: 'default' });
  for (const k of Object.keys(code).sort()) {
    const text = said[k.replace('index.ts', 'plugin.json')], file = readManifest(text, (JSON.parse(text) as { id: string }).id);
    const p = new Running(file, true, true, calls, (b) => fault(`the plugin ${file.name}`, new Error(b.text)));
    own.push(p);
    p.startHere(code[k].default as (clay: never) => unknown, { internal: internal(p) });
  }
}
