import { decoration } from "./finishes.ts";
import { heaters, radiator } from "./heating.ts";
import { roomDoors } from "./doors.ts";
import { inside, type Point } from "../generation/geography.ts";
import {
  hasWindow,
  partitionThickness,
  perPlan,
  type Level,
  type Plan,
  type Rect,
  type Room,
  type Spot,
} from "./plan.ts";

// Kitchen and bath fixtures. Each stands against a wall and is measured from its
// back corner, along that wall and out into the room.
export type Module = {
  kind: "cabinet" | "sink" | "range" | "dishwasher";
  width: number;
};
export type Fitting = {
  floor: number;
  corner: Spot;
  along: Spot;
  out: Spot;
  width: number;
  depth: number;
  height: number;
} & (
  | { kind: "counter"; modules: Module[] }
  // Tall tile surrounds a tub only on walls without a window.
  | { kind: "tub"; footed: boolean; length: number; surround: boolean }
  | { kind: "fridge" | "toilet" | "basin" }
);
type Side = { corner: Spot; along: Spot; out: Spot; length: number; outer: boolean };

export const counterDepth = 0.64,
  counterTop = 0.915;
const fridge = { width: 0.76, depth: 0.74, height: 1.7 },
  rangeWidth = 0.762,
  sinkWidth = 0.86,
  dishwasherWidth = 0.61;

// The plaster faces around a room. Rooms meet at the middle of a partition.
function faces({ left, right, front, back, clear }: Room, { partitions }: Level) {
  const half = partitionThickness / 2;
  const outside = (axis: 0 | 1, v: number) =>
    !partitions.some(({ a, b }) => a[axis] === b[axis] && Math.abs(a[axis] - v) < 0.001);
  const outer = {
    left: outside(0, left),
    right: outside(0, right),
    front: outside(1, front),
    back: outside(1, back),
  };
  const inner = {
    left: clear.left + (outer.left ? 0 : half),
    right: clear.right - (outer.right ? 0 : half),
    front: clear.front + (outer.front ? 0 : half),
    back: clear.back - (outer.back ? 0 : half),
  };
  const { left: l, right: r, front: f, back: b } = inner,
    [across, deep] = [r - l, b - f];
  const sides: Side[] = [
    { corner: [l, f], along: [0, 1], out: [1, 0], length: deep, outer: outer.left },
    { corner: [r, f], along: [0, 1], out: [-1, 0], length: deep, outer: outer.right },
    { corner: [l, f], along: [1, 0], out: [0, 1], length: across, outer: outer.front },
    { corner: [l, b], along: [1, 0], out: [0, -1], length: across, outer: outer.back },
  ];
  return { inner, sides };
}
// The floor covered by a piece that starts partway along a side.
export function footprint(
  { corner, along, out }: Pick<Side, "corner" | "along" | "out">,
  from: number,
  to: number,
  depth: number,
): Rect {
  const s = [corner[0] + along[0] * from, corner[0] + along[0] * to + out[0] * depth],
    t = [corner[1] + along[1] * from, corner[1] + along[1] * to + out[1] * depth];
  return {
    left: Math.min(...s),
    right: Math.max(...s),
    front: Math.min(...t),
    back: Math.max(...t),
  };
}
export const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right - 0.001 &&
  b.left < a.right - 0.001 &&
  a.front < b.back - 0.001 &&
  b.front < a.back - 0.001;
const around = (spots: Spot[], across: number, along = across): Rect => ({
  left: Math.min(...spots.map(([s]) => s)) - across,
  right: Math.max(...spots.map(([s]) => s)) + across,
  front: Math.min(...spots.map(([, t]) => t)) - along,
  back: Math.max(...spots.map(([, t]) => t)) + along,
});

