import type { Neighborhood } from "../generation/neighborhood.ts";
import { routes } from "./transit.ts";
import { profile as bay } from "./back-bay/profile.ts";
import { profile as fenway } from "./fenway/profile.ts";

// City limits, cross-neighborhood routes and shared resources belong here.
export const profile: Neighborhood = {
  name: bay.name + " & " + fenway.name,
  start: bay.start,
  bounds: [-1308, -1510, 752, 594],
  extent: [-1600, -1650, 825, 740],
  walkable: (x, z) =>
    (z >= -1240 || (x > 140 && z >= -1190 - 0.72 * x)) && (x <= 654 || z < -980 - (x - 654)),
  groveSeed: bay.groveSeed,
  distantScenery: bay.distantScenery,
  waterfront: bay.waterfront,
  frontage: bay.frontage,
  labels: [...bay.labels, ...fenway.labels],
  landmarks: [...(bay.landmarks ?? []), ...fenway.landmarks],
  sections: [
    ...(bay.sections ?? []),
    { id: "east-fenway", area: fenway.area, defaults: fenway.frontage },
    ...fenway.sections,
  ],
  panels: fenway.panels,
  shopSigns: fenway.shopSigns,
  crosswalks: [...(bay.crosswalks ?? []), ...fenway.crosswalks],
  routes,
};
