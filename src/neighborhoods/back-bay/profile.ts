import { churches } from "./churches.ts";
import { turnpike } from "./turnpike.ts";
import { arcade, portal, portalBarrier, type Portal } from "./arcade.ts";
import { prudential } from "./prudential.ts";
import { hatch, concertLawn } from "./hatch.ts";
import { harvard } from "./harvard.ts";
import { copley } from "./copley/index.ts";
import type { MultiPolygon } from "polygon-clipping";
function corridor(l: number, r: number): MultiPolygon {
  return [
    [
      [
        [l, -1400],
        [r, -1400],
        [r, 740],
        [l, 740],
      ],
    ],
  ];
}
import type { Neighborhood } from "../../generation/neighborhood.ts";

const mallFinish = { stone: 0xc6b9a8, aluminum: 0xb9c3c5, bronze: 0x383937, glass: 0x425966 };
// Boylston arcade and Huntington / Belvidere respectively.
const entrances: Portal[] = [
  {
    form: "pavilion",
    a: [-50.45, -500.5],
    b: [-50.45, -514.4],
    head: 15.94,
    returnDepth: 10.6,
    canopy: 4.55,
    drums: 2,
    letters: 0xc1cccb,
  },
  {
    form: "rotunda",
    a: [268.54, -555.38],
    b: [268.54, -546.85],
    head: 16.75,
    returnDepth: 7.6,
    canopy: 3.1,
    drums: 2,
    letters: 0xb2b4a6,
  },
];
const entranceBarriers = entrances.map(portalBarrier);
export const profile: Neighborhood = {
  name: "Back Bay",
  start: { x: -168.2, z: -101.4, yaw: 0.018, pitch: 0.09 },
  bounds: [-1308, -1240, 654, 594],
  extent: [-1600, -1400, 740, 740],
  stationNames: ["Copley", "Arlington", "Hynes Convention Center"],
  labels: [
    ["Charles River", -943, -215, "water"],
    ["Esplanade", -651, 94],
    ["Beacon St", -488, -599],
    ["Marlborough St", -395, 75],
    ["Commonwealth Ave", -278, -420],
    ["Newbury St", -161, -650],
    ["Boylston St", -66, -329],
    ["Copley Square", -9, 8],
    ["Prudential Center", 92, -553],
    ["Hatch Shell", -690, 490],
    ["Harvard Bridge", -923, -952],
  ],
  lawnCare: 0.52,
  frontage: {
    planting: { hedgeChance: 0.76, spireChance: 0.34 },
    lanternChance: 0.82,
    courts: {
      walk: 2.2,
      depth: 1.54,
      gardenDepth: 4.35,
      highStoopChance: 0.81,
      treeChance: 0.66,
      bedChance: 0.87,
      fenceChance: 0.63,
      dropChance: 0.42,
    },
    orielChance: 0.74,
    windowInset: 0.31,
    sashColors: [0x35332d, 0x493731, 0xb7ac96, 0x233732],
    bricks: [0x904639, 0x9c503b, 0x794032, 0xb06348, 0x874737],
    bayWidth: 3.15,
    stoneBayWidth: 4.4,
    floorHeight: 4,
  },
  sections: [
    { id: "river-park-turf", area: corridor(-1550, -560), lawnCare: 0.22 },
    concertLawn,
    // Preserve the clear pedestrian approach to the glass pavilion.
    {
      id: "boylston-arcade",
      area: [
        [
          [
            [-59, -513],
            [-50, -513],
            [-50, -504],
            [-59, -504],
          ],
        ],
      ],
      parkTrees: false,
    },
    {
      id: "marlborough",
      area: corridor(-416, -372),
      paving: "brick",
      frontage: { rowhouse: { mansardChance: 0.62, copper: 0x5c8073, stone: 0xaf8468 } },
    },
    {
      id: "beacon",
      area: corridor(-510, -466),
      paving: "brick",
      frontage: { rowhouse: { mansardChance: 0.46, copper: 0x444d4c, stone: 0xc5ab8f } },
    },
    {
      id: "newbury",
      area: [...corridor(-184, -170.6), ...corridor(-151.4, -139)],
      paving: "brick",
      frontage: {
        restaurantChance: 0.38,
        displayBayChance: 0.72,
        orielChance: 0.91,
        bricks: [0xb25d40, 0x9f4231, 0xac5038, 0x843f33, 0xbd7350],
        rowhouse: { mansardChance: 0.28, copper: 0x4b675e, stone: 0xb69a79 },
      },
    },
    { id: "newbury-guest-house", area: { ids: ["B018029"] }, frontage: { patioStyle: "terrace" } },
    { id: "newbury-brasserie", area: { ids: ["B016301"] }, frontage: { patioStyle: "brasserie" } },
    {
      id: "boylston-shops",
      area: corridor(-92, -40),
      frontage: { restaurantChance: 0.22, displayBayChance: 0.16 },
    },
    { id: "copley-square", area: { plazaAt: [-9, 8] }, paving: "pavers" },
    // Keep the view from Dartmouth to the west portals open between the lawns.
    {
      id: "trinity-approach",
      area: [
        [
          [
            [-19, -30],
            [5, -30],
            [12, 68],
            [-14, 68],
          ],
        ],
      ],
      parkTrees: false,
    },
  ],
  landmarks: [
    ...copley,
    ...churches,
    ...turnpike,
    prudential,
    {
      id: "prudential-center",
      name: "Shops at Prudential Center",
      anchor: [110, -523],
      viewDistance: 540,
      sites: [
        [-52.2, -501.2],
        [-52.2, -513.5],
        [270.45, -556.45],
        [270.45, -545.8],
        [268.98, -557.2],
        [268.98, -545.05],
      ].map(([x, z]) => ({ kind: "planter", x, z, radius: 0 })),
      podium: {
        buildings: { B014343: 30, B014350: 50, B014349: 42, B014346: 32, B014352: 41 },
        draw: arcade(mallFinish, entranceBarriers),
      },
      support(x, z) {
        if (entranceBarriers.some((blocked) => blocked(x, z))) return null;
      },
      asset(batch, { panes }) {
        for (const entry of entrances) portal(batch, entry, mallFinish, panes);
      },
    },
    hatch,
    harvard,
  ],
  groveSeed: "Esplanade grove",
  distantScenery: (x) => x < -960,
  waterfront: {
    // Keep the Copley fountain separate from the Charles and lagoon.
    reflective: ([outer]) => outer.every(([x]) => x <= -500),
    visible: (x) => x < -385,
    level: -0.54,
    shoreBounds: [-1536, -1344, -512, 704],
    exposureAxis: [1, 0],
    shelteredRange: [-747, -679],
  },
};
