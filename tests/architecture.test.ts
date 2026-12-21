import assert from "node:assert/strict";
import { test } from "node:test";
import { planFrontages } from "../src/generation/architecture.ts";
import type { Wall } from "../src/generation/geography.ts";
import type { FrontageStyle } from "../src/generation/neighborhood.ts";
import { frontage } from "../src/buildings/frontage.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { Instances } from "../src/render/model.ts";

const style: FrontageStyle = {
  bricks: [0x804239],
  bayWidth: 3.1,
  stoneBayWidth: 4,
  floorHeight: 4,
  orielChance: 1,
};
const fixtures = [["retail", "1", "1"]];
function store(): Wall {
  return { kind: "shop", id: "block-1", street: true, a: [4, -7], b: [4, 3], base: 0, top: 16 };
}
test("projections follow the outward normal and respect obstructions at either end", () => {
  const open = store(),
    tight = store(),
    rear = { ...store(), rear: true },
    upper = { ...store(), base: 4 };
  planFrontages([open, rear, upper], style, fixtures, (x) => x > 4);
  planFrontages([tight], style, fixtures, (x, z) => x < 4.4 || z < 2.5);
  assert.ok(open.oriel && open.shop?.depth && open.shop.blade);
  assert.ok(!tight.oriel && !tight.shop?.depth && !tight.shop?.blade);
  assert.equal(open.shop.tenant, tight.shop?.tenant);
  for (const w of [rear, upper]) assert.ok(!w.shop && !w.oriel);
});
test("optional rules leave the same tenant and the reserved building entrance intact", () => {
  const w = store(),
    other = store();
  w.entry = true;
  planFrontages([w], { ...style, orielChance: 0 }, [], () => true);
  planFrontages([other], style, fixtures, () => true);
  assert.ok(w.shop && !w.shop.independentEntry && !w.oriel && !w.shop.depth && !w.shop.blade);
  assert.equal(w.shop.tenant, other.shop?.tenant);
});
test("storefront silhouettes persist across detail levels and rebuilding is deterministic", () => {
  const w = store();
  planFrontages([w], style, fixtures, () => true);
  function build(near: boolean) {
    const b = new Batch();
    frontage(b, w, style, near ? new Instances() : undefined);
    assert.ok(b.positions.every(Number.isFinite));
    assert.equal(b.courses.length, b.positions.length);
    assert.ok(b.indices.every((i) => i >= 0 && i < b.positions.length / 3));
    return b;
  }
  const far = build(false),
    near = build(true);
  assert.deepEqual(build(true), near);
  for (const b of [near, far]) {
    const x = b.positions.filter((_, i) => i % 3 === 0);
    const fabric = b.positions.filter((_, i) => i % 3 === 0 && b.courses[i + 2] === finish.canvas);
    assert.ok(Math.abs(Math.max(...fabric) - 4 - w.shop!.depth) < 1e-6);
    assert.ok(x.some((v) => Math.abs(v - 4.72) < 1e-6));
    assert.ok(!b.courses.some((v, i) => i % 3 === 2 && v === 14));
  }
  assert.ok(near.courses.some((v, i) => i % 3 === 2 && v === finish.display));
});
