// Unlike the web package, core genuinely is a separate runtime dependency
// here (not bundled — this package ships plain tsc output, consumed
// through Metro). Re-exporting it anyway keeps the public API consistent
// across platforms: consumers get createTracker/Tracker/etc. from whichever
// platform package they installed, without needing to know core exists.
export * from "@happeo/usage-events-monitoring-core";

export { createAsyncStorageAdapter, createInMemoryStorageAdapter } from "./storage.js";
export { installAppStateFlush } from "./app-state-flush.js";
export type { AppStateLike, AppStateSubscription } from "./app-state-flush.js";

// This file is the package's public entry point — every consumer's
// `import ... from "@happeo/usage-events-monitoring-react-native"` runs
// this module's top-level code. It must stay side-effect-free: no tracker
// creation, no installAppStateFlush calls, nothing that runs just because
// the package was imported. (It used to call an auto-running demo here —
// see dev/demo.ts for why that was a real bug, not just a style
// preference: it silently consumed installAppStateFlush's singleton guard
// before a real consumer's own call ever ran, so AppState-driven flush
// never actually wired up for the consumer's real tracker. Found via the
// identical bug in the web package — see ../../web/src/index.ts.)
