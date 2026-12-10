import type { Tracker } from "@happeo/usage-events-monitoring-core";

/** The attribute whose value, when present, always rides along on a
 * `$click` event as `data_tracker` — matching the existing Pendo
 * integration's convention (see docs/current-pendo-setup.md), so the same
 * markup works unchanged and the tag alone is enough to build a dashboard
 * off of. This is intentionally independent of `attributeFilter` below:
 * whether `data-tracker` *gates* capture and whether its value gets
 * attached are two separate questions — the value must flow whenever the
 * attribute is present, even if capture is gated by a different attribute
 * or not gated at all. */
const DATA_TRACKER_ATTRIBUTE = "data-tracker";

/**
 * Walks up from `el` through its ancestors looking for the first one
 * carrying `attribute`.
 *
 * @param el - The element to start from (inclusive).
 * @param attribute - The attribute name to look for.
 * @returns The closest matching element, or null if none is found.
 */
function closestWithAttribute(el: Element | null, attribute: string): Element | null {
  let node: Element | null = el;
  while (node) {
    if (node.hasAttribute(attribute)) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Builds the metadata object sent with a `$click` event.
 *
 * @param el - The element to describe (the matched element, when an
 *   attribute filter is used — not necessarily the literal click target).
 * @returns A metadata object: tag, id, classes, truncated text, href (for
 *   anchors), and data_tracker (always looked up independently of
 *   whatever attribute gated capture, if any — see DATA_TRACKER_ATTRIBUTE).
 */
function describeElement(el: Element): Record<string, unknown> {
  const text = el.textContent?.trim().slice(0, 200);
  const trackerTagEl = closestWithAttribute(el, DATA_TRACKER_ATTRIBUTE);
  return {
    tag: el.tagName.toLowerCase(),
    id: el.id || undefined,
    classes: typeof el.className === "string" && el.className ? el.className : undefined,
    text: text || undefined,
    href: el instanceof HTMLAnchorElement ? el.href : undefined,
    data_tracker: trackerTagEl?.getAttribute(DATA_TRACKER_ATTRIBUTE) ?? undefined,
  };
}

/**
 * Attaches a single capture-phase click listener (so a click is still
 * recorded even if the app calls stopPropagation() on the way up — the same
 * approach PostHog's autocapture uses).
 *
 * @param tracker - The tracker to send `$click` events through.
 * @param eventName - The event_type to use for captured clicks.
 * @param attributeFilter - An attribute name: only clicks on an element (or
 *   an ancestor) carrying it are tracked. Pass `false` to track every
 *   click. Only gates *whether* a click is captured — `data-tracker`'s
 *   value (see DATA_TRACKER_ATTRIBUTE) is attached whenever present,
 *   regardless of this setting.
 * @returns A teardown function that removes the listener.
 */
export function installClickCapture(
  tracker: Tracker,
  eventName: string,
  attributeFilter: string | false
): () => void {
  const handler = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    if (attributeFilter === false) {
      tracker.track(eventName, describeElement(target));
      return;
    }

    const matched = closestWithAttribute(target, attributeFilter);
    if (matched) {
      tracker.track(eventName, describeElement(matched));
    }
  };

  document.addEventListener("click", handler, true);
  return () => document.removeEventListener("click", handler, true);
}
