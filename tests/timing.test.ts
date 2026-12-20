import assert from "node:assert/strict";
import { test } from "node:test";
import { frameMeter } from "../src/timing.ts";

test("frame timing restarts at a view change and preserves slow frames", () => {
  const label = { hidden: true, textContent: "" };
  const meter = frameMeter(label as HTMLElement);
  meter.toggle();
  meter.tick(5, 800, 600);
  meter.reset();
  let now = 1000;
  meter.tick(now, 800, 600);
  for (let i = 0; i < 120; i++) {
    now += i % 10 === 0 ? 38 : 16;
    meter.tick(now, 800, 600);
  }
  assert.equal(label.textContent, "800 × 600 · 16.0 ms median · 38.0 ms p95");
  meter.toggle();
  assert.ok(label.hidden);
});
