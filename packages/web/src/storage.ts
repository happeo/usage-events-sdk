import type { StorageAdapter } from "@happeo/usage-events-monitoring-core";

/**
 * A {@link StorageAdapter} backed by `window.localStorage`, for persisting
 * the pending-event queue across page reloads.
 *
 * @returns A {@link StorageAdapter}. All methods fail soft (resolve rather
 *   than throw) if `localStorage` is unavailable (quota exceeded, private
 *   browsing) — tracking still works, it just won't survive a reload.
 */
export function createLocalStorageAdapter(): StorageAdapter {
  return {
    /** @param key - The storage key. @returns The stored string, or null. */
    async getItem(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    /** @param key - The storage key. @param value - The string to store. */
    async setItem(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage unavailable (quota exceeded, private browsing) — queued
        // events just won't survive a reload; in-memory tracking still works.
      }
    },
    /** @param key - The storage key to remove. */
    async removeItem(key) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // See getItem/setItem.
      }
    },
  };
}
