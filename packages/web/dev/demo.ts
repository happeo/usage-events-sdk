import {
  createTracker,
  type Tracker,
  type TransportAdapter,
  createLocalStorageAdapter,
  installAutocapture,
  installBeaconFlush,
} from "../src/index.js";

/**
 * Local dev-server demo ONLY — loaded exclusively by this package's own
 * `index.html` (via `npm run dev`). Never imported from `src/`: importing
 * this package's public entry (`src/index.ts`) must have zero side
 * effects. This file used to BE part of `src/index.ts`, auto-running on
 * any import — which meant any real consumer (e.g. react-ng-bridge)
 * merely importing `createTracker`/`installAutocapture` silently created
 * a second, hidden demo tracker first, tripping the singleton guards in
 * `installAutocapture`/`installBeaconFlush` before the consumer's own
 * calls ever ran. Keeping this demo physically outside `src/` makes that
 * class of bug structurally impossible to reintroduce.
 */

const DEMO_ENDPOINT = "https://ingest.example.internal/events";

const consoleTransport: TransportAdapter = {
  /** @param events - Logs the batch instead of sending it anywhere. */
  async send(events) {
    console.log("[usage-events-monitoring/web] would send", events);
  },
};

function initWeb(): Tracker {
  const tracker = createTracker({
    endpoint: DEMO_ENDPOINT,
    tenantId: "demo-tenant",
    platform: "web",
    getSessionId: () => "demo-session",
    storage: createLocalStorageAdapter(),
    transport: consoleTransport,
    batchSize: 1,
  });

  tracker.track("sdk_initialized");
  installAutocapture(tracker, DEMO_ENDPOINT);
  installBeaconFlush(tracker, DEMO_ENDPOINT);
  return tracker;
}

initWeb();
