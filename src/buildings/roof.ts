import { ShapeUtils, Vector2 } from "three";
import { inside, random, seed, type Lot, type Point } from "../generation/geography.ts";
import { finish, frame, type Batch, type Vector } from "../render/geometry.ts";
import { cut } from "../interiors/plan.ts";

// Codes from the city assessment: flat, gable, hip, mansard and gambrel.
export type Pitch = "G" | "H" | "M" | "L";
type Frame = ReturnType<typeof frame>;
type Look = { slate: number; trim: number; wall: number; siding: number; accent: number };
const membrane = 0x4b4c4d,
  galvanized = 0xb9bcb8;

// Rise from the eaves to the ridge. Slopes vary between about 33 and 41 degrees.
export function roofRise(id: string, form: Pitch, width: number, surveyed = 0) {
  if (form === "M") return 1.85;
  const slope = (form === "H" ? 0.58 : 0.66) + (seed("pitch:" + id) % 5) * 0.045;
  const rise = Math.max((slope * width) / 2, Math.min(surveyed, width * 0.45));
  return Math.min(4.6, form === "L" ? rise * 1.12 : rise);
}

// A small gabled window standing on a slope. The frame runs along the eaves
// and faces downhill.
function dormer(batch: Batch, f: Frame, u: number, eave: number, slope: number, look: Look) {
  const half = 0.66,
    front = slope > 1.4 ? 0.08 : 0.85,
    base = eave + front * slope,
    head = base + 1.24,
    ridge = head + 0.44;
  const back = (y: number) => -(y - eave) / slope;
  f.face(u - half, u + half, base - 0.04, head, -front, look.wall, look.siding);
  const peak = f.at(u, ridge, -front + 0.14);
  for (const side of [-1, 1]) {
    const x = u + side * half,
      e = u + side * (half + 0.15);
    const top = f.at(x, head, back(head));
    batch.quad(f.at(x, base, -front), f.at(x, head, -front), top, top, look.wall, look.siding);
    batch.quad(
      f.at(e, head - 0.05, -front + 0.14),
      peak,
      f.at(u, ridge, back(ridge)),
      f.at(e, head - 0.05, back(head - 0.05)),
      look.slate,
      finish.shingle,
    );
    // The rake board gives the small roof a visible edge.
    batch.quad(
      f.at(e, head - 0.16, -front + 0.15),
      f.at(e, head - 0.03, -front + 0.15),
      f.at(u, ridge + 0.02, -front + 0.15),
      f.at(u, ridge - 0.13, -front + 0.15),
      look.trim,
      finish.paintedWood,
    );
  }
  const tip = f.at(u, ridge, -front);
  batch.quad(
    f.at(u - half, head, -front),
    f.at(u + half, head, -front),
    tip,
    tip,
    look.wall,
    look.siding,
  );
  atticWindow(f, u, base + 0.16, 0.36, 0.96, -front, look);
}

function atticWindow(
  f: Frame,
  u: number,
  y: number,
  half: number,
  h: number,
  d: number,
  look: Look,
) {
  f.box(
    u - half - 0.1,
    u + half + 0.1,
    y - 0.09,
    y + h + 0.1,
    d,
    d + 0.035,
    look.trim,
    finish.paintedWood,
  );
  f.room(u - half, u + half, y, y + h, d + 0.04, 0x465059, Math.round(u * 57 + y * 13), "home");
  f.box(
    u - half,
    u + half,
    y + h / 2 - 0.025,
    y + h / 2 + 0.025,
    d + 0.035,
    d + 0.06,
    look.trim,
    finish.paintedWood,
  );
}

// A wide, tall gable has a pair of windows under the ridge.
const atticPane = (rise: number, width: number) => ({
  pair: rise > 3.2 && width > 9,
  high: Math.min(1.15, rise * 0.4),
});
function atticWindows(f: Frame, u: number, eave: number, rise: number, width: number, look: Look) {
  const { pair, high } = atticPane(rise, width);
  for (const o of pair ? [-0.52, 0.52] : [0])
    atticWindow(f, u + o, eave + 0.42, pair ? 0.38 : 0.36, high, 0.01, look);
}

