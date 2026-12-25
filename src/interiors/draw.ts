import {
  fillAround,
  finish,
  frame,
  type Batch,
  type Hole,
  type Vector,
} from "../render/geometry.ts";
import { brass, decoration, roomFinish, type Heads } from "./finishes.ts";
import { ceilingLamps } from "./lamps.ts";
import {
  apron,
  baluster,
  baseboard,
  border,
  casing,
  deepBoard,
  eased,
  entablature,
  fine,
  finest,
  flatBoard,
  handrail,
  lathe,
  ledge,
  newel,
  pictureMold,
  round,
  sash,
  step,
  stool,
  sweep,
  type Face,
  type Paint,
  type Place,
  type Profile,
} from "./molding.ts";
import {
  doorHead,
  openingsAlong,
  partitionThickness,
  slabThickness,
  type Plan,
  type Rect,
  type RoomKind,
  type Shell,
  type Spot,
} from "./plan.ts";

const white = 0xffffff,
  ceiling = 0xf0ede6,
  casingWidth = 0.115;
type Style = ReturnType<typeof decoration>;

// A corner can leave less room than the full casing needs, or a sliver of
// plaster beside it. The casing then fills the whole space.
const casingBeside = (room: number) =>
  room < casingWidth * 1.7 ? Math.max(0.03, room) : casingWidth;

// Casings, head and sill around one opening, or a row of windows that share them.
function trimOpening(
  batch: Batch,
  face: Face,
  gaps: Hole[],
  {
    length,
    top,
    heads,
    paint,
    door,
  }: { length: number; top: number; heads: Heads; paint: Paint; door: boolean },
) {
  const { low, high } = gaps[0],
    [left, right] = [gaps[0].left, gaps.at(-1)!.right];
  const upright = (edge: number, way: number, width: number, from: number, to: number) => {
    const profile = heads === "plain" ? flatBoard(width) : casing(width);
    sweep(
      batch,
      profile,
      (w, d) => face(edge + way * w, from, d),
      (w, d) => face(edge + way * w, to, d),
      paint,
    );
  };
  const [near, far] = [left, length - right].map(casingBeside);
  upright(left, -1, near, low, high);
  upright(right, 1, far, low, high);
  for (let i = 1; i < gaps.length; i++) {
    const [from, to] = [gaps[i - 1].right, gaps[i].left],
      middle = (from + to) / 2;
    upright(from, 1, middle - from, low, high);
    upright(to, -1, to - middle, low, high);
  }
  const [start, end] = [left - near, right + far];
  if (heads === "blocks") {
    sweep(
      batch,
      casing(casingWidth),
      (w, d) => face(left, high + w, d),
      (w, d) => face(right, high + w, d),
      paint,
    );
    for (const [u, width] of [
      [left - near / 2, near],
      [right + far / 2, far],
    ]) {
      // A block as wide as the casing below it, with a turned bullseye.
      const y = high + casingWidth / 2,
        wide = width / casingWidth,
        eye = Math.min(1, wide);
      lathe(batch, eased, block, (a, b, d) => face(u + a * wide, y + b, d), paint);
      lathe(batch, fine, bullseye, (a, b, d) => face(u + a * eye, y + b * eye, d), paint);
    }
  } else {
    const frieze = Math.min(heads === "plain" ? 0.11 : 0.135, top - high - 0.13);
    const profile = heads === "plain" ? flatBoard(frieze) : entablature(frieze);
    ledge(batch, face, profile, start, end, high, 0.022, paint);
  }
  if (door) return;
  ledge(batch, face, stool, start - 0.02, end + 0.02, low, 0.02, paint);
  ledge(batch, face, apron, start, end, low, 0.018, paint);
}
const block: Profile = [
  [0, casingWidth / 2 + 0.004],
  [0.03, casingWidth / 2 + 0.004],
  [0.034, casingWidth / 2],
  [0.034, 0],
];
const bullseye: Profile = [
  [0.034, 0.047],
  [0.04, 0.043],
  [0.04, 0.036],
  [0.035, 0.03],
  [0.035, 0.024],
  [0.041, 0.016],
  [0.044, 0],
];

export function drawInterior(batch: Batch, plan: Plan) {
  const style = decoration(plan.shell.id, plan.shell.floors);
  drawFlats(batch, plan, style);
  drawStair(batch, plan, style);
  drawLamps(batch, plan, style);
}

