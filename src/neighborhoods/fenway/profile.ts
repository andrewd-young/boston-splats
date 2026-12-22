import { lightRail } from "../../streets/lightRail.ts";
import type { Neighborhood } from "../../generation/neighborhood.ts";
import { profile as base } from "../back-bay/profile.ts";
import { sciencePlaza } from "./plaza.ts";

export const profile: Neighborhood = {
  ...base,
  bounds: [-1308, -1510, 752, 594],
  extent: [-1600, -1650, 825, 740],
  // Keep the new map corners outside the street survey off limits.
  walkable: (x, z) =>
    (z >= -1240 || (x > 140 && z >= -1190 - 0.72 * x)) && (x <= 654 || z < -980 - (x - 654)),
  name: "Back Bay & East Fenway",
  panels: [
    ["DUMPLING HOUSE", "#271f20", "#ff7449"],
    ["PHO & BASIL", "#ece6d8", "#322218"],
    ["KITCHEN 181", "#171817", "#fffafa"],
    ["MARKET", "#172727", "#ffd899"],
    ["COFFEE", "#4d4643", "#ffa054"],
    ["NOODLE BAR", "#832d2a", "#fff3dc"],
    ["Berklee", "#991c37", "#fff8ee"],
    ["NORTHEASTERN UNIVERSITY", "#006b48", "#ffffff"],
  ],
  labels: [
    ...base.labels,
    ["Mass Ave", 88, -952],
    ["East Fenway", 269, -1190],
    ["Northeastern", 663, -1330],
    ["Science Plaza", 349, -750],
    ["Huntington Ave", 548, -1010],
  ],
  landmarks: [
    ...(base.landmarks ?? []),
    sciencePlaza,
    lightRail({
      id: "huntington-e",
      name: "Northeastern University",
      start: [600, -1150],
      end: [662, -1555],
      incline: 141,
      crossings: [
        [150, 166],
        [309, 326],
      ],
      platform: [168, 305],
      panel: 7,
    }),
  ],
  sections: [
    ...(base.sections ?? []),
    {
      id: "east-fenway",
      area: [
        [
          [
            [-60, -950],
            [-60, -1560],
            [790, -1560],
            [690, -850],
            [488, -902],
            [397, -948],
          ],
        ],
      ],
      frontage: {
        courts: undefined,
        orielChance: 0.34,
        curtainAbove: 45,
        bricks: [0x894733, 0x804635, 0x9b523e, 0xa16449, 0xb78961],
        floorHeight: 3.55,
        bayWidth: 2.76,
      },
    },
    {
      id: "mass-ave-retail",
      area: [
        [
          [
            [-83, -980],
            [381, -980],
            [381, -925],
            [-83, -925],
          ],
        ],
      ],
      frontage: {
        courts: undefined,
        orielChance: 0,
        facade: "commercial",
        floorHeight: 4.3,
        bayWidth: 3.55,
        bricks: [0xbeb196, 0xbab5a6, 0xb28265, 0x874736, 0xe0d6c3],
      },
    },
    {
      id: "music-campus",
      area: [
        [
          [
            [12, -978],
            [104, -978],
            [104, -923],
            [12, -923],
          ],
        ],
      ],
      frontage: { banner: 6, bricks: [0xd5c9ae, 0xd0c2ad] },
    },
    {
      id: "huntington-campus",
      area: [
        [
          [
            [610, -1560],
            [790, -1560],
            [790, -1110],
            [580, -1080],
          ],
        ],
      ],
      frontage: {
        courts: undefined,
        orielChance: 0,
        stoneBayWidth: 3.2,
        floorHeight: 4.1,
        facade: "stone",
      },
    },
    {
      id: "science-plaza",
      area: { plazaAt: [335, -745] },
      paving: "pavers",
    },
  ],
};