// A third of the houses have shakes in their gables.
export const gableFinish = (id: string, siding: number) =>
  seed("dormer:" + id) % 3 === 0 ? finish.shakes : siding;

// Roof over a rectangle. The frame faces the street, with the ridge running
// back from it. Front and back are the walls. Eaves overhang every side.
export function pitchedRoof(
  batch: Batch,
  f: Frame,
  id: string,
  form: Pitch,
  {
    width,
    front,
    back,
    eave,
    rise,
  }: { width: number; front: number; back: number; eave: number; rise: number },
  look: Look,
) {
  const over = 0.3,
    lip = front + 0.35,
    tail = back - 0.32,
    peak = eave + rise,
    middle = width / 2;
  const { at } = f;
  const roll = seed("dormer:" + id);
  const edge = (u: number, d: number, U: number, D: number): Frame => {
    const [x, y, z] = at(u, 0, d),
      [X, , Z] = at(U, 0, D);
    return frame(batch, [x, -z], [X, -Z], false, y);
  };
  const right = edge(width + over, lip, width + over, tail),
    left = edge(-over, tail, -over, lip),
    rear = edge(width + over, tail, -over, tail),
    street = edge(-over, lip, width + over, lip);
  const run = lip - tail;
  function place(g: Frame, slope: number, count: number, clear: number) {
    if (g.length - 2 * clear < 1.7) return;
    for (let i = 0; i < count; i++)
      dormer(batch, g, clear + ((g.length - 2 * clear) * (i + 0.5)) / count, eave, slope, look);
  }
  if (form === "H" || form === "M") {
    const mansard = form === "M";
    const inset = mansard ? 0.86 : Math.min(middle + over, run * 0.42),
      side = mansard ? inset : middle + over;
    const A = at(-over, eave, lip),
      B = at(width + over, eave, lip),
      C = at(width + over, eave, tail),
      D = at(-over, eave, tail);
    const E = at(-over + side, peak, lip - inset),
      F = at(width + over - side, peak, lip - inset),
      G = at(width + over - side, peak, tail + inset),
      H = at(-over + side, peak, tail + inset);
    batch.quad(A, E, H, D, look.slate, finish.shingle);
    batch.quad(B, C, G, F, look.slate, finish.shingle);
    batch.quad(A, B, F, E, look.slate, finish.shingle);
    batch.quad(C, D, H, G, look.slate, finish.shingle);
    if (mansard) {
      batch.quad(E, F, G, H, membrane, finish.membrane);
      const slope = rise / inset;
      for (const g of [street, right, rear, left])
        place(g, slope, Math.max(1, Math.floor((g.length - 1.6) / 2.6)), 0.95);
    } else if (rise > 2.35) {
      if (roll % 3) place(street, rise / inset, width > 11 ? 2 : 1, inset * 0.62);
      if (roll % 5 < 2) for (const g of [right, left]) place(g, rise / side, 1, inset);
    }
    return;
  }
  // Half of the cross section, from the eaves to the ridge.
  const half = middle + over;
  const section: [number, number][] =
    form === "L"
      ? [
          [0, 0],
          [half * 0.36, rise * 0.64],
          [half, rise],
        ]
      : [
          [0, 0],
          [half, rise],
        ];
  const across = (i: number, side: number) =>
    side < 0 ? -over + section[i][0] : width + over - section[i][0];
  const gable = gableFinish(id, look.siding);
  for (let i = 1; i < section.length; i++) {
    const [low, high] = [eave + section[i - 1][1], eave + section[i][1]];
    for (const side of [-1, 1]) {
      const [u, v] = [across(i - 1, side), across(i, side)];
      batch.quad(
        at(u, low, lip),
        at(v, high, lip),
        at(v, high, tail),
        at(u, low, tail),
        look.slate,
        finish.shingle,
      );
      // Barge boards and the soffit between them and the wall.
      for (const [d, wall, out] of [
        [lip, front, 0.02],
        [tail, back, -0.02],
      ]) {
        batch.quad(
          at(u, low - 0.2, d + out),
          at(u, low + 0.03, d + out),
          at(v, high + 0.03, d + out),
          at(v, high - 0.2, d + out),
          look.trim,
          finish.paintedWood,
        );
        batch.quad(
          at(u, low - 0.1, d),
          at(v, high - 0.1, d),
          at(v, high - 0.1, wall),
          at(u, low - 0.1, wall),
          look.trim,
          finish.paintedWood,
        );
        batch.quad(
          at(u, low - 0.36, wall + 2 * out),
          at(u, low - 0.1, wall + 2 * out),
          at(v, high - 0.1, wall + 2 * out),
          at(v, high - 0.36, wall + 2 * out),
          look.trim,
          finish.paintedWood,
        );
      }
    }
    for (const d of [front, back])
      batch.quad(
        at(across(i - 1, -1), low, d),
        at(across(i - 1, 1), low, d),
        at(across(i, 1), high, d),
        at(across(i, -1), high, d),
        look.wall,
        gable,
      );
  }
  for (const g of [edge(0, front, width, front), edge(width, back, 0, back)])
    atticWindows(g, middle, eave, rise, width, look);
  const slope = section[1][1] / section[1][0];
  if (rise > 2.5 && roll % 5 < 2)
    for (const g of [right, left]) place(g, slope, run > 13 ? 2 : 1, run * 0.2);
}

