import details from "../../data/details.txt?raw";
import sidewalks from "../../data/sidewalks.txt?raw";
import identities from "../../data/identity.txt?raw";
import lanes from "../../data/lanes.txt?raw";
import { backBay } from "./back-bay/index.ts";
import { fenway } from "./fenway/index.ts";
import { profile } from "./profile.ts";

import extraIdentities from "../../data/mission-hill/identity.txt?raw";
import extraLanes from "../../data/mission-hill/lanes.txt?raw";
import fixtures from "../../data/mission-hill/crosswalks.txt?raw";
import streets from "../../data/mission-hill/streets.txt?raw";
import lots from "../../data/mission-hill/lots.txt?raw";
import blocks from "../../data/mission-hill/blocks.txt?raw";

const layers = [backBay.data, fenway.data, { streets, lots, blocks, fixtures }];
const joined = (key: keyof typeof fenway.data) => layers.map((layer) => layer[key]).join("\n");
export const city = {
  profile,
  lamps: backBay.lamps,
  data: {
    details,
    lanes: lanes + "\n" + extraLanes,
    identities: identities + "\n" + extraIdentities,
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
