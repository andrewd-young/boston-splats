import airRights from "../../../data/back-bay/air-rights.txt?raw";
import crossings from "../../../data/back-bay/crosswalks.txt?raw";
import blocks from "../../../data/blocks.txt?raw";
import lots from "../../../data/lots.txt?raw";
import skyline from "../../../data/cambridge.txt?raw";
import core from "../../../data/square-ids.txt?raw";
import streets from "../../../data/district.txt?raw";
import river from "../../../data/waterfront.txt?raw";
import fixtures from "../../../data/back-bay/fixtures.txt?raw";
import trees from "../../../data/trees.txt?raw";
import lamps from "../../../assets/back-bay-lamps.glb?url";
import { profile } from "./profile.ts";
export const backBay = {
  profile,
  lamps,
  data: {
    blocks,
    lots: lots + "\n" + airRights,
    skyline,
    core,
    streets,
    river,
    fixtures: fixtures + "\n" + crossings,
    trees,
  },
};
