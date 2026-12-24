import { sweeney } from "./sweeney.ts";
import { playground, outfield } from "./playground.ts";
import { basilica } from "./basilica.ts";
import { fitzgerald, summit } from "./fitzgerald.ts";
import { circle, shoppingCenter } from "./brigham.ts";
import { streetTracks } from "./huntington.ts";
import rail from "../../../data/mission-hill/rail.json" with { type: "json" };
import boundary from "../../../data/mission-hill/boundary.json" with { type: "json" };
import houses from "../../../data/mission-hill/houses.json" with { type: "json" };
import type { Point } from "../../generation/geography.ts";
import type { LocalProfile } from "../../generation/neighborhood.ts";
import { lightRail } from "../../streets/lightRail.ts";
import { green } from "../transit.ts";
import { profile as fenway } from "../fenway/profile.ts";

export const walk = boundary as Point[];
export const homes = houses;
const stops: [string, [number, number], [number, number][]][] = [
  [
    "Museum of Fine Arts",
    [111, 205],
    [
      [78, 109],
      [212, 232],
    ],
  ],
  [
    "Longwood Medical Area",
    [96, 184],
    [
      [72, 97],
      [187, 221],
      [268, 298],
    ],
  ],
  [
    "Brigham Circle",
    [250, 349],
    [
      [134, 170],
      [351, 379],
    ],
  ],
];
export const profile: LocalProfile = {
  name: "Mission Hill",
  area: [[walk]],
  frontage: {
    ...fenway.frontage,
    courts: undefined,
    levelFloors: true,
    counterPanels: [0, 2, 3, 4, 5, 8, 9, 25, 27, 28, 29, 31],
    retailAxis: [
      [855, -2742],
      [922, -2670],
      [1088, -2508],
      [1166, -2426],
      [1246, -2330],
      [1290, -2264],
      [1348, -2165],
    ],
  },
  labels: [
    [sweeney.name, ...sweeney.anchor],
    ["McLaughlin Playground", 1492, -2820],
    ["Fitzgerald Park", 1074, -2704],
    ["Mission Church", 1098, -2468],
    ["Mission Hill Playground", 1093, -2397],
    ["Wentworth", 869, -2031],
    ["Brigham Circle", 849, -2764],
    ["Tremont St", 1080, -2516],
    ["Mission Hill", 1205, -2900],
    ["Hillside St", 1124, -2940],
    ["Calumet St", 1220, -2754],
    ["Parker Hill Ave", 1345, -2896],
    ["Roxbury Crossing", 1330, -2188],
  ],
  stairSigns: { "469231857": fenway.panels!.length + stops.length },
  panels: [
    ...stops.map(([name]): [string, string, string] => [name.toUpperCase(), green, "#ffffff"]),
    ["M c L A U G H L I N", "#383734", "#eee6cd", "bold 24px Georgia"],
    ["P L A Y G R O U N D", "#383734", "#eee6cd", "bold 24px Georgia"],
    ["STOP & SHOP", "#923f34", "#ffffff"],
    ["ROXBURY PUDDINGSTONE", "#e4dfc5", "#363633", "bold 22px Georgia"],
    ["Kevin W. Fitzgerald Park", "#202528", "#f1d298", "italic bold 24px Georgia"],
  ],
  sections: [
    summit,
    {
      id: "tremont-retail",
      area: { ids: ["B029964", "B032570", "B030559", "B030560", "B030842", "B030518"] },
      frontage: { streetRetail: true },
    },
    outfield,
    {
      id: "brigham-hospital",
      area: [
        [
          [
            [450, -2945],
            [750, -2945],
            [757, -2680],
            [450, -2680],
          ],
        ],
      ],
      wholeBuildings: true,
      frontage: {
        levelFloors: true,
        bricks: [0xc8b89d, 0xc5bdad],
        floorHeight: 3.76,
        bayWidth: 3.25,
        curtainAbove: Infinity,
      },
    },
    {
      id: "pontiac-row",
      area: { ids: ["B030926", "B030927", "B030928"] },
      frontage: { bricks: [0xaa5744], sashColors: [0xe1d8cc], orielChance: 0 },
    },
    {
      id: "brigham-shops",
      area: { ids: ["B030561", "B030562", "B030577", "B031094"] },
      frontage: { facade: "commercial" },
    },
    {
      id: "one-brigham",
      area: { ids: ["B030883", "B030883-346608", "B030883-374118", "B030883-300619"] },
      frontage: { draw: shoppingCenter(fenway.panels!.length + stops.length + 2) },
    },
  ],
  landmarks: [
    sweeney,
    circle,
    basilica,
    playground,
    fitzgerald(fenway.panels!.length + stops.length + 4),
    ...streetTracks,
    ...stops.map(([name, platform, crossings], i) =>
      lightRail({
        id: "huntington-" + i,
        name,
        start: rail[i] as Point,
        end: rail[i + 1] as Point,
        platform,
        crossings,
        walks: crossings.map(([a]) => [a + 3, 0]),
        panel: fenway.panels!.length + i,
        incline: 0,
        canopy: 0x993e32,
        verge: [4.53, 6.7],
        dividedEdge: 14.5,
        color: green,
      }),
    ),
  ],
};
