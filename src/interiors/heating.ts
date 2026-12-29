import { decoration, type Heat } from "./finishes.ts";
import { roomDoors } from "./doors.ts";
import { livedIn, openingsAlong, perPlan, shellThickness, within, type Spot } from "./plan.ts";

// A heater under the windows of one room, along the inner face of the wall.
export type Heater = { floor: number; a: Spot; b: Spot; kind: Heat };
export const radiator = { height: 0.6, near: 0.045, far: 0.215, pitch: 0.058 };
// Warm air rises through a grille in the floor.
export const grille = { length: 0.34, near: 0.1, far: 0.21 };

// Kept houses still have steam radiators. Others changed to low covers, which run
// along every wall with a window, around a bay too. Forced air needs only a grille.
export const heaters = perPlan((plan): Heater[] => {
  const { shell, levels } = plan,
    { flats } = decoration(shell),
    doors = roomDoors(plan);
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
    const walls = wallsOf(envelope),
      kind = flats[floor].heat,
      low = kind === "cover";
    return rooms.flatMap((room) => {
      if (!livedIn.has(room.kind)) return [];
      const base = floor * shell.storey;
      // A front room continues into its bay. Radiators stay out of it.
      const whole = low && room.front <= shellThickness ? { ...room, front: -Infinity } : room;
      const windows = walls.flatMap(({ at, length, holes }) =>
        holes.flatMap(({ left, right, low: sill, door }) => {
          const middle = (left + right) / 2;
          if (door || sill < base || sill > base + 1 || !within(whole, ...at(middle))) return [];
          return [{ at, length, left, right, middle }];
        }),
      );
      if (low && room.kind !== "kitchen") {
        const doorways = [
          ...doors.filter((door) => door.floor === floor).map(({ middle }) => middle),
          ...walls.flatMap(({ at, holes }) =>
            holes
              .filter(({ door, low: sill }) => door && Math.abs(sill - base) < 1)
              .map(({ left, right }) => at((left + right) / 2)),
          ),
        ];
        const free = (spot: Spot) =>
          within(whole, ...spot) &&
          doorways.every(([s, t]) => Math.hypot(spot[0] - s, spot[1] - t) > 0.9);
        return [...new Set(windows.map(({ at }) => at))].flatMap((at) => {
          const { length, middle } = windows.find((w) => w.at === at)!;
          // Reach out both ways from the window to a corner, a wall or a doorway.
          const ends = [-1, 1].map((way) => {
            let u = middle;
            while (u > 0.1 && u < length - 0.1 && free(at(u + way * 0.05))) u += way * 0.05;
            return u - way * 0.02;
          });
          return ends[1] - ends[0] > 0.4 ? [{ floor, a: at(ends[0]), b: at(ends[1]), kind }] : [];
        });
      }
      // The widest window has the most room below it.
      const [window] = windows.sort((p, q) => q.right - q.left - (p.right - p.left));
      if (!window) return [];
      const area = (room.right - room.left) * (room.back - room.front);
      const wide = {
        radiator: radiator.pitch * Math.max(6, Math.min(14, Math.round(area * 0.8))),
        cover: window.right - window.left + 0.5,
        grille: grille.length,
      }[kind];
      const half = Math.min(wide / 2, window.middle - 0.12, window.length - window.middle - 0.12);
      return [
        { floor, a: window.at(window.middle - half), b: window.at(window.middle + half), kind },
      ];
    });
  });
});
