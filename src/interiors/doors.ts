import { random } from "../generation/geography.ts";
import { frame, type Batch, type Hole } from "../render/geometry.ts";
import { brass } from "./finishes.ts";
import {
  border,
  fine,
  knob,
  lathe,
  panelMold,
  sweep,
  type Face,
  type Paint,
  type Profile,
} from "./molding.ts";
import {
  commonWells,
  doorHead,
  isCommon,
  partitionThickness,
  perPlan,
  within,
  type Partition,
  type Room,
  type RoomKind,
  type Spot,
} from "./plan.ts";

export type Door = {
  floor: number;
  line: Partition;
  at: number;
  width: number;
  // Middle of the doorway, the hinge, and unit directions from the hinge across
  // the doorway and into the room that takes the leaf.
  middle: Spot;
  hinge: Spot;
  across: Spot;
  into: Spot;
  // The widest angle, and the share of it where the leaf stands on arrival.
  swing: number;
  rest: number;
  // On the shared stair or entry, and the way from there into a flat.
  common: boolean;
  entry: boolean;
  // Points along the leaf when it is open.
  stand: Spot[];
};

// These rooms flow together through cased openings, without doors.
const shared = new Set<RoomKind>(["hall", "living", "dining", "kitchen"]);

// Leaves stand flat against a wall when open, so nobody has to walk around one.
export const roomDoors = perPlan((plan): Door[] => {
  const { shell, levels } = plan;
  return levels.flatMap((level, floor) => {
    const { partitions, open } = level;
    // A door can open straight onto the shared stairs.
    const wells = commonWells(plan, floor).map((well): Room => ({
      ...well,
      kind: "stair",
      clear: well,
    }));
    const rooms = [...level.rooms, ...wells];
    // The stair belongs to the hall in a house with one household.
    const flows = ({ kind }: Room) => shared.has(kind) || (open && kind === "stair");
    // Where the leaves already hung on this floor stand when open.
    const taken: Spot[] = [];
    const doorways = partitions.flatMap(({ a, b, doors }) =>
      doors.map(({ at }): Spot => (a[0] === b[0] ? [a[0], a[1] + at] : [a[0] + at, a[1]])),
    );
    return partitions.flatMap((line, index) => {
      const { a, b } = line,
        lengthwise = a[0] === b[0];
      const spot = (u: number, d: number): Spot =>
        lengthwise ? [a[0] + d, a[1] + u] : [a[0] + u, a[1] + d];
      return line.doors.flatMap(({ at, width }, which): Door[] => {
        const [near, far] = [-0.3, 0.3].map((d) =>
          rooms.find((room) => within(room, ...spot(at, d))),
        );
        if (!near || !far || (flows(near) && flows(far))) return [];
        const next = random(`door:${shell.id}:${floor}:${index}:${which}`);
        const [nearShared, farShared] = [near, far].map((room) => isCommon(level, room));
        // Such a door swings out over the steps, against the wall of the well. Inside,
        // its leaf would cover the foot of the stair beside it.
        const way = wells.includes(far) || (!wells.includes(near) && opensInto(near, far)) ? 1 : -1,
          room = way > 0 ? far : near;
        const ends = lengthwise ? [room.front, room.back] : [room.left, room.right],
          start = lengthwise ? a[1] : a[0];
        const others = line.doors.filter((other) => other.at !== at);
        const [best] = [-1, 1]
          .map((side) => {
            const edge = at + (side * width) / 2,
              beside = Math.abs(ends[side < 0 ? 0 : 1] - start - edge);
            const edgeSpot = spot(edge, (way * partitionThickness) / 2);
            // Points along the open leaf, to keep it clear of the others.
            const stand = (swing: number) =>
              [0.5, 0.75, 1].map((share): Spot => {
                const u = -side * Math.cos(swing) * width * share,
                  d = way * Math.sin(swing) * width * share;
                return lengthwise
                  ? [edgeSpot[0] + d, edgeSpot[1] + u]
                  : [edgeSpot[0] + u, edgeSpot[1] + d];
              });
            const option = (swing: number, cost: number) => {
              const leaf = stand(swing);
              const crowded = leaf.some(
                ([s, t]) =>
                  taken.some(([S, T]) => Math.hypot(s - S, t - T) < 0.3) ||
                  doorways.some(([S, T]) => Math.hypot(s - S, t - T) < 0.45),
              );
              return { side, swing, leaf, cost: cost + (crowded ? 0.7 : 0) };
            };
            const blocked = others.some(
              (other) => Math.abs(other.at - (edge + (side * width) / 2)) < width + 0.1,
            );
            // Against the side wall, else folded back beside the doorway.
            if (beside < 0.5) return option(Math.PI / 2, beside);
            if (beside > width + 0.1 && !blocked) return option(2.97, 0.4);
            return option(1.75, 1);
          })
          .sort((p, q) => p.cost - q.cost);
        taken.push(...best.leaf);
        return [
          {
            floor,
            line,
            at,
            width,
            middle: spot(at, 0),
            hinge: spot(at + (best.side * width) / 2, (way * partitionThickness) / 2),
            across: lengthwise ? [0, -best.side] : [-best.side, 0],
            into: lengthwise ? [way, 0] : [0, way],
            swing: best.swing,
            stand: best.leaf,
            rest: standing([near.kind, far.kind], next),
            common: nearShared || farShared,
            entry: nearShared !== farShared,
          },
        ];
      });
    });
  });
});
// True when the leaf swings into the second room. Closets open outward.
function opensInto({ kind: near }: Room, { kind: far }: Room) {
  if (near === "storage" || far === "storage") return near === "storage";
  if (near === "stair" || far === "stair")
    return near === "stair" || (far === "stair" && near === "vestibule");
  return !shared.has(far);
}
function standing(kinds: RoomKind[], next: () => number) {
  // The inner lobby door is propped open. Flats and closets are shut.
  if (kinds.includes("vestibule")) return 1;
  if (kinds.includes("stair") || kinds.includes("storage")) return 0;
  if (kinds.includes("bath")) return 0.15 + 0.3 * next();
  const habit = next();
  if (habit < 0.55) return 1;
  return habit < 0.8 ? 0.1 + 0.3 * next() : 0;
}