export function chimney(
  f: Frame,
  u: number,
  d: number,
  low: number,
  high: number,
  w = 0.6,
  deep = 0.66,
) {
  f.box(u, u + w, low, high, d, d + deep, 0x96563e, finish.redBrick);
  f.box(
    u - 0.06,
    u + w + 0.06,
    high,
    high + 0.115,
    d - 0.06,
    d + deep + 0.06,
    0xab9e8e,
    finish.concrete,
  );
  for (const v of w > 0.55 ? [0.18, w - 0.18] : [w / 2])
    f.box(
      u + v - 0.09,
      u + v + 0.09,
      high + 0.1,
      high + 0.36,
      d + deep / 2 - 0.09,
      d + deep / 2 + 0.09,
      0xa0583d,
      finish.stone,
    );
}

// A satellite dish on a ballasted mast.
function dish(batch: Batch, f: Frame, u: number, y: number, d: number) {
  f.box(u - 0.3, u + 0.3, y, y + 0.1, d - 0.3, d + 0.3, 0x8f8d86, finish.concrete);
  f.box(u - 0.025, u + 0.025, y, y + 0.72, d - 0.025, d + 0.025, galvanized, finish.metal);
  const center = f.at(u, y + 0.86, d - 0.06);
  const rim = Array.from({ length: 10 }, (_, i): Vector => {
    const a = (i * Math.PI) / 5,
      lift = 0.39 * Math.sin(a);
    return f.at(u + 0.35 * Math.cos(a), y + 0.86 + lift * 0.88, d + 0.06 - lift * 0.46);
  });
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % rim.length];
    batch.quad(center, p, q, q, 0xc9cac6, finish.metal);
  });
}

// Mini-split condensers in a row on sleepers.
function condensers(f: Frame, u: number, y: number, d: number, count: number) {
  for (const k of [0.12, 0.62])
    f.box(
      u - 0.08,
      u + count * 1.12 - 0.04,
      y,
      y + 0.12,
      d + k * 0.42,
      d + k * 0.42 + 0.09,
      0x7d6a55,
      finish.wood,
    );
  for (let i = 0; i < count; i++) {
    const l = u + i * 1.12;
    f.box(l, l + 0.96, y + 0.12, y + 0.98, d, d + 0.36, 0xdcdcd5, finish.paintedWood);
    f.face(l + 0.07, l + 0.67, y + 0.24, y + 0.86, d + 0.365, 0x4d5150);
    for (let k = 1; k < 6; k++)
      f.face(l + 0.07, l + 0.67, y + 0.24 + k * 0.103, y + 0.255 + k * 0.103, d + 0.37, 0xb7b8b2);
  }
}

