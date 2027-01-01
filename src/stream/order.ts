/** Render order: opaque detail (0) before the drain stencil mask (5) before terrain and road surfaces (10). */
export const ORDER = { detail: 0, mask: 5, cut: 10 } as const;
