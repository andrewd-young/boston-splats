import { streetRoute } from "./mission-hill/huntington.ts";
import { profile as hill, walk, homes } from "./mission-hill/profile.ts";
import clip from "polygon-clipping";
import { surfaceTest } from "../generation/geography.ts";
import type { Neighborhood } from "../generation/neighborhood.ts";
import { routes } from "./transit.ts";
import { profile as bay } from "./back-bay/profile.ts";
import { fensWalk, campusWalk, profile as fenway } from "./fenway/profile.ts";

// City limits, cross-neighborhood routes and shared resources belong here.
// Use one continuous outline for the map and the walking limit.
const coverage = clip.union(
  [walk],
  [campusWalk],
  [fensWalk],
  [
    [
      [-1308, -1240],
      [140, -1240],
      [140, -1190 - 0.72 * 140],
      [320 / 0.72, -1510],
      [752, -1510],
      [752, -1078],
      [654, -980],
      [654, 594],
      [-1308, 594],
    ],
  ],
);
export const profile: Neighborhood = {
  name: "Boston Unbuilt",
  homes,
  start: bay.start,
  bounds: [-1308, -3360, 1740, 594],
  extent: [-1600, -3456, 1856, 740],
  coverage,
  walkable: surfaceTest(coverage),
  lawnCare: bay.lawnCare,
  groveSeed: bay.groveSeed,
  distantScenery: bay.distantScenery,
  waterfront: {
    ...bay.waterfront!,
    reflective: (rings) =>
      bay.waterfront!.reflective(rings) || rings[0].every(([, z]) => z < -1200),
    visible: (x, z) => bay.waterfront!.visible(x, z) || (z < -1080 && x < 710),
    shoreBounds: [-1536, -2368, 640, 704],
  },
  frontage: bay.frontage,
  labels: [...bay.labels, ...fenway.labels, ...hill.labels],
  landmarks: [...(bay.landmarks ?? []), ...fenway.landmarks, ...hill.landmarks!],
  sections: [
    ...(bay.sections ?? []),
    { id: "east-fenway", area: fenway.area, lawnCare: fenway.lawnCare, defaults: fenway.frontage },
    ...fenway.sections,
    { id: "mission-hill", area: hill.area, defaults: hill.frontage },
    ...hill.sections!,
  ],
  panels: [...fenway.panels!, ...hill.panels!],
  shopSigns: fenway.shopSigns,
  crosswalks: [...(bay.crosswalks ?? []), ...fenway.crosswalks],
  transitSigns: {
    rail: "Green Line   E",
    bus: "BUS   1",
    avenue: "MASSACHUSETTS AVE",
    line: "GREEN LINE",
  },
  stairSigns: hill.stairSigns,
  railStops: fenway.railStops,
  stationNames: bay.stationNames,
  routes: [...routes, streetRoute],
};
