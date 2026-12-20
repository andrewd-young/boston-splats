import { backBay } from "../src/travel.ts";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { TILE_SIDE, FACADE, SPLAT_BYTES, generateWorld, moveOnMap } from "../src/world.ts";

const bytes = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm");
const tiles = TILE_SIDE ** 2;
function refined(points: Uint8Array) {
  let count = 0;
  for (let i = 23; i < points.length; i += SPLAT_BYTES) if (points[i] & FACADE) count++;
  return count;
}
let squareCount = 0,
  squareDetail = 0;
const { map, edges, points, lamps, incident } = await generateWorld(
  new Uint8Array(bytes),
  true,
  (square) => {
    squareCount = square.points.length / SPLAT_BYTES;
    squareDetail = refined(square.points);
    assert.ok(square.points.buffer.byteLength <= 128 * 1024 ** 2);
  },
);
test("district includes the Copley foreground and its refinable walls", () => {
  assert.ok(squareCount > 4_200_000);
  assert.ok(squareDetail > 100_000);
  assert.deepEqual(backBay[0].slice(1), [0, -19, 0, 0.175]);
});
if (!map) throw Error("Missing district");
const { ranges, deck, detail, detailMesh, plan } = map;

test("the complete district has ordered buffer ranges and fits the memory guardrail", () => {
  assert.equal(ranges.length, tiles + 1);
  assert.equal(ranges[0], 0);
  assert.ok(ranges.every((end, i) => i === 0 || ranges[i - 1] <= end));
  assert.ok(ranges[tiles] > 1_000_000 && ranges[tiles] < points.length / SPLAT_BYTES);
  assert.ok(points.buffer.byteLength <= 128 * 1024 ** 2);
  assert.equal(incident.length, points.length / SPLAT_BYTES);
  assert.ok(incident.some((v) => v > 0));
  assert.equal(lamps.length, 2048 * 2048 * 2);
});

test("Dartmouth leads from Boylston across Storrow to the lagoon and the Charles", () => {
  const at = (x: number, z: number, channel: number) =>
    edges[4 * (Math.floor(x + 1344) + 2048 * Math.floor(z + 1344)) + channel] > 127;
  for (const x of [-66, -162, -258, -298, -394, -488]) assert.ok(at(x, -40, 0));
  assert.ok(at(-286, -84, 1) && !at(-278, -84, 1));
  assert.ok(at(-37, 58, 2));
  assert.ok(at(-620, -176, 2) && !at(-648, -176, 2) && at(-760, -176, 2));
  assert.equal(deck(-555.26, -32.08), 0);
  assert.ok(deck(-555.4, -10) > 2.8);
  assert.ok(deck(-572, 10) > 5.3 && deck(-590.62, -34.3) < 0.1);
  assert.ok(deck(-620, -174.52) > 0 && deck(-698, -176) > 0);
  assert.ok(deck(-756, -944) > 6 && deck(-756, -910) < 0);
});

test("Newbury, Exeter and the Mall retain lit posts through tile changes", () => {
  const bulbs = (tile: Uint8Array) => {
    const view = new DataView(tile.buffer, tile.byteOffset, tile.byteLength);
    const heads = [];
    for (let i = 0; i < tile.length; i += SPLAT_BYTES) {
      if (tile[i + 23] !== 6) continue;
      const x = view.getFloat32(i, true),
        y = view.getFloat32(i + 4, true),
        z = view.getFloat32(i + 8, true);
      const cell = Math.floor(x + 1344) + 2048 * Math.floor(z + 1344);
      assert.ok(edges[cell * 4] < 100 && lamps[cell * 2] > 0);
      heads.push([x, y, z]);
    }
    return heads;
  };
  const sites = [
    [-155, -77],
    [-200, -230],
    [-274, 65],
  ].map(([x, z]) => {
    const key = Math.floor((x + 1344) / 32) + TILE_SIDE * Math.floor((z + 1344) / 32);
    const heads = bulbs(points.subarray(ranges[key] * SPLAT_BYTES, ranges[key + 1] * SPLAT_BYTES));
    assert.ok(heads.length > 0);
    return { key, heads };
  });
  for (const { key, heads } of sites) {
    assert.deepEqual(bulbs(detail(key, true)), heads);
    assert.deepEqual(bulbs(detail(key)), heads);
    const mesh = detailMesh();
    const packed = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
    const diffusers: number[][] = [];
    for (let i = 0; i < mesh.length; i += SPLAT_BYTES) {
      if (mesh[i + 23] !== 15) continue;
      diffusers.push([0, 4, 8].map((coord) => packed.getFloat32(i + coord, true)));
    }
    for (const [x, y, z] of heads) {
      assert.ok(diffusers.some(([a, b, c]) => Math.hypot(x - a, y - b, z - c) < 0.23));
    }
  }
});

