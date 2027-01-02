// What can be downloaded, as GitHub has it now, into website/releases.json: run after a release is published, then build.
//   node website/tools/releases.mjs        reads only; needs `gh`, signed in
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const gh = (...a) => JSON.parse(execFileSync('gh', a, { encoding: 'utf8' }));
const all = gh('release', 'list', '--limit', '100', '--json', 'tagName,isDraft,isPrerelease,isLatest').filter((r) => !r.isDraft && !r.isPrerelease), top = all.find((r) => r.isLatest), r = gh('release', 'view', top.tagName, '--json', 'publishedAt,assets');
const files = r.assets.filter((a) => a.name.endsWith('.dmg')).map((a) => ({ name: a.name, size: a.size })).sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(join(import.meta.dirname, '../releases.json'), `${JSON.stringify({ version: top.tagName.slice(1), at: r.publishedAt.slice(0, 10), published: all.map((x) => x.tagName.slice(1)), files }, null, 1)}\n`);
console.log(`${top.tagName}, ${files.length} installers; published: ${all.map((x) => x.tagName).join(', ')}`);
