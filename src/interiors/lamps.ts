import { random } from "../generation/geography.ts";
import {
  hasWindow,
  slabOver,
  type Plan,
  type Rect,
  type Room,
  type RoomKind,
  type Shell,
  type Spot,
} from "./plan.ts";

export type Lamp = {
  kind: RoomKind;
  spot: Spot;
  // Height of the diffuser's center above the main floor.
  y: number;
  // Halls, stairs and rooms without a window stay lit all day. Other rooms
  // switch their lamps on at night.
  daytime: boolean;
  lit: boolean;
};

// Closets have no lamp.
function roomLamp(shell: Shell, room: Room, floor: number, index: number) {
  const { kind } = room;
  if (kind === "storage") return;
  const passage = kind === "stair" || kind === "vestibule" || kind === "hall",
    daytime = passage || !hasWindow(shell, room, floor);
  const always = daytime || kind === "living" || kind === "kitchen";
  // The same flats are awake on every visit.
  return { daytime, lit: always || random(`lamp:${shell.id}:${floor}:${index}`)() < 0.6 };
}

// Whether each opening of the shell glows at night, by the lamp in the room behind
// it. Cellar windows have no planned room.
export function windowLamps({ shell, levels }: Plan): (boolean | undefined)[] {
  const away = ({ left, right, front, back }: Rect, [s, t]: Spot) =>
    Math.hypot(Math.max(left - s, 0, s - right), Math.max(front - t, 0, t - back));
  return shell.openings.map(({ a, b, low }) => {
    const floor = Math.floor(low / shell.storey + 0.01),
      rooms = levels[floor]?.rooms;
    if (!rooms) return;
    // Look just inside the wall. Beside a jog, another room can be nearer.
    const step = 0.25 / Math.hypot(b[0] - a[0], b[1] - a[1]);
    const spot = shell.local(
      (a[0] + b[0]) / 2 - (b[1] - a[1]) * step,
      (a[1] + b[1]) / 2 + (b[0] - a[0]) * step,
    );
    let nearest = 0;
    rooms.forEach((room, i) => {
      if (away(room, spot) < away(rooms[nearest], spot)) nearest = i;
    });
    return !!roomLamp(shell, rooms[nearest], floor, nearest)?.lit;
  });
}

export function ceilingLamps({ shell, levels }: Plan): Lamp[] {
  const { storey } = shell;
  return levels.flatMap(({ rooms }, floor) =>
    rooms.flatMap((room, index) => {
      const { kind } = room,
        { left, right, front, back } = room.clear;
      const lamp = roomLamp(shell, room, floor, index);
      if (!lamp) return [];
      // A long hall needs a row of fixtures.
      const count = Math.max(1, Math.round((back - front) / 5));
      return Array.from({ length: count }, (_, i) => ({
        kind,
        spot: [(left + right) / 2, front + ((back - front) * (i + 0.5)) / count] as Spot,
        y: (floor + 1) * storey - slabOver(shell, floor) - 0.07,
        ...lamp,
      }));
    }),
  );
}
