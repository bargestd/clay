// Accra palettes (sRGB hex, converted to linear bytes for vertex colours). M5 replaces these with type-aware
// trim sheets and weathering; M0 keeps the reference viewer's palettes plus a few type-specific ones.

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export type RGB = [number, number, number];

function lin(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(srgbToLinear(c) * 255)) as RGB;
}

export function rgb565ToLinear(v: number): RGB {
  const r = ((v >> 11) & 31) * 255 / 31, g = ((v >> 5) & 63) * 255 / 63, b = (v & 31) * 255 / 31;
  return [r, g, b].map((c) => Math.round(srgbToLinear(c) * 255)) as RGB;
}

export const WALLS = ['#efe7d8', '#e9dcc2', '#f4efe4', '#e2cba3', '#d6b089', '#c88f6d', '#e8dea4', '#bfd4c3', '#b8cbd9',
  '#d9d1c4', '#cdc3b1', '#e6cfc4', '#efe0b8', '#d8c7a8'].map(lin);
export const TALL = ['#9fb3c4', '#c9d3db', '#d8d6cf', '#a8b7b3', '#e3e0d8'].map(lin);
export const INDUSTRIAL = ['#c8c4bc', '#b9b6ae', '#d4d0c6', '#a9aaa6'].map(lin);
export const WORSHIP = ['#f1ece2', '#e8e0cf', '#f4f1ea'].map(lin);
export const CONTAINER = ['#3f6f9a', '#9a3f3a', '#4f7f4a', '#c9a23a', '#8a8d8f'].map(lin);
export const METAL = ['#8f9296', '#a6a9ab', '#7b5a45', '#8c4a33', '#9a5b3c', '#3f5f80', '#6e7b64', '#a19a8a', '#6c4a3a',
  '#b0b2b3'].map(lin);
export const CONCRETE = ['#aca69c', '#bab4aa', '#9d978e', '#c4beb4', '#8f8a82'].map(lin);
export const TILE = ['#a0523a', '#b35f3f', '#8e4a35'].map(lin);