const outlineOf = ({ left, right, front, back }: Rect): Spot[] => [
  [left, front],
  [right, front],
  [right, back],
  [left, back],
];
// Frames along the walls of a house, and the way back from a drawn point.
function walls(batch: Batch, { point, local, datum }: Shell) {
  return {
    wall: (a: Spot, b: Spot) => frame(batch, point(a), point(b), false, datum),
    spotAt: ([x, , z]: Vector) => local(x, -z),
  };
}

function drawFlats(batch: Batch, plan: Plan, { heads, flats }: Style) {
  const { shell, envelope, levels, stair } = plan;
  const { point, storey, floors, datum } = shell;
  const { well } = stair;
  const { wall, spotAt } = walls(batch, shell);
  // The well touches the entry wall, so it notches the outline. A hole that
  // shares an edge with its outline does not triangulate.
  const outer = envelope.map(point),
    notched = [
      ...outer,
      ...outlineOf({ ...well, left: envelope[0][0] })
        .reverse()
        .map(point),
    ];
  // Baseboard and picture molding along one face, clear of doors and the stairwell.
  function runningTrim(
    face: Face,
    [a, b]: [Spot, Spot],
    {
      length,
      doors,
      y,
      top,
      paint,
      miters = [0, 0],
    }: {
      length: number;
      doors: Hole[];
      y: number;
      top: number;
      paint: Paint;
      miters?: [number, number];
    },
  ) {
    // The open well has no ceiling below the top floor and carries its own board.
    const shaft = top < (floors - 1) * storey;
    const holes = doors.map((h) => ({
      left: h.left - casingBeside(h.left) + 0.004,
      right: h.right + casingBeside(length - h.right) - 0.004,
      low: y - 1,
      high: y + 1,
    }));
    const [s, t] = spotAt(face(length / 2, 0, 0.05));
    const lengthwise = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
    const beside = lengthwise
      ? s > well.left - 0.1 && s < well.right + 0.1
      : t > well.front - 0.1 && t < well.back + 0.1;
    if (beside && Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) < 1e-6) {
      const axis = lengthwise ? 1 : 0,
        way = Math.sign(b[axis] - a[axis]);
      const ends = (lengthwise ? [well.front, well.back] : [well.left, well.right])
        .map((v) => (v - a[axis]) * way)
        .sort((p, q) => p - q);
      if (ends[1] > 0 && ends[0] < length)
        holes.push({ left: ends[0], right: ends[1], low: y - 1, high: shaft ? top + 1 : y + 1 });
    }
    const draw = (profile: Profile, height: number, piece: Hole) => {
      const cut =
        (u: number): Place =>
        (w, d) =>
          face(
            u < 0.001 ? d * miters[0] : u > length - 0.001 ? length - d * miters[1] : u,
            height + w,
            d,
          );
      sweep(batch, profile, cut(piece.left), cut(piece.right), paint);
    };
    fillAround(length, y, y + 0.1, holes, (piece) => draw(baseboard, y, piece));
    fillAround(length, top - 0.05, top, holes, (piece) => draw(pictureMold, top, piece));
  }
  // Boards that line both sides of an opening, with their grain upright.
  function lineOpening(
    f: ReturnType<typeof frame>,
    gap: Hole,
    [near, far]: [number, number],
    paint: Paint,
  ) {
    for (const u of [gap.left, gap.right])
      sweep(
        batch,
        [
          [near, 0],
          [far, 0],
        ],
        (d) => f.at(u, gap.low, d),
        (d) => f.at(u, gap.high, d),
        paint,
      );
  }
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * storey,
      top = y + storey - slabThickness;
    const { rooms, partitions } = levels[floor],
      { wood, kitchen, paint, trim } = flats[floor];
    const tiled: Partial<Record<RoomKind, number>> = {
      bath: roomFinish.mosaic,
      kitchen,
      vestibule: roomFinish.checker,
    };
    batch.cap([floor ? notched : outer], y, white, wood, datum);
    batch.cap([floor < floors - 1 ? notched : outer], top, ceiling, roomFinish.plaster, datum);
    for (const { kind, left, right, front, back } of rooms) {
      const tile = tiled[kind];
      if (tile)
        batch.cap(
          [outlineOf({ left, right, front, back }).map(point)],
          y + 0.004,
          white,
          tile,
          datum,
        );
    }
    envelope.forEach((a, i) => {
      const b = envelope[(i + 1) % envelope.length];
      const f = wall(a, b);
      const holes = openingsAlong(shell, a, b);
      const away = spotAt(f.at(0, 0, 1));
      const [nx, ny] = [away[0] - a[0], away[1] - a[1]];
      const outward = nx * (b[1] - a[1]) - ny * (b[0] - a[0]) > 0 ? 1 : -1;
      // The well needs an unbroken wall past each floor slab.
      fillAround(f.length, y - (floor ? slabThickness : 0), top, holes, (h) =>
        f.face(h.left, h.right, h.low, h.high, 0, paint, roomFinish.plaster),
      );
      const face: Face = (u, h, d) => f.at(u, h, -outward * d);
      // Miter the moldings by half the turn at each corner of the outline.
      const miter = (p: Spot, q: Spot, r: Spot) => {
        const bend = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
        return Math.tan(Math.atan2(Math.sin(bend), Math.cos(bend)) / 2);
      };
      const count = envelope.length;
      const here = holes
        .filter((h) => h.low > y - 0.01 && h.low < top)
        .sort((p, q) => p.left - q.left);
      runningTrim(face, [a, b], {
        length: f.length,
        doors: here.filter((h) => h.door),
        y,
        top,
        paint: trim,
        miters: [
          miter(envelope[(i + count - 1) % count], a, b),
          miter(a, b, envelope[(i + 2) % count]),
        ],
      });
      // Windows a hand apart share one head and one sill.
      const groups: (typeof here)[] = [];
      for (const h of here) {
        const last = groups.at(-1);
        if (last && !h.door && !last[0].door && h.left - last.at(-1)!.right < 0.3) last.push(h);
        else groups.push([h]);
      }
      for (const group of groups)
        trimOpening(batch, face, group, {
          length: f.length,
          top,
          heads,
          paint: trim,
          door: group[0].door,
        });
      for (const h of here) {
        // Line the reveal between the siding and the plaster.
        const out = shell.local(...h.a),
          across = Math.abs((out[0] - a[0]) * (b[1] - a[1]) - (out[1] - a[1]) * (b[0] - a[0]));
        const deep = across / f.length;
        const [near, far] = outward > 0 ? [0, deep] : [-deep, 0];
        const { color, surface } = trim;
        lineOpening(f, h, [near, far], trim);
        f.box(h.left, h.right, h.high, h.high + 0.03, near, far, color, surface);
        if (h.door) continue;
        f.box(h.left, h.right, h.low - 0.03, h.low - 0.001, near, far, color, surface);
        // Two sashes, the lower one a step into the room. They meet where the
        // outer ones do. See windowAt in buildings/decker.ts.
        const meet = h.low + 0.81;
        const inner: Face = (u, v, d) => face(u, v, d - deep + 0.035),
          outer: Face = (u, v, d) => face(u, v, d - deep);
        border(batch, inner, sash, [h.left, h.right, h.low, meet + 0.03], trim);
        border(batch, outer, sash, [h.left, h.right, meet - 0.03, h.high], trim);
        const middle = (h.left + h.right) / 2;
        for (const way of [-1, 1])
          sweep(
            batch,
            [
              [0, 0.026],
              [0.004, 0.024],
              [0.01, 0.01],
              [0.01, 0],
            ],
            (w, d) => outer(middle + way * w, meet, d),
            (w, d) => outer(middle + way * w, h.high, d),
            trim,
          );
      }
    });
    for (const { a, b, doors } of partitions) {
      const f = wall(a, b),
        half = partitionThickness / 2;
      const holes = doors.map(({ at, width }) => ({
        left: at - width / 2,
        right: at + width / 2,
        low: y,
        high: y + doorHead,
      }));
      fillAround(f.length, y, top, holes, ({ left, right, low, high }) =>
        // Run the ends into the outer wall, or a hairline gap shows at the corner.
        f.box(
          left || -0.02,
          right < f.length ? right : right + 0.02,
          low,
          high,
          -half,
          half,
          paint,
          roomFinish.plaster,
        ),
      );
      for (const { left, right, high } of holes) {
        const { color, surface } = trim;
        // Lap the edge of the casing on both sides, or plaster shows between them.
        const lap = half + 0.012;
        lineOpening(
          f,
          { left: left + 0.003, right: right - 0.003, low: y, high },
          [-lap, lap],
          trim,
        );
        f.box(left, right, high - 0.003, high, -lap, lap, color, surface);
      }
      for (const way of [-1, 1]) {
        const face: Face = (u, h, d) => f.at(u, h, way * (half + d));
        runningTrim(face, [a, b], { length: f.length, doors: holes, y, top, paint: trim });
        for (const hole of holes)
          trimOpening(batch, face, [hole], {
            length: f.length,
            top,
            heads,
            paint: trim,
            door: true,
          });
      }
    }
  }
}

