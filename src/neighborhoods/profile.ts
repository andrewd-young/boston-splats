import { inside } from "../generation/geography.ts";
import type { Neighborhood } from "../generation/neighborhood.ts";
import { routes } from "./transit.ts";
import { profile as bay } from "./back-bay/profile.ts";
import { campusWalk, profile as fenway } from "./fenway/profile.ts";

// City limits, cross-neighborhood routes and shared resources belong here.
export const profile: Neighborhood = {
  name: bay.name + " & " + fenway.name,
  start: bay.start,
  bounds: [-1308, -1835, 1240, 594],
  extent: [-1600, -1940, 1330, 740],
  walkable: (x, z) =>
    inside(x, z, campusWalk) ||
    (z >= -1510 &&
      x <= 752 &&
      (z >= -1240 || (x > 140 && z >= -1190 - 0.72 * x)) &&
      (x <= 654 || z < -980 - (x - 654))),
  lawnCare: bay.lawnCare,
  groveSeed: bay.groveSeed,
  distantScenery: bay.distantScenery,
  waterfront: bay.waterfront,
  frontage: bay.frontage,
  labels: [...bay.labels, ...fenway.labels],
  landmarks: [...(bay.landmarks ?? []), ...fenway.landmarks],
  sections: [
    ...(bay.sections ?? []),
    { id: "east-fenway", area: fenway.area, lawnCare: fenway.lawnCare, defaults: fenway.frontage },
    ...fenway.sections,
  ],
  panels: fenway.panels,
  shopSigns: fenway.shopSigns,
  crosswalks: [...(bay.crosswalks ?? []), ...fenway.crosswalks],
  transitSigns: {
    rail: "Green Line   E",
    bus: "BUS   1",
    avenue: "MASSACHUSETTS AVE",
    line: "GREEN LINE",
  },
  railStops: fenway.railStops,
  stationNames: bay.stationNames,
  routes,
};
