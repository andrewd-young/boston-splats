import { decoration } from "./finishes.ts";
import { openingsAlong, perPlan, within, type Spot } from "./plan.ts";

// A heater under the windows of one room, along the inner face of the wall.
export type Heater = { floor: number; a: Spot; b: Spot; cast: boolean };
export const radiator = { height: 0.6, near: 0.045, far: 0.215, pitch: 0.058 };

// Kept houses still have steam radiators. Renovations run low covers instead.
export const heaters = perPlan(({ shell, levels }): Heater[] => {
  const cast = decoration(shell.id, levels.length).heads !== "plain";
  const heated = new Set(["living", "dining", "kitchen", "bedroom", "den"]);
  const wallsOf = (envelope: Spot[]) =>
    envelope.map((a, i) => {
      const b = envelope[(i + 1) % envelope.length],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const at = (u: number): Spot => [
        a[0] + ((b[0] - a[0]) * u) / length,
        a[1] + ((b[1] - a[1]) * u) / length,
      ];
      return { at, length, holes: openingsAlong(shell, a, b) };
    });
  return levels.flatMap(({ rooms, envelope }, floor) => {
    const walls = wallsOf(envelope);
    return rooms.flatMap((room) => {
      if (!heated.has(room.kind)) return [];
      const base = floor * shell.storey;
      const windows = walls.flatMap(({ at, length, holes }) =>
        holes.flatMap(({ left, right, low, door }) => {
          const middle = (left + right) / 2;
          if (door || low < base || low > base + 1 || !within(room, ...at(middle))) return [];
          return [{ at, length, left, right, middle }];
        }),
      );
      // The widest window has the most room below it.
      const [window] = windows.sort((p, q) => q.right - q.left - (p.right - p.left));
      if (!window) return [];
      const area = (room.right - room.left) * (room.back - room.front);
      const wide = cast
        ? radiator.pitch * Math.max(6, Math.min(14, Math.round(area * 0.8)))
        : window.right - window.left + 0.5;
      const half = Math.min(wide / 2, window.middle - 0.12, window.length - window.middle - 0.12);
      return [
        { floor, a: window.at(window.middle - half), b: window.at(window.middle + half), cast },
      ];
    });
  });
});
