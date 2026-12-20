import assert from "node:assert/strict";
import { test } from "node:test";
import { Timeline, FIRST_YEAR, LAST_YEAR, TRANSITION_SECONDS } from "../src/timeline.ts";

const TOWER = 1976;
const TRINITY = 1877;

test("pausing in 1978 lets the tower finish without disturbing Trinity", () => {
  const timeline = new Timeline(1975);
  assert.equal(timeline.weightAt(TOWER), 0);
  timeline.advance(1978, TRANSITION_SECONDS / 2);
  assert.equal(timeline.weightAt(TOWER), 0.5);
  assert.equal(timeline.weightAt(TRINITY), 1);
  assert.equal(timeline.earliest, 1975);
  timeline.advance(1978, TRANSITION_SECONDS / 2);
  assert.equal(timeline.weightAt(TOWER), 1);
  assert.equal(timeline.earliest, 1978);
});

test("reversing a transition continues from its current weight", () => {
  const timeline = new Timeline(1975);
  timeline.advance(1978, TRANSITION_SECONDS / 2);
  timeline.advance(1975, TRANSITION_SECONDS / 4);
  assert.equal(timeline.weightAt(TOWER), 0.25);
  assert.equal(timeline.latest, 1978);
  timeline.advance(1975, TRANSITION_SECONDS);
  assert.equal(timeline.weightAt(TOWER), 0);
});

test("each settled year activates exactly the events up to that year", () => {
  const timeline = new Timeline(LAST_YEAR);
  for (let year = LAST_YEAR; year >= FIRST_YEAR; year--) {
    timeline.advance(year, TRANSITION_SECONDS);
    for (let event = FIRST_YEAR - 1; event <= LAST_YEAR + 1; event++) {
      assert.equal(timeline.weightAt(event), Number(event <= year), `event ${event} in ${year}`);
    }
  }
});