// The stair to the roof ends in a small shed with a sloping back.
function bulkhead(
  batch: Batch,
  f: Frame,
  u: number,
  y: number,
  d: number,
  long: number,
  look: Look,
) {
  const w = 1.25,
    low = 0.42,
    high = 2.25;
  const roof = (e: number, s: number, lift: number) =>
    f.at(e, y + low + ((high - low) * s) / long + lift, d + s);
  f.face(u, u + w, y, y + high, d + long, look.wall, look.siding);
  const back = [
    f.at(u + w, y, d),
    f.at(u, y, d),
    f.at(u, y + low, d),
    f.at(u + w, y + low, d),
  ] as const;
  batch.quad(...back, look.wall, look.siding);
  for (const e of [u, u + w]) {
    const a = f.at(e, y, d),
      b = f.at(e, y, d + long);
    batch.quad(a, b, roof(e, long, 0), roof(e, 0, 0), look.wall, look.siding, 0, long);
  }
  const [l, r] = [u - 0.1, u + w + 0.1],
    [s, t] = [-0.1, long + 0.14];
  batch.quad(
    roof(l, s, 0.09),
    roof(r, s, 0.09),
    roof(r, t, 0.09),
    roof(l, t, 0.09),
    membrane,
    finish.membrane,
  );
  for (const e of [l, r])
    batch.quad(
      roof(e, s, -0.07),
      roof(e, t, -0.07),
      roof(e, t, 0.1),
      roof(e, s, 0.1),
      look.trim,
      finish.paintedWood,
    );
  batch.quad(
    roof(l, t, -0.07),
    roof(r, t, -0.07),
    roof(r, t, 0.1),
    roof(l, t, 0.1),
    look.trim,
    finish.paintedWood,
  );
  f.box(
    u + 0.17,
    u + w - 0.17,
    y + 0.12,
    y + 2.06,
    d + long,
    d + long + 0.03,
    look.trim,
    finish.paintedWood,
  );
  f.face(u + 0.24, u + w - 0.24, y + 0.14, y + 1.99, d + long + 0.035, look.accent, finish.metal);
}

export type Fixture = {
  kind: "bulkhead" | "chimney" | "condensers" | "dish" | "vent";
  u: number;
  d: number;
  w: number;
  deep: number;
};

export function areaOf(ring: Point[]) {
  const twice = ring.reduce((sum, [x, z], i) => {
    const [X, Z] = ring[(i + 1) % ring.length];
    return sum + x * Z - X * z;
  }, 0);
  return Math.abs(twice) / 2;
}

