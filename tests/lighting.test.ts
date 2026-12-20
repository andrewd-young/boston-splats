import assert from "node:assert/strict";
import { test } from "node:test";
import { lighting } from "../src/lighting.ts";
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

test("directional sky remains positive and the solar component follows the daylight", () => {
  for (let minute = 0; minute < 1440; minute += 15) {
    const { skyAverage, skyVertical, skySolar, sunlight } = lighting(minute);
    for (let channel = 0; channel < 3; channel++) {
      assert.ok(skyAverage[channel] > Math.abs(skyVertical[channel]) + skySolar[channel]);
      assert.equal(skySolar[channel], sunlight[channel] * 0.055);
    }
  }
  const noon = lighting(765);
  assert.ok(noon.skyVertical[2] > noon.skyVertical[0]);
  assert.ok(noon.skyAverage[2] > lighting(0).skyAverage[2]);
});
