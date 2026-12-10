import { defineConfig } from "vitest/config";
import { resolve } from "path";
import dts from "vite-plugin-dts";

export default defineConfig({
  plugins: [
    // Bundles every .d.ts this package emits — including types that
    // originate in @happeo/usage-events-monitoring-core — into one self-contained
    // dist/index.d.ts, the same way the JS bundle below is already
    // self-contained. Without bundleTypes, the emitted declarations would
    // still say `from "@happeo/usage-events-monitoring-core"`, a package that's
    // never published and that consumers of just this tarball don't have.
    // bundledPackages is required: without it, API Extractor treats
    // @happeo/usage-events-monitoring-core as a genuine external dependency (it
    // resolves through node_modules via the npm workspace symlink) and
    // keeps the import instead of inlining its types.
    dts({ bundleTypes: { bundledPackages: ["@happeo/usage-events-monitoring-core"] } }),
  ],
  build: {
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      name: "UsageEventsMonitoringWeb",
      fileName: "usage-events-monitoring-web",
    },
  },
  test: {
    environment: "jsdom",
  },
});