// Lay out the equipment on one flat roof. Each kind draws from its own seed, so
// a change to one leaves the others in place. Coordinates follow the longest
// edge, with negative depths over the building.
export function rooftopPlan(
  id: string,
  ring: Point[],
  options: { chimney?: boolean; stair?: Point } = {},
) {
  let start = 0,
    longest = 0;
  const area = areaOf(ring);
  ring.forEach(([x, z], i) => {
    const [X, Z] = ring[(i + 1) % ring.length],
      length = Math.hypot(X - x, Z - z);
    if (length > longest) {
      longest = length;
      start = i;
    }
  });
  const a = ring[start],
    b = ring[(start + 1) % ring.length];
  const dx = (b[0] - a[0]) / longest,
    dz = (b[1] - a[1]) / longest;
  const project = ([x, z]: Point): Point => [
    (x - a[0]) * dx + (z - a[1]) * dz,
    (x - a[0]) * dz - (z - a[1]) * dx,
  ];
  const local = ring.map(project);
  const us = local.map((p) => p[0]),
    ds = local.map((p) => p[1]);
  const [left, right, low, high] = [
    Math.min(...us),
    Math.max(...us),
    Math.min(...ds),
    Math.max(...ds),
  ];
  const fixtures: Fixture[] = [];
  const fits = (u: number, d: number, w: number, deep: number, edge: number) => {
    for (let i = 0; i <= 3; i++)
      for (let j = 0; j <= 3; j++)
        if (
          !inside(
            u - edge + ((w + 2 * edge) * i) / 3,
            d - edge + ((deep + 2 * edge) * j) / 3,
            local,
          )
        )
          return false;
    return !fixtures.some(
      (o) =>
        u < o.u + o.w + 0.5 && o.u < u + w + 0.5 && d < o.d + o.deep + 0.5 && o.d < d + deep + 0.5,
    );
  };
  function add(
    kind: Fixture["kind"],
    n: number,
    w: number,
    deep: number,
    edge: number,
    near?: Point,
  ) {
    const next = random(`rooftop ${kind}:${id}:${n}`);
    let best = Infinity,
      spot: Fixture | undefined;
    for (let i = 0; i < 14; i++) {
      const u = left + next() * (right - left - w),
        d = low + next() * (high - low - deep);
      const cost = near ? Math.hypot(u + w / 2 - near[0], d + deep / 2 - near[1]) : i;
      if (cost < best && fits(u, d, w, deep, edge)) {
        best = cost;
        spot = { kind, u, d, w, deep };
      }
    }
    if (spot) fixtures.push(spot);
  }
  const roll = (key: string) => random(key + id)();
  if (area > 62 && roll("hatch:") < 0.62) {
    add("bulkhead", 0, 1.25, 3, 0.35, options.stair && project(options.stair));
  }
  // Older flats keep a flue even where the assessment lists no fireplace.
  const flues = Math.min(
    4,
    (options.chimney || roll("flue:") < 0.7 ? 1 : 0) + Math.floor(area / 260),
  );
  for (let i = 0; i < flues; i++) add("chimney", i, 0.6, 0.66, 0.25);
  const units = Math.min(8, Math.round((area / 75) * (roll("cooling:") < 0.55 ? 1.5 : 0)));
  for (let i = 0; i < units; i += 4) add("condensers", i, Math.min(4, units - i) * 1.12, 0.55, 0.6);
  if (roll("dish:") < 0.6) add("dish", 0, 0.8, 0.8, 0.4);
  for (let i = 0; i < Math.min(9, 2 + Math.floor(area / 90)); i++) add("vent", i, 0.12, 0.12, 0.5);
  return { a, b, fixtures };
}

// Rubber sheets run along the longest edge of the roof.
function flatRoof(batch: Batch, ring: Point[], y: number, datum: number, a: Point, b: Point) {
  const from = batch.courses.length,
    length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length;
  batch.cap([ring], y, membrane, finish.membrane, datum);
  for (let k = from; k < batch.courses.length; k += 3) {
    const [x, z] = [batch.courses[k], batch.courses[k + 1]];
    batch.courses[k] = x * dx + z * dz;
    batch.courses[k + 1] = x * dz - z * dx;
  }
}

// The membrane, equipment and raised edge of a flat roof.
export function furnishRoof(
  batch: Batch,
  id: string,
  ring: Point[],
  y: number,
  datum: number,
  look: Look,
  options: { chimney?: boolean; stair?: Point; curb?: number; bare?: boolean } = {},
) {
  const { a, b, fixtures } = rooftopPlan(id, ring, options);
  const f = frame(batch, a, b, false, datum);
  const { curb = 0.09, bare } = options;
  flatRoof(batch, ring, y, datum, a, b);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) return;
    const side = frame(batch, p, q, false, datum);
    side.box(
      0,
      side.length,
      y - 0.02,
      y + curb,
      -0.2,
      0,
      curb > 0.2 ? 0x8b8278 : 0x2f3031,
      finish.metal,
    );
  });
  for (const { kind, u, d, w, deep } of bare ? [] : fixtures) {
    const size = seed(kind + id + Math.round(u * 10));
    if (kind === "bulkhead") bulkhead(batch, f, u, y, d, deep, look);
    else if (kind === "chimney") chimney(f, u, d, y - 0.05, y + 0.95 + (size % 5) * 0.14, w, deep);
    else if (kind === "condensers") condensers(f, u, y, d, Math.round(w / 1.12));
    else if (kind === "dish") dish(batch, f, u + w / 2, y, d + deep / 2);
    else {
      const h = 0.35 + (size % 4) * 0.13;
      f.box(u, u + w, y, y + h, d, d + w, size % 3 ? 0x3b3c3c : galvanized, finish.metal);
      f.box(u - 0.09, u + w + 0.09, y, y + 0.05, d - 0.09, d + w + 0.09, 0x2f3031);
    }
  }
}

