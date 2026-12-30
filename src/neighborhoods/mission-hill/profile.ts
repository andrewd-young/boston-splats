import { missionPark, towerFrontage, towerIds } from "./missionPark.ts";
import { parklet } from "./parklet.ts";
import survey from "../../../data/mission-hill/storefronts.json" with { type: "json" };
import { clinic } from "./clinic.ts";
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };
import { sweeney } from "./sweeney.ts";
import { playground, outfield } from "./playground.ts";
import { tavern, tavernId } from "./tavern.ts";
import { basilica } from "./basilica.ts";
import { fitzgerald, summit } from "./fitzgerald.ts";
import { circle, shoppingCenter } from "./brigham.ts";
import boundary from "../../../data/mission-hill/boundary.json" with { type: "json" };
import houses from "../../../data/mission-hill/houses.json" with { type: "json" };
import households from "../../../data/mission-hill/households.json" with { type: "json" };
import roofs from "../../../data/mission-hill/roofs.json" with { type: "json" };
import type { Home } from "../../buildings/decker.ts";
import type { Assessed } from "../../interiors/homes.ts";
import type { Point } from "../../generation/geography.ts";
import type { LocalProfile } from "../../generation/neighborhood.ts";
import { reservation, streetTracks } from "../huntington.ts";
import { green } from "../transit.ts";
import { profile as fenway } from "../fenway/profile.ts";

export const walk = boundary as Point[];
const assessed: Record<string, Assessed> = households;
type Section = { form: string; height: number; slope?: number };
const surveys: Record<string, Section & { sections?: Section[]; raised?: string }> = roofs;

// Sections are ordered by area. A high, small return need not be the main ridge.
function roofSurvey(id: string, home: Home) {
  const roof = surveys[id];
  if (!roof) return;
  if (home.raised) return roof.form === "split" && roof.raised === "rear" ? roof : undefined;
  const main = roof.sections?.[0] ?? roof;
  if (home.roof === "F") return main.form === "flat" ? main : undefined;
  if (
    (home.roof === "G" || home.roof === "H") &&
    ["gable", "hip", "cross-gable", "half-hip"].includes(main.form)
  )
    return main;
}

export const homes: Record<string, Home> = Object.fromEntries(
  Object.entries(houses)
    .filter(([id]) => id !== tavernId)
    .map(([id, home]) => [
      id,
      { ...home, assessed: assessed[id], roofSurvey: roofSurvey(id, home) },
    ]),
);
const { brigham } = landmarks;
const stations = ["Museum of Fine Arts", "Longwood Medical Area", "Brigham Circle"];
type Panels = NonNullable<LocalProfile["panels"]>;
const panels: Panels = [
  ...stations.map((name): [string, string, string] => [name.toUpperCase(), green, "#ffffff"]),
  ["M c L A U G H L I N", "#383734", "#eee6cd", "bold 24px Georgia"],
  ["P L A Y G R O U N D", "#383734", "#eee6cd", "bold 24px Georgia"],
];
function registerPanels(signs: string[][]) {
  const first = fenway.panels!.length + panels.length;
  panels.push(...(signs as Panels));
  return first;
}
const shoppingPanel = registerPanels(brigham.panels);
const parkPanel = registerPanels(landmarks.fitzgerald.panels);
const missionPanel = registerPanels(landmarks.missionPark.panels);
const clinicPanel = registerPanels(survey.clinic.panels);
const tavernPanel = registerPanels(landmarks.tavern.panels);

export const profile: LocalProfile = {
  name: "Mission Hill",
  area: [[walk]],
  frontage: {
    ...fenway.frontage,
    courts: undefined,
    levelFloors: true,
    roofscape: true,
    counterPanels: [],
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
    landmarks.fitzgerald.label as [string, number, number],
    [basilica.name, ...(landmarks.basilica.label as Point)],
    [playground.name, ...(landmarks.playground.label as Point)],
    ["Wentworth", 869, -2031],
    brigham.label as [string, number, number],
    ["Tremont St", 1080, -2516],
    ["Mission Hill", 1205, -2900],
    ["Hillside St", 1124, -2940],
    ["Calumet St", 1220, -2754],
    ["Parker Hill Ave", 1345, -2896],
    ["Roxbury Crossing", 1330, -2188],
  ],
  stairSigns: { "469231857": fenway.panels!.length + stations.length },
  panels,
  sections: [
    summit,
    {
      id: "tremont-retail",
      area: { ids: ["B030559", "B030560"] },
      frontage: { streetRetail: true, floorHeight: 5, bricks: [0x995845] },
    },
    {
      id: "crossing-station",
      area: { ids: ["B032570"] },
      frontage: {
        floorHeight: 5.3,
        concreteCanopy: 1.2,
        bricks: [0xc5c1b7],
        orielChance: 0,
        roofscape: false,
      },
    },
    {
      id: "tremont-bays",
      area: { ids: ["B030792", "B030793", "B030794", "B030795", "B030796", "B030478", "B030797"] },
      frontage: {
        bricks: [0xcaa883, 0xd7bc94, 0xc8976c],
        sashColors: [0x292927],
        orielPaint: 0x363b3e,
        orielChance: 1,
      },
    },
    {
      id: "tremont-infill",
      area: { ids: ["B029964", "B030470", "B030763", "B030763-375124"] },
      frontage: { bricks: [0xc6b596, 0xcdb99c], sashColors: [0x363738], orielChance: 0 },
    },
    {
      id: "hillside-market",
      area: { ids: ["B031265"] },
      frontage: { bricks: [0xa5ac92], sashColors: [0xeae5d1] },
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
      id: "mission-park-towers",
      area: { ids: towerIds },
      frontage: { draw: towerFrontage, roofscape: false },
    },
    {
      id: "huntington-clinic",
      area: { ids: [survey.clinic.building] },
      frontage: { draw: clinic(clinicPanel), roofscape: false },
    },
    {
      id: "huntington-bays",
      area: { ids: ["B030578", "B030579"] },
      frontage: {
        bricks: [0xab5746],
        sashColors: [0x403c35],
        orielMinWidth: 5.5,
        orielPaint: 0x95a182,
        orielChance: 1,
        floorHeight: 3.8,
      },
    },
    {
      id: "wait-corner",
      area: { ids: ["B031085"] },
      frontage: { bricks: [0xa55f49], orielChance: 1, orielPaint: 0xe4cca1, orielMinWidth: 5 },
    },
    {
      id: "huntington-apartments",
      area: { ids: survey.buffRow },
      frontage: {
        bricks: [0xd9b385, 0xd5af7e],
        sashColors: [0x373433],
        orielPaint: 0x55483f,
        orielChance: 1,
        floorHeight: 3.6,
      },
    },
    {
      id: "brigham-shops",
      area: { ids: ["B030561", "B030562", "B030577", "B031094"] },
      frontage: { facade: "commercial" },
    },
    {
      id: "one-brigham",
      area: { ids: [brigham.office, brigham.signRoof, ...brigham.wings] },
      frontage: { draw: shoppingCenter(shoppingPanel) },
    },
  ],
  landmarks: [
    sweeney,
    circle,
    parklet,
    missionPark(missionPanel),
    basilica,
    tavern(tavernPanel),
    playground,
    fitzgerald(parkPanel + 1),
    ...streetTracks,
    ...reservation(
      "hill",
      Object.fromEntries(stations.map((name, i) => [name, fenway.panels!.length + i])),
    ),
  ],
};
