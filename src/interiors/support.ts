import { grade, inside, type Point } from "../generation/geography.ts";
import { fittings } from "./fittings.ts";
import { heaters, radiator } from "./heating.ts";
import {
  inset,
  onDeck,
  openingsAlong,
  outerDoorHalf,
  partitionThickness,
  shellThickness,
  within,
  type Plan,
  type Deck,
  type Spot,
} from "./plan.ts";

const reach = 0.55;

// Pick the surface nearest the walker's feet. Walls and open wells return null.
// Elsewhere the ordinary ground and building tests still apply.
export function interiorSupport({ shell, envelope, levels, stair }: Plan) {
  const { storey, floors, datum, depth, porch, rear, entry } = shell;
  const { well, gap, turn, steps, tread, rise } = stair;
  const half = steps / 2;
  function flight(s: number, t: number, base: number) {
    if (t >= turn) return base + half * rise;
    const step = Math.floor((t - well.front) / tread);
    if (s <= gap[0]) return base + (step + 1) * rise;
    if (s >= gap[1]) return base + (steps - 1 - step) * rise;
  }
  function wall(floor: number, s: number, t: number) {
    const half = partitionThickness / 2;
    return levels[floor].partitions.some(({ a, b, doors }) => {
      const side = a[0] === b[0];
      const u = side ? t - a[1] : s - a[0],
        d = side ? s - a[0] : t - a[1];
      const length = side ? b[1] - a[1] : b[0] - a[0];
      return (
        Math.abs(d) <= half &&
        u >= -half &&
        u <= length + half &&
        !doors.some((door) => Math.abs(u - door.at) < door.width / 2)
      );
    });
  }
  const standsOn = (deck: Deck | undefined, floor: number, s: number, t: number) =>
    !!deck && floor >= deck.first && onDeck(deck, s, t);
  const outline = envelope as Point[];
  return (x: number, z: number, previous?: number): number | null | undefined => {
    if (previous === undefined) return;
    const [s, t] = shell.local(x, z);
    const ground = grade(x, z),
      feet = previous + ground - datum;
    const surface = (y: number) => y + datum - ground;
    const indoors = inside(s, t, outline);
    if (indoors && within(well, s, t)) {
      for (let floor = 0; floor < floors - 1; floor++) {
        const y = flight(s, t, floor * storey);
        if (y !== undefined && Math.abs(y - feet) < reach) return surface(y);
      }
      return null;
    }
    const floor = Math.round(feet / storey);
    if (floor < 0 || floor >= floors || Math.abs(floor * storey - feet) >= reach) return;
    if (indoors) return wall(floor, s, t) ? null : surface(floor * storey);
    // Thresholds join the rooms to the porches through the outer wall.
    const front =
      t <= shellThickness &&
      t >= -0.05 &&
      Math.abs(s - entry) < outerDoorHalf &&
      (!floor || !!porch);
    const behind =
      !!rear &&
      floor >= rear.first &&
      Math.abs(s - rear.door) < outerDoorHalf &&
      t >= depth - shellThickness &&
      t <= depth + 0.05;
    if (front || behind || standsOn(porch, floor, s, t) || standsOn(rear, floor, s, t))
      return surface(floor * storey);
  };
}

type Wall = {
  s: number;
  t: number;
  // Unit direction along the wall, then its length and the depth on each side.
  x: number;
  y: number;
  length: number;
  near: number;
  far: number;
  low: number;
  high: number;
};
const bodyHeight = 1.7;
// A rotated house needs clearance in every direction, including the camera's
// near corners, so the walker keeps slightly more room here than outdoors.
const margin = 0.06;

