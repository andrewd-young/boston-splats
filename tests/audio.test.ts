import { readFileSync } from "node:fs";
import type { MultiPolygon } from "polygon-clipping";
import { test } from "node:test";
import assert from "node:assert/strict";
import { motion } from "../src/viewer/motion.ts";
import { surroundings, surfaceAt } from "../src/audio/field.ts";
import { finish } from "../src/render/geometry.ts";

test("steps follow distance, alternate feet and skip jumps and blocked movement", () => {
  for (const fps of [10, 30, 120])
    for (const running of [false, true]) {
      const { body, advance, arrive } = motion({
        floor: (x) => (x < -1 ? undefined : 0),
        contact: () => false,
      });
      const hits: number[] = [];
      for (let i = 0; i < fps * 2; i++) {
        advance(1 / fps, 1, 0, running);
        if (body.footfall) hits.push(body.footfall);
      }
      const count = Math.floor((body.x * (running ? 3 : 4)) / (2 * Math.PI));
      assert.ok(count > 1);
      assert.deepEqual(
        hits,
        Array.from({ length: count }, (_, i) => (i % 2 ? 1 : -1) * (running ? 1 : 0.5)),
      );
      arrive(-0.7, 0, 0);
      assert.equal(body.footfall, 0);
      for (let i = 0; i < fps; i++) {
        advance(1 / fps, -1, 0, running);
        assert.equal(body.footfall, 0);
      }
    }
});
const empty = {
  profile: {},
  laneRuns: [],
  sites: [],
  onRoad: () => false,
  inWater: () => false,
  blocked: () => false,
};
test("stereo follows the listener across a tile boundary", () => {
  const listen = surroundings({
    ...empty,
    sites: [{ kind: "tree", x: 34, z: 2, radius: 4 }],
    onRoad: (x) => x < 26,
  });
  const a = listen(31, 2, 0),
    b = listen(31, 2, Math.PI);
  assert.ok(a.side > 0 && b.side < 0 && a.road < 0 && b.road > 0);
  assert.ok(a.leaves > 0 && a.traffic > 0);
  assert.equal(listen(165, 2, 0).leaves, 0);
});
test("foot contacts use clipped ramps, paving, lawn, path and road", () => {
  const square = (x: number): MultiPolygon => [
    [
      [
        [x, 0],
        [x + 1, 0],
        [x + 1, 1],
        [x, 1],
      ],
    ],
  ];
  const floor = surfaceAt(
    {
      spans: [],
      stairPads: square(11),
      terrain: {
        woodland: (x) => (x >= 6 && x < 8) || x >= 11,
        density: (x) => (x >= 8 ? 0.1 : 1),
        shoreline: (x) => (x >= 9 ? 1 : 0),
      },
      onGrass: (x) => x > 5,
      onTurf: (x) => x >= 10 && x < 11,
      onRoad: (x) => x < 0,
      onParking: () => false,
    },
    {
      pavedAreas: [
        [0, finish.paving, square(0)],
        [0, finish.packed, square(1)],
        [0, finish.pavers, square(2)],
      ],
      ramps: [[0, finish.gravel, square(3)]],
      strips: [],
      depths: [],
      lawnCuts: [],
      trails: [],
    },
    (x) => x > 6 && x < 7,
  );
  assert.deepEqual(
    [-0.5, 0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5].map((x) => floor(x, 0.5, 0)),
    ["asphalt", "brick", "earth", "stone", "gravel", "concrete", "grass", "asphalt"],
  );
  assert.deepEqual(
    [7.5, 8.5, 9.5, 10.5, 11.5].map((x) => floor(x, 0.5, 0)),
    ["leaves", "earth", "gravel", "grass", "concrete"],
  );
});
test("water recedes inland, turns with the listener and stops behind buildings", () => {
  const shore = { ...empty, inWater: (x: number) => x < 0 };
  const listen = surroundings(shore);
  const near = listen(2, 0, 0);
  assert.ok(near.bank < 0 && listen(2, 0, Math.PI).bank > 0);
  assert.ok(near.water > listen(10, 0, 0).water);
  assert.equal(listen(25, 0, 0).water, 0);
  assert.equal(surroundings({ ...shore, blocked: (x) => x < 1 })(2, 0, 0).water, 0);
});
test("major roads carry across the park and are screened by buildings", () => {
  const open: Parameters<typeof surroundings>[0] = {
    ...empty,
    profile: {
      landmarks: [
        {
          id: "road",
          name: "road",
          anchor: [0, 0],
          asset: () => {},
          traffic: [{ a: [0, -170], b: [0, 170], lanes: 6 }],
        },
      ],
    },
  };
  const listen = surroundings(open);
  const river = listen(120, 0, 0);
  assert.ok(river.wash > 0 && river.bearing < 0 && river.traffic === 0);
  assert.ok(listen(40, 0, 0).wash > river.wash);
  assert.ok(
    surroundings({ ...open, blocked: (x) => x > 70 && x < 95 })(120, 0, 0).wash < river.wash * 0.5,
  );
  assert.equal(listen(250, 0, 0).wash, 0);
});

for (const name of ["shoe", "cover"])
  test(`${name} recording has 24 audible contacts with silent cut points`, () => {
    const wav = readFileSync(new URL(`../src/audio/${name}.wav`, import.meta.url));
    assert.equal(wav.readUInt32LE(24), 24000);
    const pcm = wav.subarray(wav.indexOf("data") + 8);
    const size = 7200 * 2;
    assert.equal(pcm.length, 24 * size);
    for (let i = 0; i < pcm.length; i += size) {
      assert.equal(pcm.readInt16LE(i), 0);
      assert.equal(pcm.readInt16LE(i + size - 2), 0);
      assert.ok(pcm.subarray(i, i + size).some((byte) => byte !== 0));
    }
  });
