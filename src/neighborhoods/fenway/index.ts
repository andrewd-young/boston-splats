import streets from "../../../data/fenway/streets.txt?raw";
import blocks from "../../../data/fenway/blocks.txt?raw";
import lots from "../../../data/fenway/lots.txt?raw";
import plaza from "../../../data/fenway/plaza.txt?raw";
import { backBay } from "../back-bay/index.ts";
import { profile } from "./profile.ts";
export const city = {
  profile,
  lamps: backBay.lamps,
  data: {
    ...backBay.data,
    streets: backBay.data.streets + "\n" + streets,
    blocks: backBay.data.blocks + "\n" + blocks,
    lots: backBay.data.lots + "\n" + lots,
    fixtures: backBay.data.fixtures + "\n" + plaza,
  },
};