// The enclosing rectangle of a nearly rectangular lot, its short side first.
export function roofRectangle(ring: Point[]): [Point, Point, number] | undefined {
  let best: { area: number; value: [Point, Point, number] } | undefined;
  ring.forEach(([x, z], i) => {
    const [X, Z] = ring[(i + 1) % ring.length];
    const length = Math.hypot(X - x, Z - z);
    if (length < 1) return;
    const dx = (X - x) / length,
      dz = (Z - z) / length;
    const us = ring.map((p) => (p[0] - x) * dx + (p[1] - z) * dz),
      ds = ring.map((p) => (p[0] - x) * dz - (p[1] - z) * dx);
    const [l, r, b, t] = [Math.min(...us), Math.max(...us), Math.min(...ds), Math.max(...ds)];
    if (best && best.area <= (r - l) * (t - b)) return;
    const at = (u: number, d: number): Point => [x + dx * u + dz * d, z + dz * u - dx * d];
    best = {
      area: (r - l) * (t - b),
      value: r - l <= t - b ? [at(l, t), at(r, t), t - b] : [at(r, t), at(r, b), r - l],
    };
  });
  return best && areaOf(ring) > 0.86 * best.area ? best.value : undefined;
}

// Slopes as planes over a rectangle, in metres along its front and back from it.
// The roof is the lowest plane at each point.
type Plane = readonly [along: number, back: number, height: number];
type Edge = [from: Point, to: Point];
function slopesOver(
  form: Pitch,
  width: number,
  depth: number,
  rise: number,
  over: number,
): Plane[] {
  const half = width / 2 + over;
  const sides = (slope: number, lift: number): Plane[] => [
    [slope, 0, slope * over + lift],
    [-slope, 0, slope * (width + over) + lift],
  ];
  // A gambrel breaks 36% of the way in and 64% of the way up, as in pitchedRoof.
  if (form === "L")
    return [...sides(rise / (half * 0.5625), 0), ...sides((rise * 0.5625) / half, rise * 0.4375)];
  if (form === "M") {
    const slope = rise / 0.86;
    return [
      ...sides(slope, 0),
      [0, slope, slope * over],
      [0, -slope, slope * (depth + over)],
      [0, 0, rise],
    ];
  }
  const planes = sides(rise / half, 0);
  if (form === "H") {
    const slope = rise / Math.min(half, (depth + 2 * over) * 0.42);
    planes.push([0, slope, slope * over], [0, -slope, slope * (depth + over)]);
  }
  return planes;
}

