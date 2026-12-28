import assert from "node:assert/strict";
import { test } from "node:test";
import { pacing } from "../src/viewer/pacing.ts";

// Replay a screen whose frames each keep the GPU busy for cost milliseconds.
// The browser withholds the next callback once a refresh of work is queued.
function play(
  pace: ReturnType<typeof pacing>,
  refresh: number,
  cost: number | ((held: number) => number),
  seconds: number,
  tail = 60,
) {
  const shown: number[] = [];
  let busy = 0,
    last = 0;
  for (let i = 0; i * refresh < seconds * 1000; i++) {
    const t = i * refresh;
    if (busy > t + refresh || !pace.due(t, () => busy <= t)) continue;
    const held = Math.round((t - last) / refresh);
    busy = Math.max(busy, t) + (typeof cost === "number" ? cost : cost(held));
    shown.push(held);
    last = t;
  }
  return shown.slice(-tail);
}
// The same screen with every frame drawn as soon as the browser allows it.
const eager = { due: () => true, reset() {} };

test("frames hold evenly at the fastest rate the GPU sustains", () => {
  assert.deepEqual([...new Set(play(pacing(), 1000 / 60, 12, 20))], [1]);
  assert.deepEqual(new Set(play(eager, 1000 / 60, 25, 30)), new Set([1, 2]));
  // 25 ms misses every other refresh at 60 Hz. Settle at an even 30 FPS.
  assert.deepEqual([...new Set(play(pacing(), 1000 / 60, 25, 30))], [2]);
  // A 120 Hz screen can hold the same work at an even 40 FPS.
  assert.deepEqual([...new Set(play(pacing(), 1000 / 120, 23, 30))], [3]);
});

test("a lighter view returns to the full rate and a very slow one is left alone", () => {
  const pace = pacing();
  assert.deepEqual([...new Set(play(pace, 1000 / 60, 25, 10))], [2]);
  pace.reset();
  assert.deepEqual([...new Set(play(pace, 1000 / 60, 9, 20))], [1]);
  // Holding a 40 ms view for three refreshes would cost a fifth of its frames.
  assert.ok(play(pacing(), 1000 / 60, 40, 30).includes(2));
});

test("resuming on a slower display discards the old refresh multiple", () => {
  const pace = pacing();
  assert.deepEqual([...new Set(play(pace, 1000 / 120, 23, 30))], [3]);
  pace.reset();
  assert.deepEqual([...new Set(play(pace, 1000 / 60, 23, 6))], [2]);
});

test("closing the map keeps the rate a view had settled on", () => {
  const pace = pacing();
  play(pace, 1000 / 60, 23, 20);
  pace.reset();
  // The first frame after a reset is drawn at once.
  assert.deepEqual([...new Set(play(pace, 1000 / 60, 23, 2, Infinity).slice(1))], [2]);
});

test("a rate that keeps failing is tried less and less often", () => {
  // A GPU that slows its clock when idle looks ready early at 40 FPS on a
  // 120 Hz screen, then misses 60 FPS.
  const shown = play(pacing(), 1000 / 120, (held) => (held > 2 ? 16 : 19), 240, 2400);
  const tries = shown.filter((held, i) => held === 2 && shown[i - 1] !== 2).length;
  assert.ok(tries < 30, `${tries} short frames in the last minute`);
});
