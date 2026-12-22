import { readFileSync } from "node:fs";
import { profile } from "../src/neighborhoods/profile.ts";
import { district } from "../src/generation/district.ts";
const read = (...names: string[]) =>
  names.map((name) => readFileSync("data/" + name + ".txt", "utf8")).join("\n");
export const map = district(
  {
    blocks: read("blocks", "fenway/blocks"),
    lots: read("lots", "back-bay/air-rights", "fenway/lots"),
    lanes: read("lanes"),
    streets: read("district", "fenway/streets"),
    fixtures: read("back-bay/fixtures", "back-bay/crosswalks", "fenway/plaza", "fenway/crosswalks"),
    trees: read("trees"),
    core: read("square-ids"),
    skyline: read("cambridge"),
    river: read("waterfront"),
  },
  profile,
);
