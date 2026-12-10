import type { Tracker } from "@happeo/usage-events-monitoring-core";

let installed = false;

/**
 * Flushes any queued events via `navigator.sendBeacon` when the page
 * becomes hidden or is about to unload. A normal `fetch`-based `flush()`
 * can get cancelled mid-flight when the page closes; `sendBeacon` is
 * designed to reliably deliver even then.
 *
 * Listens for `visibilitychange` → `"hidden"` (the recommended modern
 * signal — fires reliably on mobile Safari and bfcache navigations, unlike
 * the deprecated/unreliable `beforeunload`/`unload`) plus `pagehide` as a
 * fallback for cases `visibilitychange` misses. Note `"hidden"` doesn't
 * necessarily mean the page is closing (switching tabs triggers it too);
 * flushing eagerly in that case is still correct, it's just earlier
 * delivery than the next scheduled flush would have been.
 *
 * @param tracker - The tracker whose queue should be beacon-flushed.
 * @param endpoint - The ingestion endpoint to send the beacon to.
 * @returns A teardown function that removes both listeners.
 */
export function installBeaconFlush(tracker: Tracker, endpoint: string): () => void {
  if (installed) {
    console.warn("usage-events-monitoring: beacon flush is already installed; call the previous uninstall() first");
    return () => {};
  }
  installed = true;

  /** Sends everything currently queued as a single beacon. */
  const flush = (): void => {
    tracker.flushSync((events) => {
      if (events.length === 0) {
        return true;
      }
      const blob = new Blob([JSON.stringify({ events })], { type: "application/json" });
      return navigator.sendBeacon(endpoint, blob);
    });
  };

  const handleVisibilityChange = (): void => {
    if (document.visibilityState === "hidden") {
      flush();
    }
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("pagehide", flush);

  return () => {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("pagehide", flush);
    installed = false;
  };
}
