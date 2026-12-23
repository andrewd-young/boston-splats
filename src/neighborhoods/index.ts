import details from "../../data/details.txt?raw";
import sidewalks from "../../data/sidewalks.txt?raw";
import identities from "../../data/identity.txt?raw";
import lanes from "../../data/lanes.txt?raw";
import { backBay } from "./back-bay/index.ts";
import { fenway } from "./fenway/index.ts";
import { profile } from "./profile.ts";

const layers = [backBay.data, fenway.data];
const joined = (key: keyof typeof fenway.data) => layers.map((layer) => layer[key]).join("\n");
export const city = {
  profile,
  lamps: backBay.lamps,
  data: {
    details,
    lanes,
    identities,
    sidewalks,
    streets: joined("streets"),
    blocks: joined("blocks"),
    lots: joined("lots"),
    fixtures: joined("fixtures"),
    core: backBay.data.core,
    skyline: backBay.data.skyline,
    river: backBay.data.river,
    trees: backBay.data.trees,
  },
};
