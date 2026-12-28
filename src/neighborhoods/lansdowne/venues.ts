import type { Point } from "../../generation/geography.ts";
import type { Neighborhood, Venue } from "../../generation/neighborhood.ts";

type Sign = NonNullable<Neighborhood["panels"]>[number];
// Mapped tenants with inferred entrances projected onto the surveyed walls. Paint, signs and
// openings are inferred except the Cask's blue front. Names are plain lettering.
const tenants: [sign: Sign, at: Point[], front: Omit<Venue, "at" | "panel">][] = [
  [
    ["LORETTA’S LAST CALL", "#2b1d19", "#f0c676", "bold 25px Georgia"],
    [[-256.1, -1479.4]],
    { front: "pub", paint: 0x2b1d19, trim: 0x8c4a2c, blade: true },
  ],
  [
    ["CHEEKY MONKEY", "#20242a", "#f3e7c9", "900 25px Arial"],
    [[-261.1, -1493.2]],
    { front: "rollup", paint: 0x20242a },
  ],
  [
    ["BILL’S BAR", "#151517", "#e94f37", "900 25px Arial"],
    [[-266.3, -1507.5]],
    { front: "club", paint: 0x151517, trim: 0x6d2620, width: 13 },
  ],
  [
    ["LANSDOWNE PUB", "#17352b", "#e7ce8b", "bold 25px Georgia"],
    [[-274.7, -1528]],
    { front: "pub", paint: 0x17352b, blade: true, width: 24 },
  ],
  [
    ["HOUSE OF BLUES", "#1a2238", "#f1c35a", "bold 25px Georgia"],
    [
      [-282.6, -1550.5],
      [-285.7, -1563.5],
    ],
    { front: "club", paint: 0x232228, trim: 0x7a3b28, blade: true, width: 18 },
  ],
  [
    ["FOUNDATION ROOM", "#241a24", "#d9b36c", "italic bold 25px Georgia"],
    [[-294.6, -1583.7]],
    { front: "club", paint: 0x241a24, width: 14 },
  ],
  [
    ["LUCKY STRIKE", "#b3261f", "#fff3da", "900 25px Arial"],
    [[-258.5, -1464.2]],
    { front: "rollup", paint: 0x2a2a2d, trim: 0xa8322a, width: 19 },
  ],
  [
    ["CASK ’N FLAGON", "#1c3f78", "#f7f0dc", "bold 25px Georgia"],
    [
      [-372, -1760.5],
      [-367.3, -1766.4],
      [-356.6, -1755.3],
    ],
    { front: "rollup", paint: 0x1c3f78, trim: 0xd6cfba, awning: 0x1c3f78, width: 19 },
  ],
  [
    ["OLIVER’S", "#33211b", "#ecd6a0", "bold 25px Georgia"],
    [[-380.6, -1746.8]],
    { front: "pub", paint: 0x33211b, width: 12 },
  ],
  [
    ["GAME ON!", "#7e1f22", "#ffffff", "900 25px Arial"],
    [
      [-345.7, -1802.6],
      [-347.6, -1784.8],
    ],
    { front: "rollup", paint: 0x5c1a1d, trim: 0xc8c2b2, width: 18 },
  ],
  [
    ["MAX & LEO’S PIZZA", "#23402f", "#f6ead0", "bold 25px Georgia"],
    [[-341.5, -1768]],
    { front: "pub", paint: 0x23402f, awning: 0x8a2a26, width: 11 },
  ],
  [
    ["LOCO TAQUERIA", "#14343a", "#f6b64b", "900 25px Arial"],
    [[-349.6, -1830.5]],
    { front: "rollup", paint: 0x14343a, trim: 0xb9502f, awning: 0xb9502f },
  ],
  [
    ["BULLPEN KITCHEN + TAP", "#1e2c3a", "#f2e6c8", "bold 25px Arial"],
    [[-250.8, -1844.3]],
    { front: "rollup", paint: 0x1e2c3a, width: 24 },
  ],
  // Under the bleachers. The ballpark draws this front itself.
  [
    ["BLEACHER BAR", "#1f4a3a", "#f3e9cf", "bold 25px Arial"],
    [],
    { front: "rollup", paint: 0x1f4a3a, trim: 0xc9bb9a },
  ],
];

export function lansdowneVenues(first: number) {
  const venues = tenants.map(([, at, front], i): Venue => ({ ...front, at, panel: first + i }));
  return { panels: tenants.map(([sign]) => sign), venues, ballpark: venues.at(-1)! };
}
