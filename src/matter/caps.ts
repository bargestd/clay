// What each preset lets the materials engine do at once (Quality.matter): the physics is the same on all four, what comes of it is
// bounded: loose pieces lying about, pieces a thing breaks into, hits and scrapes heard at once, cloth and soft things that truly bend
// (0: drawn still, and solid). Off (0): no engine, no draw, nothing.
import type { Caps } from './protocol';
export const MATTER_CAPS: readonly Caps[] = [[0, 0, 0, 0, 0], [32, 4, 4, 1, 0], [64, 8, 6, 2, 0], [96, 14, 10, 3, 2], [128, 20, 16, 4, 4]];
