import fens from "../../../data/fenway/fens.txt?raw";
import parkLots from "../../../data/fenway/fens-lots.txt?raw";
import parkBlocks from "../../../data/fenway/fens-blocks.txt?raw";
import crossings from "../../../data/fenway/crosswalks.txt?raw";
import streets from "../../../data/fenway/streets.txt?raw";
import blocks from "../../../data/fenway/blocks.txt?raw";
import lots from "../../../data/fenway/lots.txt?raw";
import plaza from "../../../data/fenway/plaza.txt?raw";
import { profile } from "./profile.ts";
export const fenway = {
  profile,
  data: {
    streets: streets + "\n" + fens,
    blocks: blocks + "\n" + parkBlocks,
    lots: lots + "\n" + parkLots,
    fixtures: plaza + "\n" + crossings,
  },
};
