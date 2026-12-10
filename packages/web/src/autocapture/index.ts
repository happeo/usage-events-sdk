import type { Tracker } from "@happeo/usage-events-monitoring-core";
import { installClickCapture } from "./click.js";
import { installNavigationCapture } from "./navigation.js";
import { installNetworkCapture } from "./network.js";
import type { AutocaptureOptions } from "./types.js";

const DEFAULT_CLICK_EVENT = "$click";
const DEFAULT_PAGEVIEW_EVENT = "$pageview";
const DEFAULT_HTTP_REQUEST_EVENT = "$http_request";
// Capture every click by default, not just elements tagged with
// data-tracker — requiring opt-in tagging meant most real clicks (e.g. nav
// links without the attribute) were silently never captured at all.
// data-tracker is still attached as enrichment (click.ts's data_tracker
// field) whenever present; it just no longer gates capture.
const DEFAULT_CLICK_ATTRIBUTE: string | false = false;

let installed = false;

/**
 * Wires DOM click capture, SPA pageview capture, and fetch/XHR capture
 * into `tracker`.
 *
 * @param tracker - The tracker captured events are sent through.
 * @param endpoint - Must be the same endpoint the tracker sends to, so
 *   network capture can exclude the SDK's own outgoing requests.
 * @param options - Per-capture-type on/off switches, the click attribute
 *   filter, and event-name overrides. See {@link AutocaptureOptions}.
 * @returns An `uninstall()` that removes every listener/patch — call it
 *   before installing again (e.g. on hot-reload) so patches don't stack.
 */
export function installAutocapture(
  tracker: Tracker,
  endpoint: string,
  options: AutocaptureOptions = {}
): () => void {
  if (installed) {
    console.warn("usage-events-monitoring: autocapture is already installed; call the previous uninstall() first");
    return () => {};
  }
  installed = true;

  const teardown: Array<() => void> = [];

  if (options.clicks !== false) {
    const attributeFilter = options.clickAttribute === undefined ? DEFAULT_CLICK_ATTRIBUTE : options.clickAttribute;
    teardown.push(installClickCapture(tracker, options.eventNames?.click ?? DEFAULT_CLICK_EVENT, attributeFilter));
  }

  if (options.pageviews !== false) {
    teardown.push(installNavigationCapture(tracker, options.eventNames?.pageview ?? DEFAULT_PAGEVIEW_EVENT));
  }

  if (options.network !== false) {
    teardown.push(
      installNetworkCapture(tracker, options.eventNames?.httpRequest ?? DEFAULT_HTTP_REQUEST_EVENT, endpoint)
    );
  }

  return () => {
    teardown.forEach((fn) => fn());
    installed = false;
  };
}

export type { AutocaptureOptions } from "./types.js";
