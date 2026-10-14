/**
 * Editor preferences that outlive a reload.
 *
 * These are *chrome* settings — which docks are showing, and whatever joins them
 * later — not scene data. Scene data belongs in the project file
 * (`io/serialize.ts`); a preference is per-machine and must never travel with a
 * world.
 *
 * The shape mirrors the game's persisted stores (`features/flight-sim/
 * treeModeStore.ts` and friends): a namespaced `localStorage` key, an
 * availability guard, and a `try` around every access. It is written here rather
 * than imported from the game because the two apps are separate Vite entry
 * points that share nothing but `three`/React/Zustand — see CLAUDE.md.
 *
 * The store is a parameter, not a global lookup, so the encode/decode round-trip
 * is testable in Node where there is no `window`.
 */

/** The slice of `Storage` a preference needs. */
export interface PreferenceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Namespaced so the editor never collides with the game's own keys on localhost. */
const KEY_PREFIX = 'aero-sculptor.';

const PROBE_KEY = `${KEY_PREFIX}probe`;

/**
 * `window.localStorage`, or `null` where there is none (the vitest suites run in
 * Node) or where the browser refuses it. The probe read is deliberate: Safari's
 * private mode and a third-party-storage block both pass the `typeof` check and
 * then throw on first access.
 */
export function browserPreferenceStore(): PreferenceStore | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return null;
  try {
    window.localStorage.getItem(PROBE_KEY);
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Read one preference. Returns `null` for "absent or unusable" — a missing key,
 * storage that throws, malformed JSON, or a value `decode` rejects — so every
 * caller has exactly one fallback path to write.
 */
export function readPreference<T>(
  store: PreferenceStore | null,
  key: string,
  decode: (raw: unknown) => T | null,
): T | null {
  if (store === null) return null;
  try {
    const raw = store.getItem(KEY_PREFIX + key);
    if (raw === null) return null;
    return decode(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/** Write one preference. Failure is silent: the running session still honours the choice. */
export function writePreference(store: PreferenceStore | null, key: string, value: unknown): void {
  if (store === null) return;
  try {
    store.setItem(KEY_PREFIX + key, JSON.stringify(value));
  } catch {
    // Persistence is a convenience, never a precondition.
  }
}
