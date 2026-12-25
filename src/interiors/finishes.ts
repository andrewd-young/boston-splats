import { random } from "../generation/geography.ts";
import { firstRoomFinish } from "../render/geometry.ts";
import type { Paint } from "./molding.ts";

// Texture layers for rooms, in the order of the first finishes below.
export const roomLayers = [
  "WoodFloor051",
  "WoodFloor046",
  "wood_floor_worn",
  "floor_tiles_06",
  "linoleum_brown",
  "floor_tiles_08",
  "interior_tiles",
  "Tiles133A",
  "Carpet016",
  "beige_wall_001",
];
// The shader reads these numbers as constants such as roomOak. See material.ts.
export const roomFinish = {
  oak: firstRoomFinish,
  walnut: 65,
  pine: 66,
  checker: 67,
  linoleum: 68,
  terracotta: 69,
  diamond: 70,
  mosaic: 71,
  carpet: 72,
  plaster: 73,
  // Paint reuses the plaster scan. Stain draws one board's grain along each piece.
  trim: 74,
  stain: 76,
  brass: 77,
  opal: 78,
};

const { oak, walnut, pine, checker, linoleum, terracotta, diamond } = roomFinish;
const stained = (color: number): Paint => ({ color, surface: roomFinish.stain }),
  painted = (color: number): Paint => ({ color, surface: roomFinish.trim });

export const brass: Paint = { color: 0xb08d4e, surface: roomFinish.brass };

export type Heads = "crown" | "blocks" | "plain";
// How a house was kept over the years. Each history allows only finishes that
// belong together, so houses differ and every one stays consistent.
type History = {
  share: number;
  heads: Heads[];
  // Share of the flats that kept their stained trim, and of the stairs.
  stainedFlats: number;
  stainedStairs: number;
  woods: number[];
  kitchens: number[];
  paints: number[];
  whites: number[];
};
const histories: History[] = [
  {
    // Kept: dark woodwork, old floors and warm walls.
    share: 0.35,
    heads: ["crown", "crown", "blocks"],
    stainedFlats: 0.7,
    stainedStairs: 1,
    woods: [pine, oak],
    kitchens: [linoleum, terracotta, checker],
    paints: [0xe9e2d3, 0xe6d9bd, 0xd9d6bd, 0xe3cfbb],
    whites: [0xeee6d5],
  },
  {
    // Painted over by one landlord after another.
    share: 0.4,
    heads: ["crown", "blocks"],
    stainedFlats: 0.12,
    stainedStairs: 0.6,
    woods: [oak, pine],
    kitchens: [diamond, linoleum, checker, terracotta],
    paints: [0xe9e2d3, 0xe4e4df, 0xd5dbd0, 0xd9d3df],
    whites: [0xf0ebdf, 0xf1efe8],
  },
  {
    // Gutted and renovated: square casings, gray walls and new floors.
    share: 0.25,
    heads: ["plain"],
    stainedFlats: 0,
    stainedStairs: 0.2,
    woods: [oak, walnut],
    kitchens: [diamond, checker, terracotta],
    paints: [0xe4e4df, 0xd9dde0, 0xcfd2d1, 0xebe9e2],
    whites: [0xf3f3ef],
  },
];
const stains = [0x5b2f20, 0x4b3022, 0x7d4c2b],
  runners = [0x6b3a33, 0x4c5a50, 0x5a5650, 0x46506a];

export function decoration(id: string, floors: number) {
  const picker = (seed: string) => {
    const next = random(`decoration:${seed}`);
    return { next, pick: <T>(list: T[]) => list[Math.floor(next() * list.length)] };
  };
  const { next, pick } = picker(id);
  let share = next();
  const history = histories.find((h) => (share -= h.share) < 0) ?? histories[0];
  // One set of trim, stain and floor boards runs through the whole house.
  const stain = stained(pick(stains)),
    white = painted(pick(history.whites)),
    wood = pick(history.woods),
    first = Math.floor(next() * history.kitchens.length);
  return {
    heads: pick(history.heads),
    runner: pick(runners),
    rail: stain,
    stair: next() < history.stainedStairs ? stain : white,
    flats: Array.from({ length: floors }, (_, i) => {
      const { next, pick } = picker(`${id}:${i}`);
      const newer = pick(history.woods);
      return {
        // A flat now and then has newer boards.
        wood: next() < 0.8 ? wood : newer,
        kitchen: history.kitchens[(first + i) % history.kitchens.length],
        paint: pick(history.paints),
        trim: next() < history.stainedFlats ? stain : white,
      };
    }),
  };
}
