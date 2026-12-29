import { grade, inside, type Point } from "../generation/geography.ts";
import { fittings } from "./fittings.ts";
import { heaters, radiator } from "./heating.ts";
import {
  inset,
  deckEdge,
  lowerRoof,
  onDeck,
  openingsAlong,
  outerDoorHalf,
  partitionThickness,
  roofChimney,
  roofDoor,
  roofLanding,
  shellThickness,
  stairOver,
  type Plan,
  type Deck,
  type Spot,
  type Stair,
} from "./plan.ts";

const reach = 0.55;

// Pick the surface nearest the walker's feet. Walls and open wells return null.
// Elsewhere the ordinary ground and building tests still apply.
export function interiorSupport({ shell, levels, stairs }: Plan) {
  const { storey, datum, depth, width, raised, porch, rear, entry } = shell;
  const floors = levels.length;
  function flight(
    { well, gap, turn, steps, tread, rise }: Stair,
    s: number,
    t: number,
    base: number,
  ) {
    const half = steps / 2;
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
    !!deck && floor >= deck.first && floor < shell.floors && onDeck(deck, s, t);
  // Down from the rear deck to the yard, between the handrails.
  function yard(s: number, t: number) {
    if (!rear?.steps) return;
    const { left, right, count, rise, tread } = rear.steps,
      d = t - rear.back - deckEdge;
    if (s < left || s > right || d < -deckEdge || d > (count - 1) * tread) return;
    if (count > 2 && d > 0 && Math.min(s - left, right - s) < 0.07) return null;
    return d < 0 ? 0 : -rise * Math.min(count - 1, Math.floor(d / tread) + 1);
  }
  // The roof in front of a raised level, the landing outside its door and the
  // way through. Null keeps walkers off the edges, the rails and the chimney.
  function roof(s: number, t: number, feet: number) {
    if (raised === undefined || t > raised + shellThickness) return;
    const floor = shell.floors * storey,
      low = lowerRoof(shell);
    if (feet < low - reach || feet > floor + reach) return;
    if (t > raised - 0.05) return Math.abs(s - roofDoor) < outerDoorHalf ? floor : null;
    const { left, right, deep, tread } = roofLanding,
      out = raised - t;
    if (out < deep && s > left && s < right)
      return s < left + 0.25 || out > deep - 0.25 ? null : floor;
    // The backs of the rails.
    if (out < deep + 0.2 && s > left - 0.2 && s < right) return null;
    if (out > 0.3 && out < deep - 0.2 && s >= right && s < right + tread) return (low + floor) / 2;
    const pad = 0.25;
    const stack = s > roofChimney.left - pad && s < roofChimney.right + pad;
    const edge = Math.min(s - 0.2, width - 0.2 - s, t - 0.3, out - pad);
    return edge < 0 || (stack && out < roofChimney.deep + pad) ? null : low;
  }
  const outlines = levels.map(({ envelope }) => envelope as Point[]);
  return (x: number, z: number, previous?: number): number | null | undefined => {
    if (previous === undefined) return;
    const [s, t] = shell.local(x, z);
    const ground = grade(x, z),
      feet = previous + ground - datum;
    const surface = (y: number) => y + datum - ground;
    const outside = roof(s, t, feet);
    if (outside === null) return null;
    if (outside !== undefined) return surface(outside);
    const floor = Math.round(feet / storey);
    const indoors = inside(s, t, outlines[Math.max(0, Math.min(floors - 1, floor))]);
    const stair = indoors && stairOver({ stairs }, floor, s, t);
    if (stair) {
      for (let floor = 0; floor < stair.top; floor++) {
        const y = flight(stair, s, t, floor * storey);
        if (y !== undefined && Math.abs(y - feet) < reach) return surface(y);
      }
      return null;
    }
    const step = yard(s, t);
    if (step === null) return null;
    if (step !== undefined && Math.abs(step - feet) < reach) return surface(step);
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
  const { shell, levels, stairs } = plan;
  const { storey, datum } = shell,
    floors = levels.length;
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
  levels.forEach(({ partitions, envelope }, floor) => {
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
  for (const { well, gap, turn, rise, top: last } of stairs) {
    const top = last * storey,
      spine = (gap[0] + gap[1]) / 2,
      thick = (gap[1] - gap[0]) / 2;
    // The rail between the flights, the top guard and the panel below the return flight.
    add([spine, well.front], [spine, turn], thick, thick, 0, top + 0.9);
    add([well.left, well.front], [gap[1], well.front], 0.03, 0.03, top, top + 0.9);
    add([gap[0], well.front], [well.right, well.front], 0.03, 0.03, 0, storey - 2.5 * rise);
  }
  for (const { floor, a, b, kind } of heaters(plan))
    if (kind === "radiator")
      add(a, b, 0, radiator.far, floor * storey, floor * storey + radiator.height);
  for (const { floor, corner, along, out, width, depth, height } of fittings(plan)) {
    const end: Spot = [corner[0] + along[0] * width, corner[1] + along[1] * width];
    // Depth counts toward the left of the direction of travel.
    const [a, b] = out[1] * along[0] - out[0] * along[1] > 0 ? [corner, end] : [end, corner];
    add(a, b, 0, depth, floor * storey, floor * storey + height);
  }
  const outlines = levels.map(({ envelope }) => inset(envelope, -shellThickness) as Point[]);
  return (
    x: number,
    z: number,
    level: number,
    pad: number,
    correct?: { x: number; z: number },
  ): boolean => {
    const [s, t] = shell.local(x, z);
    const feet = level + grade(x, z) - datum,
      reach = pad + margin;
    const floor = Math.max(0, Math.min(floors - 1, Math.round(feet / storey)));
    if (!inside(s, t, outlines[floor])) return false;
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

export function interiorVolume({ shell, levels }: Plan) {
  const top = levels.length * shell.storey;
  return (x: number, z: number, level: number) => {
    const feet = level + grade(x, z) - shell.datum;
    if (feet < -0.3 || feet > top) return false;
    // Half a meter covers the drop from the raised level to the roof beside it.
    const floor = Math.max(0, Math.min(levels.length - 1, Math.floor((feet + 0.5) / shell.storey)));
    return inside(...shell.local(x, z), levels[floor].envelope as Point[]);
  };
}
