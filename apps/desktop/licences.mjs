// The licences of the Rust parts in the apps, from the parts themselves as cargo has them here: each text once, under the names it is for.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function rustLicences(manifests) {
  const by = new Map(), none = [], seen = new Set();
  for (const m of manifests) {
    const target = /host: (.*)/.exec(execFileSync('rustc', ['-vV']).toString())[1];
    const meta = (t) => JSON.parse(execFileSync('cargo', ['metadata', '--offline', '--format-version', '1', '--manifest-path', m, '--filter-platform', t], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }));
    // (the page's Rust is in the engine's workspace: the window's is for this machine alone)
    for (const p of (m.includes('tauri') ? [target] : [target, 'wasm32-unknown-unknown']).flatMap((t) => meta(t).packages)) {
      const name = `${p.name} ${p.version}`;
      if (!p.source || seen.has(name)) continue;
      seen.add(name);
      const dir = dirname(p.manifest_path), l = readdirSync(dir).filter((f) => /^(licen[sc]e|copying|notice)/i.test(f) && !/\.(rs|toml)$/.test(f)).flatMap((f) => { try { return [readFileSync(join(dir, f), 'utf8').trim()]; } catch { return []; } });
      if (!l.length) none.push(`${name}: ${p.license ?? 'not said'}${p.repository ? `, ${p.repository}` : ''}`);
      for (const t of l) by.set(t, [...by.get(t) ?? [], name]);
    }
  }
  return `The Rust parts in Clay, and their licences.\n\nWith no text of their own in what they give out:\n${none.sort().join('\n')}\n${[...by].map(([t, n]) => `\n${'='.repeat(100)}\n${n.sort().join(', ')}\n\n${t}\n`).join('')}`;
}
