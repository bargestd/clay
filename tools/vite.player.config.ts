// The page every exported game opens with (play.html, src/player), into dist-player/. Its addresses are all beside itself, so that a
// game may be put in any folder of any web server. What an export adds to it, and which of it stays out: wasm/clay-host/src/export.rs.
// npm run build:player
import { readFileSync } from 'node:fs';
import { defineConfig, mergeConfig, type Plugin } from 'vite';

process.env.EDITOR = '0';
const { default: base } = await import('../vite.config.ts'), root = new URL('..', import.meta.url).pathname;

/** packs.json: the files in assets/ that only packs need (src/player/packs/index.ts loads them), and which packs those are. One a pack
 *  shares with the rest of the game is not in it: every game has it */
const PACKS = Object.fromEntries([...readFileSync(`${root}src/player/packs/index.ts`, 'utf8').matchAll(/^ {2}(\w+): \(\) => import\('\.\/([\w-]+)'\)/gm)].map((m) => [`${root}src/player/packs/${m[2]}.ts`, m[1]]));
const whose: Plugin = {
  name: 'clay-packs', enforce: 'post',
  generateBundle(_, bundle) {
    const name = (f: string): string => f.slice(f.lastIndexOf('/') + 1), files = Object.values(bundle), loose = files.filter((f) => f.type === 'asset');
    /** what a file asks for: a chunk its imports, and any file the workers, the wasm and the styles whose names are in it */
    const asks = (f: string): string[] => {
      const o = bundle[f];
      if (!o) return [];
      const text = o.type === 'chunk' ? o.code : typeof o.source === 'string' ? o.source : /\.(js|css)$/.test(f) ? new TextDecoder().decode(o.source) : '';
      return [...(o.type === 'chunk' ? [...o.imports, ...o.dynamicImports] : []), ...loose.filter((a) => a.fileName !== f && text.includes(name(a.fileName))).map((a) => a.fileName)];
    };
    const reach = (from: string[], past = new Set<string>()): Set<string> => { const at = new Set<string>(), go = [...from]; for (let f = go.pop(); f; f = go.pop()) if (!at.has(f) && !past.has(f)) { at.add(f); go.push(...asks(f)); } return at; };
    const doors = Object.fromEntries(files.flatMap((f) => (f.type === 'chunk' && f.facadeModuleId && PACKS[f.facadeModuleId] ? [[PACKS[f.facadeModuleId], f.fileName]] : [])));
    const missing = Object.values(PACKS).filter((p) => !doors[p]);
    if (missing.length) this.error(`no file of its own for the pack ${missing.join(', ')}: something the game always loads imports it`);
    const all = reach(files.filter((f) => f.type === 'chunk' && f.isEntry).map((f) => f.fileName), new Set(Object.values(doors))), of: Record<string, string[]> = {};
    for (const [p, f] of Object.entries(doors)) for (const x of reach([f], all)) (of[name(x)] ??= []).push(p);
    this.emitFile({ type: 'asset', fileName: 'packs.json', source: `${JSON.stringify(of, null, 1)}\n` });
  },
};

export default defineConfig(mergeConfig(base as object, {
  root, base: './', plugins: [whose],
  build: { outDir: `${root}dist-player`, emptyOutDir: true, copyPublicDir: false, sourcemap: false, license: { fileName: 'licences.md' }, rollupOptions: { input: { play: `${root}play.html` } } },
}));