test("all detailed tiles reuse one allocation and regenerate deterministically", () => {
  const key = 39 * TILE_SIDE + 36;
  const first = detail(key).slice();
  const facade = detailMesh().slice();
  assert.ok(facade.length > 0 && facade.length % (3 * SPLAT_BYTES) === 0);
  assert.ok(facade.some((tag, i) => i % SPLAT_BYTES === 23 && tag === 3));
  const middle = detail(key, true).slice();
  assert.ok(
    middle.length > (ranges[key + 1] - ranges[key]) * SPLAT_BYTES && middle.length < first.length,
  );
  assert.deepEqual(detail(key, true), middle);
  assert.equal(detailMesh().length, 0);
  assert.ok(first.some((tag, i) => i % SPLAT_BYTES === 23 && (tag & 16) !== 0));
  const initialBytes = points.buffer.byteLength;
  let total = 0;
  for (let i = 0; i < tiles; i++) {
    const mid = detail(i, true);
    assert.equal(mid.buffer, points.buffer);
    assert.equal(mid.byteOffset, points.byteOffset);
    const tile = detail(i);
    assert.equal(tile.buffer, points.buffer);
    assert.equal(tile.byteOffset, points.byteOffset);
    assert.equal(tile.buffer.byteLength, initialBytes);
    assert.ok(tile.buffer.byteLength <= 128 * 1024 ** 2);
    assert.equal(tile.byteLength % SPLAT_BYTES, 0);
    total += tile.byteLength / SPLAT_BYTES;
  }
  assert.ok(total > points.byteLength / SPLAT_BYTES);
  assert.deepEqual(detail(key), first);
  assert.deepEqual(detailMesh(), facade);
  assert.equal(detail(tiles).length, 0);
});

test("close Newbury tiles stream tree meshes, replay wood and independent foliage", () => {
  const key = 39 * TILE_SIDE + 37;
  const close = detail(key);
  const bark = 49,
    denseLeaf = 34,
    treeFinish = 25;
  const count = (vertices: Uint8Array, tag: number) => {
    let n = 0;
    for (let i = 23; i < vertices.length; i += SPLAT_BYTES) if (vertices[i] === tag) n++;
    return n;
  };
  assert.ok(count(close, bark) > 0 && count(close, denseLeaf) > 0);
  const mesh = detailMesh();
  const treeVertices = count(mesh, treeFinish);
  assert.ok(treeVertices > 0 && treeVertices % 3 === 0);

  // Lower trunk edges must match their replay samples on the same grade.
  const data = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
  const replay = new DataView(close.buffer, close.byteOffset, close.byteLength);
  const lowerTrunks: number[][] = [];
  for (let i = 0; i < mesh.length; i += SPLAT_BYTES) {
    if (mesh[i + 23] !== treeFinish || data.getUint32(i + 16) >>> 8 !== 0x504234) continue;
    lowerTrunks.push([0, 4, 8].map((d) => data.getFloat32(i + d, true)));
  }
  assert.ok(lowerTrunks.length > 0);
  for (const trunk of lowerTrunks.filter((_, i) => i % 17 === 0)) {
    let nearby = false;
    for (let i = 0; i < close.length && !nearby; i += SPLAT_BYTES) {
      if (close[i + 23] !== bark || replay.getUint32(i + 16) >>> 8 !== 0x504234) continue;
      nearby = Math.hypot(...trunk.map((v, d) => v - replay.getFloat32(i + 4 * d, true))) < 0.31;
    }
    assert.ok(nearby);
  }
  const street = detail(key, true);
  assert.equal(count(street, bark), 0);
  assert.equal(count(street, denseLeaf), 0);
  assert.equal(detailMesh().length, 0);
});

