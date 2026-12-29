import {
  fillAround,
  finish,
  frame,
  type Batch,
  type Hole,
  type Vector,
} from "../render/geometry.ts";
import { brass, decoration, roomFinish, type Heads } from "./finishes.ts";
import { roomDoors } from "./doors.ts";
import { drawFittings } from "./drawFittings.ts";
import { heaters, radiator } from "./heating.ts";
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
  clip,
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
const tileDepth = 0.012;
const tileCap: Profile = [
  [0, tileDepth],
  [0.002, 0.018],
  [0.012, 0.022],
  [0.028, 0.02],
  [0.036, 0.012],
  [0.038, 0],
];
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
  drawHeat(batch, plan, style);
  drawFittings(batch, plan, style);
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
  const doors = roomDoors(plan);
  // The part of a wall that one face shares with a rectangle.
  function alongFace(rect: Rect, face: Face, [a, b]: [Spot, Spot], length: number, pad = 0) {
    const [s, t] = spotAt(face(length / 2, 0, 0.05));
    const lengthwise = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]),
      axis = lengthwise ? 1 : 0;
    const beside = lengthwise
      ? s > rect.left - pad && s < rect.right + pad
      : t > rect.front - pad && t < rect.back + pad;
    if (!beside || Math.abs(a[1 - axis] - b[1 - axis]) > 1e-6) return;
    const way = Math.sign(b[axis] - a[axis]);
    const [from, to] = (lengthwise ? [rect.front, rect.back] : [rect.left, rect.right])
      .map((v) => (v - a[axis]) * way)
      .sort((p, q) => p - q);
    if (to > 0 && from < length) return [{ left: Math.max(0, from), right: Math.min(length, to) }];
  }
  // The well touches the entry wall, so it notches the outline. A hole that
  // shares an edge with its outline does not triangulate.
  const outer = envelope.map(point),
    notched = envelope.flatMap(([s, t], i) => {
      const [S, T] = envelope[(i + 1) % envelope.length];
      const beside = Math.max(Math.abs(s - well.left), Math.abs(S - well.left)) < 0.005;
      const notch = beside && t > well.back && T < well.front;
      return [[s, t] as Spot, ...(notch ? outlineOf({ ...well, left: s }).reverse() : [])].map(
        point,
      );
    });
  // A lined well stands clear of the outline and cuts an ordinary hole.
  const holed =
    notched.length > outer.length ? [notched] : [outer, outlineOf(well).reverse().map(point)];
  // Baseboard and picture molding along one face, clear of doors and the stairwell.
  function runningTrim(
    face: Face,
    [a, b]: [Spot, Spot],
    {
      length,
      doors,
      baths,
      y,
      top,
      paint,
      miters = [0, 0],
    }: {
      length: number;
      doors: Hole[];
      baths: Rect[];
      y: number;
      top: number;
      paint: Paint;
      miters?: [number, number];
    },
  ) {
    // Tile replaces the baseboard along a bathroom.
    const wet = baths.flatMap((room) => alongFace(room, face, [a, b], length) ?? []);
    // The open well has no ceiling below the top floor and carries its own board.
    const shaft = top < (floors - 1) * storey;
    const holes = doors.map((h) => ({
      left: h.left - casingBeside(h.left) + 0.004,
      right: h.right + casingBeside(length - h.right) - 0.004,
      low: y - 1,
      high: y + 1,
    }));
    for (const { left, right } of alongFace(well, face, [a, b], length, 0.1) ?? [])
      holes.push({ left, right, low: y - 1, high: shaft ? top + 1 : y + 1 });
    for (const range of wet) holes.push({ ...range, low: y - 1, high: y + 1 });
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
  // Tile to elbow height with a rounded cap, clear of the casings and sills.
  const tileTop = 1.24;
  function tileWall(
    face: Face,
    ends: [Spot, Spot],
    length: number,
    openings: Hole[],
    baths: Rect[],
    y: number,
    { body, cap, surface }: Style["flats"][number]["tile"],
  ) {
    const holes = openings.map(({ left, right, low, high }) => ({
      left: left - casingBeside(left) + 0.004,
      right: right + casingBeside(length - right) - 0.004,
      low: low - 0.15,
      high: high + 0.2,
    }));
    for (const { left, right } of baths.flatMap(
      (room) => alongFace(room, face, ends, length) ?? [],
    ))
      fillAround(length, y, y + tileTop, holes, (piece) => {
        const from = Math.max(left, piece.left),
          to = Math.min(right, piece.right);
        if (to - from < 0.005) return;
        batch.sheet(
          [from, to].map((u) => [piece.low, piece.high].map((v) => face(u, v, tileDepth))),
          (row, column) => [row ? to : from, (column ? piece.high : piece.low) - y],
          body,
          surface,
        );
        if (piece.high > y + tileTop - 0.001)
          sweep(
            batch,
            tileCap,
            (w, d) => face(from, piece.high + w, d),
            (w, d) => face(to, piece.high + w, d),
            { color: cap, surface: roomFinish.opal },
          );
      });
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
      { wood, kitchen, paint, trim, tile } = flats[floor],
      baths = rooms.filter(({ kind }) => kind === "bath");
    const tiled: Partial<Record<RoomKind, number>> = {
      bath: roomFinish.mosaic,
      kitchen,
      vestibule: roomFinish.checker,
    };
    batch.cap(floor ? holed : [outer], y, white, wood, datum);
    batch.cap(floor < floors - 1 ? holed : [outer], top, ceiling, roomFinish.plaster, datum);
    for (const room of rooms) {
      const ground = tiled[room.kind];
      if (ground) batch.cap([clip(envelope, room).map(point)], y + 0.004, white, ground, datum);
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
        baths,
        y,
        top,
        paint: trim,
        miters: [
          miter(envelope[(i + count - 1) % count], a, b),
          miter(a, b, envelope[(i + 2) % count]),
        ],
      });
      tileWall(face, [a, b], f.length, here, baths, y, tile);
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
    for (const partition of partitions) {
      const { a, b, doors: gaps } = partition;
      const f = wall(a, b),
        half = partitionThickness / 2;
      const holes = gaps.map(({ at, width }) => ({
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
      // Stops behind each closed leaf.
      for (const door of doors) {
        if (door.floor !== floor || door.line !== partition) continue;
        const { at, width, into } = door,
          [s, t] = spotAt(f.at(at, 0, 1));
        const way = (s - door.middle[0]) * into[0] + (t - door.middle[1]) * into[1] > 0 ? 1 : -1;
        const { color, surface } = trim,
          high = y + doorHead,
          back = way * (half - 0.08),
          front = way * (half - 0.04);
        for (const side of [-1, 1]) {
          const edge = at + (side * width) / 2;
          const strip: Profile = [
            [0, back],
            [0.014, back],
            [0.014, front],
            [0, front],
          ];
          sweep(
            batch,
            strip,
            (w, d) => f.at(edge - side * w, y, d),
            (w, d) => f.at(edge - side * w, high, d),
            trim,
          );
        }
        const [near, far] = way > 0 ? [back, front] : [front, back];
        f.box(at - width / 2, at + width / 2, high - 0.014, high, near, far, color, surface);
      }
      for (const way of [-1, 1]) {
        const face: Face = (u, h, d) => f.at(u, h, way * (half + d));
        runningTrim(face, [a, b], { length: f.length, doors: holes, baths, y, top, paint: trim });
        tileWall(face, [a, b], f.length, holes, baths, y, tile);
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

// Steam radiators under the windows, or low covers after a renovation.
function drawHeat(batch: Batch, plan: Plan, { flats, iron }: Style) {
  const { shell } = plan;
  const { wall, spotAt } = walls(batch, shell);
  for (const { floor, a, b, cast } of heaters(plan)) {
    const f = wall(a, b),
      y = floor * shell.storey;
    // The room is on the side nearer the middle of the house.
    const [ahead, behind] = [0.2, -0.2].map((d) => {
      const [s, t] = spotAt(f.at(f.length / 2, 0, d));
      return Math.hypot(s - shell.width / 2, t - shell.depth / 2);
    });
    const way = ahead < behind ? 1 : -1;
    const face: Face = (u, v, d) => f.at(u, y + v, way * d);
    if (!cast) {
      const paint = flats[floor].trim;
      sweep(
        batch,
        cover,
        (w, d) => face(0, w, d),
        (w, d) => face(f.length, w, d),
        paint,
      );
      for (const u of [0, f.length])
        sweep(
          batch,
          coverEnd,
          (w, d) => face(u - 0.006, w, d),
          (w, d) => face(u + 0.006, w, d),
          paint,
        );
      continue;
    }
    const { near, far, pitch, height } = radiator,
      count = Math.floor(f.length / pitch),
      start = (f.length - count * pitch) / 2;
    for (let i = 0; i < count; i++) {
      const u = start + (i + 0.5) * pitch;
      for (const d of [near + 0.04, far - 0.04])
        lathe(batch, round, column, (p, q, h) => face(u + p, 0.1 + h, d + q), iron);
      for (const v of [0.1, height - 0.035])
        lathe(batch, round, header, (p, q, h) => face(u + p, v + q, near + h), iron);
      if (i && i < count - 1) continue;
      for (const d of [near + 0.04, far - 0.04])
        lathe(batch, round, foot, (p, q, h) => face(u + p, h, d + q), iron);
    }
    // The steam valve and its riser stand at one end.
    const u = start - 0.05,
      d = (near + far) / 2;
    lathe(batch, round, riser, (p, q, h) => face(u + p, h, d + q), iron);
    lathe(batch, round, valve, (p, q, h) => face(u + p, 0.1 + h, d + q), brass);
    lathe(batch, round, pipe, (p, q, h) => face(u + h, 0.1 + p, d + q), brass);
  }
}
const column: Profile = [
  [0, 0.019],
  [radiator.height - 0.135, 0.019],
];
const header: Profile = [
  [0, 0.006],
  [0.008, 0.02],
  [0.025, 0.027],
  [radiator.far - radiator.near - 0.025, 0.027],
  [radiator.far - radiator.near - 0.008, 0.02],
  [radiator.far - radiator.near, 0.006],
];
const foot: Profile = [
  [0, 0.022],
  [0.02, 0.016],
  [0.1, 0.02],
];
const riser: Profile = [
  [0, 0.03],
  [0.006, 0.03],
  [0.007, 0.014],
  [0.1, 0.014],
];
const valve: Profile = [
  [-0.025, 0.018],
  [0.03, 0.02],
  [0.036, 0.008],
  [0.055, 0.008],
  [0.058, 0.026],
  [0.075, 0.026],
  [0.08, 0],
];
const pipe: Profile = [
  [0, 0.014],
  [0.06, 0.014],
];
const coverEnd: Profile = [
  [0.02, 0],
  [0.02, 0.072],
  [0.2, 0.072],
  [0.2, 0],
];
const cover: Profile = [
  [0.03, 0.012],
  [0.03, 0.06],
  [0.04, 0.066],
  [0.15, 0.066],
  [0.172, 0.05],
  [0.19, 0.03],
  [0.196, 0.012],
];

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