function drawStair(
  batch: Batch,
  { shell, stair }: Plan,
  { runner, rail, stair: stairPaint, flats }: Style,
) {
  const { storey, floors } = shell;
  const { well, gap, turn, steps, tread, rise } = stair;
  const { wall, spotAt } = walls(batch, shell);
  const half = steps / 2,
    mid = (gap[0] + gap[1]) / 2;
  // Keep both sides of a flight in one frame that runs toward the back.
  const run = wall([0, well.front], [0, well.back]);
  const sign = spotAt(run.at(0, 0, 1))[0] > 0 ? 1 : -1;
  // Along the stair, up, and across from the entry side.
  const place = (u: number, y: number, s: number) => run.at(u, y, s * sign);
  function slab(
    l: number,
    r: number,
    low: number,
    high: number,
    s: number,
    S: number,
    { color, surface }: Paint,
  ) {
    const [p, q] = sign > 0 ? [s, S] : [-S, -s];
    run.box(l, r, low, high, p, q, color, surface);
  }
  const end = turn - well.front,
    length = well.back - well.front,
    plaster = { color: ceiling, surface: roomFinish.plaster },
    boards = { color: 0x9a6b43, surface: roomFinish.stain },
    carpet = { color: runner, surface: roomFinish.carpet },
    // Depth of the plaster below the lowest corner of each step.
    under = 0.09;
  // Pieces that climb with a flight, between its two ends.
  const climb = (
    profile: Profile,
    s: number,
    way: number,
    from: number,
    to: number,
    paint: Paint,
  ) =>
    sweep(
      batch,
      profile,
      (w, h) => place(0, from + h, s + way * w),
      (w, h) => place(end, to + h, s + way * w),
      paint,
    );
  // A rounded tread and its riser. The runner wraps over both.
  function stairStep(edge: number, way: number, y: number, s: number, S: number, depth: number) {
    const lay = (profile: Profile, p: number, q: number, paint: Paint) =>
      sweep(
        batch,
        profile,
        (w, h) => place(edge + way * w, y + h, p),
        (w, h) => place(edge + way * w, y + h, q),
        paint,
      );
    lay(step(rise, depth), s, S, boards);
    lay(step(rise, depth, 0.008), s + 0.17, S - 0.17, carpet);
  }
  for (let floor = 0; floor < floors - 1; floor++) {
    const base = floor * storey;
    for (let i = 0; i < half - 1; i++) {
      stairStep(i * tread, 1, base + (i + 1) * rise, well.left, gap[0], tread);
      stairStep((i + 1) * tread, -1, base + (steps - 1 - i) * rise, gap[1], well.right, tread);
    }
    const y = base + half * rise;
    slab(end + 0.01, length, y - 0.24, y - 0.004, well.left, well.right, plaster);
    stairStep(end, 1, y, well.left, gap[0], length - end);
    slab(end, length, y - 0.03, y, gap[0], well.right, boards);
    // The last riser meets the floor above.
    stairStep(0, -1, base + storey, gap[1], well.right, 0.06);
    // A beam carries the landing and takes the ends of both sloped ceilings.
    slab(end, end + 0.08, y - 2 * rise - under, y - rise, well.left, well.right, stairPaint);
    // Plaster closes the underside of each flight. A closed stringer hides the
    // step ends, and a skirt follows them along the wall.
    for (const [s, S, from, to, way] of [
      [well.left, gap[0], base - rise - under, y - 2 * rise - under, 1],
      [gap[1], well.right, base + storey - 2 * rise - under, y - rise - under, -1],
    ]) {
      batch.quad(
        place(0, from, s),
        place(end, to, s),
        place(end, to, S),
        place(0, from, S),
        ceiling,
        roomFinish.plaster,
      );
      const deep = 2 * rise + 0.13;
      climb(stringer(deep), way > 0 ? S : s, way, from, to, stairPaint);
      climb(skirt(deep), way > 0 ? s : S, way, from, to, stairPaint);
    }
    for (let i = 0; i < half; i++) {
      const u = Math.min(i * tread + 0.12, end - 0.03);
      const low = base + Math.min(i + 1, half) * rise,
        high = base + (steps - 1 - Math.min(i, half - 1)) * rise;
      for (const [y, height, s] of [
        [low, 0.98, mid - 0.03],
        [high, 0.8, mid + 0.03],
      ])
        lathe(batch, round, baluster(height), (a, b, h) => place(u + a, y + h, s + b), stairPaint);
    }
    climb(handrail, mid - 0.03, 1, base + rise + 0.87, y + 0.87, rail);
    climb(handrail, mid + 0.03, 1, base + storey - rise + 0.87, y + 0.87, rail);
  }
  // Newel posts receive the rails at every turn.
  const post = (u: number, low: number, high: number) =>
    lathe(batch, eased, newel(high - low), (a, b, h) => place(u + a, low + h, mid + b), stairPaint);
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * storey;
    post(0, y - (floor ? 2 * rise : 0), y + 1.22);
    if (floor < floors - 1) post(end, y + (half - 2) * rise, y + half * rise + 1.05);
  }
  // Close the space below the lowest return flight and guard the top landing.
  slab(-0.03, 0.03, 0, storey - 2 * rise, gap[0], well.right, {
    color: flats[0].paint,
    surface: roomFinish.plaster,
  });
  batch.quad(
    place(0, 0, gap[1]),
    place(end, 0, gap[1]),
    place(end, half * rise, gap[1]),
    place(0, storey - 2 * rise, gap[1]),
    flats[0].paint,
    roomFinish.plaster,
  );
  // A deep baseboard around the well covers the edge of every upper floor.
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * storey,
      board = deepBoard(slabThickness + 0.02);
    slab(-0.06, 0.02, y - 2 * rise - under, y - rise, gap[1], well.right, stairPaint);
    slab(-0.06, 0.02, y - slabThickness - 0.02, y - 0.002, well.left, gap[1], stairPaint);
    const corners: ((d: number) => Spot)[] = [
      (d) => [0, well.left + d],
      (d) => [length - d, well.left + d],
      (d) => [length - d, well.right - d],
      (d) => [0, well.right - d],
    ];
    const cut =
      (corner: (d: number) => Spot): Place =>
      (w, d) => {
        const [u, s] = corner(d);
        return place(u, y + w, s);
      };
    for (let i = 1; i < corners.length; i++)
      sweep(batch, board, cut(corners[i - 1]), cut(corners[i]), stairPaint);
  }
  const top = (floors - 1) * storey;
  for (let s = well.left + 0.08; s < gap[0]; s += 0.13)
    lathe(batch, round, baluster(0.88), (a, b, h) => place(a, top + h, s + b), stairPaint);
  sweep(
    batch,
    handrail,
    (w, h) => place(w, top + 0.87 + h, well.left),
    (w, h) => place(w, top + 0.87 + h, mid),
    rail,
  );
}

