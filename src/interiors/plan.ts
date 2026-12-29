import type { Point } from "../generation/geography.ts";
import type { Assessed } from "./homes.ts";

// Interior coordinates run across the front from the entry side and back from
// the front wall. Heights are measured from the main floor.
export type Spot = [across: number, back: number];
// A window or door in the outer wall. Its ends run left to right from outside.
export type Opening = { a: Point; b: Point; low: number; high: number; door?: DoorLook };
// An outer door has a tall pane, a row of small lights near the top, nine panes, or
// none. The variant picks the painted room behind its glass from far away. A door
// without a color takes the accent of the house.
export type DoorLook = {
  glass: "half" | "lights" | "grid" | "none";
  variant: number;
  color?: number;
};
export type Rect = { left: number; right: number; front: number; back: number };
// A deck can lose one outer corner, at the high or low end across the house.
export type Deck = Rect & { first: number; chamfer?: { high: boolean; size: number } };
// Steps from the back of a deck to the ground.
export type DeckSteps = { count: number; rise: number; tread: number };
// The rail stands this far inside the edge.
export const deckEdge = 0.18;
export type Shell = {
  id: string;
  datum: number;
  storey: number;
  floors: number;
  // Outer face of the front wall of a level that covers only the back of the house.
  raised?: number;
  // Homes and rooms on record, when a parcel matches the house.
  assessed?: Assessed;
  width: number;
  depth: number;
  // Outer face of both side walls from front to back, the entry side first.
  sides: [Spot[], Spot[]];
  // Outer face of the front bay, from the entry side.
  bay: Spot[];
  entry: number;
  porch?: Deck;
  rear?: Deck & { door: number; steps?: DeckSteps & { left: number; right: number } };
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
// A half bath has no tub.
export type Room = Rect & { kind: RoomKind; clear: Rect; half?: boolean };
export type Doorway = { at: number; width: number };
// Partitions follow one axis. Doorways are measured along it.
export type Partition = { a: Spot; b: Spot; doors: Doorway[] };
// A home can fill several levels. Its stair is open to the hall, except where
// other households share it.
export type Level = {
  // Inner face of the outer walls on this floor.
  envelope: Spot[];
  rooms: Room[];
  partitions: Partition[];
  // The living room and kitchen of this home are on a level below.
  upper: boolean;
  open: boolean;
};
// One stair from the main floor up. A house can have a second one at the back.
export type Stair = {
  // The highest level it reaches.
  top: number;
  // Levels where the shared part ends at the door of a home that continues above.
  // A wall along the middle of the well keeps the next flight inside that home.
  own: number[];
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
  // The front stair first.
  stairs: Stair[];
  // Openings that a false wall covers, by their order in the shell.
  sealed: number[];
  // The rear wing has no rooms. The shell is the main block in front of it. See mainBlock.
  wingShut?: boolean;
  // The renderer sets this while the rooms are not drawn. The outer doors block then.
  shut?: boolean;
};

export const shellThickness = 0.15,
  partitionThickness = 0.12,
  slabThickness = 0.24,
  // The roof beside a raised level lies this much lower than its floor, so rain
  // stays out. The ceilings on both sides of it drop with it.
  roofDrop = 0.45,
  // Thickness of a flat roof above the eave.
  roofBuild = 0.16,
  // Top of the doorways between rooms.
  doorHead = 2.1,
  outerDoorHalf = 0.47;

// Every floor with rooms, counting a raised level.
export const levelsIn = ({ floors, raised }: Pick<Shell, "floors" | "raised">) =>
  floors + (raised === undefined ? 0 : 1);
// Depth of the ceiling and structure below the next floor or the roof.
export const slabOver = ({ floors, raised }: Pick<Shell, "floors" | "raised">, floor: number) =>
  slabThickness + (raised !== undefined && floor >= floors - 1 ? roofDrop : 0);
// The door from a raised level to the roof in front of it stands beside the stair.
export const roofDoor = 1.4,
  // Its landing stands on the roof, with steps on the side away from the corner.
  roofLanding = { left: 0.5, right: 2.35, deep: 1.5, tread: 0.28 },
  // A chimney climbs the outside of the same wall.
  roofChimney = { left: 4.17, right: 4.83, deep: 0.5 };
// The walking surface of the roof in front of a raised level.
export const lowerRoof = ({ floors, storey }: Pick<Shell, "floors" | "storey">) =>
  floors * storey - roofDrop + roofBuild;

// Rooms people live in. Radiators heat them and city records count them.
export const livedIn: ReadonlySet<RoomKind> = new Set<RoomKind>([
  "living",
  "dining",
  "kitchen",
  "bedroom",
  "den",
]);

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
export const stairsAt = ({ stairs }: Pick<Plan, "stairs">, floor: number) =>
  stairs.filter(({ top }) => floor <= top);
// The stair whose well holds this point.
export const stairOver = ({ stairs }: Pick<Plan, "stairs">, floor: number, s: number, t: number) =>
  stairs.find(({ top, well }) => floor <= top && within(well, s, t));
export const commonWells = (plan: Plan, floor: number): Rect[] =>
  plan.levels[floor].open
    ? []
    : stairsAt(plan, floor).map(({ well, gap, own }) => ({
        ...well,
        // A lined well leaves a nook against the outer wall.
        left: own.includes(floor) ? gap[0] : Math.min(0, well.left),
      }));
export const commonRooms = (plan: Plan, floor: number): Rect[] => [
  ...plan.levels[floor].rooms.filter((room) => isCommon(plan.levels[floor], room)),
  ...commonWells(plan, floor),
];

export const within = (r: Rect, s: number, t: number) =>
  s >= r.left && s <= r.right && t >= r.front && t <= r.back;

export function onDeck(deck: Deck, s: number, t: number) {
  if (!within(deck, s, t)) return false;
  const { left, right, back, chamfer } = deck;
  return !chamfer || (chamfer.high ? right - s : s - left) + back - t >= chamfer.size;
}

// Whether daylight reaches a room directly. The small panes in outer doors do not count.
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

// The part of an outline where a linear measure is not negative.
export const cut = (ring: Spot[], measure: (p: Spot) => number): Spot[] =>
  ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length],
      [d, e] = [measure(p), measure(q)];
    const kept: Spot[] = d >= 0 ? [p] : [];
    if (d * e < 0) {
      const share = d / (d - e);
      kept.push([p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share]);
    }
    return kept;
  });

