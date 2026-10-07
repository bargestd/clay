// npm run deploy: type-check + build, then publish dist/ (app + public/data) to Cloudflare Pages.
// One-time setup on your machine: `npx wrangler@4.148.0 login` (opens your browser to authorise your Cloudflare account).
//   npm run deploy               -> production (branch main)
//   npm run deploy -- --preview  -> a preview URL (branch preview)
import { execSync } from 'node:child_process';
import { existsSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const PROJECT = process.env.CF_PAGES_PROJECT ?? 'accra-flight';
const WRANGLER = 'npx --yes wrangler@4.148.0';
const preview = process.argv.includes('--preview');
const run = (cmd) => execSync(cmd, { cwd: ROOT, stdio: 'inherit' });

if (!existsSync(join(ROOT, 'public/data/v1/manifest.json'))) {
  console.error('public/data/v1 is missing: run `npm run data` first (generated data is not committed).');
  process.exit(1);
}
run('npm run build');

// Cloudflare Pages limits: 20,000 files, 25 MiB per file
let files = 0, biggest = 0;
const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = join(d, e.name);
  if (e.isDirectory()) walk(p); else { files++; biggest = Math.max(biggest, statSync(p).size); }
});
walk(join(ROOT, 'dist'));
console.log(`dist: ${files} files, largest ${(biggest / 1048576).toFixed(1)} MiB`);
if (files > 20000 || biggest > 25 * 1048576) throw new Error('dist exceeds Cloudflare Pages limits');

try {
  execSync(`${WRANGLER} whoami`, { cwd: ROOT, stdio: 'pipe' });
} catch {
  console.error(`Not logged in to Cloudflare. Run once: ${WRANGLER} login`);
  process.exit(1);
}
try {
  execSync(`${WRANGLER} pages project list`, { cwd: ROOT, stdio: 'pipe' }).toString().includes(PROJECT)
    || run(`${WRANGLER} pages project create ${PROJECT} --production-branch main`);
} catch { /* listing can fail on fresh accounts; the deploy below reports real errors */ }
run(`${WRANGLER} pages deploy dist --project-name ${PROJECT} --branch ${preview ? 'preview' : 'main'} --commit-dirty=true`);
