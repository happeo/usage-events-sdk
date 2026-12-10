import { describe, expect, it, vi } from "vitest";
import { installAppStateFlush } from "./app-state-flush.js";
import type { AppStateLike, AppStateSubscription } from "./app-state-flush.js";
import type { Tracker } from "@happeo/usage-events-monitoring-core";

function createMockTracker() {
  let flushCalls = 0;
  const tracker: Tracker = {
    track: () => {},
    flush: async () => {
      flushCalls += 1;
    },
    flushSync: () => {},
    destroy: () => {},
  };
  return { tracker, getFlushCalls: () => flushCalls };
}

function createMockAppState() {
  let listener: ((status: string) => void) | undefined;
  const removeFn = vi.fn();
  const addEventListener = vi.fn(
    (_eventName: "change", handler: (status: string) => void): AppStateSubscription => {
      listener = handler;
      return { remove: removeFn };
    }
  );
  const appState: AppStateLike = { addEventListener };
  return {
    appState,
    emit: (status: string) => listener?.(status),
    addEventListener,
    removeFn,
  };
}

describe("installAppStateFlush", () => {
  it("flushes on a transition from active to background", async () => {
    const { tracker, getFlushCalls } = createMockTracker();
    const { appState, emit } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    emit("background");
    await Promise.resolve();

    expect(getFlushCalls()).toBe(1);
    uninstall();
  });

  it("does not flush on a transition to inactive", async () => {
    const { tracker, getFlushCalls } = createMockTracker();
    const { appState, emit } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    emit("inactive");
    await Promise.resolve();

    expect(getFlushCalls()).toBe(0);
    uninstall();
  });

  it("does not flush again on a redundant background->background event", async () => {
    const { tracker, getFlushCalls } = createMockTracker();
    const { appState, emit } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    emit("background");
    emit("background");
    await Promise.resolve();

    expect(getFlushCalls()).toBe(1);
    uninstall();
  });

  it("flushes again on a second active->background transition", async () => {
    const { tracker, getFlushCalls } = createMockTracker();
    const { appState, emit } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    emit("background");
    emit("active");
    emit("background");
    await Promise.resolve();

    expect(getFlushCalls()).toBe(2);
    uninstall();
  });

  it("removes the subscription on uninstall", () => {
    const { tracker } = createMockTracker();
    const { appState, removeFn } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    uninstall();

    expect(removeFn).toHaveBeenCalledTimes(1);
  });

  it("warns and no-ops on a second install before the first is torn down", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { tracker } = createMockTracker();
    const { appState } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    const secondUninstall = installAppStateFlush(tracker, appState);

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("already installed"));
    secondUninstall(); // no-op, should not throw
    uninstall();
    warnSpy.mockRestore();
  });

  it("allows reinstalling after uninstall", () => {
    const { tracker } = createMockTracker();
    const { appState } = createMockAppState();

    const uninstall = installAppStateFlush(tracker, appState);
    uninstall();

    const reinstallUninstall = installAppStateFlush(tracker, appState);
    expect(reinstallUninstall).toBeInstanceOf(Function);
    reinstallUninstall();
  });
});