// The part of an outline inside a rectangle.
export function clip(outline: Spot[], { left, right, front, back }: Rect): Spot[] {
  let ring = outline;
  for (const [axis, limit, way] of [
    [0, left, 1],
    [0, right, -1],
    [1, front, 1],
    [1, back, -1],
  ])
    ring = cut(ring, (p) => (p[axis] - limit) * way);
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

// The part of a house in front of a narrow wing at the back. Its last wall runs
// along the step to the wing. The deck behind the wing keeps its door shut.
export function mainBlock(shell: Shell): Shell | undefined {
  const depth = Math.max(
    ...shell.sides.flatMap((side, i) =>
      side.flatMap(([s, t], k) => {
        const inward = k ? (s - side[k - 1][0]) * (i ? -1 : 1) : 0;
        return inward > 1.2 && t - side[k - 1][1] < 0.02 ? [t] : [];
      }),
    ),
  );
  if (depth < 7 || shell.depth - depth < 0.2 || shell.raised !== undefined) return;
  const sides = shell.sides.map((side) => {
    // Both walls end level with the step. Its corners can differ by a rounding error.
    const k = side.findIndex(([, t]) => t > depth - 0.02),
      [[s, t], [S, T]] = [side[k - 1], side[k]];
    const end: Spot = [s + ((S - s) * (depth - t)) / (T - t), depth];
    return [...side.slice(0, k), end];
  });
  return { ...shell, depth, sides: [sides[0], sides[1]], rear: undefined };
}
