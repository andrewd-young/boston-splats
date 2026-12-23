import fens from "../../../data/fenway/fens.txt?url";
import parkLots from "../../../data/fenway/fens-lots.txt?url";
import parkBlocks from "../../../data/fenway/fens-blocks.txt?url";
import crossings from "../../../data/fenway/crosswalks.txt?url";
import streets from "../../../data/fenway/streets.txt?url";
import blocks from "../../../data/fenway/blocks.txt?url";
import lots from "../../../data/fenway/lots.txt?url";
import plaza from "../../../data/fenway/plaza.txt?url";
export const fenway = {
  streets: [streets, fens],
  blocks: [blocks, parkBlocks],
  lots: [lots, parkLots],
  fixtures: [plaza, crossings],
};
