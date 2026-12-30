import { expect, it } from "vitest";

import { DEFAULT_PREFERENCES } from "../state/reducer";
import type { PlayerRuntime } from "../twitch/runtime";
import { describeStatus, isAudible } from "./status";

const runtime = (changes: Partial<PlayerRuntime>): PlayerRuntime => ({
  status: "playing",
  soundBlocked: false,
  qualities: [],
  error: null,
  ...changes,
});
const stream = { channel: "aa", offCanvas: false, ...DEFAULT_PREFERENCES };

it("says nothing while a stream plays or is paused, and explains everything else", () => {
  expect(describeStatus(runtime({}))).toBeNull();
  expect(describeStatus(runtime({ status: "paused" }))).toBeNull();
  expect(describeStatus(undefined)).toBe("Loading");
  expect(describeStatus(runtime({ soundBlocked: true }))).toBe("Click the page for sound");
  for (const status of ["loading", "starting", "offline", "blocked", "stalled", "error"] as const) {
    expect(describeStatus(runtime({ status })), status).toBeTruthy();
  }
});

it("counts a stream as audible only when its sound really plays", () => {
  expect(isAudible(stream, runtime({}))).toBe(true);
  expect(isAudible(stream, undefined)).toBe(false);
  expect(isAudible(stream, runtime({ status: "offline" }))).toBe(false);
  expect(isAudible(stream, runtime({ soundBlocked: true }))).toBe(false);
  expect(isAudible({ ...stream, muted: true }, runtime({}))).toBe(false);
  expect(isAudible({ ...stream, volume: 0 }, runtime({}))).toBe(false);
});
