import { test } from "node:test";
import assert from "node:assert/strict";
import { travel, backBay } from "../src/travel.ts";

test("travel swaps once at the dark frame and replay stays in place", () => {
  const stops: string[] = [];
  const trip = travel(([name]) => stops.push(name));
  assert.equal(trip.frame(0), 1);
  trip.start(100, backBay[2]);
  assert.equal(trip.frame(825), 0.5);
  trip.start(900, backBay[6]);
  assert.equal(stops.length, 0);
  assert.equal(trip.frame(1550), 0);
  assert.deepEqual(stops, ["Charles River"]);
  assert.equal(trip.frame(3000), 1);
  trip.start(4000);
  assert.equal(trip.frame(5450), 0);
  assert.equal(trip.frame(6900), 1);
  assert.equal(stops.length, 1);
});
test("redirects reverse smoothly and a delayed callback cannot skip darkness", () => {
  const trip = travel(() => {});
  trip.start(0, backBay[0]);
  assert.equal(trip.frame(1700), 0);
  assert.equal(trip.frame(2425), 0.5);
  trip.start(2425, backBay[8]);
  assert.equal(trip.frame(2425), 0.5);
  assert.equal(trip.frame(3150), 0);
  assert.equal(trip.frame(4600), 1);
});
