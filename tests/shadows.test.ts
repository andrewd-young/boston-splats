import assert from "node:assert/strict";
import { test } from "node:test";
import { shadowKey } from "../src/shadows.ts";
import { Timeline, TRANSITION_SECONDS } from "../src/timeline.ts";

test("shadow cache follows asset changes and reversals, not the calendar", () => {
  const dates = [1877, 1976];
  const timeline = new Timeline(1975);
  const before = shadowKey(timeline, dates);
  timeline.advance(1978, TRANSITION_SECONDS / 2);
  const midway = shadowKey(timeline, dates);
  assert.notEqual(midway, before);
  timeline.advance(1978, TRANSITION_SECONDS / 2);
  const after = shadowKey(timeline, dates);
  assert.notEqual(after, midway);
  timeline.advance(2025, TRANSITION_SECONDS);
  assert.equal(shadowKey(timeline, dates), after);
  timeline.advance(1975, TRANSITION_SECONDS);
  assert.equal(shadowKey(timeline, dates), before);
});
