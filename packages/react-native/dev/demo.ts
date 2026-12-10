import {
  createTracker,
  type Tracker,
  type TransportAdapter,
  createInMemoryStorageAdapter,
  installAppStateFlush,
  type AppStateLike,
} from "../src/index.js";

/**
 * Local demo ONLY — run via `npm run demo` (tsx), never imported from
 * `src/`. Importing this package's public entry (`src/index.ts`) must have
 * zero side effects. This file used to BE part of `src/index.ts`,
 * auto-running on any import — the same bug found (the hard way) in the
 * `web` package's equivalent: a real consumer merely importing
 * `createTracker`/`installAppStateFlush` would have silently created a
 * second, hidden demo tracker first, tripping `installAppStateFlush`'s
 * singleton guard before the consumer's own call ever ran. Keeping this
 * demo physically outside `src/` makes that class of bug structurally
 * impossible to reintroduce. See ../../web/dev/demo.ts for the sibling fix.
 */

const consoleTransport: TransportAdapter = {
  /** @param events - Logs the batch instead of sending it anywhere. */
  async send(events) {
    console.log("[usage-events-monitoring/react-native] would send", events);
  },
};

// Stand-in for RN's AppState in this plain-Node demo (there's no real app
// lifecycle to listen to here). A real app passes `AppState` imported from
// `react-native` instead.
const noopAppState: AppStateLike = {
  addEventListener: () => ({ remove: () => {} }),
};

function initReactNative(): Tracker {
  const tracker = createTracker({
    endpoint: "https://ingest.example.internal/events",
    tenantId: "demo-tenant",
    platform: "react-native",
    getSessionId: () => "demo-session",
    storage: createInMemoryStorageAdapter(),
    transport: consoleTransport,
    batchSize: 1,
  });

  tracker.track("sdk_initialized");
  installAppStateFlush(tracker, noopAppState);
  return tracker;
}

// Note for anyone running this file directly: createTracker() starts a
// setInterval for periodic flushing, so the process stays alive until
// tracker.destroy() is called (a real app calls this on unmount, not on
// every demo run) — Ctrl+C to exit.
initReactNative();
