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

export const profile: Neighborhood = {
  name: "Back Bay",
  start: { x: -167.2, z: -103, yaw: 0.018, pitch: 0.09 },
  bounds: [-1308, -1240, 654, 594],
  extent: [-1600, -1400, 740, 740],
  labels: [
    ["Charles River", -943, -215, "water"],
    ["Esplanade", -651, 94],
    ["Beacon St", -488, -599],
    ["Marlborough St", -395, 75],
    ["Commonwealth Ave", -278, -420],
    ["Newbury St", -161, -650],
    ["Boylston St", -66, -329],
    ["Copley Square", -9, 8],
    ["Prudential", 92, -553],
    ["Hatch Shell", -690, 490],
    ["Harvard Bridge", -923, -952],
  ],
  frontage: {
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
    bricks: [0x904639, 0x9c503b, 0x794032, 0xb06348, 0x874737],
    bayWidth: 3.15,
    stoneBayWidth: 4.4,
    floorHeight: 4,
  },
  sections: [
    concertLawn,
    { id: "marlborough", area: corridor(-416, -372), paving: "brick" },
    { id: "beacon", area: corridor(-510, -466), paving: "brick" },
    {
      id: "newbury",
      area: [...corridor(-184, -170.6), ...corridor(-151.4, -139)],
      paving: "brick",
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
  landmarks: [...copley, prudential, hatch, harvard],
  groveSeed: "Esplanade grove",
  distantScenery: (x) => x < -960,
  waterfront: {
    // Keep the Copley fountain separate from the Charles and lagoon.
    reflective: ([outer]) => outer.every(([x]) => x <= -500),
    visible: (x) => x < -385,
    preloadTimber: (x) => x < -480,
    level: -0.54,
    shoreBounds: [-1536, -1344, -512, 704],
    exposureAxis: [1, 0],
    shelteredRange: [-747, -679],
  },
};
