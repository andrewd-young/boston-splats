import { forecourts, run, tread, rise } from "../src/generation/forecourt.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { planFrontages } from "../src/generation/architecture.ts";
import { grade, type Wall } from "../src/generation/geography.ts";
import type { FrontageStyle } from "../src/generation/neighborhood.ts";
import { frontage } from "../src/buildings/frontage.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { Instances } from "../src/render/model.ts";

// Compare architectural dimensions relative to the local support surface.
function aboveGround(p: number[], i: number) {
  return Math.round((p[i + 1] - grade(p[i], -p[i + 2])) * 1e6) / 1e6;
}
const style: FrontageStyle = {
  bricks: [0x804239],
  bayWidth: 3.1,
  stoneBayWidth: 4,
  floorHeight: 4,
  orielChance: 1,
};
const garden = {
  ...style,
  courts: {
    walk: 2,
    depth: 1.3,
    gardenDepth: 3,
    treeChance: 1,
    bedChance: 1,
    fenceChance: 1,
    dropChance: 1,
  },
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
    const panes = new Batch();
    frontage(b, w, style, near ? new Instances() : undefined, panes);
    assert.equal(panes.indices.length > 0, near);
    assert.equal(
      b.courses.some((v, i) => i % 3 === 2 && v === finish.lettering),
      near,
    );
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

test("forecourts share the door bay, tile boundaries and descending walking surface", () => {
  const shop = store();
  shop.a = [31, -7];
  shop.b = [31, 3];
  planFrontages([shop], style, fixtures, () => true);
  const courts = forecourts([shop], [], garden, () => true);
  const stair = shop.courts!.find((c) => c.kind === "stairs")!;
  const bed = shop.courts!.find((c) => c.kind === "bed")!;
  assert.equal(courts.holes.length, 1);
  assert.ok(bed.r < stair.l);
  const z = -7 + (stair.l + stair.r) / 2;
  assert.equal(courts.level(31.4, z), -0.96);
  assert.equal(courts.level(31.5, -7 + bed.l + 0.2), undefined);
  assert.equal(courts.level(32, -7 + stair.l + 0.1), undefined);
  for (let i = 0; i < 5; i++)
    assert.equal(courts.level(31 + run - (i + 0.5) * tread, z), -(i + 1) * rise);
  assert.equal(courts.level(34, z), 0);
  const b = new Batch();
  frontage(b, shop, garden, new Instances());
  assert.ok(b.positions.every(Number.isFinite));
});
test("a narrow setback and existing trees exclude unsafe forecourts", () => {
  const a = store(),
    b = store();
  planFrontages([a, b], style, fixtures, () => true);
  forecourts([a], [], garden, (x) => x < 6.8);
  assert.equal(a.courts, undefined);
  forecourts([b], [{ kind: "tree", radius: 3, x: 5, z: 1.5 }], garden, () => true);
  assert.ok(b.courts?.every((c) => c.kind === "bed"));
});

test("residential stairs match the high sill only where the front walk fits", () => {
  const style = { ...garden, courts: { ...garden.courts, highStoopChance: 1 } };
  const home: Wall = { ...store(), kind: "brick", entry: true };
  const tight: Wall = { ...home };
  const plan = forecourts([home], [], style, () => true);
  const runUp = home.courts!.find((c) => c.kind === "stoop")!;
  assert.ok(runUp);
  const bed = home.courts!.find((c) => c.kind === "bed")!;
  assert.ok(bed.back >= 0.8);
  const batch = new Batch();
  frontage(batch, home, style, new Instances());
  assert.ok(
    batch.positions.some(
      (x, i) =>
        i % 3 === 0 &&
        x < 4 &&
        aboveGround(batch.positions, i) < 1 &&
        batch.courses[i + 2] === finish.room,
    ),
  );
  const z = home.a[1] + (runUp.l + runUp.r) / 2;
  for (let i = 0; i < 9; i++)
    assert.equal(plan.level(4 + runUp.front - (i + 0.5) * tread, z), (i + 1) * rise);
  assert.equal(plan.level(4.1, z), 1.44);
  assert.equal(plan.level(4 + runUp.front + 0.2, z), 0);
  assert.equal(plan.holes.length, 0);
  forecourts([tight], [], style, (x) => x < 8);
  assert.ok(!tight.courts?.some((c) => c.kind === "stoop"));
});

test("brick courses keep the building finish and physical width on projected bays at both distances", () => {
  const variants = new Set<number>();
  for (let i = 0; i < 24; i++) {
    const w = { ...store(), id: "lot-" + i, kind: "brick", oriel: true };
    const materials = new Set<number>();
    for (const near of [false, true]) {
      const batch = new Batch();
      frontage(batch, w, { ...style, apartment: true }, near ? new Instances() : undefined);
      let projected = false;
      for (let j = 0; j < batch.courses.length; j += 12) {
        const kind = batch.courses[j + 2] % 64;
        if (kind !== finish.redBrick && kind !== finish.wornBrick && kind !== finish.brick)
          continue;
        materials.add(kind);
        const dx = batch.positions[j + 3] - batch.positions[j],
          dz = batch.positions[j + 5] - batch.positions[j + 2];
        if (Math.abs(dx) > 0.1) projected = true;
        assert.ok(Math.abs(batch.courses[j + 3] - batch.courses[j] - Math.hypot(dx, dz)) < 1e-6);
      }
      assert.ok(projected);
    }
    assert.equal(materials.size, 1);
    for (const kind of materials) variants.add(kind);
  }
  assert.deepEqual(variants, new Set([finish.redBrick, finish.wornBrick]));
});

test("recessed glazing retains the same room and full pane coordinates at both distances", () => {
  const w = { ...store(), kind: "brick" };
  const rooms = (near: boolean) => {
    const b = new Batch();
    frontage(b, w, style, near ? new Instances() : undefined);
    const openings = [];
    for (let i = 0; i < b.courses.length; i += 12) {
      if (b.courses[i + 2] !== finish.room) continue;
      if (near) assert.ok(b.positions[i] < w.a[0] - 0.28);
      const u = b.courses[i];
      assert.deepEqual(
        b.courses.slice(i, i + 12).filter((_, j) => j % 3 !== 2),
        [u, 0, u + 1, 0, u + 1, 1, u, 1],
      );
      // Depth changes at the proxy wall, but the clear opening must not grow.
      openings.push({
        u,
        corners: [0, 3, 6, 9].map((j) => [aboveGround(b.positions, i + j), b.positions[i + j + 2]]),
      });
    }
    return openings;
  };
  const close = rooms(true);
  assert.ok(new Set(close.map(({ u }) => u)).size > 4);
  assert.deepEqual(close, rooms(false));
});

test("rowhouse dormers retain their ridge and room positions through detail changes", () => {
  const wall = { ...store(), kind: "brick", entry: true };
  const rowhouse = { mansardChance: 1, copper: 0x48776a, stone: 0xa58269 };
  const panes = (near: boolean, enabled: boolean) => {
    const b = new Batch();
    frontage(
      b,
      wall,
      { ...style, rowhouse: enabled ? rowhouse : undefined },
      near ? new Instances() : undefined,
    );
    assert.ok(b.positions.every(Number.isFinite));
    const windows = [];
    for (let i = 0; i < b.courses.length; i += 12)
      if (
        b.courses[i + 2] === finish.room &&
        aboveGround(b.positions, i) > 12 &&
        b.positions[i] > 4.5
      )
        windows.push(...b.positions.slice(i, i + 12));
    assert.ok(b.positions.every((_, i) => i % 3 !== 0 || aboveGround(b.positions, i) < 16.15));
    return windows;
  };
  const near = panes(true, true);
  assert.ok(near.length >= 24);
  assert.deepEqual(near, panes(false, true));
  assert.deepEqual(panes(true, false), []);
});

test("curtain panel seams follow the actual floor count and fin pitch", () => {
  const b = new Batch();
  frontage(
    b,
    { ...store(), kind: "glass", top: 68 },
    { ...style, curtainAbove: 30, floorHeight: 3.4 },
  );
  const i = b.courses.findIndex((v, j) => j % 3 === 2 && v === finish.curtain) - 2;
  assert.ok(i >= 0);
  assert.equal(b.courses[i + 3], Math.round(10 / 1.52) * 1.52);
  assert.ok(Math.abs(b.courses[i + 7] - b.courses[i + 1] - 19 * 3.96) < 1e-9);
});

test("pale apartment piers have a single uninterrupted stone across each internal bay joint", () => {
  const w: Wall = { ...store(), kind: "brick", entry: true };
  const batch = new Batch();
  frontage(batch, w, { ...style, apartment: true, bricks: [0xe5dcc4] }, new Instances());
  const widths = [];
  for (let k = 0; k < batch.positions.length; k += 12) {
    if (
      batch.courses[k + 2] !== finish.granite ||
      Math.abs(batch.positions[k] - 4.08) > 0.001 ||
      Math.abs(batch.positions[k + 3] - 4.08) > 0.001
    )
      continue;
    if (Math.abs(aboveGround(batch.positions, k) - 0.35) > 0.04) continue;
    widths.push(Math.abs(batch.positions[k + 2] - batch.positions[k + 5]));
  }
  assert.equal(widths.filter((v) => Math.abs(v - 0.29) < 0.001).length, 2);
  assert.ok(widths.some((v) => Math.abs(v - 0.58) < 0.001));
});

test("faceted displays reserve the glazed footprint while keeping the return and sidewalk open", () => {
  const rules = { ...garden, displayBayChance: 1 };
  const w = store(),
    tight = store();
  planFrontages([w, tight], style, fixtures, () => true);
  const { level } = forecourts([w], [], rules, () => true);
  const bay = w.courts?.find((c) => c.kind === "display");
  assert.ok(bay);
  const z = -7 + (bay.l + bay.r) / 2;
  assert.equal(level(4.5, z), undefined);
  assert.equal(level(4.5, -7 + bay.l + 0.01), 0);
  assert.equal(level(4 + bay.front + 0.01, z), 0);
  forecourts([tight], [], rules, (x) => x < 6.6);
  assert.ok(!tight.courts?.some((c) => c.kind === "display"));
  for (const near of [undefined, new Instances()]) {
    const b = new Batch();
    frontage(b, w, rules, near, new Batch());
    assert.ok(b.positions.every(Number.isFinite));
    assert.ok(b.courses.some((v, i) => i % 3 === 2 && v === finish.lettering));
  }
});

test("upper windows continue over split storefronts and stop at a corner", () => {
  const pieces: Wall[] = [
    store(),
    { ...store(), a: [4, 3], b: [4, 15] },
    { ...store(), a: [4, 15], b: [14, 15] },
  ];
  planFrontages(pieces, style, fixtures, () => true);
  const [a, b, c] = pieces.map((w) => w.elevation!);
  assert.equal(a.form, "loft");
  assert.equal(a.count, b.count);
  assert.equal(a.first, 0);
  assert.ok(b.first > 0 && b.first < b.count);
  assert.equal(c.first, 0);
  assert.notEqual(c.form, "loft");
  assert.ok(!pieces[0].oriel && !pieces[1].oriel);
  assert.notEqual(pieces[0].shop!.tenant % 16, pieces[1].shop!.tenant % 16);
});

test("window families keep their room identities and clear the top belt at both distances", () => {
  for (const form of ["arched", "sash", "paired", "stone", "loft"] as const) {
    const w: Wall = {
      ...store(),
      kind: "brick",
      top: 17.75,
      elevation: { form, first: 0, count: 3 },
    };
    const rooms = (near: boolean) => {
      const b = new Batch();
      frontage(
        b,
        w,
        { ...style, apartment: true, floorHeight: 3.55 },
        near ? new Instances() : undefined,
      );
      const panes = [];
      for (let i = 0; i < b.positions.length; i += 12) {
        if (b.courses[i + 2] % 64 !== finish.room) continue;
        const sill = aboveGround(b.positions, i),
          head = aboveGround(b.positions, i + 6);
        assert.ok(head > sill + 0.75 && head < w.top - 1.05);
        panes.push([b.courses[i], Math.round(sill * 1000), Math.round(head * 1000)]);
      }
      assert.ok(panes.length >= 10);
      return panes;
    };
    assert.deepEqual(rooms(true), rooms(false));
  }
});

test("shop transoms stop at the jamb without coplanar overlap", () => {
  const w = { ...store(), kind: "commercial" };
  for (const near of [false, true]) {
    const batch = new Batch();
    frontage(batch, w, style, near ? new Instances() : undefined);
    const faces = [];
    for (let i = 0; i < batch.positions.length; i += 12) {
      const p = batch.positions.slice(i, i + 12);
      if (batch.courses[i + 2] !== finish.metal || p[5] >= p[2]) continue;
      if (![0, 3, 6, 9].every((j) => p[j] === w.a[0] + 0.15)) continue;
      faces.push({
        left: -p[2],
        right: -p[5],
        bottom: p[1] - grade(p[0], -p[2]),
        top: p[7] - grade(p[6], -p[8]),
      });
    }
    const posts = faces.filter((f) => f.top - f.bottom > 1);
    const rails = faces.filter((f) => f.right - f.left > 0.2);
    assert.ok(posts.length && rails.length);
    for (const rail of rails) assert.ok(posts.some((post) => post.right === rail.left));
  }
});

test("restaurant points bind to their own street frontage and respect outdoor seating tags", () => {
  const rules = { ...garden, patioStyle: "terrace" as const };
  const restaurant = (outdoor: string) => {
    const facade = store(),
      rear = { ...store(), rear: true };
    planFrontages(
      [rear, facade],
      rules,
      fixtures,
      () => true,
      [],
      [["restaurant", "block-1", "2", "-3", outdoor, "123"]],
    );
    assert.ok(!rear.shop);
    assert.equal(facade.shop?.format, "dining");
    return facade;
  };
  const closed = restaurant("no");
  forecourts([closed], [], rules, () => true);
  assert.ok(!closed.courts?.some((c) => c.kind === "patio"));
  const cafe = restaurant("yes");
  const plan = forecourts([cafe], [], rules, () => true);
  const terrace = cafe.courts!.find((c) => c.style === "terrace")!;
  const stairs = cafe.courts!.find((c) => c.kind === "stairs")!;
  assert.equal(plan.holes.length, 2);
  assert.ok(terrace.r < stairs.l);
  assert.equal(plan.level(5, -7 + (terrace.l + terrace.r) / 2), undefined);
  assert.equal(plan.level(5 + terrace.front, -7 + (terrace.l + terrace.r) / 2), 0);
  const tight = restaurant("yes");
  forecourts([tight], [], rules, (x) => x < 7.6);
  assert.ok(!tight.courts?.some((c) => c.kind === "patio"));
});

test("narrow dining returns turn their tables and keep the entrance and through walk clear", () => {
  const cafe = store();
  cafe.b = [4, -3.8];
  planFrontages(
    [cafe],
    garden,
    fixtures,
    () => true,
    [],
    [["restaurant", cafe.id, "3", "-5", "yes", "124"]],
  );
  const plan = forecourts([cafe], [], garden, (x) => x <= 8.6);
  const patio = cafe.courts!.find((c) => c.kind === "patio")!;
  assert.equal(patio.style, "cafe");
  assert.equal(patio.front, 2.52);
  assert.equal(plan.level(5, -4.6), 0);
  assert.equal(plan.level(7, -6.2), 0);
  assert.equal(plan.level(5, -6.2), undefined);
});

test("mapped businesses open counters on their own roof without a retail axis", () => {
  const rules = { ...garden, courts: undefined, counterPanels: [0] };
  const open = store(),
    other = { ...store(), id: "block-2" };
  open.kind = other.kind = "brick";
  const evidence = [["business", open.id, "2", "-3", "cafe", "125"]];
  planFrontages([open, other], rules, fixtures, () => true, [], evidence);
  assert.equal(open.shop?.format, "counter");
  assert.ok(!other.shop);
  const formal = { ...store(), kind: "brick" as const };
  planFrontages(
    [formal],
    { ...garden, counterPanels: undefined },
    fixtures,
    () => true,
    [],
    evidence,
  );
  assert.notEqual(formal.shop?.format, "counter");
});

test("a ground-floor survey overrides inferred retail only for its own walls", () => {
  const shop = store();
  const home: Wall = { ...store(), a: [4, 3], b: [4, 13] };
  const neighbor = { ...store(), id: "next" };
  const vacant = { at: [4, -2] as [number, number], design: { form: "vacant" as const } };
  planFrontages([shop, home, neighbor], style, fixtures, () => true, [], [], {
    "block-1": [vacant],
  });
  assert.equal(shop.store?.form, "vacant");
  assert.equal(shop.shop?.independentEntry, false);
  assert.equal(home.shop, undefined);
  assert.ok(neighbor.shop);
});
