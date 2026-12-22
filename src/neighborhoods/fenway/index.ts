import crossings from "../../../data/fenway/crosswalks.txt?raw";
import streets from "../../../data/fenway/streets.txt?raw";
import blocks from "../../../data/fenway/blocks.txt?raw";
import lots from "../../../data/fenway/lots.txt?raw";
import plaza from "../../../data/fenway/plaza.txt?raw";
import { profile } from "./profile.ts";
export const fenway = {
  profile,
  data: { streets, blocks, lots, fixtures: plaza + "\n" + crossings },
};