// Floor that must stay free: approaches to doorways, open leaves, glass, heaters.
export const reserved = (plan: Plan, floor: number) => allReserved(plan)[floor];
const allReserved = perPlan((plan) => plan.levels.map((_, floor) => reserve(plan, floor)));
function reserve(plan: Plan, floor: number): Rect[] {
  const { shell, levels } = plan,
    base = floor * shell.storey;
  const zones: Rect[] = [];
  for (const { a, b, doors } of levels[floor].partitions)
    for (const { at, width } of doors) {
      const lengthwise = a[0] === b[0],
        [reach, aside] = [0.8, width / 2 + 0.13];
      const [s, t] = lengthwise ? [a[0], a[1] + at] : [a[0] + at, a[1]];
      zones.push({
        left: s - (lengthwise ? reach : aside),
        right: s + (lengthwise ? reach : aside),
        front: t - (lengthwise ? aside : reach),
        back: t + (lengthwise ? aside : reach),
      });
    }
  for (const { a, b, low, door } of shell.openings) {
    if (Math.abs(low - base) > 1) continue;
    const ends = [shell.local(...a), shell.local(...b)];
    // Porch doors swing in. Only a casing stands beside the glass.
    if (door) zones.push(around(ends, 1.05));
    else {
      const [[s, t], [S, T]] = ends,
        [beside, before] = [0.2, 0.4],
        lengthwise = Math.abs(T - t) > Math.abs(S - s);
      zones.push(lengthwise ? around(ends, before, beside) : around(ends, beside, before));
    }
  }
  for (const door of roomDoors(plan))
    if (door.floor === floor) zones.push(around([door.hinge, ...door.stand], 0.07));
  for (const { floor: f, a, b } of heaters(plan)) {
    if (f !== floor) continue;
    // One that ends at a partition takes no floor from the room behind it.
    const deep = radiator.far + 0.05,
      [across, along] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
    zones.push(around([a, b], across > 0.01 ? 0 : deep, along > 0.01 ? 0 : deep));
  }
  return zones;
}

function kitchen(plan: Plan, room: Room, floor: number, dishwasher: boolean): Fitting[] {
  const { sides } = faces(room, plan.levels[floor]);
  const taken = [...reserved(plan, floor)];
  // Part of an outer wall can stand back from the clear floor.
  const outline = plan.levels[floor].envelope as Point[];
  const backed = ({ corner, along, out, outer }: Side, u: number) =>
    !outer ||
    !inside(
      corner[0] + along[0] * u - out[0] * 0.03,
      corner[1] + along[1] * u - out[1] * 0.03,
      outline,
    );
  // Stretches of wall with clear floor for a counter.
  function runs(depth: number) {
    const step = 0.02;
    return sides.flatMap((side) => {
      const found: { side: Side; from: number; to: number }[] = [];
      let start: number | undefined;
      for (let i = 0; i <= Math.floor(side.length / step); i++) {
        const u = i * step,
          strip = footprint(side, u, u + step, depth);
        const free =
          u + step <= side.length + 1e-6 &&
          !taken.some((zone) => overlaps(zone, strip)) &&
          backed(side, u + step / 2);
        if (free) start ??= u;
        else if (start !== undefined) {
          found.push({ side, from: start, to: u });
          start = undefined;
        }
      }
      return found;
    });
  }
  type Run = ReturnType<typeof runs>[number];
  const center = ({ side: { corner, along, out }, from, to }: Run): Spot => [
    corner[0] + (along[0] * (from + to)) / 2 + out[0] * 0.3,
    corner[1] + (along[1] * (from + to)) / 2 + out[1] * 0.3,
  ];
  const span = ({ from, to }: Run) => to - from;
  function best(depth: number, least: number, score: (run: Run) => number) {
    return runs(depth)
      .filter((run) => span(run) >= least)
      .sort((p, q) => score(q) - score(p))[0] as Run | undefined;
  }
  // Keep the end that meets a corner of the room.
  function trim(run: Run, most: number): Run {
    if (span(run) <= most) return run;
    if (run.from > 0.05 && run.side.length - run.to < 0.05) return { ...run, from: run.to - most };
    return { ...run, to: run.from + most };
  }
  function place({ side, from, to }: Run, depth: number, height: number) {
    taken.push(footprint(side, from, to, depth));
    const { corner, along, out } = side;
    return {
      floor,
      corner: [corner[0] + along[0] * from, corner[1] + along[1] * from] as Spot,
      along,
      out,
      width: to - from,
      depth,
      height,
    };
  }
  const cabinet = (width: number): Module => ({ kind: "cabinet", width });
  // Cabinets fill what is left on both sides, or on one if that is narrow.
  function flank(core: Module[], width: number) {
    const rest = width - core.reduce((sum, m) => sum + m.width, 0);
    if (rest < 0.02) return core;
    if (rest < 0.6) return [cabinet(rest), ...core];
    return [cabinet(rest / 2), ...core, cabinet(rest / 2)];
  }
  const list: Fitting[] = [];
  const sink: Module = { kind: "sink", width: sinkWidth },
    range: Module = { kind: "range", width: rangeWidth };
  const washer: Module = { kind: "dishwasher", width: dishwasherWidth };

  const wet = best(
    counterDepth,
    sinkWidth,
    (run) => Math.min(span(run), 2.4) + (run.side.outer ? 0.25 : 0),
  );
  if (!wet) return list;
  let run = trim(wet, 2.6);
  const near = center(run),
    away = (other: Run) => {
      const [s, t] = center(other);
      return Math.hypot(s - near[0], t - near[1]);
    };
  taken.push(footprint(run.side, run.from, run.to, counterDepth));
  let hot = best(counterDepth, rangeWidth, (r) => Math.min(span(r), 1.9) - 0.25 * away(r));
  // A small kitchen keeps the range beside the sink.
  const together = !hot && span(run) >= sinkWidth + rangeWidth;
  const core = [sink];
  if (together) core.push(range);
  else if (dishwasher && span(run) >= sinkWidth + dishwasherWidth) core.push(washer);
  taken.pop();
  list.push({
    ...place(run, counterDepth, counterTop),
    kind: "counter",
    modules: flank(core, span(run)),
  });
  if (hot) {
    hot = trim(hot, 2);
    // Leave the last free wall for the refrigerator.
    const cold = () => best(fridge.depth, fridge.width, () => 0);
    taken.push(footprint(hot.side, hot.from, hot.to, counterDepth));
    if (!cold() && span(hot) >= rangeWidth + fridge.width)
      hot = { ...hot, to: hot.to - fridge.width };
    taken.pop();
    run = hot;
    list.push({
      ...place(run, counterDepth, counterTop),
      kind: "counter",
      modules: flank([range], span(run)),
    });
  }
  const cold = best(fridge.depth, fridge.width, (r) => -away(r) - 0.3 * span(r));
  if (cold)
    list.push({ ...place(trim(cold, fridge.width), fridge.depth, fridge.height), kind: "fridge" });
  return list;
}

