import type { Point } from "../generation/geography.ts";
import type { Landmark, Neighborhood } from "../generation/neighborhood.ts";
import { frame, finish, type Batch } from "../render/geometry.ts";
import { panelUV } from "../render/signs.ts";

// Indoor counters get small directory signs on the host building, without
// replacing the hall, station or shopping centre with a street shop.
export function coffee(panel: number) {
  const shops = [
    {
      panel,
      cafe: true,
      name: "1443 Tremont St",
      at: [1286.84, -2235.46],
      approach: [1292.4, -2241.1],
    },
    {
      panel,
      cafe: true,
      name: "1631 Tremont St",
      at: [880.38, -2698.99],
      approach: [885.8, -2697.94],
    },
    {
      panel,
      cafe: true,
      name: "715 Boylston St",
      at: [-82.18, -263.15],
      approach: [-76.2, -263.15],
    },
  ] satisfies (NonNullable<Neighborhood["shopTenants"]>[number] & {
    name: string;
    approach: Point;
  })[];
  const counters: [string, number, number, number, number, number, number, number?][] = [
    // Wall point, wall tangent and projection, approach distance and optional mounting height.
    ["Richards Hall", 686.7, -1329.95, -1, -0.153, 0.47, 5.6, 2.48],
    ["Hayden Hall", 710.11, -1287.78, 0.153, -1, 0.47, 5.6, 2.48],
    ["Shillman Hall", 891.48, -1511, -0.25, 1, 0.29, 8],
    ["Ruggles Station", 1026.06, -1508.3, 1, 0.543, 0.32, 3],
    ["Wentworth", 901.06, -2010.61, 1, -1.071, 0.24, 3],
    ["Back Bay Station", 267.47, -12, 0.13, 1, 0.24, 3],
    ["Prudential Center", -55.08, -490, 0, -1, 0.4, 3],
  ];
  const labels: NonNullable<Neighborhood["destinations"]> = [];
  // Keep the map pin at the facade. Land on the pavement facing it.
  for (const {
    name,
    at: [x, z],
    approach,
  } of shops)
    labels.push(["Dunkin' " + name, x, z, approach]);
  labels.push(["Dunkin' 153 Massachusetts Ave", 24.6, -964.5, [22.2, -940.5]]);
  const directories = counters.map(([name, x, z, u, v, d, distance, y = 1.68]): Landmark => {
    const title = "Dunkin' " + name;
    const offset = distance / Math.hypot(u, v);
    labels.push([title, x, z, [x + v * offset, z - u * offset]]);
    return {
      name: title,
      id: "coffee-" + name.toLowerCase().replaceAll(" ", "-"),
      anchor: [x, z],
      asset(batch) {
        const f = frame(batch, [x, z], [x + u, z + v]);
        if (name === "Shillman Hall") return shillman(batch, f, panel);
        const half = 0.59;
        f.box(-half, half, y - 0.16, y + 0.16, -0.03, d, 0x292425, finish.metal);
        f.face(-half + 0.03, half - 0.03, y - 0.12, y + 0.12, d + 0.008, 0xffffff, 14);
        panelUV(batch, panel);
      },
    };
  });
  return { shops, labels, directories };
}

// The curved hall has a two-bay wall here. Keep the left window and put
// the entrance over the right bay where the brick path meets the building.
function shillman(batch: Batch, f: ReturnType<typeof frame>, panel: number) {
  const { box, face } = f;
  const bronze = 0x29272a;
  box(0.58, 3.38, -0.04, 3.16, 0, 0.22, bronze, finish.metal);
  for (const x of [1.45, 2.51]) {
    face(x - 0.49, x + 0.49, 0.18, 2.27, 0.23, 0x304147, finish.glass);
    const u = x < 2 ? 1.84 : 2.12;
    box(u - 0.018, u + 0.018, 0.83, 1.48, 0.24, 0.32, 0xc2b79f, finish.metal);
    for (const y of [0.89, 1.4])
      box(u - 0.018, u + 0.018, y, y + 0.03, 0.21, 0.29, 0xc2b79f, finish.metal);
    box(x - 0.51, x + 0.51, 0.02, 0.16, 0.22, 0.24, 0x938778, finish.metal);
  }
  face(0.77, 3.19, 2.38, 2.83, 0.23, 0xffffff, 14);
  panelUV(batch, panel + 1);
  box(-3.52, 3.52, 2.91, 3.06, -0.04, 1.42, bronze, finish.metal);
  for (const x of [-2.96, -1, 1, 2.96])
    box(x - 0.12, x + 0.12, 2.895, 2.92, 0.79, 0.89, 0xffdea1, finish.display);
  box(-3.54, 3.54, 3.05, 3.53, 1.28, 1.45, bronze, finish.metal);
  face(-3.19, -0.81, 3.09, 3.49, 1.46, 0xffffff, 14);
  panelUV(batch, panel);
  box(-3.54, 3.54, 3.52, 3.57, 1.23, 1.48, 0x938778, finish.metal);
}
