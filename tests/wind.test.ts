import assert from "node:assert/strict";
import { test } from "node:test";
import { weather, windField } from "../src/render/wind.ts";

test("gusts repeat deterministically and remain continuous across tile boundaries", () => {
  const n = 512;
  const field = windField(n);
  assert.deepEqual(field, windField(n));
  let short = 0,
    long = 0,
    seam = 0;
  for (let y = 0; y < n; y++) {
    const row = (x: number) => field[2 * (y * n + x)];
    short += Math.abs(row(1) - row(0));
    seam += Math.abs(row(n - 1) - row(0));
    long += Math.abs(row(n / 2) - row(0));
  }
  assert.ok(long > n * 10);
  assert.ok(short < long * 0.4 && seam < long * 0.4);
});

test("the wind clock pauses and integrated gust travel agrees across frame rates", () => {
  const simulate = (hz: number) => {
    const state = weather();
    for (let i = 0; i < hz * 20; i++) state.advance(1 / hz);
    return state;
  };
  const slow = simulate(30);
  const fast = simulate(120);
  const { windTime, windDrift, windVelocity, windNoise } = slow.uniforms;
  const before = windDrift.value.clone();
  const time = windTime.value;
  slow.advance(0);
  assert.equal(windTime.value, time);
  assert.deepEqual(windDrift.value, before);
  assert.ok(before.distanceTo(fast.uniforms.windDrift.value) < 0.001);
  assert.ok(before.distanceTo(windVelocity.value.clone().multiplyScalar(time)) > 1);
  assert.deepEqual(windNoise.value.image.data, fast.uniforms.windNoise.value.image.data);
  assert.notDeepEqual(windField(128, 123), windField(128, 321));
});
