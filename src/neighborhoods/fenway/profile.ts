import { clemente } from "./clemente.ts";
import { gatehouses } from "./gatehouses.ts";
import { fensLandmarks } from "./fens.ts";
import { museum } from "./museum.ts";
import { precast } from "../../buildings/precast.ts";
import approaches from "../../../data/fenway/approaches.json" with { type: "json" };
import { scienceGarden } from "./scienceGarden.ts";
import { railCut } from "./railCut.ts";
import { westVillage, links } from "./westVillage.ts";
import { labs } from "./labs.ts";
import type { Point } from "../../generation/geography.ts";
import { institutional } from "../../buildings/institutional.ts";
import { westland } from "./westland.ts";
import { green, portal } from "../transit.ts";
import { boulevard, underpass } from "../../streets/corridor.ts";
import { campusWings, quad } from "./quad.ts";
import { lightRail } from "../../streets/lightRail.ts";
import type { LocalProfile } from "../../generation/neighborhood.ts";

import { sciencePlaza } from "./plaza.ts";

export const fensWalk: Point[] = [
  [-160, -1250],
  [-40, -1200],
  [220, -1215],
  [455, -1410],
  [555, -1550],
  [561, -1780],
  [656, -1810],
  [656, -2050],
  [564, -2080],
  [375, -2230],
  [280, -2325],
  [-60, -2325],
  [-65, -2140],
  [203, -2100],
  [204, -1710],
  [90, -1650],
  [-140, -1520],
];
export const campusWalk: Point[] = [
  [520, -1500],
  // Overlap the Fens across the museum grounds and Forsyth Way.
  [555, -1780],
  [615, -1835],
  [858, -1835],
  [1065, -1650],
  [1240, -1590],
  [1182, -1320],
  [1050, -866],
  [928, -778],
  [700, -778],
  [668, -855],
  [599, -1030],
];
// Southern edge follows Columbus Avenue from Ruggles to Carter Fields.
// LightView is the one residential tower across the street with campus styling.
const columbus: Point[] = [
  [1122, -1480],
  [1067, -1365],
  [935, -1005],
  [889, -912],
];
const lightView: Point[] = [
  [1002, -1162],
  [1014, -1174],
  [1045, -1168],
  [1054, -1188],
  [1091, -1185],
  [1084, -1132],
];
const village = new Set([
  "NR11777451",
  "NR11777452",
  "NW29842451",
  "NW29621703",
  "NW29611936",
  "NW240326472",
  "NW87905237",
  "NW87905235",
]);

