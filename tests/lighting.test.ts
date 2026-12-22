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
