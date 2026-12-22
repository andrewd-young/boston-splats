import { westland } from "./westland.ts";
import { green, portal } from "../transit.ts";
import { boulevard, underpass } from "../../streets/corridor.ts";
import { campusWings, quad } from "./quad.ts";
import { lightRail } from "../../streets/lightRail.ts";
import type { LocalProfile } from "../../generation/neighborhood.ts";

import { sciencePlaza } from "./plaza.ts";

export const profile = {
  name: "East Fenway",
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
    courts: {
      walk: 1.95,
      depth: 1.05,
      gardenDepth: 2.3,
      bedChance: 0.52,
      fenceChance: 0.68,
      treeChance: 0,
      dropChance: 0,
    },
    apartment: true,
    orielChance: 0.7,
    curtainAbove: 45,
    bricks: [
      0x894733, 0x804635, 0x9b523e, 0xa16449, 0xba6950, 0x73372e, 0x9c4937, 0xd7b387, 0xefd8b2,
      0xe5ddcb,
    ],
    floorHeight: 3.55,
    bayWidth: 2.76,
    stoneBayWidth: 3.4,
  },

  shopSigns: { generic: [0, 2, 3, 4, 5, 8, 9], addresses: [{ at: [106, -965], panel: 1 }] },
  panels: [
    ["DUMPLINGS", "#271f20", "#ff7449"],
    ["PHO BASIL", "#ece6d8", "#322218"],
    ["KITCHEN", "#171817", "#fffafa"],
    ["MARKET", "#172727", "#ffd899"],
    ["COFFEE", "#4d4643", "#ffa054"],
    ["NOODLE BAR", "#832d2a", "#fff3dc"],
    ["Berklee", "#991c37", "#fff8ee"],
    ["NORTHEASTERN UNIVERSITY", "#006b48", "#ffffff"],
    ["PIZZA", "#762b23", "#f8e5c4"],
    ["BAKERY", "#243844", "#f9eee3"],
    ["NORTHEASTERN      UNIVERSITY", "#814634", "#e8c895"],
    ["N O R T H E A S T E R N       U N I V E R S I T Y", "#eeeae2", "#363d42"],
    ["WHOLE FOODS", "#254739", "#fffceb"],
  ],
  labels: [
    ["Mass Ave", 88, -952],
    ["East Fenway", 269, -1190],
    ["Westland Ave", 338, -1058],
    ["Hemenway St", 354, -1331],
    ["Northeastern", 681, -1300],
    ["Science Plaza", 349, -750],
    ["Huntington Ave", 548, -1010],
    ["Symphony", 465, -867],
  ],
  crosswalks: [
    [
      [2, -961.5],
      [2, -943],
    ],
    [
      [20, -961.5],
      [20, -943],
    ],
    [
      [83, -961.5],
      [83, -943],
    ],
    [
      [140, -961],
      [140, -943],
    ],
    [
      [159, -961],
      [159, -943],
    ],
    [
      [388, -958],
      [388, -940],
    ],
  ],
  landmarks: [
    sciencePlaza,
    ...westland,
    quad,
    campusWings,
    underpass({
      id: "symphony-underpass",
      name: "Symphony underpass",
      start: [418, -782],
      end: [552, -1037],
      depth: 5.5,
      halfWidth: 6,
      deck: [122, 161],
      verge: [6.5, 9.2],
    }),
    boulevard({
      id: "huntington-mall",
      name: "Huntington median",
      start: [553, -1040],
      end: portal,
      verge: [0, 3.5],
      crossings: [[32, 55]],
    }),
    lightRail({
      verge: [4.53, 7.15],
      busBike: { width: 3.35, edge: 18.5 },
      id: "huntington-e",
      name: "Northeastern University",
      start: portal,
      color: green,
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
    // Keep a view from Edgerly to the market doors. Leave the mature canopy
    // on the Westland side of the island and along Burbank.
    {
      id: "market-approach",
      area: [
        [
          [
            [298, -1046],
            [319, -1046],
            [319, -1027],
            [298, -1027],
          ],
        ],
        [
          [
            [329, -1037],
            [346, -1037],
            [346, -1025],
            [329, -1025],
          ],
        ],
      ],
      parkTrees: false,
    },
    { id: "dickson-walk", area: { plazaAt: [336, -1034] }, paving: "brick" },
    { id: "quad-walks", area: { plazaAt: [680, -1300] }, paving: "brick" },
    {
      id: "stoneholm",
      area: [
        [
          [
            [51, -1011],
            [95, -1118],
            [150, -1103],
            [98, -992],
          ],
        ],
      ],
      frontage: { bricks: [0xe2c9a5, 0xf5e7cc, 0xba7957, 0xd7b186, 0x994f3b], orielChance: 0.83 },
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
        apartment: false,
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
        apartment: false,
      },
    },
    {
      id: "residence-halls",
      area: [
        [
          [
            [386, -1358],
            [514, -1473],
            [535, -1322],
            [495, -1128],
            [464, -1142],
          ],
        ],
      ],
      frontage: {
        apartment: false,
        orielChance: 0,
        bricks: [0x874436, 0xa05740, 0x97533c],
        floorHeight: 3.35,
        bayWidth: 3.15,
      },
    },
    {
      id: "recreation-center",
      area: [
        [
          [
            [567, -1457],
            [630, -1457],
            [609, -1316],
            [564, -1316],
          ],
        ],
      ],
      frontage: {
        apartment: false,
        courts: undefined,
        orielChance: 0,
        curtainAbove: 9,
        facade: "stone",
        stoneBayWidth: 3.4,
        floorHeight: 4.25,
      },
    },
    {
      id: "westland-corner",
      area: [
        [
          [
            [383, -989],
            [403, -1002],
            [415, -985],
            [402, -961],
          ],
        ],
      ],
      frontage: {
        facade: "commercial",
        apartment: true,
        orielChance: 1,
        bricks: [0x903f2d, 0x844638],
        floorHeight: 3.6,
        bayWidth: 3.25,
        courts: undefined,
      },
    },
    {
      id: "science-plaza",
      area: { plazaAt: [335, -745] },
      paving: "pavers",
    },
  ],
} satisfies LocalProfile;
