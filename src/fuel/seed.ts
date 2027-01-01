/** a station's own number, from its id (FNV-1a): what varies from one to the next is picked by it */
export function seedOf(id: string): number { let h = 2166136261; for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619); return h >>> 0; }
