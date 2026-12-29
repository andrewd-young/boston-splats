import { levelsIn, type Shell } from "./plan.ts";

// What the City assesses. Rooms count kitchens but not baths or halls.
type Counts = { bedrooms: number; baths: number; rooms: number };
// A condo unit. Floor 0 is the basement.
export type Unit = Counts & { floor: number; storeys: number };
export type Assessed = { households: number; storeys?: number; units?: Unit[] } & Partial<Counts>;

// One home in the modeled floors, with the rooms it should have on them.
export type Home = {
  floors: number[];
  // The records give it another storey, which the model leaves under the roof.
  attic: boolean;
  target?: { bedrooms: number; rooms: number };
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

// Condo units that each fill whole floors, from the bottom up. Units beside each
// other on one floor do not match a house with a single stair.
function stacked(units: Unit[], floors: number): Home[] | undefined {
  let next = 0;
  const homes = units.map(({ floor, storeys, bedrooms, rooms }) => {
    const from = Math.max(floor, 1) - 1,
      to = floor + storeys - 1,
      own = range(from, Math.min(floors, Math.ceil(to)));
    const fits = from === next && own.length > 0;
    next = from + own.length;
    const attic = to > floors,
      share = own.length / (own.length + (attic ? atticShare : 0) + (floor ? 0 : 1));
    const target = { bedrooms: Math.round(bedrooms * share), rooms: Math.round(rooms * share) };
    return fits ? { floors: own, attic, target } : undefined;
  });
  return next === floors && homes.every((home) => home !== undefined) ? homes : undefined;
}

// Which floors each home fills. Two households in three storeys share them as a
// flat below and a home on two levels above.
export function homesOf({
  floors,
  depth,
  assessed,
  raised,
}: Pick<Shell, "floors" | "depth" | "assessed" | "raised">): Home[] {
  const { households, units, storeys = 0, bedrooms, rooms } = assessed ?? {};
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
  const [beds, all] = [bedrooms, rooms].map((total) => split(total, sizes));
  return homes.map((home, i): Home => {
    const share = home.attic ? home.floors.length / sizes[i] : 1;
    const target = { bedrooms: Math.round(beds[i] * share), rooms: Math.round(all[i] * share) };
    return { ...home, target };
  });
}
