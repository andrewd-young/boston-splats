import type { Point } from "../../generation/geography.ts";
import type { LocalProfile, Neighborhood } from "../../generation/neighborhood.ts";
import { railway } from "../back-bay/turnpike.ts";
import { ballpark } from "./ballpark.ts";
import { garage, musicHall } from "./landmarks.ts";
import { lansdowneVenues } from "./venues.ts";
import { profile as fenway } from "../fenway/profile.ts";

// The railway closes the west side. The far sidewalks of Brookline Avenue,
// Kilmarnock and Boylston close the others, and the ends overlap Back Bay and
// the Fens so Ipswich Street and Boylston stay open.
export const walk: Point[] = [
  [-190, -1230],
  [-212, -1238],
  [-219.7, -1270],
  [-264, -1393],
  [-351.7, -1637.5],
  [-379.7, -1715],
  // Follow the outer edge of the Brookline Avenue slab past Oliver’s.
  [-395.06, -1725.26],
  [-376.83, -1762.21],
  [-376, -1790],
  [-221, -2041],
  [-200, -2078],
  [-175, -2052],
  [-54, -2042],
  [-54, -1560],
  [-90, -1490],
  [-120, -1400],
  [-130, -1230],
];
// Signs share one city atlas, so the city supplies the first free panel.
export function lansdowneSigns(first: number) {
  const { panels, venues, ballpark: bar } = lansdowneVenues(first + 8);
  const white = "#f4f0e2",
    green = "#1f4a3a",
    bold = "900 25px Arial";
  return {
    panels: [
      ["F E N W A Y   P A R K", "#8d4a39", white, "bold 25px Georgia"],
      ...["GATE A", "GATE B", "GATE C", "GATE D", "GATE E"].map((name) => [
        name,
        green,
        white,
        bold,
      ]),
      ["TICKETS", green, white, bold],
      ["M G M   M U S I C   H A L L", "#17181a", "#e4c07a", "bold 23px Arial"],
      ...panels,
      ["GATE K", green, white, bold],
      ["1  2  3   4  5  6   7  8  9  10     R   H   E", "#17422f", white, "bold 23px Arial"],
      ["VISITORS    0  0  2   0  1  0   0         3   7   1", "#17422f", white, "bold 23px Arial"],
      ["BOSTON      1  0  0   3  0  0   0         4   9   0", "#17422f", white, "bold 23px Arial"],
      ["BALL     STRIKE     OUT", "#17422f", white, bold],
      ...["310", "379", "390", "420", "380", "302"].map((feet) => [feet, "#1c5039", white, bold]),
      ["HOT DOGS", green, white, bold],
      ["PRETZELS + DRINKS", green, white, bold],
      ["SOUVENIRS", green, white, bold],
    ] as NonNullable<Neighborhood["panels"]>,
    venues,
    landmarks: [
      ballpark(first, bar, first + 8 + panels.length),
      garage,
      musicHall(first + 7),
      ...railway,
    ],
  };
}
export const profile: LocalProfile = {
  name: "Lansdowne",
  area: [
    [
      [
        [-212, -1260],
        [-264, -1393],
        [-379.7, -1715],
        [-398, -1818],
        [-249, -2059],
        [-215, -2145],
        [-14, -2145],
        [-14, -1645],
        [-60, -1560],
        [-140, -1400],
        [-165, -1310],
      ],
    ],
  ],
  frontage: { ...fenway.frontage, courts: undefined, orielChance: 0 },
  sections: [
    {
      // Buildings whose street floors hold bars, clubs and shops.
      id: "lansdowne-venues",
      area: {
        ids: ["B018927", "B018928", "B018933", "B018934", "B102608", "B019040", "B019041"],
      },
      frontage: { facade: "commercial", joinFronts: true, signSpacing: 400 },
    },
  ],
  labels: [
    ["Fenway Park", -248, -1722],
    ["Lansdowne St", -302, -1632],
    ["Jersey St", -220, -1840],
    ["Van Ness St", -166, -1730],
    ["Ipswich St", -200, -1540],
    ["MGM Music Hall", -238, -1560],
    ["Brookline Ave", -290, -1908],
    ["Ipswich Street Garage", -203, -1477],
  ],
};
