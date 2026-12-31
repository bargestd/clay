// Where a plugin nobody has vouched for runs: a worker made inside a closed frame (docs/research/studio D10). The frame has no origin and a
// policy that lets nothing out, and the worker inherits both; what reaches the page are messages and nothing else. Tried by a hostile
// plugin in three browsers: tools/host/jailcheck.mjs, which runs these very texts.
export const POLICY = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'";
/** the frame's page: it makes a worker of the first text it is sent, and passes on what is said either way */
export const FRAME = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>
let w;onmessage=e=>{if(w){w.postMessage(e.data);return}
w=new Worker(URL.createObjectURL(new Blob([e.data],{type:'text/javascript'})));w.onmessage=m=>parent.postMessage(m.data,'*');w.onerror=m=>parent.postMessage({bad:m.message||'it could not start'},'*')};
parent.postMessage('ready','*')</script>`;
/** the worker's text: the face, then the plugin's own as a module, given it */
export const workerText = (face: string, code: string, about: { id: string; version: string }): string => `${face.replace(/^export /gm, '')}
(() => {
  const post = self.postMessage.bind(self), later = self.setTimeout.bind(self), waits = new Map(), url = URL.createObjectURL(new Blob([${JSON.stringify(code)}], { type: 'text/javascript' }));
  let n = 0;
  const words = (e) => (e instanceof Error ? e.message : String(e)), line = (e) => { const s = String(e?.stack ?? ''), i = s.indexOf(url); return i < 0 ? undefined : parseInt(s.slice(i + url.length + 1), 10) || undefined; };
  const bad = (e) => post({ bad: words(e), line: line(e) });
  const ask = (name, args) => new Promise((ok, no) => { waits.set(++n, [ok, no, new Error()]); post({ c: n, name, args }); });
  const { clay, run } = makeClay(ask, ${JSON.stringify(about)}, bad);
  addEventListener('unhandledrejection', (e) => { e.preventDefault(); bad(e.reason); });
  addEventListener('error', (e) => { e.preventDefault(); bad(e.error ?? e.message); });
  addEventListener('message', async ({ data: m }) => {
    if ('a' in m) { const w = waits.get(m.a); waits.delete(m.a); if (m.ok) w[0](m.v); else { w[2].message = m.v; w[1](w[2]); } return; }
    // (said only once what it runs has let go: one that never does is stopped)
    later(() => post({ g: m.d }));
    try { post({ a: m.d, v: await run(m.f, m.args) }); } catch (e) { bad(e); post({ a: m.d }); }
  });
  import(url).then(async (m) => { if (typeof m.default !== 'function') throw new Error('nothing to run in it: it needs “export default (clay) => { … }”'); await m.default(clay); post({ up: 1 }); }).catch((e) => { bad(e); post({ up: 0 }); });
})();
`;