function drawLamps(batch: Batch, plan: Plan, { heads }: Style) {
  const { point, datum } = plan.shell;
  for (const { kind, spot, y, lit } of ceilingLamps(plan)) {
    const spin = (profile: Profile, paint: Paint, section = fine) =>
      lathe(
        batch,
        section,
        profile,
        (a, b, h) => {
          const [x, z] = point([spot[0] + a, spot[1] + b]);
          return [x, datum + y + h, -z];
        },
        paint,
      );
    // A shallow opal bowl on a brass ring, under a plaster rose in the front rooms.
    spin(brassRing, brass);
    spin(
      bowl,
      lit
        ? { color: 0xffd9a0, surface: finish.illuminated }
        : { color: 0xe9e4d8, surface: roomFinish.opal },
    );
    if (heads !== "plain" && (kind === "living" || kind === "dining"))
      spin(rose, { color: ceiling, surface: roomFinish.plaster }, finest);
  }
}
const brassRing: Profile = [
  [0.07, 0.17],
  [0.05, 0.176],
  [0.04, 0.172],
  [0.034, 0.16],
  [0.04, 0.15],
];
const bowl: Profile = [
  [0.04, 0.155],
  [0.015, 0.15],
  [-0.015, 0.13],
  [-0.038, 0.1],
  [-0.053, 0.06],
  [-0.06, 0.025],
  [-0.061, 0],
];
const rose: Profile = [
  [0.07, 0.34],
  [0.056, 0.335],
  [0.052, 0.32],
  [0.06, 0.305],
  [0.06, 0.27],
  [0.05, 0.255],
  [0.045, 0.235],
  [0.052, 0.215],
  [0.052, 0.17],
];
// The stringer is a board with a rounded cap. The skirt is one against the wall.
const stringer = (deep: number): Profile => [
  [-0.012, 0],
  [-0.012, deep - 0.03],
  [-0.022, deep - 0.024],
  [-0.024, deep - 0.01],
  [-0.016, deep],
  [0.016, deep],
  [0.024, deep - 0.01],
  [0.022, deep - 0.024],
  [0.012, deep - 0.03],
  [0.012, 0],
];
const skirt = (deep: number): Profile => [
  [0.018, 0],
  [0.018, deep - 0.03],
  [0.024, deep - 0.024],
  [0.024, deep - 0.012],
  [0.016, deep - 0.004],
  [0, deep],
];
