import type { StorageAdapter } from "@happeo/usage-events-monitoring-core";

/** Matches the shape of @react-native-async-storage/async-storage's default
 * export. Taking it as a parameter (rather than importing the package
 * directly) keeps this package dependency- and native-linking-free — the
 * consuming app wires in whichever storage it already has installed. */
interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Wraps an app-supplied AsyncStorage-like module as a {@link StorageAdapter}.
 *
 * @param asyncStorage - Typically `AsyncStorage` from
 *   `@react-native-async-storage/async-storage`, or any object with the
 *   same `getItem`/`setItem`/`removeItem` shape.
 * @returns A {@link StorageAdapter} backed by `asyncStorage`.
 */
export function createAsyncStorageAdapter(asyncStorage: AsyncStorageLike): StorageAdapter {
  return asyncStorage;
}

/**
 * An in-memory {@link StorageAdapter} — no persistence across process
 * restarts. Default when no persistent storage is wired in: queued events
 * survive app backgrounding but not a kill/relaunch. Fine for development;
 * pass `createAsyncStorageAdapter(AsyncStorage)` in the real app.
 *
 * @returns A {@link StorageAdapter} backed by an in-memory `Map`.
 */
export function createInMemoryStorageAdapter(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    /** @param key - The storage key. @returns The stored string, or null. */
    async getItem(key) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    /** @param key - The storage key. @param value - The string to store. */
    async setItem(key, value) {
      store.set(key, value);
    },
    /** @param key - The storage key to remove. */
    async removeItem(key) {
      store.delete(key);
    },
  };
}
