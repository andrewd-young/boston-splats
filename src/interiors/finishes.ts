import { random } from "../generation/geography.ts";
import { firstRoomFinish } from "../render/geometry.ts";
import { upkeepOf, type Recorded, type Upkeep } from "./homes.ts";
import type { Paint } from "./molding.ts";
import type { Shell } from "./plan.ts";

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
  "Carpet012",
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
  // Glazed wall tile, square or in a running bond.
  tile: 79,
  subway: 80,
  // Speckled counters.
  stone: 81,
  // Appliances: brushed stainless, baked enamel, dark glass and cast iron.
  steel: 82,
  enamel: 83,
  glass: 84,
  iron: 85,
  // Shared halls take more use than a flat: scuffed walls, chipped paint, dull boards.
  wornPlaster: 86,
  wornTrim: 87,
  wornStain: 88,
};

const { oak, walnut, pine, checker, linoleum, terracotta, diamond } = roomFinish;
const stained = (color: number): Paint => ({ color, surface: roomFinish.stain }),
  painted = (color: number): Paint => ({ color, surface: roomFinish.trim });

export const brass: Paint = { color: 0x96702f, surface: roomFinish.brass },
  chrome: Paint = { color: 0xaeb2b5, surface: roomFinish.brass },
  steel: Paint = { color: 0x787c7e, surface: roomFinish.steel },
  porcelain: Paint = { color: 0xf0f0ec, surface: roomFinish.opal },
  enamel: Paint = { color: 0xeeede6, surface: roomFinish.enamel },
  blackEnamel: Paint = { color: 0x17181a, surface: roomFinish.enamel },
  register: Paint = { color: 0x6b5540, surface: roomFinish.enamel },
  blackGlass: Paint = { color: 0x0b0c0e, surface: roomFinish.glass },
  castIron: Paint = { color: 0x202021, surface: roomFinish.iron };

export type Heads = "crown" | "blocks" | "plain";
// Cabinets, counters and appliances that were chosen together.
type Fit = {
  cabinet: Paint;
  counter: number;
  appliance: Paint;
  pull: "knob" | "bar";
  dishwasher: boolean;
};
const fit = (
  cabinet: Paint,
  counter: number,
  appliance: Paint,
  pull: Fit["pull"] = "knob",
  dishwasher = false,
): Fit => ({ cabinet, counter, appliance, pull, dishwasher });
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
  // Bathroom walls, each with the color of its cap.
  tiles: [body: number, cap: number][];
  tile: number;
  fits: Fit[];
  // Share of the houses with a footed tub.
  footed: number;
  // Share of the houses where low covers along the walls replaced the radiators.
  baseboard: number;
};
// The usual kitchen of a rental: white slabs, speckled counter, white appliances.
const rental = fit(painted(0xf0efea), 0x9a9088, enamel, "bar", true);
const kept: History = {
  // Kept: dark woodwork, old floors and warm walls.
  share: 0.35,
  heads: ["crown", "crown", "blocks"],
  stainedFlats: 0.7,
  stainedStairs: 1,
  woods: [pine, oak],
  kitchens: [linoleum, terracotta, checker],
  paints: [0xe9e2d3, 0xe6d9bd, 0xd9d6bd, 0xe3cfbb],
  whites: [0xeee6d5],
  tiles: [
    [0xe9e6dc, 0x24282a],
    [0xdfe5dc, 0x3c5a4c],
  ],
  tile: roomFinish.tile,
  fits: [
    fit(stained(0x9c6236), 0x8b8172, enamel),
    fit(stained(0x7c4427), 0x35332f, enamel),
    fit(painted(0xe8e0cc), 0x6f7a70, enamel),
  ],
  footed: 0.65,
  baseboard: 0,
};
const repainted: History = {
  // Painted over by one landlord after another.
  share: 0.4,
  heads: ["crown", "blocks"],
  stainedFlats: 0.12,
  stainedStairs: 0.6,
  woods: [oak, pine],
  kitchens: [diamond, linoleum, checker, terracotta],
  paints: [0xe9e2d3, 0xe4e4df, 0xd5dbd0, 0xd9d3df],
  whites: [0xf0ebdf, 0xf1efe8],
  tiles: [
    [0xe7c9c4, 0x6b2f35],
    [0xc6dccf, 0x24282a],
    [0xd2dee4, 0x35506b],
    [0xe9e6dc, 0xe9e6dc],
  ],
  tile: roomFinish.tile,
  fits: [
    fit(stained(0xa8703f), 0x34332f, blackEnamel),
    fit(stained(0x7a3a22), 0x222325, steel, "bar", true),
    fit(painted(0xefede6), 0x9b9184, enamel),
    fit(painted(0xefede6), 0x2a2b2c, blackEnamel),
    rental,
  ],
  footed: 0.15,
  baseboard: 0.5,
};
const renovated: History = {
  // Gutted and renovated: square casings, gray walls and new floors.
  share: 0.25,
  heads: ["plain"],
  stainedFlats: 0,
  stainedStairs: 0.2,
  woods: [oak, walnut],
  kitchens: [diamond, checker, terracotta],
  paints: [0xe4e4df, 0xd9dde0, 0xcfd2d1, 0xebe9e2],
  whites: [0xf3f3ef],
  tiles: [
    [0xeeefec, 0xeeefec],
    [0xc9cdcd, 0xeeefec],
  ],
  tile: roomFinish.subway,
  fits: [
    fit(painted(0xf2f2ee), 0x2a2b2d, steel, "bar", true),
    fit(painted(0x5b6870), 0xd6d4ce, steel, "bar", true),
    fit(stained(0x33241d), 0xc9c5bb, steel, "bar", true),
  ],
  footed: 0,
  baseboard: 1,
};
const histories = [kept, repainted, renovated];
// Shares of the three histories where the City describes the kitchens. A modern
// kitchen in a house in average condition is mostly a landlord's.
const described: Record<string, number[]> = {
  N: [0.8, 0.2, 0],
  S: [0.35, 0.65, 0],
  M: [0.15, 0.7, 0.15],
  L: [0, 0, 1],
};
function sharesOf(floors: Upkeep[]) {
  const usual = histories.map(({ share }) => share);
  const all = floors.map(({ kitchen, condition }) =>
    kitchen === "M" && /[GE]/.test(condition ?? "")
      ? [0, 0.3, 0.7]
      : (described[kitchen ?? ""] ?? usual),
  );
  return usual.map((_, i) => all.reduce((sum, shares) => sum + shares[i], 0) / all.length);
}
// What a flat replaces when it gets a new kitchen or bath.
type Refit = Pick<History, "kitchens" | "tiles" | "tile" | "fits" | "footed">;
const modern: Refit = {
  kitchens: [diamond, checker, terracotta],
  tiles: [
    [0xeeefec, 0xeeefec],
    [0xe9e6dc, 0xe9e6dc],
  ],
  tile: roomFinish.subway,
  fits: [
    rental,
    rental,
    fit(stained(0x7a3a22), 0x222325, steel, "bar", true),
    fit(painted(0xf2f2ee), 0x2a2b2d, steel, "bar", true),
  ],
  footed: 0,
};
// A recorded kitchen or bath, whatever the rest of the house looks like.
function refit(style: string | undefined, house: History): Refit {
  if (style === "N") return kept;
  if (style === "S") return repainted;
  if (style === "L") return renovated;
  return style === "M" ? (house === renovated ? renovated : modern) : house;
}
// Landlords paint a shared stairwell for wear, in whatever was on sale.
const commonWalls = [0xd9cfb4, 0xd6d1c2, 0xc9c6bb, 0xcdbf9e, 0xbfc4b8],
  commonPaints = [0xd8d2c2, 0x6b4a36, 0x5a5f5e, 0x77706a],
  commonDoors = [0x5c3b29, 0xd5cfbf, 0x4d5452, 0x6e4a33],
  commonFloors = [pine, linoleum, linoleum, checker],
  commonRunners = [undefined, undefined, 0x474e5c, 0x5a606c, 0x505c72];
