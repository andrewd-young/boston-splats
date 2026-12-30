import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { grade, type Point } from "../src/generation/geography.ts";
import { basilica } from "../src/neighborhoods/mission-hill/basilica.ts";
import { Batch, finish } from "../src/render/geometry.ts";

test("the Tremont school gate leads to the raised entry below the projected gable", () => {
  const { anchor, support } = basilica;
  const at = (u: number, d: number): Point => [
    anchor[0] + (u + d) * Math.SQRT1_2,
    anchor[1] + (u - d) * Math.SQRT1_2,
  ];
  for (const u of [-75, -60, -53, -33]) assert.equal(support!(...at(u, 10.1)), null);
  for (const u of [-56, -55, -27]) assert.equal(support!(...at(u, 10.1)), undefined);

  const id = "B030483";
  const lot = readFileSync("data/mission-hill/lots.txt", "utf8")
    .split("\n")
    .find((line) => line.startsWith(id + " "))!;
  const [, top, ...coords] = lot.split(" ").map(Number);
  const ring: Point[] = [];
  for (let i = 0; i < coords.length; i += 2) ring.push([coords[i], coords[i + 1]]);
  const batch = new Batch();
  basilica.asset(batch, { anchor, lots: [{ id, top, ring }], water: [] });
  const [x, z] = at(-55.18, -3.23);
  let gable = false;
  const surfaces = new Set<number>();
  for (let i = 0; i < batch.positions.length; i += 3) {
    const dx = batch.positions[i] - x,
      dz = -batch.positions[i + 2] - z;
    const y = batch.positions[i + 1];
    if (
      Math.hypot(dx, dz) < 0.3 &&
      y > grade(...anchor) + 20 &&
      batch.courses[i + 2] === finish.redBrick
    )
      gable = true;
    if (Math.hypot(dx, dz) < 5.5 && batch.courses[i + 2] === finish.granite) surfaces.add(y);
  }
  assert.ok(gable);
  let last = grade(...at(-55.18, 1.6));
  for (let d = 1.5; d > -3; d -= 0.1) {
    const p = at(-55.18, d);
    const offset = support!(...p);
    assert.ok(typeof offset === "number");
    const y = grade(...p) + offset;
    assert.ok(Math.abs(y - last) < 0.2);
    assert.ok(surfaces.has(y));
    last = y;
  }
  assert.ok(last > grade(x, z) + 1.4);
});
