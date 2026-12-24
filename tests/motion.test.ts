import { test } from "node:test";
import assert from "node:assert/strict";
import { contacts, bodyRadius } from "../src/generation/contacts.ts";
import { motion, hasClearance } from "../src/viewer/motion.ts";
import { carDimensions } from "../src/streets/parking.ts";

test("prop shapes cross grid boundaries and leave other floors and soft planting open", () => {
  const angle = Math.PI / 4,
    x = 4.98,
    z = -5.01;
  const contact = contacts([
    { kind: "car", x, z, angle, radius: 0 },
    { kind: "tree", x: 10, z: 0, radius: 4, trunkRadius: 0.3 },
    { kind: "shrub", x: 1, z: 1, radius: 1 },
    { kind: "bench", x: 12, z: 12, angle: 0, radius: 0 },
  ]);
  const { length, width } = carDimensions(x, z);
  const blocked = (u: number, v: number) =>
    contact(x + (u + v) * Math.SQRT1_2, z + (u - v) * Math.SQRT1_2, 0, bodyRadius);
  assert.ok(blocked(0, length / 2 + 0.22));
  assert.ok(!blocked(width / 2 + 0.25, 0));
  assert.ok(!blocked(width / 2 + 0.2, length / 2 + 0.2));
  assert.ok(!contact(x, z, 3, bodyRadius));
  assert.ok(contact(10.52, 0, 0, bodyRadius));
  assert.ok(!contact(10.55, 0, 0, bodyRadius));
  assert.ok(!contact(1, 1, 0, bodyRadius));
  assert.ok(contact(12, 13, 0, bodyRadius));
  assert.ok(!contact(13, 12, 0, bodyRadius));
});
test("running cannot cross a signpost, and glancing contact preserves motion along a bench", () => {
  const { advance, arrive, body } = motion({
    floor: () => 0,
    contact: contacts([
      { kind: "post", x: 0, z: 0, radius: 0 },
      { kind: "bench", x: 5, z: 5, radius: 0, angle: 0 },
    ]),
  });
  arrive(0, -2, 0);
  for (let i = 0; i < 18; i++) advance(0.08, 0, 1, true);
  assert.ok(Math.abs(body.z + 0.29) < 0.001);
  assert.ok(Math.abs(body.bob) < 0.001);
  arrive(4.2, 4, 0);
  for (let i = 0; i < 39; i++) advance(1 / 60, 1, 1, false);
  assert.ok(Math.abs(body.x - 4.41) < 0.001);
  assert.ok(body.z > 5);
});
test("walking normalizes diagonals, brakes and resets at map jumps across frame rates", () => {
  for (const rate of [5, 15, 60, 120]) {
    const { advance, arrive, body } = motion({ floor: () => 0, contact: contacts([]) });
    for (let i = 0; i < rate; i++) {
      advance(1 / rate, 1, 1, false);
      assert.ok(Math.abs(body.bob) <= 0.0049);
    }
    const travel = Math.hypot(body.x, body.z);
    assert.ok(Math.abs(travel - 3.667) < 0.001);
    for (let i = 0; i < rate; i++) advance(1 / rate, 0, 0, false);
    assert.ok(Math.abs(Math.hypot(body.x, body.z) - travel - 0.19) < 0.001);
    arrive(0, 0, 0);
    for (let i = 0; i < rate; i++) advance(1 / rate, 1, 1, true);
    assert.ok(Math.abs(Math.hypot(body.x, body.z) - 2 * travel) < 0.001);
    arrive(8, 10, 0.2);
    advance(0.016, 0, 0, false);
    assert.deepEqual(body, { x: 8, z: 10, level: 0.2, eye: 0.2, bob: 0, footfall: 0 });
  }
});
test("small steps ease the eye while high ledges stop the body", () => {
  const { advance, body } = motion({
    floor: (x) => (x > 0.8 ? 1 : x > 0.2 ? 0.17 : 0),
    contact: contacts([]),
  });
  for (let i = 0; i < 18; i++) advance(1 / 60, 1, 0, false);
  assert.equal(body.level, 0.17);
  assert.ok(body.eye > 0 && body.eye < 0.17);
  for (let i = 0; i < 40; i++) advance(1 / 60, 1, 0, false);
  assert.ok(body.x <= 0.8 && body.x > 0.8 - 4 / 60);
});

test("map landings respect a thin fence within the walking radius", () => {
  const map = { floor: (x: number) => (Math.abs(x - 0.16) < 0.14 ? undefined : 0) };
  assert.ok(!hasClearance(map, 0, 0, 0));
  assert.ok(hasClearance(map, -1, 0, 0));
});
