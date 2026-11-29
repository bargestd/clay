import { readFileSync } from 'node:fs';
import { decodeHeadAsset, type HeadAsset } from '../../src/head/headAsset';
import { setHeadField } from '../../src/head/headSdf';
import { decodeSdfGrid, type SdfGrid } from '../../src/head/sdfGrid';
import { scalpCandidates, type ScalpCandidates } from '../../src/hair/generate';

let head: HeadAsset | null = null;
let field: SdfGrid | null = null;
let scalp: ScalpCandidates | null = null;

function readAsset(name: string): ArrayBuffer {
  const buf = readFileSync(new URL(`../../public/assets/${name}`, import.meta.url));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

/** Loads the baked head distance field and installs it for hair collision. */
export function loadField(): SdfGrid {
  if (!field) {
    field = decodeSdfGrid(readAsset('head_sdf.bin'));
    setHeadField(field);
  }
  return field;
}

export function loadHead(): HeadAsset {
  if (!head) head = decodeHeadAsset(readAsset('head.bin'));
  loadField();
  return head;
}

export function loadScalp(): ScalpCandidates {
  if (!scalp) scalp = scalpCandidates(loadHead().positions);
  return scalp;
}