const stains = [0x5b2f20, 0x4b3022, 0x7d4c2b],
  // Slate blue like the scan, lifted to read under hall lamps, and close shades of it.
  runners = [0x56617a, 0x4c5870, 0x5f6879, 0x4a5b7c];

// Radiators, low covers along the walls, or grilles in the floor for warm air.
export type Heat = "radiator" | "cover" | "grille";
// The few homes recorded with space heaters or no heat keep what the house had.
function heatOf(record: string | undefined, baseboard: boolean): Heat {
  if (record === "F" || record === "P") return "grille";
  return record === "E" || baseboard ? "cover" : "radiator";
}
export type Decorated = Recorded & Pick<Shell, "id">;

export function decoration(shell: Decorated) {
  const { id } = shell,
    upkeep = upkeepOf(shell),
    shares = sharesOf(upkeep);
  const picker = (seed: string) => {
    const next = random(`decoration:${seed}`);
    return { next, pick: <T>(list: T[]) => list[Math.floor(next() * list.length)] };
  };
  const { next, pick } = picker(id);
  let share = next();
  const history = histories.find((_, i) => (share -= shares[i]) < 0) ?? repainted;
  // One set of trim, stain and floor boards runs through the whole house.
  const stain = stained(pick(stains)),
    white = painted(pick(history.whites)),
    wood = pick(history.woods),
    first = Math.floor(next() * history.kitchens.length);
  const hall = picker(`${id}:common`);
  // The entry and stair belong to the whole house where each flat has its own door.
  const common = {
    wall: hall.pick(commonWalls),
    trim: {
      color: hall.next() < history.stainedStairs ? stain.color : hall.pick(commonPaints),
      surface: roomFinish.wornTrim,
    },
    treads: { color: hall.pick([0x7d5a3e, 0x6b4a33, 0x74695c]), surface: roomFinish.wornStain },
    door: { color: hall.pick(commonDoors), surface: roomFinish.wornTrim },
    floor: hall.pick(commonFloors),
    runner: hall.pick(commonRunners),
  };
  const heads = pick(history.heads),
    runner = pick(runners),
    stair = next() < history.stainedStairs ? stain : white,
    // Radiators are painted with the trim, silver or bronze.
    iron = pick([white, white, painted(0xaaa8a0), painted(0x6a5e50)]),
    tub = next(),
    baseboard = next() < history.baseboard;
  return {
    common,
    heads,
    runner,
    rail: stain,
    stair,
    iron,
    flats: upkeep.map((record, i) => {
      const { next, pick } = picker(`${id}:${i}`),
        kitchen = refit(record.kitchen, history),
        bath = refit(record.bath, history);
      const newer = pick(history.woods),
        tiles = pick(bath.tiles);
      return {
        // A flat now and then has newer boards.
        wood: next() < 0.8 ? wood : newer,
        kitchen: kitchen.kitchens[(first + i) % kitchen.kitchens.length],
        paint: pick(history.paints),
        trim: next() < history.stainedFlats ? stain : white,
        fit: pick(kitchen.fits),
        tile: { body: tiles[0], cap: tiles[1], surface: bath.tile },
        footed: tub < bath.footed,
        heat: heatOf(record.heat, baseboard),
      };
    }),
  };
}
