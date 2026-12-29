import { levelsIn, type Shell } from "./plan.ts";

// What the City assesses. Rooms count kitchens but not baths or halls.
// Baths include the half baths, which have no tub.
type Counts = { bedrooms: number; baths: number; half?: number; rooms: number };
// How the City describes the rooms. A kitchen or bath is not remodeled, semi-modern,
// modern or luxury (N, S, M, L), with a letter for each flat of a whole house.
// Condition is poor, fair, average, good or excellent. Heat is hot water or steam,
// forced air, electric, a heat pump, a space heater or none (W, F, E, P, S, N).
export type Upkeep = { kitchen?: string; bath?: string; condition?: string; heat?: string };
// A condo unit. Floor 0 is the basement.
export type Unit = Counts & Upkeep & { floor: number; storeys: number };
export type Assessed = { households: number; storeys?: number; units?: Unit[] } & Partial<Counts> &
  Upkeep;

// The parts of a house that its records are read against.
export type Recorded = Pick<Shell, "floors" | "depth" | "assessed" | "raised">;

// One home in the modeled floors, with the rooms it should have on them.
export type Home = {
  floors: number[];
  // The records give it another storey, which the model leaves under the roof.
  attic: boolean;
  target?: Target;
};
export type Target = {
  bedrooms: number;
  rooms: number;
  // Baths beyond the one on every full floor.
  extra: { baths: number; half: number };
};

// Rooms under the roof or on a raised level are fewer than on a full floor.
const atticShare = 0.6;

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

// Split a whole house between its homes by floor area. Upper homes have no
// entry hall and take what is left over.
function split(total: number, sizes: number[]) {
  const sum = sizes.reduce((a, b) => a + b, 0),
    shares = sizes.map((size) => (total * size) / sum),
    counts = shares.map(Math.floor);
  const order = range(0, sizes.length).sort(
    (i, j) => shares[j] - counts[j] - (shares[i] - counts[i]) || j - i,
  );
  const left = total - counts.reduce((a, b) => a + b, 0);
  for (const i of order.slice(0, left)) counts[i]++;
  return counts;
}

// Every full floor has a bath. A second one on a floor is a half bath where the
// record has any.
function extraBaths(baths = 0, half = 0, floors: number) {
  const extra = Math.min(floors, Math.max(0, baths - floors));
  return { baths: extra, half: Math.min(extra, half) };
}

// Condo units that each fill whole floors, from the bottom up. Units beside each
// other on one floor do not match a house with a single stair.
function stacked(units: Unit[], floors: number): Home[] | undefined {
  let next = 0;
  const homes = units.map(({ floor, storeys, bedrooms, rooms, baths, half }) => {
    const from = Math.max(floor, 1) - 1,
      to = floor + storeys - 1,
      own = range(from, Math.min(floors, Math.ceil(to)));
    const fits = from === next && own.length > 0;
    next = from + own.length;
    const attic = to > floors,
      share = own.length / (own.length + (attic ? atticShare : 0) + (floor ? 0 : 1));
    const target = {
      bedrooms: Math.round(bedrooms * share),
      rooms: Math.round(rooms * share),
      extra: extraBaths(Math.round(baths * share), half, own.length),
    };
    return fits ? { floors: own, attic, target } : undefined;
  });
  return next === floors && homes.every((home) => home !== undefined) ? homes : undefined;
}

// Which floors each home fills. Two households in three storeys share them as a
// flat below and a home on two levels above.
export function homesOf({ floors, depth, assessed, raised }: Recorded): Home[] {
  const { households, units, storeys = 0, bedrooms, rooms, baths = 0, half = 0 } = assessed ?? {};
  // A small footprint holds one home on all its floors.
  const single = households === 1 || depth < 10;
  const known = units && !single && stacked(units, levelsIn({ floors, raised }));
  if (known) return known;
  const homes: Home[] = (
    single
      ? [range(0, floors)]
      : households === 2 && floors === 3
        ? [[0], [1, 2]]
        : range(0, floors).map((floor) => [floor])
  ).map((own) => ({ floors: own, attic: false }));
  const top = homes.at(-1)!;
  // A raised level belongs to the home below it.
  if (raised !== undefined) top.floors.push(floors);
  else top.attic = storeys > floors;
  // The counts describe the whole house, so they need every home in it.
  if (units || !rooms || !bedrooms || homes.length > households!) return homes;
  const sizes = homes.map(({ floors: own, attic }) =>
    own.reduce((sum, floor) => sum + (floor < floors ? 1 : atticShare), attic ? atticShare : 0),
  );
  const [beds, all, washes, halves] = [bedrooms, rooms, baths, half].map((total) =>
    split(total, sizes),
  );
  return homes.map((home, i): Home => {
    const share = home.attic ? home.floors.length / sizes[i] : 1;
    const target = {
      bedrooms: Math.round(beds[i] * share),
      rooms: Math.round(all[i] * share),
      // A raised level shares the bath below it.
      extra: extraBaths(
        Math.round(washes[i] * share),
        halves[i],
        home.floors.filter((floor) => floor < floors).length,
      ),
    };
    return { ...home, target };
  });
}

// The record for every floor, from the bottom up.
export function upkeepOf(shell: Recorded): Upkeep[] {
  const { assessed } = shell,
    levels = range(0, levelsIn(shell));
  if (!assessed) return levels.map(() => ({}));
  const { units, condition, heat } = assessed;
  if (units)
    return levels.map((level) => {
      const near = ({ floor, storeys }: Unit) =>
        Math.max(floor - 1 - level, level - (floor + storeys - 2), 0);
      return units.reduce((best, unit) => (near(unit) < near(best) ? unit : best));
    });
  const homes = homesOf(shell);
  return levels.map((level) => {
    const home = homes.findIndex(({ floors }) => floors.includes(level));
    const style = (letters = "", at = home) => letters[Math.min(at, letters.length - 1)];
    // The baths of a single home are on different floors.
    const bath = style(assessed.bath, homes.length > 1 ? home : level);
    return { kitchen: style(assessed.kitchen), bath, condition, heat };
  });
}
