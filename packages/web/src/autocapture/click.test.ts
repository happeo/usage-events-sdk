import { describe, expect, it } from "vitest";
import { installClickCapture } from "./click.js";
import type { Tracker } from "@happeo/usage-events-monitoring-core";

function createMockTracker() {
  const calls: Array<{ eventType: string; metadata?: Record<string, unknown> }> = [];
  const tracker: Tracker = {
    track: (eventType, metadata) => {
      calls.push({ eventType, metadata });
    },
    flush: async () => {},
    flushSync: () => {},
    destroy: () => {},
  };
  return { tracker, calls };
}

function click(el: Element): void {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

describe("installClickCapture", () => {
  it("tracks a click on an element carrying the filter attribute, with its value as data_tracker", () => {
    document.body.innerHTML = '<button data-tracker="save-button">Save</button>';
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", "data-tracker");
    click(button);
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].eventType).toBe("$click");
    expect(calls[0].metadata).toMatchObject({ tag: "button", data_tracker: "save-button" });
  });

  it("does not track a click on an element without the filter attribute", () => {
    document.body.innerHTML = "<button>Untracked</button>";
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", "data-tracker");
    click(button);
    uninstall();

    expect(calls).toHaveLength(0);
  });

  it("tracks a click on a descendant of an element carrying the filter attribute", () => {
    document.body.innerHTML = '<div data-tracker="card"><span>inner text</span></div>';
    const span = document.querySelector("span")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", "data-tracker");
    click(span);
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata).toMatchObject({ tag: "div", data_tracker: "card" });
  });

  it("tracks every click when attributeFilter is false", () => {
    document.body.innerHTML = "<button>Anything</button>";
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", false);
    click(button);
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata).toMatchObject({ tag: "button" });
  });

  it("still attaches data_tracker when attributeFilter is false but the element has the tag", () => {
    document.body.innerHTML = '<button data-tracker="save-button">Save</button>';
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    // Capture every click (no gating), but the data-tracker tag — Pendo's
    // own convention — must still flow with the event whenever present,
    // independent of whatever gates capture.
    const uninstall = installClickCapture(tracker, "$click", false);
    click(button);
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata).toMatchObject({ data_tracker: "save-button" });
  });

  it("still attaches data_tracker when capture is gated by a different attribute", () => {
    document.body.innerHTML = '<button data-qa="save-btn" data-tracker="save-button">Save</button>';
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", "data-qa");
    click(button);
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata).toMatchObject({ data_tracker: "save-button" });
  });

  it("omits data_tracker when the element has no data-tracker attribute", () => {
    document.body.innerHTML = "<button>Anything</button>";
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", false);
    click(button);
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata?.data_tracker).toBeUndefined();
  });

  it("stops tracking after uninstall", () => {
    document.body.innerHTML = '<button data-tracker="save-button">Save</button>';
    const button = document.querySelector("button")!;
    const { tracker, calls } = createMockTracker();

    const uninstall = installClickCapture(tracker, "$click", "data-tracker");
    uninstall();
    click(button);

    expect(calls).toHaveLength(0);
  });
});