// A pitched roof cut to the outline of its building. Eaves follow every wall,
// including notches, and each wall rises to meet the slope above it.
export function outlineRoof(
  batch: Batch,
  { id, ring, datum }: Pick<Lot, "id" | "ring" | "datum">,
  [a, b, depth]: [Point, Point, number],
  form: Pitch,
  eave: number,
  rise: number,
  look: Look,
  surface: { wall: number; material: number; gable?: number },
) {
  const f = frame(batch, a, b, false, datum),
    over = 0.35,
    width = f.length,
    planes = slopesOver(form, width, depth, rise, over);
  const dx = (b[0] - a[0]) / width,
    dz = (b[1] - a[1]) / width;
  const local = ring.map(([x, z]): Point => {
    const [u, v] = [x - a[0], z - a[1]];
    return [u * dx + v * dz, v * dx - u * dz];
  });
  const value = ([along, back, height]: Plane, [u, d]: Point) => along * u + back * d + height;
  const lift = (p: Point) => eave + Math.min(...planes.map((plane) => value(plane, p)));
  const up = ([u, d]: Point, y: number) => f.at(u, y, -d);
  const mix = (p: Point, q: Point, t: number): Point => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
  ];
  const eaves = outset(local, over);

  planes.forEach((plane, i) => {
    let piece = eaves;
    planes.forEach((other, j) => {
      if (i !== j) piece = cut(piece, (p) => value(other, p) - value(plane, p));
    });
    if (piece.length < 3 || areaOf(piece) < 0.01) return;
    const points = piece.map(([u, d]) => new Vector2(u, d));
    const level = !plane[0] && !plane[1],
      [tint, covering] = level ? [membrane, finish.membrane] : [look.slate, finish.shingle];
    for (const [a, b, c] of ShapeUtils.triangulateShape(points, [])) {
      if (areaOf([piece[a], piece[b], piece[c]]) < 0.001) continue;
      const [p, q, r] = [a, b, c].map((k) => up(piece[k], lift(piece[k])));
      batch.quad(p, q, r, r, tint, covering);
    }
  });

  local.forEach((p, i) => {
    const j = (i + 1) % local.length,
      q = local[j],
      [e, g] = [eaves[i], eaves[j]],
      length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length < 0.01) return;
    const gabled = (form === "G" || form === "L") && Math.abs(q[1] - p[1]) <= 0.2 * length,
      material = gabled ? (surface.gable ?? surface.material) : surface.material;
    // Divide the wall and its eave where they pass under a ridge or hip.
    const breaks = (from: Point, to: Point) =>
      planes.flatMap((one, n) =>
        planes.slice(n + 1).flatMap((two) => {
          const [start, end] = [from, to].map((spot) => value(one, spot) - value(two, spot));
          return start * end < 0 ? [start / (start - end)] : [];
        }),
      );
    const cuts = [0, ...breaks(p, q), ...breaks(e, g), 1].sort((s, t) => s - t);
    for (let k = 1; k < cuts.length; k++) {
      const [s, t] = [cuts[k - 1], cuts[k]];
      if (t - s < 1e-4) continue;
      const [m, n, A, B] = [mix(p, q, s), mix(p, q, t), mix(e, g, s), mix(e, g, t)];
      const [hm, hn, hA, hB] = [m, n, A, B].map(lift);
      const wall = [up(m, eave - 0.06), up(n, eave - 0.06), up(n, hn), up(m, hm)] as const;
      batch.quad(...wall, surface.wall, material, s * length, (t - s) * length);
      const soffit = [up(A, hA - 0.1), up(B, hB - 0.1), up(n, hn - 0.1), up(m, hm - 0.1)] as const;
      batch.quad(...soffit, look.trim, finish.paintedWood);
      const fascia = [
        up(A, hA - 0.2),
        up(B, hB - 0.2),
        up(B, hB + 0.03),
        up(A, hA + 0.03),
      ] as const;
      batch.quad(...fascia, look.trim, finish.paintedWood);
    }
    if (!gabled) return;
    // An attic window stands under the ridge where the gable leaves room for it.
    const gable = frame(batch, ring[i], ring[j], false, datum),
      ridge = (width / 2 - p[0]) / (q[0] - p[0]),
      { pair, high } = atticPane(rise, width),
      half = pair ? 1 : 0.5;
    if (ridge < 0 || ridge >= 1) return;
    const u = Math.max(half + 0.2, Math.min(length - half - 0.2, ridge * length));
    const clear = [u - half, u + half].every(
      (v) => v > 0.1 && v < length - 0.1 && lift(mix(p, q, v / length)) > eave + high + 0.75,
    );
    if (clear) atticWindows(gable, u, eave, rise, width, look);
  });

  // The same dormers as on a rectangular roof, wherever a notch leaves room for them.
  const [near, far] = [-over, depth + over],
    inset = Math.min(width / 2 + over, (far - near) * 0.42),
    roll = seed("dormer:" + id);
  const right: Edge = [
      [width + over, 0],
      [width + over, depth],
    ],
    left: Edge = [
      [-over, depth],
      [-over, 0],
    ],
    street: Edge = [
      [-over, near],
      [width + over, near],
    ],
    rear: Edge = [
      [width + over, far],
      [-over, far],
    ];
  function place([from, to]: Edge, slope: number, count: number, clear: number) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]),
      room = length - 2 * clear;
    if (room < 1.7) return;
    const [along, back] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const [[x, , z], [X, , Z]] = [from, to].map((p) => up(p, 0));
    const g = frame(batch, [x, -z], [X, -Z], false, datum);
    for (let i = 0; i < count; i++) {
      const at = clear + (room * (i + 0.5)) / count;
      const walled = [-0.9, 0, 0.9].every((o) =>
        inside(
          from[0] + along * (at + o) - back * (over + 0.1),
          from[1] + back * (at + o) + along * (over + 0.1),
          local,
        ),
      );
      if (walled) dormer(batch, g, at, eave, slope, look);
    }
  }
  const slope = planes[0][0];
  if (form === "M") {
    for (const [edge, length] of [
      [street, width],
      [right, depth],
      [rear, width],
      [left, depth],
    ] as const)
      place(edge, slope, Math.max(1, Math.floor((length - 1.6) / 2.6)), 0.95);
  } else if (form === "H") {
    if (rise > 2.35 && roll % 3) place(street, rise / inset, width > 11 ? 2 : 1, inset * 0.62);
    if (rise > 2.35 && roll % 5 < 2)
      for (const edge of [right, left]) place(edge, slope, 1, depth * 0.42);
  } else if (rise > 2.5 && roll % 5 < 2) {
    for (const edge of [right, left]) place(edge, slope, depth > 13 ? 2 : 1, depth * 0.2);
  }
}

