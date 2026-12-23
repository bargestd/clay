// A model's file as a GLB, for the tools: some models ship zipped (gzip: tools/hero/nearpack.mjs; the game reads them
// through src/data/unzip.ts), the others as they are, and the file's first two bytes say which.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

/** the bytes as they were before the zip; a file that is not zipped comes back as it is */
export const unzipped = (buf) => (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf);
/** a GLB from the disk, whichever way it is kept */
export const readGlb = (path) => unzipped(readFileSync(path));
