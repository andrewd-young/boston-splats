import library, { type Geom, type MultiPolygon } from "polygon-clipping";

// One result clipped against another can leave points a rounding error apart, which
// the library cannot always join. Settle every result on a 0.1 mm grid.
const settle = (value: number) => Math.round(value * 1e4) / 1e4;
const snapped =
  (operation: (first: Geom, ...rest: Geom[]) => MultiPolygon) =>
  (first: Geom, ...rest: Geom[]): MultiPolygon =>
    operation(first, ...rest).map((rings) =>
      rings.map((ring) => ring.map(([x, z]) => [settle(x), settle(z)])),
    );

export default {
  union: snapped(library.union),
  intersection: snapped(library.intersection),
  difference: snapped(library.difference),
  xor: snapped(library.xor),
};
