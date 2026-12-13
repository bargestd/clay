// Adam in Clay's dev server: the Wardrobe's own saves (the importer's garments, Make's recipes and their
// packing, the part editor, the shoe fits) and its packs and libraries under public/data/v1/npc (the people's levels,
// variants and dressed street pack in human/; the garments, fabrics, shoes, jewellery and uniforms beside it). Its
// middleware does it (tools/sandbox-server.mjs), with `inClay`: the world edits, the city edits, Clay's other writers
// and the rest of the public folder are this server's own and pass on to it. Adam was a repo of its own beside
// Clay until 7 Dec 2026 (Phase 12): its folders are Clay's, at the same paths.
// Dev server and preview only: the game's build takes what it draws from the packs (src/npc/human.ts).
import type { Plugin } from 'vite';
// @ts-expect-error: a plain .mjs of Adam's tools, without declarations
import { sandboxMiddleware } from './sandbox-server.mjs';

export function adam(): Plugin {
  const mw = (log: (m: string) => void) => sandboxMiddleware({ inClay: true, log }) as (req: unknown, res: unknown, next: () => void) => void;
  return {
    name: 'accra-adam',
    configureServer(server) {
      server.middlewares.use(mw((m) => server.config.logger.info(`[adam] ${m}`)));
    },
    configurePreviewServer(server) {
      server.middlewares.use(mw((m) => server.config.logger.info(`[adam] ${m}`)));
    },
  };
}
