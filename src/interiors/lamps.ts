import { random } from "../generation/geography.ts";
import { slabThickness, type Plan, type RoomKind, type Spot } from "./plan.ts";

export type Lamp = {
  kind: RoomKind;
  spot: Spot;
  // Height of the diffuser's center above the main floor.
  y: number;
  // Halls and stairs have no windows, so they stay lit all day. Other rooms
  // switch their lamps on at night.
  daytime: boolean;
  lit: boolean;
};

export function ceilingLamps({ shell, levels }: Plan): Lamp[] {
  const { id, storey } = shell;
  return levels.flatMap(({ rooms }, floor) =>
    rooms.flatMap(({ kind, left, right, front, back }, index) => {
      if (kind === "storage") return [];
      const daytime = kind === "stair" || kind === "vestibule" || kind === "hall";
      const always = daytime || kind === "living" || kind === "kitchen";
      // The same flats are awake on every visit.
      const lit = always || random(`lamp:${id}:${floor}:${index}`)() < 0.6;
      // A long hall needs a row of fixtures.
      const count = Math.max(1, Math.round((back - front) / 5));
      return Array.from({ length: count }, (_, i) => ({
        kind,
        spot: [(left + right) / 2, front + ((back - front) * (i + 0.5)) / count] as Spot,
        y: (floor + 1) * storey - slabThickness - 0.07,
        daytime,
        lit,
      }));
    }),
  );
}
