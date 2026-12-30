import { newbury } from "./back-bay/newbury.ts";
import { coffee } from "./coffee.ts";
import { streetRoute } from "./huntington.ts";
import { hillShops } from "./mission-hill/shops.ts";
import { profile as hill, walk, homes } from "./mission-hill/profile.ts";
import {
  lansdowneSigns,
  profile as lansdowne,
  walk as lansdowneWalk,
} from "./lansdowne/profile.ts";
import clip from "../generation/clip.ts";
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
  [lansdowneWalk],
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
const coffeePanel = fenway.panels!.length + hill.panels!.length;
const { shops, labels, directories } = coffee(coffeePanel);
const street = newbury(coffeePanel + 2);
const brigham = hillShops(coffeePanel + 2 + street.panels.length);
const park = lansdowneSigns(coffeePanel + 2 + street.panels.length + brigham.panels.length);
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
  labels: [...bay.labels, ...fenway.labels, ...lansdowne.labels, ...hill.labels],
  landmarks: [
    ...(bay.landmarks ?? []),
    ...fenway.landmarks,
    ...hill.landmarks!,
    brigham.station,
    ...directories,
    ...park.landmarks,
  ],
  sections: [
    ...(bay.sections ?? []),
    { id: "east-fenway", area: fenway.area, lawnCare: fenway.lawnCare, defaults: fenway.frontage },
    ...fenway.sections,
    { id: "lansdowne", area: lansdowne.area, defaults: lansdowne.frontage },
    ...lansdowne.sections!,
    { id: "mission-hill", area: hill.area, lawnInfill: true, defaults: hill.frontage },
    ...hill.sections!,
  ],
  panels: [
    ...fenway.panels!,
    ...hill.panels!,
    [
      "DUNKIN’",
      "#fff7ec",
      "#ff6900",
      "900 25px Arial Rounded MT Bold, Arial, sans-serif",
      "#ef197b",
    ],
    ["S H I L L M A N   H A L L", "#24262a", "#fff7e7", "bold 21px Arial"],
    ...street.panels,
    ...brigham.panels,
    ...park.panels,
  ],
  destinations: [...labels, ...street.labels],
  shopTenants: [...shops, ...street.shops],
  venues: [...brigham.venues, ...park.venues],
  storefronts: brigham.storefronts,
  shopSigns: {
    ...fenway.shopSigns!,
    addresses: [
      ...fenway.shopSigns!.addresses,
      { at: [24.6, -964.5], panel: coffeePanel, design: { form: "cafe" } },
      ...brigham.addresses,
    ],
  },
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
