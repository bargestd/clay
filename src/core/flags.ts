// Feature flags read from the page URL (the main thread forwards them to the workers in their init message).
//   ?m5=1   M5 building shells: straight-skeleton roofs, eaves, parapets, class-driven shaders (default off until M5 is
//           accepted; the data stays compatible either way)

export function m5Enabled(search: string = typeof location !== 'undefined' ? location.search : ''): boolean {
  return new URLSearchParams(search).get('m5') === '1';
}