// The tub fills the wall across from the door, or the far end of a long narrow
// room whose door is near the other end. The toilet and basin share the wall
// that the open door leaves free.
function bath(plan: Plan, room: Room, floor: number, footed: boolean): Fitting[] {
  const { shell } = plan,
    { inner, sides } = faces(room, plan.levels[floor]);
  const inside = (spot: Spot) =>
    spot[0] > room.left && spot[0] < room.right && spot[1] > room.front && spot[1] < room.back;
  const door = roomDoors(plan).find((d) => d.floor === floor && inside(d.stand[1]));
  if (!door) return [];
  const { into, stand } = door;
  const across = sides.find(({ out }) => out[0] === -into[0] && out[1] === -into[1])!;
  const middle = (inner.front + inner.back) / 2,
    center = (inner.left + inner.right) / 2;
  // The side wall away from the leaf.
  const open = sides.find(({ out }) => {
    if (out[0] * into[0] + out[1] * into[1]) return false;
    return (stand[1][0] - center) * out[0] + (stand[1][1] - middle) * out[1] > 0;
  })!;
  const aside = into[0] ? door.middle[1] - middle : door.middle[0] - center;
  const lengthwise = Math.abs(aside) > 0.35 && across.length > 2.15;
  const end = sides.find(({ out }) => (into[0] ? out[1] : out[0]) === Math.sign(aside))!;
  const [far, beside] = lengthwise ? [end, across] : [across, open];
  const reach = beside.length;
  // Measure both walls from the corner that they share.
  const corner: Spot = [
    far.out[0] ? far.corner[0] : beside.corner[0],
    far.out[1] ? far.corner[1] : beside.corner[1],
  ];
  const toDoor = far.out,
    tubDepth = room.half ? 0 : 0.76;
  const common = { floor, corner };
  const at = (u: number): Spot => [corner[0] + toDoor[0] * u, corner[1] + toDoor[1] * u];
  const list: Fitting[] = [];
  if (!room.half)
    list.push({
      ...common,
      kind: "tub",
      along: beside.out,
      out: toDoor,
      width: far.length,
      length: Math.min(1.53, far.length - (footed ? 0.1 : 0)),
      depth: tubDepth,
      height: 0.52,
      footed,
      surround: !footed && !hasWindow(shell, room, floor),
    });
  const free = reach - tubDepth;
  if (free > 0.75)
    list.push({
      ...common,
      kind: "toilet",
      corner: at(tubDepth + 0.14),
      along: toDoor,
      out: beside.out,
      width: 0.44,
      depth: 0.7,
      height: 0.76,
    });
  if (free > 1.25)
    list.push({
      ...common,
      kind: "basin",
      corner: at(Math.min(tubDepth + 0.72, reach - 0.62)),
      along: toDoor,
      out: beside.out,
      width: 0.56,
      depth: 0.44,
      height: 0.84,
    });
  return list;
}

export const fittings = perPlan((plan): Fitting[] => {
  const { flats } = decoration(plan.shell);
  return plan.levels.flatMap(({ rooms }, floor) =>
    rooms.flatMap((room) => {
      if (room.kind === "kitchen") return kitchen(plan, room, floor, flats[floor].fit.dishwasher);
      if (room.kind === "bath") return bath(plan, room, floor, flats[floor].footed);
      return [];
    }),
  );
});
