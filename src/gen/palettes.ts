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

// ---- M5: palettes indexed by the pipeline's neighbour-aware colour assignment (typology.py: 16 wall colours, 12 roof
// colours; no two buildings within 3 m share an index). Colours come from the M5 reference pass (docs/reference-notes.md).

/** Dense and older residential areas: dusty plaster, faded pastels, unpainted sandcrete. */
export const RES_DULL = ['#d9cdb5', '#cfc4ac', '#e3dcc9', '#b9b0a0', '#a8a49a', '#9a968c', '#c9b79a', '#d6b99a', '#cda98a', '#c4d0c0',
  '#bccbd3', '#e0d3a5', '#d9c2b8', '#b3a99b', '#e8e1d2', '#c2b49c'].map(lin);
/** Estates and suburbs: fresher paint, whites, creams, pastels. */
export const RES_BRIGHT = ['#f4efe4', '#efe7d8', '#f1e3c1', '#e8d68a', '#e3c9a2', '#d9a98d', '#bcd3b8', '#b6cbe0', '#c9b6d6', '#e9c9b6',
  '#d6d0c4', '#f2f2ee', '#dcc7a1', '#cfdad2', '#e5d0c9', '#c5b8a4'].map(lin);
export const COM_WALL = ['#f1eee6', '#e6dfd0', '#e9d9a8', '#d3d8da', '#b8c7d2', '#dcd1bd', '#c9cfc6', '#e2c9a0', '#cdbfa8', '#d7e0e3', '#efe5d0',
  '#c4b9a8', '#e8ddc4', '#bfc8cc', '#dbc7b6', '#cbd0c1'].map(lin);
export const IND_WALL = ['#c8c4bc', '#b9b6ae', '#d4d0c6', '#a9aaa6', '#9fa4a0', '#c2c7c3', '#b4b9b5', '#d9d6cd', '#a7ada8', '#bdb7aa', '#8f9490',
  '#cfcbc1', '#aeb4b0', '#c9c5b9', '#b3b0a6', '#a3a09a'].map(lin);
export const KIOSK_WALL = ['#3f6f9a', '#9a3f3a', '#4f7f4a', '#c9a23a', '#8a8d8f', '#d65a9a', '#7a4a9a', '#d9702a', '#2f8f8f', '#e8e4d8', '#b83a30',
  '#2f5f9f', '#5a8f3f', '#d9b13a', '#a05aa5', '#3a3a40'].map(lin);
export const WORSHIP_WALL = ['#f1ece2', '#e8e0cf', '#f4f1ea', '#e0e6e8', '#d9e3d4', '#ece6d6', '#f0e8d0', '#dfe5ea', '#e5ddc8', '#d6e0cf', '#f2efe6',
  '#e2d9c3', '#e9eee8', '#d8dfe4', '#f3ead6', '#ddd6c6'].map(lin);
export const TOWER_WALL = ['#9fb3c4', '#c9d3db', '#d8d6cf', '#a8b7b3', '#e3e0d8', '#8fa7ba', '#b7c6cf', '#9db7b0', '#c5ced4', '#aab9c9', '#d4dadd',
  '#98aebf', '#bcc9c4', '#cfd5d8', '#a2b4c0', '#dcd9d0'].map(lin);
export const INST_WALL = ['#efe9d8', '#e9e2cf', '#f4efe2', '#e3d9b8', '#d8e0cf', '#e8dec0', '#dfe6e0', '#f1ead8', '#e5dcc2', '#dfd8c8', '#ece4ce',
  '#d9dfd2', '#f2ecdc', '#e2dac4', '#d6dccf', '#eae3d2'].map(lin);

/** Corrugated sheet by district: rust-brown and galvanised grey dominate dense areas, painted colours the suburbs. */
export const SHEET_INFORMAL = ['#8a4b32', '#7c4a38', '#9a5b3c', '#8c4a33', '#6e4030', '#a0603f', '#7a4634', '#8f9296', '#a6a9ab', '#7e8184', '#5e3f33',
  '#6a7482'].map(lin);
export const SHEET_PLANNED = ['#8a4b32', '#9a5b3c', '#7c4a38', '#a6a9ab', '#8f9296', '#8f3a2c', '#a64a36', '#4d6a85', '#5f7f64', '#6c4a3a', '#5f6368',
  '#b0a28c'].map(lin);
export const SHEET_ESTATE = ['#a0402f', '#b5523a', '#6c4a3a', '#4e3a32', '#3f6b4a', '#34587f', '#8f9296', '#4a4d52', '#335f4d', '#7a2e2e', '#8a4b32',
  '#d8d4c8'].map(lin);
export const TILE_ROOF = ['#a0523a', '#b35f3f', '#8e4a35', '#a85a40', '#b86a48', '#94503a', '#a65c3c', '#9a4e38', '#b46444', '#8a4632', '#a35b42',
  '#bb6a4a'].map(lin);
export const CONCRETE_ROOF = ['#aca69c', '#bab4aa', '#9d978e', '#c4beb4', '#8f8a82', '#b5b0a4', '#a39d92', '#c9c3b8', '#979288', '#bfb9ae', '#a8a298',
  '#cfc9be'].map(lin);
