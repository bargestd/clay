// Shop sign and awning colours. One palette shared by the facade shader (painted sign band), the instanced props (sign boards and
// awnings) and the placement code in the workers, so a board lands exactly on its painted band and has the same colour.
// Hex values are sRGB.
export const SHOP_COLOURS = [0xc8302c, 0x2d5fb0, 0xe5c02a, 0x3a8c46, 0xe6e6e6, 0xd9792b, 0xc7578f, 0x1a8a8a] as const;

/** Colour index of the shop in bay `bay` of a wall segment, from the segment's hash byte and the building's seed byte. The facade
 *  shader computes the same with small exact floats (FACADE_GLSL, `signColour`). */
export function shopColourIndex(hash255: number, bay: number, seed255: number): number {
  return (hash255 * 5 + bay * 3 + seed255) % SHOP_COLOURS.length;
}

/** `variant` of a sign or awning instance: width in decimetres (6 bits, up to 6.3 m) and the colour index above it */
export const shopVariant = (width: number, colour: number): number => Math.min(63, Math.round(width * 10)) | (colour << 6);