// Whether someone at a spot is headed through the doorway, by a glance or a
// step. Walking past along a hall does not count.
export function headedThrough({ middle, into, width }: Door, spot: Spot, way: Spot, reach: number) {
  const s = spot[0] - middle[0],
    t = spot[1] - middle[1];
  if (Math.hypot(s, t) < 0.5) return true;
  const gap = s * into[0] + t * into[1],
    pace = way[0] * into[0] + way[1] * into[1];
  if (gap * pace >= 0 || Math.abs(gap) > reach * Math.abs(pace)) return false;
  const ahead = -gap / pace,
    aside = (s + way[0] * ahead) * into[1] - (t + way[1] * ahead) * into[0];
  return Math.abs(aside) < width / 2 + 0.1;
}

const thickness = 0.036;
// The pin stands clear of the casing, so a leaf can fold flat beside it.
export const pin = { out: 0.034, back: 0.034 + thickness / 2 };

// Five flat panels and a knob, the usual door of these houses, unless it has others.
export function doorFace(
  batch: Batch,
  face: Face,
  width: number,
  height: number,
  paint: Paint,
  panels?: Hole[],
  locks = false,
) {
  const rail = 0.11,
    panel = (height - rail * 6.6) / 5;
  panels ??= Array.from({ length: 5 }, (_, i) => {
    const low = rail * 1.6 + i * (panel + rail);
    return { left: rail, right: width - rail, low, high: low + panel };
  });
  for (const { left, right, low, high } of panels)
    border(batch, face, panelMold, [left, right, low, high], paint);
  // The uprights run past the rails, so their grain turns.
  for (const [from, to] of [
    [0, rail],
    [width - rail, width],
  ])
    sweep(
      batch,
      [
        [from, 0.002],
        [to, 0.002],
      ],
      (u, d) => face(u, 0, d),
      (u, d) => face(u, height, d),
      paint,
    );
  doorKnob(batch, face, width, locks);
}
// The knob near the free edge, and the deadbolt above it on doors that lock.
export function doorKnob(
  batch: Batch,
  face: Face,
  width: number,
  locks = false,
  paint = brass,
  section = fine,
) {
  const turn = (profile: Profile, up: number) =>
    lathe(batch, section, profile, (a, b, d) => face(width - 0.06 + a, up + b, d), paint);
  turn(knob, 0.97);
  if (locks) turn(deadbolt, 1.13);
}
// A tapered collar around the sunken face of the cylinder.
const deadbolt: Profile = [
  [0, 0.028],
  [0.01, 0.026],
  [0.014, 0.022],
  [0.0145, 0.018],
  [0.0105, 0.0165],
  [0.0105, 0],
];
// One leaf, centered on its thickness and hung from its pin.
export function doorLeaf(batch: Batch, width: number, { color, surface }: Paint, entry = false) {
  const f = frame(batch, [0, 0], [1, 0], false, 0),
    half = thickness / 2,
    height = doorHead - 0.012,
    wide = width - 0.012;
  f.box(0.006, wide, 0.01, height, -half, half, color, surface);
  for (const way of [-1, 1]) {
    const face: Face = (u, v, d) => f.at(u, v, way * (half + d));
    doorFace(batch, face, wide, height, { color, surface }, undefined, entry);
    // A peephole.
    if (!entry) continue;
    lathe(batch, fine, deadbolt, (a, b, d) => face(wide / 2 + a * 0.4, 1.52 + b * 0.4, d), brass);
  }
}