export function interiorContact(plan: Plan) {
  const { shell, envelope, levels, stair } = plan;
  const { storey, floors, datum } = shell;
  const { well, gap, turn, rise } = stair;
  const walls: Wall[] = [],
    leaves: Wall[] = [];
  function add(
    a: Spot,
    b: Spot,
    near: number,
    far: number,
    low: number,
    high: number,
    list = walls,
  ) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 0.001) return;
    const x = (b[0] - a[0]) / length,
      y = (b[1] - a[1]) / length;
    list.push({ s: a[0], t: a[1], x, y, length, near, far, low, high });
  }
  // Leave the doorways open and keep the pieces between them.
  function pieces(
    a: Spot,
    b: Spot,
    doors: { left: number; right: number }[],
    near: number,
    far: number,
    floor: number,
  ) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const at = (u: number): Spot => [
      a[0] + ((b[0] - a[0]) * u) / length,
      a[1] + ((b[1] - a[1]) * u) / length,
    ];
    let start = 0;
    for (const { left, right } of [...doors, { left: length, right: length }].sort(
      (p, q) => p.left - q.left,
    )) {
      if (left > start)
        add(at(start), at(left), near, far, floor * storey, (floor + 1) * storey - 0.3);
      start = Math.max(start, right);
    }
  }
  const half = partitionThickness / 2;
  levels.forEach(({ partitions }, floor) => {
    for (const { a, b, doors } of partitions)
      pieces(
        a,
        b,
        doors.map(({ at, width }) => ({ left: at - width / 2, right: at + width / 2 })),
        half,
        half,
        floor,
      );
    envelope.forEach((a, i) => {
      const b = envelope[(i + 1) % envelope.length];
      const doors = openingsAlong(shell, a, b).filter(
        (o) => o.door && Math.abs(o.low - floor * storey) < 0.4,
      );
      pieces(a, b, doors, shellThickness, 0, floor);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const { left, right, low, high } of doors) {
        const [from, to] = [left, right].map((u): Spot => [
          a[0] + ((b[0] - a[0]) * u) / length,
          a[1] + ((b[1] - a[1]) * u) / length,
        ]);
        add(from, to, shellThickness, 0, low, high, leaves);
      }
    });
  });
  const top = (floors - 1) * storey,
    spine = (gap[0] + gap[1]) / 2,
    thick = (gap[1] - gap[0]) / 2;
  // The rail between the flights, the top guard and the panel below the return flight.
  add([spine, well.front], [spine, turn], thick, thick, 0, top + 0.9);
  add([well.left, well.front], [gap[1], well.front], 0.03, 0.03, top, top + 0.9);
  add([gap[0], well.front], [well.right, well.front], 0.03, 0.03, 0, storey - 2.5 * rise);
  for (const { floor, a, b, cast } of heaters(plan))
    if (cast) add(a, b, 0, radiator.far, floor * storey, floor * storey + radiator.height);
  for (const { floor, corner, along, out, width, depth, height } of fittings(plan)) {
    const end: Spot = [corner[0] + along[0] * width, corner[1] + along[1] * width];
    // Depth counts toward the left of the direction of travel.
    const [a, b] = out[1] * along[0] - out[0] * along[1] > 0 ? [corner, end] : [end, corner];
    add(a, b, 0, depth, floor * storey, floor * storey + height);
  }
  const outline = inset(envelope, -shellThickness) as Point[];
  return (
    x: number,
    z: number,
    level: number,
    pad: number,
    correct?: { x: number; z: number },
  ): boolean => {
    const [s, t] = shell.local(x, z);
    if (!inside(s, t, outline)) return false;
    const feet = level + grade(x, z) - datum,
      reach = pad + margin;
    for (const w of plan.shut ? [...walls, ...leaves] : walls) {
      if (feet >= w.high || feet + bodyHeight <= w.low) continue;
      const u = (s - w.s) * w.x + (t - w.t) * w.y,
        v = (t - w.t) * w.x - (s - w.s) * w.y;
      const a = u - Math.max(0, Math.min(w.length, u)),
        d = v - Math.max(-w.near, Math.min(w.far, v));
      const distance = Math.hypot(a, d);
      if (distance >= reach) continue;
      if (correct && distance > 0) {
        const push = (reach + 0.0001) / distance - 1;
        [correct.x, correct.z] = shell.point([
          s + (a * w.x - d * w.y) * push,
          t + (a * w.y + d * w.x) * push,
        ]);
      }
      return true;
    }
    return false;
  };
}

export function interiorVolume({ shell, envelope }: Plan) {
  const top = shell.floors * shell.storey;
  return (x: number, z: number, level: number) => {
    const feet = level + grade(x, z) - shell.datum;
    if (feet < -0.3 || feet > top) return false;
    return inside(...shell.local(x, z), envelope as Point[]);
  };
}
