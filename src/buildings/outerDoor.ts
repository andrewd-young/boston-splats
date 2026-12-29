import { border, circle, panelMold, type Face } from "../interiors/molding.ts";
import { doorFace, doorKnob } from "../interiors/doors.ts";
import { roomFinish } from "../interiors/finishes.ts";
import type { DoorLook, Opening } from "../interiors/plan.ts";
import { type Batch, fillAround, finish, frame, type Hole } from "../render/geometry.ts";

// The leaf stands a little proud of the siding, so a closed house can draw it
// over a solid wall and an open one can hang it in a gap at the same depth.
const front = 0.03,
  middle = 0.005,
  back = -0.015,
  // The glass, and the painted room that covers it from across the street.
  glassAt = 0.012,
  paintAt = 0.018;

// Every closed house carries its knobs, so they have fewer sides than indoors.
const turned = circle(12),
  polished = { color: 0xb08d4e, surface: finish.chrome };

type Place = Pick<Opening, "a" | "b" | "low" | "high"> & { door: DoorLook };
// Bars split the glass into even columns and rows.
type Leaf = { lite?: Hole; panels: Hole[]; bars: Hole[] };

const bar = 0.014;

function design({ glass }: DoorLook, width: number): Leaf {
  const row = (low: number, high: number) =>
    [0.1, width / 2 + 0.04].map((left) => ({ left, right: left + width / 2 - 0.14, low, high }));
  const glazed = (
    side: number,
    low: number,
    high: number,
    panels: Hole[],
    columns = 1,
    rows = 1,
  ) => {
    const lite = { left: side, right: width - side, low, high };
    const bars: Hole[] = [];
    for (let i = 1; i < columns; i++) {
      const u = side + ((width - 2 * side) * i) / columns;
      bars.push({ ...lite, left: u - bar, right: u + bar });
    }
    for (let i = 1; i < rows; i++) {
      const v = low + ((high - low) * i) / rows;
      bars.push({ ...lite, low: v - bar, high: v + bar });
    }
    return { lite, panels, bars };
  };
  if (glass === "half") return glazed(0.16, 0.98, 1.98, row(0.2, 0.82));
  if (glass === "lights")
    return glazed(0.16, 1.64, 1.96, [...row(0.2, 0.78), ...row(0.94, 1.52)], 3);
  if (glass === "grid") return glazed(0.15, 1.02, 1.96, row(0.2, 0.85), 3, 3);
  return { panels: [...row(0.2, 0.85), ...row(1.02, 1.95)], bars: [] };
}

const fit = (batch: Batch, { a, b }: Place, datum: number) => frame(batch, a, b, false, datum);

// The street side, the same whether the house is closed or open.
export function doorStreet(batch: Batch, place: Place, datum: number, accent: number) {
  const f = fit(batch, place, datum),
    color = place.door.color ?? accent,
    { low: y, high } = place;
  const { lite, bars, panels } = design(place.door, f.length);
  fillAround(f.length, 0, high - y, lite ? [lite] : [], ({ left, right, low, high }) =>
    f.box(left, right, y + low, y + high, middle, front, color, finish.paintedWood),
  );
  for (const { left, right, low, high } of panels)
    f.box(left, right, y + low, y + high, front, front + 0.012, color, finish.wood);
  for (const { left, right, low, high } of bars)
    f.box(left, right, y + low, y + high, middle, front, color, finish.paintedWood);
  doorKnob(batch, (u, v, d) => f.at(u, y + v, front + d), f.length, true, polished, turned);
}

// Halls and kitchens behind outer doors keep a lamp on, and a bedroom might not.
export function doorPaint(batch: Batch, place: Place, datum: number, lit = true) {
  const f = fit(batch, place, datum),
    { lite } = design(place.door, f.length),
    { low: y } = place;
  if (lite)
    f.room(
      lite.left,
      lite.right,
      y + lite.low,
      y + lite.high,
      paintAt,
      0x485660,
      place.door.variant,
      lit ? "lit" : "dark",
    );
}

export function doorGlass(batch: Batch, place: Place, datum: number) {
  const f = fit(batch, place, datum),
    { lite } = design(place.door, f.length),
    { low: y } = place;
  if (lite)
    f.face(lite.left, lite.right, y + lite.low, y + lite.high, glassAt, 0x465059, finish.glass);
}

// The room side. Solid doors have the usual five panels, and glazed ones repeat
// the layout of the street side.
export function doorRoom(batch: Batch, place: Place, datum: number, accent: number) {
  const f = fit(batch, place, datum),
    color = place.door.color ?? accent,
    { low: y } = place,
    height = place.high - y,
    paint = { color, surface: roomFinish.trim };
  const { lite, bars, panels } = design(place.door, f.length);
  fillAround(f.length, 0, height, lite ? [lite] : [], ({ left, right, low, high }) =>
    f.box(left, right, y + low, y + high, back, middle, color, paint.surface),
  );
  const face: Face = (u, v, d) => f.at(u, y + v, back - d);
  doorFace(batch, face, f.length, height, paint, lite && panels, true);
  if (!lite) return;
  const { left, right, low, high } = lite,
    rim = 0.054;
  border(batch, face, panelMold, [left - rim, right + rim, low - rim, high + rim], paint);
  for (const { left, right, low, high } of bars)
    f.box(left, right, y + low, y + high, back, middle, color, paint.surface);
}