const academic = institutional({
  // Narrow stacked lights at the campus crossing by Forsyth.
  verticalBays: ["Fa4480b3933", "F3ddbcb7643"],
  brick: 0xe5decb,
  trim: 0xd1cbbf,
  sash: 0x425052,
  pitch: 4.65,
  storey: 4.1,
});
export const profile = {
  name: "East Fenway",
  area: [
    [
      [
        [-60, -950],
        [-60, -1560],
        [550, -1560],
        [595, -1880],
        [875, -1880],
        [1080, -1690],
        [1280, -1620],
        [1220, -1310],
        [1100, -810],
        [935, -708],
        [675, -710],
        [488, -902],
        [397, -948],
      ],
    ],
  ],
  lawnCare: 0.68,
  frontage: {
    planting: { hedgeChance: 0.36, spireChance: 0.6 },
    lanternChance: 0.43,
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
    windowInset: 0.295,
    sashColors: [0x263332, 0x413833, 0xd1c4a5, 0x29342f],
    bricks: [
      0x894733, 0x804635, 0x9b523e, 0xa16449, 0xba6950, 0x73372e, 0x9c4937, 0xd7b387, 0xefd8b2,
      0xe5ddcb,
    ],
    floorHeight: 3.55,
    bayWidth: 2.76,
    stoneBayWidth: 3.4,
  },

  shopSigns: {
    generic: [0, 2, 3, 4, 5, 8, 9, 25, 26, 27, 28, 29, 30, 31],
    designs: {
      0: { form: "diner" },
      2: { form: "diner" },
      4: { form: "cafe" },
      5: { form: "diner" },
      8: { form: "diner" },
      9: { form: "cafe" },
      15: { form: "cafe" },
      25: { form: "diner" },
      27: { form: "cafe" },
      28: { form: "diner" },
      29: { form: "diner" },
      31: { form: "cafe" },
    },
    addresses: [
      { at: [109, -966], panel: 18, design: { form: "diner" } },
      { at: [102, -966], panel: 1, design: { form: "marquee", neighbor: 19, billboard: 0 } },
      { at: [94, -965], panel: 20, design: { form: "marquee", billboard: 1 } },
      { at: [88, -965], panel: 21, design: { form: "diner" } },
      { at: [-51, -1001], panel: 22, design: { form: "blade" } },
      { at: [-51, -1011], panel: 23, design: { form: "tiles" } },
      { at: [-51, -1020], panel: 24, design: { form: "cafe" } },
      { at: [529, -912], panel: 15 },
    ],
  },
  railStops: [
    "Copley",
    "Prudential",
    "Symphony",
    "Northeastern University",
    "Museum of Fine Arts",
    "Longwood Medical Area",
    "Brigham Circle",
  ],
  panels: [
    ["DUMPLINGS", "#271f20", "#ff7449"],
    ["Pho Basil", "#f6de98", "#40221c", "italic bold 25px Georgia"],
    ["KITCHEN", "#171817", "#fffafa"],
    ["MARKET", "#172727", "#ffd899"],
    ["COFFEE", "#4d4643", "#ffa054"],
    ["NOODLE BAR", "#832d2a", "#fff3dc"],
    ["Berklee", "#991c37", "#fff8ee"],
    ["NORTHEASTERN UNIVERSITY", "#006b48", "#ffffff"],
    ["PIZZA", "#762b23", "#f8e5c4"],
    ["BAKERY", "#243844", "#f9eee3"],
    ["NORTHEASTERN", "#814634", "#e8c895"],
    ["N O R T H E A S T E R N       U N I V E R S I T Y", "#eeeae2", "#363d42"],
    ["WHOLE FOODS", "#254739", "#fffceb"],
    ["N", "#9e2038", "#fff2df"],
    ["UNIVERSITY", "#814634", "#e8c895"],
    ["CAFFÉ BENE", "#37291f", "#f6d9b3"],
    ["M U S E U M   O F   F I N E   A R T S", "#cfc5b5", "#514634"],
    ["M F A   B O S T O N", "#952538", "#fff4dc"],
    ["Dumpling PALACE", "#332831", "#ffc93e", "bold 24px Georgia"],
    ["Supreme Pizza", "#251f22", "#f4494f", "italic bold 26px Georgia"],
    ["HAJU Kitchen", "#24201f", "#fff5df", "24px Georgia"],
    ["Shin Hakata Ramen", "#5f382a", "#ffb594", "italic bold 24px Georgia"],
    ["TACO BELL", "#2b2831", "#faf7ed"],
    ["BOOKS + MUSIC", "#425d39", "#f4eedb", "24px Georgia"],
    ["PAVEMENT COFFEEHOUSE", "#40272b", "#ffefcf"],
    ["CANTINA", "#833d32", "#f2d3a5"],
    ["Vinyl Exchange", "#223447", "#faf4ce", "italic 26px Georgia"],
    ["ROASTERS", "#243736", "#fbefd8"],
    ["The Noodle Bar", "#f2ce7b", "#602820", "bold 24px Georgia"],
    ["DELI & GRILL", "#642628", "#ffeecc"],
    ["Studio 18", "#252321", "#f8efdd", "24px Georgia"],
    ["BOSTON BAGELS", "#263e52", "#fceccb"],
    ["SHATTUCK VISITOR CENTER", "#25463b", "#f1eacf", "23px Georgia"],
    ["ROBERTO CLEMENTE FIELD", "#1d3348", "#eeeeea"],
    ["VIETNAM   1962 – 1975", "#c7bdae", "#433e36", "23px Georgia"],
    ["KOREA   1950 – 1953", "#c7bdae", "#433e36", "23px Georgia"],
  ],
  labels: [
    ["Back Bay Fens", 197, -1580],
    ["Victory Gardens", 0, -1450],
    ["Kelleher Rose Garden", 309, -1710],
    ["Japanese Temple Bell", 386, -1679],
    ["Veterans Memorial", 290, -1633],
    ["Muddy River", 396, -1800, "water"],
    ["Clemente Field", 350, -1950],
    ["Shattuck Visitor Center", 404, -1539],
    ["Mass Ave", 88, -952],
    ["East Fenway", 269, -1190],
    ["Westland Ave", 338, -1058],
    ["Hemenway St", 354, -1331],
    ["Museum of Fine Arts", 618, -1741],
    ["Northeastern", 681, -1300],
    ["West Village", 820, -1693],
    ["Snell Library", 850, -1300],
    ["Centennial Common", 917, -1553],
    ["LightView", 1053, -1162],
    ["Carter Fields", 859, -1024],
    ["Ruggles", 1006, -1501],
    ["ISEC", 958, -1250],
    ["EXP", 1009, -1333],
    ["International Village", 1161, -1518],
    ["Science Plaza", 349, -750],
    ["Huntington Ave", 548, -1010],
    ["Symphony", 465, -867],
  ],
  crosswalks: approaches as [Point, Point][],
  landmarks: [
    ...fensLandmarks,
    ...gatehouses,
    clemente,
    museum,
    sciencePlaza,
    ...westland,
    quad,
    campusWings,
    links,
    ...labs,
    scienceGarden,
    railCut,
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
      dividedEdge: 21,
      crossings: [[32, 55]],
    }),
    lightRail({
      canopy: 0x993e32,
      verge: [4.53, 7.15],
      dividedEdge: 19.5,
      busBike: { width: 3.35 },
      banner: 13,
      id: "huntington-e",
      name: "Northeastern University",
      start: portal,
      color: green,
      end: [704, -1830],
      incline: 141,
      crossings: [
        [151, 169],
        [298, 335],
        [467, 519],
      ],
      // OSM pedestrian ways 1285054060, 1285054059 and 1285054058.
      // The central opening at Forsyth carries vehicles between two walks.
      walks: [
        [160.4, 0.34],
        [302.5, -0.2],
        [331.3, -0.11],
        // Forsyth Way to Parker Street, OSM 1285054056.
        [508, -1],
      ],
      platform: [169, 297],
      panel: 7,
    }),
  ],
  sections: [
    {
      id: "museum-approach",
      area: [
        [
          [
            [622, -1749],
            [674, -1742],
            [672, -1727],
            [620, -1734],
          ],
        ],
      ],
      parkTrees: false,
    },
    {
      id: "huntington-through-walk",
      area: [
        [
          [
            [456, -938],
            [513, -914],
            [611, -1079],
            [637, -1225],
            [561, -1236],
            [526, -1053],
          ],
        ],
      ],
      frontage: { courts: undefined },
    },
    {
      id: "symphony-halls",
      area: { ids: ["B014401", "B014573", "B014574", "B015063"] },
      frontage: {
        courts: undefined,
        orielChance: 0,
        draw: institutional({
          brick: 0x904834,
          trim: 0xe1d3b7,
          sash: 0x343632,
          pitch: 4.25,
          storey: 4.5,
          arches: ["B014401", "B014573"],
          red: ["B014401", "B015063"],
          redBrick: 0x8d3d2a,
        }),
      },
    },
    {
      id: "symphony-plaza-apartments",
      area: { ids: ["B015058", "B015059", "B015067"] },
      frontage: {
        courts: undefined,
        facade: "commercial",
        curtainAbove: undefined,
        signSpacing: 14,
        draw: precast({ axis: [0.884, 0.467], floors: 14, panel: 0xdad6c9, frameColor: 0x616669 }),
      },
    },
    {
      id: "huntington-tower",
      area: { ids: ["B015064", "B015065"] },
      frontage: {
        curtainAbove: 35,
        courts: undefined,
        orielChance: 0,
        apartment: false,
        floorHeight: 3.38,
      },
    },
    // Brick walks alongside the reservation. Road, lawn and path masks
    // trim this band to the actual curb and landscaped quad approaches.
    {
      id: "campus-sidewalks",
      area: [
        [
          [
            [576, -1155],
            [624, -1146],
            [685, -1549],
            [638, -1556],
          ],
        ],
      ],
      paving: "brick",
    },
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
      id: "music-shops",
      area: [
        [
          [
            [-54, -980],
            [-49, -980],
            [-49, -1074],
            [-54, -1074],
          ],
        ],
      ],
      frontage: {
        facade: "commercial",
        joinFronts: true,
        courts: undefined,
        apartment: false,
        floorHeight: 4.65,
        bayWidth: 3.2,
        bricks: [0xac5c42, 0xc28761, 0x913c2d, 0xc2ae95],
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
    // Retain the original Huntington stone fronts, including the apartment
    // row opposite Krentzman. Only whole campus lots below get a hall builder.
    {
      id: "huntington-stone",
      area: [
        [
          [
            [610, -1560],
            [550, -1560],
            [595, -1880],
            [875, -1880],
            [1080, -1690],
            ...columbus,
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
      id: "science-walks",
      area: [
        [
          [
            [917, -1304],
            [977, -1360],
            [1042, -1296],
            [1010, -1220],
            [942, -1210],
          ],
        ],
      ],
      paving: "pavers",
    },
    {
      id: "centennial-walks",
      area: [
        [
          [
            [875, -1586],
            [937, -1610],
            [997, -1540],
            [956, -1480],
            [891, -1505],
          ],
        ],
      ],
      paving: "brick",
    },
    {
      id: "village-walks",
      area: [
        [
          [
            [685, -1555],
            [707, -1738],
            [840, -1782],
            [986, -1646],
            [928, -1518],
            [800, -1490],
          ],
        ],
      ],
      paving: "brick",
    },
    {
      id: "huntington-campus",
      lawnCare: 0.94,
      // Keep the open quad lawn. Mix the broader crowns documented along
      // Forsyth with slender runs at tight curbs and smaller court trees.
      treeMix: {
        street: ["fastigiate", "oval", "vase"],
        lawn: ["round", "oval", "vase", "column", "fastigiate"],
        courtSpacing: 9,
      },
      wholeBuildings: true,
      area: [
        [
          [
            [656, -1560],
            [550, -1560],
            [595, -1880],
            [875, -1880],
            [1080, -1690],
            ...columbus,
            [790, -1080],
            [605, -1080],
            [616, -1150],
          ],
        ],
        [lightView],
      ],
      frontage: {
        courts: undefined,
        apartment: false,
        facade: "stone",
        orielChance: 0,
        curtainAbove: undefined,
        draw: (batch, wall, near) =>
          (village.has(wall.id) ? westVillage : academic)(batch, wall, near),
      },
    },
    {
      id: "residence-halls",
      treeMix: { street: ["fastigiate", "oval", "round"], lawn: ["round", "oval", "vase"] },
      wholeBuildings: true,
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
        [
          [
            [535, -1464],
            [642, -1464],
            [617, -1310],
            [538, -1310],
          ],
        ],
        [
          [
            [574, -1560],
            [644, -1560],
            [634, -1464],
            [593, -1464],
          ],
        ],
      ],
      frontage: {
        apartment: false,
        courts: undefined,
        orielChance: 0,
        curtainAbove: undefined,
        facade: undefined,
        draw: institutional({
          brick: 0xd6bda0,
          trim: 0xd7cebc,
          sash: 0x3a4042,
          pitch: 3.58,
          storey: 3.5,
          arches: ["Fa556415860", "F0e722f1217"],
          red: ["Fdb654f5710", "Fa2dd757232", "F898d7bba78"],
          redBrick: 0x995641,
        }),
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
