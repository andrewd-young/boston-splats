import type { MultiPolygon } from "polygon-clipping";
import { test } from "node:test";
import assert from "node:assert/strict";
import { grade } from "../src/generation/geography.ts";
import { relief } from "../src/terrain/relief.ts";
import { groundSkin, samples, stride } from "../src/terrain/skin.ts";

const lawn: MultiPolygon = [
  [
    [
      [-8, 0],
      [8, 0],
      [8, 8],
      [-8, 8],
      [-8, 0],
    ],
  ],
];
const water: MultiPolygon = [
  [
    [
      [-10, 0],
      [10, 0],
      [10, -4],
      [-10, -4],
      [-10, 0],
    ],
  ],
];
const field = relief(lawn, [], [], [], water);
test("grass thins along the whole bank and recovers inland", () => {
  const dry = relief(lawn, [], []);
  assert.equal(field.shoreline(0, 0), 1);
  assert.ok(field.density(0, 1) < dry.density(0, 1));
  assert.equal(field.density(0, 4), dry.density(0, 4));
  assert.equal(field.elevation(0, 0), 0);
});
test("stone classes respect cleared patches, grade and deterministic tile ownership", () => {
  const mask = new Uint8ClampedArray(samples * samples * 4);
  assert.equal(groundSkin(field, -8, 0, mask).length, 0);
  mask.fill(255);
  const rocks = groundSkin(field, -8, 0, mask);
  assert.ok(rocks.length > 0);
  groundSkin(field, 0, 0, mask);
  assert.deepEqual(rocks, groundSkin(field, -8, 0, mask));
  let bank = 0,
    inland = 0;
  for (let i = 0; i < rocks.length; i += stride) {
    const x = rocks[i],
      z = -rocks[i + 2];
    assert.ok(x >= -8 && x < 0 && z >= 0 && z < 8);
    assert.ok(
      Math.abs(rocks[i + 1] + 0.18 * rocks[i + 5] - grade(x, z) - field.elevation(x, z)) < 1e-5,
    );
    if (z < 2) bank++;
    if (z > 6) inland++;
  }
  assert.ok(bank > inland);
});

test("care changes turf coverage independently of grade and roots", () => {
  const flat = [{ kind: "bench", radius: 1, x: 0, z: 4 }];
  const wild = relief(lawn, flat, [], [], [], 0),
    cut = relief(lawn, flat, [], [], [], 1);
  assert.equal(cut.elevation(0, 4), 0);
  assert.ok(cut.density(0, 4) > 0.6);
  assert.equal(cut.density(0, -1), 0);
  for (let x = -7; x < 7; x++) assert.equal(cut.elevation(x, 3), wild.elevation(x, 3));
  const tree = relief(lawn, [{ kind: "tree", lawn: true, radius: 3, x: 0, z: 4 }], [], [], [], 1);
  assert.equal(tree.density(0, 4), 0);
  assert.equal(
    groundSkin(tree, 0, 0, new Uint8ClampedArray(4 * samples * samples).fill(255)).length,
    0,
  );
});

test("care profiles keep holes and never extend lawns across the pavement", () => {
  const region: MultiPolygon = [
    [
      [
        [-9, -1],
        [9, -1],
        [9, 10],
        [-9, 10],
      ],
      [
        [-2, 2],
        [2, 2],
        [2, 6],
        [-2, 6],
      ],
    ],
  ];
  const f = relief(lawn, [], [], [], [], 0, [{ shape: region, care: 1 }]);
  const value = f.habitat;
  assert.equal(value(0, 4), 128);
  assert.equal(value(-3, 4), 255);
  assert.equal(f.density(-8.5, 4), 0);
});

test("inland path margins scatter small embedded stones and keep the cleared tread open", () => {
  const dry = relief(lawn, [], []);
  const mask = new Uint8ClampedArray(samples * samples * 4);
  for (let i = 0; i < samples * samples; i++) {
    if (i % samples < 8) mask[i * 4] = 144;
    mask[i * 4 + 3] = 255;
  }
  const rocks = groundSkin(dry, 0, 0, mask);
  assert.ok(rocks.length > 0);
  assert.deepEqual(rocks, groundSkin(dry, 0, 0, mask));
  for (let i = 0; i < rocks.length; i += stride) {
    assert.ok(rocks[i] >= 0 && rocks[i] < 0.5);
    assert.ok(rocks[i + 4] < 0.075 && rocks[i + 5] < 0.05);
  }
});

test("isolated lawns only allocate occupied pages and preserve filtered samples at seams", () => {
  const field = relief(
    [
      [
        [
          [0, 0],
          [72, 0],
          [72, 72],
          [0, 72],
          [0, 0],
        ],
      ],
      [
        [
          [3000, 3000],
          [3010, 3000],
          [3010, 3010],
          [3000, 3010],
          [3000, 3000],
        ],
      ],
    ],
    [],
    [],
  );
  assert.ok(field.bytes < 1024 * 1024);
  assert.equal(field.density(1500, 1500), 0);
  assert.ok(field.density(3005, 3005) > 0.2);
  const seam = field.left + field.cell * field.size;
  for (const x of [seam - 0.25, seam, seam + 0.25]) {
    assert.ok(field.density(x, 15) > 0.2);
    assert.ok(field.elevation(x, 15) > 0.01);
  }
  const first = field.pages[0],
    next = field.pages[1],
    stride = field.size + 1;
  function pixel(page: number, i: number) {
    const across = field.side / stride;
    const offset =
      2 * ((Math.floor(page / across) * stride + 24) * field.side + (page % across) * stride + i);
    return field.zones.slice(offset, offset + 2);
  }
  assert.deepEqual(pixel(first, field.size), pixel(next, 0));
});

test("woodland and worn yards thin grass without changing support or painting openings", () => {
  const trees: MultiPolygon = [
    [
      [
        [-12, 0],
        [0, 0],
        [0, 9],
        [-12, 9],
        [-12, 0],
      ],
      [
        [-6, 2],
        [-3, 2],
        [-3, 5],
        [-6, 5],
        [-6, 2],
      ],
    ],
  ];
  const dry = relief(lawn, [], []);
  const shaded = relief(lawn, [], [], [], [], 0.5, [], lawn, trees);
  assert.equal(shaded.bytes, dry.bytes);
  assert.ok(shaded.woodland(-2, 4));
  assert.ok(!shaded.woodland(-4, 4) && !shaded.woodland(-10, 4) && !shaded.woodland(4, 4));
  for (const x of [-2, 3]) {
    assert.equal(shaded.elevation(x, 4), dry.elevation(x, 4));
    assert.ok(shaded.density(x, 4) < dry.density(x, 4));
  }
});

test("loose stones cover gravel only and stay small", () => {
  const mask = new Uint8ClampedArray(samples * samples * 4);
  // Gravel on the inland half, lawn beside it.
  for (let i = 0; i < mask.length; i += 4) {
    mask[i + 3] = 255;
    if (Math.floor(i / 4 / samples) >= samples / 2) mask[i + 2] = 255;
  }
  const tread = groundSkin(field, -8, 0, mask, true);
  assert.ok(tread.length / stride > 40);
  for (let i = 0; i < tread.length; i += stride) {
    assert.ok(-tread[i + 2] >= 3.9);
    assert.ok(tread[i + 4] < 0.08);
  }
  // Banks and lawn keep their own stones out of the gravel.
  const banks = groundSkin(field, -8, 0, mask);
  for (let i = 0; i < banks.length; i += stride) assert.ok(-banks[i + 2] < 4.1);
  assert.deepEqual(tread, groundSkin(field, -8, 0, mask, true));
});