test("Newbury shares the square’s planted granite beds and keeps the same saplings at street distance", () => {
  const key = 39 * TILE_SIDE + 36;
  function planting(tile: Uint8Array) {
    const view = new DataView(tile.buffer, tile.byteOffset, tile.byteLength);
    const roots = new Set<string>();
    let granite = 0,
      leaves = 0;
    for (let i = 0; i < tile.length; i += SPLAT_BYTES) {
      const color = view.getUint32(i + 16) >>> 8;
      if (color === 0xb6a797 && tile[i + 23] === 1) granite++;
      if (color === 0xa2bc50 && tile[i + 23] === 2) leaves++;
      // The first point around each young trunk is on its positive x side.
      if (color === 0x69543f && tile[i + 20] === 127 && view.getFloat32(i + 4, true) < 0.6) {
        const x = view.getFloat32(i, true),
          z = view.getFloat32(i + 8, true);
        roots.add(Math.round(x) + "," + Math.round(z));
      }
    }
    return { granite, leaves, roots };
  }
  const street = planting(detail(key, true));
  const close = planting(detail(key));
  assert.ok(close.granite > 0 && close.leaves > street.leaves && street.leaves > 0);
  assert.ok(close.roots.size > 0);
  assert.deepEqual(close.roots, street.roots);
  const mesh = detailMesh();
  const data = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
  const bases = new Set<string>();
  for (let i = 0; i < mesh.length; i += SPLAT_BYTES) {
    if (mesh[i + 23] !== 25 || data.getUint32(i + 16) >>> 8 !== 0x69543f) continue;
    if (data.getFloat32(i + 4, true) < 0.5) {
      const x = data.getFloat32(i, true),
        z = data.getFloat32(i + 8, true);
      bases.add(Math.round(x) + "," + Math.round(z));
    }
  }
  for (const root of close.roots) assert.ok(bases.has(root));
});

test("Marlborough reserves one entry on the split frontage and varies stair heights", () => {
  // Each vertical brass pull marks one door. B018375 spans two street-facing
  // sections between z = -656.60 and -646.98 in the preset 5 tile.
  const tile = detail(21 * TILE_SIDE + 29).slice();
  const data = new DataView(tile.buffer, tile.byteOffset, tile.byteLength);
  const doors = new Map<number, number>();
  for (let i = 0; i < tile.length; i += SPLAT_BYTES) {
    if (data.getUint32(i + 16) >>> 8 !== 0xd2ab65) continue;
    const x = data.getFloat32(i, true),
      y = data.getFloat32(i + 4, true),
      z = data.getFloat32(i + 8, true);
    if (x < -412 || x > -409) continue;
    doors.set(z, Math.min(y, doors.get(z) ?? Infinity));
  }
  assert.equal([...doors.keys()].filter((z) => z >= -656.6 && z <= -646.98).length, 1);
  assert.ok(new Set(doors.values()).size >= 2);
  assert.deepEqual(detail(21 * TILE_SIDE + 29), tile);
});

test("roof obstacles leave the Dartmouth route and every preset accessible", () => {
  const at = (x: number, z: number) =>
    plan[Math.floor(x / 2 + 672) + 1024 * Math.floor(z / 2 + 672)];
  assert.equal(plan.length, 1024 ** 2);
  for (let x = 0; x >= -554; x--) assert.ok(at(x, -40) < 5);
  assert.ok(at(-20, -94) >= 5);
  for (const [, x, z] of backBay) {
    assert.ok(at(x, z) < 5 && deck(x, z) >= 0);
  }
});

test("every mapped deck follows its profile in both directions at walking speed", async () => {
  let crossings = 0;
  for (const file of ["waterfront", "fixtures"]) {
    const data = await readFile("data/" + file + ".txt", "utf8");
    for (const line of data.split("\n")) {
      if (!line.startsWith("span ")) continue;
      const [, start, end, ...path] = line.slice(5).split(/\s+/).map(Number);
      for (let i = 0; i < path.length - 2; i += 2) {
        const [a, b, c, d] = path.slice(i);
        const length = Math.hypot(c - a, d - b);
        assert.ok(length > 0, line);
        // 0.15 m at 60 Hz, up to 0.9 m at the frame-time clamp.
        for (const stride of [0.15, 0.9]) {
          const steps = Math.ceil(length / stride);
          for (const reverse of [false, true]) {
            let x = reverse ? c : a,
              z = reverse ? d : b;
            for (let j = 1; j <= steps; j++) {
              const t = reverse ? 1 - j / steps : j / steps;
              const u = a + (c - a) * t,
                v = b + (d - b) * t;
              [x, z] = moveOnMap({ deck, plan }, x, z, u, v);
              assert.ok(x === u && z === v, `blocked at ${u}, ${v} on ${line}`);
              assert.ok(
                Math.abs(deck(x, z) - (start + t * (end - start))) < 0.002,
                `wrong elevation at ${x}, ${z} on ${line}`,
              );
            }
          }
        }
        crossings++;
      }
    }
  }
  assert.ok(crossings >= 35);
});

