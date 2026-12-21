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
    ["Copley Square", 0, 55],
    ["Prudential", 216, -460],
  ],
  frontage: {
    orielChance: 0.74,
    bricks: [0x904639, 0x9c503b, 0x794032, 0xb06348, 0x874737],
    bayWidth: 3.15,
    stoneBayWidth: 4.4,
    floorHeight: 4,
  },
  // Newbury Street
  brickPaving: [
    [
      [
        [-184, -1400],
        [-139, -1400],
        [-139, 740],
        [-184, 740],
      ],
    ],
  ],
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
