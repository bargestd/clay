// clay-host, started and spoken to by the app (wasm/clay-host/src/places.rs): it says where it is, and opens a folder when told to.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

/** `where`: { program, root, page, projects, app }. Resolves once it listens: { url, base, open(path) → id, stop() } */
export async function startHost(where, ended = () => {}, leave = () => {}) {
  const run = (port) => new Promise((ok, no) => {
    const p = spawn(where.program, ['--shell', `--root=${where.root}`, `--page=${where.page}`, `--projects=${where.projects}`, `--port=${port}`, ...(where.app ? [`--app=${where.app}`, '--kind=electron'] : [])], { stdio: ['pipe', 'pipe', 'pipe'] });
    const waiting = [];
    let said = '', url = '';
    p.on('error', no); p.stderr.on('data', (d) => { said += d; process.stderr.write(d); });
    p.on('exit', (code) => { for (const w of waiting.splice(0)) w.no(new Error('clay-host has ended')); if (url) ended(code); else no(new Error(said.trim() || `clay-host ended (${code})`)); });
    p.stdin.on('error', () => {});
    createInterface({ input: p.stdout }).on('line', (l) => {
      const at = /^Clay is at (\S+)/.exec(l), [what, ...rest] = l.split(' ');
      if (at) { url = at[1]; ok({ url, base: new URL(url).origin, stop: () => p.stdin.end(), open: (path) => new Promise((ok, no) => { if (/[\r\n]/.test(path)) { no(new Error('a folder with a line break in its name')); return; } waiting.push({ ok, no }); p.stdin.write(`open ${path}\n`); }) }); }
      else if (what === 'opened') waiting.shift()?.ok(rest.join(' '));
      // (a new version is ready, and was asked for now)
      else if (l === 'leave') leave();
      else if (what === 'refused') waiting.shift()?.no(new Error(rest.join(' ')));
    });
  });
  // (the same address each time where it can be: what the page keeps is tied to it. Taken by something else: the next)
  let why;
  for (let port = where.port ?? 5290; port < (where.port ?? 5290) + 10; port++) try { return await run(port); } catch (e) { why = e; if (!/cannot be used/.test(e.message)) break; }
  throw why;
}
