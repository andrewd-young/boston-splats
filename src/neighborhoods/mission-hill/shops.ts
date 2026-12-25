import type { Point } from "../../generation/geography.ts";
import type { Neighborhood, StoreDesign, Venue } from "../../generation/neighborhood.ts";

type Sign = NonNullable<Neighborhood["panels"]>[number];
const diner: StoreDesign = { form: "diner" },
  cafe: StoreDesign = { form: "cafe" };
type Bar = Omit<Venue, "at" | "panel">;

// Mapped tenants from Brigham Circle up Huntington. Targets are wall centres.
// Names are plain lettering in local colours, never the shops' own artwork.
const tenants: [sign: Sign, at: Point[], design?: StoreDesign | Bar][] = [
  [["PENGUIN PIZZA", "#1d2023", "#f4f1e6", "900 25px Arial"], [[817.27, -2820.43]], diner],
  [
    ["Laughing Monk", "#6b2323", "#f5dfae", "italic bold 26px Georgia"],
    [[822.93, -2834.98]],
    diner,
  ],
  [
    ["The Mission Bar & Grill", "#20302b", "#eed9a6", "bold 24px Georgia"],
    [
      [843.22, -2801.26],
      [849.09, -2797.77],
    ],
    { front: "rollup", paint: 0x20302b },
  ],
  [
    ["BRIGHAM CIRCLE CHINESE FOOD", "#a3211c", "#fff0c4", "bold 24px Arial"],
    [[843.46, -2811.95]],
    diner,
  ],
  [["BRIGHAM LIQUORS", "#f0ead8", "#8c1f24", "900 25px Arial"], [[844.42, -2820.28]]],
  [["Halal Indian Cuisine", "#1f5236", "#fdf3d3", "bold 25px Georgia"], [[845.59, -2826.3]], diner],
  [["IL MONDO PIZZERIA", "#f3efe2", "#23603a", "bold 25px Georgia"], [[847.29, -2833.28]], diner],
  [
    ["Solid Ground Cafe", "#3b2b22", "#f1dfbf", "italic bold 25px Georgia"],
    [[849.53, -2841.24]],
    cafe,
  ],
  [
    ["FLAMES JAMAICAN RESTAURANT", "#17191a", "#f3bb32", "bold 24px Arial"],
    [
      [851.51, -2848.11],
      [853.22, -2853.92],
    ],
    diner,
  ],
  [
    ["Montenegro Mexican Grill", "#8c3a1b", "#fff1cf", "bold 25px Georgia"],
    [[854.97, -2859.88]],
    diner,
  ],
  [
    ["Dara’s Wine & Spirits", "#40202d", "#f2e3c6", "italic bold 25px Georgia"],
    [[857.16, -2866.68]],
  ],
  [["TBAAR", "#f4f2ec", "#2c5a4c", "bold 25px Arial"], [[858.16, -2870.24]], cafe],
  [["7-ELEVEN", "#f6f4ee", "#176242", "900 25px Arial"], [[840.83, -2740.59]]],
  [
    ["FOOD MART", "#f3efe0", "#a92a22", "900 25px Arial"],
    [
      [925.3, -2679.72],
      [917.88, -2687.4],
      [910.46, -2695.1],
    ],
  ],
  [
    ["The Squealing Pig", "#1c2a22", "#ecd39b", "bold 25px Georgia"],
    [
      [839.28, -2534.83],
      [831.24, -2542.55],
    ],
    { front: "pub", paint: 0x1c2a22 },
  ],
  [["milkweed", "#e9ece0", "#2f4a38", "bold 25px Georgia"], [[1180.97, -2433.78]], cafe],
  [["HILLSIDE MARKET", "#1f4f38", "#f6f0dc", "bold 25px Arial"], [[1261.92, -2771.02]]],
];

export function hillShops(first: number) {
  return {
    panels: tenants.map(([sign]) => sign),
    addresses: tenants.flatMap(([, walls, design], i) =>
      design && "front" in design ? [] : walls.map((at) => ({ at, panel: first + i, design })),
    ),
    venues: tenants.flatMap(([, at, design], i) =>
      design && "front" in design ? [{ ...design, at, panel: first + i }] : [],
    ),
  };
}