test("movement stops at open water, the bridge edge and occupied lots", () => {
  for (const [x, z, u, v] of [
    [-724, -176, -724.5, -176],
    [-756, -941.5, -756, -940.75],
    [-20, -69.75, -20, -70.5],
  ]) {
    assert.deepEqual(moveOnMap({ deck, plan }, x, z, u, v), [x, z]);
  }
});

test("Marlborough parks on both curbs while leaving the walking start clear", () => {
  const [, x, z] = backBay[4];
  const tile = detail(21 * TILE_SIDE + 29);
  // Check both the replay glass and the assembled windows.
  for (const [bytes, glass] of [
    [tile, 16 + 5],
    [detailMesh(), 17],
  ] as const) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sides = new Set<number>();
    for (let i = 0; i < bytes.length; i += SPLAT_BYTES) {
      if (bytes[i + 23] !== glass) continue;
      const u = data.getFloat32(i, true),
        v = data.getFloat32(i + 8, true);
      assert.ok(Math.hypot(u - x, v - z) > 5);
      if (u >= -401 && u <= -388) sides.add(Math.sign(u + 395));
    }
    assert.deepEqual(sides, new Set([-1, 1]));
  }
});

test("Esplanade switchback reaches Harvard Bridge and leaves the lower path open", () => {
  const route = [
    [-631, -927.1],
    [-634.04, -927.1],
    [-659.67, -927.2],
    [-659.62, -934.96],
    [-627.49, -935.03],
    [-627.49, -944],
    [-654, -944],
  ];
  for (const path of [
    route,
    [...route].reverse(),
    [
      [-631, -929],
      [-631, -966],
    ],
  ]) {
    let [x, z] = path[0];
    let y = deck(x, z);
    for (const [a, b] of path.slice(1)) {
      const [u, v] = [x, z];
      const n = Math.ceil(Math.hypot(a - u, b - v) / 0.15);
      for (let i = 1; i <= n; i++) {
        const px = u + ((a - u) * i) / n,
          pz = v + ((b - v) * i) / n;
        [x, z] = moveOnMap({ deck, plan }, x, z, px, pz, y);
        assert.deepEqual([x, z], [px, pz]);
        y = deck(x, z, y);
        if (path.length === 2) assert.equal(y, 0);
      }
    }
    assert.equal(y, path === route ? 7 : 0);
  }
});

test("Newbury switches between solid close cars and sampled street glass", () => {
  const key = 39 * TILE_SIDE + 37;
  const has = (bytes: Uint8Array, tag: number) =>
    bytes.some((value, i) => i % SPLAT_BYTES === 23 && value === tag);
  const close = detail(key);
  assert.ok(has(close, 16 + 5));
  assert.ok(!has(close, 5));
  assert.ok(has(detailMesh(), 16) && has(detailMesh(), 17));
  assert.ok(has(detail(key, true), 5));
  assert.equal(detailMesh().length, 0);
});

test("mapped benches retain sampled street slats and stream close meshes for replay", () => {
  const slats = (bytes: Uint8Array, replay: number) =>
    bytes.some(
      (value, i) =>
        i % SPLAT_BYTES === 16 &&
        value === 0xa9 &&
        bytes[i + 1] === 0x72 &&
        bytes[i + 2] === 0x3f &&
        bytes[i + 7] === replay,
    );
  const x = Math.floor((-282 + 1344) / 32);
  let benches = 0;
  for (let z = 0; z < TILE_SIDE; z++) {
    const key = z * TILE_SIDE + x;
    if (!slats(detail(key, true), 1)) continue;
    assert.equal(detailMesh().length, 0);
    assert.ok(slats(detail(key), 17));
    assert.ok(slats(detailMesh(), 0));
    benches++;
  }
  assert.ok(benches > 0);
});
