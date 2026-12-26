// The placed sounds as the domes (./soundDomes.ts) want them; src/editor/modules/sound.tsx, which holds them, says how
// to read them (`from`), so neither file needs the other to load first.
import type { SoundParams } from '@sculptor/modules/sound/soundCatalogue';

export interface Emitter { id: string; name: string; x: number; y: number; z: number; params: SoundParams; /** a row in Entities (none: a fishing beach's own) */ entity: boolean }
let read: () => Emitter[] = () => [];
export const from = (f: () => Emitter[]): void => { read = f; };
export const emitters = (): Emitter[] => read();
