import library, { type Geom, type MultiPolygon, type Ring } from "polygon-clipping";

// One result clipped against another can leave points a rounding error apart, which
// the library cannot always join. Settle every result on a 0.1 mm grid.
const round = (ring: Ring, scale: number): Ring =>
  ring.map(([x, z]) => [Math.round(x * scale) / scale, Math.round(z * scale) / scale]);
const settle = (shape: Geom, scale: number) =>
  shape.map((part) =>
    typeof part[0][0] === "number"
      ? round(part as Ring, scale)
      : (part as Ring[]).map((ring) => round(ring, scale)),
  ) as Geom;
const snapped =
  (operation: (first: Geom, ...rest: Geom[]) => MultiPolygon) =>
  (first: Geom, ...rest: Geom[]): MultiPolygon => {
    let result: MultiPolygon;
    try {
      result = operation(first, ...rest);
    } catch {
      // A corner resting on another shape's edge can round to both sides of it.
      // Floats hold a grid of 1/1024 m exactly, so the sweep then agrees with itself.
      const [a, ...others] = [first, ...rest].map((shape) => settle(shape, 1024));
      result = operation(a, ...others);
    }
    return settle(result, 1e4) as MultiPolygon;
  };

export default {
  union: snapped(library.union),
  intersection: snapped(library.intersection),
  difference: snapped(library.difference),
  xor: snapped(library.xor),
};
