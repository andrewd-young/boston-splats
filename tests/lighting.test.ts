import { scatter, transmission } from "../src/render/atmosphere.ts";
import { cloudNoise } from "../src/render/cloudNoise.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { lighting } from "../src/render/lighting.ts";
test("one summer sun travels east to west and stops illuminating after dusk", () => {
  for (let minute = 0; minute < 1440; minute += 15) {
    const light = lighting(minute);
    assert.ok(Math.abs(Math.hypot(...light.sunDirection) - 1) < 1e-6);
    if (light.sunDirection[1] < -0.05) assert.deepEqual(light.sunlight, [0, 0, 0]);
  }
  assert.ok(lighting(420).sunDirection[2] > 0.5);
  assert.ok(lighting(1140).sunDirection[2] < -0.5);
  assert.ok(lighting(765).sunDirection[1] > 0.9);
  assert.ok(lighting(765).skyTop[2] > lighting(0).skyTop[2]);
});

test("directional sky remains positive", () => {
  for (let minute = 0; minute < 1440; minute += 15) {
    const { skyAverage, skyVertical } = lighting(minute);
    for (let channel = 0; channel < 3; channel++) {
      assert.ok(skyAverage[channel] > Math.abs(skyVertical[channel]));
    }
  }
  const noon = lighting(765);
  assert.ok(noon.skyVertical[2] > noon.skyVertical[0]);
  assert.ok(noon.skyAverage[2] > lighting(0).skyAverage[2]);
});

test("summer twilight warms the beam and fades streetlights across midnight", () => {
  const noon = lighting(765),
    dusk = lighting(1190),
    night = lighting(1320);
  assert.equal(noon.night, 0);
  assert.ok(dusk.night > 0 && dusk.night < 1);
  assert.ok(dusk.twilight > 0.9);
  assert.ok(dusk.sunlight[0] > 4 * dusk.sunlight[2]);
  assert.equal(night.night, 1);
  assert.equal(night.day, 0);
  assert.equal(lighting(0).night, lighting(1440).night);
  for (let t = 1; t < 1440; t++) {
    assert.ok(Math.abs(lighting(t).night - lighting(t - 1).night) < 0.04);
  }
});

test("air columns attenuate grazing light and scatter blue overhead", () => {
  for (let c = 0; c < 3; c++) {
    for (const up of [0, 0.001, 0.05, 0.25, 0.8, 1]) {
      const sea = transmission(0, up, c);
      assert.ok(sea >= 0 && sea < transmission(4, up, c) && transmission(4, up, c) <= 1);
      const [ray, mie] = scatter(up, 0.55, c);
      assert.ok(ray > 0 && mie > 0 && ray + mie <= 1);
    }
    assert.ok(transmission(0, 0.05, c) < transmission(0, 1, c));
  }
  assert.ok(scatter(1, 0.55, 2)[0] > scatter(1, 0.55, 0)[0]);
});

test("seeded cloud volume wraps continuously in all three axes", () => {
  const n = 32;
  const a = cloudNoise(n, true, 617);
  assert.deepEqual(a, cloudNoise(n, true, 617));
  for (const stride of [1, n, n * n]) {
    let wrap = 0,
      near = 0,
      far = 0;
    for (let i = 0; i < a.length; i++) {
      if (Math.floor(i / stride) % n !== 0) continue;
      wrap += Math.abs(a[i] - a[i + (n - 1) * stride]);
      near += Math.abs(a[i] - a[i + stride]);
      far += Math.abs(a[i] - a[i + (n / 2) * stride]);
    }
    assert.ok(wrap < far * 0.5 && near < far * 0.5);
  }
});
