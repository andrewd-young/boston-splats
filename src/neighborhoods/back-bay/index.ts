import airRights from "../../../data/back-bay/air-rights.txt?url";
import crossings from "../../../data/back-bay/crosswalks.txt?url";
import blocks from "../../../data/blocks.txt?url";
import lots from "../../../data/lots.txt?url";
import skyline from "../../../data/cambridge.txt?url";
import core from "../../../data/square-ids.txt?url";
import streets from "../../../data/district.txt?url";
import river from "../../../data/waterfront.txt?url";
import fixtures from "../../../data/back-bay/fixtures.txt?url";
import trees from "../../../data/trees.txt?url";
import crowns from "../../../data/crowns.txt?url";
import lamps from "../../../assets/back-bay-lamps.glb?url";
export const backBay = {
  blocks: [blocks],
  lots: [lots, airRights],
  skyline: [skyline],
  core: [core],
  streets: [streets],
  river: [river],
  fixtures: [fixtures, crossings],
  trees: [trees],
  crowns: [crowns],
};
export { lamps };
