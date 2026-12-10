// core is never published as its own package — its code is already bundled
// into this package's JS output (confirmed: the compiled output is fully
// self-contained), and `vite-plugin-dts`'s bundleTypes/bundledPackages
// config does the equivalent for the .d.ts output. Re-exporting everything
// here is what actually makes that true for consumers: without this,
// `createTracker`, `Tracker`, `StorageAdapter`, etc. would be usable only
// internally in this file, with no way for a consumer to import them.
export * from "@happeo/usage-events-monitoring-core";

export { createLocalStorageAdapter } from "./storage.js";
export { installAutocapture } from "./autocapture/index.js";
export type { AutocaptureOptions } from "./autocapture/index.js";
export { installBeaconFlush } from "./beacon-flush.js";

// This file is the package's public entry point — every consumer's
// `import ... from "@happeo/usage-events-monitoring-web"` runs this
// module's top-level code. It must stay side-effect-free: no tracker
// creation, no installAutocapture/installBeaconFlush calls, nothing that
// runs just because the package was imported. (It used to call an
// auto-running demo here — see dev/demo.ts for why that was a real bug,
// not just a style preference: it silently consumed the singleton guards
// in installAutocapture/installBeaconFlush before a real consumer's own
// calls ever ran, so autocapture/beacon-flush never actually wired up for
// the consumer's real tracker.)
