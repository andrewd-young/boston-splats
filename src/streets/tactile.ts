import { finish, type Batch, type frame } from "../render/geometry.ts";

// Course coordinates count 60 cm modules. Keep panel ends on a full
// row of domes, including the inclined ends of a station platform.
export function tactile(
  b: Batch,
  at: ReturnType<typeof frame>["at"],
  l: number,
  r: number,
  d: number,
  y: number,
  color: number,
) {
  const start = b.courses.length;
  // Positive offset first, as on bridge decks. Downward normals push
  // shadow comparisons into the slab and reveal the shadow grid.
  b.quad(
    at(l, y, d + 0.3),
    at(r, y, d + 0.3),
    at(r, y, d - 0.3),
    at(l, y, d - 0.3),
    color,
    finish.tactile,
    0,
    Math.round((r - l) / 0.6),
  );
  for (let i = 0; i < 4; i++) b.courses[start + 3 * i + 1] = i < 2 ? 0 : 1;
}
