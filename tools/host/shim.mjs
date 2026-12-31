// The dev server's own addresses (tools/vite.*.ts) without the dev server: what they ask of Vite is little, and is here. Node reads
// their TypeScript as it is; the game's own files leave the .ts off what they import, which is put back for it.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(what, ctx, next) {
    if (/^\.\.?\//.test(what) && ctx.parentURL?.startsWith('file:') && !/\.[cm]?[jt]sx?$|\.json$/.test(what)) {
      const at = fileURLToPath(new URL(what, ctx.parentURL)), f = [`${at}.ts`, `${at}.tsx`, `${at}/index.ts`].find((f) => existsSync(f));
      if (f) return next(pathToFileURL(f).href, ctx);
    }
    return next(what, ctx);
  },
});

/** these plugins' addresses on a server of their own; `admit(req)` false: refused. Resolves once it listens */
export async function serveAlone(root, plugins, { port = 0, admit = () => true, heads = {} } = {}) {
  const uses = [];
  const http = createServer((req, res) => {
    for (const [k, v] of Object.entries(heads)) res.setHeader(k, v);
    if (!admit(req)) { res.statusCode = 403; res.end(); return; }
    const url = req.url, path = url.split('?')[0];
    let i = 0;
    const next = () => {
      const u = uses[i++];
      req.url = url;
      if (!u) { res.statusCode = 404; res.end('no such address'); return; }
      if (u.at && path !== u.at && !path.startsWith(`${u.at}/`)) { next(); return; }
      req.originalUrl = url;
      if (u.at) { const rest = url.slice(u.at.length); req.url = rest.startsWith('/') ? rest : `/${rest}`; }
      Promise.resolve().then(() => u.f(req, res, next)).catch((e) => { if (!res.headersSent) res.statusCode = 500; res.end(String(e)); });
    };
    next();
  });
  const server = {
    httpServer: http, config: { logger: { info: (m) => console.log(m) } }, transformIndexHtml: async (_url, html) => html,
    ssrLoadModule: (f) => import(pathToFileURL(`${root}/${f}`).href),
    middlewares: { use(a, f) { uses.push(typeof a === 'string' ? { at: a, f } : { at: '', f: a }); } },
  };
  for (const p of plugins) p.configureServer?.(server);
  await new Promise((ok, bad) => { http.once('error', bad); http.listen(port, '127.0.0.1', ok); });
  return http;
}
