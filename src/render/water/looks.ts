// The looks gpuocean has for inland water (its presets), as the water worker's look grid numbers them (1 + the
// index; 0 = no water; the editor's bodies with looks of their own come after). A module of its own so that the page
// can read it without loading the worker's code.
export const INLAND_LOOKS = ['lake', 'river', 'lagoon'] as const;
export type InlandLook = (typeof INLAND_LOOKS)[number];
