import clip, { type MultiPolygon, type Polygon } from "polygon-clipping";
import { Batch, finish, frame } from "./geometry.ts";
import type { District } from "./district.ts";
export function ground({ roads, water, grass, extent, spans }: District) {
  const batch = new Batch();
  const [x, z, X, Z] = extent;
  const strip = (a: number, b: number): Polygon => [
    [
      [x, a],
      [X, a],
      [X, b],
      [x, b],
    ],
  ];
  // Split long triangles where grade flattens so paving meets the walk at every edge.
  function surface(shape: MultiPolygon, y: number, color: number, kind: number) {
    for (const band of [strip(z, -120), strip(-120, 120), strip(120, Z)])
      for (const rings of clip.intersection(shape, band)) batch.cap(rings, y, color, kind);
  }
  surface(clip.difference(strip(z, Z), roads, water), 0, 0xa56450, finish.paving);
  surface(roads, -0.14, 0x494849, finish.road);
  surface(grass, 0.012, 0x738343, finish.grass);
  surface(water, 0.026, 0x376779, finish.water);
  for (const polygon of roads)
    for (const ring of polygon)
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i],
          { length, box } = frame(batch, a, b);
        if (length > 0.001) box(-0.015, length + 0.015, -0.15, 0.014, -0.04, 0.19, 0xb5aa98);
      }

  for (const { a, b, width, start, end } of spans) {
    const { at, length } = frame(batch, a, b);
    const corner = (u: number, d: number, h: number) =>
      at(u, start + ((end - start) * u) / length + h, d);
    const l = -0.06,
      r = length + 0.06;
    batch.quad(
      corner(l, width, 0),
      corner(r, width, 0),
      corner(r, -width, 0),
      corner(l, -width, 0),
      0x9e9486,
    );
    for (const side of [-1, 1]) {
      const d = side * width;
      for (const [low, high] of [
        [-0.25, 0],
        [0.92, 1],
      ]) {
        batch.quad(
          corner(l, d, low),
          corner(r, d, low),
          corner(r, d, high),
          corner(l, d, high),
          0x494747,
        );
      }
      for (let u = 0; u < length; u += 2)
        batch.quad(
          corner(u, d, 0),
          corner(u + 0.06, d, 0),
          corner(u + 0.06, d, 1),
          corner(u, d, 1),
          0x414341,
        );
    }
  }
  return batch;
}
