// A fetched file's bytes: unzipped with the browser's own DecompressionStream where they are gzip (the pipeline and the
// packers zip what they ship), as they are otherwise (a plain file, or a host that set Content-Encoding and had the
// browser unzip it on the way). The binary containers have the same in fetchContainer (container.ts).
export async function unzipped(raw: ArrayBuffer): Promise<ArrayBuffer> {
  const h = new Uint8Array(raw, 0, Math.min(2, raw.byteLength));
  if (h.length < 2 || h[0] !== 0x1f || h[1] !== 0x8b) return raw;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
