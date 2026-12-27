// A file of the editor's written whole, and only onto the version the page says it read (the `x-onto` header: the file's
// SHA-256, '' for none): 409 when it is another by now, so a tab left open cannot save over newer work (src/data/editFile.ts
// then reads the new one and lays its own changes over it). One write at a time, so two Saves at once cannot both pass.
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';

let last = Promise.resolve();

/** true when written, false when the file is another than `onto` */
export function writeOnto(file, onto, text) {
  const mine = last.then(async () => {
    const now = await readFile(file).then((b) => createHash('sha256').update(b).digest('hex'), (e) => { if (e.code === 'ENOENT') return ''; throw e; });
    if (now !== onto) return false;
    // (written whole and renamed, so a reader never sees half a file)
    await writeFile(`${file}.tmp`, text);
    await rename(`${file}.tmp`, file);
    return true;
  });
  last = mine.catch(() => {});
  return mine;
}
