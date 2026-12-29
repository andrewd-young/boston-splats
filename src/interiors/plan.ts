import type { Point } from "../generation/geography.ts";

// Interior coordinates run across the front from the entry side and back from
// the front wall. Heights are measured from the main floor.
export type Spot = [across: number, back: number];
// A window or door in the outer wall. Its ends run left to right from outside.
export type Opening = { a: Point; b: Point; low: number; high: number; door: boolean };
export type Rect = { left: number; right: number; front: number; back: number };
// A deck can lose one outer corner, at the high or low end across the house.
export type Deck = Rect & { first: number; chamfer?: { high: boolean; size: number } };
export type Shell = {
  id: string;
  datum: number;
  storey: number;
  floors: number;
  // Assessed dwellings, when the survey knows them.
  households?: number;
  width: number;
  depth: number;
  // Outer face of both side walls from front to back, the entry side first.
  sides: [Spot[], Spot[]];
  // Outer face of the front bay, from the entry side.
  bay: Spot[];
  entry: number;
  porch?: Deck;
  rear?: Deck & { door: number };
  openings: Opening[];
  accent: number;
  point: (spot: Spot) => Point;
  local: (x: number, z: number) => Spot;
};
export type RoomKind =
  | "vestibule"
  | "stair"
  | "hall"
  | "living"
  | "dining"
  | "kitchen"
  | "bath"
  | "bedroom"
  | "den"
  | "storage";
// A side wall can step inside a room. The clear part is the largest rectangle
// that no step enters, still measured to the middle of each partition.
export type Room = Rect & { kind: RoomKind; clear: Rect };
export type Doorway = { at: number; width: number };
// Partitions follow one axis. Doorways are measured along it.
export type Partition = { a: Spot; b: Spot; doors: Doorway[] };
// A home can fill several levels. Its stair is open to the hall, except where
// other households share it.
export type Level = {
  rooms: Room[];
  partitions: Partition[];
  // The living room and kitchen of this home are on a level below.
  upper: boolean;
  open: boolean;
};
export type Stair = {
  // The whole well, open through every upper floor.
  well: Rect;
  // The two flights meet at a landing against the back of the well.
  gap: [number, number];
  // Front edge of the half landing.
  turn: number;
  steps: number;
  tread: number;
  rise: number;
};
export type Plan = {
  shell: Shell;
  envelope: Spot[];
  levels: Level[];
  stair: Stair;
  // Openings that a false wall covers, by their order in the shell.
  sealed: number[];
  // The renderer sets this while the rooms are not drawn. The outer doors block then.
  shut?: boolean;
};

export const shellThickness = 0.15,
  partitionThickness = 0.12,
  slabThickness = 0.24,
  // Top of the doorways between rooms.
  doorHead = 2.1,
  outerDoorHalf = 0.47;

// Results that depend only on the plan, kept while the plan is in use.
export function perPlan<T>(make: (plan: Plan) => T) {
  const known = new WeakMap<Plan, T>();
  return (plan: Plan) => {
    let result = known.get(plan);
    if (result === undefined) known.set(plan, (result = make(plan)));
    return result;
  };
}

// The entry, the stair and its well serve the whole house wherever the flats
// have their own doors. A home keeps the stair between its own floors.
export const isCommon = ({ open }: Level, { kind }: Room) =>
  !open && (kind === "stair" || kind === "vestibule");
export const commonRooms = ({ levels, stair: { well } }: Plan, floor: number): Rect[] =>
  levels[floor].open
    ? []
    : [
        ...levels[floor].rooms.filter((room) => isCommon(levels[floor], room)),
        // A lined well leaves a nook against the outer wall.
        { ...well, left: Math.min(0, well.left) },
      ];

export const within = (r: Rect, s: number, t: number) =>
  s >= r.left && s <= r.right && t >= r.front && t <= r.back;

export function onDeck(deck: Deck, s: number, t: number) {
  if (!within(deck, s, t)) return false;
  const { left, right, back, chamfer } = deck;
  return !chamfer || (chamfer.high ? right - s : s - left) + back - t >= chamfer.size;
}

// Whether daylight reaches a room directly. Its porch doors are solid.
export const hasWindow = ({ openings, local, storey }: Shell, r: Rect, floor: number) =>
  openings.some(({ a, b, low, door }) => {
    if (door || low < floor * storey || low > (floor + 1) * storey) return false;
    const [p, q] = [local(...a), local(...b)],
      s = (p[0] + q[0]) / 2,
      t = (p[1] + q[1]) / 2;
    return s > r.left - 0.3 && s < r.right + 0.3 && t > r.front - 0.3 && t < r.back + 0.3;
  });

// Move every edge of a clockwise outline toward the middle of the building.
export function inset(outline: Spot[], distance: number): Spot[] {
  const lines = outline.map(([s, t], i) => {
    const [S, T] = outline[(i + 1) % outline.length];
    const length = Math.hypot(S - s, T - t),
      x = (S - s) / length,
      y = (T - t) / length;
    return { s: s - y * distance, t: t + x * distance, x, y };
  });
  return lines.map((line, i) => {
    const prior = lines.at(i - 1)!;
    const cross = prior.x * line.y - prior.y * line.x;
    const along = ((line.s - prior.s) * line.y - (line.t - prior.t) * line.x) / cross;
    return [prior.s + prior.x * along, prior.t + prior.y * along];
  });
}

// The part of an outline inside a rectangle.
export function clip(outline: Spot[], { left, right, front, back }: Rect): Spot[] {
  let ring = outline;
  for (const [axis, limit, way] of [
    [0, left, 1],
    [0, right, -1],
    [1, front, 1],
    [1, back, -1],
  ])
    ring = ring.flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length],
        [d, e] = [(p[axis] - limit) * way, (q[axis] - limit) * way];
      const kept: Spot[] = d >= 0 ? [p] : [];
      if (d * e < 0) {
        const share = d / (d - e);
        kept.push([p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share]);
      }
      return kept;
    });
  return ring;
}

// Project the openings onto one inner wall. A bay facet keeps only its own.
export function openingsAlong({ openings, local }: Shell, a: Spot, b: Spot) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    x = (b[0] - a[0]) / length,
    y = (b[1] - a[1]) / length;
  return openings.flatMap((opening) => {
    const ends = [opening.a, opening.b].map((p) => {
      const [s, t] = local(...p);
      return {
        u: (s - a[0]) * x + (t - a[1]) * y,
        d: Math.abs((s - a[0]) * y - (t - a[1]) * x),
      };
    });
    const [p, q] = ends.sort((m, n) => m.u - n.u);
    if (Math.max(p.d, q.d) > 0.42 || Math.abs(p.d - q.d) > 0.12) return [];
    if (p.u < -0.2 || q.u > length + 0.2) return [];
    return [{ ...opening, left: Math.max(0, p.u), right: Math.min(length, q.u) }];
  });
}
