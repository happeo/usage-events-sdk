import type { Tracker } from "@happeo/usage-events-monitoring-core";

/** A subscription handle, matching the shape RN's `AppState.addEventListener`
 * returns (`NativeEventSubscription`). */
export interface AppStateSubscription {
  remove(): void;
}

/** Matches the shape of RN's `AppState` module. Taking it as a parameter
 * (rather than importing `react-native` directly) keeps this package
 * dependency- and native-linking-free — the consuming app wires in its own
 * `AppState` import, the same dependency-injection pattern `storage.ts`
 * uses for AsyncStorage. */
export interface AppStateLike {
  addEventListener(eventName: "change", listener: (status: string) => void): AppStateSubscription;
}

let installed = false;

/**
 * Flushes the queue whenever the app transitions to the background —
 * mobile's equivalent of the web adapter's beacon-flush-on-unload, since
 * there's no page-close event on a native app, just a lifecycle state
 * change. Unlike the web adapter, this uses the normal async `flush()`
 * rather than `flushSync`: backgrounding a RN app doesn't stop JS
 * execution the way a closing browser tab can cancel an in-flight
 * `fetch()`, so there's no need for a synchronous-only delivery path here.
 *
 * Only triggers on a transition *into* `"background"` specifically — not
 * `"inactive"` (a transient iOS state during interruptions like an
 * incoming call or the app-switcher UI, which usually returns to
 * `"active"` moments later) — to avoid flushing on every brief blip.
 *
 * @param tracker - The tracker to flush on backgrounding.
 * @param appState - An `AppState`-shaped module, typically RN's own
 *   `AppState` export.
 * @returns A teardown function that removes the subscription.
 */
export function installAppStateFlush(tracker: Tracker, appState: AppStateLike): () => void {
  if (installed) {
    console.warn("usage-events-monitoring: app state flush is already installed; call the previous uninstall() first");
    return () => {};
  }
  installed = true;

  let lastStatus = "active";
  const handleChange = (status: string): void => {
    if (status === "background" && lastStatus !== "background") {
      void tracker.flush();
    }
    lastStatus = status;
  };

  const subscription = appState.addEventListener("change", handleChange);

  return () => {
    subscription.remove();
    installed = false;
  };
}
