// Imported for its effect, before Clay's main.ts: the humans row and the Assets section are registered before Clay's
// editor mounts and seeds its rows (src/editor/human/clay.tsx).
import { registerAdam } from './clay';

registerAdam();