// Move every edge of an outline away from the building.
export function outset(ring: Point[], distance: number): Point[] {
  const way =
    ring.reduce((sum, [x, y], i) => {
      const [X, Y] = ring[(i + 1) % ring.length];
      return sum + x * Y - X * y;
    }, 0) > 0
      ? 1
      : -1;
  const normals = ring.map(([x, y], i) => {
    const [X, Y] = ring[(i + 1) % ring.length],
      length = Math.hypot(X - x, Y - y) || 1;
    return [((Y - y) / length) * way, (-(X - x) / length) * way];
  });
  return ring.map(([x, y], i) => {
    const [a, b] = normals.at(i - 1)!,
      [c, d] = normals[i];
    // A limit keeps the tip of a sharp corner near its wall.
    const reach = distance / Math.max(0.4, 1 + a * c + b * d);
    return [x + (a + c) * reach, y + (b + d) * reach];
  });
}

const cladding = [0xb9b6ac, 0x9a9c98, 0xcfcabd, 0x8d8378];
// The roof of a building drawn wall by wall. A surveyed slope needs a nearly
// rectangular plan. Other roofs stay flat.
export function lotRoof(batch: Batch, { id, ring, top, datum, roof }: Lot) {
  if (!roof || datum === undefined || top < 3) {
    batch.cap([ring], top, 0x665e56, 0, datum);
    return;
  }
  const look: Look = {
    slate: 0x524d49,
    trim: 0xd9d4c6,
    wall: cladding[seed("roof wall:" + id) % cladding.length],
    siding: finish.vinyl,
    accent: 0x4a4d4c,
  };
  const plan = roof.pitch && roofRectangle(ring);
  if (plan) {
    const [a, b, depth] = plan,
      f = frame(batch, a, b, false, datum);
    if (f.length < 16) {
      batch.cap([ring], top, 0x665e56, 0, datum);
      f.box(
        -0.28,
        f.length + 0.28,
        top - 0.05,
        top + 0.06,
        -depth - 0.27,
        0.35,
        look.trim,
        finish.paintedWood,
      );
      const size = { width: f.length, front: 0, back: -depth, eave: top + 0.06 };
      pitchedRoof(
        batch,
        f,
        id,
        roof.pitch!,
        { ...size, rise: roofRise(id, roof.pitch!, f.length) },
        look,
      );
      return;
    }
  }
  furnishRoof(batch, id, ring, top, datum, look, { curb: top > 5 ? 0.32 : 0.12 });
}
